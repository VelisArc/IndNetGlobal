import { Award, Building2, CheckCircle, Factory, Handshake, Search, Shield, Users } from '@/components/icons/lucide-fallback';
import type { Metadata } from 'next';
import { SolutionPage } from '@/components/solution-page';

export const metadata: Metadata = {
  title: 'Supplier Network - Find Verified B2B Suppliers',
  description:
    'Discover verified B2B suppliers, evaluate capabilities, certifications, and trust signals. Connect directly with manufacturers and distributors worldwide.',
  alternates: { canonical: '/supplier-network' },
  openGraph: {
    title: 'Supplier Network - IndNetGlobal',
    description: 'Find and connect with verified B2B suppliers across industries.',
    url: '/supplier-network',
    type: 'website',
  },
};

export default function SupplierNetworkPage() {
  return (
    <SolutionPage
      eyebrow="Supplier Network"
      title="Find, verify, shortlist and collaborate with suppliers without middlemen"
      description="The supplier network combines verified public profiles, direct inquiries, certifications, capabilities and private supplier relationship management."
      primaryHref="/search"
      primaryLabel="Browse Network"
      secondaryHref="/register"
      secondaryLabel="List Company"
      stats={[
        { value: 'Verified', label: 'Supplier profiles' },
        { value: 'Direct', label: 'Inquiry flow' },
        { value: 'Trust', label: 'Verification layer' },
        { value: 'Private', label: 'Supplier notes' },
      ]}
      modules={[
        { icon: Search, title: 'Smart Discovery', description: 'Find suppliers by category, certification, geography, capability and profile signals.' },
        { icon: Shield, title: 'Verification Signals', description: 'Show business verification, documents, certifications, trust score and review history.' },
        { icon: Factory, title: 'Capability Profiles', description: 'Understand production capacity, product specialization, equipment and services.' },
        { icon: Handshake, title: 'Direct Inquiry', description: 'Connect buyers and suppliers without commission-heavy transaction layers.' },
        { icon: Users, title: 'Relationship Workspace', description: 'Track preferred suppliers, notes, quotes, approvals and private performance data.' },
        { icon: Award, title: 'Certification Tracking', description: 'Maintain and review compliance, quality and export-readiness documentation.' },
      ]}
      workflow={[
        { label: '01', title: 'Discover', description: 'Search public verified profiles across products, categories and geographies.' },
        { label: '02', title: 'Validate', description: 'Review trust score, certifications, contacts, address and capability signals.' },
        { label: '03', title: 'Inquire', description: 'Send product, quote or partnership requests directly to suppliers.' },
        { label: '04', title: 'Manage', description: 'Bring the relationship into private procurement and performance tracking.' },
      ]}
      previewTitle="Supplier shortlist"
      previewRows={[
        { label: 'Verified manufacturer', value: 'Certification and capability reviewed', status: 'Preferred' },
        { label: 'Regional production partner', value: 'Location, capacity, and category fit', status: 'Compare' },
        { label: 'Export-ready supplier', value: 'Trade documents and profile checks', status: 'Verified' },
      ]}
    />
  );
}
