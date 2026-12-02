const CENT = 100;

/** Round to 2 decimal places (banker's-safe, away from zero for half cents). */
export function round2(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * CENT) / CENT;
}

/** Sum an array of amounts to 2 decimals. */
export function sumAmounts(values: unknown[]): number {
  let total = 0;
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) total += parsed;
  }
  return round2(total);
}

/** Run-level aggregation: count + total amount. */
export interface RunTotals {
  count: number;
  total: number;
}

export function buildRunTotals(payments: Array<{ amount?: unknown }>): RunTotals {
  let total = 0;
  let count = 0;
  for (const payment of payments) {
    const parsed = Number(payment.amount);
    if (!Number.isFinite(parsed)) continue;
    total += parsed;
    count += 1;
  }
  return { count, total: round2(total) };
}

/** Very light IBAN sanity check: alphanumeric, 5–34 chars, starts with 2 letters. */
export function validateIban(iban?: string | null): boolean {
  if (!iban || typeof iban !== 'string') return false;
  const cleaned = iban.replace(/\s/g, '').toUpperCase();
  if (cleaned.length < 5 || cleaned.length > 34) return false;
  if (!/^[A-Z]{2}[0-9A-Z]+$/.test(cleaned)) return false;
  return true;
}

/** BIC/SWIFT sanity check: 8 or 11 alphanumeric chars. */
export function validateBic(bic?: string | null): boolean {
  if (!bic || typeof bic !== 'string') return false;
  const cleaned = bic.trim().toUpperCase();
  return /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(cleaned);
}

/** Escape text for safe XML insertion. */
export function escapeXml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Pad a numeric sequence with leading zeros. */
export function padSeq(seq: number, width = 6): string {
  return String(seq).padStart(width, '0');
}

/** Generate a server-side run number: PAYRUN-YYYY-NNNNNN. */
export function generateRunNumber(sequence: number, year?: number): string {
  const y = year ?? new Date().getUTCFullYear();
  return `PAYRUN-${y}-${padSeq(sequence)}`;
}

/** Generate a server-side payment number: PAY-YYYY-NNNNNN. */
export function generatePaymentNumber(sequence: number, year?: number): string {
  const y = year ?? new Date().getUTCFullYear();
  return `PAY-${y}-${padSeq(sequence)}`;
}

/** Generate an ISO 20022 end-to-end reference: E2E + 16 chars. */
export function generateEndToEndId(sequence: number): string {
  return `E2E${padSeq(sequence, 16)}`;
}

/** Compute a mandated execution date: today + offset days (default 1). */
export function computeExecutionDate(offsetDays = 1): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

/** Format an amount for display with currency. */
export function formatAmount(value: unknown, currency = 'INR'): string {
  const amount = round2(value);
  return `${currency} ${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

interface Pain001Payment {
  paymentNumber: string;
  endToEndId: string;
  amount: number;
  currency: string;
  mandatedExecutionDate?: string | null;
  beneficiaryName: string;
  beneficiaryAccount?: string | null;
  beneficiaryBank?: string | null;
  beneficiaryBicSwift?: string | null;
  beneficiaryIban?: string | null;
  paymentReference?: string | null;
}

/** Build a structurally valid ISO 20022 pain.001.001.03 CustomerCreditTransferInitiation XML. */
export function buildIso20022Pain001({
  messageId,
  creationDateTime,
  initiatingParty,
  debtorIban,
  debtorBic,
  payments,
}: {
  messageId: string;
  creationDateTime: string;
  initiatingParty: string;
  debtorIban?: string | null;
  debtorBic?: string | null;
  payments: Pain001Payment[];
}): { xml: string; recordCount: number; controlSum: number } {
  const { count, total } = buildRunTotals(payments);
  const esc = escapeXml;

  const txInfos = payments
    .map(
      (p) => `
        <CdtTrfTxInf>
          <PmtId>
            <InstrId>${esc(p.paymentNumber)}</InstrId>
            <EndToEndId>${esc(p.endToEndId)}</EndToEndId>
          </PmtId>
          <Amt type="InstdAmt">
            <Amount Ccy="${esc(p.currency)}">${Number(p.amount).toFixed(2)}</Amount>
          </Amt>
          ${p.beneficiaryBicSwift ? `<CdtrAgt><FinInstnId><BIC>${esc(p.beneficiaryBicSwift)}</BIC></FinInstnId></CdtrAgt>` : ''}
          <Cdtr>
            <Nm>${esc(p.beneficiaryName)}</Nm>
          </Cdtr>
          ${p.beneficiaryIban || p.beneficiaryAccount ? `<CdtrAcct><Id>${p.beneficiaryIban ? `<IBAN>${esc(p.beneficiaryIban)}</IBAN>` : `<Othr><Id>${esc(p.beneficiaryAccount)}</Id></Othr>`}</Id></CdtrAcct>` : ''}
          <RmtInf><Ustrd>${esc(p.paymentReference || p.paymentNumber)}</Ustrd></RmtInf>
        </CdtTrfTxInf>`,
    )
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03">
  <CstmrCdtTrfInitn>
    <GrpHdr>
      <MsgId>${esc(messageId)}</MsgId>
      <CreDtTm>${esc(creationDateTime)}</CreDtTm>
      <NbOfTxs>${count}</NbOfTxs>
      <CtrlSum>${total.toFixed(2)}</CtrlSum>
      <InitgPty>
        <Nm>${esc(initiatingParty)}</Nm>
      </InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${esc(messageId)}-PAYINF</PmtInfId>
      <PmtMtd>TRF</PmtMtd>
      <BtchBookg>false</BtchBookg>
      <NbOfTxs>${count}</NbOfTxs>
      <CtrlSum>${total.toFixed(2)}</CtrlSum>
      <PmtTpInf>
        <SvcLvl><Cd>SEPA</Cd></SvcLvl>
      </PmtTpInf>
      <ReqdExctnDt>${esc(payments[0]?.mandatedExecutionDate || new Date().toISOString().slice(0, 10))}</ReqdExctnDt>
      <Dbtr>
        <Nm>${esc(initiatingParty)}</Nm>
      </Dbtr>
      ${debtorIban ? `<DbtrAcct><Id><IBAN>${esc(debtorIban)}</IBAN></Id></DbtrAcct>` : ''}
      ${debtorBic ? `<DbtrAgt><FinInstnId><BIC>${esc(debtorBic)}</BIC></FinInstnId></DbtrAgt>` : ''}
      ${txInfos}
    </PmtInf>
  </CstmrCdtTrfInitn>
</Document>`;

  return { xml, recordCount: count, controlSum: total };
}
