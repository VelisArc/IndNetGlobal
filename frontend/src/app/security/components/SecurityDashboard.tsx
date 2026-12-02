'use client';

import React, { useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';

interface SecurityMetrics {
  total_events: number;
  events_by_severity: Record<string, number>;
  events_by_type: Record<string, number>;
  unresolved_high_critical: number;
  average_resolution_time_hours: number;
  top_ips_by_event_count: Array<{ ip: string; count: number }>;
  threat_hits: number;
  compliance_violations: number;
}

export function SecurityDashboard() {
  const [metrics, setMetrics] = useState<SecurityMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGet<SecurityMetrics>('/private/security/dashboard/metrics')
      .then((data) => {
        setMetrics(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="bg-white p-6 rounded-lg shadow border animate-pulse">
      <h3 className="font-semibold text-gray-900 mb-4">Security Overview</h3>
      <div className="space-y-3">
        <div className="h-12 bg-gray-200 rounded w-full" />
        <div className="h-10 bg-gray-200 rounded w-3/4" />
        <div className="h-10 bg-gray-200 rounded w-1/2" />
      </div>
    </div>
  );

  const severityColors: Record<string, string> = {
    critical: 'bg-red-500',
    high: 'bg-orange-500',
    medium: 'bg-yellow-500',
    low: 'bg-green-500',
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow border">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="font-semibold text-gray-900">Security Overview</h3>
          <p className="text-sm text-gray-500">Last 30 days</p>
        </div>
        <button className="text-sm text-blue-600 hover:text-blue-700 font-medium">
          View all security events
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
          <p className="text-xs font-medium text-blue-600 mb-1">Total Events</p>
          <p className="text-2xl font-bold text-gray-900">{metrics?.total_events || 0}</p>
        </div>
        <div className="bg-red-50 p-4 rounded-lg border border-red-100">
          <p className="text-xs font-medium text-red-600 mb-1">Unresolved High/Critical</p>
          <p className="text-2xl font-bold text-gray-900">{metrics?.unresolved_high_critical || 0}</p>
        </div>
        <div className="bg-orange-50 p-4 rounded-lg border border-orange-100">
          <p className="text-xs font-medium text-orange-600 mb-1">Threat Hits</p>
          <p className="text-2xl font-bold text-gray-900">{metrics?.threat_hits || 0}</p>
        </div>
        <div className="bg-purple-50 p-4 rounded-lg border border-purple-100">
          <p className="text-xs font-medium text-purple-600 mb-1">Compliance Violations</p>
          <p className="text-2xl font-bold text-gray-900">{metrics?.compliance_violations || 0}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-gray-50 p-4 rounded-lg border">
          <h4 className="font-medium text-gray-900 mb-3">Events by Severity</h4>
          <div className="space-y-3">
            {Object.entries(metrics?.events_by_severity || {}).map(([severity, count]) => (
              <div key={severity} className="flex items-center justify-between">
                <span className="text-sm text-gray-600 capitalize">{severity}</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-gray-800">{count}</span>
                  <div className={`h-3 w-full rounded-full ${severityColors[severity] || 'bg-gray-500'}`}>
                    <div className={`h-full rounded-full bg-white opacity-30`} style={{ width: '100%' }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-gray-50 p-4 rounded-lg border">
          <h4 className="font-medium text-gray-900 mb-3">Top IPs by Event Count</h4>
          <div className="space-y-3">
            {(metrics?.top_ips_by_event_count || []).slice(0, 5).map((item, idx) => (
              <div key={item.ip} className="flex items-center justify-between text-sm">
                <span className="text-gray-600 truncate max-w-[120px]">{item.ip}</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-gray-800">{item.count}</span>
                  <div className="h-2 w-24 rounded-full bg-gray-200">
                    <div className={`h-full rounded-full bg-blue-600`} style={{ width: '100%' }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}