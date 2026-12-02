'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MapPin,
  PackageSearch,
  Search,
  Truck,
} from '@/components/icons/lucide-fallback';
import { apiGet } from '@/lib/api';
import { PublicHeader } from '@/components/public-header';
import { PublicFooter } from '@/components/public-footer';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface TrackingEvent {
  timestamp?: string;
  status?: string;
  location?: string;
  description?: string;
}

interface TrackingResult {
  tracking_number: string;
  status: string;
  carrier: string;
  service_level?: string;
  transport_mode?: string;
  origin_country?: string;
  destination_country?: string;
  shipped_at?: string;
  estimated_delivery?: string;
  actual_delivery?: string;
  tracking_events?: TrackingEvent[];
}

const formatDate = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

export default function TrackShipmentPage() {
  const [trackingNumber, setTrackingNumber] = useState('');
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const lookup = async (value: string) => {
    const code = value.trim();
    if (!code) {
      setError('Enter a tracking number to continue.');
      return;
    }
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await apiGet<TrackingResult>(
        `/public/tracking/${encodeURIComponent(code)}`,
      );
      setResult(data);
    } catch (err: any) {
      const message = err?.response?.data?.message;
      setError(
        typeof message === 'string'
          ? message
          : 'We could not find a shipment with that tracking number.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const code = new URLSearchParams(window.location.search).get('tracking') || '';
    if (code) {
      setTrackingNumber(code);
      void lookup(code);
    }
  }, []);

  const events = result?.tracking_events || [];

  return (
    <div className="min-h-screen bg-surface-muted">
      <PublicHeader />

      <section className="hero-panel py-12">
        <div className="page-shell text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-white/10">
            <Truck className="h-6 w-6 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-white">Track your shipment</h1>
          <p className="mx-auto mt-3 max-w-2xl text-base text-white/80">
            Enter the tracking number shared by your supplier to see live carrier
            milestones, customs clearance and delivery status.
          </p>
        </div>
      </section>

      <main className="page-shell -mt-6 pb-16">
        <Card padding={false} className="mx-auto max-w-3xl p-6 shadow-lg">
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              void lookup(trackingNumber);
            }}
          >
            <div className="flex-1">
              <Input
                label="Tracking number"
                placeholder="e.g. INTL-2026-AB12CD"
                value={trackingNumber}
                onChange={(event) => setTrackingNumber(event.target.value)}
                leftIcon={<PackageSearch className="h-4 w-4" />}
                autoComplete="off"
              />
            </div>
            <Button type="submit" isLoading={loading} leftIcon={<Search className="h-4 w-4" />}>
              Track
            </Button>
          </form>

          {error && (
            <div className="mt-4 flex items-start gap-2 border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="mt-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-text-muted">Tracking number</p>
                  <h2 className="mt-1 text-xl font-black text-text">{result.tracking_number}</h2>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {getStatusBadge(result.status)}
                    <Badge>{result.carrier}</Badge>
                    {result.service_level && <Badge variant="info">{result.service_level}</Badge>}
                    {result.transport_mode && <Badge>{result.transport_mode}</Badge>}
                  </div>
                </div>
                <div className="text-right text-sm">
                  <p className="text-xs font-bold uppercase tracking-wider text-text-muted">Estimated delivery</p>
                  <p className="mt-1 font-semibold text-text">{formatDate(result.estimated_delivery)}</p>
                  {result.actual_delivery && (
                    <p className="mt-1 flex items-center justify-end gap-1 text-xs font-semibold text-success-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Delivered {formatDate(result.actual_delivery)}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="border border-border bg-surface-muted p-3">
                  <p className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-text-muted">
                    <MapPin className="h-3 w-3" /> Route
                  </p>
                  <p className="mt-1 text-sm font-semibold text-text">
                    {result.origin_country || '—'} → {result.destination_country || '—'}
                  </p>
                </div>
                <div className="border border-border bg-surface-muted p-3">
                  <p className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-text-muted">
                    <Clock className="h-3 w-3" /> Shipped
                  </p>
                  <p className="mt-1 text-sm font-semibold text-text">{formatDate(result.shipped_at)}</p>
                </div>
                <div className="border border-border bg-surface-muted p-3">
                  <p className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-text-muted">
                    <Truck className="h-3 w-3" /> Events
                  </p>
                  <p className="mt-1 text-sm font-semibold text-text">{events.length}</p>
                </div>
              </div>

              <div>
                <h3 className="mb-4 text-sm font-bold text-text">Tracking timeline</h3>
                {events.length === 0 ? (
                  <p className="text-sm text-text-muted">
                    No carrier events yet. The timeline updates as your supplier records
                    pickup, transit and delivery milestones.
                  </p>
                ) : (
                  <ol className="space-y-4 border-l border-border pl-5">
                    {[...events].reverse().map((event, index) => {
                      const latest = index === 0;
                      return (
                        <li key={`${event.timestamp || index}-${index}`} className="relative">
                          <span
                            className={`absolute -left-[25px] top-1 h-3 w-3 rounded-full border-2 border-white ${
                              latest ? 'bg-primary-600' : 'bg-slate-300'
                            }`}
                          />
                          <p className={`text-sm font-bold capitalize ${latest ? 'text-text' : 'text-text-muted'}`}>
                            {String(event.status || 'update').replace(/_/g, ' ')}
                          </p>
                          <p className="text-xs text-text-muted">
                            {event.location || '—'} · {formatDate(event.timestamp)}
                          </p>
                          {event.description && (
                            <p className="mt-1 text-sm text-text-muted">{event.description}</p>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              <p className="text-xs text-text-muted">
                This public tracking view shows carrier milestones only. Commercial documents,
                pricing and addresses stay inside the buyer and supplier workspaces.
              </p>
            </div>
          )}
        </Card>

        <div className="mx-auto mt-4 max-w-3xl text-center text-xs text-text-muted">
          Need help? Contact the supplier who shared the tracking number, or{' '}
          <a href="/contact" className="font-semibold text-primary-700 hover:underline">
            reach our support team
          </a>
          .
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
