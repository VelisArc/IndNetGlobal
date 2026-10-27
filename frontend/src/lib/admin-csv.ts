import { apiGet } from '@/lib/api';

type ExportColumn<T> = { label: string; value: (row: T) => unknown };

type PageResult<T> = { rows: T[]; total: number; totalPages: number };

function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  // Prevent spreadsheet formulas from running when an exported cell starts
  // with a formula operator. Preserve negative numeric values as numbers.
  if (/^[=+@\t\r]/.test(text) || (/^-/.test(text) && !/^-\d+(?:\.\d+)?$/.test(text))) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export async function downloadAdminCsv<T>(args: {
  filename: string;
  columns: ExportColumn<T>[];
  fetchPage: (page: number, limit: number) => Promise<PageResult<T>>;
}) {
  const limit = 100;
  const maxRows = 10_000;
  const first = await args.fetchPage(1, limit);
  if (first.total > maxRows) {
    throw new Error(`This export has ${first.total.toLocaleString()} rows. Narrow the filters to 10,000 rows or fewer.`);
  }

  const rows = [...first.rows];
  for (let firstPage = 2; firstPage <= first.totalPages; firstPage += 5) {
    const pages = Array.from(
      { length: Math.min(5, first.totalPages - firstPage + 1) },
      (_, index) => firstPage + index,
    );
    const results = await Promise.all(pages.map((page) => args.fetchPage(page, limit)));
    for (const result of results) rows.push(...result.rows);
  }

  const lines = [
    args.columns.map((column) => csvCell(column.label)).join(','),
    ...rows.map((row) => args.columns.map((column) => csvCell(column.value(row))).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = args.filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return rows.length;
}

export async function fetchAdminPage<T>(
  endpoint: string,
  params: Record<string, string | number | undefined>,
  page: number,
  limit: number,
  collection: 'items' | 'transactions' = 'items',
): Promise<PageResult<T>> {
  const result = await apiGet<any>(endpoint, { ...params, page, limit });
  return {
    rows: (result[collection] || []) as T[],
    total: Number(result.total || 0),
    totalPages: Number(result.totalPages || 1),
  };
}
