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
import { AiAgentFinetuningService } from '../services/ai-agent-finetuning.service';
import {
  CreateFinetuningJobDto,
  UpdateFinetuningJobDto,
  CreateDatasetDto,
  CreateEvaluationDto,
  CreateModelRegistryDto,
  CreatePromptTemplateDto,
  FinetuningJobQueryDto,
  DatasetQueryDto,
  EvaluationQueryDto,
  FinetuningJobResponseDto,
  DatasetResponseDto,
  EvaluationResponseDto,
  ModelRegistryResponseDto,
  PromptTemplateResponseDto,
  PaginatedResponseDto,
} from '../dto/ai-agent-finetuning.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('AI Agent Finetuning')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/finetuning')
export class AiAgentFinetuningController {
  constructor(private readonly finetuningService: AiAgentFinetuningService) {}

  // ==================== FINETUNING JOB ENDPOINTS ====================

  @Post('jobs')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a finetuning job' })
  @ApiResponse({ status: 201, type: FinetuningJobResponseDto })
  async createFinetuningJob(
    @Req() req: any,
    @Body() body: CreateFinetuningJobDto,
  ): Promise<FinetuningJobResponseDto> {
    return this.finetuningService.createFinetuningJob(body, req.orgId, req.user?.id);
  }

  @Get('jobs')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'provider', required: false })
  @ApiQuery({ name: 'baseModel', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getFinetuningJobs(
    @Req() req: any,
    @Query() query: FinetuningJobQueryDto,
  ): Promise<PaginatedResponseDto<FinetuningJobResponseDto>> {
    return this.finetuningService.getFinetuningJobs(query, req.orgId);
  }

  @Get('jobs/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get finetuning job by ID' })
  @ApiResponse({ status: 200, type: FinetuningJobResponseDto })
  async getFinetuningJob(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FinetuningJobResponseDto> {
    return this.finetuningService.getFinetuningJob(id, req.orgId);
  }

  @Put('jobs/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update finetuning job' })
  @ApiResponse({ status: 200, type: FinetuningJobResponseDto })
  async updateFinetuningJob(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateFinetuningJobDto,
  ): Promise<FinetuningJobResponseDto> {
    return this.finetuningService.updateFinetuningJob(id, body, req.orgId, req.user?.id);
  }

  @Delete('jobs/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete finetuning job' })
  async deleteFinetuningJob(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.finetuningService.deleteFinetuningJob(id, req.orgId, req.user?.id);
  }

  @Post('jobs/:id/start')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Start finetuning job' })
  @ApiResponse({ status: 200, type: FinetuningJobResponseDto })
  async startFinetuningJob(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FinetuningJobResponseDto> {
    return this.finetuningService.startFinetuningJob(id, req.orgId, req.user?.id);
  }

  @Post('jobs/:id/cancel')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Cancel finetuning job' })
  @ApiResponse({ status: 200, type: FinetuningJobResponseDto })
  async cancelFinetuningJob(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FinetuningJobResponseDto> {
    return this.finetuningService.cancelFinetuningJob(id, req.orgId, req.user?.id);
  }

  @Post('jobs/:id/retry')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Retry failed finetuning job' })
  @ApiResponse({ status: 200, type: FinetuningJobResponseDto })
  async retryFinetuningJob(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FinetuningJobResponseDto> {
    return this.finetuningService.retryFinetuningJob(id, req.orgId, req.user?.id);
  }

  // ==================== DATASET ENDPOINTS ====================

  @Post('datasets')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a dataset for finetuning' })
  @ApiResponse({ status: 201, type: DatasetResponseDto })
  async createDataset(
    @Req() req: any,
    @Body() body: CreateDatasetDto,
  ): Promise<DatasetResponseDto> {
    return this.finetuningService.createDataset(body, req.orgId, req.user?.id);
  }

  @Get('datasets')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'tag', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getDatasets(
    @Req() req: any,
    @Query() query: DatasetQueryDto,
  ): Promise<PaginatedResponseDto<DatasetResponseDto>> {
    return this.finetuningService.getDatasets(query, req.orgId);
  }

  @Get('datasets/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get dataset by ID' })
  @ApiResponse({ status: 200, type: DatasetResponseDto })
  async getDataset(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DatasetResponseDto> {
    return this.finetuningService.getDataset(id, req.orgId);
  }

  @Delete('datasets/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete dataset' })
  async deleteDataset(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.finetuningService.deleteDataset(id, req.orgId);
  }

  // ==================== EVALUATION ENDPOINTS ====================

  @Post('evaluations')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create evaluation' })
  @ApiResponse({ status: 201, type: EvaluationResponseDto })
  async createEvaluation(
    @Req() req: any,
    @Body() body: CreateEvaluationDto,
  ): Promise<EvaluationResponseDto> {
    return this.finetuningService.createEvaluation(body, req.orgId, req.user?.id);
  }

  @Get('evaluations')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'jobId', required: false })
  @ApiQuery({ name: 'evaluationType', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getEvaluations(
    @Req() req: any,
    @Query() query: EvaluationQueryDto,
  ): Promise<PaginatedResponseDto<EvaluationResponseDto>> {
    return this.finetuningService.getEvaluations(query, req.orgId);
  }

  @Get('evaluations/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get evaluation by ID' })
  @ApiResponse({ status: 200, type: EvaluationResponseDto })
  async getEvaluation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EvaluationResponseDto> {
    return this.finetuningService.getEvaluation(id, req.orgId);
  }

  // ==================== MODEL REGISTRY ENDPOINTS ====================

  @Post('models')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Register a model' })
  @ApiResponse({ status: 201, type: ModelRegistryResponseDto })
  async registerModel(
    @Req() req: any,
    @Body() body: CreateModelRegistryDto,
  ): Promise<ModelRegistryResponseDto> {
    return this.finetuningService.registerModel(body, req.orgId, req.user?.id);
  }

  @Get('models')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getModels(
    @Req() req: any,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ): Promise<PaginatedResponseDto<ModelRegistryResponseDto>> {
    const query: any = { page, limit };
    if (type) query.type = type;
    if (status) query.status = status;
    return this.finetuningService.getModelRegistry(query, req.orgId);
  }

  @Get('models/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get model by ID' })
  @ApiResponse({ status: 200, type: ModelRegistryResponseDto })
  async getModel(@Req() req: any, @Param('id', ParseUUIDPipe) id: string): Promise<ModelRegistryResponseDto> {
    return this.finetuningService.getModel(id, req.orgId);
  }

  @Post('models/:id/promote')
  @Roles('owner', 'admin')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Promote model to environment' })
  async promoteModel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { environment: string; autoDeploy?: boolean },
  ): Promise<ModelRegistryResponseDto> {
    return this.finetuningService.promoteModel(id, req.orgId, req.user?.id, body.environment);
  }

  @Get('models/:id/verify')
  @Roles('owner', 'admin')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Verify model' })
  async verifyModel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ModelRegistryResponseDto> {
    return this.finetuningService.verifyModel(id, req.orgId);
  }

  // ==================== PROMPT TEMPLATE ENDPOINTS ====================

  @Post('templates')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create prompt template' })
  @ApiResponse({ status: 201 })
  async createPromptTemplate(
    @Req() req: any,
    @Body() body: CreatePromptTemplateDto,
  ): Promise<PromptTemplateResponseDto> {
    return this.finetuningService.createPromptTemplate(body, req.orgId, req.user?.id);
  }

  @Get('templates')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'isPublic', required: false, type: Boolean })
  async getTemplates(
    @Req() req: any,
    @Query('category') category?: string,
    @Query('isPublic', new DefaultValuePipe(false)) isPublic?: boolean,
  ): Promise<PromptTemplateResponseDto[]> {
    return this.finetuningService.getTemplates(req.orgId, category, isPublic);
  }

  @Post('templates/:id/use')
  @Roles('owner', 'admin', 'member')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Use template' })
  async useTemplate(
    @Req() req: any,
    @Param('id') templateId: string,
    @Body() body?: { variables?: Record<string, any> },
  ): Promise<any> {
    return this.finetuningService.usePromptTemplate(templateId, req.orgId, req.user?.id, body?.variables || {});
  }

  // ==================== COST ESTIMATION ====================

  @Post('cost-estimation')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Estimate finetuning cost' })
  async estimateCost(@Req() req: any, @Body() body: any): Promise<{ estimatedCostUsd: number; estimatedGpuHours: number; assumptions: Record<string, number> }> {
    return this.finetuningService.estimateCost(body || {}, req.orgId);
  }

  // ==================== BATCH OPERATIONS ====================

  @Post('batch/process-datasets')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Process multiple datasets in batch' })
  async batchProcessDatasets(@Body() body: { datasetIds: string[] }): Promise<any> {
    // Implementation would handle batch processing
    return { processed: body.datasetIds.length };
  }

  @Post('batch/evaluate-models')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Evaluate multiple models in batch' })
  async batchEvaluateModels(@Body() body: { modelIds: string[]; datasetId: string }): Promise<any> {
    // Implementation would handle batch evaluation
    return { evaluated: body.modelIds.length };
  }
}
