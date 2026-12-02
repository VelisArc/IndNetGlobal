'use client';

import React, { useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';

interface SecurityEvent {
  id: string;
  event_type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  ip_address: string | null;
  user_agent: string | null;
  is_resolved: boolean;
  requires_attention: boolean;
  is_escalated: boolean;
  created_at: string;
}

export function SecurityEvents() {
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    apiGet<{ events?: SecurityEvent[] }>('/private/security/events/enhanced?limit=50')
      .then((data) => {
        setEvents(data?.events || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const filtered = events.filter((e) => {
    const matchesFilter =
      filter === 'all' ||
      e.severity === filter ||
      (filter === 'unresolved' && !e.is_resolved) ||
      (filter === 'escalated' && e.is_escalated) ||
      (filter === 'attention' && e.requires_attention);
    const matchesSearch =
      e.description.toLowerCase().includes(search.toLowerCase()) ||
      e.event_type.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const severityColors: Record<string, string> = {
    critical: 'bg-red-100 text-red-700',
    high: 'bg-orange-100 text-orange-700',
    medium: 'bg-yellow-100 text-yellow-700',
    low: 'bg-green-100 text-green-700',
  };

  if (loading) return (
    <div className="bg-white p-6 rounded-lg shadow border animate-pulse">
      <h3 className="font-semibold text-gray-900 mb-4">Security Events</h3>
      <div className="space-y-3">
        <div className="h-10 bg-gray-200 rounded w-full" />
        <div className="h-10 bg-gray-200 rounded w-3/4" />
      </div>
    </div>
  );

  return (
    <div className="bg-white p-6 rounded-lg shadow border">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="font-semibold text-gray-900">Security Events</h3>
          <p className="text-sm text-gray-500">{events.length} total events</p>
        </div>
        <div className="relative">
          <input
            type="text"
            placeholder="Search events..."
            className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-64"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="flex gap-2 mb-4">
        {([['all', 'All'], ['unresolved', 'Unresolved'], ['escalated', 'Escalated'], ['attention', 'Needs Attention'], ['critical', 'Critical'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 rounded-md text-sm font-medium border transition-all ${
              filter === key
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Type</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Severity</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Description</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">IP Address</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Status</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filtered.slice(0, 20).map((event) => (
              <tr key={event.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 text-gray-800 font-medium">
                  {event.event_type.split('.').pop() || event.event_type}
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${severityColors[event.severity]}`}>
                    {event.severity}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-700 truncate max-w-xs">
                  {event.description}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {event.ip_address || 'N/A'}
                </td>
                <td className="px-4 py-3">
                  {event.is_escalated ? (
                    <span className="px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700 border border-red-200">
                      Escalated
                    </span>
                  ) : event.is_resolved ? (
                    <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700 border border-green-200">
                      Resolved
                    </span>
                  ) : event.requires_attention ? (
                    <span className="px-2 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700 border border-amber-200">
                      Attention
                    </span>
                  ) : (
                    <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200">
                      Open
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {new Date(event.created_at).toLocaleString()}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-gray-500">
                  No events found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > 20 && (
        <div className="mt-4 text-sm text-gray-500">
          Showing 20 of {filtered.length} events
        </div>
      )}
    </div>
  );
}