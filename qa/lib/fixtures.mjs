/** Tiny valid fixtures used by upload/document suites. */
export const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO9Wl6sAAAAASUVORK5CYII=',
  'base64',
);

export const PDF_MINIMAL = Buffer.from(
  `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>
endobj
4 0 obj
<< /Length 44 >>
stream
BT /F1 12 Tf 20 100 Td (IndNet QA fixture) Tj ET
endstream
endobj
xref
0 5
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000206 00000 n 
trailer
<< /Size 5 /Root 1 0 R >>
startxref
297
%%EOF
`,
  'utf8',
);

export function formFile(buffer, filename, mimeType) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), filename);
  return form;
}

export function tag(marker, label) {
  return `${marker}-${label}`.slice(0, 120);
}

export function sku(marker, label) {
  return `QA${marker.replace(/[^A-Za-z0-9]/g, '').slice(-8)}-${label}`.toUpperCase();
}
