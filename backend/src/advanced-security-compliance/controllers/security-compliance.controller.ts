import { Controller, Get, Post, Put, Body, Param, Query, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { SecurityComplianceService } from '../services/security-compliance.service';
import { ThreatLevel, ThreatStatus, VulnerabilitySeverity, ComplianceStandard } from '../entities/security-compliance.entity';
import { CurrentUser } from '../../auth/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Advanced Security & Compliance')
@ApiBearerAuth()
@Controller(['api/v1/private/advanced-security', 'api/v1/advanced-security', 'advanced-security'])
@UseGuards(JwtAuthGuard)
export class SecurityComplianceController {
  constructor(private readonly securityService: SecurityComplianceService) {}

  // ==================== Threats ====================

  @Post('threats')
  @ApiOperation({ summary: 'Create a security threat' })
  @ApiResponse({ status: 201, description: 'Threat created successfully' })
  async createThreat(
    @OrganizationContext() organizationId: string,
    @Body() threatData: Partial<any>,
  ) {
    return this.securityService.createThreat(organizationId, threatData);
  }

  @Get('threats')
  @ApiOperation({ summary: 'List security threats' })
  @ApiResponse({ status: 200, description: 'List of threats' })
  async findThreats(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('threatLevel') threatLevel?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.securityService.findThreats(organizationId, {
      status: status as any,
      threatLevel: threatLevel as any,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Put('threats/:threatId/status')
  @ApiOperation({ summary: 'Update threat status' })
  @ApiResponse({ status: 200, description: 'Threat updated successfully' })
  async updateThreatStatus(
    @Param('threatId') threatId: string,
    @Body() body: { status: string; [key: string]: any },
  ) {
    const { status, ...updateData } = body;
    return this.securityService.updateThreatStatus(threatId, status as any, updateData);
  }

  @Put('threats/:threatId/assign')
  @ApiOperation({ summary: 'Assign threat to user' })
  @ApiResponse({ status: 200, description: 'Threat assigned successfully' })
  async assignThreat(
    @Param('threatId') threatId: string,
    @Body('userId') userId: string,
  ) {
    return this.securityService.assignThreat(threatId, userId);
  }

  // ==================== Vulnerabilities ====================

  @Post('vulnerabilities')
  @ApiOperation({ summary: 'Create a vulnerability' })
  @ApiResponse({ status: 201, description: 'Vulnerability created successfully' })
  async createVulnerability(
    @OrganizationContext() organizationId: string,
    @Body() vulnData: Partial<any>,
  ) {
    return this.securityService.createVulnerability(organizationId, vulnData);
  }

  @Get('vulnerabilities')
  @ApiOperation({ summary: 'List vulnerabilities' })
  @ApiResponse({ status: 200, description: 'List of vulnerabilities' })
  async findVulnerabilities(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('minCvss') minCvss?: number,
    @Query('affectedComponent') affectedComponent?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.securityService.findVulnerabilities(organizationId, {
      status,
      severity: severity as any,
      minCvss,
      affectedComponent,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Put('vulnerabilities/:vulnId/status')
  @ApiOperation({ summary: 'Update vulnerability status' })
  @ApiResponse({ status: 200, description: 'Vulnerability updated successfully' })
  async updateVulnerabilityStatus(
    @Param('vulnId') vulnId: string,
    @Body() body: { status: string; [key: string]: any },
  ) {
    const { status, ...updateData } = body;
    return this.securityService.updateVulnerabilityStatus(vulnId, status, updateData);
  }

  @Put('vulnerabilities/:vulnId/assign')
  @ApiOperation({ summary: 'Assign vulnerability to user' })
  @ApiResponse({ status: 200, description: 'Vulnerability assigned successfully' })
  async assignVulnerability(
    @Param('vulnId') vulnId: string,
    @Body('userId') userId: string,
  ) {
    return this.securityService.assignVulnerability(vulnId, userId);
  }

  // ==================== Incidents ====================

  @Post('incidents')
  @ApiOperation({ summary: 'Create a security incident' })
  @ApiResponse({ status: 201, description: 'Incident created successfully' })
  async createIncident(
    @OrganizationContext() organizationId: string,
    @Body() incidentData: Partial<any>,
  ) {
    return this.securityService.createIncident(organizationId, incidentData);
  }

  @Get('incidents')
  @ApiOperation({ summary: 'List security incidents' })
  @ApiResponse({ status: 200, description: 'List of incidents' })
  async findIncidents(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.securityService.findIncidents(organizationId, {
      status,
      severity: severity as any,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Put('incidents/:incidentId')
  @ApiOperation({ summary: 'Update security incident' })
  @ApiResponse({ status: 200, description: 'Incident updated successfully' })
  async updateIncident(
    @Param('incidentId') incidentId: string,
    @Body() updateData: Partial<any>,
  ) {
    return this.securityService.updateIncident(incidentId, updateData);
  }

  @Post('incidents/:incidentId/timeline')
  @ApiOperation({ summary: 'Add timeline entry to incident' })
  @ApiResponse({ status: 200, description: 'Timeline entry added successfully' })
  async addIncidentTimelineEntry(
    @Param('incidentId') incidentId: string,
    @Body() entry: Record<string, any>,
  ) {
    return this.securityService.addIncidentTimelineEntry(incidentId, entry);
  }

  // ==================== Compliance ====================

  @Post('compliance/frameworks')
  @ApiOperation({ summary: 'Create a compliance framework' })
  @ApiResponse({ status: 201, description: 'Framework created successfully' })
  async createFramework(
    @OrganizationContext() organizationId: string,
    @Body() frameworkData: Partial<any>,
  ) {
    return this.securityService.createFramework(organizationId, frameworkData);
  }

  @Get('compliance/frameworks')
  @ApiOperation({ summary: 'List compliance frameworks' })
  @ApiResponse({ status: 200, description: 'List of frameworks' })
  async findFrameworks(
    @OrganizationContext() organizationId: string,
    @Query('standard') standard?: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.securityService.findFrameworks(organizationId, {
      standard: standard as any,
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Put('compliance/frameworks/:frameworkId/score')
  @ApiOperation({ summary: 'Update framework compliance score' })
  @ApiResponse({ status: 200, description: 'Score updated successfully' })
  async updateFrameworkScore(
    @Param('frameworkId') frameworkId: string,
    @Body('overallScore') overallScore: number,
  ) {
    return this.securityService.updateFrameworkScore(frameworkId, overallScore);
  }

  @Post('compliance/controls')
  @ApiOperation({ summary: 'Create a compliance control' })
  @ApiResponse({ status: 201, description: 'Control created successfully' })
  async createControl(@Body() controlData: Partial<any>) {
    return this.securityService.createControl(controlData);
  }

  @Put('compliance/controls/:controlId/status')
  @ApiOperation({ summary: 'Update control status' })
  @ApiResponse({ status: 200, description: 'Control updated successfully' })
  async updateControlStatus(
    @Param('controlId') controlId: string,
    @CurrentUser() user: User,
    @Body() body: { status: string; testResults?: Record<string, any> },
  ) {
    return this.securityService.updateControlStatus(controlId, body.status, body.testResults, user.id);
  }

  // ==================== Policies ====================

  @Post('policies')
  @ApiOperation({ summary: 'Create a security policy' })
  @ApiResponse({ status: 201, description: 'Policy created successfully' })
  async createPolicy(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() policyData: Partial<any>,
  ) {
    return this.securityService.createPolicy(organizationId, user.id, policyData);
  }

  @Get('policies')
  @ApiOperation({ summary: 'List security policies' })
  @ApiResponse({ status: 200, description: 'List of policies' })
  async findPolicies(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('policyType') policyType?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.securityService.findPolicies(organizationId, {
      status,
      policyType,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('policies/:policyId/approve')
  @ApiOperation({ summary: 'Approve security policy' })
  @ApiResponse({ status: 200, description: 'Policy approved successfully' })
  async approvePolicy(
    @Param('policyId') policyId: string,
    @CurrentUser() user: User,
  ) {
    return this.securityService.approvePolicy(policyId, user.id);
  }

  // ==================== Access Reviews ====================

  @Post('access-reviews')
  @ApiOperation({ summary: 'Create an access review' })
  @ApiResponse({ status: 201, description: 'Access review created successfully' })
  async createAccessReview(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() reviewData: Partial<any>,
  ) {
    return this.securityService.createAccessReview(organizationId, user.id, reviewData);
  }

  @Get('access-reviews')
  @ApiOperation({ summary: 'List access reviews' })
  @ApiResponse({ status: 200, description: 'List of access reviews' })
  async findAccessReviews(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('reviewPeriod') reviewPeriod?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.securityService.findAccessReviews(organizationId, {
      status,
      reviewPeriod,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('access-reviews/:reviewId/complete')
  @ApiOperation({ summary: 'Complete access review' })
  @ApiResponse({ status: 200, description: 'Access review completed successfully' })
  async completeAccessReview(
    @Param('reviewId') reviewId: string,
  ) {
    return this.securityService.completeAccessReview(reviewId);
  }

  // ==================== Audit Logs ====================

  @Post('audit-logs')
  @ApiOperation({ summary: 'Create audit log entry' })
  @ApiResponse({ status: 201, description: 'Audit log created successfully' })
  async createAuditLog(
    @OrganizationContext() organizationId: string,
    @Body() logData: Partial<any>,
  ) {
    return this.securityService.createAuditLog(organizationId, logData);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'List audit logs' })
  @ApiResponse({ status: 200, description: 'List of audit logs' })
  async findAuditLogs(
    @OrganizationContext() organizationId: string,
    @Query('action') action?: string,
    @Query('userId') userId?: string,
    @Query('resourceType') resourceType?: string,
    @Query('resourceId') resourceId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.securityService.findAuditLogs(organizationId, {
      action,
      userId,
      resourceType,
      resourceId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }
}