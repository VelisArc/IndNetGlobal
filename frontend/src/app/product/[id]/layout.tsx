import type { Metadata } from 'next';
import { apiGet } from '@/lib/api';
import { getFullImageUrl } from '@/lib/utils';
import type { Product } from '@/lib/types';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  try {
    const { id } = await params;
    // Server-side fetch to populate metadata
    const product = await apiGet<Product>(`/catalog/products/${id}`);

    if (!product) {
      return {
        title: 'Product Not Found',
      };
    }

    const title = `${product.name} | IndNetGlobal`;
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
  } catch (error) {
    console.error('Error generating product metadata:', error);
    return {
      title: 'Product | IndNetGlobal',
    };
  }
}

export default function ProductLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
