'use client';

import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'primary';
  size?: 'sm' | 'md';
  className?: string;
}

export function Badge({ children, variant = 'default', size = 'sm', className = '' }: BadgeProps) {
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
    <span className={`inline-flex items-center font-semibold  ${variants[variant]} ${sizes[size]} ${className}`}>
      {children}
    </span>
  );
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
    awarded: { variant: 'success', label: 'Awarded' },
    not_selected: { variant: 'default', label: 'Not Selected' },
  };

  const config = statusMap[status] || { variant: 'default' as const, label: status.replace(/_/g, ' ') };
  return <Badge variant={config.variant} className="capitalize">{config.label}</Badge>;
}
