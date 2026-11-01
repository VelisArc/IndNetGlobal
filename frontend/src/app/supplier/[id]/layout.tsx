import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { getSiteOrigin } from '@/lib/site-origin';
import { getFullImageUrl } from '@/lib/utils';
import type { CompanyProfile } from '@/lib/types';

interface Loaded<T> {
  data: T | null;
  /** The API explicitly answered 404, so the page should answer 404 too. */
  missing: boolean;
}

/** One upstream fetch per request, shared by metadata and structured data. */
const getSupplier = cache(async (id: string): Promise<Loaded<CompanyProfile>> => {
  try {
    const data = await apiGet<CompanyProfile>(`/orgs/${id}`);
    return { data: data || null, missing: !data };
  } catch (error: any) {
    const status = error?.response?.status;
    console.error('Error loading supplier metadata:', error?.message || error);
    return { data: null, missing: status === 404 };
  }
});

function supplierStructuredData(
  id: string,
  supplier: CompanyProfile,
  siteUrl: string,
): Record<string, unknown> {
  const address = supplier.addresses?.[0];
  const sameAs = [
    ...Object.values(supplier.social_links || {}),
    ...(supplier.website ? [supplier.website] : []),
  ].filter((value): value is string => Boolean(value));

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: supplier.company_name,
    url: `${siteUrl}/supplier/${id}`,
    description:
      supplier.description ||
      `Connect with ${supplier.company_name}, a B2B supplier on IndNetGlobal.`,
  };

  if (supplier.logo_url) schema.logo = getFullImageUrl(supplier.logo_url);
  if (supplier.email) schema.email = supplier.email;
  if (supplier.phone) schema.telephone = supplier.phone;
  if (supplier.founded_year) schema.foundingDate = String(supplier.founded_year);
  if (sameAs.length) schema.sameAs = Array.from(new Set(sameAs));

  if (address) {
    schema.address = {
      '@type': 'PostalAddress',
      streetAddress: [address.address_line_1, address.address_line_2]
        .filter(Boolean)
        .join(', '),
      addressLocality: address.city,
      addressRegion: address.state,
      postalCode: address.pin_code,
      addressCountry: address.country,
    };
  }

  if (
    typeof supplier.rating === 'number' &&
    supplier.rating > 0 &&
    typeof supplier.total_reviews === 'number' &&
    supplier.total_reviews > 0
  ) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: supplier.rating,
      reviewCount: supplier.total_reviews,
      bestRating: 5,
    };
  }

  return schema;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  // Server-side fetch to populate metadata
  const { data: supplier, missing } = await getSupplier(id);

  if (!supplier) {
    // Next emits the noindex robots meta for not-found boundaries; keep this
    // fallback free of a duplicate robots tag.
    return { title: missing ? 'Supplier Not Found' : 'Supplier' };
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
}

export default async function SupplierLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { data: supplier, missing } = await getSupplier(id);

  // Unknown organisation ids must answer 404 instead of a 200 "soft 404".
  if (missing) notFound();

  const siteOrigin = await getSiteOrigin();

  return (
    <>
      {supplier ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(
              supplierStructuredData(id, supplier, siteOrigin),
            ).replace(
              /</g,
              '\\u003c',
            ),
          }}
        />
      ) : null}
      {children}
    </>
  );
}
