import type { Metadata } from 'next';
import { apiGet } from '@/lib/api';
import { getFullImageUrl } from '@/lib/utils';
import type { CompanyProfile } from '@/lib/types';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  try {
    const { id } = await params;
    // Server-side fetch to populate metadata
    const supplier = await apiGet<CompanyProfile>(`/orgs/${id}`);

    if (!supplier) {
      return {
        title: 'Supplier Not Found',
      };
    }

    const isVerified = supplier.verification_status === 'verified';
    const title = `${supplier.company_name} | ${isVerified ? 'Verified ' : ''}B2B Supplier`;
    const description =
      supplier.description ||
      `Connect with ${supplier.company_name}, a B2B supplier on IndNetGlobal. Explore products, request quotes, and build your supply chain.`;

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
      title: 'Supplier',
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
