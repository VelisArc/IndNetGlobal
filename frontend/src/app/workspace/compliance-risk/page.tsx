'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type RecordItem = Record<string, any>;
type ComplianceData = {
  stats: RecordItem | null;
  frameworks: RecordItem[];
  assessments: RecordItem[];
  risks: RecordItem[];
  controls: RecordItem[];
};

const emptyData: ComplianceData = {
  stats: null,
  frameworks: [],
  assessments: [],
  risks: [],
  controls: [],
};

function rowsFrom(response: any): RecordItem[] {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.results)) return response.results;
  return [];
}

function RecordList({ items, loading, label }: { items: RecordItem[]; loading: boolean; label: string }) {
  if (loading) {
    return <p className="py-8 text-center text-sm text-slate-500">Loading {label.toLowerCase()}…</p>;
  }
  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-slate-500">No {label.toLowerCase()} found for this organization.</p>;
  }

  return (
    <div className="divide-y divide-slate-100">
      {items.map((item, index) => {
        const title = item.name || item.title || item.frameworkName || item.riskName || `${label.slice(0, -1)} ${index + 1}`;
        const status = item.status || item.result || item.severity;
        return (
          <article key={item.id || item.key || index} className="flex flex-wrap items-start justify-between gap-3 py-4">
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-900">{title}</h3>
              {item.description && <p className="mt-1 max-w-3xl text-sm text-slate-600">{item.description}</p>}
              <p className="mt-1 text-xs text-slate-500">
                {[item.type, item.category, item.owner, item.updatedAt || item.updated_at]
                  .filter(Boolean)
                  .map((value) => String(value))
                  .join(' · ') || 'Organization record'}
              </p>
            </div>
            {status && <Badge variant="outline">{String(status).replaceAll('_', ' ')}</Badge>}
          </article>
        );
      })}
    </div>
  );
}

export default function ComplianceRiskPage() {
  const [data, setData] = useState<ComplianceData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      apiGet<RecordItem>('/compliance-risk/stats'),
      apiGet<any>('/compliance-risk/frameworks', { limit: 100 }),
      apiGet<any>('/compliance-risk/assessments', { limit: 100 }),
      apiGet<any>('/compliance-risk/risks', { limit: 100 }),
      apiGet<any>('/compliance-risk/controls', { limit: 100 }),
    ]);

    const next: ComplianceData = {
      stats: results[0].status === 'fulfilled' ? results[0].value : null,
      frameworks: results[1].status === 'fulfilled' ? rowsFrom(results[1].value) : [],
      assessments: results[2].status === 'fulfilled' ? rowsFrom(results[2].value) : [],
      risks: results[3].status === 'fulfilled' ? rowsFrom(results[3].value) : [],
      controls: results[4].status === 'fulfilled' ? rowsFrom(results[4].value) : [],
    };
    setData(next);

    const firstFailure = results.find((result) => result.status === 'rejected');
    if (firstFailure?.status === 'rejected') {
      setError(firstFailure.reason?.response?.data?.message || 'Some compliance data could not be loaded. Check your role access and try again.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const stats = data.stats || {};
  const summaryCards = [
    { label: 'Frameworks', value: stats.frameworks ?? data.frameworks.length, icon: ShieldCheck },
    { label: 'Assessments', value: stats.assessments ?? data.assessments.length, icon: ClipboardCheck },
    { label: 'Open risks', value: stats.openRisks ?? stats.open_risks ?? data.risks.length, icon: AlertTriangle },
    { label: 'Controls', value: stats.controls ?? data.controls.length, icon: CheckCircle2 },
  ];

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Compliance &amp; Risk</h1>
          <p className="mt-1 text-sm text-slate-600">Review your organization’s frameworks, assessments, controls, and active risks.</p>
        </div>
        <Button variant="outline" onClick={() => void refresh()} isLoading={loading} leftIcon={<RefreshCw className="h-4 w-4" />}>
          Refresh
        </Button>
      </header>

      {error && <div role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error}</div>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardHeader className="mb-0 flex flex-row items-center justify-between gap-3 border-0 pb-0">
              <div>
                <CardDescription>{label}</CardDescription>
                <CardTitle className="mt-1 text-2xl">{loading ? '—' : value}</CardTitle>
              </div>
              <Icon className="h-5 w-5 text-slate-500" aria-hidden="true" />
            </CardHeader>
          </Card>
        ))}
      </section>

      <Tabs defaultValue="frameworks" className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="frameworks">Frameworks</TabsTrigger>
          <TabsTrigger value="assessments">Assessments</TabsTrigger>
          <TabsTrigger value="risks">Risks</TabsTrigger>
          <TabsTrigger value="controls">Controls</TabsTrigger>
        </TabsList>
        {([
          ['frameworks', 'Frameworks', data.frameworks],
          ['assessments', 'Assessments', data.assessments],
          ['risks', 'Risks', data.risks],
          ['controls', 'Controls', data.controls],
        ] as const).map(([key, label, items]) => (
          <TabsContent key={key} value={key}>
            <Card>
              <CardHeader>
                <CardTitle>{label}</CardTitle>
                <CardDescription>Records for your current organization.</CardDescription>
              </CardHeader>
              <RecordList items={items} loading={loading} label={label} />
            </Card>
          </TabsContent>
        ))}
      </Tabs>
    </main>
  );
}
