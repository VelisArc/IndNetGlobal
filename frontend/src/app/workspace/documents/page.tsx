'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Search,
  RefreshCw,
  Plus,
  Edit,
  Download,
  Share,
  Folder,
  Eye,
  Trash2,
  Filter,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiDelete, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SkeletonTable } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from '@tanstack/react-table';

// ---------------------------------------------------------------- types

const DOCUMENT_STATUSES = ['draft', 'pending_review', 'approved', 'rejected', 'archived'] as const;
type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

const DOCUMENT_TYPES = ['contract', 'invoice', 'report', 'memo', 'approval', 'policy', 'specification', 'other'] as const;
type DocumentType = (typeof DOCUMENT_TYPES)[number];

interface Document {
  id: string;
  title: string;
  description?: string | null;
  type: DocumentType;
  status: DocumentStatus;
  created_by?: string | null;
  created_by_name?: string | null;
  version: number;
  file_size?: string | null;
  mime_type?: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
}

// ---------------------------------------------------------------- constants

const TYPE_BADGE_TONE: Record<DocumentType, 'default' | 'primary' | 'secondary' | 'success' | 'destructive' | 'outline'> = {
  contract: 'primary',
  invoice: 'secondary',
  report: 'outline',
  memo: 'secondary',
  approval: 'success',
  policy: 'destructive',
  specification: 'outline',
  other: 'default',
};

const STATUS_BADGE_TONE: Record<DocumentStatus, 'default' | 'primary' | 'secondary' | 'success' | 'destructive' | 'outline'> = {
  draft: 'outline',
  pending_review: 'warning' as any,
  approved: 'success',
  rejected: 'destructive',
  archived: 'outline',
};

const num = (value: unknown): number => Number(value) || 0;

const fileSizeLabel = (value?: string | null): string => {
  if (!value) return '-';
  const bytes = num(value);
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const dateLabel = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ---------------------------------------------------------------- page

export default function DocumentsPage() {
  const [summary, setSummary] = useState<{
    total_documents: number;
    total_size: number;
    by_type: Record<string, number>;
  } | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [summaryRes, docsRes] = await Promise.all([
        apiGet<{
          total_documents: number;
          total_size: number;
          by_type: Record<string, number>;
        }>('/private/documents/summary'),
        apiGet<Document[]>('/private/documents'),
      ]);
      setSummary(summaryRes || null);
      setDocuments(Array.isArray(docsRes) ? docsRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load document data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Filtered data
  const filteredDocuments = useMemo(() => {
    return documents.filter(d => {
      const matchesSearch = d.title.toLowerCase().includes(search.toLowerCase()) ||
                           (d.description && d.description.toLowerCase().includes(search.toLowerCase()));
      const matchesType = !typeFilter || d.type === typeFilter;
      const matchesStatus = !statusFilter || d.status === statusFilter;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [documents, search, typeFilter, statusFilter]);

  // Columns
  const columns: ColumnDef<Document>[] = useMemo(() => [
    {
      accessorKey: 'title',
      header: 'Title',
      cell: ({ getValue, row }) => (
        <div>
          <div className="font-medium text-slate-900">{getValue<string>()}</div>
          <div className="text-xs text-slate-500">v{(row.original as any).version}</div>
        </div>
      ),
    },
    {
      accessorKey: 'type',
      header: 'Type',
      cell: ({ getValue }) => {
        const type = getValue<DocumentType>();
        return (
          <Badge variant={TYPE_BADGE_TONE[type] || 'outline'}>
            {type.replace('_', ' ')}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => {
        const status = getValue<DocumentStatus>();
        return (
          <Badge
            variant={STATUS_BADGE_TONE[status] || 'outline'}
            className="capitalize"
          >
            {status.replace('_', ' ')}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'file_size',
      header: 'Size',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{fileSizeLabel(getValue<string | null>())}</span>,
    },
    {
      accessorKey: 'created_by_name',
      header: 'Created By',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{getValue<string | null>() || '-'}</span>,
    },
    {
      accessorKey: 'created_at',
      header: 'Created',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{dateLabel(getValue<string>())}</span>,
    },
  ], []);

  const table = useReactTable({
    data: filteredDocuments,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // Loading state
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Documents</h1>
        </div>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  // Empty state
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Document Management</h1>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Documents', value: summary?.total_documents ?? 0, icon: FileText },
          { label: 'Total Size', value: fileSizeLabel(summary?.total_size?.toString()), icon: Folder },
        ].map((kpi) => (
          <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {kpi.label}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
          </Card>
        ))}
      </div>

      <div className="flex gap-3">
        <div className="flex-1 min-w-64">
          <Input
            placeholder="Search by title or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <Select
          placeholder="Filter by type..."
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
        >
          <option value="">All Types</option>
          {(['contract', 'invoice', 'report', 'memo', 'approval', 'policy', 'specification', 'other'] as DocumentType[]).map(type => (
            <option key={type} value={type}>
              {type.replace('_', ' ')}
            </option>
          ))}
        </Select>
        <Select
          placeholder="Filter by status..."
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          {(['draft', 'pending_review', 'approved', 'rejected', 'archived'] as DocumentStatus[]).map(status => (
            <option key={status} value={status}>
              {status.replace('_', ' ')}
            </option>
          ))}
        </Select>
      </div>

      <Card className="!rounded-none border-slate-200 bg-white shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2 text-left">Title</th>
                <th className="px-3 py-2 text-left">Type</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Size</th>
                <th className="px-3 py-2 text-left">Created By</th>
                <th className="px-3 py-2 text-left">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                    No documents found
                  </td>
                </tr>
              ) : (
                table.getRowModel().getRows().map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    {table.getAllColumns().map((column) => (
                      <td key={column.id} className="px-3 py-2">
                        {flexRender(column.columnDef, row.getCellContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Toaster position="top-right" />
    </div>
  );
}