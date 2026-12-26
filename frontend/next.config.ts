import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV !== 'production';

const apiUrl =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (isDevelopment
    ? 'http://localhost:3001/api/v1'
    : 'https://api.indnet.in/api/v1');
const backendUrl =
  process.env.NEXT_PUBLIC_API_ORIGIN ||
  apiUrl.replace(/\/api\/v1\/?$/, '');
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://indnet.in';
// The realtime gateway is Socket.IO on the API origin; websocket transports
// need the ws/wss form of that origin in CSP connect-src.
const wsUrl = backendUrl.replace(/^http/, 'ws');

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://api.razorpay.com https://cdn.razorpay.com https://checkout-static-next.razorpay.com https://static.cloudflareinsights.com https://*.payu.in https://payu.in https://*.payubiz.in https://*.payumoney.com${isDevelopment ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https:${isDevelopment ? ' http://localhost:3001' : ''}`,
  "font-src 'self' data: https://checkout-static-next.razorpay.com",
  `connect-src 'self' ${backendUrl} ${wsUrl} ${siteUrl} https://nominatim.openstreetmap.org https://*.tile.openstreetmap.org https://api.razorpay.com https://lumberjack.razorpay.com https://cdn.razorpay.com https://*.payu.in https://payu.in https://*.payubiz.in https://*.payumoney.com`,
  "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.payu.in https://payu.in https://*.payubiz.in https://*.payumoney.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.payu.in https://payu.in https://*.payubiz.in https://*.payumoney.com https://indnetglobal.com https://*.indnetglobal.com https://indnet.in https://*.indnet.in",
  "object-src 'none'",
  ...(isDevelopment ? [] : ["upgrade-insecure-requests"]),
].join('; ');

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  experimental: {
    // Static-generation workers are memory hungry. CI and low-memory local
    // machines can cap them with NEXT_BUILD_CPUS; production defaults to the
    // framework's own heuristic.
    cpus: process.env.NEXT_BUILD_CPUS
      ? Number(process.env.NEXT_BUILD_CPUS)
      : undefined,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    minimumCacheTTL: 86400,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.indnet.in',
      },
      {
        protocol: 'https',
        hostname: 'indnet.in',
      },
      {
        protocol: 'https',
        hostname: '*.indnetglobal.com',
      },
      {
        protocol: 'https',
        hostname: 'indnetglobal.com',
      },
    ],
  },
  async redirects() {
    return [
      { source: '/icon.png', destination: '/icon-192.png', permanent: true },
      // The admin console is a separate surface at /admin that reuses the
      // workspace UI. Keep old nested links working.
      { source: '/workspace/admin', destination: '/admin', permanent: true },
      { source: '/workspace/admin/:path*', destination: '/admin/:path*', permanent: true },
      // The old public supplier index never existed as a route; the directory
      // lives in search. Keep shared/bookmarked links working.
      { source: '/suppliers', destination: '/search?type=suppliers', permanent: true },
      // Workspace module aliases and legacy paths
      { source: '/workspace/procurement', destination: '/workspace/products?tab=blueprints', permanent: true },
      { source: '/workspace/bom', destination: '/workspace/products?tab=blueprints', permanent: true },
      { source: '/workspace/catalog', destination: '/workspace/products', permanent: true },
      { source: '/workspace/billing', destination: '/workspace/subscriptions', permanent: true },
      { source: '/workspace/invoices', destination: '/workspace/payments', permanent: true },
      { source: '/workspace/rfq', destination: '/workspace/rfqs', permanent: true },
      { source: '/workspace/purchase', destination: '/workspace/purchases', permanent: true },
      { source: '/workspace/order', destination: '/workspace/orders', permanent: true },
      { source: '/workspace/quote', destination: '/workspace/quotes', permanent: true },
      { source: '/workspace/shipment', destination: '/workspace/shipments', permanent: true },
    ];
  },
  async headers() {
    return [
      // Flight/RSC payloads carry a deployment-specific router hash. Letting a
      // CDN cache them for a year (Next sets s-maxage) means a stale edge copy
      // can keep answering prefetches after a deploy, which browsers surface
      // as redirect/RSC fetch failures. Keep them per-request instead.
      {
        source: '/:path*',
        has: [{ type: 'query', key: '_rsc' }],
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      },
      // Brand assets are content-stable; the design system never hot-swaps a
      // filename. Long-lived immutable caching removes a revalidation round
      // trip from every page that renders the header/footer logo.
      {
        source:
          '/:file(brand-logo|brand-logo-256|logo|icon|icon-192|icon-512|og-image).png',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/favicon.ico',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          {
            key: 'Permissions-Policy',
            value:
              'camera=(), microphone=(), geolocation=(self), payment=(self), usb=(), serial=(), accelerometer=(), gyroscope=(), magnetometer=(), autoplay=(), display-capture=(), encrypted-media=(), fullscreen=(), gamepad=(), hid=(), idle-detection=(), midi=(), picture-in-picture=(), publickey-credentials-get=(), screen-wake-lock=(), sync-xhr=(), xr-spatial-tracking=()',
          },
        ],
      },
    ];
  },
  async rewrites() {
    return {
      // `/product/:id` is a real Next route on the Worker deployment, so it is
      // intentionally not rewritten: the dynamic route carries the product
      // title, description and canonical URL from app/product/[id]/layout.tsx.
      //
      // `/api/*` is handled by app/api/[...path]/route.ts, not an external
      // rewrite. The rewrite followed backend redirects inside the worker and
      // turned the OAuth callback's 302 into a 200 HTML login page. The route
      // handler proxies the backend response (including redirects) verbatim.
      beforeFiles: [],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
