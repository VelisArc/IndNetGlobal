import { Building2, Compass, Factory, LandPlot, Map, MapPin, Route, Users } from 'lucide-react';
import type { Metadata } from 'next';
import { SolutionPage } from '@/components/solution-page';
import { PublicGeoDirectory } from '@/components/geo-listing-directory';

export const metadata: Metadata = {
  title: 'Geo Commerce - Industrial Clusters & Supplier Locations',
  description:
    'Map industrial clusters, supplier locations, warehouses, and trade corridors. Discover geo-commerce opportunities and regional supply chain networks.',
  alternates: { canonical: '/geo-commerce' },
  openGraph: {
    title: 'Geo Commerce - IndNetGlobal',
    description: 'Map industrial areas, supplier clusters, and trade opportunities by geography.',
    url: '/geo-commerce',
    type: 'website',
  },
};

export default function GeoCommercePage() {
  return (
    <SolutionPage
      eyebrow="Geo Commerce"
      title="Discover land, industrial areas, supplier clusters and local leads by geography"
      description="Geo commerce connects business locations, industrial estates, supplier footprints and land listings into a structured discovery layer for India-first B2B expansion."
      primaryHref="/workspace/geo"
      primaryLabel="Open Geo Workspace"
      secondaryHref="/contact"
      secondaryLabel="List a Location"
      stats={[
        { value: 'Zone', label: 'Area hierarchy' },
        { value: 'Lead', label: 'Direct contact' },
        { value: 'Cluster', label: 'Supplier density' },
        { value: 'Map', label: 'Location context' },
      ]}
      modules={[
        { icon: LandPlot, title: 'Land and Area Listings', description: 'Structure industrial land, warehouses, plots and business parks with direct lead workflows.' },
        { icon: Map, title: 'Hierarchy Browser', description: 'Browse country, state, district, city, industrial cluster and property levels.' },
        { icon: Factory, title: 'Supplier Footprints', description: 'Understand where suppliers manufacture, store and service customers.' },
        { icon: Compass, title: 'Location Intelligence', description: 'Compare logistics access, cluster density, demand corridors and risk signals.' },
        { icon: Users, title: 'Local Lead Routing', description: 'Capture buyer, tenant, distributor and supplier interest by listing or region.' },
        { icon: Route, title: 'Trade Corridors', description: 'Plan sourcing and distribution around ports, highways, warehouses and production hubs.' },
      ]}
      workflow={[
        { label: '01', title: 'Browse Geography', description: 'Start by state, city, industrial park, cluster or listing type.' },
        { label: '02', title: 'Inspect Context', description: 'Review suppliers, leads, logistics, documents and area metadata.' },
        { label: '03', title: 'Capture Lead', description: 'Send direct inquiry for property, supplier, distributor or area support.' },
        { label: '04', title: 'Move to Workspace', description: 'Track location leads, follow-ups and related documents privately.' },
      ]}
      previewTitle="Location discovery"
      previewRows={[
        { label: 'Location listings', value: 'Browse active properties', status: 'Search' },
        { label: 'Direct enquiries', value: 'Contact listing owners', status: 'Enquire' },
        { label: 'Workspace review', value: 'Qualify and assign leads', status: 'Manage' },
      ]}
    >
      <PublicGeoDirectory />
    </SolutionPage>
  );
}
