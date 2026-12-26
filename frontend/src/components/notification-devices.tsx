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
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not load push devices'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function remove(id: string) {
    setRemoving(id);
    try {
      await apiDelete(`/private/notifications/push/devices/${encodeURIComponent(id)}`);
      setDevices((rows) => rows.filter((device) => device.device_id !== id));
      toast.success('Push device removed');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not remove device'));
    } finally {
      setRemoving(null);
    }
  }

  return (
    <section className="mt-5 space-y-2 border-t border-border pt-4">
      <h3 className="text-sm font-semibold text-text">Registered push devices</h3>
      {loading ? (
        <p className="text-xs text-text-muted">Loading devices…</p>
      ) : !devices.length ? (
        <p className="text-xs text-text-muted">No push devices registered.</p>
      ) : (
        devices.map((device) => (
          <div key={device.device_id} className="flex items-center justify-between gap-3 py-1.5 text-sm border-b border-border last:border-0">
            <span className="text-text">
              {device.device_name || device.platform}
              {device.registered_at ? ` · ${new Date(device.registered_at).toLocaleDateString()}` : ''}
            </span>
            <button
              type="button"
              disabled={removing !== null}
              onClick={() => void remove(device.device_id)}
              className="rounded-md border border-border px-3 py-1 text-xs font-medium text-text hover:bg-surface-muted disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        ))
      )}
    </section>
  );
}
