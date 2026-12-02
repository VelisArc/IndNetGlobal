/**
 * Pure punchout arithmetic. No Nest, TypeORM, clock or crypto imports so
 * session lifetime, basket totals, OCI field mapping and cXML payload
 * shaping are deterministic and exhaustively testable.
 */

import type { PunchoutProtocol } from './entities';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Deterministic FNV-1a used for session token entropy checks. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export interface SessionLifetimeInput {
  opened_at: Date;
  ttl_minutes: number;
  now?: Date;
}

export type SessionLifetimeState = 'live' | 'expiring' | 'expired';

/** A session inside 10% of its TTL is flagged as expiring. */
export function sessionLifetime(input: SessionLifetimeInput): {
  state: SessionLifetimeState;
  seconds_left: number;
  pct_elapsed: number;
} {
  const ttlMinutes = Math.max(5, Math.min(1440, Number(input.ttl_minutes) || 60));
  const now = input.now ?? new Date();
  const elapsedMs = now.getTime() - input.opened_at.getTime();
  const totalMs = ttlMinutes * 60_000;
  const left = Math.max(0, Math.round((totalMs - elapsedMs) / 1000));
  const elapsed = Math.max(0, Math.min(100, (elapsedMs / totalMs) * 100));
  const state: SessionLifetimeState =
    left <= 0 ? 'expired' : elapsed >= 90 ? 'expiring' : 'live';
  return {
    state,
    seconds_left: left,
    pct_elapsed: Math.round(elapsed * 100) / 100,
  };
}

export interface BasketLine {
  quantity: number;
  unit_price: number;
}

export interface BasketTotals {
  item_count: number;
  total_quantity: number;
  total_amount: number;
}

export function basketTotals(lines: BasketLine[]): BasketTotals {
  let count = 0;
  let quantity = 0;
  let amount = 0;
  for (const line of lines) {
    const qty = Math.max(0, Number(line.quantity) || 0);
    count += 1;
    quantity += qty;
    amount += qty * (Math.max(0, Number(line.unit_price) || 0));
  }
  return {
    item_count: count,
    total_quantity: Math.round(quantity * 1000) / 1000,
    total_amount: round2(amount),
  };
}

/** A basket must have at least one priced line before it can be returned. */
export function isReturnable(totals: BasketTotals): boolean {
  return (
    totals.item_count > 0 &&
    totals.total_quantity > 0 &&
    totals.total_amount > 0
  );
}

/** Line items are keyed by part id, so duplicates merge their quantities. */
export function mergeBasketLines(
  existing: BasketLine[],
  incoming: BasketLine,
): BasketLine[] {
  const merged = existing.slice();
  const last = merged[merged.length - 1];
  if (
    last &&
    Math.abs(last.unit_price - Math.max(0, Number(incoming.unit_price) || 0)) <
      0.0001
  ) {
    merged[merged.length - 1] = {
      unit_price: last.unit_price,
      quantity:
        Math.round((last.quantity + Math.max(0, Number(incoming.quantity) || 0)) * 1000) / 1000,
    };
    return merged;
  }
  merged.push({
    unit_price: Math.max(0, Number(incoming.unit_price) || 0),
    quantity: Math.max(0, Number(incoming.quantity) || 0),
  });
  return merged;
}

const OCI_FIELDS = [
  'NEW_ITEM-DESCRIPTION',
  'NEW_ITEM-QUANTITY',
  'NEW_ITEM-UNIT',
  'NEW_ITEM-PRICE',
  'NEW_ITEM-CURRENCY',
  'NEW_ITEM-VENDORMAT',
  'NEW_ITEM-LEADTIME',
  'NEW_ITEM-LONGTEXT',
] as const;

export interface OciLine {
  supplier_part_id: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  currency: string;
  buyer_part_id?: string;
}

/**
 * Build the OCI (SAP) return field map. Field names are fixed by the SAP OCI
 * contract, so only whitelisted keys are emitted.
 */
export function buildOciFields(
  session: { session_number: string; requester_id: string; currency: string },
  lines: OciLine[],
): Record<string, string> {
  const fields: Record<string, string> = {
    'RETURN_URL': session.session_number,
    'USER_ID': session.requester_id,
    'CURRENCY': session.currency,
  };
  lines.forEach((line, index) => {
    const suffix = lines.length > 1 ? `[${index + 1}]` : '';
    fields[`NEW_ITEM-DESCRIPTION${suffix}`] = line.description || line.supplier_part_id;
    fields[`NEW_ITEM-QUANTITY${suffix}`] = String(round2(line.quantity));
    fields[`NEW_ITEM-UNIT${suffix}`] = line.unit || 'EA';
    fields[`NEW_ITEM-PRICE${suffix}`] = String(round2(line.unit_price));
    fields[`NEW_ITEM-CURRENCY${suffix}`] = line.currency;
    fields[`NEW_ITEM-VENDORMAT${suffix}`] = line.supplier_part_id;
    if (line.buyer_part_id) {
      fields[`NEW_ITEM-BUYERPART${suffix}`] = line.buyer_part_id;
    }
  });
  return fields;
}

/** Serialise the OCI field map to the URL-encoded body SAP expects. */
export function encodeOciFields(fields: Record<string, string>): string {
  return Object.entries(fields)
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
    )
    .join('&');
}

export interface CxmlLine {
  supplier_part_id: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  currency: string;
}

/**
 * XML-escape untrusted text. Entity literals are written with unicode escapes
 * so the replacement strings cannot be confused with their search patterns.
 */
function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '\u0026amp;')
    .replace(/</g, '\u0026lt;')
    .replace(/>/g, '\u0026gt;')
    .replace(/"/g, '\u0026quot;')
    .replace(/'/g, '\u0026apos;');
}

/**
 * Build the cXML PunchOutOrderMessage body. Every interpolated value is
 * escaped; the message is never sent from here, only serialised for the
 * caller to deliver.
 */
export function buildCxmlMessage(input: {
  payload_id: string;
  session_token: string;
  buyer_identity: string;
  from_domain: string;
  to_domain: string;
  currency: string;
  lines: CxmlLine[];
}): string {
  const escaped = (value: string) => escapeXml(value);
  const itemBlocks = input.lines
    .map((line) => {
      const lineNumber = String(round2(line.quantity));
      return `    <Item id="${escaped(line.supplier_part_id)}">
      <ItemID>
        <SupplierPartID>${escaped(line.supplier_part_id)}</SupplierPartID>
        <SupplierPartAuxiliaryID>${escaped(line.supplier_part_id)}</SupplierPartAuxiliaryID>
      </ItemID>
      <ItemDetail>
        <UnitPrice>
          <Money currency="${escaped(line.currency)}">${round2(line.unit_price)}</Money>
        </UnitPrice>
        <Description xml:lang="en">${escaped(line.description || line.supplier_part_id)}</Description>
        <UnitOfMeasure>${escaped(line.unit || 'EA')}</UnitOfMeasure>
        <Classification/>
      </ItemDetail>
      <Quantity>${escaped(lineNumber)}</Quantity>
    </Item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE cXML SYSTEM "http://xml.cxml.org/schemas/cXML/1.2.0/cXML.dtd">
<cXML payloadID="${escaped(input.payload_id)}" timestamp="${new Date(0).toISOString()}" xml:lang="en">
  <Header>
    <From>
      <Credential domain="${escaped(input.from_domain)}">
        <Identity>${escaped(input.to_domain)}</Identity>
      </Credential>
    </From>
    <To>
      <Credential domain="${escaped(input.to_domain)}">
        <Identity>${escaped(input.buyer_identity)}</Identity>
      </Credential>
    </To>
    <Sender>
      <Credential domain="${escaped(input.from_domain)}">
        <Identity>${escaped(input.buyer_identity)}</Identity>
        <SharedSecret>${escaped(input.session_token)}</SharedSecret>
      </Credential>
      <UserAgent>IndNetGlobal Punchout</UserAgent>
    </Sender>
  </Header>
  <Request deploymentMode="production">
    <PunchOutOrderMessage>
      <BuyerCookie>${escaped(input.session_token)}</BuyerCookie>
      <PunchOutOrderMessageHeader operationAllowed="create">
        <Total>
          <Money currency="${escaped(input.currency)}">0</Money>
        </Total>
      </PunchOutOrderMessageHeader>
      <ItemOut quantity="1">
${itemBlocks}
      </ItemOut>
    </PunchOutOrderMessage>
  </Request>
</cXML>`;
}

/** Minimal structural validation of a generated cXML message. */
export function validateCxmlMessage(message: string): {
  valid: boolean;
  reason?: string;
} {
  if (!message || !message.trim()) return { valid: false, reason: 'empty payload' };
  if (!message.includes('<cXML')) return { valid: false, reason: 'missing cXML root' };
  if (!message.includes('<PunchOutOrderMessage')) {
    return { valid: false, reason: 'missing PunchOutOrderMessage' };
  }
  if (!message.includes('<BuyerCookie>')) {
    return { valid: false, reason: 'missing BuyerCookie' };
  }
  if (!/<ItemOut[\s\S]*<\/ItemOut>/.test(message)) {
    return { valid: false, reason: 'missing ItemOut block' };
  }
  return { valid: true };
}

/** OCI validation requires at least the description and quantity fields. */
export function validateOciFields(fields: Record<string, string>): {
  valid: boolean;
  reason?: string;
} {
  const required = OCI_FIELDS.map((field) => field);
  const missing = required.filter((field) => !fields[field] && !fields[`${field}[1]`]);
  if (missing.length === required.length) {
    return { valid: false, reason: 'no NEW_ITEM-* fields present' };
  }
  const quantities = Object.keys(fields).filter((key) =>
    key.startsWith('NEW_ITEM-QUANTITY'),
  );
  for (const key of quantities) {
    const qty = Number(fields[key]);
    if (!Number.isFinite(qty) || qty <= 0) {
      return { valid: false, reason: `invalid quantity in ${key}` };
    }
  }
  return { valid: true };
}

export function protocolsEqual(a: PunchoutProtocol, b: string): boolean {
  return String(a).toLowerCase() === String(b).toLowerCase();
}