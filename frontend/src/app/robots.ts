import type { MetadataRoute } from 'next';
import { getSiteOrigin } from '@/lib/site-origin';

// The sitemap line must name the host the crawler is on, so this document is
// generated per request instead of being a single static file.
export const dynamic = 'force-dynamic';

/** Workspace and transactional areas that are never public content. */
const PRIVATE_PATHS = [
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
];

/**
 * Search and answer-engine crawlers we explicitly welcome. Listing them keeps
 * a future blanket rule from locking AI discovery out, while the private paths
 * stay blocked for every agent.
 */
const AI_AGENTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Perplexity-User',
  'ClaudeBot',
  'Claude-Web',
  'anthropic-ai',
  'Google-Extended',
  'CCBot',
  'Applebot-Extended',
  'Amazonbot',
  'cohere-ai',
  'meta-externalagent',
  'Bingbot',
];

export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await getSiteOrigin();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/docs', '/api/docs-json', '/llms.txt'],
        disallow: PRIVATE_PATHS,
        crawlDelay: 1,
      },
      ...AI_AGENTS.map((agent) => ({
        userAgent: agent,
        allow: ['/', '/llms.txt'],
        disallow: PRIVATE_PATHS,
      })),
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
