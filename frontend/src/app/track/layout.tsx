import type { Metadata } from 'next';

export const metadata: Metadata = {
  // The root layout applies the "| IndNetGlobal" template, so keep this bare.
  title: 'Track Shipment',
  description:
    'Track an IndNetGlobal shipment by tracking number. See carrier milestones, customs clearance, estimated delivery and delivery confirmation.',
  alternates: { canonical: '/track' },
  openGraph: {
    title: 'Track Shipment | IndNetGlobal',
    description:
      'Follow your B2B shipment from pickup to delivery with live carrier milestones.',
    url: '/track',
    type: 'website',
  },
};

export default function TrackLayout({ children }: { children: React.ReactNode }) {
  return children;
}
