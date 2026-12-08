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
import { FinetuningService } from './services/finetuning.service';
import {
  CreateFinetuningJobDto,
  UpdateFinetuningJobDto,
  CreateDatasetDto,
  CreateTemplateDto,
  StartEvaluationDto,
  FinetuningJobListQueryDto,
} from './dto/finetuning.dto';
import { FinetuningStatus } from './entities/finetuning-job.entity';

@ApiTags('AI Model Fine-tuning')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('ai-model-finetuning')
export class FinetuningController {
  constructor(private readonly finetuningService: FinetuningService) {}

  @Post('jobs')
  @ApiOperation({ summary: 'Create a new fine-tuning job' })
  @ApiResponse({ status: 201, description: 'Fine-tuning job created successfully' })
  async createJob(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateFinetuningJobDto,
  ) {
    return this.finetuningService.createJob(organizationId, user.id, dto);
  }

  @Get('jobs')
  @ApiOperation({ summary: 'List fine-tuning jobs with filters' })
  @ApiResponse({ status: 200, description: 'List of fine-tuning jobs' })
  async listJobs(
    @OrganizationContext() organizationId: string,
    @Query() query: FinetuningJobListQueryDto,
  ) {
    return this.finetuningService.listJobs(organizationId, query);
  }

  @Get('jobs/statistics')
  @ApiOperation({ summary: 'Get fine-tuning statistics for organization' })
  @ApiResponse({ status: 200, description: 'Statistics overview' })
  async getStatistics(@OrganizationContext() organizationId: string) {
    return this.finetuningService.getStatistics(organizationId);
  }

  @Get('jobs/architectures')
  @ApiOperation({ summary: 'Get supported model architectures' })
  @ApiResponse({ status: 200, description: 'List of supported architectures' })
  async getArchitectures() {
    return this.finetuningService.getSupportedArchitectures();
  }

  @Get('jobs/methods/:architecture')
  @ApiOperation({ summary: 'Get supported fine-tuning methods for architecture' })
  @ApiResponse({ status: 200, description: 'List of supported methods' })
  async getMethods(@Param('architecture') architecture: string) {
    return this.finetuningService.getSupportedMethods(architecture as any);
  }

  @Get('jobs/gpu-types')
  @ApiOperation({ summary: 'Get available GPU types and pricing' })
  @ApiResponse({ status: 200, description: 'List of GPU types' })
  async getGpuTypes() {
    return this.finetuningService.getAvailableGpuTypes();
  }

  @Get('jobs/:id')
  @ApiOperation({ summary: 'Get fine-tuning job by ID' })
  @ApiResponse({ status: 200, description: 'Fine-tuning job details' })
  async getJob(
    @OrganizationContext() organizationId: string,
    @Param('id') jobId: string,
  ) {
    return this.finetuningService.getJob(organizationId, jobId);
  }

  @Get('jobs/:id/progress')
  @ApiOperation({ summary: 'Get fine-tuning job progress' })
  @ApiResponse({ status: 200, description: 'Job progress details' })
  async getJobProgress(
    @OrganizationContext() organizationId: string,
    @Param('id') jobId: string,
  ) {
    return this.finetuningService.getJobProgress(organizationId, jobId);
  }

  @Get('jobs/:id/logs')
  @ApiOperation({ summary: 'Get fine-tuning job training logs' })
  @ApiResponse({ status: 200, description: 'Training logs' })
  async getJobLogs(
    @OrganizationContext() organizationId: string,
    @Param('id') jobId: string,
    @Query('lines') lines: number = 100,
  ) {
    return this.finetuningService.getJobLogs(organizationId, jobId, lines);
  }

  @Put('jobs/:id')
  @ApiOperation({ summary: 'Update fine-tuning job (only pending/queued)' })
  @ApiResponse({ status: 200, description: 'Job updated successfully' })
  async updateJob(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') jobId: string,
    @Body() dto: UpdateFinetuningJobDto,
  ) {
    return this.finetuningService.updateJob(organizationId, jobId, user.id, dto);
  }

  @Post('jobs/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a fine-tuning job' })
  @ApiResponse({ status: 200, description: 'Job cancelled successfully' })
  async cancelJob(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') jobId: string,
  ) {
    return this.finetuningService.cancelJob(organizationId, jobId, user.id);
  }

  @Delete('jobs/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a fine-tuning job' })
  @ApiResponse({ status: 204, description: 'Job deleted successfully' })
  async deleteJob(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') jobId: string,
  ) {
    return this.finetuningService.deleteJob(organizationId, jobId, user.id);
  }

  @Post('datasets')
  @ApiOperation({ summary: 'Create a new fine-tuning dataset' })
  @ApiResponse({ status: 201, description: 'Dataset created successfully' })
  async createDataset(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateDatasetDto,
  ) {
    return this.finetuningService.createDataset(organizationId, user.id, dto);
  }

  @Get('datasets')
  @ApiOperation({ summary: 'List fine-tuning datasets' })
  @ApiResponse({ status: 200, description: 'List of datasets' })
  async listDatasets(
    @OrganizationContext() organizationId: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    return this.finetuningService.listDatasets(organizationId, page, limit);
  }

  @Get('datasets/:id')
  @ApiOperation({ summary: 'Get dataset by ID' })
  @ApiResponse({ status: 200, description: 'Dataset details' })
  async getDataset(
    @OrganizationContext() organizationId: string,
    @Param('id') datasetId: string,
  ) {
    return this.finetuningService.getDataset(organizationId, datasetId);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create a fine-tuning template' })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  async createTemplate(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateTemplateDto,
  ) {
    return this.finetuningService.createTemplate(organizationId, user.id, dto);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List fine-tuning templates' })
  @ApiResponse({ status: 200, description: 'List of templates' })
  async listTemplates(
    @OrganizationContext() organizationId: string,
    @Query('includePublic') includePublic: boolean = true,
  ) {
    return this.finetuningService.listTemplates(organizationId, includePublic);
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get template by ID' })
  @ApiResponse({ status: 200, description: 'Template details' })
  async getTemplate(@Param('id') templateId: string) {
    return this.finetuningService.getTemplate(templateId);
  }

  @Post('jobs/:id/evaluations')
  @ApiOperation({ summary: 'Start model evaluation' })
  @ApiResponse({ status: 201, description: 'Evaluation started' })
  async startEvaluation(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') jobId: string,
    @Body() dto: StartEvaluationDto,
  ) {
    return this.finetuningService.startEvaluation(organizationId, user.id, jobId, dto);
  }

  @Get('jobs/:id/evaluations')
  @ApiOperation({ summary: 'List evaluations for a job' })
  @ApiResponse({ status: 200, description: 'List of evaluations' })
  async listEvaluations(
    @OrganizationContext() organizationId: string,
    @Param('id') jobId: string,
  ) {
    return this.finetuningService.listEvaluations(organizationId, jobId);
  }
}