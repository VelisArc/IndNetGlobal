import type { MetadataRoute } from 'next';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://indnetglobal.com';

const publicRoutes = [
  '',
  '/search',
  '/supplier-network',
  '/procurement',
  '/geo-commerce',
  '/pricing',
  '/about',
  '/contact',
  '/privacy',
  '/terms',
  '/security',
];

export default function sitemap(): MetadataRoute.Sitemap {
  return publicRoutes.map((route) => ({
    url: `${siteUrl}${route}`,
    lastModified: new Date('2026-06-05'),
    changeFrequency: route === '' ? 'daily' : 'weekly',
    priority: route === '' ? 1 : 0.7,
  }));
}
