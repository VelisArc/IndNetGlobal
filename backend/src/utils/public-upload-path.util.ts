const privateDirectories = new Set(['documents', 'chat', 'feedback', 'private-storage']);
const rasterImage = /\.(?:avif|gif|jpe?g|png|webp)$/i;

/** Permit only canonical legacy image paths under the public upload mount. */
export function isPublicUploadPath(path: string): boolean {
  try {
    const decoded = decodeURIComponent(path);
    if (!decoded.startsWith('/') || /[\\%:\u0000-\u001F\u007F]/.test(decoded))
      return false;
    const segments = decoded.slice(1).split('/');
    return (
      segments.every(
        (segment) =>
          segment.length > 0 &&
          !segment.startsWith('.') &&
          !segment.endsWith('.') &&
          segment === segment.trim() &&
          !privateDirectories.has(segment.toLowerCase()),
      ) && rasterImage.test(segments[segments.length - 1])
    );
  } catch {
    return false;
  }
}
