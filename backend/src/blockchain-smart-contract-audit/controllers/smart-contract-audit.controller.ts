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
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { SmartContractAuditService } from '../services/smart-contract-audit.service';
import {
  CreateSmartContractAuditDto,
  UpdateSmartContractAuditDto,
  AuditResponseDto,
  ListSmartContractAuditsDto,
  CreateContractVulnerabilityDto,
  CreateAuditFindingDto,
  CreateContractRemediationDto,
  UpdateContractRemediationDto,
  AuditStatsDto,
  SecurityScoreBreakdownDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import {
  SmartContractAudit,
  ContractVulnerability,
  AuditFinding,
  ContractRemediation,
  ContractType,
  AuditStatus,
  Severity,
  RemediationStatus,
} from '../entities';

@ApiTags('Blockchain Smart Contract Audit')
@ApiBearerAuth()
@Controller('api/v1/private/blockchain-smart-contract-audit')
@UseGuards(AuthGuard, PermissionsGuard)
export class SmartContractAuditController {
  constructor(
    private readonly auditService: SmartContractAuditService,
  ) {}

  // ==================== AUDIT ENDPOINTS ====================

  @Post('audits')
  @RequirePermissions('smart_contract_audit:write')
  @ApiOperation({ summary: 'Create a smart contract audit' })
  @ApiResponse({ status: 201, description: 'Audit created', type: SmartContractAudit })
  async createAudit(
    @CurrentUser() user: User,
    @Body() createAuditDto: CreateSmartContractAuditDto,
  ): Promise<SmartContractAudit> {
    return this.auditService.createAudit(
      user.organization_id,
      createAuditDto,
      user.id,
    );
  }

  @Get('audits')
  @RequirePermissions('smart_contract_audit:read')
  @ApiOperation({ summary: 'List smart contract audits' })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(AuditStatus) })
  @ApiQuery({ name: 'contractType', required: false, enum: Object.values(ContractType) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listAudits(
    @CurrentUser() user: User,
    @Query() filters: ListSmartContractAuditsDto,
  ): Promise<{ data: SmartContractAudit[]; total: number }> {
    return this.auditService.findAudits(user.organization_id, filters);
  }

  @Get('audits/:auditId')
  @RequirePermissions('smart_contract_audit:read')
  @ApiOperation({ summary: 'Get a smart contract audit by ID' })
  @ApiResponse({ status: 200, description: 'Audit found', type: SmartContractAudit })
  @ApiResponse({ status: 404, description: 'Audit not found' })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async getAudit(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
  ): Promise<SmartContractAudit> {
    return this.auditService.findAuditById(user.organization_id, auditId);
  }

  @Patch('audits/:auditId')
  @RequirePermissions('smart_contract_audit:write')
  @ApiOperation({ summary: 'Update a smart contract audit' })
  @ApiResponse({ status: 200, description: 'Audit updated', type: SmartContractAudit })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async updateAudit(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Body() updateAuditDto: UpdateSmartContractAuditDto,
  ): Promise<SmartContractAudit> {
    return this.auditService.updateAudit(
      user.organization_id,
      auditId,
      updateAuditDto,
      user.id,
    );
  }

  @Delete('audits/:auditId')
  @RequirePermissions('smart_contract_audit:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a smart contract audit' })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async deleteAudit(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
  ): Promise<void> {
    return this.auditService.deleteAudit(user.organization_id, auditId);
  }

  @Post('audits/:auditId/start')
  @RequirePermissions('smart_contract_audit:write')
  @ApiOperation({ summary: 'Start a smart contract audit' })
  @ApiResponse({ status: 200, description: 'Audit started', type: SmartContractAudit })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async startAudit(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
  ): Promise<SmartContractAudit> {
    return this.auditService.startAudit(user.organization_id, auditId, user.id);
  }

  @Post('audits/:auditId/run')
  @RequirePermissions('smart_contract_audit:write')
  @ApiOperation({ summary: 'Run automated smart contract audit' })
  @ApiResponse({ status: 200, description: 'Audit completed', type: SmartContractAudit })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async runAutomatedAudit(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
  ): Promise<SmartContractAudit> {
    return this.auditService.runAutomatedAudit(
      user.organization_id,
      auditId,
      user.id,
    );
  }

  @Post('audits/:auditId/complete')
  @RequirePermissions('smart_contract_audit:write')
  @ApiOperation({ summary: 'Complete a smart contract audit with results' })
  @ApiResponse({ status: 200, description: 'Audit completed', type: SmartContractAudit })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async completeAudit(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Body()
    body: {
      securityScore: number;
      riskScore: number;
      totalFindings: number;
      criticalFindings: number;
      highFindings: number;
      mediumFindings: number;
      lowFindings: number;
      infoFindings: number;
      toolResults?: Record<string, any>;
      summary?: Record<string, any>;
    },
  ): Promise<SmartContractAudit> {
    return this.auditService.completeAudit(user.organization_id, auditId, body);
  }

  @Post('audits/:auditId/fail')
  @RequirePermissions('smart_contract_audit:write')
  @ApiOperation({ summary: 'Mark a smart contract audit as failed' })
  @ApiResponse({ status: 200, description: 'Audit failed', type: SmartContractAudit })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async failAudit(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Body() body: { reason?: string },
  ): Promise<SmartContractAudit> {
    return this.auditService.failAudit(
      user.organization_id,
      auditId,
      body.reason || 'Audit failed',
    );
  }

  // ==================== VULNERABILITY ENDPOINTS ====================

  @Post('audits/:auditId/vulnerabilities')
  @RequirePermissions('smart_contract_audit:write')
  @ApiOperation({ summary: 'Create a contract vulnerability' })
  @ApiResponse({ status: 201, description: 'Vulnerability created', type: ContractVulnerability })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async createVulnerability(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Body() createVulnerabilityDto: CreateContractVulnerabilityDto,
  ): Promise<ContractVulnerability> {
    return this.auditService.createVulnerability(
      user.organization_id,
      createVulnerabilityDto,
      auditId,
    );
  }

  @Get('audits/:auditId/vulnerabilities')
  @RequirePermissions('smart_contract_audit:read')
  @ApiOperation({ summary: 'List contract vulnerabilities' })
  @ApiQuery({ name: 'severity', required: false, enum: Object.values(Severity) })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async listVulnerabilities(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Query('severity') severity?: Severity,
    @Query('page', ParseIntPipe, new DefaultValuePipe(1)) page = 1,
    @Query('limit', ParseIntPipe, new DefaultValuePipe(50)) limit = 50,
  ): Promise<{ data: ContractVulnerability[]; total: number }> {
    return this.auditService.findVulnerabilities(user.organization_id, auditId, {
      severity,
      page,
      limit,
    });
  }

  @Get('audits/:auditId/vulnerabilities/:vulnerabilityId')
  @RequirePermissions('smart_contract_audit:read')
  @ApiOperation({ summary: 'Get a contract vulnerability by ID' })
  @ApiResponse({ status: 200, description: 'Vulnerability found', type: ContractVulnerability })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  @ApiParam({ name: 'vulnerabilityId', description: 'Vulnerability UUID' })
  async getVulnerability(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Param('vulnerabilityId', ParseUUIDPipe) vulnerabilityId: string,
  ): Promise<ContractVulnerability> {
    return this.auditService.findVulnerabilityById(user.organization_id, vulnerabilityId);
  }

  // ==================== FINDING ENDPOINTS ====================

  @Post('audits/:auditId/findings')
  @RequirePermissions('smart_contract_audit:write')
  @ApiOperation({ summary: 'Create an audit finding' })
  @ApiResponse({ status: 201, description: 'Finding created', type: AuditFinding })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async createFinding(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Body() createFindingDto: CreateAuditFindingDto,
  ): Promise<AuditFinding> {
    return this.auditService.createFinding(
      user.organization_id,
      createFindingDto,
      auditId,
    );
  }

  @Get('audits/:auditId/findings')
  @RequirePermissions('smart_contract_audit:read')
  @ApiOperation({ summary: 'List audit findings' })
  @ApiQuery({ name: 'severity', required: false, enum: Object.values(Severity) })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async listFindings(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Query('severity') severity?: Severity,
    @Query('page', ParseIntPipe, new DefaultValuePipe(1)) page = 1,
    @Query('limit', ParseIntPipe, new DefaultValuePipe(50)) limit = 50,
  ): Promise<{ data: AuditFinding[]; total: number }> {
    return this.auditService.findFindings(user.organization_id, auditId, {
      severity,
      page,
      limit,
    });
  }

  // ==================== REMEDIATION ENDPOINTS ====================

  @Post('audits/:auditId/remediations')
  @RequirePermissions('smart_contract_audit:write')
  @ApiOperation({ summary: 'Create a contract remediation' })
  @ApiResponse({ status: 201, description: 'Remediation created', type: ContractRemediation })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async createRemediation(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Body() createRemediationDto: CreateContractRemediationDto,
  ): Promise<ContractRemediation> {
    return this.auditService.createRemediation(
      user.organization_id,
      createRemediationDto,
      auditId,
      user.id,
    );
  }

  @Get('audits/:auditId/remediations')
  @RequirePermissions('smart_contract_audit:read')
  @ApiOperation({ summary: 'List contract remediations' })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(RemediationStatus) })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  @ApiParam({ name: 'auditId', description: 'Audit UUID' })
  async listRemediations(
    @CurrentUser() user: User,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Query('status') status?: RemediationStatus,
    @Query('page', ParseIntPipe, new DefaultValuePipe(1)) page = 1,
    @Query('limit', ParseIntPipe, new DefaultValuePipe(50)) limit = 50,
  ): Promise<{ data: ContractRemediation[]; total: number }> {
    return this.auditService.findRemediations(user.organization_id, auditId, {
      status,
      page,
      limit,
    });
  }

  @Patch('remediations/:remediationId')
  @RequirePermissions('smart_contract_audit:write')
  @ApiOperation({ summary: 'Update a contract remediation' })
  @ApiResponse({ status: 200, description: 'Remediation updated', type: ContractRemediation })
  @ApiParam({ name: 'remediationId', description: 'Remediation UUID' })
  async updateRemediation(
    @CurrentUser() user: User,
    @Param('remediationId', ParseUUIDPipe) remediationId: string,
    @Body() updateRemediationDto: UpdateContractRemediationDto,
  ): Promise<ContractRemediation> {
    return this.auditService.updateRemediation(
      user.organization_id,
      remediationId,
      updateRemediationDto,
      user.id,
    );
  }

  @Delete('remediations/:remediationId')
  @RequirePermissions('smart_contract_audit:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a contract remediation' })
  @ApiParam({ name: 'remediationId', description: 'Remediation UUID' })
  async deleteRemediation(
    @CurrentUser() user: User,
    @Param('remediationId', ParseUUIDPipe) remediationId: string,
  ): Promise<void> {
    return this.auditService.deleteRemediation(user.organization_id, remediationId);
  }

  // ==================== STATS & REPORTING ENDPOINTS ====================

  @Get('stats')
  @RequirePermissions('smart_contract_audit:read')
  @ApiOperation({ summary: 'Get smart contract audit statistics' })
  @ApiResponse({ status: 200, description: 'Audit statistics', type: AuditStatsDto })
  async getAuditStats(
    @CurrentUser() user: User,
  ): Promise<AuditStatsDto> {
    return this.auditService.getAuditStats(user.organization_id);
  }

  @Get('security-score-breakdown')
  @RequirePermissions('smart_contract_audit:read')
  @ApiOperation({ summary: 'Get security score breakdown for all contracts' })
  @ApiResponse({
    status: 200,
    description: 'Security score breakdown',
    type: [SecurityScoreBreakdownDto],
  })
  async getSecurityScoreBreakdown(
    @CurrentUser() user: User,
  ): Promise<SecurityScoreBreakdownDto[]> {
    return this.auditService.getSecurityScoreBreakdown(user.organization_id);
  }
}
