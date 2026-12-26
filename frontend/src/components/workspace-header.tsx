'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { Breadcrumbs } from './ui/breadcrumbs';
import { Bell, ChevronRight, LogOut, Search, Settings, Building2, Heart, ShieldCheck, MessageSquareWarning } from 'lucide-react';
import { getAvatarGradient, getFullImageUrl } from '@/lib/utils';
import { LogoutConfirmModal } from './logout-confirm-modal';
import { apiGet, apiPost } from '@/lib/api';
import {
  connectRealtime,
  disconnectRealtime,
  REALTIME_NOTIFICATION_EVENT,
} from '@/lib/realtime';
import { CompanyProfileGate } from './company-profile-gate';
import { PLATFORM_PANEL_NAMES } from '@/lib/admin-access';
import { FeedbackReportModal } from './feedback-report-modal';
import { PlatformAnnouncementModal } from './platform-announcement-modal';

interface HeaderNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  priority: string;
  is_read: boolean;
  action_data?: { action?: string; conversation_id?: string };
  created_at: string;
}

export function WorkspaceHeader({ variant = 'workspace' }: { variant?: 'workspace' | 'admin' } = {}) {
  const isAdmin = variant === 'admin';
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuthStore();
  const panelName = PLATFORM_PANEL_NAMES[user?.role || ''];
  const canOpenPlatformPanel = Boolean(panelName);
  const [dropdownOpen, setDropdownOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = React.useState(false);
  const [feedbackOpen, setFeedbackOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<HeaderNotification[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [notificationsFailed, setNotificationsFailed] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState<HeaderNotification | null>(null);
  const seenNotifications = React.useRef<Set<string> | null>(null);
  const notificationRequest = React.useRef(0);
  const soundContext = React.useRef<AudioContext | null>(null);

  React.useEffect(() => {
    if (isAdmin) return;
    const unlockSound = () => {
      try {
        if (typeof AudioContext === 'undefined') return;
        const context = soundContext.current ?? new AudioContext();
        soundContext.current = context;
        if (context.state === 'suspended') void context.resume().catch(() => {});
      } catch {
        // Audio is optional when the browser blocks it.
      }
    };
    window.addEventListener('pointerdown', unlockSound, { once: true });
    window.addEventListener('keydown', unlockSound, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('keydown', unlockSound);
      if (soundContext.current) void soundContext.current.close().catch(() => {});
      soundContext.current = null;
    };
  }, [isAdmin]);

  const playNotificationSound = React.useCallback(() => {
    if (isAdmin) return;
    try {
      if (localStorage.getItem('indnet_sound_alerts') === 'false') return;
      const context = soundContext.current;
      if (!context || context.state !== 'running') return;
      const tone = context.createOscillator();
      const volume = context.createGain();
      const now = context.currentTime;
      tone.frequency.value = 660;
      volume.gain.setValueAtTime(0, now);
      volume.gain.linearRampToValueAtTime(0.035, now + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      tone.connect(volume);
      volume.connect(context.destination);
      tone.onended = () => { tone.disconnect(); volume.disconnect(); };
      tone.start(now);
      tone.stop(now + 0.2);
    } catch {
      // Notification delivery must work even if audio is unavailable.
    }
  }, [isAdmin]);

  const loadNotifications = React.useCallback(async () => {
    if (!user?.id) return;
    const request = ++notificationRequest.current;
    try {
      const [items, count] = await Promise.all([
        apiGet<HeaderNotification[]>('/private/notifications'),
        apiGet<{ unread_count: number }>('/private/notifications/count'),
      ]);
      if (request !== notificationRequest.current) return;
      const currentIds = new Set(items.map(item => item.id));
      if (seenNotifications.current && items.some(item => !item.is_read && !seenNotifications.current!.has(item.id))) {
        playNotificationSound();
      }
      seenNotifications.current = currentIds;
      setNotifications(items || []);
      setUnreadCount(count.unread_count || 0);
      setNotificationsFailed(false);
    } catch {
      if (request === notificationRequest.current) setNotificationsFailed(true);
    }
  }, [playNotificationSound, user?.id]);

  React.useEffect(() => {
    seenNotifications.current = null;
    setNotifications([]);
    setUnreadCount(0);
    setNotificationsFailed(false);
    const reqRef = notificationRequest;
    loadNotifications();
    const id = window.setInterval(loadNotifications, 60000);
    return () => { window.clearInterval(id); reqRef.current++; };
  }, [loadNotifications]);

  // Realtime: open the gateway socket while logged in and refresh the badge
  // instantly on `notification:new`. The 60s poll above stays as the fallback.
  React.useEffect(() => {
    if (!user) {
      disconnectRealtime();
      return;
    }
    connectRealtime();
    const onRealtimeNotification = () => void loadNotifications();
    window.addEventListener(REALTIME_NOTIFICATION_EVENT, onRealtimeNotification);
    return () => {
      window.removeEventListener(REALTIME_NOTIFICATION_EVENT, onRealtimeNotification);
    };
  }, [user, loadNotifications]);

  const openNotification = async (notification: HeaderNotification) => {
    let markedRead = false;
    try {
      if (!notification.is_read) {
        await apiPost(`/private/notifications/${notification.id}/read`, {});
        markedRead = true;
      }
    } catch {
      // notification read failed silently
    }
    setNotifOpen(false);
    await loadNotifications();
    if (markedRead) {
      // Sync the sidebar unread pill immediately.
      window.dispatchEvent(new Event(REALTIME_NOTIFICATION_EVENT));
    }
    const action = notification.action_data?.action;
    if (
      String(notification.type || '').toLowerCase() === 'platform_broadcast'
    ) {
      // Announcements open in a focused reader; the dropdown closes first.
      setAnnouncement(notification);
      return;
    }
    if (action) {
      router.push(action);
      return;
    }
    // Chat notifications carry only the conversation id. Without this fallback
    // clicking a "New Message" row in the bell did nothing at all.
    const conversationId = notification.action_data?.conversation_id;
    if (conversationId) {
      router.push(
        `/workspace/chat?conversation_id=${encodeURIComponent(String(conversationId))}`,
      );
    }
  };

  React.useEffect(() => {
    if (isAdmin) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        router.push('/search');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [router, isAdmin]);

  return (
    <header className="hidden h-18 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-6 shadow-none lg:flex">
      <Breadcrumbs homeHref={isAdmin ? '/admin' : '/workspace'} />

      <div className="flex items-center gap-2">
        {canOpenPlatformPanel && !pathname.startsWith('/admin') && (
          <button
            onClick={() => router.push('/admin')}
            className="flex cursor-pointer items-center gap-2 rounded-none border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-all duration-150 hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            {panelName}
          </button>
        )}
        {!isAdmin && (
          <button
            onClick={() => router.push('/search')}
            className="hidden min-w-72 cursor-pointer items-center gap-2.5 rounded-none border border-slate-200 bg-white px-3 py-2 text-slate-500 transition-all duration-150 hover:border-slate-400 hover:text-slate-900 hover:bg-slate-50/50 md:flex"
          >
            <Search className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-semibold">Search marketplace...</span>
            <span className="ml-auto rounded-none border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-500 font-mono">Ctrl K</span>
          </button>
        )}

        <div className="relative">
          <button
            onClick={() => setNotifOpen(!notifOpen)}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-none transition-colors relative"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 min-w-5 border border-white bg-slate-900 px-1 text-[10px] font-bold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          {notifOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setNotifOpen(false)} />
              <div className="absolute right-0 top-full z-20 mt-1 w-72 rounded-none border border-slate-300 bg-white py-2 shadow-none animate-fade-in">
                <div className="px-4 py-2 border-b border-slate-200">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-bold text-slate-900">Notifications</p>
                    {unreadCount > 0 && (
                      <button
                        onClick={async () => {
                          try {
                            await apiPost('/private/notifications/read-all', {});
                            await loadNotifications();
                            window.dispatchEvent(new Event(REALTIME_NOTIFICATION_EVENT));
                          } catch {
                            setNotificationsFailed(true);
                          }
                        }}
                        className="text-[10px] font-bold text-slate-500 hover:text-slate-900"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                </div>
                {notificationsFailed ? (
                  <div role="alert" className="p-4 text-center text-sm text-slate-600">
                    <p>Could not update notifications.</p>
                    <button className="mt-2 font-semibold text-slate-900 underline" onClick={() => void loadNotifications()}>Retry</button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="p-4 text-center text-sm text-slate-500">
                    <div className="flex h-10 w-10 items-center justify-center rounded-none bg-slate-100 text-slate-700 mx-auto mb-2 border border-slate-200">
                      <Bell className="w-5 h-5" />
                    </div>
                    <p className="font-bold text-slate-700">No new notifications</p>
                    <p className="text-xs mt-1 text-slate-400">New sourcing activity will show up here</p>
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.slice(0, 8).map((notification) => {
                      const isAnnouncement =
                        String(notification.type || '').toLowerCase() ===
                        'platform_broadcast';
                      const notificationType = String(
                        notification.type || '',
                      ).toLowerCase();
                      const isSellerAlert =
                        notificationType.includes('seller_onboarding') ||
                        notificationType.startsWith(
                          'product_listing_campaign_',
                        );
                      return (
                        <button
                          key={notification.id}
                          onClick={() => openNotification(notification)}
                          className={`block w-full px-4 py-3 text-left hover:bg-slate-50 ${
                            isAnnouncement
                              ? 'border-l-2 border-l-slate-900 bg-slate-50/70'
                              : isSellerAlert
                                ? 'border-l-2 border-l-amber-500 bg-amber-50/70 hover:bg-amber-50'
                                : ''
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <span
                              className={`mt-1 h-2 w-2 shrink-0 ${
                                isSellerAlert && !notification.is_read
                                  ? 'bg-amber-600'
                                  : notification.is_read
                                    ? 'bg-slate-200'
                                    : 'bg-slate-900'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-xs font-bold text-slate-900">
                                  {notification.title}
                                </p>
                                {isAnnouncement && (
                                  <span className="shrink-0 border border-slate-900 bg-slate-900 px-1 py-0 text-[8px] font-bold uppercase tracking-wider text-white">
                                    Platform
                                  </span>
                                )}
                                {isSellerAlert && (
                                  <span className="shrink-0 border border-amber-300 bg-amber-100 px-1 py-0 text-[8px] font-bold uppercase tracking-wider text-amber-800">
                                    Action needed
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                                {notification.body}
                              </p>
                              <p className="mt-1 text-[10px] font-semibold text-slate-400">
                                {new Date(notification.created_at).toLocaleString()}
                              </p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
                <Link
                  href="/workspace/notifications"
                  prefetch={false}
                  onClick={() => setNotifOpen(false)}
                  className="flex items-center justify-center gap-1 px-4 py-2 text-xs text-slate-900 font-bold hover:bg-slate-50 hover:text-slate-950 transition-colors text-center border-t border-slate-200"
                >
                  View all notifications
                  <ChevronRight className="h-3 w-3 text-slate-500" />
                </Link>
              </div>
            </>
          )}
        </div>

        <div className="relative">
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2 p-1 hover:bg-slate-100 rounded-full transition-colors"
          >
            <div className={`flex h-8 w-8 items-center justify-center rounded-full overflow-hidden ${user?.avatar_url ? 'bg-white' : getAvatarGradient(user?.first_name, user?.last_name)} font-bold text-xs border border-slate-200 shadow-sm`}>
              {user?.avatar_url ? (
                <img src={getFullImageUrl(user.avatar_url)} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <span>
                  {user?.first_name?.[0]}{user?.last_name?.[0]}
                </span>
              )}
            </div>
            <div className="hidden sm:block text-left pr-1">
              <p className="text-sm font-bold text-slate-900 leading-tight">
                {user?.first_name} {user?.last_name}
              </p>
              <p className="text-[10px] font-semibold text-slate-500">{user?.email}</p>
            </div>
          </button>

          {dropdownOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setDropdownOpen(false)} />
              <div className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-none border border-slate-300 py-1.5 z-20 animate-fade-in">
                <div className="px-4 py-2 border-b border-slate-200">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {user?.first_name} {user?.last_name}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                </div>
                {!isAdmin && (
                <CompanyProfileGate
                  organizationId={user?.organization_id}
                  onBeforeOpen={() => setDropdownOpen(false)}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors rounded-none border-b border-slate-100"
                >
                  <Building2 className="w-4 h-4 text-slate-400" /> View Public Profile
                </CompanyProfileGate>
                )}
                {!isAdmin && (
                <a
                  href="/workspace/discovery#favorite-products"
                  className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors rounded-none border-b border-slate-100"
                >
                  <Heart className="w-4 h-4 text-slate-400" /> Favorite Products
                </a>
                )}
                {!isAdmin && (
                <a
                  href="/workspace/settings"
                  className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors rounded-none border-b border-slate-100"
                >
                  <Settings className="w-4 h-4 text-slate-400" /> Settings
                </a>
                )}
                {!isAdmin && (
                  <button
                    onClick={() => { setDropdownOpen(false); setFeedbackOpen(true); }}
                    className="flex w-full items-center gap-2 border-b border-slate-100 px-4 py-2.5 text-left text-sm text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                  >
                    <MessageSquareWarning className="h-4 w-4 text-slate-400" /> Report a problem
                  </button>
                )}
                {isAdmin && (
                <a
                  href="/workspace"
                  className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors rounded-none border-b border-slate-100"
                >
                  <Building2 className="w-4 h-4 text-slate-400" /> Business Workspace
                </a>
                )}
                <button
                  onClick={() => {
                    setDropdownOpen(false);
                    setLogoutConfirmOpen(true);
                  }}
                  className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors w-full text-left rounded-none"
                >
                  <LogOut className="w-4 h-4 text-slate-400" /> Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <LogoutConfirmModal 
        isOpen={logoutConfirmOpen} 
        onClose={() => setLogoutConfirmOpen(false)} 
        onConfirm={logout} 
      />
      <FeedbackReportModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <PlatformAnnouncementModal
        open={Boolean(announcement)}
        title={announcement?.title || ''}
        body={announcement?.body || ''}
        priority={announcement?.priority}
        createdAt={announcement?.created_at}
        onClose={() => setAnnouncement(null)}
      />
    </header>
  );
}
