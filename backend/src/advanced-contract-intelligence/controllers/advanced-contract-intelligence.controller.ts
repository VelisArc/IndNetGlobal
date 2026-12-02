import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';

import { AdvancedContractIntelligenceService } from '../services/advanced-contract-intelligence.service';
import {
  RequestAnalysisDto,
  CreateObligationDto,
  UpdateObligationDto,
  RequestGenerationDto,
  ReviewGenerationDto,
  RequestComparisonDto,
  CreateClauseDto,
} from '../dto/advanced-contract-intelligence.dto';

@ApiTags('Advanced Contract Intelligence')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard)
@Controller('api/v1/private/contract-intelligence')
export class AdvancedContractIntelligenceController {
  constructor(private readonly service: AdvancedContractIntelligenceService) {}

  private actor(req: any) {
    return { id: req.user.id, organization_id: req.user.organization_id };
  }

  // Analysis
  @Post('analyses')
  @ApiOperation({ summary: 'Request AI contract analysis' })
  @HttpCode(HttpStatus.CREATED)
  async requestAnalysis(@Request() req: any, @Body() dto: RequestAnalysisDto) {
    return this.service.requestAnalysis(this.actor(req), dto);
  }

  @Get('analyses')
  @ApiOperation({ summary: 'List contract analyses' })
  async getAnalyses(@Request() req: any, @Query() filters: any) {
    return this.service.getAnalyses(req.user.organization_id, filters);
  }

  @Get('analyses/:id')
  @ApiOperation({ summary: 'Get a contract analysis' })
  async getAnalysis(@Request() req: any, @Param('id') id: string) {
    return this.service.getAnalysis(req.user.organization_id, id);
  }

  @Get('analyses/:id/clauses')
  @ApiOperation({ summary: 'Get clauses from an analysis' })
  async getClauses(@Request() req: any, @Param('id') id: string) {
    return this.service.getClauses(req.user.organization_id, id);
  }

  // Obligations
  @Post('obligations')
  @ApiOperation({ summary: 'Create a contract obligation' })
  @HttpCode(HttpStatus.CREATED)
  async createObligation(@Request() req: any, @Body() dto: CreateObligationDto) {
    return this.service.createObligation(this.actor(req), dto);
  }

  @Get('obligations')
  @ApiOperation({ summary: 'List contract obligations' })
  async getObligations(@Request() req: any, @Query() filters: any) {
    return this.service.getObligations(req.user.organization_id, filters);
  }

  @Put('obligations/:id')
  @ApiOperation({ summary: 'Update a contract obligation' })
  async updateObligation(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateObligationDto) {
    return this.service.updateObligation(this.actor(req), id, dto);
  }

  // Generation
  @Post('generations')
  @ApiOperation({ summary: 'Request contract generation' })
  @HttpCode(HttpStatus.CREATED)
  async requestGeneration(@Request() req: any, @Body() dto: RequestGenerationDto) {
    return this.service.requestGeneration(this.actor(req), dto);
  }

  @Get('generations')
  @ApiOperation({ summary: 'List generation jobs' })
  async getGenerations(@Request() req: any, @Query() filters: any) {
    return this.service.getGenerations(req.user.organization_id, filters);
  }

  @Put('generations/:id/review')
  @ApiOperation({ summary: 'Review a generated contract' })
  async reviewGeneration(@Request() req: any, @Param('id') id: string, @Body() dto: ReviewGenerationDto) {
    return this.service.reviewGeneration(this.actor(req), id, dto.approved, dto.notes);
  }

  // Comparison
  @Post('comparisons')
  @ApiOperation({ summary: 'Request semantic contract comparison' })
  @HttpCode(HttpStatus.CREATED)
  async requestComparison(@Request() req: any, @Body() dto: RequestComparisonDto) {
    return this.service.requestComparison(this.actor(req), dto);
  }

  @Get('comparisons')
  @ApiOperation({ summary: 'List contract comparisons' })
  async getComparisons(@Request() req: any) {
    return this.service.getComparisons(req.user.organization_id);
  }

  // Clause library
  @Post('clauses')
  @ApiOperation({ summary: 'Create a clause library entry' })
  @HttpCode(HttpStatus.CREATED)
  async createClause(@Request() req: any, @Body() dto: CreateClauseDto) {
    return this.service.createClause(this.actor(req), dto);
  }

  @Get('clauses')
  @ApiOperation({ summary: 'List clause library entries' })
  async getClauseLibrary(@Request() req: any, @Query() filters: any) {
    return this.service.getClausesLibrary(req.user.organization_id, filters);
  }

  @Put('clauses/:id/activate')
  @ApiOperation({ summary: 'Activate a clause library entry' })
  async activateClause(@Request() req: any, @Param('id') id: string) {
    return this.service.activateClause(this.actor(req), id);
  }

  // Contract Intelligence Platform Workspace Endpoints
  @Get('contracts')
  @ApiOperation({ summary: 'List analyzed contracts' })
  async listWorkspaceContracts(@Request() req: any) {
    return this.service.listWorkspaceContracts(req.user.organization_id);
  }

  @Post('contracts')
  @ApiOperation({ summary: 'Create contract record for intelligence analysis' })
  @HttpCode(HttpStatus.CREATED)
  async createWorkspaceContract(@Request() req: any, @Body() body: any) {
    return this.service.createWorkspaceContract(this.actor(req), body);
  }

  @Post('clauses/:id/review')
  @ApiOperation({ summary: 'Review and update extracted contract clause' })
  async reviewWorkspaceClause(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { status: string; risk_level?: string; risk_score?: number; review_notes?: string; suggested_revision?: string },
  ) {
    return this.service.reviewWorkspaceClause(this.actor(req), id, body);
  }

  @Post('extract')
  @ApiOperation({ summary: 'Extract clauses from contract text' })
  async extractClauses(
    @Request() req: any,
    @Body() body: { contract_id: string; contract_name?: string; contract_text?: string; method?: string },
  ) {
    return this.service.extractContractClauses(this.actor(req), body);
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Get contract intelligence platform dashboard' })
  async getDashboard(@Request() req: any) {
    return this.service.getIntelligenceDashboard(req.user.organization_id);
  }
}