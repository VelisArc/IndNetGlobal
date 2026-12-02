// @ts-nocheck
import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { SupplierIntelligenceService } from '../services/supplier-intelligence.service';
import {
  SupplierAssessmentRequestDto,
  SupplierComparisonRequestDto,
  MarketIntelligenceDto,
  RiskSignalActionDto,
  ScorecardReviewDto,
  SupplierFilterDto,
  RiskSignalFilterDto,
  SupplierIntelligenceProfileResponseDto,
  SupplierScorecardResponseDto,
  RiskSignalResponseDto,
  MarketIntelligenceResponseDto,
  SupplierComparisonResponseDto,
  SupplierBenchmarksResponseDto,
} from '../dto/supplier-intelligence.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Supplier Intelligence')
@ApiBearerAuth()
@Controller('api/v1/private/supplier-intelligence')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SupplierIntelligenceController {
  constructor(private readonly supplierIntelligenceService: SupplierIntelligenceService) {}

  // ==================== PROFILE MANAGEMENT ====================

  @Get('profiles')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'List supplier intelligence profiles' })
  @ApiResponse({ status: 200, description: 'List of supplier intelligence profiles' })
  @ApiQuery({ name: 'riskTier', required: false, enum: ['critical', 'high', 'medium', 'low', 'minimal'] })
  @ApiQuery({ name: 'strategicTier', required: false, enum: ['strategic', 'preferred', 'standard', 'transactional', 'phase_out'] })
  @ApiQuery({ name: 'engagementStatus', required: false, enum: ['active', 'under_review', 'probation', 'suspended', 'terminated'] })
  @ApiQuery({ name: 'minScore', required: false, type: Number })
  @ApiQuery({ name: 'maxScore', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listProfiles(
    @CurrentUser() user: User,
    @Query() filters: SupplierFilterDto,
  ): Promise<{ items: SupplierIntelligenceProfileResponseDto[]; total: number }> {
    const { page = 1, limit = 20, ...filterOptions } = filters;
    const offset = (page - 1) * limit;
    return this.supplierIntelligenceService.listProfiles(
      user.organization_id,
      filterOptions,
      limit,
      offset,
    );
  }

  @Get('profiles/:supplierId')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier intelligence profile' })
  @ApiResponse({ status: 200, description: 'Supplier intelligence profile', type: SupplierIntelligenceProfileResponseDto })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  @ApiParam({ name: 'supplierId', description: 'Supplier ID' })
  async getProfile(
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
  ): Promise<SupplierIntelligenceProfileResponseDto> {
    return this.supplierIntelligenceService.getProfile(user.organization_id, supplierId);
  }

  @Post('profiles/:supplierId/assess')
  @RequirePermissions('supplier_intelligence:assess')
  @ApiOperation({ summary: 'Trigger supplier assessment' })
  @ApiResponse({ status: 200, description: 'Assessment completed', type: SupplierIntelligenceProfileResponseDto })
  @ApiResponse({ status: 404, description: 'Supplier not found' })
  @ApiParam({ name: 'supplierId', description: 'Supplier ID' })
  async assessSupplier(
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Body() dto: SupplierAssessmentRequestDto,
  ): Promise<SupplierIntelligenceProfileResponseDto> {
    return this.supplierIntelligenceService.assessSupplier(
      user.organization_id,
      supplierId,
      user.id,
      dto.assessmentType,
      dto.forceRefresh,
    );
  }

  @Post('compare')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Compare multiple suppliers' })
  @ApiResponse({ status: 200, description: 'Supplier comparison', type: SupplierComparisonResponseDto })
  async compareSuppliers(
    @CurrentUser() user: User,
    @Body() dto: SupplierComparisonRequestDto,
  ): Promise<SupplierComparisonResponseDto> {
    return this.supplierIntelligenceService.compareSuppliers(user.organization_id, dto.supplierIds);
  }

  @Get('benchmarks')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier benchmarks' })
  @ApiResponse({ status: 200, description: 'Supplier benchmarks', type: SupplierBenchmarksResponseDto })
  async getBenchmarks(
    @CurrentUser() user: User,
  ): Promise<SupplierBenchmarksResponseDto> {
    return this.supplierIntelligenceService.getSupplierBenchmarks(user.organization_id);
  }

  // ==================== SCORECARDS ====================

  @Get('scorecards/:supplierId')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier scorecards' })
  @ApiResponse({ status: 200, description: 'Supplier scorecards', type: [SupplierScorecardResponseDto] })
  @ApiParam({ name: 'supplierId', description: 'Supplier ID' })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 12 })
  async getScorecards(
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Query('limit') limit?: number,
  ): Promise<SupplierScorecardResponseDto[]> {
    return this.supplierIntelligenceService.getScorecards(user.organization_id, supplierId, limit);
  }

  @Patch('scorecards/:scorecardId/review')
  @RequirePermissions('supplier_intelligence:write')
  @ApiOperation({ summary: 'Review and approve scorecard' })
  @ApiResponse({ status: 200, description: 'Scorecard reviewed', type: SupplierScorecardResponseDto })
  @ApiParam({ name: 'scorecardId', description: 'Scorecard ID' })
  async reviewScorecard(
    @CurrentUser() user: User,
    @Param('scorecardId', ParseUUIDPipe) scorecardId: string,
    @Body() dto: ScorecardReviewDto,
  ): Promise<SupplierScorecardResponseDto> {
    return this.supplierIntelligenceService.reviewScorecard(
      user.organization_id,
      scorecardId,
      dto,
      user.id,
    );
  }

  // ==================== RISK SIGNALS ====================

  @Get('risk-signals')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier risk signals' })
  @ApiResponse({ status: 200, description: 'Risk signals', type: [RiskSignalResponseDto] })
  @ApiQuery({ name: 'supplierId', required: false, type: String })
  @ApiQuery({ name: 'signalType', required: false, enum: ['financial', 'operational', 'quality', 'delivery', 'compliance', 'esg', 'geopolitical', 'cyber', 'reputational', 'market'] })
  @ApiQuery({ name: 'severity', required: false, enum: ['info', 'low', 'medium', 'high', 'critical'] })
  @ApiQuery({ name: 'status', required: false, enum: ['open', 'acknowledged', 'investigating', 'mitigating', 'resolved', 'false_positive', 'superseded'] })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async getRiskSignals(
    @CurrentUser() user: User,
    @Query() filters: RiskSignalFilterDto,
  ): Promise<RiskSignalResponseDto[]> {
    const { page = 1, limit = 20, ...filterOptions } = filters;
    return this.supplierIntelligenceService.getRiskSignals(user.organization_id, filterOptions, limit);
  }

  @Post('risk-signals/:signalId/action')
  @RequirePermissions('supplier_intelligence:write')
  @ApiOperation({ summary: 'Take action on risk signal' })
  @ApiResponse({ status: 200, description: 'Risk signal updated', type: RiskSignalResponseDto })
  @ApiParam({ name: 'signalId', description: 'Risk signal ID' })
  async actOnRiskSignal(
    @CurrentUser() user: User,
    @Param('signalId', ParseUUIDPipe) signalId: string,
    @Body() dto: RiskSignalActionDto,
  ): Promise<RiskSignalResponseDto> {
    switch (dto.action) {
      case 'acknowledge':
        return this.supplierIntelligenceService.acknowledgeRiskSignal(signalId, user.organization_id, user.id);
      case 'resolve':
      case 'false_positive':
      case 'supersede':
        return this.supplierIntelligenceService.resolveRiskSignal(
          signalId,
          user.organization_id,
          user.id,
          dto.resolutionNotes || '',
          dto.action === 'resolve' ? 'resolved' : dto.action,
        );
    }
  }

  // ==================== MARKET INTELLIGENCE ====================

  @Post('market-intelligence')
  @RequirePermissions('supplier_intelligence:write')
  @ApiOperation({ summary: 'Add market intelligence' })
  @ApiResponse({ status: 201, description: 'Market intelligence added', type: MarketIntelligenceResponseDto })
  async addMarketIntelligence(
    @CurrentUser() user: User,
    @Body() dto: MarketIntelligenceDto,
  ): Promise<MarketIntelligenceResponseDto> {
    return this.supplierIntelligenceService.addMarketIntelligence(user.organization_id, dto.supplierId, dto, user.id);
  }

  @Get('market-intelligence/:supplierId')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get market intelligence for supplier' })
  @ApiResponse({ status: 200, description: 'Market intelligence', type: [MarketIntelligenceResponseDto] })
  @ApiParam({ name: 'supplierId', description: 'Supplier ID' })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async getMarketIntelligence(
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Query('limit') limit?: number,
  ): Promise<MarketIntelligenceResponseDto[]> {
    return this.supplierIntelligenceService.getMarketIntelligence(user.organization_id, supplierId, limit);
  }
}

export * from './supplier-intelligence.controller';