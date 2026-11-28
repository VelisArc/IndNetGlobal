import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import * as __decoratedTypes0 from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { PwaService } from './pwa.service';
import { OfflineSyncService } from './services/offline-sync.service';
import { PushNotificationService } from './services/push-notification.service';
import { PwaManifestService } from './services/pwa-manifest.service';
import { DeviceEntity } from './entities/device.entity';
import { SyncQueueEntity, SyncOperationType } from './entities/sync-queue.entity';
import { AppVersionEntity } from './entities/app-version.entity';

@ApiTags('pwa')
@Controller('api/v1/private/pwa')
export class PwaController {
  constructor(
    private readonly pwaService: PwaService,
    private readonly offlineSyncService: OfflineSyncService,
    private readonly pushService: PushNotificationService,
    private readonly manifestService: PwaManifestService,
  ) {}

  // Manifest
  @Get('manifest')
  @ApiOperation({ summary: 'Get PWA manifest' })
  async getManifest(@Query('organizationId') organizationId?: string, @Query('lang') lang?: string) {
    const manifest = this.manifestService.generateManifest(organizationId, lang);
    return manifest;
  }

  @Get('manifest.json')
  @ApiOperation({ summary: 'Get PWA manifest as JSON' })
  async getManifestJson(
    @Query('organizationId') organizationId?: string,
    @Query('lang') lang?: string,
    @Res() res?: __decoratedTypes0.Response,
  ) {
    const manifest = this.manifestService.generateManifest(organizationId, lang);
    if (res) {
      res.setHeader('Content-Type', 'application/manifest+json');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.json(manifest);
    }
    return manifest;
  }

  @Get('service-worker.js')
  @ApiOperation({ summary: 'Get service worker script' })
  async getServiceWorker(@Res() res: __decoratedTypes0.Response) {
    const swConfig = this.manifestService.generateServiceWorkerConfig();
    res.setHeader('Content-Type', 'application/javascript');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Service-Worker-Allowed', '/');
    return res.send(swConfig);
  }

  // Device management
  @Post('devices/register')
  @ApiOperation({ summary: 'Register a device for PWA' })
  async registerDevice(
    @Body() body: {
      organizationId: string;
      userId: string;
      deviceName: string;
      platform: string;
      platformVersion?: string;
      appVersion?: string;
      userAgent?: string;
      capabilities?: DeviceEntity['capabilities'];
      pushSubscription?: {
        endpoint: string;
        keys: { p256dh: string; auth: string };
      };
    },
  ) {
    const device = await this.pushService.registerDevice(
      body.organizationId,
      body.userId,
      {
        deviceName: body.deviceName,
        platform: body.platform,
        platformVersion: body.platformVersion,
        appVersion: body.appVersion,
        userAgent: body.userAgent,
        capabilities: body.capabilities,
        pushSubscription: body.pushSubscription,
      }
    );
    return { device };
  }

  @Get('devices')
  @ApiOperation({ summary: 'Get user devices' })
  async getDevices(
    @Query('organizationId') organizationId: string,
    @Query('userId') userId: string,
  ) {
    const devices = await this.pushService.getUserDevices(organizationId, userId);
    return { devices };
  }

  @Put('devices/:id/primary')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set device as primary' })
  async setPrimaryDevice(@Param('id') deviceId: string, @Query('userId') userId: string) {
    await this.pushService.setPrimaryDevice(deviceId, userId);
    return { success: true };
  }

  @Put('devices/:id/capabilities')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update device capabilities' })
  async updateCapabilities(
    @Param('id') deviceId: string,
    @Body() body: { capabilities: DeviceEntity['capabilities'] },
  ) {
    await this.pushService.updateDeviceCapabilities(deviceId, body.capabilities);
    return { success: true };
  }

  @Delete('devices/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Unregister a device' })
  async unregisterDevice(@Param('id') deviceId: string) {
    await this.pushService.unregisterDevice(deviceId);
  }

  @Post('devices/:id/seen')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update device last seen' })
  async updateLastSeen(@Param('id') deviceId: string) {
    await this.pushService.updateDeviceLastSeen(deviceId);
    return { success: true };
  }

  // Offline Sync
  @Post('sync/enqueue')
  @ApiOperation({ summary: 'Enqueue operation for offline sync' })
  async enqueueSync(
    @Body() body: {
      deviceId: string;
      organizationId: string;
      userId: string;
      entityType: string;
      entityId?: string;
      operation: SyncOperationType;
      payload: Record<string, any>;
      originalData?: Record<string, any>;
    },
  ) {
    const item = await this.offlineSyncService.enqueueOperation(
      body.deviceId,
      body.organizationId,
      body.userId,
      body.entityType,
      body.entityId || null,
      body.operation,
      body.payload,
      body.originalData,
    );
    return { item };
  }

  @Post('sync/enqueue-batch')
  @ApiOperation({ summary: 'Enqueue batch operations for offline sync' })
  async enqueueBatchSync(
    @Body() body: {
      deviceId: string;
      organizationId: string;
      userId: string;
      operations: Array<{
        entityType: string;
        entityId?: string;
        operation: SyncOperationType;
        payload: Record<string, any>;
        originalData?: Record<string, any>;
      }>;
    },
  ) {
    const items = await this.offlineSyncService.enqueueBatch(
      body.deviceId,
      body.organizationId,
      body.userId,
      body.operations.map(op => ({
        entityType: op.entityType,
        entityId: op.entityId || null,
        operation: op.operation,
        payload: op.payload,
        originalData: op.originalData,
      }))
    );
    return { items };
  }

  @Post('sync/process/:deviceId')
  @ApiOperation({ summary: 'Process sync queue for a device' })
  async processSync(@Param('deviceId') deviceId: string) {
    const result = await this.offlineSyncService.processQueueForDevice(deviceId);
    return { result };
  }

  @Get('sync/status/:deviceId')
  @ApiOperation({ summary: 'Get sync status for a device' })
  async getSyncStatus(@Param('deviceId') deviceId: string) {
    const status = await this.offlineSyncService.getSyncStatus(deviceId);
    return { status };
  }

  @Get('sync/conflicts/:deviceId')
  @ApiOperation({ summary: 'Get pending conflicts for a device' })
  async getConflicts(@Param('deviceId') deviceId: string) {
    const conflicts = await this.offlineSyncService.getPendingConflicts(deviceId);
    return { conflicts };
  }

  @Post('sync/conflicts/:itemId/resolve')
  @ApiOperation({ summary: 'Resolve a sync conflict' })
  async resolveConflict(
    @Param('itemId') itemId: string,
    @Body() body: {
      strategy: 'server_wins' | 'client_wins' | 'merge' | 'manual';
      resolvedData?: Record<string, any>;
      resolvedBy?: string;
    },
  ) {
    const item = await this.offlineSyncService.resolveConflict(
      itemId,
      body.strategy,
      body.resolvedData,
      body.resolvedBy,
    );
    return { item };
  }

  @Post('sync/retry/:deviceId')
  @ApiOperation({ summary: 'Retry failed sync operations' })
  async retryFailed(@Param('deviceId') deviceId: string) {
    const count = await this.offlineSyncService.retryFailedOperations(deviceId);
    return { retried: count };
  }

  @Delete('sync/cleanup/:deviceId')
  @ApiOperation({ summary: 'Clear old completed sync items' })
  async cleanupSync(@Param('deviceId') deviceId: string, @Query('days') days?: number) {
    const count = await this.offlineSyncService.clearCompletedItems(deviceId, days || 30);
    return { cleared: count };
  }

  // Push Notifications
  @Post('push/send/device/:deviceId')
  @ApiOperation({ summary: 'Send push notification to a device' })
  async sendToDevice(
    @Param('deviceId') deviceId: string,
    @Body() body: {
      title: string;
      body: string;
      icon?: string;
      badge?: string;
      image?: string;
      data?: Record<string, any>;
      actions?: Array<{ action: string; title: string; icon?: string }>;
      tag?: string;
      requireInteraction?: boolean;
    },
  ) {
    const success = await this.pushService.sendToDevice(deviceId, body);
    return { success };
  }

  @Post('push/send/user')
  @ApiOperation({ summary: 'Send push notification to a user' })
  async sendToUser(
    @Body() body: {
      organizationId: string;
      userId: string;
      title: string;
      body: string;
      icon?: string;
      badge?: string;
      image?: string;
      data?: Record<string, any>;
      actions?: Array<{ action: string; title: string; icon?: string }>;
      tag?: string;
      requireInteraction?: boolean;
      platforms?: string[];
      onlyPrimary?: boolean;
    },
  ) {
    const result = await this.pushService.sendToUser(body.organizationId, body.userId, {
      title: body.title,
      body: body.body,
      icon: body.icon,
      badge: body.badge,
      image: body.image,
      data: body.data,
      actions: body.actions,
      tag: body.tag,
      requireInteraction: body.requireInteraction,
    }, { platforms: body.platforms, onlyPrimary: body.onlyPrimary });
    return { result };
  }

  @Post('push/send/organization')
  @ApiOperation({ summary: 'Send push notification to organization' })
  async sendToOrganization(
    @Body() body: {
      organizationId: string;
      title: string;
      body: string;
      icon?: string;
      badge?: string;
      image?: string;
      data?: Record<string, any>;
      actions?: Array<{ action: string; title: string; icon?: string }>;
      tag?: string;
      requireInteraction?: boolean;
      userIds?: string[];
      platforms?: string[];
    },
  ) {
    const result = await this.pushService.sendToOrganization(body.organizationId, {
      title: body.title,
      body: body.body,
      icon: body.icon,
      badge: body.badge,
      image: body.image,
      data: body.data,
      actions: body.actions,
      tag: body.tag,
      requireInteraction: body.requireInteraction,
    }, { userIds: body.userIds, platforms: body.platforms });
    return { result };
  }

  @Get('push/vapid-public-key')
  @ApiOperation({ summary: 'Get VAPID public key for push subscriptions' })
  async getVapidKey() {
    const key = this.pushService.getVapidPublicKey();
    return { publicKey: key };
  }

  // App Versions
  @Get('versions/latest')
  @ApiOperation({ summary: 'Get latest app version' })
  async getLatestVersion(@Query('platform') platform: string) {
    const version = await this.manifestService.getLatestVersion(platform);
    return { version };
  }

  @Get('versions/check')
  @ApiOperation({ summary: 'Check for app updates' })
  async checkUpdate(
    @Query('platform') platform: string,
    @Query('version') version: string,
    @Query('buildNumber') buildNumber: string,
  ) {
    const result = await this.manifestService.checkForUpdate(platform, version, buildNumber);
    return { result };
  }

  @Post('versions')
  @ApiOperation({ summary: 'Create app version' })
  async createVersion(@Body() body: Partial<AppVersionEntity>) {
    const version = await this.manifestService.createAppVersion(body);
    return { version };
  }

  @Get('versions')
  @ApiOperation({ summary: 'Get all app versions' })
  async getVersions(@Query('platform') platform?: string) {
    const versions = await this.manifestService.getAppVersions(platform);
    return { versions };
  }

  @Put('versions/:id/deprecate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deprecate app version' })
  async deprecateVersion(@Param('id') id: string) {
    await this.manifestService.deprecateVersion(id);
    return { success: true };
  }
}