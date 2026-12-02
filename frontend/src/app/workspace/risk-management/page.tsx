'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  Search,
  RefreshCw,
  Plus,
  Edit,
  CheckCircle,
  Clock,
  TrendingDown,
  BarChart3,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal, ModalBody, ModalHeader } from '@/components/ui/modal';
import { SkeletonTable } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from '@tanstack/react-table';

// ---------------------------------------------------------------- types

const RISK_STATUSES = ['low', 'medium', 'high', 'critical'] as const;
type RiskStatus = (typeof RISK_STATUSES)[number];

const RISK_CATEGORIES = ['supplier', 'financial', 'operational', 'compliance', 'market', 'geopolitical', 'technical', 'environmental'] as const;
type RiskCategory = (typeof RISK_CATEGORIES)[number];

interface Risk {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  category: RiskCategory;
  status: RiskStatus;
  impact_score: number;
  likelihood_score: number;
  risk_score: number;
  owner?: string | null;
  mitigation?: string | null;
  due_date?: string | null;
  created_at: string;
  updated_at: string;
}

// ---------------------------------------------------------------- constants

const STATUS_COLORS: Record<RiskStatus, 'default' | 'secondary' | 'warning' | 'destructive' | 'outline'> = {
  low: 'outline',
  medium: 'secondary',
  high: 'warning',
  critical: 'destructive',
};

const CATEGORY_LABELS: Record<RiskCategory, string> = {
  supplier: 'Supplier',
  financial: 'Financial',
  operational: 'Operational',
  compliance: 'Compliance',
  market: 'Market',
  geopolitical: 'Geopolitical',
  technical: 'Technical',
  environmental: 'Environmental',
};

const num = (value: unknown): number => Number(value) || 0;

const money = (value: unknown, currency = 'INR'): string => {
  const amount = num(value);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en-IN')}`;
  }
};

const dateLabel = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ---------------------------------------------------------------- page

export default function RiskManagementPage() {
  const [summary, setSummary] = useState<{
    total_risks: number;
    high_risks: number;
    critical_risks: number;
    total_impact: number;
  } | null>(null);
  const [risks, setRisks] = useState<Risk[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [summaryRes, risksRes] = await Promise.all([
        apiGet<{
          total_risks: number;
          high_risks: number;
          critical_risks: number;
          total_impact: number;
        }>('/private/risk-management/summary'),
        apiGet<Risk[]>('/private/risk-management'),
      ]);
      setSummary(summaryRes || null);
      setRisks(Array.isArray(risksRes) ? risksRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load risk data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Filtered data
  const filteredRisks = useMemo(() => {
    return risks.filter(r => {
      const matchesSearch = r.name.toLowerCase().includes(search.toLowerCase()) ||
                           r.code.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = !statusFilter || r.status === statusFilter;
      const matchesCategory = !categoryFilter || r.category === categoryFilter;
      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [risks, search, statusFilter, categoryFilter]);

  // Columns
  const columns: ColumnDef<Risk>[] = useMemo(() => [
    {
      accessorKey: 'code',
      header: 'Code',
      cell: ({ getValue }) => (
        <span className="font-mono text-xs text-slate-600">{getValue<string>()}</span>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Risk Name',
      cell: ({ getValue }) => <span className="font-medium text-slate-900">{getValue<string>()}</span>,
    },
    {
      accessorKey: 'category',
      header: 'Category',
      cell: ({ getValue }) => (
        <Badge variant="outline" className="font-mono text-xs">
          {CATEGORY_LABELS[getValue<RiskCategory>()] || getValue<RiskCategory>()}
        </Badge>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => {
        const status = getValue<RiskStatus>();
        const score = (getValue as any)(['impact_score', 'likelihood_score', 'risk_score'])?.risk_score || 0;
        return (
          <Badge
            variant={STATUS_COLORS[status] || 'outline'}
            className="capitalize"
          >
            {status}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'risk_score',
      header: 'Risk Score',
      cell: ({ getValue }) => {
        const score = getValue<number>();
        return (
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-slate-400" />
            <span className="font-mono text-sm text-slate-900">{score.toFixed(1)}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'due_date',
      header: 'Due Date',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{dateLabel(getValue<string | null>())}</span>,
    },
  ], []);

  const table = useReactTable({
    data: filteredRisks,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // Loading state
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Risk Management</h1>
        </div>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Risk Management</h1>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Risks', value: summary?.total_risks ?? 0, icon: AlertTriangle },
          { label: 'High Risks', value: summary?.high_risks ?? 0, icon: TrendingDown },
          { label: 'Critical Risks', value: summary?.critical_risks ?? 0, icon: ShieldAlert },
          { label: 'Total Impact', value: summary?.total_impact ?? 0, icon: BarChart3 },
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
            placeholder="Search by name or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <Select
          placeholder="Filter by status..."
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          {(['low', 'medium', 'high', 'critical'] as RiskStatus[]).map(status => (
            <option key={status} value={status}>
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </option>
          ))}
        </Select>
        <Select
          placeholder="Filter by category..."
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="">All Categories</option>
          {(['supplier', 'financial', 'operational', 'compliance', 'market', 'geopolitical', 'technical', 'environmental'] as RiskCategory[]).map(category => (
            <option key={category} value={category}>
              {CATEGORY_LABELS[category] || category}
            </option>
          ))}
        </Select>
      </div>

      <Card className="!rounded-none border-slate-200 bg-white shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2 text-left">Code</th>
                <th className="px-3 py-2 text-left">Name</th>
                <th className="px-3 py-2 text-left">Category</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Risk Score</th>
                <th className="px-3 py-2 text-left">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRisks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                    No risks found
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