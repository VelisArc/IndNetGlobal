'use client';

export interface PWAConfig {
  name: string;
  shortName: string;
  description: string;
  themeColor: string;
  backgroundColor: string;
  display: 'standalone' | 'fullscreen' | 'minimal-ui' | 'browser';
  orientation: 'portrait' | 'landscape' | 'any';
  startUrl: string;
  scope: string;
  icons: PWAIcon[];
  shortcuts: PWAShorcut[];
  categories: string[];
  screenshots: PWAScreenshot[];
  preferRelatedApplications: boolean;
  relatedApplications: RelatedApplication[];
}

export interface PWAIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: 'any' | 'maskable' | 'monochrome';
}

export interface PWAShorcut {
  name: string;
  shortName: string;
  description: string;
  url: string;
  icons: PWAIcon[];
}

export interface PWAScreenshot {
  src: string;
  sizes: string;
  type: string;
  formFactor: 'wide' | 'narrow';
  label: string;
}

export interface RelatedApplication {
  platform: 'play' | 'itunes' | 'webapp';
  url: string;
  id?: string;
}

export interface OfflineConfig {
  strategy: 'cacheFirst' | 'networkFirst' | 'staleWhileRevalidate' | 'cacheOnly' | 'networkOnly';
  cacheName: string;
  maxAgeSeconds: number;
  maxEntries: number;
  purgeOnQuotaError: boolean;
  routes: OfflineRoute[];
}

export interface OfflineRoute {
  pattern: string | RegExp;
  strategy: 'cacheFirst' | 'networkFirst' | 'staleWhileRevalidate';
  cacheName: string;
  expiration?: { maxAgeSeconds: number; maxEntries: number };
  plugins?: string[];
}

export interface BackgroundSyncConfig {
  tag: string;
  minInterval: number;
  maxRetries: number;
  retryDelay: number;
  events: string[];
}

export interface PushNotificationConfig {
  vapidKey: string;
  permissionPromptDelay: number;
  topics: PushTopic[];
  defaultOptions: PushNotificationOptions;
}

export interface PushTopic {
  name: string;
  title: string;
  description: string;
  icon: string;
  badge: string;
  actions: NotificationAction[];
  requireInteraction: boolean;
  silent: boolean;
}

export interface NotificationAction {
  action: string;
  title: string;
  icon?: string;
}

export interface DeviceInfo {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isPWA: boolean;
  isOnline: boolean;
  screenWidth: number;
  screenHeight: number;
  pixelRatio: number;
  orientation: 'portrait' | 'landscape';
  touchSupport: boolean;
  connectionType?: string;
  batteryLevel?: number;
  isCharging?: boolean;
}

export interface NetworkStatus {
  online: boolean;
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
}

export interface SyncStatus {
  pending: number;
  lastSync: Date | null;
  nextSync: Date | null;
  isSyncing: boolean;
  errors: SyncError[];
}

export interface SyncError {
  id: string;
  operation: string;
  entity: string;
  entityId: string;
  error: string;
  timestamp: Date;
  retryCount: number;
  maxRetries: number;
}

export interface OfflineAction {
  id: string;
  type: 'create' | 'update' | 'delete' | 'custom';
  entity: string;
  entityId?: string;
  data: any;
  timestamp: Date;
  retryCount: number;
  status: 'pending' | 'syncing' | 'synced' | 'failed';
  priority: 'low' | 'normal' | 'high' | 'critical';
  /** Last synchronisation failure message, kept for the offline queue UI. */
  error?: string;
}

/**
 * `vibrate` is supported by Chromium-based browsers but is missing from the
 * DOM `NotificationOptions` type, so the platform options are declared here.
 */
export type PushNotificationOptions = NotificationOptions & {
  vibrate?: number[];
  renotify?: boolean;
};

export interface PWAManifest {
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  display: string;
  background_color: string;
  theme_color: string;
  orientation: string;
  scope: string;
  icons: PWAIcon[];
  shortcuts: PWAShorcut[];
  categories: string[];
  screenshots: PWAScreenshot[];
  prefer_related_applications: boolean;
  related_applications: RelatedApplication[];
}

export const DEFAULT_PWA_CONFIG: PWAConfig = {
  name: 'IndNetGlobal',
  shortName: 'IndNet',
  description: 'Your B2B procurement and supply chain platform',
  themeColor: '#0f172a',
  backgroundColor: '#ffffff',
  display: 'standalone',
  orientation: 'portrait',
  startUrl: '/workspace',
  scope: '/',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    {
      name: 'Search Products',
      shortName: 'Search',
      description: 'Find products and suppliers',
      url: '/search',
      icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }],
    },
    {
      name: 'My Orders',
      shortName: 'Orders',
      description: 'View purchase orders',
      url: '/workspace/orders',
      icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }],
    },
    {
      name: 'Inbox',
      shortName: 'Messages',
      description: 'Check messages and notifications',
      url: '/workspace/chat',
      icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }],
    },
    {
      name: 'Analytics',
      shortName: 'Analytics',
      description: 'View procurement analytics',
      url: '/workspace/analytics',
      icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }],
    },
  ],
  categories: ['business', 'productivity', 'finance'],
  screenshots: [
    { src: '/screenshots/dashboard-wide.png', sizes: '1280x720', type: 'image/png', formFactor: 'wide', label: 'Dashboard' },
    { src: '/screenshots/search-narrow.png', sizes: '750x1334', type: 'image/png', formFactor: 'narrow', label: 'Product Search' },
  ],
  preferRelatedApplications: false,
  relatedApplications: [],
};

export const DEFAULT_OFFLINE_CONFIG: OfflineConfig = {
  strategy: 'staleWhileRevalidate',
  cacheName: 'indnet-offline-v1',
  maxAgeSeconds: 60 * 60 * 24 * 30,
  maxEntries: 500,
  purgeOnQuotaError: true,
  routes: [
    { pattern: '/api/v1/', strategy: 'networkFirst', cacheName: 'api-cache', expiration: { maxAgeSeconds: 300, maxEntries: 100 } },
    { pattern: '/workspace/', strategy: 'staleWhileRevalidate', cacheName: 'workspace-cache', expiration: { maxAgeSeconds: 3600, maxEntries: 50 } },
    { pattern: '/search', strategy: 'networkFirst', cacheName: 'search-cache', expiration: { maxAgeSeconds: 60, maxEntries: 20 } },
    { pattern: '\\.(png|jpg|jpeg|svg|gif|webp|ico)$', strategy: 'cacheFirst', cacheName: 'image-cache', expiration: { maxAgeSeconds: 60 * 60 * 24 * 30, maxEntries: 200 } },
    { pattern: '\\.(js|css|woff|woff2|ttf|eot)$', strategy: 'cacheFirst', cacheName: 'static-cache', expiration: { maxAgeSeconds: 60 * 60 * 24 * 365, maxEntries: 100 } },
  ],
};

export const DEFAULT_BACKGROUND_SYNC_CONFIG: BackgroundSyncConfig = {
  tag: 'indnet-sync',
  minInterval: 60 * 15,
  maxRetries: 3,
  retryDelay: 5000,
  events: ['offline-action', 'data-sync', 'notification-send'],
};

export const DEFAULT_PUSH_CONFIG: PushNotificationConfig = {
  vapidKey: 'BLx...',
  permissionPromptDelay: 30000,
  topics: [
    {
      name: 'orders',
      title: 'Order Updates',
      description: 'Purchase order status changes',
      icon: '/icons/order.png',
      badge: '/icons/badge.png',
      actions: [{ action: 'view', title: 'View Order' }, { action: 'approve', title: 'Approve' }],
      requireInteraction: true,
      silent: false,
    },
    {
      name: 'deliveries',
      title: 'Delivery Notifications',
      description: 'Shipment tracking updates',
      icon: '/icons/delivery.png',
      badge: '/icons/badge.png',
      actions: [{ action: 'track', title: 'Track Shipment' }],
      requireInteraction: false,
      silent: false,
    },
    {
      name: 'approvals',
      title: 'Approval Requests',
      description: 'Pending approvals requiring action',
      icon: '/icons/approval.png',
      badge: '/icons/badge.png',
      actions: [{ action: 'approve', title: 'Approve' }, { action: 'reject', title: 'Reject' }],
      requireInteraction: true,
      silent: false,
    },
    {
      name: 'messages',
      title: 'New Messages',
      description: 'Chat and inquiry messages',
      icon: '/icons/message.png',
      badge: '/icons/badge.png',
      actions: [{ action: 'reply', title: 'Reply' }],
      requireInteraction: false,
      silent: false,
    },
  ],
  defaultOptions: {
    icon: '/icon-192.png',
    badge: '/icon-72.png',
    vibrate: [200, 100, 200],
    tag: 'indnet-notification',
    renotify: true,
  },
};

export function getDeviceInfo(): DeviceInfo {
  if (typeof window === 'undefined') {
    return {
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      isIOS: false,
      isAndroid: false,
      isPWA: false,
      isOnline: true,
      screenWidth: 1920,
      screenHeight: 1080,
      pixelRatio: 1,
      orientation: 'landscape',
      touchSupport: false,
    };
  }

  const ua = navigator.userAgent;
  const width = window.screen.width;
  const height = window.screen.height;
  const pixelRatio = window.devicePixelRatio || 1;

  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  const isMobile = isIOS || isAndroid || width < 768;
  const isTablet = (isIOS && /iPad/.test(ua)) || (isAndroid && !/Mobile/.test(ua)) || (width >= 768 && width < 1024);
  const isDesktop = !isMobile && !isTablet;
  const isPWA = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true;
  const isOnline = navigator.onLine;
  const orientation = width > height ? 'landscape' : 'portrait';
  const touchSupport = navigator.maxTouchPoints > 0;

  let connectionType: string | undefined;
  let batteryLevel: number | undefined;
  let isCharging: boolean | undefined;

  if ('connection' in navigator) {
    const conn = (navigator as any).connection;
    connectionType = conn.effectiveType;
  }

  if ('getBattery' in navigator) {
    (navigator as any).getBattery().then((battery: any) => {
      batteryLevel = battery.level * 100;
      isCharging = battery.charging;
    });
  }

  return {
    isMobile,
    isTablet,
    isDesktop,
    isIOS,
    isAndroid,
    isPWA,
    isOnline,
    screenWidth: width,
    screenHeight: height,
    pixelRatio,
    orientation,
    touchSupport,
    connectionType,
    batteryLevel,
    isCharging,
  };
}

export function getNetworkStatus(): NetworkStatus {
  if (typeof window === 'undefined') {
    return { online: true };
  }

  const status: NetworkStatus = { online: navigator.onLine };

  if ('connection' in navigator) {
    const conn = (navigator as any).connection;
    status.effectiveType = conn.effectiveType;
    status.downlink = conn.downlink;
    status.rtt = conn.rtt;
    status.saveData = conn.saveData;
  }

  return status;
}

export function isOnline(): boolean {
  return typeof window !== 'undefined' && navigator.onLine;
}

export function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }

  return navigator.serviceWorker.register('/sw.js', { scope: '/' })
    .then((registration) => {
      console.log('SW registered:', registration.scope);
      return registration;
    })
    .catch((error) => {
      console.error('SW registration failed:', error);
      return null;
    });
}

export function unregisterServiceWorker(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(false);
  }

  return navigator.serviceWorker.getRegistrations()
    .then((registrations) => {
      return Promise.all(registrations.map((reg) => reg.unregister()))
        .then(() => true);
    });
}

export function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return Promise.resolve('denied' as NotificationPermission);
  }

  return Notification.requestPermission();
}

export function subscribeToPush(vapidKey: string): Promise<PushSubscription | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return Promise.resolve(null);
  }

  return navigator.serviceWorker.ready
    .then((registration) => {
      return registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
    })
    .catch((error) => {
      console.error('Push subscription failed:', error);
      return null;
    });
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function showLocalNotification(title: string, options: PushNotificationOptions = {}): Notification | null {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return null;
  }

  const defaultOptions: PushNotificationOptions = {
    icon: '/icon-192.png',
    badge: '/icon-72.png',
    vibrate: [200, 100, 200],
    tag: 'indnet-notification',
    renotify: true,
    ...options,
  };

  return new Notification(title, defaultOptions);
}

export function queueOfflineAction(action: Omit<OfflineAction, 'id' | 'timestamp' | 'retryCount' | 'status'>): string {
  const id = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const offlineAction: OfflineAction = {
    ...action,
    id,
    timestamp: new Date(),
    retryCount: 0,
    status: 'pending',
  };

  if (typeof window !== 'undefined') {
    const existing = JSON.parse(localStorage.getItem('indnet-offline-actions') || '[]');
    existing.push(offlineAction);
    localStorage.setItem('indnet-offline-actions', JSON.stringify(existing));
  }

  return id;
}

export function getOfflineActions(): OfflineAction[] {
  if (typeof window === 'undefined') return [];
  return JSON.parse(localStorage.getItem('indnet-offline-actions') || '[]');
}

export function clearOfflineActions(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('indnet-offline-actions');
  }
}

export function updateOfflineActionStatus(id: string, status: OfflineAction['status'], error?: string): void {
  if (typeof window === 'undefined') return;

  const actions = getOfflineActions();
  const action = actions.find(a => a.id === id);
  if (action) {
    action.status = status;
    if (error) action.error = error;
    localStorage.setItem('indnet-offline-actions', JSON.stringify(actions));
  }
}

export function installPrompt(): Promise<BeforeInstallPromptEvent | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(null);
      return;
    }

    let deferredPrompt: BeforeInstallPromptEvent | null = null;

    const handler = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      resolve(deferredPrompt);
    };

    window.addEventListener('beforeinstallprompt', handler);

    setTimeout(() => {
      window.removeEventListener('beforeinstallprompt', handler);
      resolve(deferredPrompt);
    }, 5000);
  });
}

export function promptInstall(deferredPrompt: BeforeInstallPromptEvent): Promise<boolean> {
  return deferredPrompt.prompt().then(() => deferredPrompt.userChoice).then((choice) => choice.outcome === 'accepted');
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function addToHomeScreen(): Promise<boolean> {
  return installPrompt().then((prompt) => {
    if (prompt) return promptInstall(prompt);
    return false;
  });
}

export function isAppInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true;
}

export function getInstallPromptState(): 'supported' | 'dismissed' | 'installed' | 'unsupported' {
  if (typeof window === 'undefined') return 'unsupported';
  if (isAppInstalled()) return 'installed';
  if ('BeforeInstallPromptEvent' in window) return 'supported';
  return 'unsupported';
}