'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Clock, FileText, RefreshCw, ShieldCheck, X, ChevronRight } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { apiGet, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

type ArticleStatus = 'draft' | 'published' | 'archived';

interface KbCategory {
  id: string;
  name: string;
  description?: string | null;
  article_count: number;
}

interface KbArticle {
  id: string;
  title: string;
  slug?: string | null;
  category_id?: string | null;
  category_name?: string | null;
  status: ArticleStatus;
  views: number;
  created_at: string;
  updated_at: string;
}

interface DashboardStats {
  total_articles: number;
  published_articles: number;
  draft_articles: number;
  total_categories: number;
  total_views: number;
}

const KB_STATUS_FILTER_ITEMS: Array<ArticleStatus | 'all'> = [
  'all',
  'published',
  'draft',
  'archived',
];

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  draft: { label: 'Draft', color: 'bg-slate-100 text-slate-700' },
  published: { label: 'Published', color: 'bg-emerald-100 text-emerald-700' },
  archived: { label: 'Archived', color: 'bg-slate-100 text-slate-500' },
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export default function KnowledgeBasePage() {
  const [categories, setCategories] = useState<KbCategory[]>([]);
  const [articles, setArticles] = useState<KbArticle[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ArticleStatus | 'all'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [catsRes, artsRes, statsRes] = await Promise.all([
        apiGet<KbCategory[]>('/private/knowledge-base/categories'),
        apiGet<KbArticle[]>('/private/knowledge-base/articles?limit=50'),
        apiGet<DashboardStats>('/private/knowledge-base/stats'),
      ]);
      setCategories(Array.isArray(catsRes) ? catsRes : ((catsRes as any)?.items ?? []));
      setArticles(Array.isArray(artsRes) ? artsRes : ((artsRes as any)?.items ?? []));
      setStats(statsRes);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load knowledge base.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return articles.filter((a) => {
      const matchText =
        !q ||
        a.title.toLowerCase().includes(q) ||
        (a.category_name || '').toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || a.status === statusFilter;
      return matchText && matchStatus;
    });
  }, [articles, searchQuery, statusFilter]);

  const counts = useMemo(() => {
    const tally: Record<string, number> = {};
    for (const a of articles) tally[a.status] = (tally[a.status] || 0) + 1;
    return tally;
  }, [articles]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Knowledge Base</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Organize articles into categories, track publication status, and let
            teammates find answers with full-text search.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
        </div>
      </header>

      {stats && (
        <div className="grid gap-3 sm:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Articles</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.total_articles}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Published</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.published_articles}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Drafts</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.draft_articles}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Categories</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.total_categories}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Total Views</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.total_views}</p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-4">
        {/* Search + filters */}
        <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-2 lg:col-span-3">
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search articles…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-medium text-slate-500">Status:</span>
              {KB_STATUS_FILTER_ITEMS.map((s) => {
                const active = statusFilter === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`px-2.5 py-1 rounded text-[10px] font-medium transition-colors ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Categories */}
        <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-1 lg:col-span-1">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Categories</h2>
          <div className="space-y-2">
            {categories.map((c) => (
              <div key={c.id} className="p-2 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer group">
                <div className="flex justify-between">
                  <div className="font-medium text-slate-900 truncate">{c.name}</div>
                  <span className="text-[10px] font-medium text-slate-500">{c.article_count}</span>
                </div>
                {c.description && (
                  <div className="text-[10px] text-slate-500 mt-1 line-clamp-1">{c.description}</div>
                )}
              </div>
            ))}
            {categories.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No categories</p>}
          </div>
        </section>
      </div>

      {/* Articles list */}
      <section className="border border-slate-200 rounded-lg bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Articles</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {visible.map((a) => (
            <article key={a.id} className="p-4 group hover:bg-slate-50">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${STATUS_LABELS[a.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                      {STATUS_LABELS[a.status]?.label ?? a.status}
                    </span>
                    {a.views > 0 && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                        <FileText className="h-3 w-3" /> {a.views} views
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 group-hover:text-slate-700">{a.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {a.category_name || 'Uncategorized'} &bull; {formatDate(a.updated_at)}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-slate-600" />
              </div>
            </article>
          ))}
          {visible.length === 0 && (
            <div className="border border-slate-200 bg-white p-10 text-center rounded-xl">
              <FileText className="mx-auto h-8 w-8 text-slate-300" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">No articles</h3>
              <p className="mt-1 text-xs text-slate-500">
                {searchQuery || statusFilter !== 'all'
                  ? 'No articles match your filters.'
                  : 'No knowledge base articles yet.'}
              </p>
            </div>
          )}
        </div>
      </section>

      <p className="text-[11px] text-slate-400">
        Articles live under categories and carry a publication status. Full-text search
        searches title and category. Published articles are visible to teammates.
      </p>
    </div>
  );
}
