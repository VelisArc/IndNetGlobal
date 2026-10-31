import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Contact Sales and Support',
  description:
    'Contact IndNetGlobal for sales, supplier onboarding, procurement support or account help. Reach our team by email, phone or the contact form.',
  alternates: { canonical: '/contact' },
  openGraph: {
    title: 'Contact IndNetGlobal',
    description:
      'Talk to the IndNetGlobal team about supplier onboarding, procurement workflows or account support.',
    url: '/contact',
    type: 'website',
  },
};

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
