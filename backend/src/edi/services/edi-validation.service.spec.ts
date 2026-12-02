import { EdiValidationService } from './edi-validation.service';

describe('EdiValidationService', () => {
  let service: EdiValidationService;

  beforeEach(() => {
    service = new EdiValidationService();
  });

  it('validates a well-formed X12 interchange', async () => {
    const payload =
      'ISA*00*          *00*          *ZZ*SEND      *ZZ*RECV      *240101*1200*U*00401*000000001*0*P*>~' +
      'GS*PO*SEND*RECV*20240101*1200*1*X*004010~' +
      'ST*850*001~' +
      'SE*2*001~' +
      'GE*1*1~' +
      'IEA*1*000000001~';

    const result = await service.validateEdi(payload, 'X12');
    expect(result.valid).toBe(true);
    expect(result.errors.length).toBe(0);
  });

  it('rejects an empty X12 payload', async () => {
    const result = await service.validateEdi('', 'X12');
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === 'EDI-EMPTY')).toBe(true);
  });

  it('flags a missing ISA header', async () => {
    const result = await service.validateEdi('ST*850*001~', 'X12');
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === 'EDI-MISSING-ISA')).toBe(true);
  });

  it('flags a missing IEA trailer', async () => {
    const result = await service.validateEdi('ISA*00*          *00*          *ZZ*A      *ZZ*B      *240101*1200*U*00401*000000001*0*P*>~', 'X12');
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === 'EDI-MISSING-IEA')).toBe(true);
  });

  it('validates a well-formed EDIFACT interchange', async () => {
    const payload =
      "UNB+UNOA:3+SEND+RECV+240101:1200+000000001++ORDERS++1'" +
      "UNZ+1+000000001'";

    const result = await service.validateEdi(payload, 'EDIFACT');
    expect(result.valid).toBe(true);
    expect(result.errors.length).toBe(0);
  });

  it('flags a missing UNB header for EDIFACT', async () => {
    const result = await service.validateEdi("UNH+1+ORDERS:D:96A:UN'", 'EDIFACT');
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === 'EDI-MISSING-UNB')).toBe(true);
  });

  it('validates a transaction set with required segments', async () => {
    const result = await service.validateTransactionSet('850', [
      { code: 'ST', elements: ['850', '001'] },
      { code: 'BEG', elements: ['SA', 'NE', 'PO-1', '', '20240101'] },
      { code: 'SE', elements: ['2', '001'] },
    ]);
    expect(result.valid).toBe(true);
  });

  it('flags missing required segments in a transaction set', async () => {
    const result = await service.validateTransactionSet('850', [
      { code: 'ST', elements: ['850', '001'] },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === 'EDI-MISSING-BEG')).toBe(true);
  });

  it('flags insufficient elements in a segment', async () => {
    const result = await service.validateTransactionSet('810', [
      { code: 'BIG', elements: ['20240101'] },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === 'EDI-INSUFFICIENT-ELEMENTS')).toBe(true);
  });

  it('validates a 997 acknowledgment', async () => {
    const result = await service.validateAcknowledgment('997', 'ST*997*001~AK9*1*1*0*0*A~SE*3*001~');
    expect(result.valid).toBe(true);
  });

  it('flags missing AK9 in a 997', async () => {
    const result = await service.validateAcknowledgment('997', 'ST*997*001~SE*2*001~');
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === 'EDI-ACK-MISSING-AK9')).toBe(true);
  });
});
