import api from '@/lib/api';

/**
 * Download an authenticated CSV export from a backend endpoint using the
 * configured Axios client (so auth headers and session refresh apply).
 */
export async function downloadServerCsv(
  url: string,
  fallbackFilename: string,
  params?: Record<string, string | number | boolean | undefined>,
): Promise<{ count: number; truncated: boolean }> {
  const response = await api.get<Blob>(url, {
    params,
    responseType: 'blob',
  });
  const disposition = String(response.headers?.['content-disposition'] || '');
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] || fallbackFilename;
  const count = Number(response.headers?.['x-export-count'] || 0);
  const truncated = response.headers?.['x-export-truncated'] === 'true';

  const blob =
    response.data instanceof Blob
      ? response.data
      : new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);

  return { count, truncated };
}
