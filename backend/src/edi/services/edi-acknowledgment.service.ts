import {
  Injectable,
  Logger,
  BadRequestException,
} from '@nestjs/common';

export type GenerateFunctionalAckInput = {
  organization_id: string;
  partner_id?: string;
  original_interchange_id: string;
  standard: 'X12' | 'EDIFACT' | 'TRADACOMS';
  result: 'A' | 'E' | 'R' | 'P';
  note?: string;
  transactions: Array<{
    id: string;
    transaction_id: string;
    transaction_type: string;
    reference_number: string | null;
    status: string;
    validation_errors?: Array<{ segment: string; element: number; code: string; message: string }>;
  }>;
};

export type GenerateFunctionalAckResult = {
  id: string;
  ack_type: string;
  ack_control_number: string;
  result: 'A' | 'E' | 'R' | 'P';
  status: string;
  payload: string;
  transaction_results: Array<{
    transaction_id: string;
    transaction_type: string;
    result: 'A' | 'E' | 'R' | 'P';
    errors: Array<{ segment: string; element?: number; code: string; message: string }>;
  }>;
};

@Injectable()
export class EdiAcknowledgmentService {
  private readonly logger = new Logger(EdiAcknowledgmentService.name);

  async generateFunctionalAck(input: GenerateFunctionalAckInput): Promise<GenerateFunctionalAckResult> {
    const { organization_id, standard, result, note, transactions } = input;

    const ackControlNumber = `ACK-${Date.now()}`;
    const accepted = result === 'A';
    const rejected = result === 'R';
    const errored = result === 'E';

    const transactionResults = transactions.map((tx) => {
      const txErrors = (tx.validation_errors || []).filter((e) => e.code);
      const txResult: 'A' | 'E' | 'R' | 'P' = txErrors.length > 0 ? 'E' : result;
      return {
        transaction_id: tx.transaction_id,
        transaction_type: tx.transaction_type,
        result: txResult,
        errors: txErrors.map((e) => ({
          segment: e.segment,
          element: e.element,
          code: e.code,
          message: e.message,
        })),
      };
    });

    const allAccepted = transactionResults.every((t) => t.result === 'A');
    const anyRejected = transactionResults.some((t) => t.result === 'R');
    const anyError = transactionResults.some((t) => t.result === 'E');

    let ackResult: 'A' | 'E' | 'R' | 'P';
    if (anyRejected) ackResult = 'R';
    else if (anyError) ackResult = 'E';
    else if (allAccepted) ackResult = 'A';
    else ackResult = 'P';

    let payload: string;
    let ackType: string;

    if (standard === 'X12') {
      ackType = '997';
      payload = this.renderX12FunctionalAck(ackControlNumber, ackResult, transactionResults, note);
    } else {
      ackType = 'CONTRL';
      payload = this.renderEdifactContrl(ackControlNumber, ackResult, transactionResults, note);
    }

    return {
      id: `ack-${ackControlNumber}`,
      ack_type: ackType,
      ack_control_number: ackControlNumber,
      result: ackResult,
      status: 'PENDING',
      payload,
      transaction_results: transactionResults,
    };
  }

  async generatePoAcknowledgment(input: {
    organization_id: string;
    partner_id?: string;
    original_po_number: string;
    result: 'AC' | 'RJ' | 'AC_WE'; // accepted, rejected, accepted with exceptions
    note?: string;
  }): Promise<GenerateFunctionalAckResult> {
    const ackControlNumber = `POACK-${Date.now()}`;
    const payload = this.renderX12PoAck(ackControlNumber, input.original_po_number, input.result, input.note);
    return {
      id: `poack-${ackControlNumber}`,
      ack_type: '855',
      ack_control_number: ackControlNumber,
      result: input.result === 'AC' ? 'A' : input.result === 'RJ' ? 'R' : 'P',
      status: 'PENDING',
      payload,
      transaction_results: [{
        transaction_id: input.original_po_number,
        transaction_type: '850',
        result: input.result === 'AC' ? 'A' : input.result === 'RJ' ? 'R' : 'P',
        errors: [],
      }],
    };
  }

  async generateMdns(input: {
    organization_id: string;
    partner_id?: string;
    original_message_id: string;
    disposition: 'dispatched' | 'processed' | 'deleted' | 'denied';
  }): Promise<{ id: string; payload: string; disposition: string }> {
    const mdnId = `MDN-${Date.now()}`;
    const payload = `MIME-Version: 1.0\nContent-Type: multipart/report; report-type=disposition-notification\n\nOriginal-Message-ID: ${input.original_message_id}\nDisposition: ${input.disposition}\n`;
    return {
      id: `mdn-${mdnId}`,
      payload,
      disposition: input.disposition,
    };
  }

  // ------------------------------------------------------------------
  // X12 997 Functional Acknowledgment
  // ------------------------------------------------------------------

  private renderX12FunctionalAck(
    controlNumber: string,
    result: 'A' | 'E' | 'R' | 'P',
    transactionResults: GenerateFunctionalAckResult['transaction_results'],
    note?: string,
  ): string {
    const lines: string[] = [];
    const now = new Date();
    const date = now.toISOString().slice(2, 10).replace(/-/g, '');
    const time = now.toISOString().slice(11, 13) + now.toISOString().slice(14, 16);

    // AK1 - Functional Group Response
    const functionalGroupCode = transactionResults.length > 0 ? transactionResults[0].transaction_type : 'PO';
    lines.push(`ISA*00*          *00*          *ZZ*INETGLOBAL           *ZZ*PARTNER            *${date}*${time}*U*00401*${controlNumber}*0*P*>~`);
    lines.push(`GS*FA*INETGLOBAL*PARTNER*${date}*${time}*${controlNumber}*X*004010~`);
    lines.push(`ST*997*${controlNumber}~`);
    lines.push(`AK1*${functionalGroupCode}*${controlNumber}~`);

    // AK9 - Functional Group Response Summary
    const acceptedCount = transactionResults.filter((t) => t.result === 'A').length;
    const rejectedCount = transactionResults.filter((t) => t.result === 'R').length;
    const errorCount = transactionResults.filter((t) => t.result === 'E').length;
    const totalCount = transactionResults.length;

    let ak9Result = 'A';
    if (rejectedCount > 0) ak9Result = 'R';
    else if (errorCount > 0) ak9Result = 'E';
    else if (acceptedCount === totalCount) ak9Result = 'A';
    else ak9Result = 'P';

    lines.push(`AK9*${totalCount}*${acceptedCount}*${rejectedCount}*${errorCount}*${ak9Result}~`);

    for (const tx of transactionResults) {
      lines.push(`AK2*${tx.transaction_type}*${tx.transaction_id}~`);
      if (tx.errors.length > 0) {
        lines.push(`AK3*${tx.errors[0].segment}*1~`);
        lines.push(`AK4*${tx.errors[0].element}*${tx.errors[0].code}*${tx.errors[0].message}~`);
      }
    }

    lines.push(`SE*${lines.length + 2}*${controlNumber}~`);
    lines.push(`GE*1*${controlNumber}~`);
    lines.push(`IEA*1*${controlNumber}~`);

    return lines.join('\n');
  }

  // ------------------------------------------------------------------
  // X12 855 Purchase Order Acknowledgment
  // ------------------------------------------------------------------

  private renderX12PoAck(
    controlNumber: string,
    originalPoNumber: string,
    result: 'AC' | 'RJ' | 'AC_WE',
    note?: string,
  ): string {
    const lines: string[] = [];
    const now = new Date();
    const date = now.toISOString().slice(2, 10).replace(/-/g, '');
    const time = now.toISOString().slice(11, 13) + now.toISOString().slice(14, 16);

    lines.push(`ISA*00*          *00*          *ZZ*INETGLOBAL           *ZZ*PARTNER            *${date}*${time}*U*00401*${controlNumber}*0*P*>~`);
    lines.push(`GS*PO*INETGLOBAL*PARTNER*${date}*${time}*${controlNumber}*X*004010~`);
    lines.push(`ST*855*${controlNumber}~`);
    lines.push(`BAK*00*${result}*${originalPoNumber}*${date}~`);
    if (note) {
      lines.push(`N9*PD*${note}~`);
    }
    lines.push(`SE*${lines.length + 2}*${controlNumber}~`);
    lines.push(`GE*1*${controlNumber}~`);
    lines.push(`IEA*1*${controlNumber}~`);

    return lines.join('\n');
  }

  // ------------------------------------------------------------------
  // EDIFACT CONTRL
  // ------------------------------------------------------------------

  private renderEdifactContrl(
    controlNumber: string,
    result: 'A' | 'E' | 'R' | 'P',
    transactionResults: GenerateFunctionalAckResult['transaction_results'],
    note?: string,
  ): string {
    const lines: string[] = [];
    const now = new Date();
    const date = now.toISOString().slice(0, 10).replace(/-/g, '');
    const time = now.toISOString().slice(11, 16).replace(/:/g, '');

    lines.push(`UNB+UNOA:3+INETGLOBAL+PARTNER+${date}:${time}+${controlNumber}++${note || ''}++1'`);
    lines.push(`UNG+CONTRL+INETGLOBAL+PARTNER+${date}:${time}+${controlNumber}+UN+D:96A'`);
    lines.push(`UNH+${controlNumber}+CONTRL:D:96A:UN'`);
    lines.push(`UCI+${controlNumber}++${result === 'A' ? '7' : result === 'R' ? '4' : result === 'E' ? '8' : '5'}'`);

    for (const tx of transactionResults) {
      lines.push(`UCI+${tx.transaction_id}++${tx.transaction_type}'`);
    }

    lines.push(`UNT+${lines.length + 2}+${controlNumber}'`);
    lines.push(`UNE+1+${controlNumber}'`);
    lines.push(`UNZ+1+${controlNumber}'`);

    return lines.join('\n');
  }
}
