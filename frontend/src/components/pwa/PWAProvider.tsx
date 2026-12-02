'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { installPrompt, isAppInstalled, getDeviceInfo, getNetworkStatus, isOnline, requestNotificationPermission, subscribeToPush, showLocalNotification, queueOfflineAction, getOfflineActions, updateOfflineActionStatus, registerServiceWorker } from '@/lib/pwa/mobile';
import { Toaster, toast } from 'sonner';
import { Download, WifiOff, Wifi, Bell, BellOff, Smartphone, Monitor, Tablet, CheckCircle, AlertCircle, Loader2, RotateCw, X } from '@/components/icons/lucide-fallback';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

interface PWAContextType {
  deviceInfo: ReturnType<typeof getDeviceInfo>;
  networkStatus: ReturnType<typeof getNetworkStatus>;
  isOnline: boolean;
  isInstalled: boolean;
  installPrompt: ReturnType<typeof installPrompt> extends Promise<infer T> ? T | null : never;
  offlineActions: ReturnType<typeof getOfflineActions>;
  syncStatus: { pending: number; isSyncing: boolean };
  requestInstall: () => Promise<boolean>;
  requestNotificationPermission: () => Promise<NotificationPermission>;
  subscribeToPush: () => Promise<void>;
  showNotification: (title: string, options?: NotificationOptions) => void;
  queueOfflineAction: (action: Parameters<typeof queueOfflineAction>[0]) => string;
  retryOfflineActions: () => Promise<void>;
  registerSW: () => Promise<void>;
}

const PWAContext = createContext<PWAContextType | null>(null);

export function PWAProvider({ children }: { children: ReactNode }) {
  const [deviceInfo, setDeviceInfo] = useState(getDeviceInfo());
  const [networkStatus, setNetworkStatus] = useState(getNetworkStatus());
  const [isOnlineState, setIsOnlineState] = useState(isOnline());
  const [isInstalled, setIsInstalled] = useState(isAppInstalled());
  const [installPromptEvent, setInstallPromptEvent] = useState<ReturnType<typeof installPrompt> extends Promise<infer T> ? T | null : never>(null);
  const [offlineActions, setOfflineActions] = useState(getOfflineActions());
  const [syncStatus, setSyncStatus] = useState({ pending: 0, isSyncing: false });
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');
  const [pushSupported, setPushSupported] = useState(false);

  useEffect(() => {
    const updateDeviceInfo = () => setDeviceInfo(getDeviceInfo());
    const updateNetworkStatus = () => setNetworkStatus(getNetworkStatus());
    const updateOnlineStatus = () => setIsOnlineState(isOnline());
    const updateInstalledStatus = () => setIsInstalled(isAppInstalled());

    updateDeviceInfo();
    updateNetworkStatus();
    updateOnlineStatus();
    updateInstalledStatus();

    window.addEventListener('resize', updateDeviceInfo);
    window.addEventListener('orientationchange', updateDeviceInfo);
    window.addEventListener('online', () => {
      updateOnlineStatus();
      updateNetworkStatus();
      retryOfflineActions();
    });
    window.addEventListener('offline', () => {
      updateOnlineStatus();
      updateNetworkStatus();
    });

    if ('connection' in navigator) {
      (navigator as any).connection.addEventListener('change', updateNetworkStatus);
    }

    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
    }

    if ('serviceWorker' in navigator && 'PushManager' in window) {
      setPushSupported(true);
    }

    installPrompt().then(setInstallPromptEvent);

    registerServiceWorker().then((reg) => {
      if (reg) {
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                toast.info('New version available', {
                  action: { label: 'Refresh', onClick: () => window.location.reload() },
                });
              }
            });
          }
        });
      }
    });

    return () => {
      window.removeEventListener('resize', updateDeviceInfo);
      window.removeEventListener('orientationchange', updateDeviceInfo);
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
      if ('connection' in navigator) {
        (navigator as any).connection.removeEventListener('change', updateNetworkStatus);
      }
    };
  }, []);

  useEffect(() => {
    setOfflineActions(getOfflineActions());
    setSyncStatus({ pending: getOfflineActions().filter(a => a.status === 'pending').length, isSyncing: false });
  }, [offlineActions]);

  const requestInstall = useCallback(async () => {
    if (!installPromptEvent) return false;
    const accepted = await installPromptEvent.prompt().then(() => installPromptEvent.userChoice).then((choice) => choice.outcome === 'accepted');
    if (accepted) {
      setIsInstalled(true);
      setInstallPromptEvent(null);
      toast.success('App installed successfully!');
    }
    return accepted;
  }, [installPromptEvent]);

  const requestNotifPerm = useCallback(async () => {
    const perm = await requestNotificationPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      toast.success('Notifications enabled');
    }
    return perm;
  }, []);

  const subscribePush = useCallback(async () => {
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_KEY || '';
    await subscribeToPush(vapidKey);
    toast.success('Push notifications subscribed');
  }, []);

  const showNotification = useCallback((title: string, options?: NotificationOptions) => {
    showLocalNotification(title, options);
  }, []);

  const queueAction = useCallback((action: Parameters<typeof queueOfflineAction>[0]) => {
    const id = queueOfflineAction(action);
    setOfflineActions(getOfflineActions());
    setSyncStatus(prev => ({ ...prev, pending: prev.pending + 1 }));
    return id;
  }, []);

  const retryOfflineActions = useCallback(async () => {
    if (!isOnlineState) return;

    const actions = getOfflineActions().filter(a => a.status === 'pending' || a.status === 'failed');
    if (actions.length === 0) return;

    setSyncStatus(prev => ({ ...prev, isSyncing: true }));

    for (const action of actions) {
      try {
        updateOfflineActionStatus(action.id, 'syncing');

        let response: Response;
        switch (action.type) {
          case 'create':
            response = await fetch(`/api/v1/${action.entity}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(action.data),
            });
            break;
          case 'update':
            response = await fetch(`/api/v1/${action.entity}/${action.entityId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(action.data),
            });
            break;
          case 'delete':
            response = await fetch(`/api/v1/${action.entity}/${action.entityId}`, {
              method: 'DELETE',
            });
            break;
          default:
            throw new Error('Unknown action type');
        }

        if (response.ok) {
          updateOfflineActionStatus(action.id, 'synced');
        } else {
          throw new Error(`HTTP ${response.status}`);
        }
      } catch (error) {
        updateOfflineActionStatus(action.id, 'failed', error instanceof Error ? error.message : 'Unknown error');
      }
    }

    setOfflineActions(getOfflineActions());
    setSyncStatus({ pending: getOfflineActions().filter(a => a.status === 'pending').length, isSyncing: false });

    const synced = getOfflineActions().filter(a => a.status === 'synced').length;
    if (synced > 0) {
      toast.success(`${synced} offline actions synced`);
    }
  }, [isOnlineState]);

  const value: PWAContextType = {
    deviceInfo,
    networkStatus,
    isOnline: isOnlineState,
    isInstalled,
    installPrompt: installPromptEvent,
    offlineActions,
    syncStatus,
    requestInstall,
    requestNotificationPermission: requestNotifPerm,
    subscribeToPush: subscribePush,
    showNotification,
    queueOfflineAction: queueAction,
    retryOfflineActions,
    registerSW: async () => { await registerServiceWorker(); },
  };

  return (
    <PWAContext.Provider value={value}>
      {children}
      <PWAStatusIndicator />
      <Toaster position="bottom-right" />
    </PWAContext.Provider>
  );
}

export function usePWA(): PWAContextType {
  const context = useContext(PWAContext);
  if (!context) {
    throw new Error('usePWA must be used within a PWAProvider');
  }
  return context;
}

function PWAStatusIndicator() {
  const { isOnline, isInstalled, installPrompt, syncStatus, requestInstall, retryOfflineActions, deviceInfo } = usePWA();
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [showOfflineBanner, setShowOfflineBanner] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      setShowOfflineBanner(true);
    } else {
      setShowOfflineBanner(false);
    }
  }, [isOnline]);

  useEffect(() => {
    if (installPrompt && !isInstalled && deviceInfo.isMobile) {
      const timer = setTimeout(() => setShowInstallBanner(true), 30000);
      return () => clearTimeout(timer);
    }
  }, [installPrompt, isInstalled, deviceInfo.isMobile]);

  if (!showInstallBanner && !showOfflineBanner && syncStatus.pending === 0) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 flex flex-col gap-2 md:bottom-20 md:left-auto md:right-4 md:w-80">
      {showOfflineBanner && (
        <Card className="bg-amber-50 border-amber-200 animate-slide-up">
          <div className="p-4 flex items-center gap-3">
            <WifiOff className="h-5 w-5 text-amber-600" />
            <div className="flex-1">
              <p className="font-medium text-amber-900">You're offline</p>
              <p className="text-sm text-amber-700">Changes will sync when connection is restored</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setShowOfflineBanner(false)}><X className="h-4 w-4" /></Button>
          </div>
        </Card>
      )}

      {syncStatus.pending > 0 && (
        <Card className="bg-blue-50 border-blue-200 animate-slide-up">
          <div className="p-4 flex items-center gap-3">
            {syncStatus.isSyncing ? <Loader2 className="h-5 w-5 text-blue-600 animate-spin" /> : <RotateCw className="h-5 w-5 text-blue-600" />}
            <div className="flex-1">
              <p className="font-medium text-blue-900">{syncStatus.isSyncing ? 'Syncing...' : 'Pending sync'}</p>
              <p className="text-sm text-blue-700">{syncStatus.pending} action{syncStatus.pending > 1 ? 's' : ''} waiting to sync</p>
            </div>
            {!syncStatus.isSyncing && <Button variant="outline" size="sm" onClick={retryOfflineActions}>Sync Now</Button>}
          </div>
        </Card>
      )}

      {showInstallBanner && (
        <Card className="bg-slate-50 border-slate-200 animate-slide-up">
          <div className="p-4 flex items-center gap-3">
            <Smartphone className="h-5 w-5 text-slate-600" />
            <div className="flex-1">
              <p className="font-medium text-slate-900">Install IndNetGlobal</p>
              <p className="text-sm text-slate-600">Add to home screen for quick access</p>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setShowInstallBanner(false)}>Later</Button>
              <Button variant="default" size="sm" onClick={requestInstall}>Install</Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}