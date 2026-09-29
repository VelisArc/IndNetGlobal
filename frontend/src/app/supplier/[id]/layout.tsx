import type { Metadata } from 'next';
import { apiGet } from '@/lib/api';
import { getFullImageUrl } from '@/lib/utils';
import type { CompanyProfile } from '@/lib/types';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  try {
    const { id } = await params;
    // Server-side fetch to populate metadata
    const supplier = await apiGet<CompanyProfile>(`/public-profile/companies/${id}`);

    if (!supplier) {
      return {
        title: 'Supplier Not Found',
      };
    }

    const title = `${supplier.company_name} | Verified B2B Supplier | IndNetGlobal`;
    const description = supplier.description || `Connect with ${supplier.company_name}, a verified B2B supplier on IndNetGlobal. Explore products, request quotes, and build your supply chain.`;

    const ogImage = supplier.logo_url
      ? getFullImageUrl(supplier.logo_url)
      : '/og-image.png';

    return {
      title,
      description,
      alternates: {
        canonical: `/supplier/${id}`,
      },
      openGraph: {
        title,
        description,
        url: `/supplier/${id}`,
        images: [
          {
            url: ogImage,
            alt: supplier.company_name,
          },
        ],
      },
      twitter: {
        title,
        description,
        images: [ogImage],
      },
    };
  } catch (error) {
    console.error('Error generating supplier metadata:', error);
    return {
      title: 'Supplier | IndNetGlobal',
    };
  }
}

export default function SupplierLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
