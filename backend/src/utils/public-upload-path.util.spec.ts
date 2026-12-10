import { isPublicUploadPath } from './public-upload-path.util';

describe('legacy public uploads', () => {
  it.each(['/logo.png', '/products/part%20photo.jpg', '/profile/logo.webp'])(
    'permits legacy public images at %s',
    (path) => expect(isPublicUploadPath(path)).toBe(true),
  );

  it.each([
    '/documents/photo.png', '/CHAT/photo.png', '/feedback/photo.png',
    '/private-storage/photo.png', '/report.pdf', '/profile/', '/profile//logo.png',
    '/.hidden/photo.png', '/invalid%url/image.jpg', '/profile/image.svg',
  ])('rejects private or invalid paths at %s', (path) => {
    expect(isPublicUploadPath(path)).toBe(false);
  });
});
