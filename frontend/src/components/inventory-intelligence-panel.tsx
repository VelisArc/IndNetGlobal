'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, AlertTriangle, ArrowRight, BarChart3, RefreshCw, TrendingUp } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface ReorderSuggestion {
  item: {
    id: string;
    sku: string;
    name: string;
    quantity_on_hand: number;
    reorder_point: number;
    reorder_quantity?: number;
  };
  recommended_quantity: number;
  urgency: 'critical' | 'high' | 'medium';
}

interface AbcItem {
  item_id?: string;
  sku?: string;
  name?: string;
  total_value: number;
  total_qty: number;
  count: number;
  pct: number;
  cumulative_pct: number;
  classification: 'A' | 'B' | 'C';
}

interface AbcReport {
  total_value: number;
  total_items: number;
  a_count: number;
  b_count: number;
  c_count: number;
  items: AbcItem[];
}

interface TurnoverReport {
  cogs: number;
  avg_inventory_value: number;
  turnover_ratio: number;
  days_of_stock: number;
  period_days: number;
}

const fmtCurrency = (value: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(
    Number.isFinite(value) ? value : 0,
  );

export function InventoryIntelligencePanel() {
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState<90 | 180 | 365>(90);
  const [reorder, setReorder] = useState<ReorderSuggestion[]>([]);
  const [abc, setAbc] = useState<AbcReport | null>(null);
  const [turnover, setTurnover] = useState<TurnoverReport | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [r, a, t] = await Promise.allSettled([
        apiGet<ReorderSuggestion[]>('/private/inventory/reorder-suggestions'),
        apiGet<AbcReport>('/private/inventory/abc-analysis', { days }),
        apiGet<TurnoverReport>('/private/inventory/turnover', { days }),
      ]);
      if (r.status === 'fulfilled') setReorder(Array.isArray(r.value) ? r.value : []);
      if (a.status === 'fulfilled') setAbc(a.value || null);
      if (t.status === 'fulfilled') setTurnover(t.value || null);
      if (r.status === 'rejected' && a.status === 'rejected' && t.status === 'rejected') {
        setError('Could not load inventory intelligence right now.');
      }
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const urgencyVariant = (u: string): 'danger' | 'warning' | 'info' =>
    u === 'critical' ? 'danger' : u === 'high' ? 'warning' : 'info';

  const classVariant = (c: string): 'success' | 'warning' | 'info' =>
    c === 'A' ? 'success' : c === 'B' ? 'warning' : 'info';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-text">Inventory Intelligence</h3>
          <p className="text-xs text-text-muted">
            ABC value classification, stock turnover velocity, and replenishment priorities from live movements.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {([90, 180, 365] as const).map((period) => (
            <button
              key={period}
              type="button"
              onClick={() => setDays(period)}
              className={`rounded border px-2.5 py-1 text-xs font-semibold transition-colors ${
                days === period
                  ? 'border-primary-600 bg-primary-600 text-white'
                  : 'border-border bg-white text-text-muted hover:bg-surface-muted'
              }`}
            >
              {period}d
            </button>
          ))}
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
            onClick={() => void load()}
            disabled={loading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <TrendingUp className="h-3.5 w-3.5" /> Turnover ratio
              </div>
              <p className="mt-1 text-2xl font-bold text-text">{turnover ? `${turnover.turnover_ratio}x` : '—'}</p>
              <p className="text-xs text-text-muted">Over last {days} days</p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <Activity className="h-3.5 w-3.5" /> Days of stock
              </div>
              <p className="mt-1 text-2xl font-bold text-text">
                {turnover && turnover.days_of_stock > 0 ? `${turnover.days_of_stock}d` : '—'}
              </p>
              <p className="text-xs text-text-muted">Estimated runway at current velocity</p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <BarChart3 className="h-3.5 w-3.5" /> Period COGS
              </div>
              <p className="mt-1 text-2xl font-bold text-text">{turnover ? fmtCurrency(turnover.cogs) : '—'}</p>
              <p className="text-xs text-text-muted">
                Avg stock: {turnover ? fmtCurrency(turnover.avg_inventory_value) : '—'}
              </p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <AlertTriangle className="h-3.5 w-3.5" /> Reorder alerts
              </div>
              <p className="mt-1 text-2xl font-bold text-text">{reorder.length}</p>
              <p className="text-xs text-text-muted">
                {reorder.filter((r) => r.urgency === 'critical').length} critical ·{' '}
                {reorder.filter((r) => r.urgency === 'high').length} high
              </p>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-text">Reorder Suggestions</h4>
                  <p className="text-xs text-text-muted">SKUs at or below reorder point, ranked by urgency.</p>
                </div>
                <Link
                  href="/workspace/inquiries"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 hover:underline"
                >
                  Raise RFQ <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              {reorder.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-muted">All tracked SKUs are above reorder level.</p>
              ) : (
                <div className="divide-y divide-border">
                  {reorder.slice(0, 12).map((row) => (
                    <div key={row.item.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-text">{row.item.name}</p>
                        <p className="text-xs text-text-muted">
                          {row.item.sku} · On hand {row.item.quantity_on_hand} / ROP {row.item.reorder_point}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge variant={urgencyVariant(row.urgency)} size="sm">
                          {row.urgency.toUpperCase()}
                        </Badge>
                        <span className="text-xs font-bold text-text">+{row.recommended_quantity}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-text">ABC Classification ({days}d)</h4>
                  <p className="text-xs text-text-muted">
                    A: ≤80% value · B: 80–95% · C: tail 5%
                  </p>
                </div>
                {abc && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                    <Badge variant="success" size="sm">A: {abc.a_count}</Badge>
                    <Badge variant="warning" size="sm">B: {abc.b_count}</Badge>
                    <Badge variant="info" size="sm">C: {abc.c_count}</Badge>
                  </div>
                )}
              </div>
              {!abc || abc.items.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-muted">
                  Record outbound stock movements to generate ABC classification.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {abc.items.slice(0, 12).map((row, idx) => (
                    <div key={row.item_id || row.sku || idx} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-text">{row.name || row.sku || 'Item'}</p>
                        <p className="text-xs text-text-muted">
                          {row.count} outflow{row.count === 1 ? '' : 's'} · {row.total_qty} units · {row.pct}% share
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs font-semibold text-text">{fmtCurrency(row.total_value)}</span>
                        <Badge variant={classVariant(row.classification)} size="sm">
                          {row.classification}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
