import { decodeUploadFilename } from './upload-validation.util';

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
    expect(decodeUploadFilename('../evil\u0000name.pdf')).toBe('.. evil name.pdf');
  });

  it('returns an empty string for missing names', () => {
    expect(decodeUploadFilename(undefined)).toBe('');
    expect(decodeUploadFilename(null)).toBe('');
  });
});
