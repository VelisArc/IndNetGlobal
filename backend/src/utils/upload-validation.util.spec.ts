import {
  attachmentContentDisposition,
  decodeUploadFilename,
} from './upload-validation.util';

describe('decodeUploadFilename', () => {
  it('keeps plain ASCII names unchanged', () => {
    expect(decodeUploadFilename('invoice-2026.pdf')).toBe('invoice-2026.pdf');
  });

  it('recovers UTF-8 names decoded as latin1 by the multipart parser', () => {
    const mangled = Buffer.from('रिपोर्ट.png', 'utf8').toString('latin1');
    expect(decodeUploadFilename(mangled)).toBe('रिपोर्ट.png');
  });

  it('keeps names that are already valid Unicode', () => {
    expect(decodeUploadFilename('facturé.pdf')).toBe('facturé.pdf');
  });

  it('strips path separators and control characters', () => {
    expect(decodeUploadFilename('../evil\u0000name.pdf')).toBe(
      '.. evil name.pdf',
    );
  });

  it('returns an empty string for missing names', () => {
    expect(decodeUploadFilename(undefined)).toBe('');
    expect(decodeUploadFilename(null)).toBe('');
  });
});

describe('attachmentContentDisposition', () => {
  it('keeps ASCII names and adds RFC 5987 encoding', () => {
    expect(attachmentContentDisposition('report.pdf')).toBe(
      `attachment; filename="report.pdf"; filename*=UTF-8''report.pdf`,
    );
  });

  it('uses an ASCII fallback plus encoded non-ASCII names', () => {
    const value = attachmentContentDisposition('रिपोर्ट.pdf');
    expect(value).toContain('filename="_______.pdf"');
    expect(value).toContain(
      "filename*=UTF-8''%E0%A4%B0%E0%A4%BF%E0%A4%AA%E0%A5%8B%E0%A4%B0%E0%A5%8D%E0%A4%9F.pdf",
    );
  });

  it('strips quotes and control characters from the fallback', () => {
    expect(
      attachmentContentDisposition('a"b.pdf').startsWith(
        'attachment; filename="a_b.pdf"',
      ),
    ).toBe(true);
    expect(attachmentContentDisposition('a\nb.pdf')).not.toContain('\n');
  });
});
