import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'B2B Categories — Industrial Suppliers and Products',
  description:
    'Browse every B2B category on IndNetGlobal: agriculture, automotive, chemicals, electronics, industrial machinery, packaging, textiles and more. Find verified suppliers and request quotes.',
  alternates: { canonical: '/categories' },
  openGraph: {
    title: 'B2B Categories — Industrial Suppliers and Products | IndNetGlobal',
    description:
      'Browse industrial and commercial categories, discover verified suppliers and source products across India and global markets.',
    url: '/categories',
    type: 'website',
  },
};

export default function CategoriesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
