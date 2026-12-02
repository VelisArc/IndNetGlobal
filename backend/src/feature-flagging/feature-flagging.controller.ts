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
import { OrgScopeGuard } from '../guards/org-scope.guard';

import { FeatureFlaggingService } from './feature-flagging.service';
import {
  FeatureFlagEntity,
  FeatureFlagType,
  FeatureFlagStatus,
  FeatureFlagVariantEntity,
  FeatureFlagRuleEntity,
  FeatureFlagEvaluationEntity,
  FeatureFlagSegmentEntity,
  FeatureFlagAuditEntity,
  FeatureFlagEnvironmentEntity,
  EnvironmentType,
  RuleMatchType,
  RuleOperator,
} from './entities/feature-flagging.entity';

function getOrganizationId(req: any): string {
  return req.user?.organization_id || req.user?.organizationId;
}

function getUserId(req: any): string {
  return req.user?.id || req.user?.sub;
}

@ApiTags('Feature Flagging')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard)
@Controller('api/v1/private/feature-flagging')
export class FeatureFlaggingController {
  constructor(private readonly service: FeatureFlaggingService) {}

  // ==================== FEATURE FLAG ENDPOINTS ====================

  @Post('flags')
  @ApiOperation({ summary: 'Create a new feature flag' })
  @ApiResponse({ status: 201, type: FeatureFlagEntity })
  async createFlag(@Request() req: any, @Body() data: any) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createFlag(organizationId, userId, data);
  }

  @Get('flags')
  @ApiOperation({ summary: 'List feature flags' })
  @ApiResponse({ status: 200, description: 'List of feature flags with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: FeatureFlagStatus })
  @ApiQuery({ name: 'type', required: false, enum: FeatureFlagType })
  @ApiQuery({ name: 'projectId', required: false, type: String })
  @ApiQuery({ name: 'q', required: false, type: String })
  async getFlags(@Request() req: any, @Query() query: any) {
    const organizationId = getOrganizationId(req);
    return this.service.getFlags(organizationId, query);
  }

  @Get('flags/:id')
  @ApiOperation({ summary: 'Get feature flag by ID' })
  @ApiResponse({ status: 200, type: FeatureFlagEntity })
  async getFlag(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getFlag(organizationId, id);
  }

  @Put('flags/:id')
  @ApiOperation({ summary: 'Update feature flag' })
  @ApiResponse({ status: 200, type: FeatureFlagEntity })
  async updateFlag(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: Partial<FeatureFlagEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.updateFlag(organizationId, id, userId, data);
  }

  @Delete('flags/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete feature flag' })
  @ApiResponse({ status: 204 })
  async deleteFlag(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.deleteFlag(organizationId, id, userId);
  }

  @Post('flags/:id/activate')
  @ApiOperation({ summary: 'Activate a feature flag' })
  @ApiResponse({ status: 200, type: FeatureFlagEntity })
  async activateFlag(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.activateFlag(organizationId, id, userId);
  }

  @Post('flags/:id/archive')
  @ApiOperation({ summary: 'Archive a feature flag' })
  @ApiResponse({ status: 200, type: FeatureFlagEntity })
  async archiveFlag(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.archiveFlag(organizationId, id, userId);
  }

  // ==================== VARIANT ENDPOINTS ====================

  @Get('flags/:flagId/variants')
  @ApiOperation({ summary: 'Get feature flag variants' })
  @ApiResponse({ status: 200, type: [FeatureFlagVariantEntity] })
  async getVariants(@Request() req: any, @Param('flagId') flagId: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getVariants(flagId, organizationId);
  }

  @Post('flags/:flagId/variants')
  @ApiOperation({ summary: 'Create a new variant' })
  @ApiResponse({ status: 201, type: FeatureFlagVariantEntity })
  async createVariant(
    @Request() req: any,
    @Param('flagId') flagId: string,
    @Body() data: {
      key: string;
      name: string;
      description?: string;
      value: Record<string, any>;
      weight: number;
      metadata?: Record<string, any>;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createVariant(organizationId, userId, flagId, data);
  }

  @Put('flags/:flagId/variants/:variantId')
  @ApiOperation({ summary: 'Update variant' })
  @ApiResponse({ status: 200, type: FeatureFlagVariantEntity })
  async updateVariant(
    @Request() req: any,
    @Param('flagId') flagId: string,
    @Param('variantId') variantId: string,
    @Body() data: Partial<FeatureFlagVariantEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.updateVariant(organizationId, flagId, variantId, userId, data);
  }

  @Delete('flags/:flagId/variants/:variantId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete variant' })
  @ApiResponse({ status: 204 })
  async deleteVariant(
    @Request() req: any,
    @Param('flagId') flagId: string,
    @Param('variantId') variantId: string,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.deleteVariant(organizationId, flagId, variantId, userId);
  }

  // ==================== RULE ENDPOINTS ====================

  @Get('flags/:flagId/rules')
  @ApiOperation({ summary: 'Get feature flag rules' })
  @ApiResponse({ status: 200, type: [FeatureFlagRuleEntity] })
  async getRules(@Request() req: any, @Param('flagId') flagId: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getRules(flagId, organizationId);
  }

  @Post('flags/:flagId/rules')
  @ApiOperation({ summary: 'Create a new rule' })
  @ApiResponse({ status: 201, type: FeatureFlagRuleEntity })
  async createRule(
    @Request() req: any,
    @Param('flagId') flagId: string,
    @Body() data: {
      key: string;
      name: string;
      description?: string;
      conditions: Record<string, any>;
      matchType?: RuleMatchType;
      variantId?: string;
      priority?: number;
      metadata?: Record<string, any>;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createRule(organizationId, userId, flagId, data);
  }

  @Put('flags/:flagId/rules/:ruleId')
  @ApiOperation({ summary: 'Update rule' })
  @ApiResponse({ status: 200, type: FeatureFlagRuleEntity })
  async updateRule(
    @Request() req: any,
    @Param('flagId') flagId: string,
    @Param('ruleId') ruleId: string,
    @Body() data: Partial<FeatureFlagRuleEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.updateRule(organizationId, flagId, ruleId, userId, data);
  }

  @Delete('flags/:flagId/rules/:ruleId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete rule' })
  @ApiResponse({ status: 204 })
  async deleteRule(
    @Request() req: any,
    @Param('flagId') flagId: string,
    @Param('ruleId') ruleId: string,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.deleteRule(organizationId, flagId, ruleId, userId);
  }

  // ==================== EVALUATION ENDPOINTS ====================

  @Post('flags/:flagKey/evaluate')
  @ApiOperation({ summary: 'Evaluate a feature flag for a user' })
  @ApiResponse({ status: 200, description: 'Evaluation result with value and matched rules' })
  async evaluateFlag(
    @Request() req: any,
    @Param('flagKey') flagKey: string,
    @Body() data: {
      userId: string;
      context?: Record<string, any>;
      environmentId?: string;
      sessionId?: string;
    },
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.evaluateFlag(
      organizationId,
      flagKey,
      data.userId,
      data.context || {},
      data.environmentId,
      data.sessionId,
    );
  }

  // ==================== SEGMENT ENDPOINTS ====================

  @Get('flags/:flagId/segments')
  @ApiOperation({ summary: 'Get feature flag segments' })
  @ApiResponse({ status: 200, type: [FeatureFlagSegmentEntity] })
  async getSegments(@Request() req: any, @Param('flagId') flagId: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getSegments(flagId, organizationId);
  }

  @Post('flags/:flagId/segments')
  @ApiOperation({ summary: 'Create a new segment' })
  @ApiResponse({ status: 201, type: FeatureFlagSegmentEntity })
  async createSegment(
    @Request() req: any,
    @Param('flagId') flagId: string,
    @Body() data: {
      key: string;
      name: string;
      description?: string;
      conditions: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createSegment(organizationId, userId, flagId, data);
  }

  // ==================== ENVIRONMENT ENDPOINTS ====================

  @Post('environments')
  @ApiOperation({ summary: 'Create a new environment' })
  @ApiResponse({ status: 201, type: FeatureFlagEnvironmentEntity })
  async createEnvironment(@Request() req: any, @Body() data: Partial<FeatureFlagEnvironmentEntity>) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createEnvironment(organizationId, userId, data);
  }

  @Get('environments')
  @ApiOperation({ summary: 'List environments' })
  @ApiResponse({ status: 200, type: [FeatureFlagEnvironmentEntity] })
  async getEnvironments(@Request() req: any) {
    const organizationId = getOrganizationId(req);
    return this.service.getEnvironments(organizationId);
  }

  // ==================== AUDIT LOG ENDPOINTS ====================

  @Get('flags/:flagId/audit')
  @ApiOperation({ summary: 'Get audit log for a feature flag' })
  @ApiResponse({ status: 200, type: [FeatureFlagAuditEntity] })
  async getAuditLog(@Request() req: any, @Param('flagId') flagId: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getAuditLog(organizationId, flagId);
  }

  // ==================== ANALYTICS ENDPOINTS ====================

  @Get('flags/:flagId/analytics')
  @ApiOperation({ summary: 'Get feature flag analytics' })
  @ApiResponse({ status: 200, description: 'Analytics data for the flag' })
  @ApiQuery({ name: 'startDate', required: true, type: String })
  @ApiQuery({ name: 'endDate', required: true, type: String })
  async getFlagAnalytics(
    @Request() req: any,
    @Param('flagId') flagId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.getFlagAnalytics(organizationId, flagId, new Date(startDate), new Date(endDate));
  }
}