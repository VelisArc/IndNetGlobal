'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, Clock, Megaphone, X } from '@/components/icons/lucide-fallback';

const humanize = (value?: string | null) =>
  String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Normal';

const formatWhen = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Full announcement reader. Platform broadcasts are company-wide notices, so
 * they open in a focused reader instead of navigating away from the page.
 */
export function PlatformAnnouncementModal({
  open,
  title,
  body,
  priority,
  createdAt,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  priority?: string | null;
  createdAt?: string | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const level = String(priority || 'normal').toLowerCase();
  const urgent = level === 'urgent' || level === 'high';
  const tone = urgent
    ? level === 'urgent'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : 'border-amber-200 bg-amber-50 text-amber-700'
    : 'border-slate-200 bg-slate-50 text-slate-600';

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close announcement"
        className="absolute inset-0 cursor-default bg-slate-900/50"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex max-h-[85vh] w-full max-w-xl flex-col border border-slate-300 bg-white"
      >
        <div className="flex items-center justify-between bg-slate-900 px-4 py-2.5 text-white">
          <span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em]">
            <Megaphone className="h-3.5 w-3.5" />
            Platform announcement
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 transition-colors hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${tone}`}
            >
              {urgent && <AlertTriangle className="h-2.5 w-2.5" />}
              {humanize(level)}
            </span>
            {createdAt && (
              <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                <Clock className="h-3 w-3" />
                {formatWhen(createdAt)}
              </span>
            )}
          </div>

          <h2 className="mt-2 text-lg font-semibold leading-snug text-slate-900">
            {title}
          </h2>
          <p className="mt-3 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700">
            {body}
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/80 px-4 py-2.5">
          <span className="text-[10px] text-slate-400">
            Sent by the IndNetGlobal platform to your workspace.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="border border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
