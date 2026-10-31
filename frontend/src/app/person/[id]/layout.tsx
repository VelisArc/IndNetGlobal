import type { Metadata } from 'next';
import { apiGet } from '@/lib/api';

interface PublicIdentity {
  name?: string;
  headline?: string | null;
  department?: string | null;
  city?: string | null;
  country?: string | null;
  is_verified?: boolean;
  avatar_url?: string | null;
  kind?: string;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  try {
    const { id } = await params;
    // Public identity endpoint: unlike /orgs/:id it also answers for personal
    // workspaces, which are exactly the profiles served by this route.
    const identity = await apiGet<PublicIdentity>(
      `/public/orgs/${encodeURIComponent(id)}/identity`,
    );

    if (!identity?.name) {
      return { title: 'Profile Not Found' };
    }

    const location = [identity.city, identity.country]
      .filter(Boolean)
      .join(', ');
    const title = identity.is_verified
      ? `${identity.name} | Verified Member`
      : `${identity.name} | Member Profile`;
    const socialTitle = `${title} | IndNetGlobal`;
    const description = identity.is_verified
      ? `${identity.name} is a verified member of IndNetGlobal${location ? ` based in ${location}` : ''}. View their public profile, business activity and trust signals.`
      : `${identity.name} is a member of IndNetGlobal${location ? ` based in ${location}` : ''}. View their public profile and business activity.`;

    return {
      title,
      description,
      alternates: { canonical: `/person/${id}` },
      openGraph: {
        title: socialTitle,
        description,
        url: `/person/${id}`,
        images: [{ url: '/og-image.png', alt: identity.name }],
      },
      twitter: {
        title,
        description,
        images: ['/og-image.png'],
      },
    };
  } catch {
    return { title: 'Member Profile' };
  }
}

export default function PersonLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
