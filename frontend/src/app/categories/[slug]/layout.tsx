import type { Metadata } from 'next';

function formatSlug(slug: string): string {
  return slug.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const categoryName = formatSlug(slug);

  const title = `${categoryName} Suppliers & Products | IndNetGlobal`;
  const description = `Discover verified B2B suppliers and source ${categoryName.toLowerCase()} on IndNetGlobal. Explore products, request quotes, and connect with trusted manufacturers.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/categories/${slug}`,
    },
    openGraph: {
      title,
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
      title,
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
