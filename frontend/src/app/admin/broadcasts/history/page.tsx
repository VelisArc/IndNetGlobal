'use client';

import Link from 'next/link';
import { AdminReadPanel } from '@/components/admin/admin-read-panel';
import { AdminTableHead, AdminTableShell, StatusPill, ToneChip, formatDate } from '@/components/admin/admin-ui';

interface BroadcastRecord {
  id: string;
  title: string;
  message: string;
  priority: string;
  audience: string;
  channel: string;
  author_name?: string;
  recipient_count: number;
  created_at: string;
}

const audienceLabel = (audience?: string | null) =>
  ({
    all: 'All organizations',
    buyers: 'Buyers only',
    suppliers: 'Suppliers & manufacturers',
    verified: 'Verified organizations',
    custom: 'Selected recipients',
  })[String(audience || 'all')] || String(audience || 'all').replaceAll('_', ' ');

export default function BroadcastHistoryPage() {
  return (
    <AdminReadPanel<BroadcastRecord[]>
      title="Broadcast history"
      description="Review dispatched platform alerts, their channels and recipient counts."
      endpoint="/private/admin/broadcasts"
    >
      {(broadcasts) => (
        <>
          <Link href="/admin/broadcasts" className="inline-block text-sm font-semibold text-blue-800 hover:underline">
            Compose broadcast
          </Link>
          {broadcasts.length ? (
            <AdminTableShell>
              <table className="w-full text-left text-xs">
                <AdminTableHead>
                  <th className="p-3 pl-4">Subject &amp; message</th>
                  <th className="p-3">Audience</th>
                  <th className="p-3">Priority</th>
                  <th className="p-3">Channel</th>
                  <th className="p-3">Recipients</th>
                  <th className="p-3">Author</th>
                  <th className="p-3 pr-4 text-right">Dispatched</th>
                </AdminTableHead>
                <tbody className="divide-y divide-slate-100">
                  {broadcasts.map((broadcast) => (
                    <tr key={broadcast.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="max-w-sm p-3 pl-4">
                        <p className="font-bold text-slate-900">{broadcast.title}</p>
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                          {broadcast.message}
                        </p>
                      </td>
                      <td className="p-3">
                        <ToneChip tone={broadcast.audience === 'custom' ? 'violet' : 'blue'}>
                          {audienceLabel(broadcast.audience)}
                        </ToneChip>
                      </td>
                      <td className="p-3">
                        <StatusPill status={broadcast.priority} />
                      </td>
                      <td className="p-3 font-medium capitalize text-slate-600">
                        {broadcast.channel.replace('_', ' ')}
                      </td>
                      <td className="p-3 font-semibold tabular-nums text-slate-800">
                        {broadcast.recipient_count}
                      </td>
                      <td className="p-3 text-slate-600">
                        {broadcast.author_name || 'Admin'}
                      </td>
                      <td className="p-3 pr-4 text-right tabular-nums text-slate-500">
                        {formatDate(broadcast.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </AdminTableShell>
          ) : (
            <p className="border border-slate-200 bg-white p-4 text-sm text-slate-600">No broadcasts dispatched yet.</p>
          )}
        </>
      )}
    </AdminReadPanel>
  );
}
