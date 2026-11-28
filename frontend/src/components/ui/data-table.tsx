'use client';

import React, { useMemo, useState } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  flexRender,
  SortingState,
  ColumnFiltersState,
  PaginationState,
  type CellContext,
  type ColumnDef as TanStackColumnDef,
  type Row,
} from '@tanstack/react-table';
import { ChevronDown, ChevronUp, ChevronsUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';

type TableCellContext<TData extends Record<string, any>> = Omit<CellContext<TData, any>, 'row'> & {
  row: Omit<Row<TData>, 'getValue'> & { getValue<TValue = any>(columnId: string): TValue };
};

type CompatibleColumnDef<TData extends Record<string, any>> = TanStackColumnDef<TData, any> extends infer TDef
  ? TDef extends unknown
    ? Omit<TDef, 'cell'> & { cell?: React.ReactNode | ((context: TableCellContext<TData>) => React.ReactNode) }
    : never
  : never;

export type ColumnDef<TData extends Record<string, any>> = CompatibleColumnDef<TData>;

interface DataTableProps<T extends Record<string, any>> {
  data: T[];
  columns: ColumnDef<T>[];
  searchable?: boolean;
  searchPlaceholder?: string;
  pageSize?: number;
  pageSizeOptions?: number[];
  onRowClick?: (row: T) => void;
  className?: string;
  emptyMessage?: string;
  isLoading?: boolean;
}

export function DataTable<T extends Record<string, any>>({
  data,
  columns: columnDefs,
  searchable = true,
  searchPlaceholder = 'Search...',
  pageSize: defaultPageSize = 10,
  pageSizeOptions = [10, 20, 50],
  onRowClick,
  className = '',
  emptyMessage = 'No data found',
  isLoading = false,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: defaultPageSize,
  });

  const columns = useMemo(() => columnDefs, [columnDefs]);

  const table = useReactTable({
    data,
    columns: columns as TanStackColumnDef<T, any>[],
    state: {
      sorting,
      columnFilters,
      globalFilter,
      pagination,
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    enableSortingRemoval: false,
  });

  const prevDataLengthRef = React.useRef(data.length);
  React.useEffect(() => {
    if (data.length !== prevDataLengthRef.current) {
      prevDataLengthRef.current = data.length;
      setPagination((p) => ({ ...p, pageIndex: 0 }));
    }
  }, [data.length]);

  const totalRows = table.getFilteredRowModel().rows.length;
  const { pageIndex, pageSize } = table.getState().pagination;
  const from = pageIndex * pageSize + 1;
  const to = Math.min((pageIndex + 1) * pageSize, totalRows);

  return (
    <div className={`space-y-3 ${className}`}>
      {searchable && (
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-light" />
          <input
            value={globalFilter}
            onChange={(e) => {
              setGlobalFilter(e.target.value);
              setPagination((p) => ({ ...p, pageIndex: 0 }));
            }}
            placeholder={searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 border border-border rounded-md text-sm focus-visible:outline-2 focus-visible:outline-primary-500 bg-white"
          />
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-border-light bg-white shadow-card">
        <table className="w-full text-sm">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-border-light bg-surface-subtle">
                {headerGroup.headers.map((header) => {
                  const sortDir = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      className={`px-4 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wide ${
                        header.column.getCanSort() ? 'cursor-pointer select-none hover:text-text' : ''
                      }`}
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      <div className="flex items-center gap-1">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getCanSort() && (
                          <span className="inline-flex">
                            {sortDir === 'asc' ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : sortDir === 'desc' ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronsUpDown className="w-3.5 h-3.5 text-text-light" />
                            )}
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: pageSize }).map((_, i) => (
                <tr key={`skeleton-${i}`} className="border-b border-border">
                  {columns.map((col) => (
                    <td key={col.id} className="px-4 py-3.5">
                      <div className="h-4 w-3/4 rounded bg-slate-200 animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-10 text-center text-text-muted">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className={`border-b border-border last:border-0 transition-colors ${
                    onRowClick ? 'cursor-pointer hover:bg-surface-muted' : 'hover:bg-surface-muted/50'
                  }`}
                  onClick={() => onRowClick?.(row.original)}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3.5 text-text">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-text-muted">
          Showing {totalRows > 0 ? `${from} to ${to}` : '0'} of {totalRows} results
        </p>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-text-muted">Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPagination((p) => ({ ...p, pageSize: Number(e.target.value), pageIndex: 0 }));
              }}
              className="text-sm border border-border rounded-lg px-2 py-1 bg-white"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="p-1.5 rounded-lg hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm text-text-muted px-2">
              {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}
            </span>
            <button
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="p-1.5 rounded-lg hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
