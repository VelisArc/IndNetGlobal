'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BarChart2,
  CheckCircle,
  Database,
  FileText,
  GitBranch,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Tags,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal, ModalContent, ModalHeader, ModalTitle, ModalFooter } from '@/components/ui/modal';
import { Toaster, toast } from 'sonner';

const CLASS_STYLES: Record<string, string> = {
  public: 'bg-green-100 text-green-700', internal: 'bg-blue-100 text-blue-700',
  confidential: 'bg-amber-100 text-amber-800', restricted: 'bg-red-100 text-red-700',
  pii: 'bg-purple-100 text-purple-700', phi: 'bg-pink-100 text-pink-700',
  pci: 'bg-orange-100 text-orange-700', secret: 'bg-slate-800 text-white',
};

interface Asset {
  id: string; fqn: string; name: string; type: string; classification: string;
  status: string; domain?: string; quality?: any; governance?: any;
}
interface Metrics {
  totalAssets: number; certifiedAssets: number; certificationRate: number;
  averageQualityScore: number; qualityRules: number; piiAssets: number; lineageEdges: number;
  byClassification?: Record<string, number>;
}

const API = '/api/v1/data-governance';

export default function DataGovernancePage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('catalog');
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Asset | null>(null);
  const [form, setForm] = useState({ fqn: '', name: '', type: 'table', classification: 'internal', domain: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, m] = await Promise.allSettled([
        apiGet<{ assets: Asset[] }>(`${API}/assets?limit=100${search ? `&search=${encodeURIComponent(search)}` : ''}`),
        apiGet<Metrics>(`${API}/metrics`),
      ]);
      if (a.status === 'fulfilled') setAssets(a.value.assets || []);
      if (m.status === 'fulfilled') setMetrics(m.value);
    } catch (e: any) { toast.error('Failed to load data catalog', { description: e?.message }); }
    finally { setLoading(false); }
  }, [search]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const register = async () => {
    if (!form.fqn.trim() || !form.name.trim()) { toast.error('FQN and name are required'); return; }
    try {
      await apiPost(`${API}/assets`, { ...form, schema: { columns: [] } });
      toast.success('Asset registered');
      setCreateOpen(false);
      setForm({ fqn: '', name: '', type: 'table', classification: 'internal', domain: '' });
      load();
    } catch (e: any) { toast.error('Failed to register asset', { description: e?.message }); }
  };

  const certify = async (asset: Asset) => {
    try {
      await apiPost(`${API}/assets/${asset.id}/certify`, {});
      toast.success('Asset certified');
      load();
    } catch (e: any) { toast.error('Failed to certify', { description: e?.message }); }
  };

  const openAsset = async (asset: Asset) => {
    try { setSelected(await apiGet<Asset>(`${API}/assets/${asset.id}`)); }
    catch (e: any) { toast.error('Failed to load asset', { description: e?.message }); }
  };

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2"><Database className="h-6 w-6 text-blue-500" />Data Governance</h1>
          <p className="text-muted-foreground">Catalog, classify, and monitor data quality across your organization</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
          <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4 mr-2" />Register Asset</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Assets', value: metrics?.totalAssets ?? '—', icon: Database, color: 'text-blue-500' },
          { label: 'Certified', value: metrics?.certifiedAssets ?? '—', icon: Award, color: 'text-green-500' },
          { label: 'Avg Quality', value: metrics?.averageQualityScore != null ? `${metrics.averageQualityScore}%` : '—', icon: BarChart2, color: 'text-purple-500' },
          { label: 'PII Assets', value: metrics?.piiAssets ?? '—', icon: Lock, color: 'text-red-500' },
        ].map((k) => (
          <Card key={k.label}><CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div><div className="text-2xl font-bold">{k.value}</div><div className="text-xs text-muted-foreground">{k.label}</div></div>
              <k.icon className={`h-8 w-8 ${k.color} opacity-70`} />
            </div>
          </CardContent></Card>
        ))}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList><TabsTrigger value="catalog">Data Catalog</TabsTrigger><TabsTrigger value="overview">Governance Overview</TabsTrigger></TabsList>
        <TabsContent value="catalog" className="space-y-4">
          <div className="flex items-center gap-2"><Search className="h-4 w-4 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search assets (name or FQN)..." className="max-w-sm" />
          </div>
          <Card>
            {loading ? <div className="p-4 space-y-2">{[1,2,3,4].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
              : assets.length === 0 ? <EmptyState title="No data assets" description="Register an asset to populate the catalog" />
              : <Table>
                <TableHeader><TableRow><TableHead>Asset</TableHead><TableHead>FQN</TableHead><TableHead>Type</TableHead><TableHead>Classification</TableHead><TableHead>Quality</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{assets.map((a) => (
                  <TableRow key={a.id} className="cursor-pointer" onClick={() => openAsset(a)}>
                    <TableCell className="font-medium">{a.name}</TableCell>
                    <TableCell className="font-mono text-xs max-w-xs truncate">{a.fqn}</TableCell>
                    <TableCell>{a.type}</TableCell>
                    <TableCell><Badge className={CLASS_STYLES[a.classification] || ''}>{a.classification}</Badge></TableCell>
                    <TableCell>{a.quality?.score != null ? <span className="flex items-center gap-1"><BarChart2 className="h-3 w-3" />{(a.quality.score * 100).toFixed(0)}%</span> : '—'}</TableCell>
                    <TableCell><Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); certify(a); }}><ShieldCheck className="h-3 w-3 mr-1" />Certify</Button></TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>}
          </Card>
        </TabsContent>
        <TabsContent value="overview">
          <div className="grid md:grid-cols-2 gap-4">
            <Card><CardHeader><CardTitle className="text-base flex items-center gap-2"><Tags className="h-4 w-4" />Classification Breakdown</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {metrics?.byClassification && Object.entries(metrics.byClassification).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2"><Badge className={CLASS_STYLES[k] || ''}>{k}</Badge></span><span className="font-medium">{v}</span>
                  </div>
                ))}
                {!metrics?.byClassification && <div className="text-sm text-muted-foreground">No data available</div>}
              </CardContent>
            </Card>
            <Card><CardHeader><CardTitle className="text-base flex items-center gap-2"><GitBranch className="h-4 w-4" />Governance Health</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Certification rate</span><span className="font-medium">{metrics?.certificationRate?.toFixed(1) ?? '—'}%</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Quality rules</span><span className="font-medium">{metrics?.qualityRules ?? '—'}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Lineage edges</span><span className="font-medium">{metrics?.lineageEdges ?? '—'}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">PII rate</span><span className="font-medium">{metrics?.piiAssets ?? '—'} assets</span></div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Modal open={createOpen} onOpenChange={setCreateOpen}>
        <ModalContent><ModalHeader><ModalTitle>Register Data Asset</ModalTitle></ModalHeader>
          <div className="space-y-4 py-4">
            <div><label className="text-sm font-medium">Fully Qualified Name</label><Input value={form.fqn} onChange={(e) => setForm({ ...form, fqn: e.target.value })} placeholder="db.schema.table" /></div>
            <div><label className="text-sm font-medium">Display Name</label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-sm font-medium">Type</label>
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full rounded-md border bg-background p-2 text-sm">
                  {['table','view','file','api','stream','model','report','dashboard','dataset'].map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div><label className="text-sm font-medium">Classification</label>
                <select value={form.classification} onChange={(e) => setForm({ ...form, classification: e.target.value })} className="w-full rounded-md border bg-background p-2 text-sm">
                  {['public','internal','confidential','restricted','pii'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div><label className="text-sm font-medium">Domain</label><Input value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} placeholder="e.g. finance" /></div>
          </div>
          <ModalFooter><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button onClick={register}>Register</Button></ModalFooter>
        </ModalContent>
      </Modal>

      {selected && (
        <Modal open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
          <ModalContent><ModalHeader><ModalTitle>{selected.name}</ModalTitle></ModalHeader>
            <div className="space-y-2 py-2 text-sm">
              <div className="font-mono text-xs text-muted-foreground break-all">{selected.fqn}</div>
              <div className="flex gap-2"><Badge className={CLASS_STYLES[selected.classification]}>{selected.classification}</Badge><Badge variant="outline">{selected.type}</Badge><Badge variant="outline">{selected.status}</Badge></div>
              {selected.governance && <div className="flex items-center gap-2 pt-2">{selected.governance.certified ? <><CheckCircle className="h-4 w-4 text-green-500" /><span>Certified</span></> : <><Shield className="h-4 w-4 text-muted-foreground" /><span>Not certified</span></>}</div>}
            </div>
            <ModalFooter><Button variant="outline" onClick={() => setSelected(null)}>Close</Button></ModalFooter>
          </ModalContent>
        </Modal>
      )}
    </div>
  );
}
