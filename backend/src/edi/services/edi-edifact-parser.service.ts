import { Injectable, Logger, BadRequestException } from '@nestjs/common';

export type EdifactInterchange = {
  control_id: string;
  sender_id: string;
  receiver_id: string;
  date: string;
  time: string;
  version: string;
  control_number: string;
  recipient_ref: string;
  recipient_pwd: string;
  application_ref: string;
  priority: string;
  acknowledgement_request: string;
  communications_agreement: string;
  test_indicator: string;
  raw: string;
};

export type EdifactGroup = {
  control_id: string;
  sender_id: string;
  receiver_id: string;
  date: string;
  time: string;
  group_control_number: string;
  agency_code: string;
  version: string;
  message_type: string;
  message_version: string;
  raw: string;
};

export type EdifactTransaction = {
  control_number: string;
  transaction_type: string;
  reference_number: string | null;
  parsed_data: Record<string, any>;
  segments: Array<{ id: string; code: string; elements: Array<string> }>;
  acknowledgment_required: boolean;
};

export type EdifactParseResult = {
  standard: 'EDIFACT';
  interchange: EdifactInterchange;
  functional_group: EdifactGroup | null;
  transactions: EdifactTransaction[];
};

@Injectable()
export class EdiEdifactParserService {
  private readonly logger = new Logger(EdiEdifactParserService.name);

  private readonly transactionMap: Record<string, string> = {
    ORDERS: 'ORDERS',
    INVOIC: 'INVOIC',
    DESADV: 'DESADV',
    CONTRL: 'CONTRL',
    RECADV: 'RECADV',
    INVRPT: 'INVRPT',
  };

  parse(payload: string): EdifactParseResult {
    if (!payload || payload.trim().length === 0) {
      throw new BadRequestException('Empty EDIFACT payload');
    }

    const normalized = payload.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    // EDIFACT segment terminator is typically ' after the last element
    // Detect data element separator (+), segment terminator (' or \n)
    const dataElementSeparator = '+';
    const componentSeparator = ':';
    const segmentTerminator = normalized.includes("'") ? "'" : '\n';

    const rawSegments = normalized.split(segmentTerminator).filter((s) => s.trim().length > 0);
    if (rawSegments.length === 0) {
      throw new BadRequestException('No segments found in EDIFACT payload');
    }

    const firstSegment = rawSegments[0];
    const interchange = this.parseInterchange(firstSegment, dataElementSeparator, componentSeparator);

    const functionalGroup = this.parseFunctionalGroup(rawSegments, dataElementSeparator, segmentTerminator);
    const transactions = this.parseTransactions(rawSegments, dataElementSeparator, segmentTerminator);

    return {
      standard: 'EDIFACT',
      interchange,
      functional_group: functionalGroup,
      transactions,
    };
  }

  private parseInterchange(
    segment: string,
    separator: string,
    componentSeparator: string,
  ): EdifactInterchange {
    const elements = segment.split(separator);
    // UNB+UNOA:3+SENDERID+RECEIVERID+240101:1200+000000001++ORDERS++1'
    if (elements[0] !== 'UNB') {
      throw new BadRequestException('Missing UNB interchange header');
    }

    const syntaxId = elements[1]?.split(componentSeparator) || [];
    const version = syntaxId[1] || '3';

    return {
      control_id: elements[5]?.trim() || '',
      sender_id: elements[2]?.trim() || '',
      receiver_id: elements[3]?.trim() || '',
      date: '',
      time: '',
      version,
      control_number: elements[4]?.trim() || '',
      recipient_ref: elements[5]?.trim() || '',
      recipient_pwd: elements[6]?.trim() || '',
      application_ref: elements[7]?.trim() || '',
      priority: elements[8]?.trim() || '',
      acknowledgement_request: elements[9]?.trim() || '',
      communications_agreement: elements[10]?.trim() || '',
      test_indicator: elements[11]?.trim() || '',
      raw: segment,
    };
  }

  private parseFunctionalGroup(
    segments: string[],
    separator: string,
    terminator: string,
  ): EdifactGroup | null {
    const ungIdx = segments.findIndex((s) => s.startsWith('UNG' + separator));
    if (ungIdx === -1) return null;

    const uneIdx = segments.findIndex((s) => s.startsWith('UNE' + separator));
    const ungElements = segments[ungIdx].split(separator);
    // UNG+ORDERS+SENDER+RECEIVER+240101:1200+1+UN+D:96A'
    return {
      control_id: ungElements[6]?.trim() || '',
      sender_id: ungElements[2]?.trim() || '',
      receiver_id: ungElements[3]?.trim() || '',
      date: ungElements[4]?.trim() || '',
      time: ungElements[5]?.trim() || '',
      group_control_number: ungElements[6]?.trim() || '',
      agency_code: ungElements[7]?.trim() || '',
      version: ungElements[8]?.trim() || '',
      message_type: ungElements[1]?.trim() || '',
      message_version: ungElements[9]?.trim() || '',
      raw: segments.slice(ungIdx, uneIdx === -1 ? segments.length : uneIdx + 1).join(terminator),
    };
  }

  private parseTransactions(
    segments: string[],
    separator: string,
    terminator: string,
  ): EdifactTransaction[] {
    const transactions: EdifactTransaction[] = [];

    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      if (!seg.startsWith('UNH' + separator)) continue;

      const unhElements = seg.split(separator);
      // UNH+1+ORDERS:D:96A:UN'
      const controlNumber = unhElements[1]?.trim() || '';
      const msgType = unhElements[2]?.split(':')[0]?.trim() || 'OTHER';
      const transactionType = this.transactionMap[msgType] || msgType;

      let endIdx = i;
      for (let j = i + 1; j < segments.length; j += 1) {
        if (segments[j].startsWith('UNT' + separator)) {
          endIdx = j;
          break;
        }
      }

      const txSegments = segments.slice(i, endIdx + 1);
      const parsedSegments = txSegments.map((s, idx) => {
        const els = s.split(separator);
        return {
          id: `${controlNumber}-${idx}`,
          code: els[0],
          elements: els.slice(1),
        };
      });

      const parsedData = this.extractTransactionData(txSegments, separator);
      const referenceNumber = this.extractReferenceNumber(txSegments, separator);

      transactions.push({
        control_number: controlNumber,
        transaction_type: transactionType,
        reference_number: referenceNumber,
        parsed_data: parsedData,
        segments: parsedSegments,
        acknowledgment_required: transactionType !== 'CONTRL',
      });

      i = endIdx;
    }

    return transactions;
  }

  private extractTransactionData(
    txSegments: string[],
    separator: string,
  ): Record<string, any> {
    const data: Record<string, any> = {};
    for (const seg of txSegments) {
      const els = seg.split(separator);
      const code = els[0];
      const elements = els.slice(1);

      if (code === 'BGM') {
        data.document_type = elements[0];
        data.document_number = elements[1];
      } else if (code === 'DTM') {
        data.dates = data.dates || [];
        data.dates.push({ qualifier: elements[0], date: elements[1], format: elements[2] });
      } else if (code === 'NAD') {
        data.parties = data.parties || [];
        data.parties.push({ qualifier: elements[0], name: elements[1], code: elements[3] });
      } else if (code === 'LIN') {
        data.line_items = data.line_items || [];
        data.line_items.push({
          line_number: elements[0],
          product_id: elements[2]?.split(':')[0],
        });
      } else if (code === 'UNT') {
        data.segment_count = elements[0];
        data.control_number = elements[1];
      } else {
        data[code] = data[code] || [];
        data[code].push(elements);
      }
    }
    return data;
  }

  private extractReferenceNumber(txSegments: string[], separator: string): string | null {
    for (const seg of txSegments) {
      const els = seg.split(separator);
      if (els[0] === 'BGM') return els[2] || null;
    }
    return null;
  }

  // ------------------------------------------------------------------
  // Generation
  // ------------------------------------------------------------------

  generateInterchange(interchange: EdifactInterchange): string {
    const els = [
      'UNB',
      `UNOA:${interchange.version || '3'}`,
      interchange.sender_id || 'SENDER',
      interchange.receiver_id || 'RECEIVER',
      `${interchange.date || ''}:${interchange.time || ''}`,
      interchange.control_id || this.generateControlNumber(),
      interchange.recipient_ref || '',
      interchange.recipient_pwd || '',
      interchange.application_ref || '',
      interchange.priority || '',
      interchange.acknowledgement_request || '',
      interchange.communications_agreement || '',
      interchange.test_indicator || '',
    ];
    return els.join('+') + "'";
  }

  generateFunctionalGroup(group: EdifactGroup): string {
    const els = [
      'UNG',
      group.message_type || 'ORDERS',
      group.sender_id || 'SENDER',
      group.receiver_id || 'RECEIVER',
      `${group.date || ''}:${group.time || ''}`,
      group.group_control_number || this.generateControlNumber(),
      group.agency_code || 'UN',
      group.version || 'D:96A',
    ];
    return els.join('+') + "'";
  }

  generateTransaction(transaction: EdifactTransaction): string {
    const lines: string[] = [];
    const separator = '+';
    const terminator = "'";

    lines.push(`UNH${separator}${transaction.control_number}${separator}${transaction.transaction_type}${terminator}`);

    for (const seg of transaction.segments) {
      lines.push(`${seg.code}${separator}${seg.elements.join(separator)}${terminator}`);
    }

    lines.push(`UNT${separator}${transaction.segments.length + 2}${separator}${transaction.control_number}${terminator}`);

    return lines.join('');
  }

  private generateControlNumber(): string {
    return Math.floor(100000000 + Math.random() * 900000000).toString();
  }
}
