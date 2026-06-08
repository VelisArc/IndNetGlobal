import type { MetadataRoute } from 'next';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://indnet.in';

const publicRoutes = [
  { path: '', priority: 1, changeFrequency: 'daily' as const },
  { path: '/search', priority: 0.9, changeFrequency: 'daily' as const },
  { path: '/supplier-network', priority: 0.9, changeFrequency: 'weekly' as const },
  { path: '/procurement', priority: 0.8, changeFrequency: 'weekly' as const },
  { path: '/geo-commerce', priority: 0.8, changeFrequency: 'weekly' as const },
  { path: '/pricing', priority: 0.8, changeFrequency: 'monthly' as const },
  { path: '/about', priority: 0.7, changeFrequency: 'monthly' as const },
  { path: '/contact', priority: 0.6, changeFrequency: 'monthly' as const },
  { path: '/privacy', priority: 0.3, changeFrequency: 'yearly' as const },
  { path: '/terms', priority: 0.3, changeFrequency: 'yearly' as const },
  { path: '/security', priority: 0.4, changeFrequency: 'monthly' as const },
  { path: '/refund', priority: 0.3, changeFrequency: 'yearly' as const },
  { path: '/shipping', priority: 0.3, changeFrequency: 'yearly' as const },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  return publicRoutes.map((route) => ({
    url: `${siteUrl}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
