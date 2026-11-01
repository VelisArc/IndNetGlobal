import { Suspense } from "react";
import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Outfit, Plus_Jakarta_Sans } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://indnet.in'),
  applicationName: 'IndNetGlobal',
  title: {
    default: 'IndNetGlobal | Verified B2B Supplier Network and Procurement OS',
    template: '%s | IndNetGlobal',
  },
  description:
    'IndNetGlobal helps B2B teams discover verified suppliers, manage private procurement, run product inquiries and quotes, protect documents, and map geo-commerce opportunities.',
  keywords: [
    'B2B marketplace',
    'supplier discovery',
    'procurement software',
    'quote management',
    'supplier verification',
    'India B2B platform',
    'geo commerce',
    'BOM procurement',
    'product inquiries',
    'purchase orders',
    'supplier quotes',
    'B2B connections',
    'verified suppliers India',
    'industrial procurement',
    'supply chain management',
  ],
  authors: [{ name: 'IndNetGlobal' }],
  creator: 'IndNetGlobal',
  publisher: 'IndNetGlobal',
  formatDetection: { telephone: false },
  openGraph: {
    type: 'website',
    siteName: 'IndNetGlobal',
    locale: 'en_IN',
    title: 'IndNetGlobal | Verified B2B Supplier Network and Procurement OS',
    description:
      'Discover verified suppliers and run private procurement, product inquiries, quotes, documents, approvals, and geo-commerce in one secure B2B workspace.',
    url: '/',
    images: [
      { 
        url: '/og-image.png', 
        width: 1200, 
        height: 630, 
        alt: 'IndNetGlobal - B2B Supplier Network and Procurement OS' 
      }
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'IndNetGlobal | Verified B2B Supplier Network and Procurement OS',
    description:
      'A secure B2B supplier discovery and procurement operating system for modern sourcing teams.',
    images: ['/og-image.png'],
    creator: '@IndNetGlobal',
  },
  // Public pages are indexable by default (no conflicting robots meta).
  // Private areas opt out with an X-Robots-Tag header in `src/middleware.ts`,
  // which keeps their authenticated content out of search results.
  robots: {
    googleBot: {
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon.png', sizes: 'any' },
      { url: '/icon-192.png', sizes: '192x192' },
      { url: '/icon-512.png', sizes: '512x512' },
    ],
    apple: [
      { url: '/icon.png', sizes: '180x180' },
    ],
  },
  other: {
    'theme-color': '#0f172a',
  },
};

// Client pages use useEffect-based document.title/meta updates for dynamic SEO
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${outfit.variable} ${plusJakartaSans.variable} h-full antialiased`}
      data-scroll-behavior="smooth"
    >
      <body className="min-h-full flex flex-col font-sans">
        <script
          id="schema-org"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@graph': [
                {
                  '@type': 'Organization',
                  '@id': `${process.env.NEXT_PUBLIC_SITE_URL || 'https://indnet.in'}/#organization`,
                  name: 'IndNetGlobal',
                  url: process.env.NEXT_PUBLIC_SITE_URL || 'https://indnet.in',
                  logo: {
                    '@type': 'ImageObject',
                    url: `${process.env.NEXT_PUBLIC_SITE_URL || 'https://indnet.in'}/logo.png`,
                    width: 512,
                    height: 512,
                  },
                  description: 'India\'s trusted B2B supplier network and procurement operating system.',
                  sameAs: [
                    'https://www.linkedin.com/company/indnetglobal',
                    'https://twitter.com/IndNetGlobal',
                  ],
                  contactPoint: {
                    '@type': 'ContactPoint',
                    contactType: 'customer service',
                    availableLanguage: 'English',
                    email: 'support@indnet.in',
                  },
                  address: {
                    '@type': 'PostalAddress',
                    addressCountry: 'IN',
                  },
                },
                {
                  '@type': 'WebSite',
                  '@id': `${process.env.NEXT_PUBLIC_SITE_URL || 'https://indnet.in'}/#website`,
                  name: 'IndNetGlobal',
                  url: process.env.NEXT_PUBLIC_SITE_URL || 'https://indnet.in',
                  publisher: {
                    '@id': `${process.env.NEXT_PUBLIC_SITE_URL || 'https://indnet.in'}/#organization`,
                  },
                  potentialAction: {
                    '@type': 'SearchAction',
                    target: {
                      '@type': 'EntryPoint',
                      urlTemplate: `${process.env.NEXT_PUBLIC_SITE_URL || 'https://indnet.in'}/search?q={search_term_string}`,
                    },
                    'query-input': 'required name=search_term_string',
                  },
                },
              ],
            }).replace(/</g, '\\u003c'),
          }}
        />
        <Script
          id="canvas-patch"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                const originalGetContext = HTMLCanvasElement.prototype.getContext;
                HTMLCanvasElement.prototype.getContext = function(type, contextAttributes) {
                  if (type === '2d') {
                    if (!contextAttributes) {
                      contextAttributes = {};
                    }
                    contextAttributes.willReadFrequently = true;
                  }
                  return originalGetContext.call(this, type, contextAttributes);
                };
              })();
            `
          }}
        />
        <Script
          id="chunk-error-handler"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                window.addEventListener('error', function(e) {
                  const target = e.target;
                  if (target && (target.tagName === 'SCRIPT' || target.tagName === 'LINK')) {
                    const url = target.src || target.href;
                    if (url && (url.indexOf('/_next/') !== -1)) {
                      console.warn('Next.js resource failed to load, reloading:', url);
                      window.location.reload();
                    }
                  }
                }, true);
                window.addEventListener('unhandledrejection', function(e) {
                  if (e.reason && (e.reason.name === 'ChunkLoadError' || (e.reason.message && e.reason.message.indexOf('Loading chunk') !== -1))) {
                    console.warn('ChunkLoadError intercepted, reloading...');
                    window.location.reload();
                  }
                });
              })();
            `
          }}
        />
        <Suspense fallback={null}>
          {children}
        </Suspense>
      </body>
    </html>
  );
}
