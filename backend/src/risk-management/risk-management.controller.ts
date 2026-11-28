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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RiskManagementService, CreateRiskDto, CreateMitigationDto, AssessRiskDto, CreateIncidentDto, CreateBCPDto, AssessThirdPartyRiskDto } from './risk-management.service';
import * as __decoratedTypes0 from './risk-management.service';
import { RiskCategory, RiskStatus, RiskRating, RiskLikelihood, RiskImpact, MitigationStatus, IncidentSeverity, IncidentStatus, HeatMapType, RiskAppetiteType, RiskAppetiteLevel, BCPlanStatus, BCPriority, ThirdPartyRiskTier } from './entities/risk.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Risk Management')
@ApiBearerAuth()
@Controller('api/v1/risk-management')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RiskManagementController {
  constructor(private readonly riskService: RiskManagementService) {}

  // ==================== RISK ENDPOINTS ====================

  @Post('risks')
  @Roles('admin', 'risk_manager', 'procurement_manager', 'compliance_officer')
  @ApiOperation({ summary: 'Create a new risk' })
  async createRisk(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateRiskDto,
  ) {
    return this.riskService.createRisk(user.organization_id, user.id, dto);
  }

  @Get('risks')
  @Roles('admin', 'risk_manager', 'procurement_manager', 'compliance_officer', 'viewer')
  @ApiOperation({ summary: 'Get risks with filters' })
  @ApiQuery({ name: 'status', enum: RiskStatus, required: false })
  @ApiQuery({ name: 'category', enum: RiskCategory, required: false })
  @ApiQuery({ name: 'risk_rating', enum: RiskRating, required: false })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'product_id', required: false })
  @ApiQuery({ name: 'owner_id', required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getRisks(
    @CurrentUser() user: User,
    @Query('status') status?: RiskStatus,
    @Query('category') category?: RiskCategory,
    @Query('risk_rating') risk_rating?: RiskRating,
    @Query('supplier_id') supplier_id?: string,
    @Query('product_id') product_id?: string,
    @Query('owner_id') owner_id?: string,
    @Query('date_from') date_from?: string,
    @Query('date_to') date_to?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.riskService.getRisks(user.organization_id, {
      status,
      category,
      risk_rating,
      supplier_id,
      product_id,
      owner_id,
      date_from: date_from ? new Date(date_from) : undefined,
      date_to: date_to ? new Date(date_to) : undefined,
      page: page || 1,
      limit: limit || 20,
    });
  }

  @Get('risks/:id')
  @Roles('admin', 'risk_manager', 'procurement_manager', 'compliance_officer', 'viewer')
  @ApiOperation({ summary: 'Get risk by ID' })
  async getRisk(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.riskService.getRisk(user.organization_id, id);
  }

  @Put('risks/:id/assess')
  @Roles('admin', 'risk_manager', 'compliance_officer')
  @ApiOperation({ summary: 'Assess a risk' })
  async assessRisk(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: __decoratedTypes0.AssessRiskDto,
  ) {
    return this.riskService.assessRisk(user.organization_id, user.id, {
      ...dto,
      risk_id: id,
    });
  }

  // ==================== MITIGATION ENDPOINTS ====================

  @Post('risks/:id/mitigations')
  @Roles('admin', 'risk_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Add mitigation to risk' })
  async addMitigation(
    @CurrentUser() user: User,
    @Param('id') riskId: string,
    @Body() dto: __decoratedTypes0.CreateMitigationDto,
  ) {
    return this.riskService.addMitigation(user.organization_id, user.id, {
      ...dto,
      risk_id: riskId,
    });
  }

  @Put('mitigations/:id/status')
  @Roles('admin', 'risk_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Update mitigation status' })
  async updateMitigationStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { status: MitigationStatus; progress?: number },
  ) {
    return this.riskService.updateMitigationStatus(user.organization_id, id, dto.status, user.id, dto.progress);
  }

  // ==================== INCIDENT ENDPOINTS ====================

  @Post('incidents')
  @Roles('admin', 'risk_manager', 'compliance_officer', 'operations_manager')
  @ApiOperation({ summary: 'Create a risk incident' })
  async createIncident(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateIncidentDto,
  ) {
    return this.riskService.createIncident(user.organization_id, user.id, dto);
  }

  @Get('incidents')
  @Roles('admin', 'risk_manager', 'compliance_officer', 'viewer')
  @ApiOperation({ summary: 'Get risk incidents' })
  @ApiQuery({ name: 'status', enum: IncidentStatus, required: false })
  @ApiQuery({ name: 'severity', enum: IncidentSeverity, required: false })
  @ApiQuery({ name: 'risk_id', required: false })
  @ApiQuery({ name: 'assigned_to_id', required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  async getIncidents(
    @CurrentUser() user: User,
    @Query('status') status?: IncidentStatus,
    @Query('severity') severity?: IncidentSeverity,
    @Query('risk_id') risk_id?: string,
    @Query('assigned_to_id') assigned_to_id?: string,
    @Query('date_from') date_from?: string,
    @Query('date_to') date_to?: string,
  ) {
    return this.riskService.getIncidents(user.organization_id, {
      status,
      severity,
      risk_id,
      assigned_to_id,
      date_from: date_from ? new Date(date_from) : undefined,
      date_to: date_to ? new Date(date_to) : undefined,
    });
  }

  // ==================== HEAT MAP ENDPOINTS ====================

  @Post('heat-maps')
  @Roles('admin', 'risk_manager')
  @ApiOperation({ summary: 'Create a risk heat map' })
  async createHeatMap(
    @CurrentUser() user: User,
    @Body() dto: {
      name: string;
      heat_map_type: HeatMapType;
      filters?: Record<string, any>;
      configuration?: Record<string, any>;
    },
  ) {
    return this.riskService.createHeatMap(user.organization_id, user.id, dto);
  }

  @Get('heat-maps')
  @Roles('admin', 'risk_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get risk heat maps' })
  @ApiQuery({ name: 'type', enum: HeatMapType, required: false })
  async getHeatMaps(
    @CurrentUser() user: User,
    @Query('type') type?: HeatMapType,
  ) {
    return this.riskService.getHeatMaps(user.organization_id, type);
  }

  // ==================== RISK APPETITE ENDPOINTS ====================

  @Post('risk-appetite')
  @Roles('admin', 'risk_manager', 'cfo')
  @ApiOperation({ summary: 'Set risk appetite' })
  async setRiskAppetite(
    @CurrentUser() user: User,
    @Body() dto: {
      appetite_type: RiskAppetiteType;
      level: RiskAppetiteLevel;
      statement?: string;
      thresholds?: Record<string, any>;
      metrics?: Record<string, any>;
      effective_date?: string;
      review_date?: string;
    },
  ) {
    return this.riskService.setRiskAppetite(user.organization_id, user.id, {
      ...dto,
      effective_date: dto.effective_date ? new Date(dto.effective_date) : undefined,
      review_date: dto.review_date ? new Date(dto.review_date) : undefined,
    });
  }

  @Get('risk-appetite')
  @Roles('admin', 'risk_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get risk appetite' })
  async getRiskAppetite(
    @CurrentUser() user: User,
  ) {
    return this.riskService.getRiskAppetite(user.organization_id);
  }

  // ==================== BUSINESS CONTINUITY ENDPOINTS ====================

  @Post('bcp')
  @Roles('admin', 'risk_manager', 'operations_manager')
  @ApiOperation({ summary: 'Create a business continuity plan' })
  async createBCP(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateBCPDto,
  ) {
    return this.riskService.createBCP(user.organization_id, user.id, dto);
  }

  @Get('bcp')
  @Roles('admin', 'risk_manager', 'operations_manager', 'viewer')
  @ApiOperation({ summary: 'Get business continuity plans' })
  @ApiQuery({ name: 'status', enum: BCPlanStatus, required: false })
  async getBCPs(
    @CurrentUser() user: User,
    @Query('status') status?: BCPlanStatus,
  ) {
    return this.riskService.getBCPs(user.organization_id, status);
  }

  // ==================== THIRD PARTY RISK ENDPOINTS ====================

  @Post('third-party-risks/assess')
  @Roles('admin', 'risk_manager', 'procurement_manager', 'compliance_officer')
  @ApiOperation({ summary: 'Assess third party risk' })
  async assessThirdPartyRisk(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.AssessThirdPartyRiskDto,
  ) {
    return this.riskService.assessThirdPartyRisk(user.organization_id, user.id, dto);
  }

  @Get('third-party-risks')
  @Roles('admin', 'risk_manager', 'procurement_manager', 'compliance_officer', 'viewer')
  @ApiOperation({ summary: 'Get third party risks' })
  @ApiQuery({ name: 'tier', enum: ThirdPartyRiskTier, required: false })
  async getThirdPartyRisks(
    @CurrentUser() user: User,
    @Query('tier') tier?: ThirdPartyRiskTier,
  ) {
    return this.riskService.getThirdPartyRisks(user.organization_id, tier);
  }

  // ==================== ANALYTICS ENDPOINTS ====================

  @Get('analytics/metrics')
  @Roles('admin', 'risk_manager', 'cfo', 'procurement_manager')
  @ApiOperation({ summary: 'Get risk metrics' })
  @ApiQuery({ name: 'date_from', required: true })
  @ApiQuery({ name: 'date_to', required: true })
  async getRiskMetrics(
    @CurrentUser() user: User,
    @Query('date_from') date_from: string,
    @Query('date_to') date_to: string,
  ) {
    return this.riskService.getRiskMetrics(
      user.organization_id,
      new Date(date_from),
      new Date(date_to),
    );
  }
}