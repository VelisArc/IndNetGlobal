import { BadRequestException } from '@nestjs/common';
import { promises as fs } from 'fs';
import { extname } from 'path';

/**
 * Server-side upload validation. The browser-supplied MIME type and filename
 * are untrusted, so the file signature (magic bytes) is checked as well.
 *
 * This blocks stored-XSS payloads (HTML/SVG disguised as an image) and
 * executable formats from ever becoming publicly servable.
 */
const SIGNATURES: Record<string, number[][]> = {
  pdf: [[0x25, 0x50, 0x44, 0x46]], // %PDF
  png: [[0x89, 0x50, 0x4e, 0x47]],
  jpg: [
    [0xff, 0xd8, 0xff],
    [0x89, 0x50, 0x4e, 0x47], // some tools emit PNG
  ],
  jpeg: [[0xff, 0xd8, 0xff]],
  gif: [[0x47, 0x49, 0x46, 0x38]],
  webp: [[0x52, 0x49, 0x46, 0x46]], // RIFF....WEBP
  doc: [[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]],
  docx: [[0x50, 0x4b, 0x03, 0x04]],
  xls: [[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]],
  xlsx: [[0x50, 0x4b, 0x03, 0x04]],
  ppt: [[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]],
  pptx: [[0x50, 0x4b, 0x03, 0x04]],
  txt: [],
  csv: [],
};

const MIME_BY_EXT: Record<string, string[]> = {
  pdf: ['application/pdf'],
  png: ['image/png'],
  jpg: ['image/jpeg', 'image/jpg'],
  jpeg: ['image/jpeg', 'image/jpg'],
  gif: ['image/gif'],
  webp: ['image/webp'],
  doc: ['application/msword'],
  docx: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  xls: ['application/vnd.ms-excel'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ppt: ['application/vnd.ms-powerpoint'],
  pptx: [
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ],
  txt: ['text/plain'],
  csv: ['text/csv', 'application/csv', 'text/plain'],
};

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp'];

/**
 * Multipart filename parameters arrive as latin1 from busboy/multer, so a
 * UTF-8 name such as "रिपोर्ट.pdf" turns into "à¤°à¤¿...". Reinterpret the raw
 * bytes as UTF-8 when the string is entirely in the latin1 range; anything
 * already decoded as Unicode is returned untouched.
 */
export function decodeUploadFilename(name?: string | null): string {
  const raw = String(name || '').trim();
  if (!raw) return '';
  for (const char of raw) {
    if ((char.codePointAt(0) ?? 0) > 0xff) return raw;
  }
  const decoded = Buffer.from(raw, 'latin1').toString('utf8');
  if (decoded.includes('\uFFFD')) return raw;
  // Strip path separators and control characters; the display name is not a
  // filesystem path and must never smuggle a second name into a header.
  // eslint-disable-next-line no-control-regex -- control characters must be stripped from header values
  return decoded.replace(/[\\/\u0000-\u001f\u007f]/g, ' ').trim();
}

/**
 * Safe `Content-Disposition` value for a user-supplied filename. Header values
 * are latin1-only, so non-ASCII names are sent through RFC 5987 `filename*`.
 */
export function attachmentContentDisposition(name?: string | null): string {
  const clean = decodeUploadFilename(name) || 'attachment';
  const fallback =
    clean
      .replace(/[^\x20-\x7e]/g, '_')
      .replace(/["\\]/g, '_')
      .slice(0, 200) || 'attachment';
  const encoded = encodeURIComponent(clean).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

export const DOCUMENT_EXTENSIONS = [
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'csv',
];

function startsWith(buffer: Buffer, bytes: number[]): boolean {
  return bytes.every((byte, index) => buffer[index] === byte);
}

export async function validateUploadedFile(
  file: {
    path?: string;
    buffer?: Buffer;
    originalname: string;
    mimetype?: string;
    size?: number;
  },
  options: {
    allowedExtensions: string[];
    maxBytes?: number;
  },
): Promise<{ extension: string }> {
  const extension = extname(file.originalname || '')
    .replace('.', '')
    .toLowerCase();
  if (!extension || !options.allowedExtensions.includes(extension)) {
    throw new BadRequestException(
      `Unsupported file type. Allowed: ${options.allowedExtensions.join(', ')}`,
    );
  }

  if (options.maxBytes && Number(file.size || 0) > options.maxBytes) {
    throw new BadRequestException('File is too large');
  }

  const expectedMimes = MIME_BY_EXT[extension] || [];
  if (
    file.mimetype &&
    expectedMimes.length > 0 &&
    !expectedMimes.includes(file.mimetype.toLowerCase())
  ) {
    throw new BadRequestException(
      'File content type does not match its extension',
    );
  }

  if (SIGNATURES[extension] && SIGNATURES[extension].length > 0) {
    let header: Buffer | undefined;
    if (file.buffer) {
      header = file.buffer.subarray(0, 12);
    } else if (file.path) {
      let handle: any;
      try {
        handle = await fs.open(file.path, 'r');
        header = Buffer.alloc(12);
        await handle.read(header, 0, header.length, 0);
      } finally {
        await handle?.close();
      }
    }
    if (
      header &&
      !SIGNATURES[extension].some((sig) => startsWith(header, sig))
    ) {
      throw new BadRequestException(
        'File signature does not match its extension',
      );
    }
  }

  return { extension };
}

export async function removeFileQuietly(path?: string): Promise<void> {
  if (!path) return;
  await fs.unlink(path).catch(() => undefined);
}
