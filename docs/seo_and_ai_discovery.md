# SEO and AI Discovery

Both `indnet.in` and `indnetglobal.com` are first-class public sites. The build is
shared, but canonical URLs, sitemaps, robots and structured data are resolved per
request so each domain stands on its own.

## Canonical strategy

- Each apex is canonical for itself: `https://indnet.in/...` on indnet.in and
  `https://indnetglobal.com/...` on indnetglobal.com.
- `www.indnet.in` canonicalises to `https://indnet.in`; `www.indnetglobal.com`
  to `https://indnetglobal.com`.
- Host resolution lives in `frontend/src/lib/site-origin.ts` and is used by the
  root `generateMetadata`, detail layouts, `sitemap.ts` and `robots.ts`.
- Do **not** add a redirect between the two apexes. They are alternates, not
  redirects.

## hreflang

Every sitemap entry declares the same page on both domains:

| hreflang | URL |
| --- | --- |
| `en-IN` | `https://indnet.in/<path>` |
| `en` | `https://indnetglobal.com/<path>` |
| `x-default` | `https://indnetglobal.com/<path>` |

This tells search engines the two URLs are one page, not duplicate content.
Keep the pairs reciprocal when adding pages.

## Sitemaps

- `https://indnet.in/sitemap.xml` lists indnet.in URLs.
- `https://indnetglobal.com/sitemap.xml` lists indnetglobal.com URLs.
- Generated in `frontend/src/app/sitemap.ts` with `force-dynamic`; data fetches
  are cached for one hour.
- Sources: 16 static pages, all public categories, up to 500 public products and
  public supplier organisations from `/public/organizations/directory`
  (platform and personal organisations excluded).
- Submit each sitemap in its matching Search Console property.

## robots.txt

Generated per host in `frontend/src/app/robots.ts`.

- Allows public pages and `/api/docs*`, `/llms.txt`.
- Disallows workspace, admin, API, auth, signing, tracking and verification
  paths.
- Names the current host's sitemap.
- Adds explicit allow groups for AI and answer-engine crawlers: GPTBot,
  OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, ClaudeBot,
  Claude-Web, anthropic-ai, Google-Extended, CCBot, Applebot-Extended, Amazonbot,
  cohere-ai, meta-externalagent and Bingbot.

Private routes also send `X-Robots-Tag: noindex, nofollow` from
`frontend/src/middleware.ts`, so a crawler that ignores robots.txt still cannot
index authenticated pages.

## Structured data

- **Homepage** (`app/layout.tsx`, server-rendered): `Organization` plus `WebSite`
  with a `SearchAction` pointing at `/search?q=`.
- **Product** (`app/product/[id]/layout.tsx`): `Product` with name, description,
  SKU, brand, category, images and an `Offer` when a base price exists.
- **Supplier** (`app/supplier/[id]/layout.tsx`): `Organization` with address,
  contact, founding date, logo, same-as links and `AggregateRating` when the
  profile has reviews.
- **Pricing** (`app/pricing/page.tsx`): visible FAQ section plus `FAQPage`
  schema.
- JSON-LD is emitted in the initial HTML (never deferred to lazy scripts) and
  URLs follow the request host.

## AI discovery

- `/llms.txt` describes the platform, public pages, API discovery, commercial
  model and citation rules for AI systems.
- `/api-integrations.md` provides a plain-text integration guide.
- `/api/docs-json` exposes the OpenAPI document.
- The sitemap and hreflang pairs are the canonical machine-readable index.

## Search Console runbook

1. Verify both properties (Domain properties recommended; DNS TXT via
   Cloudflare).
2. Submit `https://indnet.in/sitemap.xml` and
   `https://indnetglobal.com/sitemap.xml` under their own properties.
3. Expect "Alternate page with proper canonical tag" for the non-canonical
   variant; that is correct.
4. If a sitemap reports "could not be read", remove and re-add it to force a
   fresh fetch, then use URL Inspection → Test live URL on the sitemap and a
   representative page.
5. After a deploy, check that `Last read` advances and `Discovered pages` equals
   the generated URL count.

## Adding or changing pages

- Public page: add metadata with a relative canonical, add the path to
  `sitemap.ts`, ensure `alternatesFor(path)` runs, and keep it out of
  `PRIVATE_PREFIXES`.
- Private page: add the prefix to `middleware.ts` and `robots.ts`.
- Unknown dynamic ids must render the not-found boundary (Next adds noindex).
- Never hardcode `https://indnet.in` in new metadata; use relative canonical
  values so the host resolver applies.
- After changing canonical or sitemap logic, verify both hosts with:

```bash
curl -s https://indnet.in/sitemap.xml | head
curl -s https://indnetglobal.com/sitemap.xml | head
curl -s https://indnet.in/pricing | grep canonical
curl -s https://indnetglobal.com/pricing | grep canonical
```
