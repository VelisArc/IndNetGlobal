'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  Star,
  Undo2,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiErrorMessage, apiGet, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface Review {
  id: string;
  reviewer_name?: string | null;
  rating?: number | string | null;
  title?: string | null;
  comment?: string | null;
  review_type?: string | null;
  is_verified?: boolean;
  is_approved?: boolean;
  created_at?: string | null;
  response?: {
    response_text?: string;
    responded_by?: string;
    responded_at?: string;
  } | null;
}

type Filter = 'pending' | 'published' | 'all';

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'pending', label: 'Pending' },
  { id: 'published', label: 'Published' },
  { id: 'all', label: 'All reviews' },
];

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const ratingValue = (value?: number | string | null) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(5, Math.max(0, parsed)) : 0;
};

const Stars = ({ rating }: { rating: number }) => (
  <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5`}>
    {Array.from({ length: 5 }).map((_, index) => (
      <Star
        key={index}
        className={`h-3.5 w-3.5 ${
          index < Math.round(rating)
            ? 'fill-amber-400 text-amber-400'
            : 'text-slate-200'
        }`}
      />
    ))}
  </span>
);

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('pending');
  const [busyId, setBusyId] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyBusyId, setReplyBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const rows = await apiGet<Review[]>('/me/profile/reviews');
      setReviews(Array.isArray(rows) ? rows : []);
    } catch (caught) {
      const status = (caught as { response?: { status?: number } })?.response?.status;
      setError(
        status === 403
          ? 'Only workspace owners and admins can manage company reviews.'
          : apiErrorMessage(caught, 'Could not load reviews right now.'),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const pending = reviews.filter((review) => !review.is_approved);
    const published = reviews.filter((review) => review.is_approved);
    const average = published.length
      ? published.reduce((sum, review) => sum + ratingValue(review.rating), 0) /
        published.length
      : 0;
    return { pending: pending.length, published: published.length, average };
  }, [reviews]);

  const visible = useMemo(() => {
    if (filter === 'pending') return reviews.filter((review) => !review.is_approved);
    if (filter === 'published') return reviews.filter((review) => review.is_approved);
    return reviews;
  }, [reviews, filter]);

  const decide = async (review: Review, approve: boolean) => {
    setBusyId(review.id);
    try {
      const saved = await apiPut<Review>(`/me/profile/reviews/${review.id}`, {
        approve,
      });
      setReviews((current) =>
        current.map((item) =>
          item.id === review.id
            ? { ...item, ...saved, is_approved: approve }
            : item,
        ),
      );
      toast.success(
        approve
          ? 'Review published on your company profile'
          : 'Review removed from your public profile',
      );
    } catch (caught) {
      toast.error(
        apiErrorMessage(
          caught,
          approve ? 'Could not publish this review' : 'Could not unpublish this review',
        ),
      );
    } finally {
      setBusyId('');
    }
  };

  const saveReply = async (review: Review) => {
    const text = String(
      replyDrafts[review.id] ?? review.response?.response_text ?? '',
    ).trim();
    setReplyBusyId(review.id);
    try {
      const saved = await apiPut<Review>(
        `/me/profile/reviews/${review.id}/response`,
        { response_text: text },
      );
      setReviews((current) =>
        current.map((item) =>
          item.id === review.id ? { ...item, response: saved.response } : item,
        ),
      );
      setReplyDrafts((current) => ({ ...current, [review.id]: text }));
      toast.success(text ? 'Company reply published' : 'Company reply removed');
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not save the company reply'));
    } finally {
      setReplyBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Customer reviews</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Every buyer review is held for moderation. Only published reviews appear on
            your public company profile and count towards your rating.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void load()}
          disabled={loading}
          leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          Refresh
        </Button>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="border border-slate-200 bg-white p-4">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Clock className="h-3.5 w-3.5" /> Awaiting review
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{counts.pending}</p>
        </div>
        <div className="border border-slate-200 bg-white p-4">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <CheckCircle2 className="h-3.5 w-3.5" /> Published
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{counts.published}</p>
        </div>
        <div className="border border-slate-200 bg-white p-4">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Star className="h-3.5 w-3.5" /> Public rating
          </p>
          <p className="mt-2 flex items-baseline gap-2 text-2xl font-semibold text-slate-900">
            {counts.published ? counts.average.toFixed(1) : '—'}
            <span className="text-xs font-normal text-slate-400">
              {counts.published ? `from ${counts.published} review${counts.published === 1 ? '' : 's'}` : 'no reviews yet'}
            </span>
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 pb-px">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              filter === item.id
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {item.label}
            {item.id === 'pending' && counts.pending > 0 ? (
              <span className="ml-1.5 inline-flex min-w-5 items-center justify-center bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                {counts.pending}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-32 w-full" />
          ))}
        </div>
      ) : error ? (
        <div className="border border-rose-200 bg-rose-50/60 p-6 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-rose-500" />
          <p className="mt-2 text-sm font-semibold text-rose-900">{error}</p>
          <Button className="mt-4" size="sm" variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="border border-slate-200 bg-white p-10 text-center">
          <Star className="mx-auto h-6 w-6 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            {filter === 'pending'
              ? 'No reviews are waiting for moderation'
              : filter === 'published'
                ? 'No reviews have been published yet'
                : 'No buyer reviews yet'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {filter === 'pending'
              ? 'New buyer feedback will appear here before it goes public.'
              : 'Publish a pending review to show it on your company profile.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((review) => {
            const rating = ratingValue(review.rating);
            const busy = busyId === review.id;
            return (
              <article key={review.id} className="border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Stars rating={rating} />
                      <span className="text-xs font-medium text-slate-600">{rating.toFixed(1)}</span>
                      {review.is_verified ? (
                        <span className="inline-flex items-center gap-1 border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                          <ShieldCheck className="h-3 w-3" /> Verified reviewer
                        </span>
                      ) : null}
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium ${
                          review.is_approved
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {review.is_approved ? 'Published' : 'Pending'}
                      </span>
                    </div>
                    <h2 className="mt-2 text-sm font-semibold text-slate-900">
                      {review.title || 'Untitled review'}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {review.reviewer_name || 'Verified user'} · {formatDate(review.created_at)}
                      {review.review_type ? ` · ${review.review_type}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {review.is_approved ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void decide(review, false)}
                        leftIcon={<Undo2 className="h-3.5 w-3.5" />}
                      >
                        {busy ? 'Updating…' : 'Unpublish'}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void decide(review, true)}
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      >
                        {busy ? 'Publishing…' : 'Publish review'}
                      </Button>
                    )}
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {review.comment || 'No comment provided.'}
                </p>
                <div className="mt-3 border-t border-slate-100 pt-3">
                  {review.response?.response_text ? (
                    <div className="border-l-2 border-slate-200 bg-slate-50 px-3 py-2">
                      <p className="text-[10px] font-medium text-slate-500">Company response</p>
                      <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">
                        {review.response.response_text}
                      </p>
                    </div>
                  ) : null}
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[11px] font-medium text-slate-600 hover:text-slate-900">
                      {review.response?.response_text ? 'Edit company reply' : 'Reply publicly'}
                    </summary>
                    <div className="mt-2">
                      <textarea
                        value={replyDrafts[review.id] ?? review.response?.response_text ?? ''}
                        onChange={(event) =>
                          setReplyDrafts((current) => ({
                            ...current,
                            [review.id]: event.target.value,
                          }))
                        }
                        maxLength={2000}
                        rows={3}
                        placeholder="Address the reviewer's experience. This reply appears on your public profile."
                        className="w-full resize-y border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none transition-colors focus:border-slate-400"
                      />
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-400">
                          {(replyDrafts[review.id] ?? review.response?.response_text ?? '').length}/2000
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={replyBusyId === review.id}
                          onClick={() => void saveReply(review)}
                        >
                          {replyBusyId === review.id
                            ? 'Saving…'
                            : review.response?.response_text
                              ? 'Update reply'
                              : 'Publish reply'}
                        </Button>
                      </div>
                    </div>
                  </details>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        Reviews are submitted by signed-in accounts and verified against the reviewer&apos;s
        account. Unpublishing a review removes it from the public profile immediately and
        recalculates the rating.
      </p>
    </div>
  );
}
