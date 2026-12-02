'use client';

import React, { useEffect, useState } from 'react';

interface SecurityIncident {
  id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'in_progress' | 'resolved' | 'closed' | 'escalated';
  reported_by: string | null;
  assigned_to: string | null;
  created_at: string;
  resolved_at: string | null;
}

export function SecurityIncidents() {
  const [incidents, setIncidents] = useState<SecurityIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [newIncident, setNewIncident] = useState({
    title: '',
    description: '',
    priority: 'medium' as 'low' | 'medium' | 'high' | 'critical',
  });

  useEffect(() => {
    fetch('/api/v1/private/security/incidents?limit=50')
      .then((res) => res.json())
      .then((data: any) => {
        setIncidents(data.incidents || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const priorityColors: Record<string, string> = {
    critical: 'bg-red-100 text-red-700',
    high: 'bg-orange-100 text-orange-700',
    medium: 'bg-yellow-100 text-yellow-700',
    low: 'bg-green-100 text-green-700',
  };

  const statusColors: Record<string, string> = {
    open: 'bg-blue-100 text-blue-700',
    in_progress: 'bg-purple-100 text-purple-700',
    resolved: 'bg-green-100 text-green-700',
    closed: 'bg-gray-100 text-gray-700',
    escalated: 'bg-red-100 text-red-700',
  };

  const createIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/private/security/incidents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newIncident),
      });
      if (res.ok) {
        const added = await res.json();
        setIncidents([added, ...incidents]);
        setNewIncident({ title: '', description: '', priority: 'medium' });
      }
    } catch {
      // Error handling
    }
  };

  if (loading) return (
    <div className="bg-white p-6 rounded-lg shadow border animate-pulse">
      <h3 className="font-semibold text-gray-900 mb-4">Security Incidents</h3>
      <div className="space-y-3">
        <div className="h-10 bg-gray-200 rounded w-full" />
      </div>
    </div>
  );

  return (
    <div className="bg-white p-6 rounded-lg shadow border">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="font-semibold text-gray-900">Security Incidents</h3>
          <p className="text-sm text-gray-500">{incidents.length} active incidents</p>
        </div>
      </div>

      <form onSubmit={createIncident} className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <input
          name="title"
          placeholder="Incident title"
          value={newIncident.title}
          onChange={(e) => setNewIncident({ ...newIncident, title: e.target.value })}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
        <input
          name="description"
          placeholder="Description"
          value={newIncident.description}
          onChange={(e) => setNewIncident({ ...newIncident, description: e.target.value })}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
        <select
          name="priority"
          value={newIncident.priority}
          onChange={(e) => setNewIncident({ ...newIncident, priority: e.target.value as any })}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
        <button
          type="submit"
          disabled={!newIncident.title || !newIncident.description}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium disabled:opacity-50 hover:bg-blue-700 transition-colors"
        >
          Create Incident
        </button>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Title</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Priority</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Status</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Reported By</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {incidents.map((inc) => (
              <tr key={inc.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 text-gray-800 font-medium">
                  {inc.title}
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${priorityColors[inc.priority]}`}>
                    {inc.priority}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusColors[inc.status]}`}>
                    {inc.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {inc.reported_by || 'System'}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {new Date(inc.created_at).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {incidents.length === 0 && !loading && (
        <div className="p-8 text-center text-gray-500">
          No security incidents
        </div>
      )}
    </div>
  );
}