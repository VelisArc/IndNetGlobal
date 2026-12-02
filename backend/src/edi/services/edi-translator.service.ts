import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EdiTradingPartner } from '../entities/edi-trading-partner.entity';
import { EdiMapping } from '../entities/edi-mapping.entity';

export type TranslateToDomainInput = {
  standard: 'X12' | 'EDIFACT' | 'TRADACOMS';
  transaction_type: string;
  parsed_data: Record<string, any>;
  segments: Array<{ code: string; elements: Array<string> }>;
};

export type TranslateToDomainResult = {
  entity_type: string;
  entity_id: string;
  domain_data: Record<string, any>;
};

export type TranslateToEdiInput = {
  standard: 'X12' | 'EDIFACT' | 'TRADACOMS';
  transaction_type: string;
  data: Record<string, any>;
  mapping: EdiMapping | null;
  partner: EdiTradingPartner;
};

export type TranslateToEdiResult = {
  edi: string;
  interchange: any;
  transactions: Array<{
    control_number: string;
    transaction_type: string;
    reference_number: string | null;
    segments: Array<{ code: string; elements: Array<string> }>;
    parsed_data: Record<string, any>;
  }>;
};

@Injectable()
export class EdiTranslatorService {
  private readonly logger = new Logger(EdiTranslatorService.name);

  constructor(
    @InjectRepository(EdiMapping)
    private readonly mappingRepo: Repository<EdiMapping>,
  ) {}

  async toDomain(input: TranslateToDomainInput): Promise<TranslateToDomainResult> {
    const { transaction_type, standard, parsed_data } = input;

    let entity_type: string;
    let domain_data: Record<string, any>;

    if (standard === 'X12') {
      const result = this.translateX12ToDomain(transaction_type, parsed_data);
      entity_type = result.entity_type;
      domain_data = result.domain_data;
    } else if (standard === 'EDIFACT') {
      const result = this.translateEdifactToDomain(transaction_type, parsed_data);
      entity_type = result.entity_type;
      domain_data = result.domain_data;
    } else {
      throw new BadRequestException(`Unsupported standard for translation: ${standard}`);
    }

    return {
      entity_type,
      entity_id: domain_data.reference_number || domain_data.document_number || `EDI-${Date.now()}`,
      domain_data,
    };
  }

  async toEdi(input: TranslateToEdiInput): Promise<TranslateToEdiResult> {
    const { standard, transaction_type, data, mapping, partner } = input;

    let transactions: TranslateToEdiResult['transactions'];
    let interchange: any;

    if (standard === 'X12') {
      const result = this.buildX12(transaction_type, data, mapping, partner);
      interchange = result.interchange;
      transactions = result.transactions;
    } else if (standard === 'EDIFACT') {
      const result = this.buildEdifact(transaction_type, data, mapping, partner);
      interchange = result.interchange;
      transactions = result.transactions;
    } else {
      throw new BadRequestException(`Unsupported standard for generation: ${standard}`);
    }

    const edi = this.renderEdi(standard, interchange, transactions);

    return { edi, interchange, transactions };
  }

  // ------------------------------------------------------------------
  // X12 translation
  // ------------------------------------------------------------------

  private translateX12ToDomain(
    transactionType: string,
    parsedData: Record<string, any>,
  ): { entity_type: string; domain_data: Record<string, any> } {
    if (transactionType === '850') {
      return {
        entity_type: 'purchase_order',
        domain_data: {
          document_type: 'purchase_order',
          po_number: parsedData.purchase_order_number,
          po_type: parsedData.purchase_order_type,
          order_date: parsedData.date,
          parties: parsedData.parties || [],
          contacts: parsedData.contact || [],
          line_items: parsedData.line_items || [],
          source: 'EDI_X12_850',
        },
      };
    }
    if (transactionType === '810') {
      return {
        entity_type: 'invoice',
        domain_data: {
          document_type: 'invoice',
          invoice_number: parsedData.purchase_order_number,
          invoice_date: parsedData.date,
          parties: parsedData.parties || [],
          line_items: parsedData.line_items || [],
          source: 'EDI_X12_810',
        },
      };
    }
    if (transactionType === '856') {
      return {
        entity_type: 'advance_ship_notice',
        domain_data: {
          document_type: 'asn',
          asn_number: parsedData.purchase_order_number,
          ship_date: parsedData.date,
          parties: parsedData.parties || [],
          line_items: parsedData.line_items || [],
          source: 'EDI_X12_856',
        },
      };
    }
    return {
      entity_type: 'edi_document',
      domain_data: { ...parsedData, source: `EDI_X12_${transactionType}` },
    };
  }

  private translateEdifactToDomain(
    transactionType: string,
    parsedData: Record<string, any>,
  ): { entity_type: string; domain_data: Record<string, any> } {
    if (transactionType === 'ORDERS') {
      return {
        entity_type: 'purchase_order',
        domain_data: {
          document_type: 'purchase_order',
          po_number: parsedData.document_number,
          order_date: parsedData.dates?.[0]?.date,
          parties: parsedData.parties || [],
          line_items: parsedData.line_items || [],
          source: 'EDIFACT_ORDERS',
        },
      };
    }
    if (transactionType === 'INVOIC') {
      return {
        entity_type: 'invoice',
        domain_data: {
          document_type: 'invoice',
          invoice_number: parsedData.document_number,
          invoice_date: parsedData.dates?.[0]?.date,
          parties: parsedData.parties || [],
          line_items: parsedData.line_items || [],
          source: 'EDIFACT_INVOIC',
        },
      };
    }
    if (transactionType === 'DESADV') {
      return {
        entity_type: 'advance_ship_notice',
        domain_data: {
          document_type: 'asn',
          asn_number: parsedData.document_number,
          ship_date: parsedData.dates?.[0]?.date,
          parties: parsedData.parties || [],
          line_items: parsedData.line_items || [],
          source: 'EDIFACT_DESADV',
        },
      };
    }
    return {
      entity_type: 'edi_document',
      domain_data: { ...parsedData, source: `EDIFACT_${transactionType}` },
    };
  }

  // ------------------------------------------------------------------
  // X12 generation
  // ------------------------------------------------------------------

  private buildX12(
    transactionType: string,
    data: Record<string, any>,
    mapping: EdiMapping | null,
    partner: EdiTradingPartner,
  ): { interchange: any; functionalGroup?: any; transactions: TranslateToEdiResult['transactions'] } {
    const controlNumber = `EDI${Date.now()}`;
    const reference = data.reference_number || data.po_number || data.invoice_number || controlNumber;

    const interchange = {
      control_id: controlNumber,
      sender_id: 'INETGLOBAL',
      receiver_id: partner.partner_id || partner.id,
      date: new Date().toISOString().slice(2, 10).replace(/-/g, ''),
      time: new Date().toISOString().slice(11, 13) + new Date().toISOString().slice(14, 16),
      version: '00401',
      sender_qualifier: 'ZZ',
      receiver_qualifier: 'ZZ',
    };

    const functionalGroup = {
      control_id: controlNumber,
      sender_id: 'INETGLOBAL',
      receiver_id: partner.partner_id || partner.id,
      date: interchange.date,
      time: interchange.time,
      group_control_number: controlNumber,
      agency_code: 'X',
      version: '004010',
    };

    const segments: Array<{ code: string; elements: Array<string> }> = [];
    let transactionTypeCode = transactionType;

    if (transactionType === '850' || transactionType === 'ORDERS') {
      transactionTypeCode = '850';
      segments.push({
        code: 'BEG',
        elements: ['SA', 'NE', reference, data.order_date || new Date().toISOString().slice(0, 10)],
      });
      (data.parties || []).forEach((p: any) => {
        segments.push({ code: 'N1', elements: [p.code || 'BY', p.name || '', '92', p.id || ''] });
      });
      (data.line_items || []).forEach((item: any, idx: number) => {
        segments.push({
          code: 'PO1',
          elements: [
            String(idx + 1),
            String(item.quantity || 1),
            item.unit || 'EA',
            String(item.unit_price || 0),
            '',
            '',
            'BP',
            item.product_id || '',
          ],
        });
      });
      segments.push({ code: 'CTT', elements: [String((data.line_items || []).length)] });
    } else if (transactionType === '810' || transactionType === 'INVOIC') {
      transactionTypeCode = '810';
      segments.push({
        code: 'BIG',
        elements: [data.invoice_date || new Date().toISOString().slice(0, 10), reference],
      });
      (data.line_items || []).forEach((item: any, idx: number) => {
        segments.push({
          code: 'PO1',
          elements: [
            String(idx + 1),
            String(item.quantity || 1),
            item.unit || 'EA',
            String(item.unit_price || 0),
            '',
            '',
            'BP',
            item.product_id || '',
          ],
        });
      });
    } else if (transactionType === '856' || transactionType === 'DESADV') {
      transactionTypeCode = '856';
      segments.push({
        code: 'BSN',
        elements: ['00', reference, data.ship_date || new Date().toISOString().slice(0, 10)],
      });
      (data.line_items || []).forEach((item: any, idx: number) => {
        segments.push({
          code: 'PO1',
          elements: [
            String(idx + 1),
            String(item.quantity || 1),
            item.unit || 'EA',
            '',
            '',
            '',
            'BP',
            item.product_id || '',
          ],
        });
      });
    }

    const transaction: TranslateToEdiResult['transactions'][0] = {
      control_number: controlNumber,
      transaction_type: transactionTypeCode,
      reference_number: reference,
      segments,
      parsed_data: data,
    };

    return { interchange, functionalGroup, transactions: [transaction] };
  }

  // ------------------------------------------------------------------
  // EDIFACT generation
  // ------------------------------------------------------------------

  private buildEdifact(
    transactionType: string,
    data: Record<string, any>,
    mapping: EdiMapping | null,
    partner: EdiTradingPartner,
  ): { interchange: any; functionalGroup?: any; transactions: TranslateToEdiResult['transactions'] } {
    const controlNumber = `EDI${Date.now()}`;
    const reference = data.reference_number || data.po_number || data.invoice_number || controlNumber;

    const interchange = {
      control_id: controlNumber,
      sender_id: 'INETGLOBAL',
      receiver_id: partner.partner_id || partner.id,
      date: new Date().toISOString().slice(0, 10).replace(/-/g, ''),
      time: new Date().toISOString().slice(11, 16).replace(/:/g, ''),
      version: '3',
      recipient_ref: '',
      recipient_pwd: '',
      application_ref: '',
      priority: '',
      acknowledgement_request: '1',
      communications_agreement: '',
      test_indicator: '',
    };

    const functionalGroup = {
      control_id: controlNumber,
      sender_id: 'INETGLOBAL',
      receiver_id: partner.partner_id || partner.id,
      date: interchange.date,
      time: interchange.time,
      group_control_number: controlNumber,
      agency_code: 'UN',
      version: 'D:96A',
      message_type: transactionType,
    };

    const segments: Array<{ code: string; elements: Array<string> }> = [];
    let messageType = transactionType;

    if (transactionType === 'ORDERS' || transactionType === '850') {
      messageType = 'ORDERS';
      segments.push({ code: 'BGM', elements: ['220', reference, '9'] });
      segments.push({ code: 'DTM', elements: ['137', data.order_date || new Date().toISOString().slice(0, 10), '102'] });
      (data.parties || []).forEach((p: any) => {
        segments.push({ code: 'NAD', elements: [p.code || 'BY', p.name || '', '', p.id || ''] });
      });
      (data.line_items || []).forEach((item: any, idx: number) => {
        segments.push({ code: 'LIN', elements: [String(idx + 1), '', 'BP', item.product_id || ''] });
      });
    } else if (transactionType === 'INVOIC' || transactionType === '810') {
      messageType = 'INVOIC';
      segments.push({ code: 'BGM', elements: ['380', reference, '9'] });
      segments.push({ code: 'DTM', elements: ['137', data.invoice_date || new Date().toISOString().slice(0, 10), '102'] });
      (data.line_items || []).forEach((item: any, idx: number) => {
        segments.push({ code: 'LIN', elements: [String(idx + 1), '', 'BP', item.product_id || ''] });
      });
    } else if (transactionType === 'DESADV' || transactionType === '856') {
      messageType = 'DESADV';
      segments.push({ code: 'BGM', elements: ['351', reference, '9'] });
      segments.push({ code: 'DTM', elements: ['11', data.ship_date || new Date().toISOString().slice(0, 10), '102'] });
      (data.line_items || []).forEach((item: any, idx: number) => {
        segments.push({ code: 'LIN', elements: [String(idx + 1), '', 'BP', item.product_id || ''] });
      });
    }

    const transaction: TranslateToEdiResult['transactions'][0] = {
      control_number: controlNumber,
      transaction_type: messageType,
      reference_number: reference,
      segments,
      parsed_data: data,
    };

    return { interchange, functionalGroup, transactions: [transaction] };
  }

  // ------------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------------

  private renderEdi(
    standard: string,
    interchange: any,
    transactions: TranslateToEdiResult['transactions'],
  ): string {
    const lines: string[] = [];

    if (standard === 'X12') {
      lines.push(
        `ISA*00*          *00*          *ZZ*${interchange.sender_id.padEnd(15)}*ZZ*${interchange.receiver_id.padEnd(15)}*${interchange.date}*${interchange.time}*U*${interchange.version}*${interchange.control_id}*0*P*>~`,
      );
      lines.push(
        `GS*PO*${interchange.sender_id}*${interchange.receiver_id}*${interchange.date}*${interchange.time}*${interchange.control_id}*X*${interchange.version}~`,
      );
      for (const tx of transactions) {
        lines.push(`ST*${tx.transaction_type}*${tx.control_number}~`);
        for (const seg of tx.segments) {
          lines.push(`${seg.code}*${seg.elements.join('*')}~`);
        }
        lines.push(`SE*${tx.segments.length + 2}*${tx.control_number}~`);
      }
      lines.push(`GE*1*${interchange.control_id}~`);
      lines.push(`IEA*1*${interchange.control_id}~`);
    } else {
      lines.push(
        `UNB+UNOA:${interchange.version}+${interchange.sender_id}+${interchange.receiver_id}+${interchange.date}:${interchange.time}+${interchange.control_id}++${interchange.application_ref}++${interchange.acknowledgement_request}'`,
      );
      lines.push(
        `UNG+${functionalGroupMessageType(transactions)}+${interchange.sender_id}+${interchange.receiver_id}+${interchange.date}:${interchange.time}+${interchange.control_id}+UN+${interchange.version}'`,
      );
      for (const tx of transactions) {
        lines.push(`UNH+${tx.control_number}+${tx.transaction_type}'`);
        for (const seg of tx.segments) {
          lines.push(`${seg.code}+${seg.elements.join('+')}'`);
        }
        lines.push(`UNT+${tx.segments.length + 2}+${tx.control_number}'`);
      }
      lines.push(`UNE+1+${interchange.control_id}'`);
      lines.push(`UNZ+1+${interchange.control_id}'`);
    }

    return lines.join('\n');
  }
}

function functionalGroupMessageType(transactions: TranslateToEdiResult['transactions']): string {
  if (transactions.length === 0) return 'ORDERS';
  return transactions[0].transaction_type;
}
