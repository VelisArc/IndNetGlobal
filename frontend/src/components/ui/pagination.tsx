'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  /** 1-based index of the page currently rendered. */
  currentPage?: number;
  /** Alias for `currentPage` used by some workspace screens. */
  page?: number;
  /** Total number of pages. */
  totalPages?: number;
  /** Alias for `totalPages` used by some workspace screens. */
  pageCount?: number;
  onPageChange: (page: number) => void;
}

export function Pagination({
  currentPage,
  page,
  totalPages,
  pageCount,
  onPageChange,
}: PaginationProps) {
  const activePage = currentPage ?? page ?? 1;
  const pageTotal = totalPages ?? pageCount ?? 1;

  if (pageTotal <= 1) return null;

  const getPages = () => {
    const pages: (number | string)[] = [];
    const showEllipsis = pageTotal > 7;

    if (!showEllipsis) {
      for (let i = 1; i <= pageTotal; i++) pages.push(i);
    } else {
      pages.push(1);
      if (activePage > 3) pages.push('...');
      for (let i = Math.max(2, activePage - 1); i <= Math.min(pageTotal - 1, activePage + 1); i++) {
        pages.push(i);
      }
      if (activePage < pageTotal - 2) pages.push('...');
      pages.push(pageTotal);
    }
    return pages;
  };

  return (
    <div className="flex items-center justify-center gap-1">
      <button
        onClick={() => onPageChange(activePage - 1)}
        disabled={activePage === 1}
        aria-label="Previous page"
        className="p-2 rounded-lg hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        <ChevronLeft className="w-4 h-4 text-text-muted" />
      </button>
      {getPages().map((pageNumber, i) =>
        typeof pageNumber === 'string' ? (
          <span key={`ellipsis-${i}`} className="px-2 text-text-light">...</span>
        ) : (
          <button
            key={pageNumber}
            onClick={() => onPageChange(pageNumber)}
            aria-current={activePage === pageNumber ? 'page' : undefined}
            className={`w-8 h-8 rounded-lg text-sm font-medium transition-all ${
              activePage === pageNumber
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-text-muted hover:bg-surface-hover'
            }`}
          >
            {pageNumber}
          </button>
        )
      )}
      <button
        onClick={() => onPageChange(activePage + 1)}
        disabled={activePage === pageTotal}
        aria-label="Next page"
        className="p-2 rounded-lg hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        <ChevronRight className="w-4 h-4 text-text-muted" />
      </button>
    </div>
  );
}
