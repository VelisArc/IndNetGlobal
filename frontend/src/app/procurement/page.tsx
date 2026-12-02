import { BarChart3, CheckCircle, FileText, Package, Shield, Truck } from '@/components/icons/lucide-fallback';
import type { Metadata } from 'next';
import { SolutionPage } from '@/components/solution-page';

export const metadata: Metadata = {
  title: 'Procurement OS - BOM, Quotes, Orders & Approvals',
  description:
    'Run BOM management, product inquiries, supplier quotes, purchase orders, and approval workflows in one secure B2B procurement workspace.',
  alternates: { canonical: '/procurement' },
  openGraph: {
    title: 'Procurement OS - IndNetGlobal',
    description: 'Complete B2B procurement operating system for sourcing teams.',
    url: '/procurement',
    type: 'website',
  },
};

export default function ProcurementPage() {
  return (
    <SolutionPage
      eyebrow="Private Procurement OS"
      title="Run BOM, inquiry, quote, approval and order workflows in one premium workspace"
      description="IndNetGlobal keeps public supplier discovery separate from your confidential company graph, then connects the two only when your team invites suppliers, requests quotes or creates orders."
      primaryHref="/workspace/products"
      primaryLabel="Open BOM Workspace"
      secondaryHref="/search"
      secondaryLabel="Find Suppliers"
      stats={[
        { value: '6', label: 'Core workflows' },
        { value: 'Private', label: 'Company graph' },
        { value: 'Live', label: 'Approval tracking' },
        { value: 'Audit', label: 'Full history' },
      ]}
      modules={[
        { icon: Package, title: 'Blueprints and BOMs', description: 'Build product structures, critical components, target costs, and sourcing graphs.' },
        { icon: FileText, title: 'Product Inquiry Workflow', description: 'Send sourcing requests, receive seller quote proposals, compare responses, and track deadlines.' },
        { icon: CheckCircle, title: 'Approvals', description: 'Route quote, purchase, and document decisions through policy-aware approval steps.' },
        { icon: Truck, title: 'Purchase Orders', description: 'Convert approved sourcing into orders, deliveries, shipment states, and supplier follow-ups.' },
        { icon: Shield, title: 'Data Isolation', description: 'Public profiles never expose private BOMs, budgets, notes, documents or supplier scores.' },
        { icon: BarChart3, title: 'Procurement Analytics', description: 'Track spend, supplier reliability, quote velocity, approval rates and lead times.' },
      ]}
      workflow={[
        { label: '01', title: 'Model Product', description: 'Create blueprint and BOM rows with target cost, quantity and criticality.' },
        { label: '02', title: 'Source Suppliers', description: 'Invite verified suppliers from marketplace into private sourcing requests.' },
        { label: '03', title: 'Compare Quotes', description: 'Review landed price, lead time, MOQ and certification fit in one view.' },
        { label: '04', title: 'Approve and Order', description: 'Move approved quote lines into purchase orders and inventory tracking.' },
      ]}
      previewTitle="Procurement control center"
      previewRows={[
        { label: 'BOM: Switchgear Alpha', value: '42 components, 12 critical', status: 'In review' },
        { label: 'Inquiry: Copper busbar', value: '8 connected suppliers', status: 'Open' },
        { label: 'PO-2026-014', value: 'Expected in 12 days', status: 'Live' },
      ]}
    />
  );
}
