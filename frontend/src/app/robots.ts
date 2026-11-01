import type { MetadataRoute } from 'next';
import { getSiteOrigin } from '@/lib/site-origin';

// The sitemap line must name the host the crawler is on, so this document is
// generated per request instead of being a single static file.
export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await getSiteOrigin();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/docs', '/api/docs-json'],
        disallow: [
          '/workspace/',
          '/admin/',
          '/api/',
          '/auth/',
          '/company-profile',
          '/product-route',
          '/sign/',
          '/track',
          '/login',
          '/register',
          '/forgot-password',
          '/reset-password',
          '/verify-email',
          '/verify-otp',
        ],
        crawlDelay: 1,
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
