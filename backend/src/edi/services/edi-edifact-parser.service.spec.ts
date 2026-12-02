import { EdiEdifactParserService } from './edi-edifact-parser.service';

describe('EdiEdifactParserService', () => {
  let service: EdiEdifactParserService;

  beforeEach(() => {
    service = new EdiEdifactParserService();
  });

  it('parses a minimal EDIFACT ORDERS interchange', () => {
    const payload =
      "UNB+UNOA:3+SENDERID+RECEIVERID+240101:1200+000000001++ORDERS++1'" +
      "UNG+ORDERS+SENDERID+RECEIVERID+240101:1200+1+UN+D:96A'" +
      "UNH+0001+ORDERS:D:96A:UN'" +
      'BGM+220+PO-12345+9' +
      "'" +
      "DTM+137:20240101:102'" +
      "NAD+BY+BUYER NAME::92+BUYER-ID'" +
      'LIN+1++BP:SKU-001' +
      "'" +
      "UNT+6+0001'" +
      'UNE+1+1' +
      "'" +
      "UNZ+1+000000001'";

    const result = service.parse(payload);

    expect(result.standard).toBe('EDIFACT');
    expect(result.interchange.control_id).toBe('000000001');
    expect(result.interchange.sender_id).toBe('SENDERID');
    expect(result.interchange.receiver_id).toBe('RECEIVERID');
    expect(result.functional_group).not.toBeNull();
    expect(result.transactions.length).toBe(1);

    const tx = result.transactions[0];
    expect(tx.transaction_type).toBe('ORDERS');
    expect(tx.control_number).toBe('0001');
    expect(tx.reference_number).toBe('PO-12345');
    expect(tx.parsed_data.document_number).toBe('PO-12345');
    expect(tx.acknowledgment_required).toBe(true);
  });

  it('throws on empty payload', () => {
    expect(() => service.parse('')).toThrow('Empty EDIFACT payload');
  });

  it('throws when UNB header is missing', () => {
    expect(() => service.parse("UNH+1+ORDERS:D:96A:UN'")).toThrow('Missing UNB interchange header');
  });

  it('generates an EDIFACT interchange string', () => {
    const interchange = service['generateInterchange']({
      control_id: 'CTL123',
      sender_id: 'SENDER',
      receiver_id: 'RECEIVER',
      date: '20240101',
      time: '120000',
      version: '3',
    } as any);
    expect(interchange).toContain('UNB');
    expect(interchange).toContain('CTL123');
  });

  it('generates an EDIFACT transaction with segments', () => {
    const tx = service['generateTransaction']({
      control_number: '0001',
      transaction_type: 'ORDERS',
      segments: [
        { code: 'BGM', elements: ['220', 'PO-1', '9'] },
        { code: 'UNT', elements: ['2', '0001'] },
      ],
    } as any);
    expect(tx).toContain("UNH+0001+ORDERS'");
    expect(tx).toContain("BGM+220+PO-1+9'");
    expect(tx).toContain("UNT+4+0001'");
  });
});
