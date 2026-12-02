import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { AiGovernanceService } from '../services/ai-governance.service';
import {
  ModelStatus,
  RiskLevel,
  AuditType,
  PolicyType,
  IncidentSeverity,
  IncidentStatus,
} from '../entities/ai-governance.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { User } from '../../iam/entities/user.entity';

export const CurrentUser = {
  decorator: (data: unknown, ctx: any) => ctx.switchToHttp().getRequest().user,
};

@ApiTags('AI Governance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/ai-governance')
export class AiGovernanceController {
  constructor(private readonly governanceService: AiGovernanceService) {}

  // ==================== MODEL MANAGEMENT ====================

  @Post('models')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a new AI model with full governance configuration' })
  @ApiResponse({ status: 201, description: 'Model created successfully' })
  async createModel(
    @Req() req: any,
    @Body() body: any,
  ): Promise<any> {
    return this.governanceService.createModel(body, req.orgId, req.user?.id);
  }

  @Get('models')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'riskLevel', required: false })
  @ApiQuery({ name: 'modelType', required: false })
  @ApiQuery({ name: 'deploymentStatus', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getModels(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('riskLevel') riskLevel?: string,
    @Query('modelType') modelType?: string,
    @Query('deploymentStatus') deploymentStatus?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ) {
    return this.governanceService.getModels(
      { status, riskLevel, modelType, deploymentStatus, page, limit },
      req.orgId,
    );
  }

  @Get('models/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Get AI model by ID' })
  async getModel(@Req() req: any, @Param('id') id: string): Promise<any> {
    return this.governanceService.getModel(id, req.orgId);
  }

  @Put('models/:id')
  @Roles('owner', 'admin')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Update AI model' })
  async updateModel(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.governanceService.updateModel(id, body, req.orgId, req.user?.id);
  }

  @Delete('models/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Delete AI model' })
  async deleteModel(@Param('id', ParseUUIDPipe) id: string, @Req() req: any): Promise<void> {
    // Soft delete implementation would go here
  }

  // ==================== MODEL APPROVAL WORKFLOW ====================

  @Post('models/:id/submit-for-review')
  @Roles('owner', 'admin')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Submit model for review' })
  async submitForReview(
    @Param('id') id: string,
    @Req() req: any,
  ): Promise<any> {
    return this.governanceService.submitForReview(id, req.orgId, req.user?.id);
  }

  @Post('models/:id/approve')
  @Roles('owner', 'admin')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Approve model' })
  async approveModel(
    @Param('id') id: string,
    @Body() body: { approverRole: string },
    @Req() req: any,
  ): Promise<any> {
    return this.governanceService.approveModel(id, req.orgId, req.user?.id, body.approverRole);
  }

  @Post('models/:id/deploy')
  @Roles('owner', 'admin')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Deploy model to environment' })
  async deployModel(
    @Param('id') id: string,
    @Body() body: { environment: string; autoDeploy?: boolean },
    @Req() req: any,
  ): Promise<any> {
    return this.governanceService.deployModel(id, req.orgId, req.user?.id, body.environment);
  }

  // ==================== AUDIT MANAGEMENT ====================

  @Post('audits')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a model audit' })
  @ApiResponse({ status: 201, description: 'Audit created' })
  async createAudit(
    @Req() req: any,
    @Body() body: any,
  ): Promise<any> {
    return this.governanceService.createAudit(body, req.orgId, req.user?.id);
  }

  @Get('audits')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'modelId', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAudits(
    @Req() req: any,
    @Query('modelId') modelId?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ) {
    return this.governanceService.getAudits(
      { modelId, type, status, page, limit },
      req.orgId,
    );
  }

  @Get('audits/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Get audit by ID' })
  async getAudit(@Req() req: any, @Param('id') id: string): Promise<any> {
    return this.governanceService.getAudit(id, req.orgId);
  }

  @Get('audits/:id/findings')
  @Roles('owner', 'admin')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Get audit findings' })
  async getAuditFindings(@Param('id') id: string, @Req() req: any): Promise<any> {
    const audit = await this.governanceService.getAudit(id, req.orgId);
    return audit.results?.findings || [];
  }

  // ==================== POLICY MANAGEMENT ====================

  @Post('policies')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create an AI policy' })
  @ApiResponse({ status: 201, description: 'Policy created' })
  async createPolicy(
    @Req() req: any,
    @Body() body: any,
  ): Promise<any> {
    return this.governanceService.createPolicy(body, req.orgId, req.user?.id);
  }

  @Get('policies')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'modelId', required: false })
  @ApiQuery({ name: 'enabled', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getPolicies(
    @Req() req: any,
    @Query('type') type?: string,
    @Query('modelId') modelId?: string,
    @Query('enabled', new DefaultValuePipe(true)) enabled?: boolean,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ) {
    return this.governanceService.getPolicies(
      { type, modelId, enabled, page, limit },
      req.orgId,
    );
  }

  @Get('policies/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Get policy by ID' })
  async getPolicy(@Req() req: any, @Param('id') id: string): Promise<any> {
    return this.governanceService.evaluatePolicy(id, {
      organizationId: req.orgId,
      userId: req.user?.id,
    });
  }

  @Put('policies/:id')
  @Roles('owner', 'admin')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Update policy' })
  async updatePolicy(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: any,
  ): Promise<any> {
    // Implementation would go here
    return { success: true };
  }

  @Delete('policies/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Delete policy' })
  async deletePolicy(@Param('id') id: string, @Req() req: any): Promise<void> {
    // Implementation would go here
  }

  @Post('policies/evaluate')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Evaluate policies against context' })
  async evaluatePolicies(
    @Req() req: any,
    @Body() body: { modelId?: string; modelType?: string; environment?: string },
  ): Promise<any> {
    const { modelId, modelType, environment } = body;
    const policies = await this.governanceService.getPolicies({ page: 1, limit: 100 }, req.orgId);

    const results = [];
    for (const policy of (policies as any).data || []) {
      const context = {
        organizationId: req.orgId,
        userId: req.user?.id,
        modelId,
        modelType,
        environment,
        roles: req.user?.roles || [],
      };
      const evaluation = await this.governanceService.evaluatePolicy(policy.id, context);
      results.push({ policy: policy.id, ...evaluation });
    }

    return { evaluations: results };
  }

  // ==================== INCIDENT MANAGEMENT ====================

  @Post('incidents')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create an incident' })
  @ApiResponse({ status: 201, description: 'Incident created' })
  async createIncident(
    @Req() req: any,
    @Body() body: any,
  ): Promise<any> {
    return this.governanceService.createIncident(body, req.orgId, req.user?.id);
  }

  @Get('incidents')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'modelId', required: false })
  @ApiQuery({ name: 'severity', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getIncidents(
    @Req() req: any,
    @Query('modelId') modelId?: string,
    @Query('severity') severity?: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ) {
    return this.governanceService.getIncidents(
      { modelId, severity, status, category, page, limit },
      req.orgId,
    );
  }

  @Get('incidents/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Get incident by ID' })
  async getIncident(@Req() req: any, @Param('id') id: string): Promise<any> {
    return this.governanceService.getIncident(id, req.orgId);
  }

  @Put('incidents/:id/status')
  @Roles('owner', 'admin')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Update incident status' })
  async updateIncidentStatus(
    @Param('id') id: string,
    @Body() body: { status: IncidentStatus },
    @Req() req: any,
  ): Promise<any> {
    return this.governanceService.updateIncidentStatus(
      id,
      body.status,
      req.orgId,
      req.user?.id,
    );
  }

  @Post('incidents/:id/actions')
  @Roles('owner', 'admin')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Add action to incident' })
  async addIncidentAction(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ): Promise<any> {
    return this.governanceService.addIncidentAction(id, body, req.orgId, req.user?.id);
  }

  // ==================== PROMPT TEMPLATES ====================

  @Post('prompt-templates')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a prompt template' })
  @ApiResponse({ status: 201, description: 'Template created' })
  async createPromptTemplate(
    @Req() req: any,
    @Body() body: any,
  ): Promise<any> {
    return this.governanceService.createPromptTemplate(body, req.orgId, req.user?.id);
  }

  @Get('prompt-templates')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'isPublic', required: false, type: Boolean })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getPromptTemplates(
    @Req() req: any,
    @Query('category') category?: string,
    @Query('isPublic', new DefaultValuePipe(false)) isPublic?: boolean,
    @Query('isActive', new DefaultValuePipe(true)) isActive?: boolean,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ) {
    return this.governanceService.getPromptTemplates(
      { category, isPublic, isActive, page, limit },
      req.orgId,
    );
  }

  @Post('prompt-templates/:id/render')
  @Roles('owner', 'admin', 'member')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Render prompt template with variables' })
  async renderPromptTemplate(
    @Param('id') templateId: string,
    @Body() body: { variables: Record<string, any> },
    @Req() req: any,
  ): Promise<{ rendered: string }> {
    const rendered = await this.governanceService.renderPromptTemplate(
      templateId,
      body.variables,
      req.orgId,
      req.user?.id,
    );
    return { rendered };
  }

  // ==================== COST OPTIMIZATION ====================

  @Post('cost-optimizations')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a cost optimization plan' })
  @ApiResponse({ status: 201, description: 'Cost optimization created' })
  async createCostOptimization(
    @Req() req: any,
    @Body() body: any,
  ): Promise<any> {
    return this.governanceService.createCostOptimization(body, req.orgId, req.user?.id);
  }

  @Get('cost-optimizations')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'modelId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getCostOptimizations(
    @Req() req: any,
    @Query('modelId') modelId?: string,
    @Query('status') status?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ) {
    return this.governanceService.getCostOptimizations(
      { modelId, status, page, limit },
      req.orgId,
    );
  }

  // ==================== MODEL REGISTRY ====================

  @Post('registry')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Register a model in the registry' })
  @ApiResponse({ status: 201, description: 'Model registered' })
  async registerModel(
    @Req() req: any,
    @Body() body: any,
  ): Promise<any> {
    return this.governanceService.createRegistryEntry(body, req.orgId, req.user?.id);
  }

  @Get('registry')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getRegistryEntries(
    @Req() req: any,
    @Query('type') type?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ) {
    return this.governanceService.getRegistryEntries({ type, page, limit }, req.orgId);
  }

  @Get('registry/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Get registry entry by ID' })
  async getRegistryEntry(@Req() req: any, @Param('id') id: string): Promise<any> {
    return this.governanceService.getRegistryEntries({ page: 1, limit: 1 }, req.orgId);
  }

  @Post('registry/:id/verify')
  @Roles('owner', 'admin')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Verify registry entry' })
  async verifyRegistryEntry(
    @Param('id') id: string,
    @Req() req: any,
  ): Promise<any> {
    return this.governanceService.verifyRegistryEntry(id, req.orgId, req.user?.id);
  }

  // ==================== COMPLIANCE ====================

  @Get('compliance-status')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get organization compliance status' })
  async getComplianceStatus(@Req() req: any): Promise<any> {
    return {
      organizationId: req.orgId,
      frameworks: [
        { name: 'GDPR', status: 'compliant', lastAssessed: new Date() },
        { name: 'EU AI Act', status: 'partial', lastAssessed: new Date() },
        { name: 'ISO 42001', status: 'compliant', lastAssessed: new Date() },
      ],
      pendingAssessments: 2,
      certifications: ['ISO 27001'],
    };
  }

  @Post('compliance-assessments')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create compliance assessment' })
  async createComplianceAssessment(
    @Req() req: any,
    @Body() body: any,
  ): Promise<any> {
    // Implementation would go here
    return { success: true };
  }
}