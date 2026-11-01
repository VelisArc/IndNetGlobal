import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { getSiteOrigin } from '@/lib/site-origin';
import { getFullImageUrl } from '@/lib/utils';
import type { Product } from '@/lib/types';

interface Loaded<T> {
  data: T | null;
  /** The API explicitly answered 404, so the page should answer 404 too. */
  missing: boolean;
}

/**
 * Shared between `generateMetadata` and the layout body so a single request
 * only loads the product once. Transient API failures are not treated as 404s.
 */
const getProduct = cache(async (id: string): Promise<Loaded<Product>> => {
  try {
    const data = await apiGet<Product>(`/public/catalog/products/${id}`);
    return { data: data || null, missing: !data };
  } catch (error: any) {
    const status = error?.response?.status;
    console.error('Error loading product metadata:', error?.message || error);
    return { data: null, missing: status === 404 };
  }
});

function productStructuredData(
  id: string,
  product: Product,
  siteUrl: string,
): Record<string, unknown> {
  const images = (product.images || [])
    .map((image) => (image?.url ? getFullImageUrl(image.url) : ''))
    .filter(Boolean);

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description:
      product.description ||
      `Buy ${product.name} from verified suppliers on IndNetGlobal.`,
    sku: product.sku || product.id,
    url: `${siteUrl}/product/${id}`,
    brand: product.brand?.name
      ? { '@type': 'Brand', name: product.brand.name }
      : { '@type': 'Brand', name: 'IndNetGlobal' },
  };

  if (images.length) schema.image = images;
  if (product.category?.name) schema.category = product.category.name;

  const price = Number(product.base_price);
  if (Number.isFinite(price) && price > 0) {
    schema.offers = {
      '@type': 'Offer',
      url: `${siteUrl}/product/${id}`,
      priceCurrency: (product.currency || 'INR').toUpperCase(),
      price,
      seller: { '@type': 'Organization', name: 'IndNetGlobal' },
    };
  }

  return schema;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { data: product, missing } = await getProduct(id);

  if (!product) {
    // Next emits the noindex robots meta for not-found boundaries; keep this
    // fallback free of a duplicate robots tag.
    return { title: missing ? 'Product Not Found' : 'Product' };
  }

  const title = product.name;
  const description = product.description || `Buy ${product.name} from verified suppliers on IndNetGlobal.`;

  // We get the first image or use the default OG image
  const ogImage = product.images?.[0]?.url
    ? getFullImageUrl(product.images[0].url)
    : '/og-image.png';

  return {
    title,
    description,
    alternates: {
      canonical: `/product/${id}`,
    },
    openGraph: {
      title,
      description,
      url: `/product/${id}`,
      images: [
        {
          url: ogImage,
          alt: product.name,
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

export default async function ProductLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { data: product, missing } = await getProduct(id);

  // Unknown product ids must answer 404 instead of a 200 "soft 404".
  if (missing) notFound();

  const siteOrigin = await getSiteOrigin();

  return (
    <>
      {product ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(
              productStructuredData(id, product, siteOrigin),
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
