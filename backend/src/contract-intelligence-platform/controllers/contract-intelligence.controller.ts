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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';

import { ContractIntelligenceService } from '../services/contract-intelligence.service';
import { ContractIntelligenceAnalysis, ContractAnalysisType, ContractRiskLevel, ContractInsightType, InsightSeverity } from '../entities/contract-intelligence.entity';
import { ContractIntelligenceInsight } from '../entities/contract-intelligence.entity';
import { ContractClauseLibrary } from '../entities/contract-intelligence.entity';
import { ContractNegotiationPlaybook } from '../entities/contract-intelligence.entity';
import { ContractBenchmarkData } from '../entities/contract-intelligence.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Contract Intelligence Platform')
@ApiBearerAuth()
@Controller(['api/v1/private/contract-intelligence-platform', 'contract-intelligence'])
@UseGuards(JwtAuthGuard, RolesGuard)
export class ContractIntelligenceController {
  constructor(private readonly service: ContractIntelligenceService) {}

  // Contract Analysis
  @Post('contracts/:contractId/analyze')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director', 'compliance_officer')
  @ApiOperation({ summary: 'Run contract intelligence analysis' })
  @ApiResponse({ status: 201, type: ContractIntelligenceAnalysis })
  async analyzeContract(
    @Param('contractId') contractId: string,
    @Body() body: {
      analysisType: ContractAnalysisType;
      parameters?: Record<string, any>;
    },
    @CurrentUser() user: User,
  ): Promise<ContractIntelligenceAnalysis> {
    return this.service.analyzeContract(contractId, body.analysisType, body.parameters || {}, user.id);
  }

  @Get('contracts/:contractId/analyses')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director', 'compliance_officer', 'category_manager')
  @ApiOperation({ summary: 'List analyses for a contract' })
  @ApiResponse({ status: 200, type: [ContractIntelligenceAnalysis] })
  async listContractAnalyses(
    @Param('contractId') contractId: string,
    @CurrentUser() user: User,
    @Query('analysisType') analysisType?: ContractAnalysisType,
  ): Promise<ContractIntelligenceAnalysis[]> {
    return this.service.listAnalyses({ organizationId: user.organizationId, contractId, analysisType });
  }

  @Get('analyses/:id')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director', 'compliance_officer', 'category_manager')
  @ApiOperation({ summary: 'Get contract analysis by ID' })
  @ApiResponse({ status: 200, type: ContractIntelligenceAnalysis })
  async getAnalysis(@Param('id') id: string): Promise<ContractIntelligenceAnalysis> {
    return this.service.getAnalysis(id);
  }

  @Get('analyses')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director', 'compliance_officer')
  @ApiOperation({ summary: 'List all contract analyses' })
  @ApiResponse({ status: 200, type: [ContractIntelligenceAnalysis] })
  async listAnalyses(
    @CurrentUser() user: User,
    @Query('contractId') contractId?: string,
    @Query('supplierId') supplierId?: string,
    @Query('analysisType') analysisType?: ContractAnalysisType,
    @Query('status') status?: string,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<ContractIntelligenceAnalysis[]> {
    return this.service.listAnalyses({
      organizationId: user.organizationId,
      contractId,
      supplierId,
      analysisType,
      status,
      offset,
      limit,
    });
  }

  // Contract Risk Profile
  @Get('contracts/:contractId/risk-profile')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director', 'compliance_officer', 'risk_manager')
  @ApiOperation({ summary: 'Get contract risk profile' })
  @ApiResponse({ status: 200 })
  async getContractRiskProfile(@Param('contractId') contractId: string): Promise<any> {
    return this.service.getContractRiskProfile(contractId);
  }

  // Supplier Contract Portfolio
  @Get('suppliers/:supplierId/portfolio')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director', 'supplier_manager')
  @ApiOperation({ summary: 'Get supplier contract portfolio analysis' })
  @ApiResponse({ status: 200 })
  async getSupplierContractPortfolio(@Param('supplierId') supplierId: string): Promise<any> {
    return this.service.getSupplierContractPortfolio(supplierId);
  }

  // Insights Management
  @Get('insights')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director', 'compliance_officer', 'category_manager', 'risk_manager')
  @ApiOperation({ summary: 'List contract insights with filters' })
  @ApiResponse({ status: 200, type: [ContractIntelligenceInsight] })
  async listInsights(
    @CurrentUser() user: User,
    @Query('contractId') contractId?: string,
    @Query('supplierId') supplierId?: string,
    @Query('type') type?: ContractInsightType,
    @Query('severity') severity?: InsightSeverity,
    @Query('status') status?: string,
    @Query('actionOwnerId') actionOwnerId?: string,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<ContractIntelligenceInsight[]> {
    return this.service.getInsights({
      organizationId: user.organizationId,
      contractId,
      supplierId,
      type,
      severity,
      status,
      actionOwnerId,
      offset,
      limit,
    });
  }

  @Get('insights/:id')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director', 'compliance_officer', 'category_manager')
  @ApiOperation({ summary: 'Get insight by ID' })
  @ApiResponse({ status: 200, type: ContractIntelligenceInsight })
  async getInsight(@Param('id') id: string): Promise<ContractIntelligenceInsight> {
    return this.service.insightRepository.findOne({ 
      where: { id },
      relations: ['organization', 'contract', 'supplier', 'actionOwner'],
    });
  }

  @Put('insights/:id/status')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director', 'compliance_officer')
  @ApiOperation({ summary: 'Update insight status' })
  @ApiResponse({ status: 200, type: ContractIntelligenceInsight })
  async updateInsightStatus(
    @Param('id') id: string,
    @Body() body: { status: string; resolution?: any },
    @CurrentUser() user: User,
  ): Promise<ContractIntelligenceInsight> {
    return this.service.updateInsightStatus(id, body.status, user.id, body.resolution);
  }

  @Post('insights/:id/assign')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director')
  @ApiOperation({ summary: 'Assign insight to user' })
  @ApiResponse({ status: 200, type: ContractIntelligenceInsight })
  async assignInsight(
    @Param('id') id: string,
    @Body() body: { userId: string },
    @CurrentUser() user: User,
  ): Promise<ContractIntelligenceInsight> {
    return this.service.updateInsightStatus(id, 'in_progress', user.id, { assignedTo: body.userId });
  }

  // Clause Library
  @Post('clauses')
  @Roles('admin', 'legal_counsel', 'contract_manager')
  @ApiOperation({ summary: 'Create a new clause in library' })
  @ApiResponse({ status: 201, type: ContractClauseLibrary })
  async createClause(
    @Body() body: Partial<ContractClauseLibrary>,
    @CurrentUser() user: User,
  ): Promise<ContractClauseLibrary> {
    return this.service.createClause({
      ...body,
      organizationId: user.organizationId,
    }, user.id);
  }

  @Get('clauses')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director', 'category_manager')
  @ApiOperation({ summary: 'List clause library' })
  @ApiResponse({ status: 200, type: [ContractClauseLibrary] })
  async listClauses(
    @CurrentUser() user: User,
    @Query('clauseType') clauseType?: string,
    @Query('category') category?: string,
    @Query('isStandard') isStandard?: boolean,
    @Query('isApproved') isApproved?: boolean,
  ): Promise<ContractClauseLibrary[]> {
    return this.service.getClauseLibrary({
      organizationId: user.organizationId,
      clauseType,
      category,
      isStandard,
      isApproved,
    });
  }

  @Get('clauses/:id')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director')
  @ApiOperation({ summary: 'Get clause by ID' })
  @ApiResponse({ status: 200, type: ContractClauseLibrary })
  async getClause(@Param('id') id: string): Promise<ContractClauseLibrary> {
    return this.service.clauseLibraryRepository.findOne({ 
      where: { id },
      relations: ['organization', 'createdBy', 'approvedBy'],
    });
  }

  @Post('clauses/:id/approve')
  @Roles('admin', 'legal_counsel')
  @ApiOperation({ summary: 'Approve a clause' })
  @ApiResponse({ status: 200, type: ContractClauseLibrary })
  async approveClause(@Param('id') id: string, @CurrentUser() user: User): Promise<ContractClauseLibrary> {
    return this.service.approveClause(id, user.id);
  }

  // Negotiation Playbooks
  @Post('playbooks')
  @Roles('admin', 'legal_counsel', 'procurement_director')
  @ApiOperation({ summary: 'Create a new negotiation playbook' })
  @ApiResponse({ status: 201, type: ContractNegotiationPlaybook })
  async createPlaybook(
    @Body() body: Partial<ContractNegotiationPlaybook>,
    @CurrentUser() user: User,
  ): Promise<ContractNegotiationPlaybook> {
    return this.service.createPlaybook({
      ...body,
      organizationId: user.organizationId,
    }, user.id);
  }

  @Get('playbooks')
  @Roles('admin', 'legal_counsel', 'procurement_director', 'contract_manager', 'category_manager')
  @ApiOperation({ summary: 'List negotiation playbooks' })
  @ApiResponse({ status: 200, type: [ContractNegotiationPlaybook] })
  async listPlaybooks(
    @CurrentUser() user: User,
    @Query('category') category?: string,
  ): Promise<ContractNegotiationPlaybook[]> {
    return this.service.getPlaybooks(user.organizationId, category);
  }

  @Get('playbooks/:id')
  @Roles('admin', 'legal_counsel', 'procurement_director', 'contract_manager', 'category_manager')
  @ApiOperation({ summary: 'Get negotiation playbook by ID' })
  @ApiResponse({ status: 200, type: ContractNegotiationPlaybook })
  async getPlaybook(@Param('id') id: string): Promise<ContractNegotiationPlaybook> {
    return this.service.getPlaybook(id);
  }

  // Benchmark Data
  @Post('benchmarks')
  @Roles('admin', 'legal_counsel', 'data_analyst')
  @ApiOperation({ summary: 'Add benchmark data' })
  @ApiResponse({ status: 201, type: ContractBenchmarkData })
  async addBenchmark(@Body() body: Partial<ContractBenchmarkData>): Promise<ContractBenchmarkData> {
    return this.service.addBenchmarkData(body);
  }

  @Get('benchmarks')
  @Roles('admin', 'legal_counsel', 'procurement_director', 'contract_manager', 'data_analyst')
  @ApiOperation({ summary: 'Get benchmark data for clause type' })
  @ApiResponse({ status: 200, type: [ContractBenchmarkData] })
  async getBenchmarks(
    @Query('clauseType') clauseType: string,
    @Query('industry') industry?: string,
    @Query('region') region?: string,
  ): Promise<ContractBenchmarkData[]> {
    return this.service.getBenchmarks(clauseType, industry, region);
  }

  // Quick Analysis Endpoints
  @Post('quick-analysis/risk/:contractId')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'risk_manager')
  @ApiOperation({ summary: 'Quick risk assessment for contract' })
  @ApiResponse({ status: 200 })
  async quickRiskAnalysis(@Param('contractId') contractId: string, @CurrentUser() user: User): Promise<any> {
    return this.service.analyzeContract(contractId, ContractAnalysisType.RISK_ASSESSMENT, {}, user.id);
  }

  @Post('quick-analysis/compliance/:contractId')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'compliance_officer')
  @ApiOperation({ summary: 'Quick compliance check for contract' })
  @ApiResponse({ status: 200 })
  async quickComplianceCheck(@Param('contractId') contractId: string, @CurrentUser() user: User): Promise<any> {
    return this.service.analyzeContract(contractId, ContractAnalysisType.COMPLIANCE_CHECK, {}, user.id);
  }

  @Post('quick-analysis/renewal/:contractId')
  @Roles('admin', 'legal_counsel', 'contract_manager', 'procurement_director', 'category_manager')
  @ApiOperation({ summary: 'Quick renewal analysis for contract' })
  @ApiResponse({ status: 200 })
  async quickRenewalAnalysis(@Param('contractId') contractId: string, @CurrentUser() user: User): Promise<any> {
    return this.service.analyzeContract(contractId, ContractAnalysisType.RENEWAL_ANALYSIS, {}, user.id);
  }

  @Post('quick-analysis/negotiation-prep/:contractId')
  @Roles('admin', 'legal_counsel', 'procurement_director', 'contract_manager')
  @ApiOperation({ summary: 'Quick negotiation preparation for contract' })
  @ApiResponse({ status: 200 })
  async quickNegotiationPrep(@Param('contractId') contractId: string, @CurrentUser() user: User): Promise<any> {
    return this.service.analyzeContract(contractId, ContractAnalysisType.NEGOTIATION_PREP, {}, user.id);
  }

  @Post('quick-analysis/financial/:contractId')
  @Roles('admin', 'finance_controller', 'procurement_director', 'contract_manager')
  @ApiOperation({ summary: 'Quick financial analysis for contract' })
  @ApiResponse({ status: 200 })
  async quickFinancialAnalysis(@Param('contractId') contractId: string, @CurrentUser() user: User): Promise<any> {
    return this.service.analyzeContract(contractId, ContractAnalysisType.FINANCIAL_ANALYSIS, {}, user.id);
  }
}