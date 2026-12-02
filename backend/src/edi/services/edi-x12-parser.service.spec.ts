import { EdiX12ParserService } from './edi-x12-parser.service';

describe('EdiX12ParserService', () => {
  let service: EdiX12ParserService;

  beforeEach(() => {
    service = new EdiX12ParserService();
  });

  it('parses a minimal X12 850 purchase order interchange', () => {
    const payload =
      'ISA*00*          *00*          *ZZ*SENDERID      *ZZ*RECEIVERID    *240101*1200*U*00401*000000001*0*P*>~' +
      'GS*PO*SENDERID*RECEIVERID*20240101*1200*1*X*004010~' +
      'ST*850*0001~' +
      'BEG*SA*NE*PO-12345**20240101~' +
      'PO1*1*10*EA*10.50***BP*SKU-001~' +
      'CTT*1~' +
      'SE*5*0001~' +
      'GE*1*1~' +
      'IEA*1*000000001~';

    const result = service.parse(payload);

    expect(result.standard).toBe('X12');
    expect(result.interchange.control_id).toBe('000000001');
    expect(result.interchange.sender_id).toBe('SENDERID');
    expect(result.interchange.receiver_id).toBe('RECEIVERID');
    expect(result.functional_group).not.toBeNull();
    expect(result.functional_group!.group_control_number).toBe('1');
    expect(result.transactions.length).toBe(1);

    const tx = result.transactions[0];
    expect(tx.transaction_type).toBe('850');
    expect(tx.control_number).toBe('0001');
    expect(tx.reference_number).toBe('PO-12345');
    expect(tx.parsed_data.purchase_order_number).toBe('PO-12345');
    expect(tx.parsed_data.line_items.length).toBe(1);
    expect(tx.parsed_data.line_items[0].product_id).toBe('SKU-001');
    expect(tx.acknowledgment_required).toBe(true);
  });

  it('parses multiple transaction sets in one interchange', () => {
    const payload =
      'ISA*00*          *00*          *ZZ*A          *ZZ*B          *240101*1200*U*00401*000000002*0*P*>~' +
      'GS*PO*A*B*20240101*1200*2*X*004010~' +
      'ST*850*0010~' +
      'BEG*SA*NE*PO-10**20240101~' +
      'SE*3*0010~' +
      'ST*810*0020~' +
      'BIG*20240101*INV-10~' +
      'SE*3*0020~' +
      'GE*2*2~' +
      'IEA*2*000000002~';

    const result = service.parse(payload);
    expect(result.transactions.length).toBe(2);
    expect(result.transactions[0].transaction_type).toBe('850');
    expect(result.transactions[1].transaction_type).toBe('810');
    expect(result.functional_group!.transaction_count).toBe(2);
  });

  it('throws on empty payload', () => {
    expect(() => service.parse('')).toThrow('Empty EDI payload');
    expect(() => service.parse('   ')).toThrow('Empty EDI payload');
  });

  it('throws when ISA header is missing', () => {
    expect(() => service.parse('ST*850*001~SE*2*001~')).toThrow('Missing ISA interchange header');
  });

  it('generates an X12 interchange string', () => {
    const interchange = service['generateInterchange']({
      control_id: 'CTL123',
      sender_id: 'SENDER',
      receiver_id: 'RECEIVER',
      date: '240101',
      time: '1200',
      version: '00401',
      sender_qualifier: 'ZZ',
      receiver_qualifier: 'ZZ',
    } as any);
    expect(interchange).toContain('ISA');
    expect(interchange).toContain('CTL123');
  });

  it('generates an X12 transaction with segments', () => {
    const tx = service['generateTransaction']({
      control_number: '0001',
      transaction_type: '850',
      segments: [
        { code: 'BEG', elements: ['SA', 'NE', 'PO-1', '20240101'] },
        { code: 'CTT', elements: ['1'] },
      ],
    } as any);
    expect(tx).toContain('ST*850*0001~');
    expect(tx).toContain('BEG*SA*NE*PO-1*20240101~');
    expect(tx).toContain('SE*4*0001~');
  });
});
