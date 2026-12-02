'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Leaf,
  Globe,
  Users,
  Shield,
  Search,
  RefreshCw,
  BarChart3,
  TrendingUp,
  Award,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { SkeletonTable } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from '@tanstack/react-table';
import { Select } from '@/components/ui/select';

// ---------------------------------------------------------------- types

const SCOPE_TYPES = ['1', '2', '3'] as const;
type ScopeType = (typeof SCOPE_TYPES)[number];

const EMISSION_STATUSES = ['not_reported', 'reported', 'verified', 'exceeded'] as const;
type EmissionStatus = (typeof EMISSION_STATUSES)[number];

interface Emission {
  id: string;
  scope: ScopeType;
  activity_type: string;
  amount_kg: number;
  amount_ton: number;
  unit: string;
  emission_factor?: number | null;
  period: string;
  status: EmissionStatus;
  created_at: string;
}

interface ESGSummary {
  total_emissions_kg: number;
  scope1_emissions: number;
  scope2_emissions: number;
  scope3_emissions: number;
  carbon_intensity?: number | null;
  sustainability_score: number;
  total_suppliers: number;
  certified_suppliers: number;
  diversity_score: number;
}

// ---------------------------------------------------------------- constants

const SCOPE_COLORS: Record<ScopeType, 'default' | 'primary' | 'secondary' | 'destructive' | 'outline'> = {
  '1': 'destructive',
  '2': 'secondary',
  '3': 'primary',
};

const STATUS_BADGE_TONE: Record<EmissionStatus, 'default' | 'primary' | 'secondary' | 'success' | 'destructive' | 'outline'> = {
  not_reported: 'outline',
  reported: 'secondary',
  verified: 'success',
  exceeded: 'destructive',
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

const formatNumber = (value: number): string => {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value);
};

// ---------------------------------------------------------------- page

export default function ESGPage() {
  const [summary, setSummary] = useState<ESGSummary | null>(null);
  const [emissions, setEmissions] = useState<Emission[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [summaryRes, emissionsRes] = await Promise.all([
        apiGet<ESGSummary>('/private/esg/summary'),
        apiGet<Emission[]>('/private/esg/emissions'),
      ]);
      setSummary(summaryRes || null);
      setEmissions(Array.isArray(emissionsRes) ? emissionsRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load ESG data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Filtered data
  const filteredEmissions = useMemo(() => {
    return emissions.filter(e => {
      const matchesSearch = e.activity_type.toLowerCase().includes(search.toLowerCase());
      const matchesScope = !scopeFilter || e.scope === scopeFilter;
      const matchesPeriod = !periodFilter || e.period.includes(periodFilter);
      return matchesSearch && matchesScope && matchesPeriod;
    });
  }, [emissions, search, scopeFilter, periodFilter]);

  // Columns
  const columns: ColumnDef<Emission>[] = useMemo(() => [
    {
      accessorKey: 'scope',
      header: 'Scope',
      cell: ({ getValue }) => {
        const scope = getValue<ScopeType>();
        return (
          <Badge
            variant={SCOPE_COLORS[scope] || 'outline'}
            className="font-mono text-xs"
          >
            Scope {scope}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'activity_type',
      header: 'Activity',
      cell: ({ getValue }) => <span className="font-medium text-slate-900">{getValue<string>()}</span>,
    },
    {
      accessorKey: 'amount_kg',
      header: 'CO₂ (kg)',
      cell: ({ getValue }) => (
        <span className="font-mono text-xs text-slate-600">
          {formatNumber(getValue<number>())}
        </span>
      ),
    },
    {
      accessorKey: 'amount_ton',
      header: 'CO₂ (ton)',
      cell: ({ getValue }) => (
        <span className="font-mono text-xs text-slate-600">
          {formatNumber(getValue<number>())}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => {
        const status = getValue<EmissionStatus>();
        return <Badge variant={STATUS_BADGE_TONE[status] || 'outline'}>{status.replace('_', ' ')}</Badge>;
      },
    },
    {
      accessorKey: 'period',
      header: 'Period',
      cell: ({ getValue }) => <span className="font-mono text-xs text-slate-500">{getValue<string>()}</span>,
    },
    {
      accessorKey: 'created_at',
      header: 'Created',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{dateLabel(getValue<string>())}</span>,
    },
  ], []);

  const table = useReactTable({
    data: filteredEmissions,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // Loading state
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">ESG Management</h1>
        </div>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  // Empty state
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">ESG Management</h1>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { 
            label: 'Total Emissions', 
            value: summary?.total_emissions_kg ?? 0, 
            unit: 'kg CO₂',
            icon: Leaf,
            color: 'text-emerald-600'
          },
          { 
            label: 'Sustainability Score', 
            value: summary?.sustainability_score ?? 0, 
            unit: '/100',
            icon: Award,
            color: 'text-amber-600'
          },
          { 
            label: 'Certified Suppliers', 
            value: summary?.certified_suppliers ?? 0, 
            unit: '',
            icon: Shield,
            color: 'text-blue-600'
          },
          { 
            label: 'Carbon Intensity', 
            value: summary?.carbon_intensity ?? 0, 
            unit: 'kg CO₂/₹M',
            icon: TrendingUp,
            color: 'text-green-600'
          },
        ].map((kpi) => (
          <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {kpi.label}
                </p>
                <p className="mt-1 text-xl font-bold flex items-center gap-1">
                  <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
                  <span className={kpi.unit ? 'tabular-nums' : ''}>
                    {kpi.unit ? formatNumber(kpi.value) + ' ' + kpi.unit : kpi.value}
                  </span>
                </p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3 lg:grid-cols-5">
        <Card className="!rounded-none border-slate-200 bg-slate-50 p-3 shadow-none">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Scope 1 (Direct)</p>
          <p className="mt-1 text-lg font-bold text-red-600">
            {formatNumber(summary?.scope1_emissions ?? 0)} kg
          </p>
        </Card>
        <Card className="!rounded-none border-slate-200 bg-slate-50 p-3 shadow-none">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Scope 2 (Indirect)</p>
          <p className="mt-1 text-lg font-bold text-blue-600">
            {formatNumber(summary?.scope2_emissions ?? 0)} kg
          </p>
        </Card>
        <Card className="!rounded-none border-slate-200 bg-slate-50 p-3 shadow-none">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Scope 3 (Value Chain)</p>
          <p className="mt-1 text-lg font-bold text-green-600">
            {formatNumber(summary?.scope3_emissions ?? 0)} kg
          </p>
        </Card>
      </div>

      <div className="flex gap-3">
        <div className="flex-1 min-w-64">
          <Input
            placeholder="Search by activity type..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <Select
          placeholder="Filter by scope..."
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value)}
        >
          <option value="">All Scopes</option>
          {(['1', '2', '3'] as ScopeType[]).map(scope => (
            <option key={scope} value={scope}>
              Scope {scope}
            </option>
          ))}
        </Select>
      </div>

      <Card className="!rounded-none border-slate-200 bg-white shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2 text-left">Scope</th>
                <th className="px-3 py-2 text-left">Activity</th>
                <th className="px-3 py-2 text-left">CO₂ (kg)</th>
                <th className="px-3 py-2 text-left">CO₂ (ton)</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Period</th>
                <th className="px-3 py-2 text-left">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEmissions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-4 text-center text-slate-500">
                    No emission records found
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-3 py-2">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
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