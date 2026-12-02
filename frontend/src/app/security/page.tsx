import React, { Suspense } from 'react';

const SecurityDashboard = React.lazy(() => import('./components/SecurityDashboard').then(m => ({ default: m.SecurityDashboard })));
const SecurityEvents = React.lazy(() => import('./components/SecurityEvents').then(m => ({ default: m.SecurityEvents })));
const ThreatIntel = React.lazy(() => import('./components/ThreatIntel').then(m => ({ default: m.ThreatIntel })));
const SecurityIncidents = React.lazy(() => import('./components/SecurityIncidents').then(m => ({ default: m.SecurityIncidents })));
const ComplianceAudit = React.lazy(() => import('./components/ComplianceAudit').then(m => ({ default: m.ComplianceAudit })));

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Security Center</h1>
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6 mb-8">
        <Suspense fallback={<div className="bg-white p-6 rounded-lg shadow border">Loading...</div>}>
          <SecurityDashboard />
        </Suspense>
        <Suspense fallback={<div className="bg-white p-6 rounded-lg shadow border">Loading...</div>}>
          <SecurityEvents />
        </Suspense>
        <Suspense fallback={<div className="bg-white p-6 rounded-lg shadow border">Loading...</div>}>
          <ThreatIntel />
        </Suspense>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Suspense fallback={<div className="bg-white p-6 rounded-lg shadow border">Loading...</div>}>
          <SecurityIncidents />
        </Suspense>
        <Suspense fallback={<div className="bg-white p-6 rounded-lg shadow border">Loading...</div>}>
          <ComplianceAudit />
        </Suspense>
      </div>
    </div>
  );
}