'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Search,
  RefreshCw,
  Plus,
  Edit,
  Download,
  FileText,
  TrendingUp,
  PieChart,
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

const REPORT_STATUSES = ['scheduled', 'completed', 'failed', 'processing'] as const;
type ReportStatus = (typeof REPORT_STATUSES)[number];

interface Report {
  id: string;
  name: string;
  type: string;
  status: ReportStatus;
  parameters: Record<string, unknown>;
  format: string;
  created_by?: string | null;
  created_by_name?: string | null;
  file_path?: string | null;
  size_bytes?: number | null;
  created_at: string;
  completed_at?: string | null;
}

// ---------------------------------------------------------------- constants

const STATUS_BADGE_TONE: Record<ReportStatus, 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline'> = {
  scheduled: 'outline',
  completed: 'success',
  failed: 'destructive',
  processing: 'warning' as any,
};

const num = (value: unknown): number => Number(value) || 0;

const fileSizeLabel = (value?: number | null): string => {
  if (!value) return '-';
  const bytes = value;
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
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// ---------------------------------------------------------------- page

export default function AnalyticsPage() {
  const [summary, setSummary] = useState<{
    total_reports: number;
    completed_reports: number;
    failed_reports: number;
    total_size: number;
  } | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [reportForm, setReportForm] = useState({ name: '', type: '', format: 'pdf', parameters: {} });

  const loadAll = useCallback(async () => {
    try {
      const [reportsRes] = await Promise.all([
        apiGet<Report[]>('/private/analytics/reports'),
      ]);
      setReports(Array.isArray(reportsRes) ? reportsRes : []);
      
      // Calculate summary
      const total = reportsRes?.length || 0;
      const completed = reportsRes?.filter(r => r.status === 'completed').length || 0;
      const failed = reportsRes?.filter(r => r.status === 'failed').length || 0;
      const totalSize = reportsRes?.reduce((sum, r) => sum + (r.size_bytes || 0), 0) || 0;
      
      setSummary({
        total_reports: total,
        completed_reports: completed,
        failed_reports: failed,
        total_size: totalSize,
      });
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load analytics data'));
    } finally {
      setLoading(false);
    }
  }, []);

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/private/analytics/reports/generate', { type: reportForm.type, parameters: reportForm.parameters });
      toast.success('Report generation started');
      setGenerateModalOpen(false);
      setReportForm({ name: '', type: '', format: 'pdf', parameters: {} });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not generate report'));
    }
  };

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Filtered data
  const filteredReports = useMemo(() => {
    return reports.filter(r => {
      const matchesSearch = r.name.toLowerCase().includes(search.toLowerCase()) ||
                           r.type.toLowerCase().includes(search.toLowerCase());
      const matchesType = !typeFilter || r.type === typeFilter;
      const matchesStatus = !statusFilter || r.status === statusFilter;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [reports, search, typeFilter, statusFilter]);

  // Columns
  const columns: ColumnDef<Report>[] = useMemo(() => [
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ getValue, row }) => (
        <div>
          <div className="font-medium text-slate-900">{getValue<string>()}</div>
          <div className="text-xs text-slate-500">{row.original.type ?? ''}</div>
        </div>
      ),
    },
    {
      accessorKey: 'type',
      header: 'Type',
      cell: ({ getValue }) => <span className="font-mono text-xs text-slate-600">{getValue<string>()}</span>,
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => {
        const status = getValue<ReportStatus>();
        return <Badge variant={STATUS_BADGE_TONE[status] || 'outline'}>{status}</Badge>;
      },
    },
    {
      accessorKey: 'format',
      header: 'Format',
      cell: ({ getValue }) => <Badge variant="outline" className="font-mono text-xs">{getValue<string>().toUpperCase()}</Badge>,
    },
    {
      accessorKey: 'file_path',
      header: 'File Size',
      cell: ({ getValue, row }) => (
        <span className="text-slate-500 text-sm">
          {fileSizeLabel((row.original as any).size_bytes)}
        </span>
      ),
    },
    {
      accessorKey: 'created_at',
      header: 'Created',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{dateLabel(getValue<string>())}</span>,
    },
  ], []);

  const table = useReactTable({
    data: filteredReports,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // Loading state
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Analytics & Reports</h1>
        </div>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  // Empty state
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Analytics & Reports</h1>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Reports', value: summary?.total_reports ?? 0, icon: FileText },
          { label: 'Completed', value: summary?.completed_reports ?? 0, icon: TrendingUp },
          { label: 'Failed', value: summary?.failed_reports ?? 0, icon: BarChart3 },
          { label: 'Total Size', value: fileSizeLabel(summary?.total_size), icon: PieChart },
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
            placeholder="Search by name or type..."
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
          <option value="procurement">Procurement Analytics</option>
          <option value="inventory">Inventory Analytics</option>
          <option value="finance">Financial Analytics</option>
          <option value="supply-chain">Supply Chain Analytics</option>
        </Select>
        <Select
          placeholder="Filter by status..."
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          {(['scheduled', 'completed', 'failed', 'processing'] as ReportStatus[]).map(status => (
            <option key={status} value={status}>
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </option>
          ))}
        </Select>
        <Button onClick={() => setGenerateModalOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Generate Report
        </Button>
      </div>

      <Card className="!rounded-none border-slate-200 bg-white shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2 text-left">Name</th>
                <th className="px-3 py-2 text-left">Type</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Format</th>
                <th className="px-3 py-2 text-left">File Size</th>
                <th className="px-3 py-2 text-left">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReports.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                    No reports found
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