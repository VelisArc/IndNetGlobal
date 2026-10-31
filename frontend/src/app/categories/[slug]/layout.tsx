import type { Metadata } from 'next';

function formatSlug(slug: string): string {
  return slug.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const categoryName = formatSlug(slug);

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

export default function CategoryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
