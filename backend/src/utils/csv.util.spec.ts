import { csvCell, parseCsv, serializeCsv } from './csv.util';

describe('csv.util', () => {
  it('neutralizes spreadsheet formula prefixes', () => {
    expect(csvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(csvCell('+cmd')).toBe("'+cmd");
    expect(csvCell('-100')).toBe("'-100");
    expect(csvCell('@evil')).toBe("'@evil");
  });

  it('escapes commas, quotes, and newlines per RFC 4180', () => {
    expect(csvCell('Alpha, "Beta"')).toBe('"Alpha, ""Beta"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
  });

  it('serializes and parses quoted CSV round-trip with normalized headers', () => {
    const csv = serializeCsv(
      [
        { header: 'SKU Code', key: 'sku' },
        { header: 'Item Name', key: 'name' },
        { header: 'Qty', key: 'qty' },
      ],
      [
        { sku: 'SKU-1', name: 'Bolt, "M8"', qty: 25 },
        { sku: 'SKU-2', name: 'Nut\nHex', qty: 50 },
      ],
    );
    const parsed = parseCsv(csv);
    expect(parsed.headers).toEqual(['sku_code', 'item_name', 'qty']);
    expect(parsed.rows).toEqual([
      { sku_code: 'SKU-1', item_name: 'Bolt, "M8"', qty: '25' },
      { sku_code: 'SKU-2', item_name: 'Nut\nHex', qty: '50' },
    ]);
  });

  it('rejects unterminated quotes and row limit overflows', () => {
    expect(() => parseCsv('sku,name\n"unterminated')).toThrow(/Unterminated/);
    expect(() => parseCsv('sku\na\nb\nc', { maxRows: 2 })).toThrow(/maximum of 2/);
  });
});
