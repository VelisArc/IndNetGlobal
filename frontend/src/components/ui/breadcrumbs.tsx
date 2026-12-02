'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Home } from '@/components/icons/lucide-fallback';

const pathLabels: Record<string, string> = {
  workspace: 'Dashboard',
  admin: 'Platform',
  products: 'Products & BOM',
  suppliers: 'Suppliers',
  rfqs: 'Product Inquiries',
  quotes: 'Quotes',
  inquiries: 'My Inquiries',
  approvals: 'Approvals',
  orders: 'Purchase Orders',
  settings: 'Settings & Premium',
  organizations: 'Organizations',
  users: 'Users',
  plans: 'Plans',
  geo: 'Geo Hierarchy',
  synonyms: 'Search Synonyms',
  audit: 'Audit Log',
};

export function Breadcrumbs({ homeHref = '/workspace' }: { homeHref?: string }) {
  const pathname = usePathname();
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm">
      <Link
        href={homeHref}
        className="flex items-center gap-1 text-text-muted hover:text-primary-600 transition-colors"
      >
        <Home className="w-4 h-4" />
      </Link>
      {segments.map((segment, index) => {
        const href = '/' + segments.slice(0, index + 1).join('/');
        const label = pathLabels[segment] || segment.charAt(0).toUpperCase() + segment.slice(1);
        const isLast = index === segments.length - 1;

        return (
          <React.Fragment key={segment}>
            <ChevronRight className="w-3.5 h-3.5 text-text-light" />
            {isLast ? (
              <span className="font-medium text-text">{label}</span>
            ) : (
              <Link
                href={href}
                className="text-text-muted hover:text-primary-600 transition-colors"
              >
                {label}
              </Link>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
