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
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { EnhancedEntitlementsService, EntitlementCheckResult, UsageRecord } from './services/enhanced-entitlements.service';
import * as __decoratedTypes0 from './services/enhanced-entitlements.service';
import { FeatureRegistryService } from './services/feature-registry.service';
import { FeatureCategory, FeatureAccessLevel, MeteringType } from './entities/feature-entitlement.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrganizationRole } from '../iam/enums/organization-role.enum';

@ApiTags('Entitlements')
@ApiBearerAuth()
@Controller('api/v1/private/entitlements')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EntitlementsController {
  constructor(
    private readonly entitlementsService: EnhancedEntitlementsService,
    private readonly featureRegistry: FeatureRegistryService,
  ) {}

  // ==================== FEATURE REGISTRY ====================

  @Get('features')
  @ApiOperation({ summary: 'Get all available features from registry' })
  @ApiResponse({ status: 200, description: 'List of all features' })
  @ApiQuery({ name: 'category', required: false, enum: FeatureCategory })
  async getAllFeatures(@Query('category') category?: FeatureCategory) {
    if (category) {
      return this.featureRegistry.getFeaturesByCategory(category);
    }
    return this.featureRegistry.getAllFeatures();
  }

  @Get('features/categories')
  @ApiOperation({ summary: 'Get all feature categories' })
  @ApiResponse({ status: 200, description: 'List of feature categories' })
  async getCategories() {
    return this.featureRegistry.getCategories();
  }

  @Get('features/:featureKey')
  @ApiOperation({ summary: 'Get feature definition by key' })
  @ApiResponse({ status: 200, description: 'Feature definition' })
  @ApiResponse({ status: 404, description: 'Feature not found' })
  async getFeature(@Param('featureKey') featureKey: string) {
    const feature = this.featureRegistry.getFeature(featureKey);
    if (!feature) {
      throw new ForbiddenException(`Feature ${featureKey} not found`);
    }
    return feature;
  }

  // ==================== ORGANIZATION ENTITLEMENTS ====================

  @Get('organization/:organizationId')
  @ApiOperation({ summary: 'Get all entitlements for an organization' })
  @ApiResponse({ status: 200, description: 'Organization entitlements summary' })
  @ApiQuery({ name: 'category', required: false, enum: FeatureCategory })
  async getOrganizationEntitlements(
    @Param('organizationId') organizationId: string,
    @Query('category') category?: FeatureCategory,
    @Request() req?: any,
  ) {
    // Check if user has access to this organization
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }

    if (category) {
      return this.entitlementsService.getEntitlementsByCategory(organizationId, category);
    }
    return this.entitlementsService.getOrganizationEntitlements(organizationId);
  }

  @Get('organization/:organizationId/summary')
  @ApiOperation({ summary: 'Get entitlements summary with analytics' })
  @ApiResponse({ status: 200, description: 'Entitlements analytics summary' })
  async getEntitlementsAnalytics(@Param('organizationId') organizationId: string, @Request() req?: any) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.getUsageAnalytics(organizationId);
  }

  @Post('organization/:organizationId/initialize')
  @Roles(OrganizationRole.ADMIN, OrganizationRole.OWNER)
  @ApiOperation({ summary: 'Initialize entitlements for organization (auto-provision)' })
  @ApiResponse({ status: 201, description: 'Entitlements initialized' })
  async initializeEntitlements(
    @Param('organizationId') organizationId: string,
    @Request() req: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.initializeOrganizationEntitlements(organizationId, req.user.id);
  }

  @Post('organization/:organizationId/sync')
  @Roles(OrganizationRole.ADMIN, OrganizationRole.OWNER)
  @ApiOperation({ summary: 'Sync entitlements with current subscription plan' })
  @ApiResponse({ status: 200, description: 'Entitlements synced' })
  async syncWithSubscription(
    @Param('organizationId') organizationId: string,
    @Request() req: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.syncWithSubscription(organizationId, req.user.id);
  }

  // ==================== FEATURE ACCESS CHECK ====================

  @Get('organization/:organizationId/check/:featureKey')
  @ApiOperation({ summary: 'Check if organization has access to a feature' })
  @ApiResponse({ status: 200, description: 'Access check result' })
  @ApiQuery({ name: 'quantity', required: false, type: Number })
  async checkFeatureAccess(
    @Param('organizationId') organizationId: string,
    @Param('featureKey') featureKey: string,
    @Query('quantity') quantity = 1,
    @Request() req: any,
  ): Promise<EntitlementCheckResult> {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.checkFeatureAccess(organizationId, featureKey, quantity);
  }

  @Post('organization/:organizationId/assert/:featureKey')
  @ApiOperation({ summary: 'Assert feature access (throws if not allowed)' })
  @ApiResponse({ status: 200, description: 'Access granted' })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiQuery({ name: 'quantity', required: false, type: Number })
  async assertFeatureAccess(
    @Param('organizationId') organizationId: string,
    @Param('featureKey') featureKey: string,
    @Query('quantity') quantity = 1,
    @Request() req: any,
  ): Promise<void> {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.assertFeatureAccess(organizationId, featureKey, quantity);
  }

  // ==================== USAGE RECORDING ====================

  @Post('organization/:organizationId/usage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record usage for a metered feature' })
  @ApiResponse({ status: 200, description: 'Usage recorded' })
  async recordUsage(
    @Param('organizationId') organizationId: string,
    @Body() usage: __decoratedTypes0.UsageRecord,
    @Request() req: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    usage.organizationId = organizationId;
    usage.timestamp = usage.timestamp || new Date();
    return this.entitlementsService.recordUsage(usage);
  }

  @Post('organization/:organizationId/usage/batch')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record usage for multiple features' })
  @ApiResponse({ status: 200, description: 'Batch usage recorded' })
  async recordBatchUsage(
    @Param('organizationId') organizationId: string,
    @Body() usageRecords: UsageRecord[],
    @Request() req: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    const results = await Promise.all(
      usageRecords.map(record => {
        record.organizationId = organizationId;
        record.timestamp = record.timestamp || new Date();
        return this.entitlementsService.recordUsage(record);
      }),
    );
    return results;
  }

  // ==================== ENTITLEMENT MANAGEMENT (ADMIN) ====================

  @Put('organization/:organizationId/feature/:featureKey')
  @Roles(OrganizationRole.ADMIN, OrganizationRole.OWNER)
  @ApiOperation({ summary: 'Update feature entitlement' })
  @ApiResponse({ status: 200, description: 'Entitlement updated' })
  async updateEntitlement(
    @Param('organizationId') organizationId: string,
    @Param('featureKey') featureKey: string,
    @Body() updates: Partial<{
      access_level: FeatureAccessLevel;
      is_enabled: boolean;
      is_trial: boolean;
      trial_ends_at: Date;
      expires_at: Date;
      metering_limit: number;
      metering_rate: number;
      custom_limits: Record<string, any>;
      metadata: Record<string, any>;
    }>,
    @Request() req: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.updateEntitlement(organizationId, featureKey, updates, req.user.id);
  }

  @Post('organization/:organizationId/feature/:featureKey/enable')
  @Roles(OrganizationRole.ADMIN, OrganizationRole.OWNER)
  @ApiOperation({ summary: 'Enable a feature for organization' })
  @ApiResponse({ status: 200, description: 'Feature enabled' })
  async enableFeature(
    @Param('organizationId') organizationId: string,
    @Param('featureKey') featureKey: string,
    @Body() options?: { trialDays?: number; expiresAt?: Date; customLimits?: Record<string, any> },
    @Request() req?: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.enableFeature(organizationId, featureKey, req.user.id, options);
  }

  @Post('organization/:organizationId/feature/:featureKey/disable')
  @Roles(OrganizationRole.ADMIN, OrganizationRole.OWNER)
  @ApiOperation({ summary: 'Disable a feature for organization' })
  @ApiResponse({ status: 200, description: 'Feature disabled' })
  async disableFeature(
    @Param('organizationId') organizationId: string,
    @Param('featureKey') featureKey: string,
    @Request() req: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.disableFeature(organizationId, featureKey, req.user.id);
  }

  @Post('organization/:organizationId/feature/:featureKey/trial')
  @Roles(OrganizationRole.ADMIN, OrganizationRole.OWNER)
  @ApiOperation({ summary: 'Grant trial access to a feature' })
  @ApiResponse({ status: 200, description: 'Trial granted' })
  async grantTrial(
    @Param('organizationId') organizationId: string,
    @Param('featureKey') featureKey: string,
    @Body() body: { trialDays: number },
    @Request() req: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.grantTrial(organizationId, featureKey, body.trialDays, req.user.id);
  }

  @Post('organization/:organizationId/feature/:featureKey/trial/extend')
  @Roles(OrganizationRole.ADMIN, OrganizationRole.OWNER)
  @ApiOperation({ summary: 'Extend trial period' })
  @ApiResponse({ status: 200, description: 'Trial extended' })
  async extendTrial(
    @Param('organizationId') organizationId: string,
    @Param('featureKey') featureKey: string,
    @Body() body: { additionalDays: number },
    @Request() req: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.extendTrial(organizationId, featureKey, body.additionalDays, req.user.id);
  }

  @Post('organization/:organizationId/feature/:featureKey/trial/convert')
  @Roles(OrganizationRole.ADMIN, OrganizationRole.OWNER)
  @ApiOperation({ summary: 'Convert trial to paid access' })
  @ApiResponse({ status: 200, description: 'Trial converted' })
  async convertTrial(
    @Param('organizationId') organizationId: string,
    @Param('featureKey') featureKey: string,
    @Request() req: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.convertTrialToPaid(organizationId, featureKey, req.user.id);
  }

  @Post('organization/:organizationId/feature/:featureKey/usage/reset')
  @Roles(OrganizationRole.ADMIN, OrganizationRole.OWNER)
  @ApiOperation({ summary: 'Reset usage counter for a feature' })
  @ApiResponse({ status: 200, description: 'Usage reset' })
  async resetUsage(
    @Param('organizationId') organizationId: string,
    @Param('featureKey') featureKey: string,
    @Request() req: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.resetUsage(organizationId, featureKey, req.user.id);
  }

  @Post('organization/:organizationId/bulk-update')
  @Roles(OrganizationRole.ADMIN, OrganizationRole.OWNER)
  @ApiOperation({ summary: 'Bulk update multiple entitlements' })
  @ApiResponse({ status: 200, description: 'Bulk update completed' })
  async bulkUpdate(
    @Param('organizationId') organizationId: string,
    @Body() body: Array<{ featureKey: string; updates: Partial<any> }>,
    @Request() req: any,
  ) {
    if (req.user.organization_id !== organizationId && !req.user.isPlatformAdmin) {
      throw new ForbiddenException('Access denied to this organization');
    }
    return this.entitlementsService.bulkUpdateEntitlements(organizationId, body, req.user.id);
  }

  // ==================== PLATFORM ADMIN ENDPOINTS ====================

  @Get('platform/feature/:featureKey/organizations')
  @Roles(OrganizationRole.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Get all organizations using a feature (platform admin)' })
  @ApiResponse({ status: 200, description: 'Organizations using feature' })
  async getOrganizationsUsingFeature(@Param('featureKey') featureKey: string) {
    return this.entitlementsService.getOrganizationsUsingFeature(featureKey);
  }

  @Get('platform/usage/over-limit')
  @Roles(OrganizationRole.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Get all organizations over their usage limits (platform admin)' })
  @ApiResponse({ status: 200, description: 'Organizations over limit' })
  async getOrganizationsOverLimit() {
    // This would require a custom query - simplified for now
    return { message: 'Implement custom query for platform-wide over-limit detection' };
  }

  @Get('platform/usage/near-limit')
  @Roles(OrganizationRole.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Get all organizations near their usage limits (platform admin)' })
  @ApiResponse({ status: 200, description: 'Organizations near limit' })
  async getOrganizationsNearLimit() {
    return { message: 'Implement custom query for platform-wide near-limit detection' };
  }

  @Get('platform/usage/expiring-trials')
  @Roles(OrganizationRole.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Get all expiring trials across platform (platform admin)' })
  @ApiResponse({ status: 200, description: 'Expiring trials' })
  async getExpiringTrials() {
    return { message: 'Implement custom query for platform-wide expiring trials' };
  }
}