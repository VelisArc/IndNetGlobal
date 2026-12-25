/**
 * RFC 4180 CSV serialization & parsing with spreadsheet formula-injection protection.
 * Shared across server-side exports and validated bulk imports.
 */

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text =
    value instanceof Date
      ? value.toISOString()
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);
  if (FORMULA_PREFIX.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function serializeCsv<T extends Record<string, unknown>>(
  columns: Array<{ header: string; key: keyof T | ((row: T) => unknown) }>,
  rows: T[],
  options: { bom?: boolean } = { bom: true },
): string {
  const headerLine = columns.map((col) => csvCell(col.header)).join(',');
  const lines = rows.map((row) =>
    columns
      .map((col) =>
        csvCell(typeof col.key === 'function' ? col.key(row) : row[col.key]),
      )
      .join(','),
  );
  const body = [headerLine, ...lines].join('\r\n');
  return options.bom ? `\uFEFF${body}` : body;
}

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

/**
 * Parse RFC 4180 CSV content into normalized header names and row records.
 * Rejects oversized payloads or excessive row counts before allocating large structures.
 */
export function parseCsv(
  input: string,
  options: { maxRows?: number; maxBytes?: number } = {},
): ParsedCsv {
  const maxRows = options.maxRows ?? 1000;
  const maxBytes = options.maxBytes ?? 5 * 1024 * 1024;
  if (typeof input !== 'string') {
    throw new Error('CSV input must be text');
  }
  if (Buffer.byteLength(input, 'utf8') > maxBytes) {
    throw new Error(`CSV exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))} MB`);
  }
  const clean = input.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      if (field.length > 0) {
        throw new Error(`Unexpected quote in CSV near character ${i + 1}`);
      }
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) {
        records.push(row);
        if (records.length > maxRows + 1) {
          throw new Error(`CSV exceeds maximum of ${maxRows} data rows`);
        }
      }
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) {
        records.push(row);
        if (records.length > maxRows + 1) {
          throw new Error(`CSV exceeds maximum of ${maxRows} data rows`);
        }
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new Error('Unterminated quoted value in CSV');
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) {
    records.push(row);
    if (records.length > maxRows + 1) {
      throw new Error(`CSV exceeds maximum of ${maxRows} data rows`);
    }
  }

  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const normalizeHeader = (header: string) =>
    header
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

  const headers = records[0].map(normalizeHeader);
  const rows = records.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      if (!header) return;
      record[header] = (cells[idx] ?? '').trim();
    });
    return record;
  });

  return { headers, rows };
}

export function csvFilename(prefix: string): string {
  const safe = prefix.replace(/[^a-z0-9_-]+/gi, '-').toLowerCase();
  const stamp = new Date().toISOString().slice(0, 10);
  return `${safe}-${stamp}.csv`;
}
