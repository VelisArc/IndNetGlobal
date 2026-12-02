'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  ChevronRight,
  Fingerprint,
  Network,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Waypoints,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Tabs } from '@/components/ui/tabs';
import { Toaster, toast } from 'sonner';

const EVENT_TYPES = [
  'manufactured', 'inspected', 'shipped', 'received', 'stored', 'transferred',
  'serviced', 'certified', 'custom', 'recalled', 'retired',
];

interface Asset {
  id: string;
  asset_code: string;
  name: string;
  category: string;
  serial_number: string | null;
  status: string;
  current_hash: string;
  event_count: number;
  merkle_root: string;
  created_at: string;
}

interface LedgerEvent {
  id: string;
  sequence: number;
  event_type: string;
  previous_hash: string;
  event_hash: string;
  occurred_at: string;
  location: string;
  description: string;
  actor_name: string;
}

interface Certificate {
  id: string;
  certificate_number: string;
  public_token: string;
  issued_to: string;
  status: string;
  chain_head: string;
  event_count: number;
  valid_until: string | null;
  created_at: string;
}

function shortHash(value: unknown): string {
  const text = String(value ?? '');
  return text.length > 14 ? `${text.slice(0, 8)}…${text.slice(-6)}` : text || '—';
}

function shortDate(value: unknown): string {
  if (!value) return '—';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function statusVariant(status: string): 'success' | 'warning' | 'danger' | 'default' {
  if (['active', 'received', 'in_service', 'valid'].includes(status)) return 'success';
  if (['in_transit', 'registered', 'acknowledged'].includes(status)) return 'warning';
  if (['recalled', 'retired', 'revoked', 'invalid', 'expired'].includes(status)) return 'danger';
  return 'default';
}

export default function ProvenancePage() {
  const [tab, setTab] = useState('assets');
  const [summary, setSummary] = useState<any>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [verifications, setVerifications] = useState<any[]>([]);
  const [selected, setSelected] = useState<Asset | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [verification, setVerification] = useState<any>(null);
  const [trace, setTrace] = useState<any>(null);
  const [publicResult, setPublicResult] = useState<any>(null);

  const [assetModal, setAssetModal] = useState(false);
  const [eventModal, setEventModal] = useState(false);
  const [certificateModal, setCertificateModal] = useState(false);
  const [recallModal, setRecallModal] = useState(false);

  const [assetForm, setAssetForm] = useState({ asset_code: '', name: '', category: '', serial_number: '', location: '' });
  const [eventForm, setEventForm] = useState({ event_type: 'inspected', description: '', location: '' });
  const [certificateForm, setCertificateForm] = useState({ issued_to: '' });
  const [recallForm, setRecallForm] = useState({ reason: '' });

  const load = useCallback(async () => {
    setLoading(true);
    const [sum, list, certs, verifs] = await Promise.allSettled([
      apiGet<any>('/private/provenance/summary'),
      apiGet<any>('/private/provenance/assets', { limit: 200, q: query || undefined }),
      apiGet<any>('/private/provenance/certificates', { limit: 200 }),
      apiGet<any>('/private/provenance/verifications', { limit: 100 }),
    ]);
    if (sum.status === 'fulfilled') setSummary(sum.value);
    if (list.status === 'fulfilled') setAssets(Array.isArray(list.value?.items) ? list.value.items : []);
    if (certs.status === 'fulfilled') setCertificates(Array.isArray(certs.value?.items) ? certs.value.items : []);
    if (verifs.status === 'fulfilled') setVerifications(Array.isArray(verifs.value?.items) ? verifs.value.items : []);
    setLoading(false);
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadEvents = useCallback(async (assetId: string) => {
    try {
      const res = await apiGet<any>(`/private/provenance/assets/${assetId}/events`, { limit: 200 });
      setEvents(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load ledger events'));
    }
  }, []);

  const openAsset = async (asset: Asset) => {
    setSelected(asset);
    setVerification(null);
    setTrace(null);
    await loadEvents(asset.id);
  };

  const runAction = async (action: () => Promise<any>, message: string, after?: () => void) => {
    setBusy(true);
    try {
      const result = await action();
      toast.success(message);
      after?.();
      return result;
    } catch (err) {
      toast.error(apiErrorMessage(err, message));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const registerAsset = async () => {
    const result = await runAction(
      () => apiPost('/private/provenance/assets', assetForm),
      'Asset registered on the ledger',
      () => setAssetModal(false),
    );
    if (result) {
      setAssetForm({ asset_code: '', name: '', category: '', serial_number: '', location: '' });
      await load();
      await openAsset(result as Asset);
    }
  };

  const appendEvent = async () => {
    if (!selected) return;
    const result = await runAction(
      () => apiPost(`/private/provenance/assets/${selected.id}/events`, eventForm),
      'Event appended to the chain',
      () => setEventModal(false),
    );
    if (result) {
      setEventForm({ event_type: 'inspected', description: '', location: '' });
      await loadEvents(selected.id);
      await load();
    }
  };

  const verify = async () => {
    if (!selected) return;
    const result = await runAction(
      () => apiPost(`/private/provenance/assets/${selected.id}/verify`, {}),
      'Integrity check complete',
    );
    if (result) setVerification(result);
  };

  const runTrace = async () => {
    if (!selected) return;
    const result = await runAction(
      () => apiGet<any>(`/private/provenance/assets/${selected.id}/trace`, { depth: 3 }),
      'Custody trace built',
    );
    if (result) setTrace(result);
  };

  const issueCertificate = async () => {
    if (!selected) return;
    await runAction(
      () => apiPost(`/private/provenance/assets/${selected.id}/certificates`, certificateForm),
      'Certificate issued',
      () => setCertificateModal(false),
    );
    await load();
  };

  const recall = async () => {
    if (!selected) return;
    await runAction(
      () => apiPost(`/private/provenance/assets/${selected.id}/recall`, recallForm),
      'Recall recorded across the custody graph',
      () => setRecallModal(false),
    );
    await loadEvents(selected.id);
    await load();
  };

  const revoke = async (certificate: Certificate) => {
    await runAction(
      () => apiPatch(`/private/provenance/certificates/${certificate.id}/revoke`, { reason: 'Revoked from workspace' }),
      'Certificate revoked',
    );
    await load();
  };

  const verifyToken = async () => {
    const token = String((document.getElementById('provenance-token') as HTMLInputElement)?.value ?? '').trim();
    if (!token) {
      toast.error('Enter a certificate token');
      return;
    }
    const result = await runAction(
      () => apiGet<any>(`/public/provenance/verify/${encodeURIComponent(token)}`),
      'Public verification complete',
    );
    setPublicResult(result);
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Fingerprint className="h-6 w-6 text-primary-600" />
            <h1 className="text-2xl font-bold text-text">Provenance Ledger</h1>
          </div>
          <p className="mt-1 max-w-3xl text-sm text-text-muted">
            Tamper-evident chain-of-custody for assets. Every event is hashed against its predecessor,
            attested with a Merkle root, and certifiable through a public verification token.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={() => void load()} disabled={loading}>
            Refresh
          </Button>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setAssetModal(true)}>
            Register asset
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Assets', value: summary?.assets ?? 0, icon: Fingerprint },
          { label: 'Ledger events', value: summary?.events ?? 0, icon: Waypoints },
          { label: 'Certificates', value: summary?.certificates ?? 0, icon: BadgeCheck },
          { label: 'Verifications', value: summary?.verifications ?? 0, icon: ShieldCheck },
        ].map((card) => (
          <Card key={card.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">{card.label}</span>
              <card.icon className="h-4 w-4 text-text-muted" />
            </div>
            <div className="mt-2 text-2xl font-bold text-text">{card.value}</div>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <Tabs
          tabs={[
            { id: 'assets', label: 'Assets', count: assets.length },
            { id: 'chain', label: 'Hash chain' },
            { id: 'certificates', label: 'Certificates', count: certificates.length },
            { id: 'verify', label: 'Public verification' },
          ]}
          activeTab={tab}
          onChange={setTab}
        />

        {tab === 'assets' && (
          <div className="space-y-4 p-4">
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-text-muted" />
              <Input
                className="pl-9"
                placeholder="Search asset code, name or serial"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {assets.length === 0 ? (
              <EmptyState title="No assets yet" description="Register an asset to start its provenance chain." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-text-muted">
                    <tr>
                      <th className="p-2">Asset</th>
                      <th className="p-2">Category</th>
                      <th className="p-2">Status</th>
                      <th className="p-2">Events</th>
                      <th className="p-2">Chain head</th>
                      <th className="p-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {assets.map((asset) => (
                      <tr key={asset.id} className="border-t border-border-light hover:bg-surface-muted/50">
                        <td className="p-2">
                          <div className="font-semibold text-text">{asset.name}</div>
                          <div className="text-xs text-text-muted">{asset.asset_code}</div>
                        </td>
                        <td className="p-2">{asset.category || '—'}</td>
                        <td className="p-2"><Badge variant={statusVariant(asset.status)}>{asset.status}</Badge></td>
                        <td className="p-2">{asset.event_count}</td>
                        <td className="p-2 font-mono text-xs text-text-muted">{shortHash(asset.current_hash)}</td>
                        <td className="p-2 text-right">
                          <Button variant="ghost" size="sm" onClick={() => void openAsset(asset)}>
                            Open <ChevronRight className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'chain' && (
          <div className="space-y-4 p-4">
            {!selected ? (
              <EmptyState title="Select an asset" description="Open an asset from the Assets tab to inspect its hash chain." />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border-light p-3">
                  <div>
                    <div className="font-semibold text-text">{selected.name}</div>
                    <div className="text-xs text-text-muted">
                      {selected.asset_code} · {selected.event_count} events · Merkle {shortHash(selected.merkle_root)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => void verify()} isLoading={busy}>
                      <ShieldCheck className="h-4 w-4" /> Verify chain
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => void runTrace()} isLoading={busy}>
                      <Network className="h-4 w-4" /> Custody trace
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setEventModal(true)}>Append event</Button>
                    <Button variant="outline" size="sm" onClick={() => setCertificateModal(true)}>Certify</Button>
                    <Button variant="danger" size="sm" onClick={() => setRecallModal(true)}>Recall</Button>
                  </div>
                </div>

                {verification && (
                  <div className={`rounded-md border p-3 text-sm ${verification.valid ? 'border-success-200 bg-success-50 text-success-800' : 'border-danger-200 bg-danger-50 text-danger-800'}`}>
                    <div className="flex items-center gap-2 font-semibold">
                      {verification.valid ? <CheckCircle2 className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
                      {verification.valid ? 'Chain integrity confirmed' : 'Chain integrity failed'}
                    </div>
                    <div className="mt-1 text-xs">
                      {verification.events_checked} events checked · Merkle match: {String(verification.merkle_matches)} · Head {shortHash(verification.chain_head)}
                    </div>
                    {verification.issues?.length > 0 && (
                      <ul className="mt-2 list-disc pl-5 text-xs">
                        {verification.issues.slice(0, 5).map((issue: string, index: number) => <li key={index}>{issue}</li>)}
                      </ul>
                    )}
                  </div>
                )}

                {trace && (
                  <div className="rounded-md border border-border-light p-3 text-xs">
                    <div className="mb-2 font-semibold text-text">Custody graph — {trace.nodes.length} linked assets, {trace.edges.length} transfers</div>
                    <div className="flex flex-wrap gap-2">
                      {trace.nodes.map((node: any) => (
                        <Badge key={node.id} variant={node.hop === 0 ? 'primary' : 'default'}>
                          {node.hop === 0 ? '● ' : ''}{node.asset_code} · hop {node.hop}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {events.length === 0 ? (
                  <EmptyState title="No events" description="Append the first custody event to this asset." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="text-left text-xs uppercase text-text-muted">
                        <tr><th className="p-2">#</th><th className="p-2">Type</th><th className="p-2">Description</th><th className="p-2">Actor</th><th className="p-2">Hash</th><th className="p-2">When</th></tr>
                      </thead>
                      <tbody>
                        {events.map((event) => (
                          <tr key={event.id} className="border-t border-border-light">
                            <td className="p-2 font-mono text-xs">{event.sequence}</td>
                            <td className="p-2"><Badge variant="info">{event.event_type}</Badge></td>
                            <td className="p-2">{event.description || '—'}<div className="text-xs text-text-muted">{event.location}</div></td>
                            <td className="p-2">{event.actor_name}</td>
                            <td className="p-2 font-mono text-xs text-text-muted">{shortHash(event.event_hash)}</td>
                            <td className="p-2 text-xs text-text-muted">{shortDate(event.occurred_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'certificates' && (
          <div className="space-y-3 p-4">
            {certificates.length === 0 ? (
              <EmptyState title="No certificates" description="Certify a verified asset to produce a shareable token." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-text-muted">
                    <tr><th className="p-2">Number</th><th className="p-2">Issued to</th><th className="p-2">Status</th><th className="p-2">Events</th><th className="p-2">Valid until</th><th className="p-2">Public token</th><th className="p-2" /></tr>
                  </thead>
                  <tbody>
                    {certificates.map((certificate) => (
                      <tr key={certificate.id} className="border-t border-border-light">
                        <td className="p-2 font-mono text-xs">{certificate.certificate_number}</td>
                        <td className="p-2">{certificate.issued_to || '—'}</td>
                        <td className="p-2"><Badge variant={statusVariant(certificate.status)}>{certificate.status}</Badge></td>
                        <td className="p-2">{certificate.event_count}</td>
                        <td className="p-2">{shortDate(certificate.valid_until)}</td>
                        <td className="p-2"><code className="rounded bg-surface-muted px-1.5 py-0.5 text-xs">{certificate.public_token}</code></td>
                        <td className="p-2 text-right">
                          {certificate.status === 'active' && (
                            <Button variant="ghost" size="sm" onClick={() => void revoke(certificate)}>Revoke</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'verify' && (
          <div className="space-y-4 p-4">
            <p className="text-sm text-text-muted">
              Verify a certificate from outside your organization. The token is a one-way hash and never grants write access.
            </p>
            <div className="flex max-w-xl gap-2">
              <Input id="provenance-token" placeholder="32-character public token" />
              <Button onClick={() => void verifyToken()} isLoading={busy}>Verify</Button>
            </div>
            {publicResult && (
              <div className={`rounded-md border p-4 text-sm ${publicResult.valid ? 'border-success-200 bg-success-50' : 'border-danger-200 bg-danger-50'}`}>
                <div className="font-semibold">{publicResult.valid ? 'Certificate is valid' : 'Certificate is not valid'}</div>
                <pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify(publicResult.summary ?? {}, null, 2)}</pre>
              </div>
            )}
            {verifications.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-text-muted">
                    <tr><th className="p-2">Method</th><th className="p-2">Result</th><th className="p-2">Events</th><th className="p-2">Verifier</th><th className="p-2">When</th></tr>
                  </thead>
                  <tbody>
                    {verifications.map((item) => (
                      <tr key={item.id} className="border-t border-border-light">
                        <td className="p-2">{item.method}</td>
                        <td className="p-2"><Badge variant={item.result === 'valid' ? 'success' : 'danger'}>{item.result}</Badge></td>
                        <td className="p-2">{item.events_checked}</td>
                        <td className="p-2">{item.verified_by}</td>
                        <td className="p-2 text-xs text-text-muted">{shortDate(item.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Card>

      <Modal isOpen={assetModal} onClose={() => setAssetModal(false)} title="Register a provenance asset" size="lg">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Asset code *" value={assetForm.asset_code} onChange={(e) => setAssetForm({ ...assetForm, asset_code: e.target.value })} placeholder="SERIAL-2026-001" />
            <Input label="Name *" value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} />
            <Input label="Category" value={assetForm.category} onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })} />
            <Input label="Serial number" value={assetForm.serial_number} onChange={(e) => setAssetForm({ ...assetForm, serial_number: e.target.value })} />
          </div>
          <Input label="Initial location" value={assetForm.location} onChange={(e) => setAssetForm({ ...assetForm, location: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAssetModal(false)}>Cancel</Button>
            <Button onClick={() => void registerAsset()} isLoading={busy}>Register</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={eventModal} onClose={() => setEventModal(false)} title="Append a ledger event" size="lg">
        <div className="space-y-4">
          <Select
            label="Event type"
            value={eventForm.event_type}
            onChange={(e) => setEventForm({ ...eventForm, event_type: e.target.value })}
            options={EVENT_TYPES.map((type) => ({ value: type, label: type.replace(/_/g, ' ') }))}
          />
          <Input label="Location" value={eventForm.location} onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })} />
          <Input label="Description" value={eventForm.description} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEventModal(false)}>Cancel</Button>
            <Button onClick={() => void appendEvent()} isLoading={busy}>Append event</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={certificateModal} onClose={() => setCertificateModal(false)} title="Issue a provenance certificate" size="lg">
        <div className="space-y-4">
          <Input label="Issued to" value={certificateForm.issued_to} onChange={(e) => setCertificateForm({ ...certificateForm, issued_to: e.target.value })} placeholder="Buyer, authority or customer" />
          <p className="text-xs text-text-muted">The chain is re-verified before a certificate can be issued. A broken chain cannot be certified.</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCertificateModal(false)}>Cancel</Button>
            <Button onClick={() => void issueCertificate()} isLoading={busy}>Issue certificate</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={recallModal} onClose={() => setRecallModal(false)} title="Issue a recall" size="lg">
        <div className="space-y-4">
          <Input label="Reason *" value={recallForm.reason} onChange={(e) => setRecallForm({ ...recallForm, reason: e.target.value })} placeholder="Safety defect, incorrect specification…" />
          <p className="text-xs text-text-muted">The recall event is appended to this asset and every descendant found in its forward custody graph.</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRecallModal(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => void recall()} isLoading={busy}>Issue recall</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
