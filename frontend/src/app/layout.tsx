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
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://indnetglobal.com'),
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
    'Quote management',
    'supplier verification',
    'India B2B platform',
    'geo commerce',
    'BOM procurement',
  ],
  authors: [{ name: 'IndNetGlobal' }],
  creator: 'IndNetGlobal',
  publisher: 'IndNetGlobal',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    siteName: 'IndNetGlobal',
    title: 'IndNetGlobal | Verified B2B Supplier Network and Procurement OS',
    description:
      'Discover verified suppliers and run private procurement, product inquiries, quotes, documents, approvals, and geo-commerce in one secure B2B workspace.',
    url: '/',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'IndNetGlobal | Verified B2B Supplier Network and Procurement OS',
    description:
      'A secure B2B supplier discovery and procurement operating system for modern sourcing teams.',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
};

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
        {children}
      </body>
    </html>
  );
}
