import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppVersionEntity } from '../entities/app-version.entity';

export interface PwaManifest {
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  display: 'fullscreen' | 'standalone' | 'minimal-ui' | 'browser';
  background_color: string;
  theme_color: string;
  orientation: 'portrait' | 'landscape' | 'any';
  scope: string;
  icons: Array<{
    src: string;
    sizes: string;
    type: string;
    purpose?: 'any' | 'maskable' | 'monochrome';
  }>;
  screenshots?: Array<{
    src: string;
    sizes: string;
    type: string;
    form_factor?: 'wide' | 'narrow';
    label?: string;
  }>;
  categories?: string[];
  shortcuts?: Array<{
    name: string;
    short_name: string;
    description: string;
    url: string;
    icons: Array<{ src: string; sizes: string }>;
  }>;
  prefer_related_applications?: boolean;
  related_applications?: Array<{
    platform: 'play' | 'itunes' | 'webapp';
    url: string;
    id?: string;
  }>;
}

@Injectable()
export class PwaManifestService {
  constructor(
    @InjectRepository(AppVersionEntity)
    private readonly appVersionRepo: Repository<AppVersionEntity>,
  ) {}

  generateManifest(organizationId?: string, language = 'en'): PwaManifest {
    const baseManifest: PwaManifest = {
      name: 'IndNetGlobal - B2B Procurement Platform',
      short_name: 'IndNetGlobal',
      description: 'Discover suppliers, manage procurement, and streamline your supply chain',
      start_url: '/workspace',
      display: 'standalone',
      background_color: '#ffffff',
      theme_color: '#1e40af',
      orientation: 'any',
      scope: '/',
      icons: [
        {
          src: '/icons/icon-72x72.png',
          sizes: '72x72',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icons/icon-96x96.png',
          sizes: '96x96',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icons/icon-128x128.png',
          sizes: '128x128',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icons/icon-144x144.png',
          sizes: '144x144',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icons/icon-152x152.png',
          sizes: '152x152',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icons/icon-192x192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icons/icon-384x384.png',
          sizes: '384x384',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icons/icon-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icons/maskable-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
      screenshots: [
        {
          src: '/screenshots/dashboard-wide.png',
          sizes: '1280x720',
          type: 'image/png',
          form_factor: 'wide',
          label: 'Dashboard overview',
        },
        {
          src: '/screenshots/catalog-narrow.png',
          sizes: '750x1334',
          type: 'image/png',
          form_factor: 'narrow',
          label: 'Product catalog',
        },
        {
          src: '/screenshots/orders-wide.png',
          sizes: '1280x720',
          type: 'image/png',
          form_factor: 'wide',
          label: 'Order management',
        },
      ],
      categories: ['business', 'productivity', 'finance'],
      shortcuts: [
        {
          name: 'New Order',
          short_name: 'Order',
          description: 'Create a new purchase order',
          url: '/workspace/procurement/orders/new',
          icons: [{ src: '/icons/shortcut-order.png', sizes: '192x192' }],
        },
        {
          name: 'Catalog',
          short_name: 'Catalog',
          description: 'Browse product catalog',
          url: '/workspace/catalog',
          icons: [{ src: '/icons/shortcut-catalog.png', sizes: '192x192' }],
        },
        {
          name: 'Inbox',
          short_name: 'Inbox',
          description: 'Check messages and notifications',
          url: '/workspace/chat',
          icons: [{ src: '/icons/shortcut-chat.png', sizes: '192x192' }],
        },
      ],
      prefer_related_applications: false,
    };

    // Customize for organization if provided
    if (organizationId) {
      baseManifest.name = `IndNetGlobal - ${organizationId}`;
      baseManifest.start_url = `/workspace?org=${organizationId}`;
      baseManifest.scope = `/workspace?org=${organizationId}`;
    }

    return baseManifest;
  }

  async getLatestVersion(platform: string): Promise<AppVersionEntity | null> {
    return this.appVersionRepo.findOne({
      where: { platform, is_active: true },
      order: { created_at: 'DESC' },
    });
  }

  async checkForUpdate(
    platform: string,
    currentVersion: string,
    currentBuildNumber: string
  ): Promise<{
    updateAvailable: boolean;
    latestVersion: AppVersionEntity | null;
    isMandatory: boolean;
  }> {
    const latest = await this.getLatestVersion(platform);

    if (!latest) {
      return { updateAvailable: false, latestVersion: null, isMandatory: false };
    }

    const isNewer = this.compareVersions(latest.version, currentVersion) > 0 ||
      (latest.version === currentVersion && this.compareBuildNumbers(latest.build_number, currentBuildNumber) > 0);

    return {
      updateAvailable: isNewer,
      latestVersion: isNewer ? latest : null,
      isMandatory: latest.is_mandatory,
    };
  }

  private compareVersions(v1: string, v2: string): number {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);

    for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
      const p1 = parts1[i] || 0;
      const p2 = parts2[i] || 0;
      if (p1 !== p2) return p1 - p2;
    }
    return 0;
  }

  private compareBuildNumbers(b1: string, b2: string): number {
    return parseInt(b1, 10) - parseInt(b2, 10);
  }

  async createAppVersion(data: Partial<AppVersionEntity>): Promise<AppVersionEntity> {
    const version = this.appVersionRepo.create(data);
    return this.appVersionRepo.save(version);
  }

  async getAppVersions(platform?: string): Promise<AppVersionEntity[]> {
    const query = this.appVersionRepo.createQueryBuilder('v').orderBy('v.created_at', 'DESC');
    if (platform) {
      query.where('v.platform = :platform', { platform });
    }
    return query.getMany();
  }

  async deprecateVersion(id: string): Promise<void> {
    await this.appVersionRepo.update(id, {
      is_active: false,
      deprecation_date: new Date(),
    });
  }

  generateServiceWorkerConfig(): string {
    return `
// Service Worker Configuration
const CACHE_NAME = 'indnetglobal-v${Date.now()}';
const STATIC_ASSETS = [
  '/',
  '/workspace',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

const CACHE_STRATEGIES = {
  static: 'cache-first',
  api: 'network-first',
  images: 'cache-first',
  fonts: 'cache-first',
};

const OFFLINE_FALLBACK = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET requests
  if (event.request.method !== 'GET') return;

  // Skip external requests
  if (url.origin !== location.origin) return;

  const path = url.pathname;

  // API requests - network first with cache fallback
  if (path.startsWith('/api/')) {
    event.respondWith(networkFirstStrategy(event.request));
    return;
  }

  // Static assets - cache first
  if (path.match(/\\.(js|css|png|jpg|jpeg|gif|svg|woff|woff2|ttf|eot)$/)) {
    event.respondWith(cacheFirstStrategy(event.request));
    return;
  }

  // Navigation requests - network first with offline fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(networkFirstWithOfflineFallback(event.request));
    return;
  }

  // Default - network first
  event.respondWith(networkFirstStrategy(event.request));
});

async function cacheFirstStrategy(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    return new Response('Offline', { status: 503 });
  }
}

async function networkFirstStrategy(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    return cached || new Response('Offline', { status: 503 });
  }
}

async function networkFirstWithOfflineFallback(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return cache.match(OFFLINE_FALLBACK);
  }
}

// Background Sync
self.addEventListener('sync', (event) => {
  if (event.tag.startsWith('sync-')) {
    event.waitUntil(doBackgroundSync(event.tag));
  }
});

async function doBackgroundSync(tag) {
  // Trigger sync with backend
  const clients = await self.clients.matchAll();
  clients.forEach((client) => {
    client.postMessage({ type: 'BACKGROUND_SYNC', tag });
  });
}

// Push Notifications
self.addEventListener('push', (event) => {
  if (!event.data) return;

  const data = event.data.json();
  const options = {
    body: data.body,
    icon: data.icon,
    badge: data.badge,
    image: data.image,
    data: data.data,
    actions: data.actions,
    tag: data.tag,
    renotify: data.renotify,
    requireInteraction: data.requireInteraction,
    silent: data.silent,
    vibrate: data.vibrate,
    timestamp: data.timestamp,
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action) {
    // Handle action buttons
    event.waitUntil(handleNotificationAction(event.action, event.notification.data));
  } else {
    // Default click - open app
    event.waitUntil(
      clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          if (client.url.includes('/workspace') && 'focus' in client) {
            return client.focus();
          }
        }
        return clients.openWindow('/workspace');
      })
    );
  }
});

async function handleNotificationAction(action, data) {
  switch (action) {
    case 'view':
      return clients.openWindow(data.url || '/workspace');
    case 'dismiss':
      return;
    default:
      return clients.openWindow('/workspace');
  }
}

// Periodic Background Sync
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'periodic-sync') {
    event.waitUntil(doPeriodicSync());
  }
});

async function doPeriodicSync() {
  const clients = await self.clients.matchAll();
  clients.forEach((client) => {
    client.postMessage({ type: 'PERIODIC_SYNC' });
  });
}
`;
  }
}