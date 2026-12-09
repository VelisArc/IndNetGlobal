'use client';

import { AdminReadPanel } from '@/components/admin/admin-read-panel';
import { AdminTableHead, AdminTableShell, formatDateTime } from '@/components/admin/admin-ui';

type SecuritySummary = {
  rate_limit_hits: number;
  failed_authentication_attempts: number;
  abuse_flags_triggered: number;
  active_ip_blocks: number;
  recent_security_events: { id: string; action: string; created_at: string }[];
  note?: string;
};

export default function SecurityEventsPage() {
  return (
    <AdminReadPanel<SecuritySummary>
      title="Security events"
      description="Authentication failures, abuse reports and rate limiting over the last 24 hours."
      endpoint="/private/admin/monitoring/abuse-summary"
    >
      {(summary) => (
        <>
          <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              ['Rate-limit hits', summary.rate_limit_hits],
              ['Failed sign-ins', summary.failed_authentication_attempts],
              ['Abuse flags', summary.abuse_flags_triggered],
              ['Active IP blocks', summary.active_ip_blocks],
            ].map(([label, value]) => (
              <div key={label} className="border border-slate-200 bg-white p-4">
                <dt className="text-sm text-slate-600">{label}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">{value}</dd>
              </div>
            ))}
          </dl>
          {summary.note && <p className="text-sm text-slate-600">{summary.note}</p>}
          <AdminTableShell>
            <table className="w-full text-left text-sm">
              <caption className="p-3 text-left font-semibold">Recent security events</caption>
              <AdminTableHead>
                <th scope="col" className="p-3">Event</th>
                <th scope="col" className="p-3">Time</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {summary.recent_security_events.map((event) => (
                  <tr key={event.id}>
                    <td className="p-3 font-medium">{event.action}</td>
                    <td className="whitespace-nowrap p-3 text-slate-600">{formatDateTime(event.created_at)}</td>
                  </tr>
                ))}
                {summary.recent_security_events.length === 0 && (
                  <tr><td colSpan={2} className="p-4 text-slate-600">No recent security events.</td></tr>
                )}
              </tbody>
            </table>
          </AdminTableShell>
        </>
      )}
    </AdminReadPanel>
  );
}
