'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiDelete, apiGet, apiErrorMessage } from '@/lib/api';

type Device = { device_id: string; platform: string; device_name?: string; registered_at?: string };

export function NotificationDevices() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState<string | null>(null);
  async function load() {
    try {
      const prefs = await apiGet<{ push_devices?: Device[] }>('/private/notifications/preferences');
      setDevices(Array.isArray(prefs.push_devices) ? prefs.push_devices : []);
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not load push devices')); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  async function remove(id: string) {
    setRemoving(id);
    try {
      await apiDelete(`/private/notifications/push/devices/${encodeURIComponent(id)}`);
      setDevices((rows) => rows.filter((device) => device.device_id !== id));
      toast.success('Push device removed');
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not remove device')); }
    finally { setRemoving(null); }
  }
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-slate-900">Registered Push Devices</h4>
          <p className="text-xs text-slate-500">Browsers and mobile endpoints receiving real-time push alerts.</p>
        </div>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
          {devices.length}
        </span>
      </div>
      {loading ? (
        <p className="text-xs text-slate-500">Loading registered devices…</p>
      ) : !devices.length ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-3 text-xs text-slate-500">
          No push devices are currently registered for this account.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {devices.map((device) => (
            <div key={device.device_id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {device.device_name || device.platform}
                </p>
                <p className="text-[11px] text-slate-500">
                  {device.platform}
                  {device.registered_at ? ` · Added ${new Date(device.registered_at).toLocaleDateString()}` : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={removing !== null}
                onClick={() => void remove(device.device_id)}
                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
              >
                {removing === device.device_id ? 'Removing…' : 'Remove'}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
