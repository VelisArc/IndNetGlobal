import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { apiGet } from '@/lib/api';
import type { Category } from '@/lib/types';

function formatSlug(slug: string): string {
  return slug.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function findCategory(categories: Category[], slug: string): Category | null {
  for (const category of categories) {
    if (category.slug === slug) return category;
    const childMatch = findCategory(category.children || [], slug);
    if (childMatch) return childMatch;
  }
  return null;
}

interface LoadedCategories {
  categories: Category[] | null;
  found: Category | null;
}

/**
 * One catalogue fetch per request. `categories === null` means the catalogue
 * could not be loaded, which must not be mistaken for "category not found".
 */
const getCategory = cache(async (slug: string): Promise<LoadedCategories> => {
  try {
    const categories = await apiGet<Category[]>('/public/catalog/categories');
    if (!Array.isArray(categories)) return { categories: null, found: null };
    return { categories, found: findCategory(categories, slug) };
  } catch (error) {
    console.error('Error loading category metadata:', error);
    return { categories: null, found: null };
  }
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { categories, found } = await getCategory(slug);
  const categoryName = found?.name || formatSlug(slug);

  if (categories && !found) {
    // The not-found boundary already carries the noindex robots meta.
    return { title: 'Category Not Found' };
  }

  // The root layout appends "| IndNetGlobal"; keep the page title bare so it
  // is not rendered twice (e.g. "… | IndNetGlobal | IndNetGlobal").
  const title = `${categoryName} Suppliers & Products`;
  const socialTitle = `${title} | IndNetGlobal`;
  const description = `Discover verified B2B suppliers and source ${categoryName.toLowerCase()} on IndNetGlobal. Explore products, request quotes, and connect with trusted manufacturers.`;

  return {
    // Absolute so the site name appears exactly once, independent of the
    // template the surrounding layouts currently resolve.
    title: { absolute: socialTitle },
    description,
    alternates: {
      canonical: `/categories/${slug}`,
    },
    openGraph: {
      title: socialTitle,
      description,
      url: `/categories/${slug}`,
      images: [
        {
          url: '/og-image.png',
          alt: `${categoryName} Category`,
        },
      ],
    },
    twitter: {
      title: socialTitle,
      description,
      images: ['/og-image.png'],
    },
  };
}

export default async function CategoryLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { categories, found } = await getCategory(slug);

  // Only answer 404 when the catalogue actually loaded and lacks this slug.
  if (categories && !found) notFound();

  return <>{children}</>;
}
