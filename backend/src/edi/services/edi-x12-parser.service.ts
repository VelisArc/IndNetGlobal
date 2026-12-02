import { Injectable, Logger, BadRequestException } from '@nestjs/common';

export type X12Interchange = {
  control_id: string;
  sender_id: string;
  receiver_id: string;
  date: string;
  time: string;
  version: string;
  control_number: string;
  sender_qualifier: string;
  receiver_qualifier: string;
  component_separator: string;
  data_separator: string;
  segment_terminator: string;
  raw: string;
};

export type X12FunctionalGroup = {
  control_id: string;
  sender_id: string;
  receiver_id: string;
  date: string;
  time: string;
  group_control_number: string;
  agency_code: string;
  version: string;
  transaction_count: number;
  raw: string;
};

export type X12Transaction = {
  control_number: string;
  transaction_type: string;
  reference_number: string | null;
  parsed_data: Record<string, any>;
  segments: Array<{ id: string; code: string; elements: Array<string> }>;
  acknowledgment_required: boolean;
};

export type X12ParseResult = {
  standard: 'X12';
  interchange: X12Interchange;
  functional_group: X12FunctionalGroup | null;
  transactions: X12Transaction[];
};

@Injectable()
export class EdiX12ParserService {
  private readonly logger = new Logger(EdiX12ParserService.name);

  // Common X12 transaction set identifiers
  private readonly transactionMap: Record<string, string> = {
    '850': '850',
    '810': '810',
    '856': '856',
    '997': '997',
    '855': '855',
    '820': '820',
    '846': '846',
    '990': '990',
  };

  parse(payload: string): X12ParseResult {
    if (!payload || payload.trim().length === 0) {
      throw new BadRequestException('Empty EDI payload');
    }

    const normalized = payload.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    // Detect segment terminator (~ is X12 standard, but allow \n or *)
    const terminator = this.detectSegmentTerminator(normalized);
    const rawSegments = normalized.split(terminator).filter((s) => s.trim().length > 0);

    if (rawSegments.length === 0) {
      throw new BadRequestException('No segments found in EDI payload');
    }

    const firstSegment = rawSegments[0];
    const dataElementSeparator = this.detectDataElementSeparator(firstSegment);

    // Parse ISA interchange header
    const interchange = this.parseInterchange(rawSegments[0], dataElementSeparator, terminator);

    // Parse GS functional group
    const functionalGroup = this.parseFunctionalGroup(rawSegments, dataElementSeparator, terminator);    // Parse transaction sets (ST ... SE)
    const transactions = this.parseTransactions(rawSegments, dataElementSeparator, terminator);

    return {
      standard: 'X12',
      interchange,
      functional_group: functionalGroup,
      transactions,
    };
  }

  private detectSegmentTerminator(payload: string): string {
    if (payload.includes('~')) return '~';
    if (payload.includes('\n')) return '\n';
    return '*';
  }

  private detectDataElementSeparator(segment: string): string {
    if (segment.includes('*')) return '*';
    if (segment.includes('|')) return '|';
    return ':';
  }

  private parseInterchange(
    segment: string,
    separator: string,
    terminator: string,
  ): X12Interchange {
    const elements = segment.split(separator);
    // ISA*00*          *00*          *ZZ*SENDERID      *ZZ*RECEIVERID    *240101*1200*U*00401*000000001*0*P*>~
    if (elements[0] !== 'ISA') {
      throw new BadRequestException('Missing ISA interchange header');
    }

    // ISA16 = component separator (1 char at end)
    const last = elements[elements.length - 1];
    const componentSeparator = last.length > 0 ? last[0] : ':';

    return {
      control_id: elements[13]?.trim() || '',
      sender_id: elements[6]?.trim() || '',
      receiver_id: elements[8]?.trim() || '',
      date: elements[9]?.trim() || '',
      time: elements[10]?.trim() || '',
      version: elements[12]?.trim() || '',
      control_number: elements[13]?.trim() || '',
      sender_qualifier: elements[5]?.trim() || '',
      receiver_qualifier: elements[7]?.trim() || '',
      component_separator: componentSeparator,
      data_separator: separator,
      segment_terminator: terminator,
      raw: segment,
    };
  }

  private parseFunctionalGroup(
    segments: string[],
    separator: string,
    terminator: string,
  ): X12FunctionalGroup | null {
    const gsIdx = segments.findIndex((s) => s.startsWith('GS' + separator));
    if (gsIdx === -1) return null;

    const geIdx = segments.findIndex((s) => s.startsWith('GE' + separator));
    const gsElements = segments[gsIdx].split(separator);
    // GS*PO*SENDER*RECEIVER*20240101*1200*1*X*004010~
    return {
      control_id: gsElements[6]?.trim() || '',
      sender_id: gsElements[2]?.trim() || '',
      receiver_id: gsElements[3]?.trim() || '',
      date: gsElements[4]?.trim() || '',
      time: gsElements[5]?.trim() || '',
      group_control_number: gsElements[6]?.trim() || '',
      agency_code: gsElements[7]?.trim() || '',
      version: gsElements[8]?.trim() || '',
      transaction_count: geIdx === -1 ? 0 : this.countTransactions(segments, gsIdx, geIdx, separator),
      raw: segments.slice(gsIdx, geIdx === -1 ? segments.length : geIdx + 1).join(terminator),
    };
  }

  private countTransactions(
    segments: string[],
    start: number,
    end: number,
    separator: string,
  ): number {
    let count = 0;
    for (let i = start; i < end; i += 1) {
      if (segments[i].startsWith('ST' + separator)) count += 1;
    }
    return count;
  }

  private parseTransactions(
    segments: string[],
    separator: string,
    terminator: string,
  ): X12Transaction[] {
    const transactions: X12Transaction[] = [];

    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      if (!seg.startsWith('ST' + separator)) continue;

      const stElements = seg.split(separator);
      const transactionType = stElements[1]?.trim() || 'OTHER';
      const controlNumber = stElements[2]?.trim() || '';

      // Find matching SE
      let endIdx = i;
      for (let j = i + 1; j < segments.length; j += 1) {
        if (segments[j].startsWith('SE' + separator)) {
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

      const parsedData = this.extractTransactionData(txSegments, separator, transactionType);
      const referenceNumber = this.extractReferenceNumber(txSegments, separator);

      transactions.push({
        control_number: controlNumber,
        transaction_type: this.transactionMap[transactionType] || transactionType,
        reference_number: referenceNumber,
        parsed_data: parsedData,
        segments: parsedSegments,
        acknowledgment_required: transactionType !== '997',
      });

      i = endIdx;
    }

    return transactions;
  }

  private extractTransactionData(
    txSegments: string[],
    separator: string,
    transactionType: string,
  ): Record<string, any> {
    const data: Record<string, any> = {};
    for (const seg of txSegments) {
      const els = seg.split(separator);
      const code = els[0];
      const elements = els.slice(1);

      if (code === 'BEG') {
        data.purchase_order_type = elements[0];
        data.purchase_order_number = elements[2];
        data.date = elements[4];
      } else if (code === 'PER') {
        data.contact = data.contact || [];
        data.contact.push({ role: elements[0], name: elements[1], phone: elements[3] });
      } else if (code === 'N1') {
        data.parties = data.parties || [];
        data.parties.push({ code: elements[0], name: elements[1], id: elements[3] });
      } else if (code === 'PO1') {
        data.line_items = data.line_items || [];
        data.line_items.push({
          line_number: elements[0],
          quantity: elements[1],
          unit: elements[2],
          unit_price: elements[3],
          product_qualifier: elements[6],
          product_id: elements[7],
        });
      } else if (code === 'CTT') {
        data.line_count = elements[0];
        data.hash_total = elements[1];
      } else if (code === 'SE') {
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
      if (els[0] === 'BEG') return els[3] || null;
      if (els[0] === 'BIG') return els[1] || null;
    }
    return null;
  }

  // ------------------------------------------------------------------
  // Generation (X12 -> string)
  // ------------------------------------------------------------------

  generateInterchange(interchange: X12Interchange): string {
    const els = [
      'ISA',
      '00',
      '          ',
      '00',
      '          ',
      interchange.sender_qualifier || 'ZZ',
      (interchange.sender_id || 'SENDER').padEnd(15),
      interchange.receiver_qualifier || 'ZZ',
      (interchange.receiver_id || 'RECEIVER').padEnd(15),
      interchange.date || new Date().toISOString().slice(2, 10).replace(/-/g, ''),
      interchange.time || new Date().toISOString().slice(11, 13) + new Date().toISOString().slice(14, 16),
      'U',
      interchange.version || '00401',
      interchange.control_id || interchange.control_number || this.generateControlNumber(),
      '0',
      'P',
      '>',
    ];
    return els.join('*') + '~';
  }

  generateFunctionalGroup(group: X12FunctionalGroup): string {
    const els = [
      'GS',
      'PO',
      group.sender_id || 'SENDER',
      group.receiver_id || 'RECEIVER',
      group.date || '',
      group.time || '',
      group.group_control_number || this.generateControlNumber(),
      group.agency_code || 'X',
      group.version || '004010',
    ];
    return els.join('*') + '~';
  }

  generateTransaction(transaction: X12Transaction): string {
    const lines: string[] = [];
    const separator = '*';
    const terminator = '~';

    // ST
    lines.push(`ST${separator}${transaction.transaction_type}${separator}${transaction.control_number}${terminator}`);

    for (const seg of transaction.segments) {
      lines.push(`${seg.code}${separator}${seg.elements.join(separator)}${terminator}`);
    }

    // SE
    lines.push(`SE${separator}${transaction.segments.length + 2}${separator}${transaction.control_number}${terminator}`);

    return lines.join('');
  }

  private generateControlNumber(): string {
    return Math.floor(100000000 + Math.random() * 900000000).toString();
  }
}
