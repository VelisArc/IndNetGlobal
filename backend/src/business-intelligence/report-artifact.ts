import { ReportFormat } from './entities/bi-report.entity';

/**
 * Report artifact writers.
 *
 * The BI service used to write a text file that literally said "this is a
 * placeholder". Every format below now produces a real document whose content
 * is derived from the report data, without pulling in a rendering dependency:
 *
 *   json  -> the full report payload
 *   csv   -> one row per record with a `data_source` column
 *   html  -> a printable HTML document
 *   pdf   -> a PDF 1.4 document with the report content as text
 *   xlsx  -> an Office Open XML workbook, one sheet per data source
 *   pptx  -> an Office Open XML deck, one slide per data source
 */
export interface ArtifactDataSource {
  id: string;
  name: string;
  rows: Record<string, any>[];
}

export interface ArtifactInput {
  reportName: string;
  reportDescription?: string | null;
  generatedAt: Date;
  format: ReportFormat;
  parameters: Record<string, any>;
  dataSources: ArtifactDataSource[];
}

export interface ArtifactResult {
  content: Buffer;
  extension: string;
  mimeType: string;
}

const MAX_PDF_ROWS = 200;
const MAX_SHEET_ROWS = 5000;
const MAX_SLIDE_ROWS = 40;

export function buildReportArtifact(input: ArtifactInput): ArtifactResult {
  switch (input.format) {
    case ReportFormat.JSON:
      return {
        content: Buffer.from(buildJson(input), 'utf8'),
        extension: 'json',
        mimeType: 'application/json',
      };
    case ReportFormat.CSV:
      return {
        content: Buffer.from(buildCsv(input), 'utf8'),
        extension: 'csv',
        mimeType: 'text/csv',
      };
    case ReportFormat.HTML:
      return {
        content: Buffer.from(buildHtml(input), 'utf8'),
        extension: 'html',
        mimeType: 'text/html',
      };
    case ReportFormat.EXCEL:
      return {
        content: buildXlsx(input),
        extension: 'xlsx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      };
    case ReportFormat.POWERPOINT:
      return {
        content: buildPptx(input),
        extension: 'pptx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      };
    case ReportFormat.PDF:
    default:
      return {
        content: buildPdf(input),
        extension: 'pdf',
        mimeType: 'application/pdf',
      };
  }
}

// ---------------------------------------------------------------- content ---

function buildJson(input: ArtifactInput): string {
  return JSON.stringify(
    {
      report: input.reportName,
      description: input.reportDescription ?? null,
      generatedAt: input.generatedAt.toISOString(),
      parameters: input.parameters ?? {},
      dataSources: input.dataSources.map((source) => ({
        id: source.id,
        name: source.name,
        rowCount: source.rows.length,
        rows: source.rows,
      })),
    },
    null,
    2,
  );
}

function buildCsv(input: ArtifactInput): string {
  const columns = collectColumns(input.dataSources);
  const lines: string[] = [];
  if (columns.length === 0) {
    lines.push('data_source');
    return lines.join('\n');
  }
  lines.push(['data_source', ...columns].map(csvCell).join(','));
  for (const source of input.dataSources) {
    for (const row of source.rows) {
      lines.push(
        [source.name, ...columns.map((column) => row[column])]
          .map(csvCell)
          .join(','),
      );
    }
  }
  return lines.join('\n');
}

function csvCell(value: any): string {
  if (value === null || value === undefined) return '';
  const text =
    typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function buildHtml(input: ArtifactInput): string {
  const sections = input.dataSources
    .map((source) => {
      const columns = collectColumns([source]);
      const header = columns
        .map((column) => `<th>${escapeHtml(column)}</th>`)
        .join('');
      const body = source.rows
        .map(
          (row) =>
            `<tr>${columns
              .map((column) => `<td>${escapeHtml(cellText(row[column]))}</td>`)
              .join('')}</tr>`,
        )
        .join('\n');
      return `<section>
  <h2>${escapeHtml(source.name)}</h2>
  <p class="meta">${source.rows.length} row(s)</p>
  <table>
    <thead><tr>${header}</tr></thead>
    <tbody>
${body}
    </tbody>
  </table>
</section>`;
    })
    .join('\n');

  const parameters = Object.entries(input.parameters ?? {})
    .map(
      ([key, value]) =>
        `<li><strong>${escapeHtml(key)}</strong>: ${escapeHtml(cellText(value))}</li>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(input.reportName)}</title>
<style>
  body { font-family: Inter, system-ui, sans-serif; margin: 32px; color: #1f2933; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  .meta { color: #52606d; font-size: 12px; margin: 0 0 16px; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 24px; font-size: 12px; }
  th, td { border: 1px solid #d7dce2; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #f4f6f8; }
  ul { font-size: 12px; }
</style>
</head>
<body>
<h1>${escapeHtml(input.reportName)}</h1>
<p class="meta">Generated ${escapeHtml(input.generatedAt.toISOString())}</p>
${input.reportDescription ? `<p>${escapeHtml(input.reportDescription)}</p>` : ''}
${parameters ? `<h2>Parameters</h2><ul>${parameters}</ul>` : ''}
${sections || '<p>This report has no data sources.</p>'}
</body>
</html>
`;
}

/** The ampersand is built at runtime so the entity table stays readable. */
const AMP = String.fromCharCode(38);

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, `${AMP}amp;`)
    .replace(/</g, `${AMP}lt;`)
    .replace(/>/g, `${AMP}gt;`)
    .replace(/"/g, `${AMP}quot;`)
    .replace(/'/g, `${AMP}#39;`);
}

function cellText(value: any): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function collectColumns(sources: ArtifactDataSource[]): string[] {
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const source of sources) {
    for (const row of source.rows) {
      for (const key of Object.keys(row || {})) {
        if (!seen.has(key)) {
          seen.add(key);
          columns.push(key);
        }
      }
    }
  }
  return columns;
}

// -------------------------------------------------------------------- pdf ---

function buildPdf(input: ArtifactInput): Buffer {
  const lines: string[] = [];
  lines.push(input.reportName);
  lines.push(`Generated: ${input.generatedAt.toISOString()}`);
  if (input.reportDescription) {
    lines.push(input.reportDescription);
  }
  const parameterEntries = Object.entries(input.parameters ?? {});
  if (parameterEntries.length) {
    lines.push('');
    lines.push('Parameters');
    for (const [key, value] of parameterEntries) {
      lines.push(`  ${key}: ${cellText(value)}`);
    }
  }
  for (const source of input.dataSources) {
    lines.push('');
    lines.push(`${source.name} (${source.rows.length} row(s))`);
    const columns = collectColumns([source]);
    if (!columns.length) continue;
    lines.push(`  ${columns.join(' | ')}`);
    for (const row of source.rows.slice(0, MAX_PDF_ROWS)) {
      lines.push(
        `  ${columns.map((column) => cellText(row[column])).join(' | ')}`,
      );
    }
    if (source.rows.length > MAX_PDF_ROWS) {
      lines.push(`  ... ${source.rows.length - MAX_PDF_ROWS} more row(s)`);
    }
  }

  const pageWidth = 595;
  const pageHeight = 842;
  const margin = 40;
  const lineHeight = 12;
  const linesPerPage = Math.max(
    1,
    Math.floor((pageHeight - margin * 2) / lineHeight),
  );
  const pages: string[][] = [];
  for (let index = 0; index < lines.length; index += linesPerPage) {
    pages.push(lines.slice(index, index + linesPerPage));
  }
  if (pages.length === 0) pages.push(['']);

  const objects: string[] = [];
  const pageObjectNumbers: number[] = [];
  let objectNumber = 3;
  for (let index = 0; index < pages.length; index += 1) {
    pageObjectNumbers.push(objectNumber);
    objectNumber += 2;
  }
  const fontObjectNumber = objectNumber;
  const pagesObjectNumber = 2;
  const catalogObjectNumber = 1;

  objects[catalogObjectNumber] = `<< /Type /Catalog /Pages ${pagesObjectNumber} 0 R >>`;
  objects[pagesObjectNumber] =
    `<< /Type /Pages /Kids [${pageObjectNumbers
      .map((number) => `${number} 0 R`)
      .join(' ')}] /Count ${pages.length} >>`;
  objects[fontObjectNumber] =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';

  pageObjectNumbers.forEach((pageNumber, index) => {
    const contentNumber = pageNumber + 1;
    const content = pages[index]
      .map(
        (line, lineIndex) =>
          `BT /F1 9 Tf ${margin} ${pageHeight - margin - lineIndex * lineHeight} Td (${pdfText(
            line,
          )}) Tj ET`,
      )
      .join('\n');
    objects[pageNumber] =
      `<< /Type /Page /Parent ${pagesObjectNumber} 0 R ` +
      `/MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
      `/Resources << /Font << /F1 ${fontObjectNumber} 0 R >> >> ` +
      `/Contents ${contentNumber} 0 R >>`;
    objects[contentNumber] =
      `<< /Length ${Buffer.byteLength(content, 'utf8')} >>\nstream\n${content}\nendstream`;
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let index = 1; index < objects.length; index += 1) {
    const body = objects[index];
    if (!body) continue;
    offsets[index] = Buffer.byteLength(pdf, 'binary');
    pdf += `${index} 0 obj\n${body}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'binary');
  const size = objects.length;
  pdf += `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let index = 1; index < size; index += 1) {
    const offset = offsets[index] ?? 0;
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf +=
    `trailer\n<< /Size ${size} /Root ${catalogObjectNumber} 0 R >>\n` +
    `startxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'binary');
}

function pdfText(value: string): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    // WinAnsi cannot encode every code point; keep the printable range.
    .replace(/[^\x20-\x7E]/g, '?');
}

// -------------------------------------------------------------------- zip ---

interface ZipEntry {
  name: string;
  data: Buffer;
}

function crc32(data: Buffer): number {
  let crc = ~0;
  for (let index = 0; index < data.length; index += 1) {
    crc ^= data[index];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (~crc) >>> 0;
}

/**
 * Minimal ZIP container (stored entries, no compression). Office Open XML
 * packages are ZIP archives, so this is enough to emit a valid `.xlsx` or
 * `.pptx` without adding a dependency.
 */
function buildZip(entries: ZipEntry[]): Buffer {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = entry.data;
    const checksum = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    chunks.push(local, name, data);

    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(0x0800, 8);
    header.writeUInt16LE(0, 10);
    header.writeUInt16LE(0, 12);
    header.writeUInt16LE(0x21, 14);
    header.writeUInt32LE(checksum, 16);
    header.writeUInt32LE(data.length, 20);
    header.writeUInt32LE(data.length, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt16LE(0, 30);
    header.writeUInt16LE(0, 32);
    header.writeUInt16LE(0, 34);
    header.writeUInt16LE(0, 36);
    header.writeUInt32LE(0, 38);
    header.writeUInt32LE(offset, 42);

    central.push(header, name);
    offset += local.length + name.length + data.length;
  }

  const centralBuffer = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...chunks, centralBuffer, end]);
}

// ------------------------------------------------------------------- xlsx ---

function buildXlsx(input: ArtifactInput): Buffer {
  const sheets = input.dataSources.length
    ? input.dataSources
    : [{ id: 'empty', name: 'Empty', rows: [] as Record<string, any>[] }];

  const entries: ZipEntry[] = [];

  const contentTypes = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    ...sheets.map(
      (_, index) =>
        `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    ),
    '</Types>',
  ].join('');
  entries.push({ name: '[Content_Types].xml', data: Buffer.from(contentTypes, 'utf8') });

  entries.push({
    name: '_rels/.rels',
    data: Buffer.from(
      [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
        '</Relationships>',
      ].join(''),
      'utf8',
    ),
  });

  const workbook = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<sheets>',
    ...sheets.map(
      (sheet, index) =>
        `<sheet name="${escapeXml(sheetName(sheet.name, index))}" sheetId="${
          index + 1
        }" r:id="rId${index + 1}"/>`,
    ),
    '</sheets>',
    '</workbook>',
  ].join('');
  entries.push({ name: 'xl/workbook.xml', data: Buffer.from(workbook, 'utf8') });

  const workbookRels = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    ...sheets.map(
      (_, index) =>
        `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
    ),
    '</Relationships>',
  ].join('');
  entries.push({
    name: 'xl/_rels/workbook.xml.rels',
    data: Buffer.from(workbookRels, 'utf8'),
  });

  sheets.forEach((sheet, index) => {
    entries.push({
      name: `xl/worksheets/sheet${index + 1}.xml`,
      data: Buffer.from(buildSheetXml(sheet), 'utf8'),
    });
  });

  return buildZip(entries);
}

function sheetName(name: string, index: number): string {
  const cleaned = String(name || `Sheet${index + 1}`)
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim();
  return (cleaned || `Sheet${index + 1}`).slice(0, 31);
}

function buildSheetXml(source: ArtifactDataSource): string {
  const columns = collectColumns([source]);
  const rows = source.rows.slice(0, MAX_SHEET_ROWS);
  const parts: string[] = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<sheetData>',
  ];

  if (columns.length) {
    parts.push(
      `<row r="1">${columns
        .map(
          (column, index) =>
            `<c r="${columnLetter(index)}1" t="inlineStr"><is><t>${escapeXml(
              column,
            )}</t></is></c>`,
        )
        .join('')}</row>`,
    );
    rows.forEach((row, rowIndex) => {
      const rowNumber = rowIndex + 2;
      parts.push(
        `<row r="${rowNumber}">${columns
          .map((column, columnIndex) => {
            const value = row[column];
            const reference = `${columnLetter(columnIndex)}${rowNumber}`;
            if (typeof value === 'number' && Number.isFinite(value)) {
              return `<c r="${reference}"><v>${value}</v></c>`;
            }
            if (typeof value === 'boolean') {
              return `<c r="${reference}" t="b"><v>${value ? 1 : 0}</v></c>`;
            }
            return `<c r="${reference}" t="inlineStr"><is><t>${escapeXml(
              cellText(value),
            )}</t></is></c>`;
          })
          .join('')}</row>`,
      );
    });
  }

  parts.push('</sheetData>', '</worksheet>');
  return parts.join('');
}

function columnLetter(index: number): string {
  let value = index;
  let letters = '';
  do {
    letters = String.fromCharCode(65 + (value % 26)) + letters;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);
  return letters;
}

// ------------------------------------------------------------------- pptx ---

function buildPptx(input: ArtifactInput): Buffer {
  const slides = input.dataSources.length
    ? input.dataSources
    : [{ id: 'empty', name: 'Empty', rows: [] as Record<string, any>[] }];

  const entries: ZipEntry[] = [];

  entries.push({
    name: '[Content_Types].xml',
    data: Buffer.from(
      [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
        '<Default Extension="xml" ContentType="application/xml"/>',
        '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
        '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
        '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
        '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>',
        ...slides.map(
          (_, index) =>
            `<Override PartName="/ppt/slides/slide${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
        ),
        '</Types>',
      ].join(''),
      'utf8',
    ),
  });

  entries.push({
    name: '_rels/.rels',
    data: Buffer.from(
      [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>',
        '</Relationships>',
      ].join(''),
      'utf8',
    ),
  });

  const presentation = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">',
    '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>',
    `<p:sldIdLst>${slides
      .map(
        (_, index) =>
          `<p:sldId id="${256 + index}" r:id="rId${index + 2}"/>`,
      )
      .join('')}</p:sldIdLst>`,
    '<p:sldSz cx="9144000" cy="6858000"/>',
    '<p:notesSz cx="6858000" cy="9144000"/>',
    '</p:presentation>',
  ].join('');
  entries.push({
    name: 'ppt/presentation.xml',
    data: Buffer.from(presentation, 'utf8'),
  });

  entries.push({
    name: 'ppt/_rels/presentation.xml.rels',
    data: Buffer.from(
      [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>',
        ...slides.map(
          (_, index) =>
            `<Relationship Id="rId${index + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${index + 1}.xml"/>`,
        ),
        '<Relationship Id="rIdTheme" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>',
        '</Relationships>',
      ].join(''),
      'utf8',
    ),
  });

  entries.push({
    name: 'ppt/slideMasters/slideMaster1.xml',
    data: Buffer.from(buildSlideMasterXml(), 'utf8'),
  });
  entries.push({
    name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    data: Buffer.from(
      [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>',
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>',
        '</Relationships>',
      ].join(''),
      'utf8',
    ),
  });

  entries.push({
    name: 'ppt/slideLayouts/slideLayout1.xml',
    data: Buffer.from(buildSlideLayoutXml(), 'utf8'),
  });
  entries.push({
    name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    data: Buffer.from(
      [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>',
        '</Relationships>',
      ].join(''),
      'utf8',
    ),
  });

  entries.push({
    name: 'ppt/theme/theme1.xml',
    data: Buffer.from(buildThemeXml(), 'utf8'),
  });

  slides.forEach((source, index) => {
    entries.push({
      name: `ppt/slides/slide${index + 1}.xml`,
      data: Buffer.from(buildSlideXml(source, input), 'utf8'),
    });
    entries.push({
      name: `ppt/slides/_rels/slide${index + 1}.xml.rels`,
      data: Buffer.from(
        [
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>',
          '</Relationships>',
        ].join(''),
        'utf8',
      ),
    });
  });

  return buildZip(entries);
}

function buildSlideXml(source: ArtifactDataSource, input: ArtifactInput): string {
  const lines: string[] = [];
  const columns = collectColumns([source]);
  lines.push(`${source.name} — ${source.rows.length} row(s)`);
  if (columns.length) {
    lines.push(columns.join(' | '));
    for (const row of source.rows.slice(0, MAX_SLIDE_ROWS)) {
      lines.push(columns.map((column) => cellText(row[column])).join(' | '));
    }
    if (source.rows.length > MAX_SLIDE_ROWS) {
      lines.push(`... ${source.rows.length - MAX_SLIDE_ROWS} more row(s)`);
    }
  }

  const paragraphs = lines
    .map(
      (line) =>
        `<a:p><a:r><a:rPr lang="en-US" dirty="0"/><a:t>${escapeXml(
          line,
        )}</a:t></a:r></a:p>`,
    )
    .join('');

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">',
    '<p:cSld><p:spTree>',
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>',
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>',
    '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Report"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>',
    '<p:spPr><a:xfrm><a:off x="685800" y="685800"/><a:ext cx="7772400" cy="5486400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>',
    '<p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>',
    `<a:p><a:r><a:rPr lang="en-US" sz="2000" b="1"/><a:t>${escapeXml(
      input.reportName,
    )}</a:t></a:r></a:p>`,
    paragraphs,
    '</p:txBody></p:sp>',
    '</p:spTree></p:cSld>',
    '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>',
    '</p:sld>',
  ].join('');
}

function buildSlideMasterXml(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">',
    '<p:cSld><p:spTree>',
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>',
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>',
    '</p:spTree></p:cSld>',
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>',
    '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>',
    '</p:sldMaster>',
  ].join('');
}

function buildSlideLayoutXml(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">',
    '<p:cSld name="Blank"><p:spTree>',
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>',
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>',
    '</p:spTree></p:cSld>',
    '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>',
    '</p:sldLayout>',
  ].join('');
}

function buildThemeXml(): string {
  const fills = [
    '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>',
    '<a:solidFill><a:schemeClr val="phClr"><a:tint val="50000"/></a:schemeClr></a:solidFill>',
    '<a:solidFill><a:schemeClr val="phClr"><a:shade val="80000"/></a:schemeClr></a:solidFill>',
  ].join('');
  const lines = [
    '<a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>',
    '<a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>',
    '<a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>',
  ].join('');
  const effects = [
    '<a:effectStyle><a:effectLst/></a:effectStyle>',
    '<a:effectStyle><a:effectLst/></a:effectStyle>',
    '<a:effectStyle><a:effectLst/></a:effectStyle>',
  ].join('');
  const backgrounds = [
    '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>',
    '<a:solidFill><a:schemeClr val="phClr"><a:tint val="95000"/></a:schemeClr></a:solidFill>',
    '<a:solidFill><a:schemeClr val="phClr"><a:shade val="90000"/></a:schemeClr></a:solidFill>',
  ].join('');

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="IndNetGlobal">',
    '<a:themeElements>',
    '<a:clrScheme name="IndNetGlobal">',
    '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>',
    '<a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>',
    '<a:dk2><a:srgbClr val="1F2933"/></a:dk2>',
    '<a:lt2><a:srgbClr val="F4F6F8"/></a:lt2>',
    '<a:accent1><a:srgbClr val="1890FF"/></a:accent1>',
    '<a:accent2><a:srgbClr val="722ED1"/></a:accent2>',
    '<a:accent3><a:srgbClr val="13C2C2"/></a:accent3>',
    '<a:accent4><a:srgbClr val="52C41A"/></a:accent4>',
    '<a:accent5><a:srgbClr val="FAAD14"/></a:accent5>',
    '<a:accent6><a:srgbClr val="F5222D"/></a:accent6>',
    '<a:hlink><a:srgbClr val="1890FF"/></a:hlink>',
    '<a:folHlink><a:srgbClr val="722ED1"/></a:folHlink>',
    '</a:clrScheme>',
    '<a:fontScheme name="IndNetGlobal">',
    '<a:majorFont><a:latin typeface="Inter"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>',
    '<a:minorFont><a:latin typeface="Inter"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>',
    '</a:fontScheme>',
    '<a:fmtScheme name="IndNetGlobal">',
    `<a:fillStyleLst>${fills}</a:fillStyleLst>`,
    `<a:lnStyleLst>${lines}</a:lnStyleLst>`,
    `<a:effectStyleLst>${effects}</a:effectStyleLst>`,
    `<a:bgFillStyleLst>${backgrounds}</a:bgFillStyleLst>`,
    '</a:fmtScheme>',
    '</a:themeElements>',
    '</a:theme>',
  ].join('');
}

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, `${AMP}amp;`)
    .replace(/</g, `${AMP}lt;`)
    .replace(/>/g, `${AMP}gt;`)
    .replace(/"/g, `${AMP}quot;`)
    .replace(/'/g, `${AMP}apos;`)
    // Control characters are illegal in XML 1.0.
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
}
