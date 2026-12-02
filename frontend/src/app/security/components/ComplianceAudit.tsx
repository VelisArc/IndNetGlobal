'use client';

import React, { useEffect, useState } from 'react';

interface ComplianceAudit {
  id: string;
  audit_type: string;
  related_entity_id: string;
  action_performed: string;
  compliance_standard: string;
  is_compliant: boolean;
  performed_by: string | null;
  compliance_verified_at: string | null;
  created_at: string;
}

export function ComplianceAudit() {
  const [audits, setAudits] = useState<ComplianceAudit[]>([]);
  const [loading, setLoading] = useState(true);
  const [newAudit, setNewAudit] = useState({
    audit_type: '',
    related_entity_id: '',
    action_performed: '',
    compliance_standard: 'GDPR',
    is_compliant: true,
  });

  useEffect(() => {
    fetch('/api/v1/private/security/compliance/audit?limit=50')
      .then((res) => res.json())
      .then((data: any) => {
        setAudits(data || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const createAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/private/security/compliance/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAudit),
      });
      if (res.ok) {
        const added = await res.json();
        setAudits([added, ...audits]);
        setNewAudit({ audit_type: '', related_entity_id: '', action_performed: '', compliance_standard: 'GDPR', is_compliant: true });
      }
    } catch {
      // Error handling
    }
  };

  const standards = ['GDPR', 'SOX', 'HIPAA', 'NIST', 'ISO27001', 'PCI-DSS'];

  if (loading) return (
    <div className="bg-white p-6 rounded-lg shadow border animate-pulse">
      <h3 className="font-semibold text-gray-900 mb-4">Compliance Audits</h3>
      <div className="space-y-3">
        <div className="h-10 bg-gray-200 rounded w-full" />
    </div>
  );

  return (
    <div className="bg-white p-6 rounded-lg shadow border">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="font-semibold text-gray-900">Compliance Audits</h3>
          <p className="text-sm text-gray-500">{audits.length} audit records</p>
        </div>
      </div>

      <form onSubmit={createAudit} className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <input
          name="audit_type"
          placeholder="Audit type"
          value={newAudit.audit_type}
          onChange={(e) => setNewAudit({ ...newAudit, audit_type: e.target.value })}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
        <input
          name="related_entity_id"
          placeholder="Entity ID"
          value={newAudit.related_entity_id}
          onChange={(e) => setNewAudit({ ...newAudit, related_entity_id: e.target.value })}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
        <input
          name="action_performed"
          placeholder="Action performed"
          value={newAudit.action_performed}
          onChange={(e) => setNewAudit({ ...newAudit, action_performed: e.target.value })}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
        <select
          name="compliance_standard"
          value={newAudit.compliance_standard}
          onChange={(e) => setNewAudit({ ...newAudit, compliance_standard: e.target.value })}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        >
          {standards.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

      <div className="mb-4 flex items-center justify-between">
        <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-700">
          <input
            type="checkbox"
            checked={newAudit.is_compliant}
            onChange={(e) => setNewAudit({ ...newAudit, is_compliant: e.target.checked })}
            className="rounded text-blue-600 focus:ring-blue-500"
          />
          Compliant
        </label>
        <button
          type="submit"
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          Record Audit
        </button>
      </div>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Audit Type</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Standard</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Action</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Compliant</th>
              <th className="px-4 py-3 font-medium text-gray-600 border-b">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {audits.map((audit) => (
              <tr key={audit.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 text-gray-800 font-medium">
                  {audit.audit_type}
                </td>
                <td className="px-4 py-3 text-gray-700">
                  {audit.compliance_standard}
                </td>
                <td className="px-4 py-3 text-gray-700 truncate">
                  {audit.action_performed}
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                    audit.is_compliant ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-red-100 text-red-700 border border-red-200'
                  }`}>
                    {audit.is_compliant ? 'Compliant' : 'Non-Compliant'}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {new Date(audit.created_at).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {audits.length === 0 && !loading && (
        <div className="p-8 text-center text-gray-500">
          No compliance audit records
        </div>
      )}
    </div>
    </div>
  );
}