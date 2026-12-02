import {
  buildIso20022Pain001,
  buildRunTotals,
  computeExecutionDate,
  escapeXml,
  formatAmount,
  generateEndToEndId,
  generatePaymentNumber,
  generateRunNumber,
  padSeq,
  round2,
  sumAmounts,
  validateBic,
  validateIban,
} from './payment-math.util';

describe('payment-math: round2', () => {
  it('rounds to two decimals', () => {
    expect(round2(10.005)).toBe(10.01);
    expect(round2(10.004)).toBe(10);
    expect(round2(0)).toBe(0);
    expect(round2('1234.567')).toBe(1234.57);
    expect(round2(null as unknown)).toBe(0);
    expect(round2(undefined as unknown)).toBe(0);
  });
});

describe('payment-math: sumAmounts', () => {
  it('sums finite amounts and ignores non-finite', () => {
    expect(sumAmounts([10, 20, 30])).toBe(60);
    expect(sumAmounts([10.005, 20.005, 'abc', null, undefined])).toBe(30.02);
    expect(sumAmounts([])).toBe(0);
  });
});

describe('payment-math: buildRunTotals', () => {
  it('aggregates count and total', () => {
    const payments = [
      { amount: 100 },
      { amount: 250.5 },
      { amount: 'not-a-number' },
      { amount: null },
    ];
    expect(buildRunTotals(payments)).toEqual({ count: 2, total: 350.5 });
    expect(buildRunTotals([])).toEqual({ count: 0, total: 0 });
  });
});

describe('payment-math: validateIban', () => {
  it('accepts valid IBANs and rejects invalid', () => {
    expect(validateIban('GB29NWBK60161331926819')).toBe(true);
    expect(validateIban('DE89370400440532013000')).toBe(true);
    expect(validateIban('')).toBe(false);
    expect(validateIban(null as unknown)).toBe(false);
    expect(validateIban('INVALID!')).toBe(false);
    expect(validateIban('GB')).toBe(false);
  });
});

describe('payment-math: validateBic', () => {
  it('accepts 8 and 11 char BICs', () => {
    expect(validateBic('DEUTDEFF')).toBe(true);
    expect(validateBic('DEUTDEFF500')).toBe(true);
    expect(validateBic('')).toBe(false);
    expect(validateBic('TOOSHORT')).toBe(false);
    expect(validateBic(null as unknown)).toBe(false);
  });
});

describe('payment-math: escapeXml', () => {
  it('escapes XML entities', () => {
    expect(escapeXml('a & b < c')).toBe('a &amp; b &lt; c');
    expect(escapeXml(null)).toBe('');
    expect(escapeXml(undefined)).toBe('');
    expect(escapeXml(42)).toBe('42');
  });
});

describe('payment-math: sequencing', () => {
  it('pads and generates run/payment numbers', () => {
    expect(padSeq(7)).toBe('000007');
    expect(padSeq(7, 3)).toBe('007');
    expect(generateRunNumber(1, 2026)).toBe('PAYRUN-2026-000001');
    expect(generateRunNumber(999999)).toMatch(/^PAYRUN-\d{4}-999999$/);
    expect(generatePaymentNumber(5)).toMatch(/^PAY-\d{4}-000005$/);
    expect(generateEndToEndId(1)).toBe('E2E000000000000001');
  });
});

describe('payment-math: computeExecutionDate', () => {
  it('returns a future date string', () => {
    const date = computeExecutionDate(1);
    expect(/^\d{4}-\d{2}-\d{2}$/.test(date)).toBe(true);
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    expect(date).toBe(tomorrow.toISOString().slice(0, 10));
    expect(computeExecutionDate(0)).toBe(new Date().toISOString().slice(0, 10));
  });
});

describe('payment-math: formatAmount', () => {
  it('formats with currency and two decimals', () => {
    expect(formatAmount(1234.5, 'INR')).toBe('INR 1,234.50');
    expect(formatAmount(0, 'USD')).toBe('USD 0.00');
  });
});

describe('payment-math: buildIso20022Pain001', () => {
  const payments = [
    {
      paymentNumber: 'PAY-2026-000001',
      endToEndId: 'E2E000000000000001',
      amount: 1000,
      currency: 'INR',
      mandatedExecutionDate: '2026-12-02',
      beneficiaryName: 'Acme Corp',
      beneficiaryAccount: '1234567890',
      beneficiaryBicSwift: 'DEUTDEFF',
      beneficiaryIban: 'DE89370400440532013000',
      paymentReference: 'INV-1001',
    },
    {
      paymentNumber: 'PAY-2026-000002',
      endToEndId: 'E2E000000000000002',
      amount: 250.75,
      currency: 'INR',
      beneficiaryName: 'Vendor Ltd',
      beneficiaryAccount: null,
      beneficiaryBank: null,
      beneficiaryBicSwift: null,
      beneficiaryIban: null,
      paymentReference: null,
    },
  ];

  it('produces a valid pain.001 document with correct counts and sum', () => {
    const result = buildIso20022Pain001({
      messageId: 'MSG-001',
      creationDateTime: '2026-12-01T10:00:00Z',
      initiatingParty: 'IndNet Global',
      debtorIban: 'GB29NWBK60161331926819',
      debtorBic: 'NWBKGB2L',
      payments,
    });

    expect(result.xml).toContain('urn:iso:std:iso:20022:tech:xsd:pain.001.001.03');
    expect(result.xml).toContain('CstmrCdtTrfInitn');
    expect(result.xml).toContain('PAY-2026-000001');
    expect(result.xml).toContain('PAY-2026-000002');
    expect(result.xml).toContain('E2E000000000000001');
    expect(result.xml).toContain('1000.00');
    expect(result.xml).toContain('250.75');
    expect(result.xml).toContain('IndNet Global');
    expect(result.recordCount).toBe(2);
    expect(result.controlSum).toBe(1250.75);
    expect(result.xml.match(/<CdtTrfTxInf>/g)?.length).toBe(2);
  });

  it('escapes XML-special characters in party names', () => {
    const result = buildIso20022Pain001({
      messageId: 'MSG-002',
      creationDateTime: '2026-12-01T10:00:00Z',
      initiatingParty: 'A&B <C>',
      debtorIban: null,
      debtorBic: null,
      payments: [
        {
          ...payments[0],
          beneficiaryName: 'X & Y <Z>',
          paymentReference: 'ref & "q"',
        },
      ],
    });
    expect(result.xml).toContain('A&amp;B &lt;C&gt;');
    expect(result.xml).toContain('X &amp; Y &lt;Z&gt;');
    expect(result.xml).toContain('ref &amp; &quot;q&quot;');
  });
});
