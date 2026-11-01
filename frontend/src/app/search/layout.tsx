import type { Metadata } from 'next';

const TITLE = 'Search Verified Suppliers & B2B Products';
const DESCRIPTION =
  'Search IndNetGlobal for verified B2B suppliers, manufacturers, exporters, and products. Filter by category, country, price, and supplier rating to source faster.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: '/search',
  },
  openGraph: {
    title: `${TITLE} | IndNetGlobal`,
    description: DESCRIPTION,
    url: '/search',
    images: [
      {
        url: '/og-image.png',
        alt: 'Search IndNetGlobal suppliers and products',
      },
    ],
  },
  twitter: {
    title: `${TITLE} | IndNetGlobal`,
    description: DESCRIPTION,
    images: ['/og-image.png'],
  },
};

export default function SearchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
