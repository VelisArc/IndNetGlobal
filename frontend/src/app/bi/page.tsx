import { Suspense, lazy } from 'react';

const BIDashboardList = lazy(() => import('./components/BIDashboardList').then(m => ({ default: m.BIDashboardList })));
const BIWidgetBuilder = lazy(() => import('./components/BIWidgetBuilder').then(m => ({ default: m.BIWidgetBuilder })));
const BIAnalytics = lazy(() => import('./components/BIAnalytics').then(m => ({ default: m.BIAnalytics })));

export default function BIPage() {
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Business Intelligence</h1>
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6 mb-8">
        <Suspense fallback={<div className="bg-white p-6 rounded-lg shadow border">Loading...</div>}>
          <BIDashboardList />
        </Suspense>
        <Suspense fallback={<div className="bg-white p-6 rounded-lg shadow border">Loading...</div>}>
          <BIWidgetBuilder />
        </Suspense>
        <Suspense fallback={<div className="bg-white p-6 rounded-lg shadow border">Loading...</div>}>
          <BIAnalytics />
        </Suspense>
      </div>
    </div>
  );
}