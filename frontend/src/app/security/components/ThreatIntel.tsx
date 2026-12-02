'use client';

import React, { useEffect, useState } from 'react';

interface ThreatIndicator {
  id: string;
  type: string;
  value: string;
  description: string | null;
  is_active: boolean;
  added_by: string | null;
  created_at: string;
}

export function ThreatIntel() {
  const [indicators, setIndicators] = useState<ThreatIndicator[]>([]);
  const [loading, setLoading] = useState(true);
  const [newIndicator, setNewIndicator] = useState({
    type: '',
    value: '',
    description: '',
  });

  useEffect(() => {
    fetch('/api/v1/private/security/threat-indicators')
      .then((res) => res.json())
      .then((data: ThreatIndicator[]) => {
        setIndicators(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const addIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/private/security/threat-indicators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newIndicator),
      });
      if (res.ok) {
        const added = await res.json();
        setIndicators([added, ...indicators]);
        setNewIndicator({ type: '', value: '', description: '' });
      }
    } catch {
      // Error handling
    }
  };

  const typeLabels: Record<string, string> = {
    ip: 'IP Address',
    email: 'Email',
    domain: 'Domain',
    hash: 'File Hash',
    url: 'URL',
  };

  if (loading) return (
    <div className="bg-white p-6 rounded-lg shadow border animate-pulse">
      <h3 className="font-semibold text-gray-900 mb-4">Threat Intelligence</h3>
      <div className="space-y-3">
        <div className="h-10 bg-gray-200 rounded w-full" />
      </div>
    </div>
  );

  return (
    <div className="bg-white p-6 rounded-lg shadow border">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="font-semibold text-gray-900">Threat Intelligence</h3>
          <p className="text-sm text-gray-500">{indicators.length} active indicators</p>
        </div>
      </div>

      <form onSubmit={addIndicator} className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200 grid grid-cols-1 md:grid-cols-4 gap-4">
        <select
          name="type"
          value={newIndicator.type}
          onChange={(e) => setNewIndicator({ ...newIndicator, type: e.target.value })}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="">Indicator Type</option>
          <option value="ip">IP Address</option>
          <option value="email">Email</option>
          <option value="domain">Domain</option>
          <option value="hash">File Hash</option>
          <option value="url">URL</option>
        </select>
        <input
          name="value"
          placeholder="Indicator value"
          value={newIndicator.value}
          onChange={(e) => setNewIndicator({ ...newIndicator, value: e.target.value })}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
        <input
          name="description"
          placeholder="Description"
          value={newIndicator.description}
          onChange={(e) => setNewIndicator({ ...newIndicator, description: e.target.value })}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
        <button
          type="submit"
          disabled={!newIndicator.type || !newIndicator.value}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium disabled:opacity-50 hover:bg-blue-700 transition-colors"
        >
          Add Indicator
        </button>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Type</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Value</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Description</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Status</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Added</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {indicators.map((ind) => (
              <tr key={ind.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 text-gray-800 font-medium">
                  {typeLabels[ind.type] || ind.type}
                </td>
                <td className="px-4 py-3 text-gray-700 truncate max-w-xs">
                  {ind.value}
                </td>
                <td className="px-4 py-3 text-gray-600 truncate">
                  {ind.description || '-'}
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                    ind.is_active ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-gray-100 text-gray-700 border border-gray-200'
                  }`}>
                    {ind.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {new Date(ind.created_at).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {indicators.length === 0 && !loading && (
        <div className="p-8 text-center text-gray-500">
          No threat indicators configured
        </div>
      )}
    </div>
  );
}