'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Filter,
  RefreshCw,
  ChevronDown,
  Search,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SkeletonTable } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from '@tanstack/react-table';

// ---------------------------------------------------------------- types

interface ActivityEvent {
  id: string;
  organization_id: string;
  actor_user_id: string | null;
  actor_user_name?: string | null;
  actor_organization_id: string | null;
  actor_organization_name?: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at: string;
}

const ACTION_CATEGORIES: Record<string, string> = {
  user: 'User Management',
  org: 'Organization',
  product: 'Catalog',
  supplier: 'Supplier',
  order: 'Orders',
  procurement: 'Procurement',
  inventory: 'Inventory',
  finance: 'Finance',
  auth: 'Authentication',
  system: 'System',
};

const num = (value: unknown): number => Number(value) || 0;

const dateLabel = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// ---------------------------------------------------------------- page

export default function ActivityPage() {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [resourceTypeFilter, setResourceTypeFilter] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (actionFilter) params.set('action', actionFilter);
      if (resourceTypeFilter) params.set('resource_type', resourceTypeFilter);
      
      const data = await apiGet<ActivityEvent[]>(`/private/activity?${params.toString()}`);
      setEvents(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load activity data'));
    } finally {
      setLoading(false);
    }
  }, [search, actionFilter, resourceTypeFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Columns
  const columns: ColumnDef<ActivityEvent>[] = useMemo(() => [
    {
      accessorKey: 'created_at',
      header: 'When',
      cell: ({ getValue }) => dateLabel(getValue<string>()),
    },
    {
      accessorKey: 'actor_user_name',
      header: 'User',
      cell: ({ getValue, row }) => {
        const name = getValue<string | null>();
        const actorOrg = (row.original as any).actor_organization_name;
        return (
          <div className="text-sm">
            <div className="font-medium text-slate-900">{name || (row.original as any).actor_organization_name || 'System'}</div>
            <div className="text-xs text-slate-500">{(row.original as any).action}</div>
          </div>
        );
      },
    },
    {
      accessorKey: 'action',
      header: 'Action',
      cell: ({ getValue }) => {
        const action = getValue<string>();
        const category = ACTION_CATEGORIES[action.split('.')[0]] || 'System';
        return (
          <Badge variant="outline" className="font-mono text-xs">
            {action}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'resource_type',
      header: 'Resource',
      cell: ({ getValue }) => {
        const type = getValue<string>();
        return <span className="text-slate-600 text-sm">{type}</span>;
      },
    },
    {
      accessorKey: 'ip_address',
      header: 'IP Address',
      cell: ({ getValue }) => {
        const ip = getValue<string | null>();
        return <span className="font-mono text-xs text-slate-500">{ip || '-'}</span>;
      },
    },
  ], []);

  const uniqueActions = useMemo(() => {
    const actions = new Set<string>();
    events.forEach(e => {
      const prefix = e.action.split('.')[0];
      if (ACTION_CATEGORIES[prefix]) actions.add(prefix);
    });
    return Array.from(actions).sort();
  }, [events]);

  const uniqueResourceTypes = useMemo(() => {
    return [...new Set(events.map(e => e.resource_type))].sort();
  }, [events]);

  // Table
  const table = useReactTable({
    data: events,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Activity Ledger</h1>
        </div>
        <SkeletonTable rows={10} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Activity Ledger</h1>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-64">
          <Input
            placeholder="Search events..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <Select
          placeholder="Filter by action..."
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
        >
          <option value="">All Actions</option>
          {uniqueActions.map(action => (
            <option key={action} value={action}>
              {action}
            </option>
          ))}
        </Select>
        <Select
          placeholder="Filter by resource..."
          value={resourceTypeFilter}
          onChange={(e) => setResourceTypeFilter(e.target.value)}
        >
          <option value="">All Resources</option>
          {uniqueResourceTypes.map(type => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </Select>
      </div>

      <Card className="!rounded-none border-slate-200 bg-white shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2 text-left">When</th>
                <th className="px-3 py-2 text-left">User</th>
                <th className="px-3 py-2 text-left">Action</th>
                <th className="px-3 py-2 text-left">Resource</th>
                <th className="px-3 py-2 text-left">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                    No activity events found
                  </td>
                </tr>
              ) : (
                events.map((event) => (
                  <tr key={event.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-slate-500 text-xs">
                      {dateLabel(event.created_at)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-sm">
                        <div className="font-medium text-slate-900">
                          {event.actor_user_name || event.actor_organization_name || 'System'}
                        </div>
                        <div className="text-xs text-slate-400">
                          {(event.actor_user_id || event.actor_organization_id)}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant="outline" className="font-mono text-xs">
                        {event.action}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-slate-600 text-sm">
                      {event.resource_type}
                      {event.resource_id && ` #${event.resource_id.slice(0, 8)}`}
                    </td>
                    <td className="px-3 py-2 text-slate-500 font-mono text-xs">
                      {event.ip_address || '-'}
                    </td>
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