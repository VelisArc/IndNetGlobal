'use client';

import React from 'react';

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  children?: React.ReactNode;
  variant?:
    | 'default'
    | 'success'
    | 'warning'
    | 'danger'
    | 'error'
    | 'info'
    | 'primary'
    | 'neutral'
    | 'secondary'
    | 'destructive'
    | 'outline'
    | (string & {});
  tone?:
    | 'default'
    | 'success'
    | 'warning'
    | 'danger'
    | 'error'
    | 'info'
    | 'primary'
    | 'neutral'
    | 'secondary'
    | 'destructive'
    | 'outline'
    | (string & {});
  size?: 'sm' | 'md';
  className?: string;
}

export function Badge({ children, variant, tone, size = 'sm', className = '', ...props }: BadgeProps) {
  const mapLegacy = (v: string | undefined): string | undefined => {
    if (!v) return undefined;
    if (v === 'neutral' || v === 'secondary' || v === 'outline') return 'default';
    if (v === 'destructive' || v === 'error') return 'danger';
    return v;
  };
  const resolvedVariant = mapLegacy(variant) || mapLegacy(tone) || 'default';
  const variants: Record<string, string> = {
    default: 'bg-surface-muted text-text-muted',
    success: 'bg-success-50 text-success-700 border border-success-200',
    warning: 'bg-warning-50 text-warning-700 border border-warning-200',
    danger: 'bg-danger-50 text-danger-700 border border-danger-200',
    info: 'bg-primary-50 text-primary-700 border border-primary-200',
    primary: 'bg-primary-100 text-primary-700 border border-primary-200',
  };

  const sizes: Record<string, string> = {
    sm: 'px-2.5 py-0.5 text-[0.7rem]',
    md: 'px-3 py-1 text-xs',
  };

  return (
    <span className={`inline-flex items-center font-semibold  ${variants[resolvedVariant]} ${sizes[size]} ${className}`} {...props}>
      {children}
    </span>
  );
}

export function badgeVariants(band: string): { variant: BadgeProps['variant'] } {
  const normalized = (band || '').toLowerCase();
  if (['healthy', 'excellent', 'low', 'good', 'green'].includes(normalized)) return { variant: 'success' };
  if (['at_risk', 'at-risk', 'high', 'warning', 'amber'].includes(normalized)) return { variant: 'warning' };
  if (['critical', 'churn', 'severe', 'red'].includes(normalized)) return { variant: 'danger' };
  return { variant: 'default' };
}

export function getStatusBadge(status: string) {
  const statusMap: Record<string, { variant: BadgeProps['variant']; label: string }> = {
    draft: { variant: 'default', label: 'Draft' },
    active: { variant: 'success', label: 'Active' },
    pending: { variant: 'warning', label: 'Pending' },
    approved: { variant: 'success', label: 'Approved' },
    rejected: { variant: 'danger', label: 'Rejected' },
    cancelled: { variant: 'danger', label: 'Cancelled' },
    submitted: { variant: 'info', label: 'Submitted' },
    sent: { variant: 'info', label: 'Sent' },
    closed: { variant: 'default', label: 'Closed' },
    issued: { variant: 'info', label: 'Issued' },
    confirmed: { variant: 'success', label: 'Confirmed' },
    shipped: { variant: 'info', label: 'Shipped' },
    received: { variant: 'success', label: 'Received' },
    delivered: { variant: 'success', label: 'Delivered' },
    expired: { variant: 'danger', label: 'Expired' },
    verified: { variant: 'success', label: 'Verified' },
    unverified: { variant: 'default', label: 'Unverified' },
    
    // New SCM & Approvals States
    pending_approval: { variant: 'warning', label: 'Pending Approval' },
    pending_acknowledgement: { variant: 'info', label: 'Pending Acknowledgement' },
    acknowledged: { variant: 'success', label: 'Acknowledged' },
    processing: { variant: 'info', label: 'Processing' },
    needs_revision: { variant: 'warning', label: 'Needs Revision' },
    under_review: { variant: 'info', label: 'Under Review' },
    open: { variant: 'warning', label: 'Open' },
    seller_responded: { variant: 'info', label: 'Seller Responded' },
    resolved: { variant: 'success', label: 'Resolved' },
    awarded: { variant: 'success', label: 'Awarded' },
    not_selected: { variant: 'default', label: 'Not Selected' },

    // Inventory
    in_stock: { variant: 'success', label: 'In Stock' },
    low_stock: { variant: 'warning', label: 'Low Stock' },
    out_of_stock: { variant: 'danger', label: 'Out of Stock' },
    discontinued: { variant: 'default', label: 'Discontinued' },

    // Payments
    partial: { variant: 'warning', label: 'Partially Paid' },
    paid: { variant: 'success', label: 'Paid' },
    overdue: { variant: 'danger', label: 'Overdue' },
    refunded: { variant: 'info', label: 'Refunded' },
    completed: { variant: 'success', label: 'Completed' },
    failed: { variant: 'danger', label: 'Failed' },

    // Shipments
    picked_up: { variant: 'info', label: 'Picked Up' },
    in_transit: { variant: 'info', label: 'In Transit' },
    customs: { variant: 'warning', label: 'Customs' },
    out_for_delivery: { variant: 'info', label: 'Out for Delivery' },
    returned: { variant: 'warning', label: 'Returned' },
    lost: { variant: 'danger', label: 'Lost' },
  };

  const config = statusMap[status] || { variant: 'default' as const, label: status.replace(/_/g, ' ') };
  return <Badge variant={config.variant} className="capitalize">{config.label}</Badge>;
}
