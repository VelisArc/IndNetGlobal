import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { MLPipelineService } from '../services/ml-pipeline.service';
import { CreateMLPipelineDto, MLPipelineRunDto } from '../dto/create-ml-model.dto';
import { CurrentUser } from '../../auth/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { User } from '../../iam/entities/user.entity';

@ApiTags('AI/ML Platform - Pipelines')
@ApiBearerAuth()
@Controller(['api/v1/ai-ml-platform/pipelines', 'api/v1/private/ai-ml-platform/pipelines', 'ai-ml-platform/pipelines'])
@UseGuards(JwtAuthGuard)
export class MLPipelineController {
  constructor(private readonly pipelineService: MLPipelineService) {}

  // ==================== Pipelines CRUD ====================

  @Post()
  @ApiOperation({ summary: 'Create a new ML pipeline' })
  @ApiResponse({ status: 201, description: 'Pipeline created successfully' })
  async createPipeline(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createPipelineDto: CreateMLPipelineDto,
  ) {
    return this.pipelineService.createPipeline(organizationId, user.id, createPipelineDto as any);
  }

  @Get()
  @ApiOperation({ summary: 'List ML pipelines with filters' })
  @ApiResponse({ status: 200, description: 'List of pipelines' })
  async findPipelines(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('pipelineType') pipelineType?: string,
    @Query('isTemplate') isTemplate?: boolean,
    @Query('modelId') modelId?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.pipelineService.findPipelines(organizationId, {
      status: status as any,
      pipelineType: pipelineType as any,
      isTemplate: isTemplate !== undefined ? Boolean(isTemplate) : undefined,
      modelId,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(':pipelineId')
  @ApiOperation({ summary: 'Get ML pipeline by ID' })
  @ApiResponse({ status: 200, description: 'Pipeline details' })
  async findPipelineById(
    @OrganizationContext() organizationId: string,
    @Param('pipelineId') pipelineId: string,
  ) {
    return this.pipelineService.findPipelineById(organizationId, pipelineId);
  }

  @Put(':pipelineId')
  @ApiOperation({ summary: 'Update ML pipeline' })
  @ApiResponse({ status: 200, description: 'Pipeline updated successfully' })
  async updatePipeline(
    @OrganizationContext() organizationId: string,
    @Param('pipelineId') pipelineId: string,
    @Body() updateDto: Partial<CreateMLPipelineDto>,
  ) {
    return this.pipelineService.updatePipeline(organizationId, pipelineId, updateDto as any);
  }

  @Delete(':pipelineId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete ML pipeline' })
  @ApiResponse({ status: 204, description: 'Pipeline deleted successfully' })
  async deletePipeline(
    @OrganizationContext() organizationId: string,
    @Param('pipelineId') pipelineId: string,
  ) {
    return this.pipelineService.deletePipeline(organizationId, pipelineId);
  }

  // ==================== Pipeline Execution ====================

  @Post(':pipelineId/run')
  @ApiOperation({ summary: 'Run ML pipeline' })
  @ApiResponse({ status: 201, description: 'Pipeline run started successfully' })
  async runPipeline(
    @OrganizationContext() organizationId: string,
    @Param('pipelineId') pipelineId: string,
    @CurrentUser() user: User,
    @Body() runDto: MLPipelineRunDto,
  ) {
    return this.pipelineService.runPipeline(
      organizationId,
      pipelineId,
      user.id,
      runDto as any,
    );
  }

  @Post('runs/:runId/stop')
  @ApiOperation({ summary: 'Stop ML pipeline run' })
  @ApiResponse({ status: 200, description: 'Pipeline run stopped' })
  async stopPipelineRun(
    @OrganizationContext() organizationId: string,
    @Param('runId', ParseUUIDPipe) runId: string,
    @CurrentUser() user: User,
  ) {
    return this.pipelineService.stopPipelineRun(organizationId, runId, user.id);
  }

  @Get('runs/:runId')
  @ApiOperation({ summary: 'Get ML pipeline run details' })
  @ApiResponse({ status: 200, description: 'Pipeline run details' })
  async getPipelineRun(
    @OrganizationContext() organizationId: string,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return this.pipelineService.getPipelineRun(organizationId, runId);
  }

  @Get(':pipelineId/runs')
  @ApiOperation({ summary: 'List ML pipeline runs' })
  @ApiResponse({ status: 200, description: 'List of pipeline runs' })
  async listPipelineRuns(
    @OrganizationContext() organizationId: string,
    @Param('pipelineId') pipelineId: string,
    @Query('status') status?: string,
    @Query('limit') limit?: number,
  ) {
    return this.pipelineService.listPipelineRuns(organizationId, pipelineId, {
      status: status as any,
      limit: limit ? Number(limit) : undefined,
    });
  }

  // ==================== Pipeline Validation ====================

  @Post(':pipelineId/validate')
  @ApiOperation({ summary: 'Validate ML pipeline' })
  @ApiResponse({ status: 200, description: 'Pipeline validated' })
  async validatePipeline(
    @OrganizationContext() organizationId: string,
    @Param('pipelineId') pipelineId: string,
    @Body() body: { validationResults: { valid: boolean; errors: string[]; warnings: string[] } },
  ) {
    return this.pipelineService.validatePipeline(
      organizationId,
      pipelineId,
      body.validationResults,
    );
  }

  // ==================== Templates ====================

  @Post('templates')
  @ApiOperation({ summary: 'Create pipeline template' })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  async createTemplate(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createDto: CreateMLPipelineDto,
  ) {
    return this.pipelineService.createPipelineTemplate(
      organizationId,
      user.id,
      { ...createDto, isTemplate: true } as any,
    );
  }

  @Post('templates/:templateId/instantiate')
  @ApiOperation({ summary: 'Instantiate pipeline from template' })
  @ApiResponse({ status: 201, description: 'Pipeline instantiated successfully' })
  async instantiateFromTemplate(
    @OrganizationContext() organizationId: string,
    @Param('templateId') templateId: string,
    @CurrentUser() user: User,
    @Body() body: { params: Record<string, any>; nameOverride?: string },
  ) {
    return this.pipelineService.instantiateFromTemplate(
      organizationId,
      templateId,
      user.id,
      body.params,
      body.nameOverride,
    );
  }

  // ==================== Monitoring ====================

  @Get(':pipelineId/metrics')
  @ApiOperation({ summary: 'Get pipeline metrics' })
  @ApiResponse({ status: 200, description: 'Pipeline metrics' })
  async getPipelineMetrics(
    @OrganizationContext() organizationId: string,
    @Param('pipelineId') pipelineId: string,
    @Query('periodDays') periodDays?: number,
  ) {
    return this.pipelineService.getPipelineMetrics(
      organizationId,
      pipelineId,
      periodDays ? Number(periodDays) : undefined,
    );
  }

  @Get(':pipelineId/health')
  @ApiOperation({ summary: 'Get pipeline health' })
  @ApiResponse({ status: 200, description: 'Pipeline health' })
  async getPipelineHealth(
    @OrganizationContext() organizationId: string,
    @Param('pipelineId') pipelineId: string,
  ) {
    return this.pipelineService.getPipelineHealth(organizationId, pipelineId);
  }
}