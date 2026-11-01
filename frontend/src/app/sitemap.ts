import type { MetadataRoute } from 'next';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://indnet.in').replace(
  /\/+$/,
  '',
);
const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  'https://api.indnet.in/api/v1'
).replace(/\/+$/, '');

type Entry = MetadataRoute.Sitemap[number];

/** One failed lookup must never take the whole sitemap down. */
async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 3600 },
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function lastModified(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

const STATIC_PAGES: Array<{
  path: string;
  changeFrequency: Entry['changeFrequency'];
  priority: number;
}> = [
  { path: '/', changeFrequency: 'daily', priority: 1 },
  { path: '/search', changeFrequency: 'daily', priority: 0.9 },
  { path: '/supplier-network', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/categories', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/procurement', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/geo-commerce', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/pricing', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/about', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/contact', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/api-integrations', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/security', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/privacy', changeFrequency: 'monthly', priority: 0.4 },
  { path: '/terms', changeFrequency: 'monthly', priority: 0.4 },
  { path: '/cookie-policy', changeFrequency: 'monthly', priority: 0.4 },
  { path: '/refund', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/shipping', changeFrequency: 'yearly', priority: 0.3 },
];

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = STATIC_PAGES.map((page) => ({
    url: `${SITE_URL}${page.path}`,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));

  const categories = await fetchJson<
    Array<{ slug?: string; name?: string }>
  >('/public/catalog/categories');
  for (const category of categories || []) {
    if (!category?.slug) continue;
    entries.push({
      url: `${SITE_URL}/categories/${encodeURIComponent(category.slug)}`,
      changeFrequency: 'weekly',
      priority: 0.7,
    });
  }

  // Public product and supplier pages are the long tail of marketplace
  // discovery; a static list would never include them.
  const seenProducts = new Set<string>();
  for (let page = 1; page <= 5; page += 1) {
    const data = await fetchJson<{
      products?: Array<{ id?: string; updated_at?: string }>;
      totalPages?: number;
    }>(`/public/catalog/products?limit=100&page=${page}`);
    const products = data?.products || [];
    for (const product of products) {
      if (!product?.id || seenProducts.has(product.id)) continue;
      seenProducts.add(product.id);
      entries.push({
        url: `${SITE_URL}/product/${product.id}`,
        lastModified: lastModified(product.updated_at),
        changeFrequency: 'weekly',
        priority: 0.6,
      });
    }
    if (!products.length || page >= (data?.totalPages || 1)) break;
  }

  // Public company pages. The authenticated `/suppliers` endpoint is empty for
  // guests; the public directory is the crawler-safe source.
  const platformOrgId = '00000000-0000-4000-8000-000000000001';
  const seenSuppliers = new Set<string>();
  for (let page = 1; page <= 5; page += 1) {
    const data = await fetchJson<{
      organizations?: Array<{
        id?: string;
        type?: string;
        created_at?: string;
      }>;
      totalPages?: number;
    }>(
      `/public/organizations/directory?limit=60&page=${page}`,
    );
    const organizations = data?.organizations || [];
    for (const organization of organizations) {
      const kind = String(organization?.type || '').toLowerCase();
      if (
        !organization?.id ||
        organization.id === platformOrgId ||
        kind === 'platform' ||
        kind === 'personal' ||
        seenSuppliers.has(organization.id)
      ) {
        continue;
      }
      seenSuppliers.add(organization.id);
      entries.push({
        url: `${SITE_URL}/supplier/${organization.id}`,
        lastModified: lastModified(organization.created_at),
        changeFrequency: 'weekly',
        priority: 0.6,
      });
    }
    if (!organizations.length || page >= (data?.totalPages || 1)) break;
  }

  return entries;
}
