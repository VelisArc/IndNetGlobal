'use client';

import { useState } from 'react';
import { AdminReadPanel } from '@/components/admin/admin-read-panel';
import { AdminTableHead, AdminTableShell, StatusPill, formatDateTime } from '@/components/admin/admin-ui';

type Delivery = {
  id: string;
  channel: string;
  provider: string;
  subject: string;
  status: string;
  created_at: string;
};

const channels = [
  ['in_app', 'In-app'],
  ['email', 'Email'],
  ['sms', 'SMS'],
  ['push', 'Push'],
];

export default function NotificationDeliveryPage() {
  const [channel, setChannel] = useState('');
  const [status, setStatus] = useState('');

  return (
    <AdminReadPanel<Delivery[]>
      title="Notification delivery"
      description="Review and filter the latest 200 delivery attempts across all channels."
      endpoint="/private/admin/notifications/delivery-history"
    >
      {(records) => {
        const matching = records.filter((record) =>
          (!channel || record.channel === channel) && (!status || record.status === status),
        );

        return (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1 text-sm font-medium">
                Channel
                <select value={channel} onChange={(event) => setChannel(event.target.value)}
                  className="border border-slate-300 bg-white p-2">
                  <option value="">All channels</option>
                  {channels.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Status
                <select value={status} onChange={(event) => setStatus(event.target.value)}
                  className="border border-slate-300 bg-white p-2">
                  <option value="">All statuses</option>
                  <option value="queued">Queued</option>
                  <option value="sent">Sent</option>
                  <option value="failed">Failed</option>
                  <option value="skipped">Skipped</option>
                </select>
              </label>
              <p aria-live="polite" className="pb-2 text-sm text-slate-600">{matching.length} of {records.length} attempts</p>
            </div>
            <AdminTableShell>
              <table className="w-full text-left text-sm">
                <AdminTableHead>
                  <th scope="col" className="p-3">Channel</th>
                  <th scope="col" className="p-3">Provider</th>
                  <th scope="col" className="p-3">Subject</th>
                  <th scope="col" className="p-3">Status</th>
                  <th scope="col" className="p-3">Time</th>
                </AdminTableHead>
                <tbody className="divide-y divide-slate-100">
                  {matching.map((record) => (
                    <tr key={record.id}>
                      <td className="p-3">{channels.find(([value]) => value === record.channel)?.[1] ?? record.channel}</td>
                      <td className="p-3">{record.provider}</td>
                      <td className="min-w-48 p-3 font-medium">{record.subject}</td>
                      <td className="p-3"><StatusPill status={record.status} /></td>
                      <td className="whitespace-nowrap p-3 text-slate-600">{formatDateTime(record.created_at)}</td>
                    </tr>
                  ))}
                  {matching.length === 0 && (
                    <tr><td colSpan={5} className="p-4 text-slate-600">
                      {records.length ? 'No attempts match these filters.' : 'No delivery attempts recorded.'}
                    </td></tr>
                  )}
                </tbody>
              </table>
            </AdminTableShell>
          </>
        );
      }}
    </AdminReadPanel>
  );
}
