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
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { OrganizationContext } from '../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ExplainabilityService } from './services/explainability.service';
import {
  CreateExplanationDto,
  ExplanationListQueryDto,
  CreateBiasAssessmentDto,
  BiasAssessmentListQueryDto,
  DriftDetectionConfigDto,
  CounterfactualConfigDto,
  AcknowledgeDriftDto,
} from './dto/explainability.dto';
import { ExplanationMethod, ExplanationScope, ExplanationStatus, DriftType } from './entities/explainability.entity';

@ApiTags('AI Explainability & Trust')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('ai-explainability')
export class ExplainabilityController {
  constructor(private readonly explainabilityService: ExplainabilityService) {}

  @Post('explanations')
  @ApiOperation({ summary: 'Create a new model explanation' })
  @ApiResponse({ status: 201, description: 'Explanation created successfully' })
  async createExplanation(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateExplanationDto,
  ) {
    return this.explainabilityService.createExplanation(organizationId, user.id, dto);
  }

  @Get('explanations')
  @ApiOperation({ summary: 'List model explanations with filters' })
  @ApiResponse({ status: 200, description: 'List of explanations' })
  async listExplanations(
    @OrganizationContext() organizationId: string,
    @Query() query: ExplanationListQueryDto,
  ) {
    return this.explainabilityService.listExplanations(organizationId, query);
  }

  @Get('explanations/statistics')
  @ApiOperation({ summary: 'Get explainability statistics for organization' })
  @ApiResponse({ status: 200, description: 'Statistics overview' })
  async getStatistics(@OrganizationContext() organizationId: string) {
    return this.explainabilityService.getStatistics(organizationId);
  }

  @Get('explanations/methods')
  @ApiOperation({ summary: 'Get supported explanation methods' })
  @ApiResponse({ status: 200, description: 'List of supported methods' })
  async getMethods() {
    return this.explainabilityService.getSupportedMethods();
  }

  @Get('explanations/bias-metrics')
  @ApiOperation({ summary: 'Get supported bias metrics' })
  @ApiResponse({ status: 200, description: 'List of bias metrics' })
  async getBiasMetrics() {
    return this.explainabilityService.getSupportedBiasMetrics();
  }

  @Get('explanations/drift-methods')
  @ApiOperation({ summary: 'Get supported drift detection methods' })
  @ApiResponse({ status: 200, description: 'List of drift methods by type' })
  async getDriftMethods() {
    return this.explainabilityService.getSupportedDriftMethods();
  }

  @Get('explanations/templates')
  @ApiOperation({ summary: 'Get explanation templates' })
  @ApiResponse({ status: 200, description: 'List of templates' })
  async listTemplates(
    @OrganizationContext() organizationId: string,
    @Query('includePublic') includePublic: boolean = true,
    @Query('modelType') modelType?: string,
    @Query('taskType') taskType?: string,
  ) {
    return this.explainabilityService.listTemplates(organizationId, includePublic, modelType, taskType);
  }

  @Get('explanations/templates/:id')
  @ApiOperation({ summary: 'Get template by ID' })
  @ApiResponse({ status: 200, description: 'Template details' })
  async getTemplate(@Param('id') templateId: string) {
    return this.explainabilityService.getTemplate(templateId);
  }

  @Post('explanations/templates')
  @ApiOperation({ summary: 'Create explanation template' })
  @ApiResponse({ status: 201, description: 'Template created' })
  async createTemplate(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: any,
  ) {
    return this.explainabilityService.createTemplate(organizationId, user.id, dto);
  }

  @Get('explanations/:id')
  @ApiOperation({ summary: 'Get explanation by ID' })
  @ApiResponse({ status: 200, description: 'Explanation details' })
  async getExplanation(
    @OrganizationContext() organizationId: string,
    @Param('id') explanationId: string,
  ) {
    return this.explainabilityService.getExplanation(organizationId, explanationId);
  }

  @Get('explanations/:id/progress')
  @ApiOperation({ summary: 'Get explanation progress' })
  @ApiResponse({ status: 200, description: 'Progress details' })
  async getExplanationProgress(
    @OrganizationContext() organizationId: string,
    @Param('id') explanationId: string,
  ) {
    return this.explainabilityService.getExplanationProgress(organizationId, explanationId);
  }

  @Get('explanations/:id/results')
  @ApiOperation({ summary: 'Get explanation results' })
  @ApiResponse({ status: 200, description: 'Explanation results' })
  async getExplanationResults(
    @OrganizationContext() organizationId: string,
    @Param('id') explanationId: string,
  ) {
    return this.explainabilityService.getExplanationResults(organizationId, explanationId);
  }

  @Get('explanations/:id/visualizations')
  @ApiOperation({ summary: 'Get explanation visualizations' })
  @ApiResponse({ status: 200, description: 'Visualization data' })
  async getExplanationVisualizations(
    @OrganizationContext() organizationId: string,
    @Param('id') explanationId: string,
  ) {
    return this.explainabilityService.getExplanationVisualizations(organizationId, explanationId);
  }

  @Post('explanations/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an explanation' })
  @ApiResponse({ status: 200, description: 'Explanation cancelled' })
  async cancelExplanation(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') explanationId: string,
  ) {
    return this.explainabilityService.cancelExplanation(organizationId, explanationId, user.id);
  }

  @Delete('explanations/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an explanation' })
  @ApiResponse({ status: 204, description: 'Explanation deleted' })
  async deleteExplanation(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') explanationId: string,
  ) {
    return this.explainabilityService.deleteExplanation(organizationId, explanationId, user.id);
  }

  @Post('bias-assessments')
  @ApiOperation({ summary: 'Create a bias assessment' })
  @ApiResponse({ status: 201, description: 'Bias assessment created' })
  async createBiasAssessment(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateBiasAssessmentDto,
  ) {
    return this.explainabilityService.createBiasAssessment(organizationId, user.id, dto);
  }

  @Get('bias-assessments')
  @ApiOperation({ summary: 'List bias assessments' })
  @ApiResponse({ status: 200, description: 'List of bias assessments' })
  async listBiasAssessments(
    @OrganizationContext() organizationId: string,
    @Query() query: BiasAssessmentListQueryDto,
  ) {
    return this.explainabilityService.listBiasAssessments(organizationId, query);
  }

  @Get('bias-assessments/:id')
  @ApiOperation({ summary: 'Get bias assessment by ID' })
  @ApiResponse({ status: 200, description: 'Bias assessment details' })
  async getBiasAssessment(
    @OrganizationContext() organizationId: string,
    @Param('id') assessmentId: string,
  ) {
    return this.explainabilityService.getBiasAssessment(organizationId, assessmentId);
  }

  @Post('drift-detections')
  @ApiOperation({ summary: 'Run drift detection' })
  @ApiResponse({ status: 201, description: 'Drift detection started' })
  async detectDrift(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: DriftDetectionConfigDto,
  ) {
    return this.explainabilityService.detectDrift(organizationId, user.id, dto);
  }

  @Get('drift-detections')
  @ApiOperation({ summary: 'List drift detections' })
  @ApiResponse({ status: 200, description: 'List of drift detections' })
  async listDriftDetections(
    @OrganizationContext() organizationId: string,
    @Query() query: any,
  ) {
    return this.explainabilityService.listDriftDetections(organizationId, query);
  }

  @Get('drift-detections/:id')
  @ApiOperation({ summary: 'Get drift detection by ID' })
  @ApiResponse({ status: 200, description: 'Drift detection details' })
  async getDriftDetection(
    @OrganizationContext() organizationId: string,
    @Param('id') driftId: string,
  ) {
    return this.explainabilityService.getDriftDetection(organizationId, driftId);
  }

  @Post('drift-detections/:id/acknowledge')
  @ApiOperation({ summary: 'Acknowledge drift detection' })
  @ApiResponse({ status: 200, description: 'Drift acknowledged' })
  async acknowledgeDrift(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') driftId: string,
    @Body() dto: AcknowledgeDriftDto,
  ) {
    return this.explainabilityService.acknowledgeDrift(organizationId, driftId, user.id, dto);
  }

  @Post('drift-detections/:id/resolve')
  @ApiOperation({ summary: 'Resolve drift detection' })
  @ApiResponse({ status: 200, description: 'Drift resolved' })
  async resolveDrift(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') driftId: string,
    @Body('resolutionAction') resolutionAction: string,
  ) {
    return this.explainabilityService.resolveDrift(organizationId, driftId, user.id, resolutionAction);
  }

  @Post('counterfactuals')
  @ApiOperation({ summary: 'Generate counterfactual explanations' })
  @ApiResponse({ status: 201, description: 'Counterfactual generation started' })
  async createCounterfactual(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CounterfactualConfigDto,
  ) {
    return this.explainabilityService.createCounterfactual(organizationId, user.id, dto);
  }

  @Get('counterfactuals')
  @ApiOperation({ summary: 'List counterfactual explanations' })
  @ApiResponse({ status: 200, description: 'List of counterfactuals' })
  async listCounterfactuals(
    @OrganizationContext() organizationId: string,
    @Query('modelId') modelId?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    return this.explainabilityService.listCounterfactuals(organizationId, modelId, page, limit);
  }

  @Get('counterfactuals/:id')
  @ApiOperation({ summary: 'Get counterfactual by ID' })
  @ApiResponse({ status: 200, description: 'Counterfactual details' })
  async getCounterfactual(
    @OrganizationContext() organizationId: string,
    @Param('id') counterfactualId: string,
  ) {
    return this.explainabilityService.getCounterfactual(organizationId, counterfactualId);
  }
}