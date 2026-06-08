import { Building2, Compass, Factory, LandPlot, Map, MapPin, Route, Users } from 'lucide-react';
import type { Metadata } from 'next';
import { OpenLayersMap } from '@/components/openlayers-map';
import { SolutionPage } from '@/components/solution-page';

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

const geoPreviewLocations = [
  { id: 'pune-belt', title: 'Pune Industrial Belt', type: 'Supplier Cluster', region: 'Maharashtra', size: '84 suppliers', leads: 12, status: 'Hot', coordinates: [73.8567, 18.5204] as [number, number] },
  { id: 'bhiwandi-warehouse', title: 'Bhiwandi Warehouse Lead', type: 'Warehouse', region: 'Maharashtra', size: '25,000 sq ft', leads: 18, status: 'New', coordinates: [73.0667, 19.2813] as [number, number] },
  { id: 'rajkot-tools', title: 'Rajkot Machine Tools', type: 'Supplier Cluster', region: 'Gujarat', size: '42 suppliers', leads: 32, status: 'Mapped', coordinates: [70.8022, 22.3039] as [number, number] },
];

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
      previewTitle="Geo expansion board"
      previewRows={[
        { label: 'Pune Industrial Belt', value: '84 suppliers, 12 listings', status: 'Hot' },
        { label: 'Warehouse lead', value: 'Bhiwandi, 25k sq ft', status: 'New' },
        { label: 'Supplier cluster', value: 'Rajkot machine tools', status: 'Mapped' },
      ]}
      previewSlot={(
        <OpenLayersMap
          locations={geoPreviewLocations}
          heightClassName="h-[24rem]"
          showCorridor
        />
      )}
    />
  );
}
