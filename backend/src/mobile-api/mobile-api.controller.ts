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
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../iam/entities/user.entity';

import { MobileApiService } from './mobile-api.service';
import {
  MobileDevice,
  MobilePlatform,
  DeviceStatus,
  PushNotification,
  PushCampaign,
  AppVersion,
  AppVersionStatus,
  MobileFeatureFlag,
  MobileAnalyticsEvent,
  MobileSession,
  MobileCrashReport,
  MobileAbTest,
} from './entities';

@ApiTags('Mobile API')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/mobile-api')
export class MobileApiController {
  constructor(private readonly maService: MobileApiService) {}

  // ==================== DEVICE ENDPOINTS ====================

  @Post('devices/register')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Register a mobile device' })
  @ApiResponse({ status: 201, type: MobileDevice })
  async registerDevice(
    @Request() req: any,
    @Body()
    data: {
      platform: MobilePlatform;
      pushToken: string;
      deviceId?: string;
      deviceModel?: string;
      osVersion?: string;
      appVersion?: string;
      buildNumber?: string;
      capabilities?: Record<string, any>;
    },
  ): Promise<MobileDevice> {
    return this.maService.registerDevice(req.user.organization_id, req.user.sub, data);
  }

  @Delete('devices/:deviceId')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Unregister a mobile device' })
  async unregisterDevice(@Request() req: any, @Param('deviceId') deviceId: string): Promise<void> {
    return this.maService.unregisterDevice(req.user.organization_id, req.user.sub, deviceId);
  }

  @Get('devices')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List mobile devices' })
  @ApiResponse({ status: 200, type: [MobileDevice] })
  @ApiQuery({ name: 'userId', required: false })
  async getDevices(@Request() req: any, @Query('userId') userId?: string): Promise<MobileDevice[]> {
    return this.maService.getDevices(req.user.organization_id, userId);
  }

  @Put('devices/:deviceId/activity')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Update device activity timestamp' })
  async updateDeviceActivity(@Request() req: any, @Param('deviceId') deviceId: string): Promise<void> {
    return this.maService.updateDeviceActivity(req.user.organization_id, deviceId);
  }

  // ==================== PUSH NOTIFICATION ENDPOINTS ====================

  @Post('push/configure')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN)
  @ApiOperation({ summary: 'Configure push notification provider' })
  async configurePushProvider(
    @Request() req: any,
    @Body() config: {
      apns?: { keyId: string; teamId: string; bundleId: string; privateKey: string; production: boolean };
      fcm?: { projectId: string; privateKey: string; clientEmail: string };
    },
  ): Promise<void> {
    return this.maService.configurePushProvider(req.user.organization_id, config);
  }

  @Post('push/send')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Send push notification' })
  @ApiResponse({ status: 200, type: [PushNotification] })
  async sendPushNotification(
    @Request() req: any,
    @Body()
    data: {
      deviceIds?: string[];
      userIds?: string[];
      title: string;
      body: string;
      data?: Record<string, any>;
      options?: Record<string, any>;
      apnsConfig?: Record<string, any>;
      fcmConfig?: Record<string, any>;
      campaignId?: string;
    },
  ): Promise<PushNotification[]> {
    return this.maService.sendPushNotification(req.user.organization_id, data);
  }

  // ==================== PUSH CAMPAIGN ENDPOINTS ====================

  @Post('push/campaigns')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create a push campaign' })
  @ApiResponse({ status: 201, type: PushCampaign })
  async createPushCampaign(
    @Request() req: any,
    @Body()
    data: {
      type: PushCampaign['type'];
      name: string;
      description?: string;
      title: string;
      body: string;
      data?: Record<string, any>;
      targeting?: Record<string, any>;
      abTestConfig?: Record<string, any>;
      scheduledAt?: string;
    },
  ): Promise<PushCampaign> {
    return this.maService.createPushCampaign(req.user.organization_id, req.user.sub, {
      ...data,
      scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : undefined,
    });
  }

  @Post('push/campaigns/:id/start')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Start a push campaign' })
  @ApiResponse({ status: 200, type: PushCampaign })
  async startPushCampaign(@Request() req: any, @Param('id') id: string): Promise<PushCampaign> {
    return this.maService.startPushCampaign(req.user.organization_id, id, req.user.sub);
  }

  @Get('push/campaigns')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List push campaigns' })
  @ApiResponse({ status: 200, description: 'Paginated campaigns' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async getPushCampaigns(
    @Request() req: any,
    @Query() query: { status?: string; type?: string; limit?: number; offset?: number },
  ): Promise<{ data: PushCampaign[]; total: number }> {
    return this.maService.getPushCampaigns(req.user.organization_id, query);
  }

  // ==================== APP VERSION ENDPOINTS ====================

  @Post('app-versions')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create an app version' })
  @ApiResponse({ status: 201, type: AppVersion })
  async createAppVersion(
    @Request() req: any,
    @Body()
    data: {
      platform: MobilePlatform;
      versionName: string;
      versionCode: number;
      releaseNotes?: string;
      changelog?: string;
      isMandatory?: boolean;
      isBeta?: boolean;
      minimumSupportedVersion?: Record<string, any>;
      rolloutPercentage?: number;
      rolloutCountries?: string[];
      downloadUrl?: string;
      packageName?: string;
      signatureHash?: string;
    },
  ): Promise<AppVersion> {
    return this.maService.createAppVersion(req.user.organization_id, req.user.sub, data);
  }

  @Post('app-versions/:id/release')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN)
  @ApiOperation({ summary: 'Release an app version' })
  @ApiResponse({ status: 200, type: AppVersion })
  async releaseAppVersion(@Request() req: any, @Param('id') id: string): Promise<AppVersion> {
    return this.maService.releaseAppVersion(req.user.organization_id, id, req.user.sub);
  }

  @Get('app-versions')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List app versions' })
  @ApiResponse({ status: 200, description: 'Paginated app versions' })
  @ApiQuery({ name: 'platform', enum: MobilePlatform, required: false })
  @ApiQuery({ name: 'status', enum: AppVersionStatus, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async getAppVersions(
    @Request() req: any,
    @Query() query: { platform?: MobilePlatform; status?: AppVersionStatus; limit?: number; offset?: number },
  ): Promise<{ data: AppVersion[]; total: number }> {
    return this.maService.getAppVersions(req.user.organization_id, query);
  }

  @Get('app-versions/check-update')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Check for app update' })
  async checkForUpdate(
    @Request() req: any,
    @Query() query: { platform: MobilePlatform; currentVersionCode: number; country?: string },
  ): Promise<{ updateAvailable: boolean; version?: AppVersion; isMandatory: boolean }> {
    return this.maService.checkForUpdate(req.user.organization_id, {
      platform: query.platform,
      currentVersionCode: query.currentVersionCode,
      country: query.country,
    });
  }

  // ==================== FEATURE FLAG ENDPOINTS ====================

  @Post('feature-flags')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create a feature flag' })
  @ApiResponse({ status: 201, type: MobileFeatureFlag })
  async createFeatureFlag(
    @Request() req: any,
    @Body()
    data: {
      key: string;
      name: string;
      description?: string;
      variants: Record<string, any>;
      targeting?: Record<string, any>;
      rolloutPercentage?: number;
      defaultVariant?: string;
    },
  ): Promise<MobileFeatureFlag> {
    return this.maService.createFeatureFlag(req.user.organization_id, req.user.sub, data);
  }

  @Get('feature-flags')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Get feature flags' })
  @ApiResponse({ status: 200, type: [MobileFeatureFlag] })
  async getFeatureFlags(@Request() req: any): Promise<MobileFeatureFlag[]> {
    return this.maService.getFeatureFlags(req.user.organization_id);
  }

  // ==================== ANALYTICS ENDPOINTS ====================

  @Post('analytics/events')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Track analytics event' })
  @ApiResponse({ status: 201, type: MobileAnalyticsEvent })
  async trackEvent(
    @Request() req: any,
    @Body()
    data: {
      userId?: string;
      deviceId?: string;
      sessionId: string;
      eventName: string;
      eventProperties?: Record<string, any>;
      userProperties?: Record<string, any>;
      deviceProperties?: Record<string, any>;
      appProperties?: Record<string, any>;
    },
  ): Promise<MobileAnalyticsEvent> {
    return this.maService.trackEvent(req.user.organization_id, data);
  }

  @Post('analytics/sessions/start')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Start analytics session' })
  @ApiResponse({ status: 201, type: MobileSession })
  async startSession(
    @Request() req: any,
    @Body() data: { userId?: string; deviceId?: string; sessionId: string; metadata?: Record<string, any> },
  ): Promise<MobileSession> {
    return this.maService.startSession(req.user.organization_id, data);
  }

  @Post('analytics/sessions/:sessionId/end')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'End analytics session' })
  async endSession(@Request() req: any, @Param('sessionId') sessionId: string): Promise<void> {
    return this.maService.endSession(req.user.organization_id, sessionId);
  }

  // ==================== CRASH REPORTING ENDPOINTS ====================

  @Post('crash-reports')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Report a crash' })
  @ApiResponse({ status: 201, type: MobileCrashReport })
  async reportCrash(
    @Request() req: any,
    @Body()
    data: {
      userId?: string;
      deviceId?: string;
      appVersion: string;
      osVersion: string;
      deviceModel: string;
      crashType: string;
      crashMessage: string;
      stackTrace: string;
      threads?: Record<string, any>;
      binaryImages?: Record<string, any>;
      systemInfo?: Record<string, any>;
    },
  ): Promise<MobileCrashReport> {
    return this.maService.reportCrash(req.user.organization_id, data);
  }

  @Get('crash-reports')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List crash reports' })
  @ApiResponse({ status: 200, description: 'Paginated crash reports' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'appVersion', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async getCrashReports(
    @Request() req: any,
    @Query() query: { status?: string; appVersion?: string; limit?: number; offset?: number },
  ): Promise<{ data: MobileCrashReport[]; total: number }> {
    return this.maService.getCrashReports(req.user.organization_id, query);
  }

  // ==================== A/B TESTING ENDPOINTS ====================

  @Post('ab-tests')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create an A/B test' })
  @ApiResponse({ status: 201, type: MobileAbTest })
  async createAbTest(
    @Request() req: any,
    @Body()
    data: {
      key: string;
      name: string;
      description?: string;
      variants: Array<{ key: string; name: string; weight: number; config: Record<string, any> }>;
      targeting?: Record<string, any>;
      goals: Array<{
        event_name: string;
        metric_type: 'revenue' | 'conversion' | 'engagement' | 'retention';
        target_variant?: string;
      }>;
    },
  ): Promise<MobileAbTest> {
    return this.maService.createAbTest(req.user.organization_id, req.user.sub, data);
  }

  @Post('ab-tests/:id/start')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN)
  @ApiOperation({ summary: 'Start an A/B test' })
  @ApiResponse({ status: 200, type: MobileAbTest })
  async startAbTest(@Request() req: any, @Param('id') id: string): Promise<MobileAbTest> {
    return this.maService.startAbTest(req.user.organization_id, id, req.user.sub);
  }

  @Get('ab-tests/:key/variant')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Get A/B test variant for context' })
  async getAbTestVariant(
    @Request() req: any,
    @Param('key') key: string,
    @Body() context: Record<string, any>,
  ): Promise<{ variant: string; config: Record<string, any> }> {
    return this.maService.getAbTestVariant(req.user.organization_id, key, context);
  }
}
