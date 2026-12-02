'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  DollarSign,
  FileCheck2,
  FileSpreadsheet,
  Package,
  RefreshCw,
  TrendingUp,
  Truck,
  Users,
} from '@/components/icons/lucide-fallback';
import { apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import {
  AdminPageHeader,
  StatCard,
  ToneChip,
  errorMessage,
  formatMoney,
} from '@/components/admin/admin-ui';

interface PlatformAnalytics {
  overview: {
    total_gmv: number;
    total_inquiries: number;
    total_purchase_orders: number;
    total_products: number;
    total_organizations: number;
    total_users: number;
    total_transactions: number;
  };
  funnel: Array<{
    stage: string;
    count: number;
    percentage: number;
  }>;
  org_types: Array<{
    type: string;
    count: number;
  }>;
}

export default function AdminAnalyticsPage() {
  const [data, setData] = useState<PlatformAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet<PlatformAnalytics>('/private/admin/analytics/platform');
      setData(res);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load platform analytics'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />

      <AdminPageHeader
        title="Platform Analytics Console"
        description="Comprehensive cross-platform monitoring of commerce gross volume, procurement funnel progression, and ecosystem participation."
        action={
          <Button size="sm" variant="outline" className="!rounded-none" onClick={() => void load()}>
            <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      {loading || !data ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} variant="card" className="h-24" />
          ))}
        </div>
      ) : (
        <>
          {/* Top Level Metric Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label="Gross Transaction Volume"
              value={formatMoney(data.overview.total_gmv, 'INR')}
              hint="Total PO Contract Values"
              tone="emerald"
              icon={<DollarSign className="h-5 w-5" />}
            />
            <StatCard
              label="Purchase Orders Placed"
              value={data.overview.total_purchase_orders}
              hint={`${data.overview.total_inquiries} inquiries processed`}
              tone="blue"
              icon={<FileCheck2 className="h-5 w-5" />}
            />
            <StatCard
              label="Catalog Products"
              value={data.overview.total_products}
              hint="Active marketplace listings"
              tone="indigo"
              icon={<Package className="h-5 w-5" />}
            />
            <StatCard
              label="Registered Ecosystem"
              value={data.overview.total_organizations}
              hint={`${data.overview.total_users} active operators`}
              tone="violet"
              icon={<Building2 className="h-5 w-5" />}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            {/* Procurement Conversion Funnel */}
            <div className="border border-slate-200 bg-white p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    B2B Commerce Funnel (Inquiry ➔ Delivery)
                  </h3>
                </div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Conversion Pipeline
                </span>
              </div>

              <div className="space-y-3">
                {data.funnel.map((step, idx) => (
                  <div key={step.stage} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {idx + 1}. {step.stage}
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {step.count.toLocaleString('en-IN')}{' '}
                        <span className="text-slate-400 text-[10px]">({step.percentage}%)</span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden bg-slate-100">
                      <div
                        className="h-full bg-blue-600 transition-all duration-500"
                        style={{ width: `${Math.max(step.percentage, 4)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                Measures conversion from initial buyer inquiries through quotation, formal PO generation,
                and completed logistics delivery.
              </div>
            </div>

            {/* Organization Type Distribution */}
            <div className="border border-slate-200 bg-white p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">Tenant Classification</h3>
                </div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Org Mix
                </span>
              </div>

              <div className="space-y-2">
                {data.org_types.map((item) => {
                  const percent = data.overview.total_organizations
                    ? Math.round((item.count / data.overview.total_organizations) * 100)
                    : 0;
                  return (
                    <div
                      key={item.type}
                      className="flex items-center justify-between border border-slate-100 p-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <ToneChip tone="blue" className="text-[9px] py-0">
                          {item.type}
                        </ToneChip>
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {item.count}{' '}
                        <span className="text-slate-400 text-[10px]">({percent}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                Represents distribution of registered buyers, OEM manufacturers, distributors, and service providers.
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
