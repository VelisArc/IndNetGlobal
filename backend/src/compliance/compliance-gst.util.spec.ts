import {
  computeInvoiceTotals,
  computeEwayBillValidity,
  ewayBillRequired,
  ewayBillValidityDays,
  financialYear,
  generateAckNumber,
  generateEwbNumber,
  generateIrn,
  gstinCheckDigit,
  round2,
  gstinPan,
  gstinStateCode,
  isInterState,
  isValidGstin,
  isValidGstinFormat,
  isValidGstRate,
  isValidHsnSac,
  itcMatchStatus,
  itcTaxTotal,
  itcVariance,
  placeOfSupplyLabel,
  resolveStateCode,
  splitLineTax,
  taxPeriod,
} from './compliance-gst.util';

/**
 * Check-digit vectors hand-computed with the published GSTN mod-36 algorithm
 * (alternating factor 1/2, quotient + remainder of the product divided by 36,
 * complemented modulo 36 over the base-36 alphabet).
 */
const VALID_GSTINS = [
  '27AAPFU0939F1ZV', // Maharashtra
  '29AAGCB7383J1Z4', // Karnataka
  '07AAACI1195H1ZO', // Delhi
  '06AABCT3518Q1Z0', // Haryana
];

describe('compliance-gst.util', () => {
  describe('isValidGstin', () => {
    it.each(VALID_GSTINS)('accepts checksum-valid GSTIN %s', (gstin) => {
      expect(isValidGstin(gstin)).toBe(true);
      expect(isValidGstin(gstin.toLowerCase())).toBe(true);
      expect(isValidGstin(`  ${gstin}  `)).toBe(true);
    });

    it('rejects a wrong check digit', () => {
      expect(isValidGstin('27AAPFU0939F1ZX')).toBe(false);
      expect(isValidGstin('27AAPFU0939F1ZZ')).toBe(false);
    });

    it('rejects malformed lengths, alphabets and state codes', () => {
      expect(isValidGstin('27AAPFU0939F1Z')).toBe(false);
      expect(isValidGstin('27AAPFU0939F1ZVV')).toBe(false);
      expect(isValidGstin('27AAPFU0939F1Z-')).toBe(false);
      expect(isValidGstin('99AAPFU0939F1ZV')).toBe(false);
      expect(isValidGstin('not-a-gstin')).toBe(false);
      expect(isValidGstin(undefined)).toBe(false);
      expect(isValidGstinFormat('27AAPFU0939F1ZV')).toBe(true);
    });

    it('computes the documented check digit for each vector', () => {
      expect(gstinCheckDigit('27AAPFU0939F1Z')).toBe('V');
      expect(gstinCheckDigit('29AAGCB7383J1Z')).toBe('4');
      expect(gstinCheckDigit('07AAACI1195H1Z')).toBe('O');
      expect(gstinCheckDigit('06AABCT3518Q1Z')).toBe('0');
    });

    it('accepts exactly one of the 36 possible check digits', () => {
      const body = '27AAPFU0939F1Z';
      const accepted = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
        .split('')
        .filter((ch) => isValidGstin(`${body}${ch}`));
      expect(accepted).toEqual(['V']);
    });
  });

  describe('gstin parsing', () => {
    it('extracts the state code and embedded PAN', () => {
      expect(gstinStateCode('29AAGCB7383J1Z4')).toBe('29');
      expect(gstinPan('29AAGCB7383J1Z4')).toBe('AAGCB7383J');
      expect(gstinStateCode('nonsense')).toBeNull();
      expect(gstinPan('29AAG')).toBeNull();
    });
  });

  describe('placeOfSupplyLabel / resolveStateCode', () => {
    it('labels statutory state and UT codes', () => {
      expect(placeOfSupplyLabel('27')).toBe('27 - Maharashtra');
      expect(placeOfSupplyLabel('07')).toBe('07 - Delhi');
      expect(placeOfSupplyLabel('29')).toBe('29 - Karnataka');
      expect(placeOfSupplyLabel('33')).toBe('33 - Tamil Nadu');
      expect(placeOfSupplyLabel('19')).toBe('19 - West Bengal');
      expect(placeOfSupplyLabel('24')).toBe('24 - Gujarat');
      expect(placeOfSupplyLabel('36')).toBe('36 - Telangana');
      expect(placeOfSupplyLabel('32')).toBe('32 - Kerala');
      expect(placeOfSupplyLabel('23')).toBe('23 - Madhya Pradesh');
      expect(placeOfSupplyLabel('08')).toBe('08 - Rajasthan');
      expect(placeOfSupplyLabel('06')).toBe('06 - Haryana');
      expect(placeOfSupplyLabel('09')).toBe('09 - Uttar Pradesh');
      expect(placeOfSupplyLabel('03')).toBe('03 - Punjab');
      expect(placeOfSupplyLabel('21')).toBe('21 - Odisha');
      expect(placeOfSupplyLabel('20')).toBe('20 - Jharkhand');
      expect(placeOfSupplyLabel('05')).toBe('05 - Uttarakhand');
      expect(placeOfSupplyLabel('02')).toBe('02 - Himachal Pradesh');
      expect(placeOfSupplyLabel('01')).toBe('01 - Jammu & Kashmir');
      expect(placeOfSupplyLabel('37')).toBe('37 - Andhra Pradesh');
      expect(placeOfSupplyLabel('04')).toBe('04 - Chandigarh');
      expect(placeOfSupplyLabel('10')).toBe('10 - Bihar');
      expect(placeOfSupplyLabel('11')).toBe('11 - Sikkim');
      expect(placeOfSupplyLabel('12')).toBe('12 - Arunachal Pradesh');
      expect(placeOfSupplyLabel('13')).toBe('13 - Nagaland');
      expect(placeOfSupplyLabel('14')).toBe('14 - Manipur');
      expect(placeOfSupplyLabel('15')).toBe('15 - Mizoram');
      expect(placeOfSupplyLabel('16')).toBe('16 - Tripura');
      expect(placeOfSupplyLabel('17')).toBe('17 - Meghalaya');
      expect(placeOfSupplyLabel('18')).toBe('18 - Assam');
      expect(placeOfSupplyLabel('22')).toBe('22 - Chhattisgarh');
      expect(placeOfSupplyLabel('30')).toBe('30 - Goa');
      expect(placeOfSupplyLabel('31')).toBe('31 - Lakshadweep');
      expect(placeOfSupplyLabel('34')).toBe('34 - Pondicherry');
      expect(placeOfSupplyLabel('35')).toBe('35 - Andaman & Nicobar');
      expect(placeOfSupplyLabel('38')).toBe('38 - Ladakh');
      expect(placeOfSupplyLabel('96')).toBe('96 - Other Country');
      expect(placeOfSupplyLabel('97')).toBe('97 - Other Territory');
    });

    it('accepts GSTINs, labels and state names', () => {
      expect(placeOfSupplyLabel('27AAPFU0939F1ZV')).toBe('27 - Maharashtra');
      expect(placeOfSupplyLabel('27 - Maharashtra')).toBe('27 - Maharashtra');
      expect(placeOfSupplyLabel('Maharashtra')).toBe('27 - Maharashtra');
      expect(placeOfSupplyLabel('Karnataka')).toBe('29 - Karnataka');
      expect(resolveStateCode('27AAPFU0939F1ZV')).toBe('27');
      expect(resolveStateCode('99 - Nowhere')).toBe('99');
      expect(resolveStateCode('')).toBeNull();
    });
  });

  describe('isInterState', () => {
    it('is inter-state when the buyer state differs from the place of supply', () => {
      expect(isInterState('27', '27')).toBe(false);
      expect(isInterState('27', '29')).toBe(true);
      expect(isInterState('27', '96')).toBe(true);
      expect(isInterState('27AAPFU0939F1ZV', '29AAGCB7383J1Z4')).toBe(true);
      expect(isInterState('27 - Maharashtra', '27 - Maharashtra')).toBe(false);
      expect(isInterState('', '29')).toBe(false);
    });
  });

  describe('splitLineTax', () => {
    it('charges CGST + SGST for an intra-state line', () => {
      const split = splitLineTax({
        taxable_value: 10000,
        gst_rate: 18,
        state_code: '27',
        buyer_state_code: '27',
      });
      expect(split.cgst).toBe(900);
      expect(split.sgst).toBe(900);
      expect(split.igst).toBe(0);
      expect(split.total_tax).toBe(1800);
      expect(split.inter_state).toBe(false);
    });

    it('charges IGST for an inter-state line', () => {
      const split = splitLineTax({
        taxable_value: 10000,
        gst_rate: 18,
        state_code: '27',
        buyer_state_code: '29',
      });
      expect(split.cgst).toBe(0);
      expect(split.sgst).toBe(0);
      expect(split.igst).toBe(1800);
      expect(split.total_tax).toBe(1800);
      expect(split.inter_state).toBe(true);
    });

    it('puts the odd paise of the half rate on CGST deterministically', () => {
      // 3.33 * 5% = 0.1665 -> rounds to 0.17 which is an odd paise split.
      const split = splitLineTax({
        taxable_value: 3.33,
        gst_rate: 5,
        state_code: '27',
        buyer_state_code: '27',
      });
      expect(round2(split.cgst + split.sgst)).toBe(split.total_tax);
      expect(split.cgst).toBeGreaterThanOrEqual(split.sgst);
      expect(split.cgst - split.sgst).toBeLessThanOrEqual(0.01);
    });

    it('adds compensation cess on top of GST in both regimes', () => {
      const intra = splitLineTax({
        taxable_value: 1000,
        gst_rate: 28,
        cess_rate: 1,
        state_code: '27',
        buyer_state_code: '27',
      });
      expect(intra.cgst).toBe(140);
      expect(intra.sgst).toBe(140);
      expect(intra.cess).toBe(10);

      const inter = splitLineTax({
        taxable_value: 1000,
        gst_rate: 28,
        cess_rate: 1,
        state_code: '27',
        buyer_state_code: '29',
      });
      expect(inter.igst).toBe(280);
      expect(inter.cess).toBe(10);
    });

    it('keeps nil-rated lines at zero tax', () => {
      const split = splitLineTax({
        taxable_value: 5000,
        gst_rate: 0,
        state_code: '27',
        buyer_state_code: '29',
      });
      expect(split).toEqual({
        cgst: 0,
        sgst: 0,
        igst: 0,
        cess: 0,
        total_tax: 0,
        inter_state: true,
      });
    });
  });

  describe('computeInvoiceTotals', () => {
    it('rolls line amounts into invoice totals', () => {
      const totals = computeInvoiceTotals([
        {
          taxable_value: 10000,
          gst_rate: 18,
          cgst_amount: 900,
          sgst_amount: 900,
          igst_amount: 0,
          cess_amount: 0,
        },
        {
          taxable_value: 5000,
          gst_rate: 5,
          cgst_amount: 125,
          sgst_amount: 125,
          igst_amount: 0,
          cess_amount: 0,
        },
      ]);
      expect(totals.line_count).toBe(2);
      expect(totals.taxable_total).toBe(15000);
      expect(totals.cgst_total).toBe(1025);
      expect(totals.sgst_total).toBe(1025);
      expect(totals.total_tax).toBe(2050);
      expect(totals.grand_total).toBe(17050);
    });

    it('returns zeroed totals for an empty invoice', () => {
      expect(computeInvoiceTotals([]).grand_total).toBe(0);
    });
  });

  describe('slab and HSN validation', () => {
    it('accepts only the statutory GST slabs', () => {
      for (const slab of [0, 0.1, 0.25, 1, 1.5, 3, 5, 7.5, 12, 18, 28]) {
        expect(isValidGstRate(slab)).toBe(true);
      }
      expect(isValidGstRate(2)).toBe(false);
      expect(isValidGstRate(15)).toBe(false);
      expect(isValidGstRate(28.5)).toBe(false);
      expect(isValidGstRate('abc')).toBe(false);
    });

    it('accepts 4, 6 and 8 digit HSN/SAC codes only', () => {
      expect(isValidHsnSac('8544')).toBe(true);
      expect(isValidHsnSac('854443')).toBe(true);
      expect(isValidHsnSac('998719')).toBe(true);
      expect(isValidHsnSac('85444300')).toBe(true);
      expect(isValidHsnSac('854')).toBe(false);
      expect(isValidHsnSac('85444')).toBe(false);
      expect(isValidHsnSac('8544A')).toBe(false);
      expect(isValidHsnSac('')).toBe(false);
    });
  });

  describe('eway bill rules', () => {
    it('requires an e-way bill above the Rs 50,000 threshold', () => {
      expect(ewayBillRequired(50001, 10)).toBe(true);
      expect(ewayBillRequired(150000, 600)).toBe(true);
      expect(ewayBillRequired(50000, 49)).toBe(false);
      expect(ewayBillRequired(20000, 10)).toBe(false);
      expect(ewayBillRequired(20000, 50)).toBe(true);
      expect(ewayBillRequired(20000, 120)).toBe(true);
    });

    it('validates for one day plus one day per 100 km', () => {
      expect(ewayBillValidityDays(0)).toBe(1);
      expect(ewayBillValidityDays(50)).toBe(2);
      expect(ewayBillValidityDays(100)).toBe(2);
      expect(ewayBillValidityDays(101)).toBe(3);
      expect(ewayBillValidityDays(350)).toBe(5);
      expect(ewayBillValidityDays(1000)).toBe(11);

      const generatedAt = new Date('2026-11-29T10:00:00.000Z');
      const validUntil = computeEwayBillValidity(generatedAt, 250);
      expect(ewayBillValidityDays(250)).toBe(4);
      expect(validUntil.toISOString()).toBe('2026-12-03T10:00:00.000Z');
    });
  });

  describe('periods, IRN and acknowledgement numbers', () => {
    it('derives the Indian financial year', () => {
      expect(financialYear(new Date('2026-11-29T00:00:00Z'))).toBe('2026-27');
      expect(financialYear(new Date('2027-03-31T00:00:00Z'))).toBe('2026-27');
      expect(financialYear(new Date('2027-04-01T00:00:00Z'))).toBe('2027-28');
      expect(financialYear('2026-04-01')).toBe('2026-27');
    });

    it('derives the YYYY-MM tax period', () => {
      expect(taxPeriod(new Date('2026-11-29T00:00:00Z'))).toBe('2026-11');
      expect(taxPeriod('2027-01-05')).toBe('2027-01');
    });

    it('hashes a stable 64 char uppercase IRN', () => {
      const irn = generateIrn({
        invoice_number: 'INV-20261129-0007',
        seller_gstin: '27AAPFU0939F1ZV',
        buyer_gstin: '29AAGCB7383J1Z4',
        financial_year: '2026-27',
        invoice_date: '2026-11-29',
        grand_total: 11800,
      });
      expect(irn).toHaveLength(64);
      expect(irn).toBe(irn.toUpperCase());
      expect(irn).toBe(generateIrn({
        invoice_number: 'INV-20261129-0007',
        seller_gstin: '27AAPFU0939F1ZV',
        buyer_gstin: '29AAGCB7383J1Z4',
        financial_year: '2026-27',
        invoice_date: '2026-11-29',
        grand_total: 11800,
      }));
      expect(irn).not.toBe(generateIrn({
        invoice_number: 'INV-20261129-0007',
        seller_gstin: '27AAPFU0939F1ZV',
        buyer_gstin: '29AAGCB7383J1Z4',
        financial_year: '2026-27',
        invoice_date: '2026-11-29',
        grand_total: 11801,
      }));
    });

    it('derives a deterministic 24 char base-36 ack number', () => {
      const ack = generateAckNumber('org-1|INV-20261129-0007');
      expect(ack).toHaveLength(24);
      expect(ack).toBe(ack.toUpperCase());
      expect(/^[0-9A-Z]{24}$/.test(ack)).toBe(true);
      expect(generateAckNumber('org-1|INV-20261129-0007')).toBe(ack);
      expect(generateAckNumber('org-1|INV-20261129-0008')).not.toBe(ack);
    });

    it('derives a 12 digit e-way bill number', () => {
      const ewbNo = generateEwbNumber('org-1|INV-20261129-0007|1764400000000');
      expect(ewbNo).toMatch(/^[0-9]{12}$/);
      expect(Number(ewbNo)).toBeGreaterThan(0);
      expect(generateEwbNumber('org-1|INV-20261129-0007|1764400000000')).toBe(ewbNo);
      expect(generateEwbNumber('org-1|INV-20261129-0008|1764400000000')).not.toBe(ewbNo);
    });
  });

  describe('ITC reconciliation maths', () => {
    it('classifies the books vs portal relationship', () => {
      expect(itcMatchStatus(1800, 1800)).toBe('matched');
      expect(itcMatchStatus(1800, 0)).toBe('missing_in_portal');
      expect(itcMatchStatus(0, 1800)).toBe('missing_in_books');
      expect(itcMatchStatus(0, 0)).toBe('unresolved');
      expect(itcMatchStatus(1800, 1815)).toBe('partial');
      expect(itcMatchStatus(1800, 2400)).toBe('value_variance');
    });

    it('computes variance and tax totals', () => {
      expect(itcVariance(1800, 1500)).toBe(300);
      expect(itcTaxTotal({ cgst: 900, sgst: 900, igst: 0, cess: 10 })).toBe(1810);
    });
  });
});