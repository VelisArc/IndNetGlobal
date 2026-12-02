import { Injectable, Logger } from '@nestjs/common';

export type EdiValidationResult = {
  valid: boolean;
  errors: Array<{ segment: string; element?: number; code: string; message: string }>;
  warnings: Array<{ segment: string; message: string }>;
};

export type EdiSyntaxOptions = {
  standard: 'X12' | 'EDIFACT' | 'TRADACOMS';
  requireInterchangeHeader?: boolean;
  requireFunctionalGroup?: boolean;
  maxSegmentLength?: number;
};

@Injectable()
export class EdiValidationService {
  private readonly logger = new Logger(EdiValidationService.name);

  async validateEdi(
    payload: string,
    standard: 'X12' | 'EDIFACT' | 'TRADACOMS',
    options: EdiSyntaxOptions = { standard },
  ): Promise<EdiValidationResult> {
    const errors: Array<{ segment: string; element?: number; code: string; message: string }> = [];
    const warnings: Array<{ segment: string; message: string }> = [];

    if (!payload || payload.trim().length === 0) {
      return { valid: false, errors: [{ segment: '', code: 'EDI-EMPTY', message: 'Empty EDI payload' }], warnings: [] };
    }

    const normalized = payload.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = normalized.split(/\n|~|'/).filter((s) => s.trim().length > 0);

    if (lines.length === 0) {
      return { valid: false, errors: [{ segment: '', code: 'EDI-NO-SEGMENTS', message: 'No segments found' }], warnings: [] };
    }

    const firstLine = lines[0];

    if (standard === 'X12') {
      if (options.requireInterchangeHeader !== false && !firstLine.startsWith('ISA')) {
        errors.push({ segment: firstLine.slice(0, 30), code: 'EDI-MISSING-ISA', message: 'Missing ISA interchange header' });
      }
      if (!lines.some((l) => l.startsWith('IEA'))) {
        errors.push({ segment: '', code: 'EDI-MISSING-IEA', message: 'Missing IEA interchange trailer' });
      }
      if (options.requireFunctionalGroup !== false && !lines.some((l) => l.startsWith('GS'))) {
        warnings.push({ segment: '', message: 'No GS functional group found' });
      }
    } else if (standard === 'EDIFACT') {
      if (options.requireInterchangeHeader !== false && !firstLine.startsWith('UNB')) {
        errors.push({ segment: firstLine.slice(0, 30), code: 'EDI-MISSING-UNB', message: 'Missing UNB interchange header' });
      }
      if (!lines.some((l) => l.startsWith('UNZ'))) {
        errors.push({ segment: '', code: 'EDI-MISSING-UNZ', message: 'Missing UNZ interchange trailer' });
      }
    }

    // Segment length guard
    const maxLen = options.maxSegmentLength || 10000;
    for (const line of lines) {
      if (line.length > maxLen) {
        errors.push({ segment: line.slice(0, 40), code: 'EDI-SEGMENT-TOO-LONG', message: `Segment exceeds ${maxLen} characters` });
      }
    }

    // Check for required terminators
    if (standard === 'X12' && !payload.includes('~') && !payload.includes('\n')) {
      warnings.push({ segment: '', message: 'No segment terminator detected (~ or newline)' });
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  async validateTransactionSet(
    transactionType: string,
    segments: Array<{ code: string; elements: Array<string> }>,
  ): Promise<EdiValidationResult> {
    const errors: Array<{ segment: string; element?: number; code: string; message: string }> = [];
    const warnings: Array<{ segment: string; message: string }> = [];

    const segmentCodes = segments.map((s) => s.code);

    // X12 required segment checks
    if (transactionType === '850' || transactionType === 'ORDERS') {
      if (!segmentCodes.includes('ST')) errors.push({ segment: 'ST', code: 'EDI-MISSING-ST', message: 'Missing ST transaction set header' });
      if (!segmentCodes.includes('SE')) errors.push({ segment: 'SE', code: 'EDI-MISSING-SE', message: 'Missing SE transaction set trailer' });
      if (!segmentCodes.includes('BEG')) errors.push({ segment: 'BEG', code: 'EDI-MISSING-BEG', message: 'Missing BEG beginning segment for PO' });
      if (!segmentCodes.includes('CTT')) warnings.push({ segment: 'CTT', message: 'CTT transaction totals segment not found' });
    }
    if (transactionType === '810' || transactionType === 'INVOIC') {
      if (!segmentCodes.includes('ST')) errors.push({ segment: 'ST', code: 'EDI-MISSING-ST', message: 'Missing ST transaction set header' });
      if (!segmentCodes.includes('SE')) errors.push({ segment: 'SE', code: 'EDI-MISSING-SE', message: 'Missing SE transaction set trailer' });
      if (!segmentCodes.includes('BIG')) errors.push({ segment: 'BIG', code: 'EDI-MISSING-BIG', message: 'Missing BIG beginning segment for invoice' });
    }

    // Element count validation per segment
    for (const seg of segments) {
      const expected = this.expectedElementCount(seg.code, transactionType);
      if (expected !== null && seg.elements.length < expected) {
        errors.push({
          segment: seg.code,
          element: seg.elements.length,
          code: 'EDI-INSUFFICIENT-ELEMENTS',
          message: `${seg.code} requires at least ${expected} elements, got ${seg.elements.length}`,
        });
      }
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  private expectedElementCount(segmentCode: string, transactionType: string): number | null {
    const map: Record<string, Record<string, number>> = {
      '850': { ST: 2, SE: 2, BEG: 5, PO1: 7, CTT: 2 },
      '810': { ST: 2, SE: 2, BIG: 2, PO1: 7 },
      '856': { ST: 2, SE: 2, BSN: 3, PO1: 7 },
      'ORDERS': { UNH: 2, BGM: 3, DTM: 3, NAD: 4, LIN: 4, UNT: 2 },
      'INVOIC': { UNH: 2, BGM: 3, DTM: 3, NAD: 4, LIN: 4, UNT: 2 },
      'DESADV': { UNH: 2, BGM: 3, DTM: 3, NAD: 4, LIN: 4, UNT: 2 },
    };
    return map[transactionType]?.[segmentCode] ?? null;
  }

  async validateAcknowledgment(
    ackType: '997' | '999' | '855' | 'CONTRL' | 'MDN',
    payload: string,
  ): Promise<EdiValidationResult> {
    const errors: Array<{ segment: string; element?: number; code: string; message: string }> = [];
    const warnings: Array<{ segment: string; message: string }> = [];

    const lines = payload.split(/\n|~|'/).filter((s) => s.trim().length > 0);

    if (ackType === '997') {
      if (!lines.some((l) => l.startsWith('AK9'))) errors.push({ segment: 'AK9', code: 'EDI-ACK-MISSING-AK9', message: 'Missing AK9 functional group summary' });
      if (!lines.some((l) => l.startsWith('ST*997'))) errors.push({ segment: 'ST', code: 'EDI-ACK-MISSING-ST', message: 'Missing ST header for 997' });
    }
    if (ackType === '855') {
      if (!lines.some((l) => l.startsWith('ST*855'))) errors.push({ segment: 'ST', code: 'EDI-ACK-MISSING-ST', message: 'Missing ST header for 855' });
      if (!lines.some((l) => l.startsWith('BAK'))) errors.push({ segment: 'BAK', code: 'EDI-ACK-MISSING-BAK', message: 'Missing BAG beginning segment for PO ack' });
    }
    if (ackType === 'CONTRL') {
      if (!lines.some((l) => l.startsWith('UNH'))) errors.push({ segment: 'UNH', code: 'EDI-ACK-MISSING-UNH', message: 'Missing UNH message header for CONTRL' });
    }

    return { valid: errors.length === 0, errors, warnings };
  }
}
