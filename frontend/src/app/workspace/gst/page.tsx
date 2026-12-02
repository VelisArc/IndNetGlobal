'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Receipt,
  FileCheck2,
  Calculator,
  BookOpen,
  Truck,
  Percent,
  Settings2,
  ShieldCheck,
  Plus,
  X,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPut } from '@/lib/api';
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

type TabKey = 'overview' | 'calculator' | 'hsn' | 'einvoice' | 'eway' | 'returns' | 'tds';

function money(value: unknown): string {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return '₹0';
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function shortDate(value: unknown): string {
  if (!value) return '—';
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'default' | 'info' {
  if (['generated', 'active', 'generated_irn', 'valid'].includes(status)) return 'success';
  if (['cancelled', 'expired', 'revoked'].includes(status)) return 'danger';
  if (['pending', 'draft', 'processing'].includes(status)) return 'warning';
  return 'default';
}

const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];

const emptyProfile = {
  gstin: '',
  legal_name: '',
  trade_name: '',
  state_code: '27',
  registration_type: 'regular',
  address: '',
  pincode: '',
  contact_phone: '',
  contact_email: '',
  e_invoice_enabled: false,
  e_way_enabled: true,
  e_way_threshold: '50000',
};

const emptyEway = {
  invoice_id: '',
  distance_km: '',
  vehicle_number: '',
  from_pincode: '',
  to_pincode: '',
  transporter_name: '',
  transporter_gstin: '',
  supply_type: 'outward',
  transport_mode: 'road',
};

const emptyTds = {
  section: '194C',
  kind: 'tds',
  entry_date: new Date().toISOString().slice(0, 10),
  party_name: '',
  party_gstin: '',
  taxable_value: '',
  rate_percent: '',
  amount: '',
  invoice_reference: '',
  notes: '',
};

export default function GstCompliancePage() {
  const [tab, setTab] = useState<TabKey>('overview');
  const [summary, setSummary] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [profileForm, setProfileForm] = useState({ ...emptyProfile });
  const [hsn, setHsn] = useState<any[]>([]);
  const [hsnQuery, setHsnQuery] = useState('');
  const [eInvoices, setEInvoices] = useState<any[]>([]);
  const [ewayBills, setEwayBills] = useState<any[]>([]);
  const [returns, setReturns] = useState<any>(null);
  const [returnsPeriod, setReturnsPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [tdsEntries, setTdsEntries] = useState<any[]>([]);
  const [tdsSummary, setTdsSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [calcForm, setCalcForm] = useState({
    seller_state_code: '27',
    buyer_state_code: '',
    lines: [
      { description: '', hsn_code: '', quantity: '1', unit: 'pcs', unit_price: '', discount_percent: '0', gst_rate: '18', cess_rate: '0', is_service: false },
    ],
  });
  const [calcResult, setCalcResult] = useState<any>(null);

  const [gstinCheck, setGstinCheck] = useState('');
  const [gstinResult, setGstinResult] = useState<any>(null);

  const [einvoiceForm, setEinvoiceForm] = useState({ invoice_id: '', buyer_gstin: '', buyer_name: '', buyer_state_code: '' });
  const [einvoiceOpen, setEinvoiceOpen] = useState(false);
  const [ewayForm, setEwayForm] = useState({ ...emptyEway });
  const [ewayOpen, setEwayOpen] = useState(false);
  const [tdsForm, setTdsForm] = useState({ ...emptyTds });
  const [tdsOpen, setTdsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [sum, prof, hsnRes, einv, eway, tds, tdsSum] = await Promise.allSettled([
      apiGet<any>('/private/gst/summary'),
      apiGet<any>('/private/gst/profile'),
      apiGet<any[]>('/private/gst/hsn', { limit: 200 }),
      apiGet<any[]>('/private/gst/e-invoices'),
      apiGet<any[]>('/private/gst/e-way-bills'),
      apiGet<any[]>('/private/gst/tds-tcs'),
      apiGet<any>('/private/gst/tds-tcs/summary'),
    ]);
    if (sum.status === 'fulfilled') setSummary(sum.value);
    if (prof.status === 'fulfilled' && prof.value?.profile) {
      setProfile(prof.value.profile);
      setProfileForm({
        gstin: prof.value.profile.gstin || '',
        legal_name: prof.value.profile.legal_name || '',
        trade_name: prof.value.profile.trade_name || '',
        state_code: prof.value.profile.state_code || '27',
        registration_type: prof.value.profile.registration_type || 'regular',
        address: prof.value.profile.address || '',
        pincode: prof.value.profile.pincode || '',
        contact_phone: prof.value.profile.contact_phone || '',
        contact_email: prof.value.profile.contact_email || '',
        e_invoice_enabled: Boolean(prof.value.profile.e_invoice_enabled),
        e_way_enabled: prof.value.profile.e_way_enabled !== false,
        e_way_threshold: String(prof.value.profile.e_way_threshold ?? 50000),
      });
    }
    if (hsnRes.status === 'fulfilled' && Array.isArray(hsnRes.value)) setHsn(hsnRes.value);
    if (einv.status === 'fulfilled' && Array.isArray(einv.value)) setEInvoices(einv.value);
    if (eway.status === 'fulfilled' && Array.isArray(eway.value)) setEwayBills(eway.value);
    if (tds.status === 'fulfilled' && Array.isArray(tds.value)) setTdsEntries(tds.value);
    if (tdsSum.status === 'fulfilled') setTdsSummary(tdsSum.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPut('/private/gst/profile', {
        gstin: profileForm.gstin.trim().toUpperCase(),
        legal_name: profileForm.legal_name.trim() || undefined,
        trade_name: profileForm.trade_name.trim() || undefined,
        state_code: profileForm.state_code,
        registration_type: profileForm.registration_type,
        address: profileForm.address.trim() || undefined,
        pincode: profileForm.pincode.trim() || undefined,
        contact_phone: profileForm.contact_phone.trim() || undefined,
        contact_email: profileForm.contact_email.trim() || undefined,
        e_invoice_enabled: profileForm.e_invoice_enabled,
        e_way_enabled: profileForm.e_way_enabled,
        e_way_threshold: Number(profileForm.e_way_threshold || 0),
      });
      toast.success('GST profile saved');
      setProfileOpen(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not save the GST profile');
    } finally {
      setSaving(false);
    }
  };

  const validateGstin = async () => {
    if (!gstinCheck.trim()) return;
    try {
      const result = await apiPost<any>('/private/gst/validate-gstin', { gstin: gstinCheck.trim() });
      setGstinResult(result);
    } catch (err: any) {
      setGstinResult(null);
      toast.error(err?.response?.data?.message || 'GSTIN validation failed');
    }
  };

  const runCalculation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await apiPost<any>('/private/gst/tax/calculate', {
        seller_state_code: calcForm.seller_state_code,
        buyer_state_code: calcForm.buyer_state_code,
        lines: calcForm.lines.map((line) => ({
          description: line.description || undefined,
          hsn_code: line.hsn_code || undefined,
          quantity: Number(line.quantity),
          unit: line.unit,
          unit_price: Number(line.unit_price),
          discount_percent: Number(line.discount_percent || 0),
          gst_rate: Number(line.gst_rate),
          cess_rate: Number(line.cess_rate || 0),
          is_service: line.is_service,
        })),
      });
      setCalcResult(result);
      toast.success('Tax computed');
    } catch (err: any) {
      setCalcResult(null);
      toast.error(err?.response?.data?.message || 'Tax calculation failed');
    } finally {
      setSaving(false);
    }
  };

  const generateEinvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/gst/e-invoices', {
        invoice_id: einvoiceForm.invoice_id.trim(),
        buyer_gstin: einvoiceForm.buyer_gstin.trim().toUpperCase(),
        buyer_name: einvoiceForm.buyer_name.trim() || undefined,
        buyer_state_code: einvoiceForm.buyer_state_code || undefined,
      });
      toast.success('e-Invoice generated with IRN');
      setEinvoiceOpen(false);
      setEinvoiceForm({ invoice_id: '', buyer_gstin: '', buyer_name: '', buyer_state_code: '' });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'e-Invoice generation failed');
    } finally {
      setSaving(false);
    }
  };

  const cancelEinvoice = async (id: string) => {
    try {
      await apiPost(`/private/gst/e-invoices/${id}/cancel`, { reason: 'Cancelled by finance' });
      toast.success('e-Invoice cancelled');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Cancellation failed');
    }
  };

  const createEway = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/gst/e-way-bills', {
        invoice_id: ewayForm.invoice_id.trim(),
        distance_km: Number(ewayForm.distance_km),
        vehicle_number: ewayForm.vehicle_number.trim(),
        from_pincode: ewayForm.from_pincode.trim(),
        to_pincode: ewayForm.to_pincode.trim(),
        transporter_name: ewayForm.transporter_name.trim() || undefined,
        transporter_gstin: ewayForm.transporter_gstin.trim() || undefined,
        supply_type: ewayForm.supply_type,
        transport_mode: ewayForm.transport_mode,
      });
      toast.success('e-Way bill generated');
      setEwayOpen(false);
      setEwayForm({ ...emptyEway });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'e-Way bill generation failed');
    } finally {
      setSaving(false);
    }
  };

  const extendEway = async (id: string) => {
    try {
      await apiPost(`/private/gst/e-way-bills/${id}/extend`, { additional_days: 1, note: 'Extended from workspace' });
      toast.success('e-Way bill validity extended');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Extension failed');
    }
  };

  const loadReturns = async () => {
    try {
      const result = await apiGet<any>('/private/gst/returns/register', { period: returnsPeriod });
      setReturns(result);
    } catch (err: any) {
      setReturns(null);
      toast.error(err?.response?.data?.message || 'Return register unavailable');
    }
  };

  const createTds = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/gst/tds-tcs', {
        section: tdsForm.section,
        kind: tdsForm.kind,
        entry_date: tdsForm.entry_date,
        party_name: tdsForm.party_name.trim(),
        party_gstin: tdsForm.party_gstin.trim() || undefined,
        taxable_value: tdsForm.taxable_value ? Number(tdsForm.taxable_value) : undefined,
        rate_percent: tdsForm.rate_percent ? Number(tdsForm.rate_percent) : undefined,
        amount: Number(tdsForm.amount),
        invoice_reference: tdsForm.invoice_reference.trim() || undefined,
        notes: tdsForm.notes.trim() || undefined,
      });
      toast.success('TDS/TCS entry recorded');
      setTdsOpen(false);
      setTdsForm({ ...emptyTds });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not record the entry');
    } finally {
      setSaving(false);
    }
  };

  const searchHsn = async () => {
    try {
      const rows = await apiGet<any[]>('/private/gst/hsn', { q: hsnQuery, limit: 200 });
      setHsn(Array.isArray(rows) ? rows : []);
    } catch {
      toast.error('HSN search failed');
    }
  };

  const tabs: Array<[TabKey, string, React.ComponentType<{ className?: string }>]> = [
    ['overview', 'Overview', Receipt],
    ['calculator', 'Tax Calculator', Calculator],
    ['hsn', 'HSN / SAC Master', BookOpen],
    ['einvoice', 'e-Invoices', FileCheck2],
    ['eway', 'e-Way Bills', Truck],
    ['returns', 'GSTR Register', Percent],
    ['tds', 'TDS / TCS', Percent],
  ];

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">GST Compliance & e-Invoicing</h2>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">
            GSTIN validation, HSN/SAC rate master, CGST/SGST/IGST computation, e-Invoice IRN generation,
            e-Way bills and TDS/TCS registers for Indian B2B trade.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setProfileOpen(true)} leftIcon={<Settings2 className="h-4 w-4" />}>
            GST Profile
          </Button>
          <Button onClick={() => setEinvoiceOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Generate e-Invoice
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">GSTIN</p>
          <p className="mt-1 text-lg font-bold text-text">{profile?.gstin || 'Not registered'}</p>
          <p className="mt-1 text-xs text-text-muted capitalize">{profile?.registration_type || 'registration type pending'}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">e-Invoices</p>
          <p className="mt-1 text-2xl font-bold text-primary-700">{eInvoices.length}</p>
          <p className="mt-1 text-xs text-text-muted">{eInvoices.filter((e) => e.status === 'generated').length} with IRN</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">e-Way Bills</p>
          <p className="mt-1 text-2xl font-bold text-text">{ewayBills.length}</p>
          <p className="mt-1 text-xs text-text-muted">{ewayBills.filter((e) => e.status === 'active').length} active</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">TDS/TCS Deducted</p>
          <p className="mt-1 text-2xl font-bold text-success-700">{money(tdsSummary?.total_amount ?? summary?.tds_total)}</p>
          <p className="mt-1 text-xs text-text-muted">{tdsEntries.length} entries</p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {tabs.map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => {
              setTab(key);
              if (key === 'returns' && !returns) void loadReturns();
            }}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === key ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      {loading ? (
        <Card className="p-6">
          <Skeleton variant="text" className="mb-3 w-1/3" />
          <Skeleton variant="text" className="mb-2" />
          <Skeleton variant="text" className="w-2/3" />
        </Card>
      ) : tab === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary-700" />
              <h3 className="text-sm font-bold text-text">GSTIN validation</h3>
            </div>
            <div className="flex gap-2">
              <Input
                value={gstinCheck}
                onChange={(e) => setGstinCheck(e.target.value.toUpperCase())}
                placeholder="27ABCDE1234F1Z5"
                maxLength={15}
              />
              <Button onClick={() => void validateGstin()} disabled={gstinCheck.length < 15}>
                Validate
              </Button>
            </div>
            {gstinResult && (
              <div className="mt-3 rounded-lg border border-border p-3 text-sm">
                <p className="font-semibold text-text">
                  {gstinResult.valid ? 'Valid GSTIN' : 'Invalid GSTIN'}
                </p>
                <p className="text-xs text-text-muted">
                  State code {gstinResult.state_code || '—'} · PAN {gstinResult.pan || '—'}
                </p>
              </div>
            )}
          </Card>
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-bold text-text">Registration summary</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-text-muted">Legal name</dt>
                <dd className="font-medium text-text">{profile?.legal_name || '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-text-muted">State code</dt>
                <dd className="font-medium text-text">{profile?.state_code || '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-text-muted">e-Invoicing</dt>
                <dd className="font-medium text-text">{profile?.e_invoice_enabled ? 'Enabled' : 'Disabled'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-text-muted">e-Way threshold</dt>
                <dd className="font-medium text-text">{money(profile?.e_way_threshold ?? 50000)}</dd>
              </div>
            </dl>
          </Card>
        </div>
      ) : tab === 'calculator' ? (
        <form className="space-y-4" onSubmit={runCalculation}>
          <Card className="p-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-text">Seller state code</label>
                <Input
                  value={calcForm.seller_state_code}
                  onChange={(e) => setCalcForm({ ...calcForm, seller_state_code: e.target.value })}
                  maxLength={2}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-text">Buyer state code *</label>
                <Input
                  required
                  value={calcForm.buyer_state_code}
                  onChange={(e) => setCalcForm({ ...calcForm, buyer_state_code: e.target.value })}
                  maxLength={2}
                  placeholder="29"
                />
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-text">Document lines</h3>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() =>
                  setCalcForm({
                    ...calcForm,
                    lines: [
                      ...calcForm.lines,
                      { description: '', hsn_code: '', quantity: '1', unit: 'pcs', unit_price: '', discount_percent: '0', gst_rate: '18', cess_rate: '0', is_service: false },
                    ],
                  })
                }
              >
                Add line
              </Button>
            </div>
            <div className="space-y-3">
              {calcForm.lines.map((line, index) => (
                <div key={index} className="grid gap-3 rounded-lg border border-border p-3 md:grid-cols-6">
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-text-muted">Description</label>
                    <Input
                      value={line.description}
                      onChange={(e) => {
                        const lines = [...calcForm.lines];
                        lines[index] = { ...line, description: e.target.value };
                        setCalcForm({ ...calcForm, lines });
                      }}
                      placeholder="Steel flange"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-muted">HSN/SAC</label>
                    <Input
                      value={line.hsn_code}
                      onChange={(e) => {
                        const lines = [...calcForm.lines];
                        lines[index] = { ...line, hsn_code: e.target.value };
                        setCalcForm({ ...calcForm, lines });
                      }}
                      placeholder="7307"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-muted">Qty</label>
                    <Input
                      type="number"
                      min={0}
                      value={line.quantity}
                      onChange={(e) => {
                        const lines = [...calcForm.lines];
                        lines[index] = { ...line, quantity: e.target.value };
                        setCalcForm({ ...calcForm, lines });
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-muted">Unit price</label>
                    <Input
                      type="number"
                      min={0}
                      value={line.unit_price}
                      onChange={(e) => {
                        const lines = [...calcForm.lines];
                        lines[index] = { ...line, unit_price: e.target.value };
                        setCalcForm({ ...calcForm, lines });
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-muted">GST rate</label>
                    <Select
                      value={line.gst_rate}
                      onChange={(e) => {
                        const lines = [...calcForm.lines];
                        lines[index] = { ...line, gst_rate: e.target.value };
                        setCalcForm({ ...calcForm, lines });
                      }}
                      options={GST_RATES.map((r) => ({ value: String(r), label: `${r}%` }))}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-muted">Discount %</label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={line.discount_percent}
                      onChange={(e) => {
                        const lines = [...calcForm.lines];
                        lines[index] = { ...line, discount_percent: e.target.value };
                        setCalcForm({ ...calcForm, lines });
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-muted">Cess %</label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={line.cess_rate}
                      onChange={(e) => {
                        const lines = [...calcForm.lines];
                        lines[index] = { ...line, cess_rate: e.target.value };
                        setCalcForm({ ...calcForm, lines });
                      }}
                    />
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-xs font-medium text-text-muted">
                      <input
                        type="checkbox"
                        checked={line.is_service}
                        onChange={(e) => {
                          const lines = [...calcForm.lines];
                          lines[index] = { ...line, is_service: e.target.checked };
                          setCalcForm({ ...calcForm, lines });
                        }}
                      />
                      Service (SAC)
                    </label>
                  </div>
                  {calcForm.lines.length > 1 && (
                    <div className="flex items-end md:col-span-6">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        leftIcon={<X className="h-3.5 w-3.5" />}
                        onClick={() => setCalcForm({ ...calcForm, lines: calcForm.lines.filter((_, i) => i !== index) })}
                      >
                        Remove line
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <Button type="submit" isLoading={saving} leftIcon={<Calculator className="h-4 w-4" />}>
                Compute GST
              </Button>
            </div>
          </Card>

          {calcResult && (
            <Card className="p-5">
              <h3 className="mb-3 text-sm font-bold text-text">
                {calcResult.inter_state ? 'Inter-state supply (IGST)' : 'Intra-state supply (CGST + SGST)'}
              </h3>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-border text-sm">
                  <thead className="text-left text-xs font-semibold uppercase text-text-muted">
                    <tr>
                      <th className="py-2 pr-4">Line</th>
                      <th className="py-2 pr-4">Taxable</th>
                      <th className="py-2 pr-4">CGST</th>
                      <th className="py-2 pr-4">SGST</th>
                      <th className="py-2 pr-4">IGST</th>
                      <th className="py-2 pr-4">Cess</th>
                      <th className="py-2 pr-4">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {calcResult.lines.map((line: any, i: number) => (
                      <tr key={i}>
                        <td className="py-2 pr-4 text-text">{line.description || `Line ${i + 1}`}</td>
                        <td className="py-2 pr-4 text-text-muted">{money(line.taxable_value)}</td>
                        <td className="py-2 pr-4 text-text-muted">{money(line.cgst_amount)}</td>
                        <td className="py-2 pr-4 text-text-muted">{money(line.sgst_amount)}</td>
                        <td className="py-2 pr-4 text-text-muted">{money(line.igst_amount)}</td>
                        <td className="py-2 pr-4 text-text-muted">{money(line.cess_amount)}</td>
                        <td className="py-2 pr-4 font-semibold text-text">{money(line.total_value)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="font-bold">
                      <td className="py-2 pr-4">Invoice total</td>
                      <td className="py-2 pr-4">{money(calcResult.taxable_value)}</td>
                      <td className="py-2 pr-4">{money(calcResult.cgst_total)}</td>
                      <td className="py-2 pr-4">{money(calcResult.sgst_total)}</td>
                      <td className="py-2 pr-4">{money(calcResult.igst_total)}</td>
                      <td className="py-2 pr-4">{money(calcResult.cess_total)}</td>
                      <td className="py-2 pr-4 text-success-700">{money(calcResult.invoice_total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Card>
          )}
        </form>
      ) : tab === 'hsn' ? (
        <Card className="p-5">
          <div className="mb-4 flex gap-2">
            <Input
              value={hsnQuery}
              onChange={(e) => setHsnQuery(e.target.value)}
              placeholder="Search HSN/SAC code or description"
            />
            <Button variant="outline" onClick={() => void searchHsn()}>
              Search
            </Button>
          </div>
          {hsn.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-8 w-8 text-text-light" />}
              title="No HSN/SAC codes"
              description="Adjust the search or add codes to the master."
            />
          ) : (
            <div className="max-h-[480px] overflow-y-auto">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="sticky top-0 bg-surface text-left text-xs font-semibold uppercase text-text-muted">
                  <tr>
                    <th className="py-2 pr-4">Code</th>
                    <th className="py-2 pr-4">Description</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4">GST</th>
                    <th className="py-2 pr-4">Cess</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {hsn.map((code: any) => (
                    <tr key={code.id || code.code}>
                      <td className="py-2 pr-4 font-mono font-semibold text-text">{code.code}</td>
                      <td className="py-2 pr-4 text-text-muted">{code.description}</td>
                      <td className="py-2 pr-4 capitalize text-text-muted">{code.type}</td>
                      <td className="py-2 pr-4 font-semibold text-text">{code.gst_rate}%</td>
                      <td className="py-2 pr-4 text-text-muted">{code.cess_rate || 0}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : tab === 'einvoice' ? (
        eInvoices.length === 0 ? (
          <EmptyState
            icon={<FileCheck2 className="h-8 w-8 text-text-light" />}
            title="No e-Invoices yet"
            description="Generate an IRN-backed e-Invoice from a payment invoice."
            action={{ label: 'Generate e-Invoice', onClick: () => setEinvoiceOpen(true) }}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                <tr>
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Buyer GSTIN</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">IRN</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Generated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {eInvoices.map((inv: any) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-text">{inv.document_number || inv.invoice_number || inv.invoice_id}</p>
                      <p className="text-xs text-text-muted">{shortDate(inv.document_date)}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-text-muted">{inv.buyer_gstin}</td>
                    <td className="px-4 py-3 font-semibold text-text">{money(inv.total_amount)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-text-muted">{inv.irn ? `${inv.irn.slice(0, 18)}…` : '—'}</td>
                    <td className="px-4 py-3">
                      <Badge variant={statusTone(inv.status)}>{inv.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-text-muted">{shortDate(inv.created_at)}</td>
                    <td className="px-4 py-3 text-right">
                      {inv.status === 'generated' && (
                        <Button size="sm" variant="outline" onClick={() => void cancelEinvoice(inv.id)}>
                          Cancel
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : tab === 'eway' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => setEwayOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
              New e-Way Bill
            </Button>
          </div>
          {ewayBills.length === 0 ? (
            <EmptyState
              icon={<Truck className="h-8 w-8 text-text-light" />}
              title="No e-Way bills"
              description="Generate an e-Way bill for goods movement above the configured threshold."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                  <tr>
                    <th className="px-4 py-3">Document</th>
                    <th className="px-4 py-3">Vehicle</th>
                    <th className="px-4 py-3">Route</th>
                    <th className="px-4 py-3">Distance</th>
                    <th className="px-4 py-3">Valid until</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {ewayBills.map((bill: any) => (
                    <tr key={bill.id}>
                      <td className="px-4 py-3 font-semibold text-text">{bill.document_number || bill.eway_bill_number}</td>
                      <td className="px-4 py-3 font-mono text-text-muted">{bill.vehicle_number}</td>
                      <td className="px-4 py-3 text-text-muted">
                        {bill.from_pincode} → {bill.to_pincode}
                      </td>
                      <td className="px-4 py-3 text-text-muted">{bill.distance_km} km</td>
                      <td className="px-4 py-3 text-text-muted">{shortDate(bill.valid_until)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={statusTone(bill.status)}>{bill.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {bill.status === 'active' && (
                          <Button size="sm" variant="outline" onClick={() => void extendEway(bill.id)}>
                            Extend
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : tab === 'returns' ? (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap gap-2">
            <Input
              type="month"
              value={returnsPeriod}
              onChange={(e) => setReturnsPeriod(e.target.value)}
              className="max-w-[200px]"
            />
            <Button variant="outline" onClick={() => void loadReturns()}>
              Load register
            </Button>
          </div>
          {!returns ? (
            <p className="text-sm text-text-muted">Select a period to build the GSTR-1 style outward register.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <p className="text-xs font-semibold uppercase text-text-muted">Documents</p>
                <p className="text-2xl font-bold text-text">{returns.document_count ?? returns.total_documents ?? 0}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-text-muted">Taxable value</p>
                <p className="text-2xl font-bold text-text">{money(returns.taxable_value)}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-text-muted">Total tax</p>
                <p className="text-2xl font-bold text-success-700">{money(returns.total_tax)}</p>
              </div>
              <div className="md:col-span-3">
                <pre className="max-h-72 overflow-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100">
                  {JSON.stringify(returns, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => setTdsOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
              Record TDS/TCS
            </Button>
          </div>
          {tdsEntries.length === 0 ? (
            <EmptyState
              icon={<Percent className="h-8 w-8 text-text-light" />}
              title="No TDS/TCS entries"
              description="Record deductions against supplier payments to build the deposit register."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                  <tr>
                    <th className="px-4 py-3">Section</th>
                    <th className="px-4 py-3">Kind</th>
                    <th className="px-4 py-3">Party</th>
                    <th className="px-4 py-3">Taxable</th>
                    <th className="px-4 py-3">Deducted</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {tdsEntries.map((entry: any) => (
                    <tr key={entry.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-text">{entry.section}</td>
                      <td className="px-4 py-3 uppercase text-text-muted">{entry.kind}</td>
                      <td className="px-4 py-3 text-text">{entry.party_name}</td>
                      <td className="px-4 py-3 text-text-muted">{money(entry.taxable_value)}</td>
                      <td className="px-4 py-3 font-semibold text-text">{money(entry.amount)}</td>
                      <td className="px-4 py-3 text-text-muted">{shortDate(entry.entry_date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal isOpen={profileOpen} onClose={() => setProfileOpen(false)} title="GST registration profile" size="lg">
        <form className="space-y-4" onSubmit={saveProfile}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">GSTIN *</label>
              <Input
                required
                value={profileForm.gstin}
                onChange={(e) => setProfileForm({ ...profileForm, gstin: e.target.value.toUpperCase() })}
                maxLength={15}
                placeholder="27ABCDE1234F1Z5"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">State code *</label>
              <Input
                required
                value={profileForm.state_code}
                onChange={(e) => setProfileForm({ ...profileForm, state_code: e.target.value })}
                maxLength={2}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Legal name</label>
              <Input
                value={profileForm.legal_name}
                onChange={(e) => setProfileForm({ ...profileForm, legal_name: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Trade name</label>
              <Input
                value={profileForm.trade_name}
                onChange={(e) => setProfileForm({ ...profileForm, trade_name: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Registration type</label>
              <Select
                value={profileForm.registration_type}
                onChange={(e) => setProfileForm({ ...profileForm, registration_type: e.target.value })}
                options={[
                  { value: 'regular', label: 'Regular' },
                  { value: 'composition', label: 'Composition' },
                  { value: 'unregistered', label: 'Unregistered' },
                  { value: 'sez', label: 'SEZ' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Pincode</label>
              <Input
                value={profileForm.pincode}
                onChange={(e) => setProfileForm({ ...profileForm, pincode: e.target.value })}
                maxLength={6}
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-text">Registered address</label>
              <Textarea
                rows={2}
                value={profileForm.address}
                onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Contact phone</label>
              <Input
                value={profileForm.contact_phone}
                onChange={(e) => setProfileForm({ ...profileForm, contact_phone: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Contact email</label>
              <Input
                type="email"
                value={profileForm.contact_email}
                onChange={(e) => setProfileForm({ ...profileForm, contact_email: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">e-Way threshold (₹)</label>
              <Input
                type="number"
                min={0}
                value={profileForm.e_way_threshold}
                onChange={(e) => setProfileForm({ ...profileForm, e_way_threshold: e.target.value })}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm font-medium text-text">
              <input
                type="checkbox"
                checked={profileForm.e_invoice_enabled}
                onChange={(e) => setProfileForm({ ...profileForm, e_invoice_enabled: e.target.checked })}
              />
              e-Invoicing enabled
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-text">
              <input
                type="checkbox"
                checked={profileForm.e_way_enabled}
                onChange={(e) => setProfileForm({ ...profileForm, e_way_enabled: e.target.checked })}
              />
              e-Way bills enabled
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setProfileOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Save profile
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={einvoiceOpen} onClose={() => setEinvoiceOpen(false)} title="Generate e-Invoice" size="md">
        <form className="space-y-4" onSubmit={generateEinvoice}>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Invoice ID *</label>
            <Input
              required
              value={einvoiceForm.invoice_id}
              onChange={(e) => setEinvoiceForm({ ...einvoiceForm, invoice_id: e.target.value })}
              placeholder="Payment invoice UUID"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Buyer GSTIN *</label>
            <Input
              required
              value={einvoiceForm.buyer_gstin}
              onChange={(e) => setEinvoiceForm({ ...einvoiceForm, buyer_gstin: e.target.value.toUpperCase() })}
              maxLength={15}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Buyer legal name</label>
            <Input
              value={einvoiceForm.buyer_name}
              onChange={(e) => setEinvoiceForm({ ...einvoiceForm, buyer_name: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Buyer state code</label>
            <Input
              value={einvoiceForm.buyer_state_code}
              onChange={(e) => setEinvoiceForm({ ...einvoiceForm, buyer_state_code: e.target.value })}
              maxLength={2}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEinvoiceOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Generate IRN
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={ewayOpen} onClose={() => setEwayOpen(false)} title="Generate e-Way Bill" size="lg">
        <form className="space-y-4" onSubmit={createEway}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Invoice ID *</label>
              <Input
                required
                value={ewayForm.invoice_id}
                onChange={(e) => setEwayForm({ ...ewayForm, invoice_id: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Distance (km) *</label>
              <Input
                required
                type="number"
                min={0}
                value={ewayForm.distance_km}
                onChange={(e) => setEwayForm({ ...ewayForm, distance_km: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Vehicle number *</label>
              <Input
                required
                value={ewayForm.vehicle_number}
                onChange={(e) => setEwayForm({ ...ewayForm, vehicle_number: e.target.value.toUpperCase() })}
                placeholder="MH12AB1234"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Supply type</label>
              <Select
                value={ewayForm.supply_type}
                onChange={(e) => setEwayForm({ ...ewayForm, supply_type: e.target.value })}
                options={[
                  { value: 'outward', label: 'Outward' },
                  { value: 'inward', label: 'Inward' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">From pincode *</label>
              <Input
                required
                value={ewayForm.from_pincode}
                onChange={(e) => setEwayForm({ ...ewayForm, from_pincode: e.target.value })}
                maxLength={6}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">To pincode *</label>
              <Input
                required
                value={ewayForm.to_pincode}
                onChange={(e) => setEwayForm({ ...ewayForm, to_pincode: e.target.value })}
                maxLength={6}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Transporter name</label>
              <Input
                value={ewayForm.transporter_name}
                onChange={(e) => setEwayForm({ ...ewayForm, transporter_name: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Transporter GSTIN</label>
              <Input
                value={ewayForm.transporter_gstin}
                onChange={(e) => setEwayForm({ ...ewayForm, transporter_gstin: e.target.value.toUpperCase() })}
                maxLength={15}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEwayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Generate e-Way Bill
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={tdsOpen} onClose={() => setTdsOpen(false)} title="Record TDS/TCS deduction" size="lg">
        <form className="space-y-4" onSubmit={createTds}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Section *</label>
              <Input
                required
                value={tdsForm.section}
                onChange={(e) => setTdsForm({ ...tdsForm, section: e.target.value })}
                placeholder="194C"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Kind *</label>
              <Select
                value={tdsForm.kind}
                onChange={(e) => setTdsForm({ ...tdsForm, kind: e.target.value })}
                options={[
                  { value: 'tds', label: 'TDS' },
                  { value: 'tcs', label: 'TCS' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Entry date *</label>
              <Input
                required
                type="date"
                value={tdsForm.entry_date}
                onChange={(e) => setTdsForm({ ...tdsForm, entry_date: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Party name *</label>
              <Input
                required
                value={tdsForm.party_name}
                onChange={(e) => setTdsForm({ ...tdsForm, party_name: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Party GSTIN</label>
              <Input
                value={tdsForm.party_gstin}
                onChange={(e) => setTdsForm({ ...tdsForm, party_gstin: e.target.value.toUpperCase() })}
                maxLength={15}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Taxable value (₹)</label>
              <Input
                type="number"
                min={0}
                value={tdsForm.taxable_value}
                onChange={(e) => setTdsForm({ ...tdsForm, taxable_value: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Rate %</label>
              <Input
                type="number"
                min={0}
                value={tdsForm.rate_percent}
                onChange={(e) => setTdsForm({ ...tdsForm, rate_percent: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Deducted amount (₹) *</label>
              <Input
                required
                type="number"
                min={0}
                value={tdsForm.amount}
                onChange={(e) => setTdsForm({ ...tdsForm, amount: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Invoice reference</label>
              <Input
                value={tdsForm.invoice_reference}
                onChange={(e) => setTdsForm({ ...tdsForm, invoice_reference: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTdsOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Record entry
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}