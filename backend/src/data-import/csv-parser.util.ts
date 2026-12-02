/**
 * Robust RFC 4180-style CSV parser with no external dependencies.
 *
 * Handles:
 * - Byte Order Mark (BOM) stripping
 * - Quoted fields containing commas, newlines and escaped double quotes ("")
 * - Optional header row
 * - CRLF, LF and CR line endings
 *
 * Returns an array of objects keyed by the header row when `hasHeader` is
 * true, otherwise an array of arrays. Empty trailing lines are ignored.
 */

export interface ParseCsvOptions {
  hasHeader?: boolean;
  delimiter?: string;
  trimValues?: boolean;
}

const DEFAULT_OPTIONS: Required<ParseCsvOptions> = {
  hasHeader: true,
  delimiter: ',',
  trimValues: true,
};

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function splitLines(text: string): string[] {
  // Normalise CRLF and CR to LF, then split.
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
}

function parseLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let i = 0;
  const len = line.length;
  let current = '';
  let inQuotes = false;

  while (i < len) {
    const ch = line[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && line[i + 1] === '"') {
          current += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      current += ch;
      i++;
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      i++;
      continue;
    }

    if (ch === delimiter) {
      fields.push(current);
      current = '';
      i++;
      continue;
    }

    current += ch;
    i++;
  }
  fields.push(current);
  return fields;
}

export function parseCsv(
  text: string,
  options: ParseCsvOptions = {},
): { headers: string[]; rows: Record<string, string>[] } | { headers: null; rows: string[][] } {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const cleaned = stripBom(text);
  const lines = splitLines(cleaned).filter((line) => line.length > 0);

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = parseLine(lines[0], opts.delimiter).map((h) =>
    opts.trimValues ? h.trim() : h,
  );

  const rows: any[] = [];
  const start = opts.hasHeader ? 1 : 0;

  for (let i = start; i < lines.length; i++) {
    const fields = parseLine(lines[i], opts.delimiter).map((f) =>
      opts.trimValues ? f.trim() : f,
    );

    if (opts.hasHeader) {
      const row: Record<string, string> = {};
      for (let j = 0; j < headers.length; j++) {
        row[headers[j]] = j < fields.length ? fields[j] : '';
      }
      rows.push(row);
    } else {
      rows.push(fields);
    }
  }

  if (opts.hasHeader) {
    return { headers, rows } as { headers: string[]; rows: Record<string, string>[] };
  }
  return { headers: null, rows } as { headers: null; rows: string[][] };
}

export interface ParseCsvFileResult {
  headers: string[];
  rows: Record<string, string>[];
  skippedEmptyLines: number;
}

export function parseCsvFile(
  text: string,
  options: ParseCsvOptions = {},
): ParseCsvFileResult {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const cleaned = stripBom(text);
  const lines = splitLines(cleaned);

  let nonEmptyLines = 0;
  for (const line of lines) {
    if (line.length > 0) nonEmptyLines++;
  }
  const skippedEmptyLines = lines.length - nonEmptyLines;

  if (nonEmptyLines === 0) {
    return { headers: [], rows: [], skippedEmptyLines };
  }

  const headers = parseLine(lines.find((l) => l.length > 0)!, opts.delimiter).map((h) =>
    opts.trimValues ? h.trim() : h,
  );

  const firstNonEmptyIndex = lines.findIndex((l) => l.length > 0);
  const rows: Record<string, string>[] = [];

  for (let i = firstNonEmptyIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.length === 0) continue;
    const fields = parseLine(line, opts.delimiter).map((f) =>
      opts.trimValues ? f.trim() : f,
    );
    // Skip completely blank rows.
    if (fields.every((f) => f === '')) continue;
    const row: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = j < fields.length ? fields[j] : '';
    }
    rows.push(row);
  }

  return { headers, rows, skippedEmptyLines };
}
