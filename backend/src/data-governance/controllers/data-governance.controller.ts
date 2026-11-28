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
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import { DataGovernanceService } from '../services/data-governance.service';
import { DataClassificationService } from '../services/data-classification.service';
import { DataQualityService } from '../services/data-quality.service';
import { DataLineageService } from '../services/data-lineage.service';
import { DataAccessService } from '../services/data-access.service';
import { DataRetentionService } from '../services/data-retention.service';
import { DataPolicy, PolicyType, PolicyStatus, PolicyScope } from '../entities/data-policy.entity';
import { DataClassification, ClassificationLevel, ClassificationCategory } from '../entities/data-classification.entity';
import { DataQualityRule, QualityRuleType, QualityRuleStatus, QualityRuleSeverity } from '../entities/data-quality-rule.entity';
import { DataLineage, LineageType, LineageDirection } from '../entities/data-lineage.entity';
import { DataAccessRequest, AccessRequestType, AccessRequestStatus, AccessRequestUrgency } from '../entities/data-access-request.entity';
import { DataRetentionPolicy, RetentionAction, RetentionTrigger, RetentionPolicyStatus } from '../entities/data-retention-policy.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
}

@ApiTags('data-governance')
@ApiBearerAuth()
@Controller('api/v1/private/data-governance')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DataGovernanceController {
  constructor(
    private readonly governanceService: DataGovernanceService,
    private readonly classificationService: DataClassificationService,
    private readonly qualityService: DataQualityService,
    private readonly lineageService: DataLineageService,
    private readonly accessService: DataAccessService,
    private readonly retentionService: DataRetentionService,
  ) {}

  private getActor(user: User): Actor {
    return {
      id: user.id,
      organization_id: user.organization_id,
      role: user.role,
    };
  }

  // ============ DASHBOARD ============

  @Get('dashboard')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer')
  @ApiOperation({ summary: 'Get data governance dashboard' })
  async getDashboard(@CurrentUser() user: User) {
    return this.governanceService.getDashboardData(this.getActor(user).organization_id);
  }

  @Get('compliance-score')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer')
  @ApiOperation({ summary: 'Get compliance score' })
  async getComplianceScore(@CurrentUser() user: User) {
    const score = await this.governanceService['calculateComplianceScore'](this.getActor(user).organization_id);
    return { complianceScore: score };
  }

  // ============ POLICIES ============

  @Post('policies')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager')
  @ApiOperation({ summary: 'Create data policy' })
  async createPolicy(@CurrentUser() user: User, @Body() body: any) {
    const policy = await this.governanceService.createPolicy({
      ...body,
      organization_id: this.getActor(user).organization_id,
      created_by_id: user.id,
    });
    return { policy };
  }

  @Get('policies')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer')
  @ApiOperation({ summary: 'List data policies' })
  @ApiQuery({ name: 'type', required: false, enum: PolicyType })
  @ApiQuery({ name: 'status', required: false, enum: PolicyStatus })
  @ApiQuery({ name: 'scope', required: false, enum: PolicyScope })
  async listPolicies(
    @CurrentUser() user: User,
    @Query('type') type?: PolicyType,
    @Query('status') status?: PolicyStatus,
    @Query('scope') scope?: PolicyScope,
  ) {
    const policies = await this.governanceService.getPolicies(this.getActor(user).organization_id, { type, status, scope });
    return { policies };
  }

  @Get('policies/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer')
  @ApiOperation({ summary: 'Get policy details' })
  @ApiParam({ name: 'id', description: 'Policy ID' })
  async getPolicy(@CurrentUser() user: User, @Param('id') id: string) {
    const policy = await this.governanceService.getPolicy(id);
    if (!policy || policy.organization_id !== this.getActor(user).organization_id) {
      return { policy: null };
    }
    return { policy };
  }

  @Put('policies/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager')
  @ApiOperation({ summary: 'Update policy' })
  @ApiParam({ name: 'id', description: 'Policy ID' })
  async updatePolicy(@CurrentUser() user: User, @Param('id') id: string, @Body() body: any) {
    const policy = await this.governanceService.updatePolicy(id, body);
    return { policy };
  }

  @Post('policies/:id/approve')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Approve policy' })
  @ApiParam({ name: 'id', description: 'Policy ID' })
  async approvePolicy(@CurrentUser() user: User, @Param('id') id: string) {
    const policy = await this.governanceService.approvePolicy(id, user.id);
    return { policy };
  }

  @Post('policies/evaluate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager')
  @ApiOperation({ summary: 'Evaluate policies against context' })
  async evaluatePolicies(@CurrentUser() user: User, @Body() body: { context: Record<string, any> }) {
    const result = await this.governanceService.evaluatePolicy(this.getActor(user).organization_id, body.context);
    return { result };
  }

  // ============ CLASSIFICATIONS ============

  @Post('classifications')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_steward')
  @ApiOperation({ summary: 'Classify data' })
  async classifyData(@CurrentUser() user: User, @Body() body: any) {
    const result = await this.classificationService.classifyData({
      ...body,
      organizationId: this.getActor(user).organization_id,
    });
    return { result };
  }

  @Post('classifications/bulk')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_steward')
  @ApiOperation({ summary: 'Bulk classify data' })
  async bulkClassify(@CurrentUser() user: User, @Body() body: { items: any[] }) {
    const results = await this.classificationService.bulkClassify(body.items.map(item => ({
      ...item,
      organizationId: this.getActor(user).organization_id,
    })));
    return { results };
  }

  @Get('classifications')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_steward')
  @ApiOperation({ summary: 'List data classifications' })
  @ApiQuery({ name: 'level', required: false, enum: ClassificationLevel })
  @ApiQuery({ name: 'category', required: false, enum: ClassificationCategory })
  @ApiQuery({ name: 'systemName', required: false })
  @ApiQuery({ name: 'entityName', required: false })
  @ApiQuery({ name: 'containsPii', required: false, type: Boolean })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  async listClassifications(
    @CurrentUser() user: User,
    @Query('level') level?: ClassificationLevel,
    @Query('category') category?: ClassificationCategory,
    @Query('systemName') systemName?: string,
    @Query('entityName') entityName?: string,
    @Query('containsPii') containsPii?: boolean,
    @Query('isActive') isActive?: boolean,
  ) {
    const classifications = await this.classificationService.getClassifications(this.getActor(user).organization_id, {
      level, category, systemName, entityName, containsPii, isActive,
    });
    return { classifications };
  }

  @Get('classifications/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_steward')
  @ApiOperation({ summary: 'Get classification details' })
  @ApiParam({ name: 'id', description: 'Classification ID' })
  async getClassification(@CurrentUser() user: User, @Param('id') id: string) {
    const classification = await this.classificationService.getClassification(id);
    return { classification };
  }

  @Put('classifications/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_steward')
  @ApiOperation({ summary: 'Update classification' })
  @ApiParam({ name: 'id', description: 'Classification ID' })
  async updateClassification(@CurrentUser() user: User, @Param('id') id: string, @Body() body: any) {
    const classification = await this.classificationService.updateClassification(id, body);
    return { classification };
  }

  @Get('classifications/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer')
  @ApiOperation({ summary: 'Get classification statistics' })
  async getClassificationStats(@CurrentUser() user: User) {
    const stats = await this.classificationService.getClassificationStats(this.getActor(user).organization_id);
    return { stats };
  }

  @Get('classifications/report')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager')
  @ApiOperation({ summary: 'Generate classification report' })
  async getClassificationReport(@CurrentUser() user: User) {
    const report = await this.classificationService.generateClassificationReport(this.getActor(user).organization_id);
    return { report };
  }

  // ============ QUALITY RULES ============

  @Post('quality-rules')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_quality_manager')
  @ApiOperation({ summary: 'Create quality rule' })
  async createQualityRule(@CurrentUser() user: User, @Body() body: any) {
    const rule = await this.qualityService.createQualityRule({
      ...body,
      organization_id: this.getActor(user).organization_id,
      created_by_id: user.id,
    });
    return { rule };
  }

  @Get('quality-rules')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_quality_manager')
  @ApiOperation({ summary: 'List quality rules' })
  @ApiQuery({ name: 'type', required: false, enum: QualityRuleType })
  @ApiQuery({ name: 'status', required: false, enum: QualityRuleStatus })
  @ApiQuery({ name: 'entityName', required: false })
  async listQualityRules(
    @CurrentUser() user: User,
    @Query('type') type?: QualityRuleType,
    @Query('status') status?: QualityRuleStatus,
    @Query('entityName') entityName?: string,
  ) {
    const rules = await this.qualityService.getQualityRules(this.getActor(user).organization_id, { type, status, entityName });
    return { rules };
  }

  @Get('quality-rules/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_quality_manager')
  @ApiOperation({ summary: 'Get quality rule details' })
  @ApiParam({ name: 'id', description: 'Quality Rule ID' })
  async getQualityRule(@CurrentUser() user: User, @Param('id') id: string) {
    const rule = await this.qualityService.getQualityRule(id);
    return { rule };
  }

  @Put('quality-rules/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_quality_manager')
  @ApiOperation({ summary: 'Update quality rule' })
  @ApiParam({ name: 'id', description: 'Quality Rule ID' })
  async updateQualityRule(@CurrentUser() user: User, @Param('id') id: string, @Body() body: any) {
    const rule = await this.qualityService.updateQualityRule(id, body);
    return { rule };
  }

  @Post('quality-rules/:id/approve')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Approve quality rule' })
  @ApiParam({ name: 'id', description: 'Quality Rule ID' })
  async approveQualityRule(@CurrentUser() user: User, @Param('id') id: string) {
    const rule = await this.qualityService.approveQualityRule(id, user.id);
    return { rule };
  }

  @Post('quality-rules/:id/run')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_quality_manager')
  @ApiOperation({ summary: 'Run quality rule' })
  @ApiParam({ name: 'id', description: 'Quality Rule ID' })
  async runQualityRule(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.qualityService.runQualityRule(id);
    return { result };
  }

  @Post('quality-rules/run-all')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_quality_manager')
  @ApiOperation({ summary: 'Run all quality rules' })
  @ApiQuery({ name: 'type', required: false, enum: QualityRuleType })
  @ApiQuery({ name: 'entityName', required: false })
  async runAllQualityRules(
    @CurrentUser() user: User,
    @Query('type') type?: QualityRuleType,
    @Query('entityName') entityName?: string,
  ) {
    const report = await this.qualityService.runQualityRules(this.getActor(user).organization_id, { type, entityName });
    return { report };
  }

  @Get('quality-rules/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer')
  @ApiOperation({ summary: 'Get quality statistics' })
  async getQualityStats(@CurrentUser() user: User) {
    const stats = await this.qualityService.getQualityStats(this.getActor(user).organization_id);
    return { stats };
  }

  // ============ LINEAGE ============

  @Post('lineage')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_steward')
  @ApiOperation({ summary: 'Create data lineage' })
  async createLineage(@CurrentUser() user: User, @Body() body: any) {
    const lineage = await this.lineageService.createLineage({
      ...body,
      organization_id: this.getActor(user).organization_id,
      created_by_id: user.id,
    });
    return { lineage };
  }

  @Get('lineage')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_steward')
  @ApiOperation({ summary: 'List data lineage' })
  @ApiQuery({ name: 'sourceSystem', required: false })
  @ApiQuery({ name: 'targetSystem', required: false })
  @ApiQuery({ name: 'type', required: false, enum: LineageType })
  @ApiQuery({ name: 'direction', required: false, enum: LineageDirection })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  async listLineage(
    @CurrentUser() user: User,
    @Query('sourceSystem') sourceSystem?: string,
    @Query('targetSystem') targetSystem?: string,
    @Query('type') type?: LineageType,
    @Query('direction') direction?: LineageDirection,
    @Query('isActive') isActive?: boolean,
  ) {
    const lineage = await this.lineageService.getLineages(this.getActor(user).organization_id, {
      sourceSystem, targetSystem, type, direction, isActive,
    });
    return { lineage };
  }

  @Get('lineage/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_steward')
  @ApiOperation({ summary: 'Get lineage details' })
  @ApiParam({ name: 'id', description: 'Lineage ID' })
  async getLineage(@CurrentUser() user: User, @Param('id') id: string) {
    const lineage = await this.lineageService.getLineage(id);
    return { lineage };
  }

  @Put('lineage/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_steward')
  @ApiOperation({ summary: 'Update lineage' })
  @ApiParam({ name: 'id', description: 'Lineage ID' })
  async updateLineage(@CurrentUser() user: User, @Param('id') id: string, @Body() body: any) {
    const lineage = await this.lineageService.updateLineage(id, body);
    return { lineage };
  }

  @Post('lineage/:id/validate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_steward')
  @ApiOperation({ summary: 'Validate lineage' })
  @ApiParam({ name: 'id', description: 'Lineage ID' })
  async validateLineage(@CurrentUser() user: User, @Param('id') id: string) {
    const lineage = await this.lineageService.validateLineage(id, user.id);
    return { lineage };
  }

  @Get('lineage/graph')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_steward')
  @ApiOperation({ summary: 'Get lineage graph' })
  @ApiQuery({ name: 'system', required: true })
  @ApiQuery({ name: 'entity', required: true })
  @ApiQuery({ name: 'field', required: false })
  @ApiQuery({ name: 'depth', required: false, type: Number })
  @ApiQuery({ name: 'direction', required: false, enum: LineageDirection })
  async getLineageGraph(
    @CurrentUser() user: User,
    @Query('system') system: string,
    @Query('entity') entity: string,
    @Query('field') field?: string,
    @Query('depth') depth?: number,
    @Query('direction') direction?: LineageDirection,
  ) {
    const graph = await this.lineageService.getLineageGraph(this.getActor(user).organization_id, {
      system, entity, field,
    }, depth || 3, direction || LineageDirection.BIDIRECTIONAL);
    return { graph };
  }

  @Get('lineage/impact')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_steward')
  @ApiOperation({ summary: 'Get impact analysis' })
  @ApiQuery({ name: 'system', required: true })
  @ApiQuery({ name: 'entity', required: true })
  @ApiQuery({ name: 'field', required: false })
  @ApiQuery({ name: 'depth', required: false, type: Number })
  async getImpactAnalysis(
    @CurrentUser() user: User,
    @Query('system') system: string,
    @Query('entity') entity: string,
    @Query('field') field?: string,
    @Query('depth') depth?: number,
  ) {
    const analysis = await this.lineageService.getImpactAnalysis(this.getActor(user).organization_id, {
      system, entity, field,
    }, depth || 5);
    return { analysis };
  }

  @Post('lineage/discover')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_steward')
  @ApiOperation({ summary: 'Discover lineage from sample data' })
  async discoverLineage(@CurrentUser() user: User, @Body() body: {
    sourceSystem: string;
    targetSystem: string;
    sampleData: Array<{ source: any; target: any }>;
  }) {
    const discovered = await this.lineageService.discoverLineage(
      this.getActor(user).organization_id,
      body.sourceSystem,
      body.targetSystem,
      body.sampleData,
    );
    return { discovered };
  }

  @Get('lineage/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer')
  @ApiOperation({ summary: 'Get lineage statistics' })
  async getLineageStats(@CurrentUser() user: User) {
    const stats = await this.lineageService.getLineageStats(this.getActor(user).organization_id);
    return { stats };
  }

  // ============ ACCESS REQUESTS ============

  @Post('access-requests')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_requester')
  @ApiOperation({ summary: 'Request data access' })
  async requestAccess(@CurrentUser() user: User, @Body() body: any) {
    const result = await this.accessService.requestAccess({
      ...body,
      organization_id: this.getActor(user).organization_id,
      requester_id: user.id,
      requester_role: user.role,
    });
    return { result };
  }

  @Get('access-requests')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_approver')
  @ApiOperation({ summary: 'List access requests' })
  @ApiQuery({ name: 'status', required: false, enum: AccessRequestStatus })
  @ApiQuery({ name: 'requesterId', required: false })
  @ApiQuery({ name: 'type', required: false, enum: AccessRequestType })
  @ApiQuery({ name: 'urgency', required: false, enum: AccessRequestUrgency })
  @ApiQuery({ name: 'dateFrom', required: false })
  @ApiQuery({ name: 'dateTo', required: false })
  async listAccessRequests(
    @CurrentUser() user: User,
    @Query('status') status?: AccessRequestStatus,
    @Query('requesterId') requesterId?: string,
    @Query('type') type?: AccessRequestType,
    @Query('urgency') urgency?: AccessRequestUrgency,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    const requests = await this.accessService.getRequests(this.getActor(user).organization_id, {
      status, requesterId, type, urgency,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
    });
    return { requests };
  }

  @Get('access-requests/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_approver')
  @ApiOperation({ summary: 'Get access request details' })
  @ApiParam({ name: 'id', description: 'Access Request ID' })
  async getAccessRequest(@CurrentUser() user: User, @Param('id') id: string) {
    const request = await this.accessService.getRequest(id);
    return { request };
  }

  @Post('access-requests/:id/process')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_approver')
  @ApiOperation({ summary: 'Process access request' })
  @ApiParam({ name: 'id', description: 'Access Request ID' })
  async processAccessRequest(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: {
      decision: 'approve' | 'reject';
      approvedFrom?: string;
      approvedUntil?: string;
      conditions?: any[];
    },
  ) {
    const request = await this.accessService.processRequest(id, body.decision, user.id, {
      approvedFrom: body.approvedFrom ? new Date(body.approvedFrom) : undefined,
      approvedUntil: body.approvedUntil ? new Date(body.approvedUntil) : undefined,
      conditions: body.conditions,
    });
    return { request };
  }

  @Post('access-requests/:id/revoke')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_approver')
  @ApiOperation({ summary: 'Revoke access' })
  @ApiParam({ name: 'id', description: 'Access Request ID' })
  async revokeAccess(@CurrentUser() user: User, @Param('id') id: string, @Body() body: { reason: string }) {
    const request = await this.accessService.revokeAccess(id, user.id, body.reason);
    return { request };
  }

  @Get('access-requests/pending-approvals')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_approver')
  @ApiOperation({ summary: 'Get pending approvals for user' })
  async getPendingApprovals(@CurrentUser() user: User) {
    const requests = await this.accessService.getPendingApprovals(user.id, this.getActor(user).organization_id);
    return { requests };
  }

  @Post('access-requests/expire')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager')
  @ApiOperation({ summary: 'Expire overdue access requests' })
  async expireAccessRequests() {
    const count = await this.accessService.expireAccessRequests();
    return { expired: count };
  }

  @Get('access-requests/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer')
  @ApiOperation({ summary: 'Get access request statistics' })
  async getAccessStats(@CurrentUser() user: User) {
    const stats = await this.accessService.getAccessStats(this.getActor(user).organization_id);
    return { stats };
  }

  // ============ RETENTION POLICIES ============

  @Post('retention-policies')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_retention_manager')
  @ApiOperation({ summary: 'Create retention policy' })
  async createRetentionPolicy(@CurrentUser() user: User, @Body() body: any) {
    const policy = await this.retentionService.createRetentionPolicy({
      ...this.mapRetentionPolicyInput(body),
      organization_id: this.getActor(user).organization_id,
      created_by_id: user.id,
    });
    return { policy };
  }

  @Get('retention-policies')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_retention_manager')
  @ApiOperation({ summary: 'List retention policies' })
  @ApiQuery({ name: 'status', required: false, enum: RetentionPolicyStatus })
  @ApiQuery({ name: 'entityName', required: false })
  @ApiQuery({ name: 'action', required: false, enum: RetentionAction })
  async listRetentionPolicies(
    @CurrentUser() user: User,
    @Query('status') status?: RetentionPolicyStatus,
    @Query('entityName') entityName?: string,
    @Query('action') action?: RetentionAction,
  ) {
    const policies = await this.retentionService.getRetentionPolicies(this.getActor(user).organization_id, { status, entityName, action });
    return { policies };
  }

  @Get('retention-policies/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer', 'data_retention_manager')
  @ApiOperation({ summary: 'Get retention policy details' })
  @ApiParam({ name: 'id', description: 'Retention Policy ID' })
  async getRetentionPolicy(@CurrentUser() user: User, @Param('id') id: string) {
    const policy = await this.retentionService.getRetentionPolicy(id);
    return { policy };
  }

  @Put('retention-policies/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_retention_manager')
  @ApiOperation({ summary: 'Update retention policy' })
  @ApiParam({ name: 'id', description: 'Retention Policy ID' })
  async updateRetentionPolicy(@CurrentUser() user: User, @Param('id') id: string, @Body() body: any) {
    const policy = await this.retentionService.updateRetentionPolicy(id, this.mapRetentionPolicyInput(body));
    return { policy };
  }

  @Post('retention-policies/:id/approve')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Approve retention policy' })
  @ApiParam({ name: 'id', description: 'Retention Policy ID' })
  async approveRetentionPolicy(@CurrentUser() user: User, @Param('id') id: string) {
    const policy = await this.retentionService.approveRetentionPolicy(id, user.id);
    return { policy };
  }

  @Post('retention-policies/:id/execute')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_retention_manager')
  @ApiOperation({ summary: 'Execute retention policy' })
  @ApiParam({ name: 'id', description: 'Retention Policy ID' })
  async executeRetentionPolicy(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.retentionService.executePolicy(id);
    return { result };
  }

  @Post('retention-policies/execute-all')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_retention_manager')
  @ApiOperation({ summary: 'Execute all retention policies' })
  async executeAllRetentionPolicies(@CurrentUser() user: User) {
    const report = await this.retentionService.executeAllPolicies(this.getActor(user).organization_id);
    return { report };
  }

  @Get('retention-policies/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'data_governance_manager', 'data_governance_viewer')
  @ApiOperation({ summary: 'Get retention statistics' })
  async getRetentionStats(@CurrentUser() user: User) {
    const stats = await this.retentionService.getRetentionStats(this.getActor(user).organization_id);
    return { stats };
  }

  private mapRetentionPolicyInput(body: Record<string, any>): Partial<DataRetentionPolicy> {
    const mapped: Record<string, any> = { ...body };
    const aliases: Array<[string, string]> = [
      ['policyCode', 'policy_code'],
      ['entityName', 'entity_name'],
      ['systemName', 'system_name'],
      ['dataClassificationId', 'data_classification_id'],
      ['filterConditions', 'filter_conditions'],
      ['triggerType', 'trigger_type'],
      ['triggerDateField', 'trigger_date_field'],
      ['triggerBusinessEvent', 'trigger_business_event'],
      ['retentionPeriodDays', 'retention_period_days'],
      ['gracePeriodDays', 'grace_period_days'],
      ['actionParameters', 'action_parameters'],
      ['legalHoldExempt', 'legal_hold_exempt'],
      ['complianceFrameworks', 'compliance_frameworks'],
      ['regulatoryCitations', 'regulatory_citations'],
      ['businessJustification', 'business_justification'],
      ['riskAssessment', 'risk_assessment'],
      ['reviewFrequencyDays', 'review_frequency_days'],
    ];

    for (const [camelCase, snakeCase] of aliases) {
      if (body[camelCase] !== undefined) mapped[snakeCase] = body[camelCase];
      delete mapped[camelCase];
    }

    const actionParameters = mapped.action_parameters;
    if (actionParameters && typeof actionParameters === 'object') {
      const normalized = { ...actionParameters };
      const actionAliases: Array<[string, string]> = [
        ['archiveLocation', 'archive_location'],
        ['encryptionKeyId', 'encryption_key_id'],
        ['maskingRules', 'masking_rules'],
        ['anonymizationMethod', 'anonymization_method'],
        ['hardDelete', 'hard_delete'],
        ['legalHoldCheck', 'legal_hold_check'],
        ['notificationRecipients', 'notification_recipients'],
        ['approvalRequired', 'approval_required'],
        ['approvalWorkflowId', 'approval_workflow_id'],
      ];
      for (const [camelCase, snakeCase] of actionAliases) {
        if (actionParameters[camelCase] !== undefined) normalized[snakeCase] = actionParameters[camelCase];
        delete normalized[camelCase];
      }
      mapped.action_parameters = normalized;
    }

    const schedule = mapped.schedule;
    if (schedule && typeof schedule === 'object') {
      const normalized = { ...schedule };
      if (schedule.cronExpression !== undefined) normalized.cron_expression = schedule.cronExpression;
      if (schedule.batchSize !== undefined) normalized.batch_size = schedule.batchSize;
      if (schedule.batchWindow !== undefined) normalized.batch_window = schedule.batchWindow;
      delete normalized.cronExpression;
      delete normalized.batchSize;
      delete normalized.batchWindow;
      mapped.schedule = normalized;
    }

    const riskAssessment = mapped.risk_assessment;
    if (riskAssessment && typeof riskAssessment === 'object') {
      const normalized = { ...riskAssessment };
      for (const [camelCase, snakeCase] of [
        ['dataLossRisk', 'data_loss_risk'],
        ['complianceRisk', 'compliance_risk'],
        ['operationalImpact', 'operational_impact'],
        ['mitigationMeasures', 'mitigation_measures'],
      ] as Array<[string, string]>) {
        if (riskAssessment[camelCase] !== undefined) normalized[snakeCase] = riskAssessment[camelCase];
        delete normalized[camelCase];
      }
      mapped.risk_assessment = normalized;
    }

    return mapped as Partial<DataRetentionPolicy>;
  }
}
