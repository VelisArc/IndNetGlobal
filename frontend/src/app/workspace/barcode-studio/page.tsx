'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Barcode, CheckCircle2, Copy, Printer, QrCode, ScanLine, Trash2 } from '@/components/icons/lucide-fallback';
import { apiDelete, apiGet, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

const ENTITY_TYPES = [
  'product',
  'variant',
  'inventory_item',
  'lot',
  'serial',
  'purchase_order',
  'sales_order',
  'shipment',
  'requisition',
];
const SYMBOLOGIES = ['code128', 'ean13', 'qr', 'code39'];

export default function BarcodeStudioPage() {
  const [labels, setLabels] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [entityType, setEntityType] = useState('inventory_item');
  const [entityId, setEntityId] = useState('');
  const [symbology, setSymbology] = useState('code128');
  const [copies, setCopies] = useState('1');
  const [labelText, setLabelText] = useState('');
  const [eanBase, setEanBase] = useState('');
  const [bulkJson, setBulkJson] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [scanResult, setScanResult] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, stats] = await Promise.all([
        apiGet<any>('/private/barcodes?limit=100'),
        apiGet<any>('/private/barcodes/summary'),
      ]);
      setLabels(Array.isArray(list) ? list : list?.items || []);
      setTotal(Number(list?.total || 0));
      setSummary(stats);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load labels');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const generate = async () => {
    if (!entityId.trim()) {
      toast.error('Enter an entity ID');
      return;
    }
    setSaving(true);
    try {
      const res: any = await apiPost('/private/barcodes/generate', {
        entity_type: entityType,
        entity_id: entityId.trim(),
        symbology,
        copies: Number(copies || 1),
        label_text: labelText || undefined,
        ean_base: symbology === 'ean13' ? eanBase : undefined,
      });
      toast.success(res?.reused ? 'Existing label returned' : 'Label generated');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate label');
    } finally {
      setSaving(false);
    }
  };

  const bulkGenerate = async () => {
    let parsed: any[];
    try {
      parsed = JSON.parse(bulkJson);
      if (!Array.isArray(parsed)) throw new Error('Expected a JSON array');
    } catch (err: any) {
      toast.error(`Invalid JSON: ${err.message}`);
      return;
    }
    setSaving(true);
    try {
      const res: any = await apiPost('/private/barcodes/bulk', { labels: parsed });
      toast.success(`${res.created} created, ${res.reused} reused`);
      setBulkJson('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Bulk generation failed');
    } finally {
      setSaving(false);
    }
  };

  const scan = async () => {
    setSaving(true);
    try {
      const res: any = await apiPost('/private/barcodes/scan', { payload: scanInput });
      setScanResult(res);
      toast.success(res?.known ? 'Known label matched' : 'Valid payload, no registered label');
    } catch (err: any) {
      setScanResult({ error: err?.message || 'Invalid payload' });
      toast.error(err?.message || 'Scan rejected');
    } finally {
      setSaving(false);
    }
  };

  const printLabel = async (id: string) => {
    try {
      await apiPost(`/private/barcodes/${id}/print`, {});
      toast.success('Print record updated');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Print failed');
    }
  };

  const removeLabel = async (id: string) => {
    try {
      await apiDelete(`/private/barcodes/${id}`);
      toast.success('Label deleted');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Delete failed');
    }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Payload copied');
    } catch {
      toast.error('Clipboard unavailable');
    }
  };

  return (
    <div className="space-y-6">
      <Toaster />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Barcode Studio</h1>
        <p className="text-sm text-muted-foreground">
          Generate tenant-bound, checksummed labels and verify scans before trusting them.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Labels issued</p><p className="text-xl font-semibold">{summary?.count || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Total printed</p><p className="text-xl font-semibold">{summary?.total_printed || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Symbologies</p><p className="text-xl font-semibold">{Object.keys(summary?.by_symbology || {}).length}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Entity types</p><p className="text-xl font-semibold">{Object.keys(summary?.by_entity_type || {}).length}</p></Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-2"><Barcode className="h-5 w-5" /><h2 className="font-semibold">Generate a label</h2></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select value={entityType} onChange={(e) => setEntityType(e.target.value)}>
              {ENTITY_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
            </Select>
            <Select value={symbology} onChange={(e) => setSymbology(e.target.value)}>
              {SYMBOLOGIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <Input className="sm:col-span-2" placeholder="Entity ID *" value={entityId} onChange={(e) => setEntityId(e.target.value)} />
            <Input type="number" placeholder="Copies" value={copies} onChange={(e) => setCopies(e.target.value)} />
            {symbology === 'ean13' && <Input placeholder="12-digit EAN base" value={eanBase} onChange={(e) => setEanBase(e.target.value)} />}
            <Input className="sm:col-span-2" placeholder="Label text (optional)" value={labelText} onChange={(e) => setLabelText(e.target.value)} />
          </div>
          <Button disabled={saving} onClick={() => void generate()}><QrCode className="mr-2 h-4 w-4" /> Generate</Button>
        </Card>

        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-2"><ScanLine className="h-5 w-5" /><h2 className="font-semibold">Verify a scan</h2></div>
          <Textarea placeholder="Paste the scanned payload (INDNET1|...)" value={scanInput} onChange={(e) => setScanInput(e.target.value)} rows={3} />
          <Button disabled={saving} onClick={() => void scan()}>Verify payload</Button>
          {scanResult && (
            <div className="rounded-md border p-3 text-sm">
              <div className="mb-1 flex items-center gap-2">
                {scanResult.error ? <Badge variant="destructive">Rejected</Badge> : <Badge>Valid</Badge>}
                {scanResult.known && <Badge variant="outline"><CheckCircle2 className="mr-1 h-3 w-3" /> registered</Badge>}
              </div>
              <p>Type: {scanResult.entity_type || '—'}</p>
              <p>Entity: {scanResult.entity_id || '—'}</p>
              <p>Organization: {scanResult.organization_id || '—'}</p>
              {scanResult.error && <p className="text-destructive">{scanResult.error}</p>}
            </div>
          )}
        </Card>
      </div>

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Bulk generation</h2>
        <p className="text-xs text-muted-foreground">JSON array of {'{ entity_type, entity_id, symbology?, copies? }'} objects.</p>
        <Textarea rows={3} placeholder='[{"entity_type":"serial","entity_id":"SN-001"}]' value={bulkJson} onChange={(e) => setBulkJson(e.target.value)} />
        <Button variant="outline" disabled={saving} onClick={() => void bulkGenerate()}>Generate batch</Button>
      </Card>

      <Card className="overflow-x-auto">
        {loading ? <div className="p-4"><Skeleton className="h-10 w-full" /></div> : labels.length === 0 ? (
          <EmptyState title="No labels yet" description="Generate a label for a product, lot, serial or order." />
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b text-left text-muted-foreground">
              <tr><th className="p-3">Code</th><th>Entity</th><th>Symbology</th><th>Payload</th><th>Printed</th><th /></tr>
            </thead>
            <tbody>
              {labels.map((l) => (
                <tr key={l.id} className="border-b last:border-0">
                  <td className="p-3 font-medium">{l.code}</td>
                  <td>{l.entity_type}: {l.entity_id.slice(0, 12)}</td>
                  <td><Badge variant="outline">{l.symbology}</Badge></td>
                  <td className="max-w-[240px] truncate font-mono text-xs">{l.payload}</td>
                  <td>{Number(l.printed_count)}</td>
                  <td className="flex gap-1 p-3">
                    <Button size="sm" variant="outline" title="Copy payload" onClick={() => void copy(l.payload)}><Copy className="h-3 w-3" /></Button>
                    <Button size="sm" variant="outline" title="Record print" onClick={() => void printLabel(l.id)}><Printer className="h-3 w-3" /></Button>
                    <Button size="sm" variant="destructive" title="Delete label" onClick={() => void removeLabel(l.id)}><Trash2 className="h-3 w-3" /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <p className="text-xs text-muted-foreground">{total} label(s) in workspace</p>
    </div>
  );
}
