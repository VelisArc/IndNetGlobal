import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ExplainabilityService } from '../services/explainability.service';
import {
  ExplainabilityRequestDto,
  BatchExplainabilityRequestDto,
  ExplainabilityComparisonDto,
  FeatureInteractionRequestDto,
  CounterfactualRequestDto,
  WhatIfAnalysisDto,
} from '../dto/explainability.dto';
import { ExplainabilityReport } from '../entities/explainability-report.entity';
import { ExplainabilityMethod, ExplainabilityScope, ExplainabilityStatus } from '../entities/explainability-report.entity';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@ApiTags('ML Explainability')
@ApiBearerAuth()
@Controller('ml-explainability')
@UseGuards(JwtAuthGuard)
export class ExplainabilityController {
  constructor(private readonly explainabilityService: ExplainabilityService) {}

  @Post('explain')
  @ApiOperation({ summary: 'Generate explanation for a model' })
  @ApiResponse({ status: 201, description: 'Explanation generation started', type: ExplainabilityReport })
  async generateExplanation(
    @Body() dto: ExplainabilityRequestDto,
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
  ): Promise<ExplainabilityReport> {
    return this.explainabilityService.generateExplanation(dto, organizationId, userId);
  }

  @Post('explain/batch')
  @ApiOperation({ summary: 'Generate multiple explanations for a model' })
  @ApiResponse({ status: 201, description: 'Explanations generation started', type: [ExplainabilityReport] })
  async generateBatchExplanations(
    @Body() dto: BatchExplainabilityRequestDto,
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
  ): Promise<ExplainabilityReport[]> {
    return this.explainabilityService.generateBatchExplanations(dto, organizationId, userId);
  }

  @Post('compare')
  @ApiOperation({ summary: 'Compare explanations across models' })
  @ApiResponse({ status: 200, description: 'Model comparison' })
  async compareModels(
    @Body() dto: ExplainabilityComparisonDto,
    @CurrentUser('organizationId') organizationId: string,
  ): Promise<any> {
    return this.explainabilityService.compareModels(dto, organizationId);
  }

  @Post('feature-interactions')
  @ApiOperation({ summary: 'Analyze feature interactions' })
  @ApiResponse({ status: 200, description: 'Feature interaction analysis' })
  async analyzeFeatureInteractions(
    @Body() dto: FeatureInteractionRequestDto,
    @CurrentUser('organizationId') organizationId: string,
  ): Promise<any> {
    return this.explainabilityService.analyzeFeatureInteractions(dto, organizationId);
  }

  @Post('counterfactuals')
  @ApiOperation({ summary: 'Generate counterfactual explanations' })
  @ApiResponse({ status: 200, description: 'Counterfactual explanations' })
  async generateCounterfactuals(
    @Body() dto: CounterfactualRequestDto,
    @CurrentUser('organizationId') organizationId: string,
  ): Promise<any> {
    return this.explainabilityService.generateCounterfactuals(dto, organizationId);
  }

  @Post('what-if')
  @ApiOperation({ summary: 'Run what-if analysis' })
  @ApiResponse({ status: 200, description: 'What-if analysis results' })
  async runWhatIfAnalysis(
    @Body() dto: WhatIfAnalysisDto,
    @CurrentUser('organizationId') organizationId: string,
  ): Promise<any> {
    return this.explainabilityService.runWhatIfAnalysis(dto, organizationId);
  }

  @Get('reports')
  @ApiOperation({ summary: 'List explainability reports' })
  @ApiResponse({ status: 200, description: 'List of reports' })
  @ApiQuery({ name: 'modelId', required: false, type: String })
  @ApiQuery({ name: 'method', required: false, enum: ExplainabilityMethod })
  @ApiQuery({ name: 'status', required: false, enum: ExplainabilityStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listReports(
    @CurrentUser('organizationId') organizationId: string,
    @Query('modelId') modelId?: string,
    @Query('method') method?: ExplainabilityMethod,
    @Query('status') status?: ExplainabilityStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ data: ExplainabilityReport[]; total: number }> {
    return this.explainabilityService.listReports(organizationId, { modelId, method, status, page, limit });
  }

  @Get('reports/:id')
  @ApiOperation({ summary: 'Get explainability report by ID' })
  @ApiResponse({ status: 200, description: 'Report details', type: ExplainabilityReport })
  async getReport(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ExplainabilityReport> {
    return this.explainabilityService.getReport(id);
  }

  @Get('models/:modelId/summary')
  @ApiOperation({ summary: 'Get model explainability summary' })
  @ApiResponse({ status: 200, description: 'Model explainability summary' })
  async getModelSummary(
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ): Promise<any> {
    return this.explainabilityService.getModelExplainabilitySummary(modelId);
  }
}