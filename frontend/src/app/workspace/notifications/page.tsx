'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  FileText,
  Megaphone,
  MessageSquare,
  Package,
  Settings2,
  ShieldCheck,
  Trash2,
  Truck,
  Users,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost } from '@/lib/api';
import { REALTIME_NOTIFICATION_EVENT } from '@/lib/realtime';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { PlatformAnnouncementModal } from '@/components/platform-announcement-modal';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  priority: string;
  is_read: boolean;
  action_data?: {
    action?: string;
    conversation_id?: string;
    message_id?: string;
  };
  created_at: string;
}

interface NotificationPage {
  items: NotificationItem[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
  unread_count: number;
  announcement_unread: number;
}

interface DeliveryItem {
  id: string;
  channel: string;
  status: string;
  notification_type: string | null;
  subject: string | null;
  created_at: string;
  summary: string;
}

const PAGE_SIZE = 20;

const humanize = (value?: string | null) =>
  String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const typeMeta = (type: string) => {
  const key = String(type || '').toLowerCase();
  if (
    key.includes('seller_onboarding') ||
    key.startsWith('product_listing_campaign_')
  ) {
    return { icon: Package, label: 'Seller setup' };
  }
  if (key.includes('platform') || key.includes('broadcast'))
    return { icon: Megaphone, label: 'Platform announcement' };
  if (key.includes('inquiry')) return { icon: MessageSquare, label: 'Inquiry' };
  if (key.includes('quote')) return { icon: FileText, label: 'Quote' };
  if (key.includes('shipment') || key.includes('delivery'))
    return { icon: Truck, label: 'Shipment' };
  if (key.includes('order') || key.includes('purchase'))
    return { icon: Package, label: 'Purchase order' };
  if (key.includes('connection')) return { icon: Users, label: 'Connection' };
  if (key.includes('approval')) return { icon: ShieldCheck, label: 'Approval' };
  return { icon: Bell, label: humanize(type) || 'Notification' };
};

const formatTimestamp = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function NotificationsPage() {
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [unreadCount, setUnreadCount] = useState(0);
  const [announcementUnread, setAnnouncementUnread] = useState(0);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<'all' | 'unread' | 'announcements' | 'deliveries'>('all');
  const [deliveries, setDeliveries] = useState<DeliveryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState<NotificationItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (filter === 'deliveries') {
        const data = await apiGet<{ items: DeliveryItem[]; total: number; total_pages: number }>(
          '/private/notifications/deliveries', { page, limit: PAGE_SIZE },
        );
        setDeliveries(data.items || []);
        setItems([]);
        setTotal(data.total || 0);
        setTotalPages(data.total_pages || 1);
        return;
      }
      const data = await apiGet<NotificationPage>('/private/notifications/page', {
        page,
        limit: PAGE_SIZE,
        unread: filter === 'unread' ? 'true' : 'false',
        type: filter === 'announcements' ? 'platform_broadcast' : undefined,
      });
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.total_pages || 1);
      setUnreadCount(data.unread_count || 0);
      setAnnouncementUnread(data.announcement_unread || 0);
    } catch {
      setItems([]);
      setDeliveries([]);
      setTotal(0);
      setTotalPages(1);
      toast.error('Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [page, filter]);

  useEffect(() => {
    load();
  }, [load]);

  // Deep link from a platform announcement notification: /notifications?tab=announcements
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab === 'announcements' || tab === 'deliveries') setFilter(tab);
  }, []);

  // Refresh when a realtime notification lands. Read receipts dispatched from
  // this page are plain Events without detail, so they do not trigger a reload.
  useEffect(() => {
    let timer: number | undefined;
    const onNotification = (event: Event) => {
      if (!(event as CustomEvent).detail) return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void load();
      }, 400);
    };
    window.addEventListener(REALTIME_NOTIFICATION_EVENT, onNotification);
    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener(REALTIME_NOTIFICATION_EVENT, onNotification);
    };
  }, [load]);

  // Reading the last item of a filter can leave the viewer on a page that no
  // longer exists; snap back to the last real page.
  useEffect(() => {
    if (!loading && page > totalPages) {
      setPage(totalPages);
    }
  }, [loading, page, totalPages]);

  const markAllRead = async () => {
    setBusy(true);
    try {
      await apiPost('/private/notifications/read-all', {});
      await load();
      window.dispatchEvent(new Event(REALTIME_NOTIFICATION_EVENT));
      toast.success('All notifications marked as read');
    } catch {
      toast.error('Could not mark notifications as read');
    } finally {
      setBusy(false);
    }
  };

  const openNotification = async (notification: NotificationItem) => {
    if (!notification.is_read) {
      try {
        await apiPost(`/private/notifications/${notification.id}/read`, {});
        // Let the header bell drop its badge without waiting for the 60s poll.
        window.dispatchEvent(new Event(REALTIME_NOTIFICATION_EVENT));
      } catch {
        // The action below is still useful even if the read receipt fails.
      }

      // Reflect the read state before navigating so returning to this page does
      // not show a stale unread row.
      setItems((current) =>
        filter === 'unread'
          ? current.filter((item) => item.id !== notification.id)
          : current.map((item) =>
              item.id === notification.id ? { ...item, is_read: true } : item,
            ),
      );
      setUnreadCount((count) => Math.max(0, count - 1));
      if (filter === 'unread') {
        setTotal((count) => Math.max(0, count - 1));
      }
    }

    // Platform announcements open in a focused reader instead of navigating.
    if (
      String(notification.type || '').toLowerCase() === 'platform_broadcast'
    ) {
      setAnnouncement(notification);
      return;
    }

    const action = notification.action_data?.action;
    const conversationId = notification.action_data?.conversation_id;
    if (action) {
      router.push(action);
      return;
    }
    // Chat notifications carry only the conversation id; without this the
    // click would mark the row read and go nowhere.
    if (conversationId) {
      router.push(
        `/workspace/chat?conversation_id=${encodeURIComponent(String(conversationId))}`,
      );
      return;
    }
    // Staying on the unread filter after removing the last row needs a server
    // refresh so counts and pagination match the remaining queue.
    if (!notification.is_read && filter === 'unread') {
      await load();
    }
  };

  const [digestPeriod, setDigestPeriod] = useState<'daily' | 'weekly'>('daily');
  const [digest, setDigest] = useState<{
    total_notifications: number;
    unread_count: number;
    by_type: Record<string, number>;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiGet<{ total_notifications: number; unread_count: number; by_type: Record<string, number> }>(
      '/private/notifications/digest',
      { period: digestPeriod },
    )
      .then((res) => {
        if (active && res) setDigest(res);
      })
      .catch(() => {
        if (active) setDigest(null);
      });
    return () => {
      active = false;
    };
  }, [digestPeriod, total, unreadCount]);

  const deleteNotification = async (id: string, wasUnread: boolean) => {
    setDeletingId(id);
    try {
      await apiDelete(`/private/notifications/${id}`);
      setItems((current) => current.filter((item) => item.id !== id));
      setTotal((count) => Math.max(0, count - 1));
      if (wasUnread) {
        setUnreadCount((count) => Math.max(0, count - 1));
        window.dispatchEvent(new Event(REALTIME_NOTIFICATION_EVENT));
      }
      toast.success('Notification removed');
    } catch {
      toast.error('Failed to remove notification');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="w-full space-y-3">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-3 border-b border-slate-200/80 pb-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-base font-bold tracking-tight text-text">Notifications</h1>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {filter === 'deliveries'
              ? `${total} recent delivery attempt${total === 1 ? '' : 's'}`
              : filter === 'announcements'
              ? `${total} platform announcement${total === 1 ? '' : 's'}${
                  announcementUnread > 0 ? ` · ${announcementUnread} unread` : ''
                }`
              : filter === 'unread'
                ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`
                : unreadCount > 0
                  ? `${unreadCount} unread · ${total} total`
                  : `All caught up · ${total} total`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {filter !== 'deliveries' && <Button
            size="sm"
            variant="outline"
            className="h-8 !rounded-none text-[11px] font-bold"
            onClick={markAllRead}
            disabled={busy || unreadCount === 0}
            leftIcon={<CheckCheck className="h-3.5 w-3.5" />}
          >
            Mark all read
          </Button>}
          <Link href="/workspace/settings">
            <Button
              size="sm"
              variant="ghost"
              className="h-8 !rounded-none text-[11px] font-bold text-slate-600"
              leftIcon={<Settings2 className="h-3.5 w-3.5" />}
            >
              Preferences
            </Button>
          </Link>
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-slate-200">
        {[
          { id: 'all' as const, label: 'All' },
          { id: 'unread' as const, label: `Unread${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
          {
            id: 'announcements' as const,
            label: `Announcements${
              announcementUnread > 0 ? ` (${announcementUnread})` : ''
            }`,
          },
          { id: 'deliveries' as const, label: 'Delivery history' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setFilter(tab.id);
              setPage(1);
            }}
            className={`border-b-2 px-3 py-2 text-[11px] font-bold uppercase tracking-wider transition-colors ${
              filter === tab.id
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filter !== 'deliveries' && digest && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 text-slate-600">
            <span className="font-bold text-slate-900 uppercase tracking-wider text-[10px]">
              {digestPeriod === 'daily' ? '24h Digest' : '7d Digest'}
            </span>
            <span>
              <strong>{digest.total_notifications}</strong> total
            </span>
            <span>
              <strong>{digest.unread_count}</strong> unread
            </span>
            {Object.entries(digest.by_type || {})
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
              .map(([type, count]) => (
                <span key={type} className="border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px]">
                  {humanize(type)}: {count}
                </span>
              ))}
          </div>
          <div className="flex gap-1">
            {(['daily', 'weekly'] as const).map((period) => (
              <button
                key={period}
                type="button"
                onClick={() => setDigestPeriod(period)}
                className={`border px-2 py-0.5 text-[10px] font-bold uppercase ${
                  digestPeriod === period
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-500 hover:text-slate-900'
                }`}
              >
                {period}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((index) => (
            <div key={index} className="border border-slate-200 bg-white p-3">
              <div className="flex items-start gap-3">
                <Skeleton className="h-7 w-7 shrink-0 !rounded-none" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-1/3 !rounded-none" />
                  <Skeleton className="h-2.5 w-4/5 !rounded-none" />
                  <Skeleton className="h-2 w-1/4 !rounded-none" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : filter === 'deliveries' ? (
        deliveries.length === 0 ? (
          <div className="border border-dashed border-slate-200 bg-white/75 p-10 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center border border-slate-200 bg-slate-50 text-slate-400">
              <Bell className="h-5 w-5" />
            </div>
            <h2 className="mt-3 text-sm font-bold text-slate-900">No delivery attempts yet</h2>
            <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-slate-500">
              Channel attempts made for your account will appear here. Recipient addresses and provider diagnostics stay private.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {deliveries.map((delivery) => (
              <li key={delivery.id} className="flex items-start gap-3 border border-slate-200 bg-white p-3">
                <span className={`mt-0.5 border px-2 py-1 text-[9px] font-bold uppercase tracking-wider ${
                  delivery.status === 'sent'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : delivery.status === 'skipped'
                      ? 'border-slate-200 bg-slate-50 text-slate-600'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}>
                  {humanize(delivery.status)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">{humanize(delivery.channel)}</span>
                    {delivery.notification_type && <span className="text-[10px] text-slate-500">{humanize(delivery.notification_type)}</span>}
                    <span className="ml-auto whitespace-nowrap text-[10px] text-slate-400">{formatTimestamp(delivery.created_at)}</span>
                  </div>
                  {delivery.subject && <p className="mt-1 text-[11px] font-medium text-slate-700">{delivery.subject}</p>}
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{delivery.summary}</p>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : items.length === 0 ? (
        <div className="border border-dashed border-slate-200 bg-white/75 p-10 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center border border-slate-200 bg-slate-50 text-slate-400">
            <Bell className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-sm font-bold text-slate-900">
            {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-slate-500">
            {filter === 'unread'
              ? 'You have read everything. New sourcing activity will appear here.'
              : 'Inquiries, quotes, purchase orders and connection updates will appear here as they happen.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((notification) => {
            const meta = typeMeta(notification.type);
            const Icon = meta.icon;
            const action = notification.action_data?.action;
            const isAnnouncement =
              String(notification.type || '').toLowerCase() ===
              'platform_broadcast';
            const notificationType = String(
              notification.type || '',
            ).toLowerCase();
            const isSellerAlert =
              notificationType.includes('seller_onboarding') ||
              notificationType.startsWith('product_listing_campaign_');
            const isUrgent = ['high', 'urgent'].includes(
              String(notification.priority || '').toLowerCase(),
            );

            return (
              <li
                key={notification.id}
                className={
                  isAnnouncement
                    ? 'border border-slate-300 border-l-4 border-l-slate-900 bg-white transition-colors hover:border-slate-400 hover:border-l-slate-900'
                    : isSellerAlert
                      ? 'border border-amber-200 border-l-4 border-l-amber-500 bg-amber-50/70 transition-colors hover:border-amber-300'
                      : `border border-slate-200 bg-white transition-colors hover:border-slate-300 ${
                          notification.is_read
                            ? ''
                            : 'border-l-2 border-l-slate-900'
                        }`
                }
              >
                <button
                  type="button"
                  onClick={() => openNotification(notification)}
                  className="group flex w-full items-start gap-3 p-3 text-left"
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border ${
                      isAnnouncement
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : isSellerAlert
                          ? 'border-amber-300 bg-amber-100 text-amber-800'
                          : notification.is_read
                            ? 'border-slate-200 bg-slate-50 text-slate-400'
                            : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs ${
                          notification.is_read &&
                          !isAnnouncement &&
                          !isSellerAlert
                            ? 'font-semibold text-slate-700'
                            : 'font-bold text-slate-900'
                        }`}
                      >
                        {notification.title}
                      </span>
                      {isAnnouncement && (
                        <span className="inline-flex items-center gap-1 border border-slate-900 bg-slate-900 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white">
                          <Megaphone className="h-2.5 w-2.5" />
                          Platform
                        </span>
                      )}
                      {isSellerAlert && (
                        <span className="inline-flex items-center gap-1 border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-800">
                          Action needed
                        </span>
                      )}
                      {(isUrgent || isAnnouncement) && (
                        <span
                          className={`inline-flex items-center gap-1 border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${
                            isUrgent
                              ? 'border-amber-200 bg-amber-50 text-amber-700'
                              : 'border-slate-200 bg-slate-50 text-slate-500'
                          }`}
                        >
                          {isUrgent && <AlertTriangle className="h-2.5 w-2.5" />}
                          {humanize(notification.priority)}
                        </span>
                      )}
                      <span className="ml-auto whitespace-nowrap text-[10px] text-slate-400">
                        {formatTimestamp(notification.created_at)}
                      </span>
                    </div>

                    <p
                      className={`mt-0.5 text-[11px] leading-relaxed ${
                        isAnnouncement
                          ? 'text-slate-700'
                          : isSellerAlert
                            ? 'text-amber-950'
                            : 'text-slate-600'
                      }`}
                    >
                      {notification.body}
                    </p>

                    <div className="mt-1.5 flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${
                          isAnnouncement
                            ? 'border border-slate-300 bg-slate-100 text-slate-700'
                            : isSellerAlert
                              ? 'border border-amber-200 bg-white/80 text-amber-800'
                              : 'border border-slate-200 bg-slate-50 text-slate-500'
                        }`}
                      >
                        {meta.label}
                      </span>
                      {!notification.is_read && (
                        <span className="text-[10px] font-semibold text-slate-900">
                          Unread
                        </span>
                      )}
                      {action && (
                        <span className="text-[10px] font-medium text-slate-400 group-hover:text-slate-700">
                          Open
                        </span>
                      )}
                    </div>
                  </div>

                  {action && (
                    <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-300 transition-colors group-hover:text-slate-700" />
                  )}
                </button>
                <div className="flex justify-end border-t border-slate-100 px-3 py-1">
                  <button
                    type="button"
                    disabled={deletingId === notification.id}
                    onClick={() => void deleteNotification(notification.id, !notification.is_read)}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-rose-600 disabled:opacity-40"
                    aria-label="Delete notification"
                  >
                    <Trash2 className="h-3 w-3" />
                    {deletingId === notification.id ? 'Removing…' : 'Dismiss'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && (filter === 'deliveries' ? deliveries.length > 0 : items.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-500">
          <span>
            Showing {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, total)} of {total}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-1 border border-slate-200 px-2 py-1 font-semibold transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3 w-3" /> Prev
            </button>
            <span className="font-semibold text-slate-600">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={page >= totalPages}
              className="inline-flex items-center gap-1 border border-slate-200 px-2 py-1 font-semibold transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      <PlatformAnnouncementModal
        open={Boolean(announcement)}
        title={announcement?.title || ''}
        body={announcement?.body || ''}
        priority={announcement?.priority}
        createdAt={announcement?.created_at}
        onClose={() => setAnnouncement(null)}
      />
    </div>
  );
}
