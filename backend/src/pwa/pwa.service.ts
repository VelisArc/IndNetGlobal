import { Injectable } from '@nestjs/common';
import { OfflineSyncService } from './services/offline-sync.service';
import { PushNotificationService } from './services/push-notification.service';
import { PwaManifestService } from './services/pwa-manifest.service';

@Injectable()
export class PwaService {
  constructor(
    private readonly offlineSyncService: OfflineSyncService,
    private readonly pushService: PushNotificationService,
    private readonly manifestService: PwaManifestService,
  ) {}

  getOfflineSyncService(): OfflineSyncService {
    return this.offlineSyncService;
  }

  getPushService(): PushNotificationService {
    return this.pushService;
  }

  getManifestService(): PwaManifestService {
    return this.manifestService;
  }

  async getSystemHealth(): Promise<{
    offlineSync: { queueSize: number; processing: boolean };
    pushNotifications: { activeDevices: number; vapidConfigured: boolean };
    appVersions: { total: number; platforms: string[] };
  }> {
    // This would be implemented with actual health checks
    return {
      offlineSync: { queueSize: 0, processing: false },
      pushNotifications: { activeDevices: 0, vapidConfigured: !!this.pushService.getVapidPublicKey() },
      appVersions: { total: 0, platforms: [] },
    };
  }
}