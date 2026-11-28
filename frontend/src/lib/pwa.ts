'use client';

import { useEffect, useState, useCallback } from 'react';

export interface PWAInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PWAState {
  isInstallable: boolean;
  isInstalled: boolean;
  isOnline: boolean;
  installPrompt: PWAInstallPromptEvent | null;
  registration: ServiceWorkerRegistration | null;
  updateAvailable: boolean;
}

export interface PWANotificationAction {
  action: string;
  title: string;
  icon?: string;
}

export interface PWANotificationOptions {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  image?: string;
  tag?: string;
  data?: any;
  actions?: PWANotificationAction[];
  requireInteraction?: boolean;
  silent?: boolean;
  vibrate?: number[];
  timestamp?: number;
}

export interface BackgroundSyncOptions {
  tag: 'background-sync-cache-cleanup';
}

const PUBLIC_CACHE_PATHS = new Set(['/', '/login', '/register', '/manifest.json', '/offline.html']);

function isPublicCacheablePath(pathname: string): boolean {
  return (
    PUBLIC_CACHE_PATHS.has(pathname) ||
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/static/') ||
    pathname.startsWith('/icons/')
  );
}

class PWAManager {
  private state: PWAState = {
    isInstallable: false,
    isInstalled: false,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    installPrompt: null,
    registration: null,
    updateAvailable: false,
  };

  private listeners: Set<(state: PWAState) => void> = new Set();
  private swRegistration: ServiceWorkerRegistration | null = null;
  private updateCheckInterval: NodeJS.Timeout | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.initialize();
    }
  }

  private async initialize() {
    // Check if already installed
    this.state.isInstalled = this.isStandalone();

    // Listen for online/offline events
    window.addEventListener('online', () => this.handleOnlineStatusChange(true));
    window.addEventListener('offline', () => this.handleOnlineStatusChange(false));

    // Listen for install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.state.installPrompt = e as PWAInstallPromptEvent;
      this.state.isInstallable = true;
      this.notifyListeners();
    });

    // Listen for app installed
    window.addEventListener('appinstalled', () => {
      this.state.isInstalled = true;
      this.state.isInstallable = false;
      this.state.installPrompt = null;
      this.notifyListeners();
    });

    // Register service worker
    await this.registerServiceWorker();

    // Check for updates periodically
    this.startUpdateChecks();
  }

  private isStandalone(): boolean {
    return window.matchMedia('(display-mode: standalone)').matches ||
           (window.navigator as any).standalone === true ||
           document.referrer.includes('android-app://');
  }

  private handleOnlineStatusChange(isOnline: boolean) {
    this.state.isOnline = isOnline;
    this.notifyListeners();
  }

  private async registerServiceWorker(): Promise<void> {
    if (!('serviceWorker' in navigator)) {
      console.warn('Service Worker not supported');
      return;
    }

    try {
      const registration = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
      });

      this.state.registration = registration;
      this.swRegistration = registration;

      // Handle service worker updates
      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (newWorker) {
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              this.state.updateAvailable = true;
              this.notifyListeners();
            }
          });
        }
      });

      // Listen for controller change
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        window.location.reload();
      });

      console.log('Service Worker registered:', registration.scope);
    } catch (error) {
      console.error('Service Worker registration failed:', error);
    }
  }

  private startUpdateChecks() {
    // Check for updates every 30 minutes
    this.updateCheckInterval = setInterval(() => {
      this.checkForUpdates();
    }, 30 * 60 * 1000);
  }

  async checkForUpdates(): Promise<boolean> {
    if (!this.swRegistration) return false;

    try {
      await this.swRegistration.update();
      return this.state.updateAvailable;
    } catch (error) {
      console.error('Update check failed:', error);
      return false;
    }
  }

  async applyUpdate(): Promise<void> {
    if (!this.swRegistration || !this.state.updateAvailable) return;

    const waitingWorker = this.swRegistration.waiting;
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    }
  }

  async install(): Promise<boolean> {
    if (!this.state.installPrompt) return false;

    try {
      await this.state.installPrompt.prompt();
      const choice = await this.state.installPrompt.userChoice;

      if (choice.outcome === 'accepted') {
        this.state.isInstalled = true;
        this.state.isInstallable = false;
        this.state.installPrompt = null;
        this.notifyListeners();
        return true;
      }
      return false;
    } catch (error) {
      console.error('Install failed:', error);
      return false;
    }
  }

  // Notification methods
  async requestNotificationPermission(): Promise<NotificationPermission> {
    if (!('Notification' in window)) {
      console.warn('Notifications not supported');
      return 'denied';
    }

    const permission = await Notification.requestPermission();
    return permission;
  }

  async showNotification(options: PWANotificationOptions): Promise<void> {
    const permission = await this.requestNotificationPermission();
    if (permission !== 'granted') {
      console.warn('Notification permission not granted');
      return;
    }

    if (!this.swRegistration) {
      console.warn('Service Worker not registered');
      return;
    }

    const notificationOptions: NotificationOptions & {
      image?: string;
      actions?: PWANotificationAction[];
      vibrate?: number[];
      timestamp?: number;
    } = {
      body: options.body,
      icon: options.icon || '/icons/icon-192x192.png',
      badge: options.badge || '/icons/badge-72x72.png',
      image: options.image,
      tag: options.tag,
      data: options.data,
      actions: options.actions,
      requireInteraction: options.requireInteraction,
      silent: options.silent,
      vibrate: options.vibrate || [200, 100, 200],
      timestamp: options.timestamp || Date.now(),
    };
    await this.swRegistration.showNotification(options.title, notificationOptions);
  }

  // Background sync
  async registerBackgroundSync(options: BackgroundSyncOptions): Promise<void> {
    if (!this.swRegistration) {
      throw new Error('Service Worker is not registered.');
    }

    const registration = this.swRegistration as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    };
    if (!registration.sync) {
      throw new Error('Background Sync is not supported by this browser.');
    }

    await registration.sync.register(options.tag);
  }

  // Cache management
  async cacheUrls(urls: string[]): Promise<void> {
    if (!this.swRegistration) return;

    const safeUrls = urls.map((value) => new URL(value, window.location.origin));
    if (safeUrls.some((url) => url.origin !== window.location.origin || !isPublicCacheablePath(url.pathname))) {
      throw new Error('Only same-origin public pages and static assets can be cached for offline use.');
    }

    const cache = await caches.open('indnetglobal-static-v3');
    await cache.addAll([...new Set(safeUrls.map((url) => url.href))]);
  }

  async clearCache(cacheName?: string): Promise<void> {
    if (cacheName) {
      if (cacheName.startsWith('indnetglobal-')) await caches.delete(cacheName);
    } else {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.filter(name => name.startsWith('indnetglobal-')).map(name => caches.delete(name)));
    }
  }

  async getCacheStatus(): Promise<Record<string, { count: number; urls: string[] }>> {
    const cacheNames = (await caches.keys()).filter(name => name.startsWith('indnetglobal-'));
    const status: Record<string, { count: number; urls: string[] }> = {};

    for (const name of cacheNames) {
      const cache = await caches.open(name);
      const keys = await cache.keys();
      status[name] = { count: keys.length, urls: keys.map(k => k.url) };
    }

    return status;
  }

  // Share target
  async share(data: { title?: string; text?: string; url?: string; files?: File[] }): Promise<boolean> {
    if (!navigator.share) {
      console.warn('Web Share API not supported');
      return false;
    }

    try {
      await navigator.share(data);
      return true;
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        console.error('Share failed:', error);
      }
      return false;
    }
  }

  // File handling
  async handleFiles(files: File[]): Promise<void> {
    // Store files in IndexedDB for offline access
    const db = await this.openFilesDB();

    try {
      const records = await Promise.all(files.map(async (file) => {
        const data = await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (reader.result instanceof ArrayBuffer) resolve(reader.result);
            else reject(new Error(`Could not read ${file.name} as binary data.`));
          };
          reader.onerror = () => reject(reader.error ?? new Error(`Could not read ${file.name}.`));
          reader.readAsArrayBuffer(file);
        });

        return {
          name: file.name,
          type: file.type,
          size: file.size,
          lastModified: file.lastModified,
          data,
          timestamp: Date.now(),
        };
      }));

      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction('files', 'readwrite');
        const store = transaction.objectStore('files');
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error ?? new Error('File storage was aborted.'));
        records.forEach((record) => store.put(record));
      });
    } finally {
      db.close();
    }
  }

  private async openFilesDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('indnetglobal-files', 1);
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains('files')) {
          const store = db.createObjectStore('files', { keyPath: 'name' });
          store.createIndex('timestamp', 'timestamp');
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // State management
  getState(): PWAState {
    return { ...this.state };
  }

  subscribe(listener: (state: PWAState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => listener(this.getState()));
  }

  destroy(): void {
    if (this.updateCheckInterval) {
      clearInterval(this.updateCheckInterval);
    }
    this.listeners.clear();
  }
}

// Singleton instance
let pwaManagerInstance: PWAManager | null = null;

export function getPWAManager(): PWAManager {
  if (!pwaManagerInstance) {
    pwaManagerInstance = new PWAManager();
  }
  return pwaManagerInstance;
}

// React hook for PWA state
export function usePWA(): PWAState & {
  install: () => Promise<boolean>;
  checkForUpdates: () => Promise<boolean>;
  applyUpdate: () => Promise<void>;
  showNotification: (options: PWANotificationOptions) => Promise<void>;
  requestNotificationPermission: () => Promise<NotificationPermission>;
  registerBackgroundSync: (options: BackgroundSyncOptions) => Promise<void>;
  cacheUrls: (urls: string[]) => Promise<void>;
  clearCache: (cacheName?: string) => Promise<void>;
  getCacheStatus: () => Promise<Record<string, { count: number; urls: string[] }>>;
  share: (data: { title?: string; text?: string; url?: string; files?: File[] }) => Promise<boolean>;
  handleFiles: (files: File[]) => Promise<void>;
} {
  const [state, setState] = useState<PWAState>({
    isInstallable: false,
    isInstalled: false,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    installPrompt: null,
    registration: null,
    updateAvailable: false,
  });

  const pwa = getPWAManager();

  useEffect(() => {
    const unsubscribe = pwa.subscribe(setState);
    return unsubscribe;
  }, []);

  const install = useCallback(async () => {
    return pwa.install();
  }, []);

  const checkForUpdates = useCallback(async () => {
    return pwa.checkForUpdates();
  }, []);

  const applyUpdate = useCallback(async () => {
    return pwa.applyUpdate();
  }, []);

  const showNotification = useCallback(async (options: PWANotificationOptions) => {
    return pwa.showNotification(options);
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    return pwa.requestNotificationPermission();
  }, []);

  const registerBackgroundSync = useCallback(async (options: BackgroundSyncOptions) => {
    return pwa.registerBackgroundSync(options);
  }, []);

  const cacheUrls = useCallback(async (urls: string[]) => {
    return pwa.cacheUrls(urls);
  }, []);

  const clearCache = useCallback(async (cacheName?: string) => {
    return pwa.clearCache(cacheName);
  }, []);

  const getCacheStatus = useCallback(async () => {
    return pwa.getCacheStatus();
  }, []);

  const share = useCallback(async (data: { title?: string; text?: string; url?: string; files?: File[] }) => {
    return pwa.share(data);
  }, []);

  const handleFiles = useCallback(async (files: File[]) => {
    return pwa.handleFiles(files);
  }, []);

  return {
    ...state,
    install,
    checkForUpdates,
    applyUpdate,
    showNotification,
    requestNotificationPermission,
    registerBackgroundSync,
    cacheUrls,
    clearCache,
    getCacheStatus,
    share,
    handleFiles,
  };
}
