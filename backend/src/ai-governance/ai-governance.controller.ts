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
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { CurrentUser } from '../decorators/current-user.decorator';
import { OrganizationScope } from '../decorators/organization-scope.decorator';
import { Role } from '../iam/enums/role.enum';
import { ModelRegistryService } from './services/model-registry.service';
import { MonitoringService } from './services/monitoring.service';
import { ExplainabilityService } from './services/explainability.service';
import { AuditService } from './services/audit.service';
import {
  CreateModelDto,
  UpdateModelDto,
  CreateVersionDto,
  PromoteVersionDto,
  DeployModelDto,
} from './services/model-registry.service';
import * as __decoratedTypes0 from './services/model-registry.service';
import {
  CreateAlertDto,
  UpdateAlertDto,
  DriftDetectionConfig,
  MonitoringConfigDto,
} from './services/monitoring.service';
import * as __decoratedTypes1 from './services/monitoring.service';
import {
  GenerateExplainabilityDto,
  GenerateFairnessDto,
  ExplainabilityConfigDto,
  FairnessConfigDto,
} from './services/explainability.service';
import * as __decoratedTypes2 from './services/explainability.service';
import {
  AuditLogDto,
  PrivacyRecordDto,
  DataCatalogDto,
  ComplianceFrameworkDto,
  ComplianceAssessmentDto,
} from './services/audit.service';

@ApiTags('AI Governance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/ai-governance')
export class AiGovernanceController {
  constructor(
    private modelRegistryService: ModelRegistryService,
    private monitoringService: MonitoringService,
    private explainabilityService: ExplainabilityService,
    private auditService: AuditService,
  ) {}

  // ==================== MODEL REGISTRY ====================

  @Post('models')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create a new model' })
  @ApiResponse({ status: 201, description: 'Model created successfully' })
  async createModel(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.CreateModelDto,
  ) {
    return this.modelRegistryService.createModel(organizationId, user.id, dto);
  }

  @Get('models')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'List all models' })
  @ApiResponse({ status: 200, description: 'Models retrieved successfully' })
  async findModels(
    @OrganizationScope() organizationId: string,
    @Query('status') status?: string,
    @Query('modelType') modelType?: string,
    @Query('framework') framework?: string,
    @Query('search') search?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('sortBy') sortBy = 'createdAt',
    @Query('sortOrder') sortOrder: 'ASC' | 'DESC' = 'DESC',
  ) {
    return this.modelRegistryService.findAll(organizationId, {
      status: status as any,
      modelType: modelType as any,
      framework: framework as any,
      search,
      page: Number(page),
      limit: Number(limit),
      sortBy,
      sortOrder,
    });
  }

  @Get('models/statistics')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Get model statistics' })
  async getModelStatistics(@OrganizationScope() organizationId: string) {
    return this.modelRegistryService.getModelStatistics(organizationId);
  }

  @Get('models/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'Get model by ID' })
  @ApiResponse({ status: 200, description: 'Model retrieved successfully' })
  async findModel(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.modelRegistryService.findById(organizationId, id);
  }

  @Get('models/:id/lineage')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Get model lineage' })
  async getModelLineage(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.modelRegistryService.getModelLineage(organizationId, id);
  }

  @Patch('models/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Update model' })
  @ApiResponse({ status: 200, description: 'Model updated successfully' })
  async updateModel(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.UpdateModelDto,
  ) {
    return this.modelRegistryService.updateModel(organizationId, id, user.id, dto);
  }

  @Delete('models/:id')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Delete model' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteModel(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    await this.modelRegistryService.deleteModel(organizationId, id, user.id);
  }

  // ==================== MODEL VERSIONS ====================

  @Post('models/:id/versions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create model version' })
  @ApiResponse({ status: 201, description: 'Version created successfully' })
  async createVersion(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.CreateVersionDto,
  ) {
    return this.modelRegistryService.createVersion(organizationId, modelId, user.id, dto);
  }

  @Post('models/:id/versions/promote')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Promote model version' })
  async promoteVersion(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.PromoteVersionDto,
  ) {
    return this.modelRegistryService.promoteVersion(organizationId, modelId, user.id, dto);
  }

  // ==================== MODEL DEPLOYMENTS ====================

  @Post('models/:id/deployments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Deploy model' })
  @ApiResponse({ status: 201, description: 'Deployment created successfully' })
  async deployModel(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.DeployModelDto,
  ) {
    return this.modelRegistryService.deployModel(organizationId, modelId, user.id, dto);
  }

  @Post('deployments/:id/rollback')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Rollback deployment' })
  async rollbackDeployment(
    @OrganizationScope() organizationId: string,
    @Param('id') deploymentId: string,
    @CurrentUser() user: any,
  ) {
    return this.modelRegistryService.rollbackDeployment(organizationId, deploymentId, user.id);
  }

  @Get('deployments/:id/metrics')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'Get deployment metrics' })
  async getDeploymentMetrics(
    @OrganizationScope() organizationId: string,
    @Param('id') deploymentId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.modelRegistryService.getDeploymentMetrics(
      deploymentId,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
    );
  }

  // ==================== MONITORING & ALERTS ====================

  @Post('alerts')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create monitoring alert' })
  async createAlert(
    @OrganizationScope() organizationId: string,
    @Body() dto: __decoratedTypes1.CreateAlertDto,
  ) {
    return this.monitoringService.createAlert(organizationId, dto);
  }

  @Get('alerts')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'List monitoring alerts' })
  async findAlerts(
    @OrganizationScope() organizationId: string,
    @Query('modelId') modelId?: string,
    @Query('deploymentId') deploymentId?: string,
    @Query('status') status?: string,
    @Query('alertType') alertType?: string,
    @Query('severity') severity?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.monitoringService.findAlerts(organizationId, {
      modelId,
      deploymentId,
      status: status as any,
      alertType: alertType as any,
      severity: severity as any,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('alerts/statistics')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Get alert statistics' })
  async getAlertStatistics(@OrganizationScope() organizationId: string) {
    return this.monitoringService.getAlertStatistics(organizationId);
  }

  @Get('alerts/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'Get alert by ID' })
  async findAlert(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.monitoringService.findAlertById(organizationId, id);
  }

  @Patch('alerts/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Update alert status' })
  async updateAlert(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes1.UpdateAlertDto,
  ) {
    return this.monitoringService.updateAlert(organizationId, id, user.id, dto);
  }

  @Post('drift/detect')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Run drift detection' })
  async detectDrift(
    @OrganizationScope() organizationId: string,
    @Body() dto: __decoratedTypes1.DriftDetectionConfig,
  ) {
    return this.monitoringService.detectDrift({ ...dto });
  }

  @Get('models/:id/drift')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'Get drift history' })
  async getDriftHistory(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
    @Query('driftType') driftType?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.monitoringService.getDriftHistory(
      organizationId,
      modelId,
      driftType as any,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
    );
  }

  @Get('models/:id/health')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'Check model health' })
  async checkModelHealth(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
  ) {
    return this.monitoringService.checkModelHealth(modelId);
  }

  @Get('models/:id/monitoring-config')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Get monitoring configuration' })
  async getMonitoringConfig(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
  ) {
    return this.monitoringService.getOrCreateConfig(modelId);
  }

  @Patch('models/:id/monitoring-config')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Update monitoring configuration' })
  async updateMonitoringConfig(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
    @Body() dto: __decoratedTypes1.MonitoringConfigDto,
  ) {
    return this.monitoringService.updateConfig(modelId, dto);
  }

  @Get('models/:id/performance')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'Get performance history' })
  async getPerformanceHistory(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: string,
  ) {
    return this.monitoringService.getPerformanceHistory(
      modelId,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
      limit ? Number(limit) : undefined,
    );
  }

  // ==================== EXPLAINABILITY ====================

  @Post('explainability/generate')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Generate explainability report' })
  async generateExplainability(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes2.GenerateExplainabilityDto,
  ) {
    return this.explainabilityService.generateExplainabilityReport(organizationId, user.id, dto);
  }

  @Get('explainability/reports')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'List explainability reports' })
  async findExplainabilityReports(
    @OrganizationScope() organizationId: string,
    @Query('modelId') modelId?: string,
    @Query('deploymentId') deploymentId?: string,
    @Query('method') method?: string,
    @Query('scope') scope?: string,
    @Query('status') status?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.explainabilityService.findExplainabilityReports(organizationId, {
      modelId,
      deploymentId,
      method: method as any,
      scope: scope as any,
      status: status as any,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('models/:id/explainability-config')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Get explainability configuration' })
  async getExplainabilityConfig(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
  ) {
    return this.explainabilityService.getExplainabilityConfig(modelId);
  }

  @Patch('models/:id/explainability-config')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Update explainability configuration' })
  async updateExplainabilityConfig(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
    @Body() dto: __decoratedTypes2.ExplainabilityConfigDto,
  ) {
    return this.explainabilityService.updateExplainabilityConfig(modelId, dto);
  }

  // ==================== FAIRNESS ====================

  @Post('fairness/generate')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Generate fairness report' })
  async generateFairness(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes2.GenerateFairnessDto,
  ) {
    return this.explainabilityService.generateFairnessReport(organizationId, user.id, dto);
  }

  @Get('fairness/reports')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'List fairness reports' })
  async findFairnessReports(
    @OrganizationScope() organizationId: string,
    @Query('modelId') modelId?: string,
    @Query('deploymentId') deploymentId?: string,
    @Query('protectedAttribute') protectedAttribute?: string,
    @Query('status') status?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.explainabilityService.findFairnessReports(organizationId, {
      modelId,
      deploymentId,
      protectedAttribute,
      status: status as any,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('models/:id/fairness-config')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Get fairness configuration' })
  async getFairnessConfig(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
  ) {
    return this.explainabilityService.getFairnessConfig(modelId);
  }

  @Patch('models/:id/fairness-config')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Update fairness configuration' })
  async updateFairnessConfig(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
    @Body() dto: __decoratedTypes2.FairnessConfigDto,
  ) {
    return this.explainabilityService.updateFairnessConfig(modelId, dto);
  }

  // ==================== AUDIT & COMPLIANCE ====================

  @Post('audit/log')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create audit log entry' })
  async createAuditLog(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: Omit<AuditLogDto, 'organizationId' | 'userId'>,
  ) {
    return this.auditService.log({ ...dto, organizationId, userId: user.id });
  }

  @Get('audit/logs')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'List audit logs' })
  async findAuditLogs(
    @OrganizationScope() organizationId: string,
    @Query('modelId') modelId?: string,
    @Query('deploymentId') deploymentId?: string,
    @Query('userId') userId?: string,
    @Query('action') action?: string,
    @Query('severity') severity?: string,
    @Query('isComplianceRelevant') isComplianceRelevant?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    return this.auditService.findAuditLogs(organizationId, {
      modelId,
      deploymentId,
      userId,
      action: action as any,
      severity: severity as any,
      isComplianceRelevant: isComplianceRelevant === 'true',
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('audit/statistics')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Get audit statistics' })
  async getAuditStatistics(@OrganizationScope() organizationId: string) {
    return this.auditService.getAuditStatistics(organizationId);
  }

  @Get('models/:id/audit-trail')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Get model audit trail' })
  async getAuditTrail(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
  ) {
    return this.auditService.getAuditTrail(modelId);
  }

  @Get('audit/export')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Export audit logs' })
  async exportAuditLogs(
    @OrganizationScope() organizationId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('format') format: 'json' | 'csv' = 'json',
  ) {
    return this.auditService.exportAuditLogs(
      organizationId,
      new Date(startDate),
      new Date(endDate),
      format,
    );
  }

  // ==================== PRIVACY ====================

  @Post('privacy/records')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create privacy record' })
  async createPrivacyRecord(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: Omit<PrivacyRecordDto, 'organizationId' | 'createdById'>,
  ) {
    return this.auditService.createPrivacyRecord({ ...dto, organizationId, createdById: user.id });
  }

  @Get('privacy/records')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'List privacy records' })
  async findPrivacyRecords(
    @OrganizationScope() organizationId: string,
    @Query('modelId') modelId?: string,
    @Query('technique') technique?: string,
    @Query('status') status?: string,
  ) {
    return this.auditService.findPrivacyRecords(organizationId, {
      modelId,
      technique: technique as any,
      status: status as any,
    });
  }

  // ==================== DATA CATALOG ====================

  @Post('data-catalog')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create data catalog entry' })
  async createDataCatalogEntry(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: Omit<DataCatalogDto, 'organizationId'>,
  ) {
    return this.auditService.createDataCatalogEntry({ ...dto, organizationId });
  }

  @Get('data-catalog')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'List data catalog entries' })
  async findDataCatalog(
    @OrganizationScope() organizationId: string,
    @Query('classification') classification?: string,
    @Query('dataSource') dataSource?: string,
    @Query('tags') tags?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.auditService.findDataCatalog(organizationId, {
      classification: classification as any,
      dataSource,
      tags: tags?.split(','),
      isActive: isActive === 'true',
    });
  }

  // ==================== DATA LINEAGE ====================

  @Post('models/:id/lineage')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Record data lineage' })
  async recordDataLineage(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
    @Body() dto: {
      dataCatalogEntryId: string;
      stage: string;
      transformation?: Record<string, any>;
      filters?: Record<string, any>;
      sampling?: Record<string, any>;
      statistics?: Record<string, any>;
      rowCount?: number;
      columnCount?: number;
    },
  ) {
    return this.auditService.recordDataLineage(organizationId, modelId, dto.dataCatalogEntryId, dto.stage, dto.transformation, dto.filters, dto.sampling, dto.statistics, dto.rowCount, dto.columnCount);
  }

  @Get('models/:id/data-lineage')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'Get model data lineage' })
  async getDataLineage(
    @OrganizationScope() organizationId: string,
    @Param('id') modelId: string,
  ) {
    return this.auditService.getModelDataLineage(organizationId, modelId);
  }

  // ==================== COMPLIANCE ====================

  @Post('compliance/frameworks')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Create compliance framework' })
  async createComplianceFramework(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: Omit<ComplianceFrameworkDto, 'organizationId' | 'ownerId'>,
  ) {
    return this.auditService.createComplianceFramework({ ...dto, organizationId, ownerId: user.id });
  }

  @Get('compliance/frameworks')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'List compliance frameworks' })
  async findComplianceFrameworks(@OrganizationScope() organizationId: string) {
    return this.auditService.findComplianceFrameworks(organizationId);
  }

  @Post('compliance/assessments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Run compliance assessment' })
  async runComplianceAssessment(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: Omit<ComplianceAssessmentDto, 'organizationId' | 'assessedById'>,
  ) {
    return this.auditService.runComplianceAssessment({ ...dto, organizationId, assessedById: user.id });
  }

  @Get('compliance/assessments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'List compliance assessments' })
  async findComplianceAssessments(
    @OrganizationScope() organizationId: string,
    @Query('modelId') modelId?: string,
    @Query('frameworkId') frameworkId?: string,
    @Query('status') status?: string,
  ) {
    return this.auditService.findComplianceAssessments(organizationId, {
      modelId,
      frameworkId,
      status,
    });
  }
}
