'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BadgeCheck, FileCheck2, Globe2, Landmark, Plus, RefreshCw, ShieldAlert } from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type Tab = 'overview' | 'declarations' | 'classifications' | 'screening' | 'duty' | 'certificates';
type Action = 'classification' | 'declaration' | 'screen' | 'certificate';

const DECLARATION_STATUSES = ['draft', 'classified', 'assessed', 'screening', 'held', 'cleared', 'rejected'];
const INCOTERMS = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'DAP', 'DDP'];

const variant = (status: string): any => {
  if (['cleared', 'paid', 'confirmed', 'clear', 'verified'].includes(status)) return 'default';
  if (['assessed', 'screening', 'issued', 'review', 'classified'].includes(status)) return 'secondary';
  if (['held', 'blocked', 'rejected', 'expired'].includes(status)) return 'destructive';
  return 'secondary';
};
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

interface Form {
  hs_code: string; description: string; category: string;
  duty_rate_pct: string; tax_rate_pct: string; cess_rate_pct: string;
  anti_dumping_rate_pct: string; restricted: string; license_required: string;
  direction: string; port_code: string; counterparty_name: string; counterparty_country: string;
  invoice_value: string; currency: string; freight: string; insurance: string;
  incoterm: string; currency_rate: string; goods_description: string;
  quantity: string; unit: string; origin_country: string;
  watchlist: string; certificate_number: string; issuing_authority: string;
  issuing_country: string; issue_date: string; expiry_date: string; notes: string;
}
const emptyForm = (): Form => ({
  hs_code: '', description: '', category: '', duty_rate_pct: '0', tax_rate_pct: '0',
  cess_rate_pct: '0', anti_dumping_rate_pct: '0', restricted: 'false', license_required: 'false',
  direction: 'import', port_code: 'INNSA1', counterparty_name: '', counterparty_country: '',
  invoice_value: '0', currency: 'INR', freight: '0', insurance: '0', incoterm: 'FOB',
  currency_rate: '1', goods_description: '', quantity: '1', unit: 'EA', origin_country: '',
  watchlist: '[]', certificate_number: '', issuing_authority: '', issuing_country: '',
  issue_date: today(), expiry_date: plusDays(180), notes: '',
});

export default function CustomsPage() {
  const [summary, setSummary] = useState<any>(null);
  const [declarations, setDeclarations] = useState<any[]>([]);
  const [classifications, setClassifications] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [busy, setBusy] = useState(false);
  const set = (key: keyof Form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, d, c] = await Promise.all([
        apiGet<any>('/private/customs/dashboard'),
        apiGet<any>('/private/customs/declarations?limit=100'),
        apiGet<any>('/private/customs/classifications?limit=100'),
      ]);
      setSummary(s);
      setDeclarations(d?.items || []);
      setClassifications(c?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const openDetail = async (id: string) => {
    try {
      const detail = await apiGet<any>(`/private/customs/declarations/${id}`);
      setSelected(detail);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const run = async (url: string, method: 'post' | 'patch' = 'post', body?: any, success = 'Saved successfully') => {
    setBusy(true);
    try {
      if (method === 'post') await apiPost(url, body || {});
      else await apiPatch(url, body || {});
      toast.success(success);
      setAction(null);
      await load();
      if (selected) await openDetail(selected.id);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const open = (next: Action) => {
    setForm({
      ...emptyForm(),
      hs_code: selected?.hs_code || '',
      counterparty_name: selected?.counterparty_name || '',
      counterparty_country: selected?.counterparty_country || '',
    });
    setAction(next);
  };

  const submit = async () => {
    if (!action) return;
    switch (action) {
      case 'classification':
        await run('/private/customs/classifications', 'post', {
          hs_code: form.hs_code, description: form.description, category: form.category,
          duty_rate_pct: num(form.duty_rate_pct), tax_rate_pct: num(form.tax_rate_pct),
          cess_rate_pct: num(form.cess_rate_pct), anti_dumping_rate_pct: num(form.anti_dumping_rate_pct),
          restricted: form.restricted === 'true', license_required: form.license_required === 'true',
        }, 'HS classification created');
        break;
      case 'declaration':
        await run('/private/customs/declarations', 'post', {
          direction: form.direction, port_code: form.port_code,
          counterparty_name: form.counterparty_name, counterparty_country: form.counterparty_country,
          invoice_value: num(form.invoice_value), currency: form.currency, freight: num(form.freight),
          insurance: num(form.insurance), incoterm: form.incoterm, currency_rate: num(form.currency_rate, 1),
          hs_code: form.hs_code, goods_description: form.goods_description, quantity: num(form.quantity),
          unit: form.unit, origin_country: form.origin_country, notes: form.notes,
        }, 'Declaration created');
        break;
      case 'screen': {
        let watchlist: any[] = [];
        try { watchlist = JSON.parse(form.watchlist); } catch { toast.error('Watchlist must be valid JSON'); return; }
        await run(`/private/customs/declarations/${selected?.id}/screen`, 'post', { watchlist }, 'Screening completed');
        break;
      }
      case 'certificate':
        await run(`/private/customs/declarations/${selected?.id}/certificates`, 'post', {
          certificate_number: form.certificate_number, issuing_authority: form.issuing_authority,
          issuing_country: form.issuing_country, issue_date: form.issue_date,
          expiry_date: form.expiry_date, notes: form.notes,
        }, 'Certificate recorded');
        break;
    }
  };

  const statCards = [
    { label: 'Draft declarations', value: summary?.draft_declarations ?? '—', icon: FileCheck2 },
    { label: 'Held at customs', value: summary?.held_declarations ?? '—', icon: ShieldAlert },
    { label: 'Cleared', value: summary?.cleared_declarations ?? '—', icon: BadgeCheck },
    { label: 'Duty collected', value: money(summary?.duty_collected || 0), icon: Landmark },
  ];

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Customs & Trade Compliance</h1>
          <p className="text-sm text-muted-foreground">HS classification, duty valuation, restricted-party screening and hold management.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()}><RefreshCw className="h-4 w-4" /> Refresh</Button>
          <Button variant="outline" onClick={() => open('classification')}><Plus className="h-4 w-4" /> HS code</Button>
          <Button onClick={() => open('declaration')}><Plus className="h-4 w-4" /> Declaration</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => (
          <Card key={card.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{card.label}</span>
              <card.icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-2 text-2xl font-semibold">{card.value}</div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {(['overview', 'declarations', 'classifications', 'screening', 'duty', 'certificates'] as Tab[]).map((item) => (
          <Button key={item} size="sm" variant={tab === item ? 'primary' : 'outline'} onClick={() => setTab(item)}>
            {item[0].toUpperCase() + item.slice(1)}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : (
        <>
          {tab === 'overview' && (
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="p-5">
                <h2 className="mb-3 font-medium">High-risk declarations</h2>
                {(summary?.high_risk_declarations || []).length === 0 ? <p className="text-sm text-muted-foreground">No elevated risk scores.</p> : (
                  <div className="space-y-2">
                    {summary.high_risk_declarations.map((declaration: any) => (
                      <button key={declaration.id} className="flex w-full items-center justify-between rounded-lg border p-3 text-left text-sm hover:bg-muted/50" onClick={() => { void openDetail(declaration.id); setTab('declarations'); }}>
                        <span className="font-medium">{declaration.declaration_number}</span>
                        <span className="flex items-center gap-2"><Badge variant={variant(declaration.status)}>{declaration.status}</Badge>{num(declaration.risk_score)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </Card>
              <Card className="p-5">
                <h2 className="mb-3 font-medium">Compliance posture</h2>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span>Blocked screenings</span><span className="font-medium">{summary?.blocked_screenings ?? '—'}</span></div>
                  <div className="flex justify-between"><span>Active workflow</span><span className="font-medium">Classify → Assess → Screen → Clear</span></div>
                  <div className="flex justify-between"><span>Risk bands</span><span className="font-medium">low / medium / high / critical</span></div>
                </div>
              </Card>
            </div>
          )}

          {(tab === 'declarations' || tab === 'screening' || tab === 'duty' || tab === 'certificates') && (
            <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
              <Card className="overflow-hidden">
                {declarations.length === 0 ? <div className="p-5"><EmptyState title="No declarations" description="Create an import or export declaration to start clearance." /></div> : (
                  <table className="w-full text-sm">
                    <thead className="text-left text-muted-foreground"><tr><th className="py-2">Number</th><th>Direction</th><th>Counterparty</th><th>Value</th><th>Risk</th><th>Status</th></tr></thead>
                    <tbody>
                      {declarations.map((declaration) => (
                        <tr key={declaration.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => void openDetail(declaration.id)}>
                          <td className="py-2 font-medium">{declaration.declaration_number}</td>
                          <td>{declaration.direction}</td>
                          <td>{declaration.counterparty_name}</td>
                          <td>{money(declaration.invoice_value, declaration.currency)}</td>
                          <td>{num(declaration.risk_score)} <span className="text-muted-foreground">{declaration.risk_band}</span></td>
                          <td><Badge variant={variant(declaration.status)}>{declaration.status}</Badge></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Card>
              <Card className="p-4">
                {!selected ? (
                  <EmptyState title="Select a declaration" description="Choose a row to run classification, duty, screening and clearance." />
                ) : (
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between"><span className="font-medium">{selected.declaration_number}</span><Badge variant={variant(selected.status)}>{selected.status}</Badge></div>
                    <div className="rounded-lg bg-muted/50 p-3 text-xs">
                      <div>HS {selected.hs_code} · {selected.incoterm}</div>
                      <div>Assessable: {money(selected.assessable_value, selected.currency)}</div>
                      <div>Risk: {num(selected.risk_score)} ({selected.risk_band})</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selected.status === 'draft' && <Button size="sm" onClick={() => void run(`/private/customs/declarations/${selected.id}/classify`)}>Classify</Button>}
                      {['classified', 'assessed'].includes(selected.status) && <Button size="sm" onClick={() => void run(`/private/customs/declarations/${selected.id}/assess`)}>Assess duty</Button>}
                      <Button size="sm" variant="outline" onClick={() => open('screen')}>Screen</Button>
                      <Button size="sm" variant="outline" onClick={() => open('certificate')}>Add COO</Button>
                      {['assessed', 'screening', 'held'].includes(selected.status) && <Button size="sm" onClick={() => void run(`/private/customs/declarations/${selected.id}/clear`)}>Clear</Button>}
                    </div>
                    <div className="space-y-2 border-t pt-3">
                      <div className="font-medium">Assessments</div>
                      {(selected.assessments || []).length === 0 ? <p className="text-xs text-muted-foreground">None</p> : selected.assessments.map((item: any) => (
                        <div key={item.id} className="rounded border p-2 text-xs">
                          <div className="flex justify-between"><span>{item.assessment_number}</span><Badge variant={variant(item.status)}>{item.status}</Badge></div>
                          <div className="mt-1">Payable: {money(item.total_payable)}</div>
                          <div className="mt-1 flex gap-2">
                            {item.status === 'draft' && <Button size="sm" variant="ghost" onClick={() => void run(`/private/customs/declarations/${selected.id}/assessments/${item.id}/confirm`)}>Confirm</Button>}
                            {item.status === 'confirmed' && <Button size="sm" variant="ghost" onClick={() => void run(`/private/customs/declarations/${selected.id}/assessments/${item.id}/paid`)}>Mark paid</Button>}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2 border-t pt-3">
                      <div className="font-medium">Screenings</div>
                      {(selected.screenings || []).length === 0 ? <p className="text-xs text-muted-foreground">None</p> : selected.screenings.map((item: any) => (
                        <div key={item.id} className="rounded border p-2 text-xs">
                          <div className="flex justify-between"><span>{item.party_name}</span><Badge variant={variant(item.disposition)}>{item.disposition}</Badge></div>
                          <div>Match score: {num(item.match_score)}</div>
                          {item.disposition !== 'clear' && (
                            <Select className="mt-1" value="clear" onValueChange={(value) => void run(`/private/customs/declarations/${selected.id}/screenings/${item.id}/resolve`, 'patch', { disposition: value })}>
                              <option value="clear">Override → clear</option><option value="review">Override → review</option><option value="blocked">Override → blocked</option>
                            </Select>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2 border-t pt-3">
                      <div className="font-medium">Origin certificates</div>
                      {(selected.certificates || []).length === 0 ? <p className="text-xs text-muted-foreground">None</p> : selected.certificates.map((item: any) => (
                        <div key={item.id} className="rounded border p-2 text-xs">
                          <div className="flex justify-between"><span>{item.certificate_number}</span><Badge variant={variant(item.status)}>{item.status}</Badge></div>
                          <div>{item.issue_date} → {item.expiry_date}</div>
                          {['issued', 'expired'].includes(item.status) && <Button size="sm" variant="ghost" onClick={() => void run(`/private/customs/declarations/${selected.id}/certificates/${item.id}/verify`, 'patch', { status: 'verified' })}>Verify</Button>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            </div>
          )}

          {tab === 'classifications' && (
            <Card className="overflow-hidden">
              {classifications.length === 0 ? <div className="p-5"><EmptyState title="No HS classifications" description="Define a classification before classifying a declaration." /></div> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground"><tr><th className="py-2">HS code</th><th>Description</th><th>Duty</th><th>Tax</th><th>Cess</th><th>Flags</th><th>Status</th></tr></thead>
                  <tbody>
                    {classifications.map((item) => (
                      <tr key={item.id} className="border-t">
                        <td className="py-2 font-medium">{item.hs_code}</td>
                        <td>{item.description}</td>
                        <td>{num(item.duty_rate_pct)}%</td><td>{num(item.tax_rate_pct)}%</td><td>{num(item.cess_rate_pct)}%</td>
                        <td>{item.restricted && <Badge variant="destructive">restricted</Badge>} {item.license_required && <Badge variant="secondary">license</Badge>}</td>
                        <td><Badge variant={variant(item.active ? 'cleared' : 'held')}>{item.active ? 'active' : 'inactive'}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          )}
        </>
      )}

      <Modal open={Boolean(action)} onClose={() => setAction(null)} title={
        action === 'classification' ? 'HS classification' : action === 'declaration' ? 'New declaration' : action === 'screen' ? 'Screen counterparty' : 'Certificate of origin'
      }>
        <div className="space-y-3">
          {action === 'classification' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="HS code" value={form.hs_code} onChange={(e) => set('hs_code', e.target.value)} />
              <Input placeholder="Description" value={form.description} onChange={(e) => set('description', e.target.value)} />
              <Input placeholder="Duty rate %" value={form.duty_rate_pct} onChange={(e) => set('duty_rate_pct', e.target.value)} />
              <Input placeholder="Tax rate %" value={form.tax_rate_pct} onChange={(e) => set('tax_rate_pct', e.target.value)} />
              <Input placeholder="Cess rate %" value={form.cess_rate_pct} onChange={(e) => set('cess_rate_pct', e.target.value)} />
              <Input placeholder="Anti-dumping %" value={form.anti_dumping_rate_pct} onChange={(e) => set('anti_dumping_rate_pct', e.target.value)} />
              <Select value={form.restricted} onValueChange={(value) => set('restricted', value)}><option value="false">Not restricted</option><option value="true">Restricted</option></Select>
              <Select value={form.license_required} onValueChange={(value) => set('license_required', value)}><option value="false">No license</option><option value="true">License required</option></Select>
            </div>
          )}
          {action === 'declaration' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Select value={form.direction} onValueChange={(value) => set('direction', value)}><option value="import">Import</option><option value="export">Export</option></Select>
              <Input placeholder="Port code" value={form.port_code} onChange={(e) => set('port_code', e.target.value)} />
              <Input placeholder="Counterparty" value={form.counterparty_name} onChange={(e) => set('counterparty_name', e.target.value)} />
              <Input placeholder="Counterparty country" value={form.counterparty_country} onChange={(e) => set('counterparty_country', e.target.value)} />
              <Input placeholder="HS code" value={form.hs_code} onChange={(e) => set('hs_code', e.target.value)} />
              <Input placeholder="Origin country" value={form.origin_country} onChange={(e) => set('origin_country', e.target.value)} />
              <Input type="number" placeholder="Invoice value" value={form.invoice_value} onChange={(e) => set('invoice_value', e.target.value)} />
              <Input type="number" placeholder="Currency rate" value={form.currency_rate} onChange={(e) => set('currency_rate', e.target.value)} />
              <Input type="number" placeholder="Freight" value={form.freight} onChange={(e) => set('freight', e.target.value)} />
              <Input type="number" placeholder="Insurance" value={form.insurance} onChange={(e) => set('insurance', e.target.value)} />
              <Select value={form.incoterm} onValueChange={(value) => set('incoterm', value)}>{INCOTERMS.map((term) => <option key={term}>{term}</option>)}</Select>
              <Input placeholder="Goods description" value={form.goods_description} onChange={(e) => set('goods_description', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} />
            </div>
          )}
          {action === 'screen' && (
            <Textarea rows={6} placeholder='[{"name":"Example Ltd","country":"IR","program":"SDN"}]' value={form.watchlist} onChange={(e) => set('watchlist', e.target.value)} />
          )}
          {action === 'certificate' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Certificate number" value={form.certificate_number} onChange={(e) => set('certificate_number', e.target.value)} />
              <Input placeholder="Issuing authority" value={form.issuing_authority} onChange={(e) => set('issuing_authority', e.target.value)} />
              <Input placeholder="Issuing country" value={form.issuing_country} onChange={(e) => set('issuing_country', e.target.value)} />
              <Input type="date" value={form.issue_date} onChange={(e) => set('issue_date', e.target.value)} />
              <Input type="date" value={form.expiry_date} onChange={(e) => set('expiry_date', e.target.value)} />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
