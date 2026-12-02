import {
  basketTotals,
  buildCxmlMessage,
  buildOciFields,
  encodeOciFields,
  fnv1a,
  isReturnable,
  mergeBasketLines,
  round2,
  sessionLifetime,
  validateCxmlMessage,
  validateOciFields,
} from './punchout-math.util';

describe('sessionLifetime', () => {
  it('reports a fresh session as live', () => {
    const opened = new Date('2026-11-30T10:00:00Z');
    const life = sessionLifetime({
      opened_at: opened,
      ttl_minutes: 60,
      now: new Date('2026-11-30T10:10:00Z'),
    });
    expect(life.state).toBe('live');
    expect(life.seconds_left).toBe(3000);
    expect(life.pct_elapsed).toBeCloseTo(16.67, 1);
  });

  it('flags a session inside the last 10% as expiring', () => {
    const opened = new Date('2026-11-30T10:00:00Z');
    const life = sessionLifetime({
      opened_at: opened,
      ttl_minutes: 60,
      now: new Date('2026-11-30T10:56:00Z'),
    });
    expect(life.state).toBe('expiring');
    expect(life.seconds_left).toBe(240);
  });

  it('expires a session past its TTL', () => {
    const opened = new Date('2026-11-30T10:00:00Z');
    const life = sessionLifetime({
      opened_at: opened,
      ttl_minutes: 60,
      now: new Date('2026-11-30T11:30:00Z'),
    });
    expect(life.state).toBe('expired');
    expect(life.seconds_left).toBe(0);
  });

  it('clamps the TTL to the supported 5-1440 minute range', () => {
    const opened = new Date('2026-11-30T10:00:00Z');
    expect(
      sessionLifetime({ opened_at: opened, ttl_minutes: 1, now: opened }).seconds_left,
    ).toBe(300);
    expect(
      sessionLifetime({ opened_at: opened, ttl_minutes: 99999, now: opened })
        .seconds_left,
    ).toBe(86400);
  });
});

describe('basketTotals', () => {
  it('sums quantities and money across lines', () => {
    const totals = basketTotals([
      { quantity: 2, unit_price: 100 },
      { quantity: 0.5, unit_price: 40 },
    ]);
    expect(totals.item_count).toBe(2);
    expect(totals.total_quantity).toBe(2.5);
    expect(totals.total_amount).toBe(220);
  });

  it('ignores negative prices and non-finite quantities', () => {
    const totals = basketTotals([
      { quantity: 1, unit_price: -50 },
      { quantity: Number.NaN, unit_price: 10 },
    ]);
    // The first line's quantity still counts; its negative price is clamped.
    expect(totals.total_quantity).toBe(1);
    expect(totals.total_amount).toBe(0);
  });

  it('treats an empty basket as not returnable', () => {
    expect(isReturnable(basketTotals([]))).toBe(false);
    expect(isReturnable(basketTotals([{ quantity: 0, unit_price: 0 }]))).toBe(false);
    expect(isReturnable(basketTotals([{ quantity: 1, unit_price: 5 }]))).toBe(true);
  });
});

describe('mergeBasketLines', () => {
  it('merges a same-price follow-up line into one', () => {
    const merged = mergeBasketLines([{ unit_price: 100, quantity: 2 }], {
      unit_price: 100,
      quantity: 3,
    });
    expect(merged).toEqual([{ unit_price: 100, quantity: 5 }]);
  });

  it('keeps a differently priced line separate', () => {
    const merged = mergeBasketLines([{ unit_price: 100, quantity: 2 }], {
      unit_price: 90,
      quantity: 3,
    });
    expect(merged).toHaveLength(2);
    expect(merged[1]).toEqual({ unit_price: 90, quantity: 3 });
  });
});

describe('OCI payloads', () => {
  const session = {
    session_number: 'PO-20261130-0001',
    requester_id: 'buyer-user-1',
    currency: 'INR',
  };
  const lines = [
    {
      supplier_part_id: 'SKU-1',
      description: 'Widget',
      quantity: 2,
      unit: 'EA',
      unit_price: 150,
      currency: 'INR',
    },
  ];

  it('builds a single-line OCI field set without an index suffix', () => {
    const fields = buildOciFields(session, lines);
    expect(fields['NEW_ITEM-DESCRIPTION']).toBe('Widget');
    expect(fields['NEW_ITEM-QUANTITY']).toBe('2');
    expect(fields['NEW_ITEM-UNIT']).toBe('EA');
    expect(fields['NEW_ITEM-PRICE']).toBe('150');
    expect(fields['NEW_ITEM-CURRENCY']).toBe('INR');
    expect(fields['NEW_ITEM-VENDORMAT']).toBe('SKU-1');
    expect(fields['RETURN_URL']).toBe('PO-20261130-0001');
  });

  it('indexes multi-line OCI field sets', () => {
    const fields = buildOciFields(session, [
      ...lines,
      { ...lines[0], supplier_part_id: 'SKU-2' },
    ]);
    expect(fields['NEW_ITEM-DESCRIPTION[1]']).toBe('Widget');
    expect(fields['NEW_ITEM-DESCRIPTION[2]']).toBe('Widget');
    expect(fields['NEW_ITEM-VENDORMAT[2]']).toBe('SKU-2');
  });

  it('validates OCI field sets', () => {
    const fields = buildOciFields(session, lines);
    const result = validateOciFields(fields);
    expect(result.valid).toBe(true);
    expect(validateOciFields({ 'NEW_ITEM-DESCRIPTION': 'x' }).valid).toBe(true);
    expect(
      validateOciFields({ 'NEW_ITEM-DESCRIPTION': 'x', 'NEW_ITEM-QUANTITY': '0' })
        .valid,
    ).toBe(false);
    expect(validateOciFields({}).valid).toBe(false);
  });

  it('URL-encodes the OCI field map', () => {
    const encoded = encodeOciFields({ 'NEW_ITEM-DESCRIPTION': 'Widget & Co!' });
    expect(encoded).toBe('NEW_ITEM-DESCRIPTION=Widget%20%26%20Co!');
  });
});

describe('cXML payloads', () => {
  const base = {
    payload_id: 'POR-20261130-0001',
    session_token: 'abc123',
    buyer_identity: 'BUYER-ORG',
    from_domain: 'IndNetGlobal',
    to_domain: 'DUNS',
    currency: 'INR',
    lines: [
      {
        supplier_part_id: 'SKU-1<script>',
        description: 'Widget & Co',
        quantity: 2,
        unit: 'EA',
        unit_price: 150,
        currency: 'INR',
      },
    ],
  };

  it('builds a structurally valid cXML message', () => {
    const message = buildCxmlMessage(base);
    const result = validateCxmlMessage(message);
    expect(result.valid).toBe(true);
    expect(message).toContain('<cXML');
    expect(message).toContain('<PunchOutOrderMessage');
    expect(message).toContain('<BuyerCookie>abc123</BuyerCookie>');
    expect(message).toContain('<SupplierPartID>SKU-1\u0026lt;script\u0026gt;<\/SupplierPartID>');
    expect(message).toContain('<Money currency="INR">150</Money>');
  });

  it('escapes markup in descriptions', () => {
    const message = buildCxmlMessage(base);
    expect(message).toContain('Widget \u0026amp; Co');
    expect(message).not.toContain('<script>');
  });

  it('rejects an invalid payload', () => {
    expect(validateCxmlMessage('')).toEqual({ valid: false, reason: 'empty payload' });
    expect(validateCxmlMessage('<cXML/>').valid).toBe(false);
    expect(validateCxmlMessage('<cXML><Request/></cXML>').valid).toBe(false);
  });
});

describe('helpers', () => {
  it('produces a stable 32-bit FNV-1a hash', () => {
    expect(fnv1a('abc')).toBe(fnv1a('abc'));
    expect(fnv1a('abc')).not.toBe(fnv1a('abd'));
    expect(fnv1a('')).toBe(0x811c9dc5);
  });

  it('rounds to two decimals', () => {
    expect(round2(10.005)).toBe(10.01);
    expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
  });
});