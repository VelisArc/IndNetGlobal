import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { AiCodeGenerationService } from '../services/ai-code-generation.service';
import {
  CreateCodeGenerationTaskDto,
  UpdateCodeGenerationTaskDto,
  ApplyCodeGenerationTaskDto,
  ReviewCodeGenerationTaskDto,
  CreateCodeGenerationTemplateDto,
  UpdateCodeGenerationTemplateDto,
  CreateCodeReviewSessionDto,
  UpdateCodeReviewSessionDto,
  CreateArchitectureAnalysisDto,
  UpdateArchitectureAnalysisDto,
  CodeGenerationTaskFilterDto,
  CodeReviewSessionFilterDto,
  ArchitectureAnalysisFilterDto,
  TemplateFilterDto,
  AnalyticsFilterDto,
  BatchCodeGenerationDto,
} from '../dto/ai-code-generation.dto';

@ApiTags('AI Code Generation')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('ai-code-generation')
export class AiCodeGenerationController {
  constructor(private readonly aiCodeGenerationService: AiCodeGenerationService) {}

  // ==================== CODE GENERATION TASKS ====================

  @Post('tasks')
  @ApiOperation({ summary: 'Create a new code generation task' })
  @ApiResponse({ status: 201, description: 'Task created successfully' })
  async createTask(
    @Request() req: any,
    @Body() dto: CreateCodeGenerationTaskDto,
  ) {
    return this.aiCodeGenerationService.createTask(req.user.organizationId, req.user.id, dto);
  }

  @Post('tasks/batch')
  @ApiOperation({ summary: 'Create multiple code generation tasks in batch' })
  @ApiResponse({ status: 201, description: 'Tasks created successfully' })
  async createBatchTasks(
    @Request() req: any,
    @Body() dto: BatchCodeGenerationDto,
  ) {
    return this.aiCodeGenerationService.createBatchTasks(req.user.organizationId, req.user.id, dto);
  }

  @Get('tasks')
  @ApiOperation({ summary: 'Get code generation tasks with filters' })
  @ApiResponse({ status: 200, description: 'Tasks retrieved successfully' })
  async getTasks(
    @Request() req: any,
    @Query() filter: CodeGenerationTaskFilterDto,
  ) {
    return this.aiCodeGenerationService.getTasks(req.user.organizationId, filter);
  }

  @Get('tasks/:id')
  @ApiOperation({ summary: 'Get a code generation task by ID' })
  @ApiResponse({ status: 200, description: 'Task retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  async getTaskById(@Request() req: any, @Param('id') id: string) {
    return this.aiCodeGenerationService.getTaskById(id, req.user.organizationId);
  }

  @Put('tasks/:id')
  @ApiOperation({ summary: 'Update a code generation task' })
  @ApiResponse({ status: 200, description: 'Task updated successfully' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  async updateTask(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateCodeGenerationTaskDto,
  ) {
    return this.aiCodeGenerationService.updateTask(id, req.user.organizationId, dto);
  }

  @Post('tasks/:id/apply')
  @ApiOperation({ summary: 'Apply a completed code generation task' })
  @ApiResponse({ status: 200, description: 'Task applied successfully' })
  @ApiResponse({ status: 400, description: 'Task cannot be applied' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  async applyTask(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: ApplyCodeGenerationTaskDto,
  ) {
    return this.aiCodeGenerationService.applyTask(id, req.user.organizationId, dto);
  }

  @Post('tasks/:id/review')
  @ApiOperation({ summary: 'Review a code generation task' })
  @ApiResponse({ status: 200, description: 'Task reviewed successfully' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  async reviewTask(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: ReviewCodeGenerationTaskDto,
  ) {
    return this.aiCodeGenerationService.reviewTask(id, req.user.organizationId, dto);
  }

  @Delete('tasks/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a code generation task' })
  @ApiResponse({ status: 204, description: 'Task deleted successfully' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  async deleteTask(@Request() req: any, @Param('id') id: string) {
    return this.aiCodeGenerationService.deleteTask(id, req.user.organizationId);
  }

  // ==================== TEMPLATES ====================

  @Post('templates')
  @ApiOperation({ summary: 'Create a new code generation template' })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  async createTemplate(
    @Request() req: any,
    @Body() dto: CreateCodeGenerationTemplateDto,
  ) {
    return this.aiCodeGenerationService.createTemplate(req.user.organizationId, req.user.id, dto);
  }

  @Get('templates')
  @ApiOperation({ summary: 'Get code generation templates with filters' })
  @ApiResponse({ status: 200, description: 'Templates retrieved successfully' })
  async getTemplates(
    @Request() req: any,
    @Query() filter: TemplateFilterDto,
  ) {
    return this.aiCodeGenerationService.getTemplates(req.user.organizationId, filter);
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get a code generation template by ID' })
  @ApiResponse({ status: 200, description: 'Template retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  async getTemplateById(@Request() req: any, @Param('id') id: string) {
    return this.aiCodeGenerationService.getTemplateById(id, req.user.organizationId);
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Update a code generation template' })
  @ApiResponse({ status: 200, description: 'Template updated successfully' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  async updateTemplate(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateCodeGenerationTemplateDto,
  ) {
    return this.aiCodeGenerationService.updateTemplate(id, req.user.organizationId, dto);
  }

  @Delete('templates/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a code generation template' })
  @ApiResponse({ status: 204, description: 'Template deleted successfully' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  async deleteTemplate(@Request() req: any, @Param('id') id: string) {
    return this.aiCodeGenerationService.deleteTemplate(id, req.user.organizationId);
  }

  @Post('templates/:id/use')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Increment template usage count' })
  @ApiResponse({ status: 200, description: 'Usage incremented' })
  async useTemplate(@Request() req: any, @Param('id') id: string) {
    await this.aiCodeGenerationService.incrementTemplateUsage(id, req.user.organizationId);
    return { success: true };
  }

  // ==================== CODE REVIEW SESSIONS ====================

  @Post('review-sessions')
  @ApiOperation({ summary: 'Create a new code review session' })
  @ApiResponse({ status: 201, description: 'Review session created successfully' })
  async createReviewSession(
    @Request() req: any,
    @Body() dto: CreateCodeReviewSessionDto,
  ) {
    return this.aiCodeGenerationService.createReviewSession(req.user.organizationId, req.user.id, dto);
  }

  @Get('review-sessions')
  @ApiOperation({ summary: 'Get code review sessions with filters' })
  @ApiResponse({ status: 200, description: 'Review sessions retrieved successfully' })
  async getReviewSessions(
    @Request() req: any,
    @Query() filter: CodeReviewSessionFilterDto,
  ) {
    return this.aiCodeGenerationService.getReviewSessions(req.user.organizationId, filter);
  }

  @Get('review-sessions/:id')
  @ApiOperation({ summary: 'Get a code review session by ID' })
  @ApiResponse({ status: 200, description: 'Review session retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Review session not found' })
  async getReviewSessionById(@Request() req: any, @Param('id') id: string) {
    return this.aiCodeGenerationService.getReviewSessionById(id, req.user.organizationId);
  }

  @Put('review-sessions/:id')
  @ApiOperation({ summary: 'Update a code review session' })
  @ApiResponse({ status: 200, description: 'Review session updated successfully' })
  @ApiResponse({ status: 404, description: 'Review session not found' })
  async updateReviewSession(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateCodeReviewSessionDto,
  ) {
    return this.aiCodeGenerationService.updateReviewSession(id, req.user.organizationId, dto);
  }

  @Post('review-sessions/:id/findings')
  @ApiOperation({ summary: 'Add findings to a code review session' })
  @ApiResponse({ status: 201, description: 'Findings added successfully' })
  async addReviewFindings(
    @Request() req: any,
    @Param('id') id: string,
    @Body() findings: any[],
  ) {
    return this.aiCodeGenerationService.addReviewFindings(id, req.user.organizationId, findings);
  }

  @Post('review-sessions/:sessionId/findings/:findingId/dismiss')
  @ApiOperation({ summary: 'Dismiss a code review finding as false positive' })
  @ApiResponse({ status: 200, description: 'Finding dismissed successfully' })
  async dismissFinding(
    @Request() req: any,
    @Param('sessionId') sessionId: string,
    @Param('findingId') findingId: string,
  ) {
    return this.aiCodeGenerationService.dismissFinding(findingId, req.user.organizationId, req.user.id);
  }

  @Post('review-sessions/:sessionId/findings/:findingId/fix')
  @ApiOperation({ summary: 'Mark a code review finding as fixed' })
  @ApiResponse({ status: 200, description: 'Finding marked as fixed successfully' })
  async markFindingFixed(
    @Request() req: any,
    @Param('sessionId') sessionId: string,
    @Param('findingId') findingId: string,
  ) {
    return this.aiCodeGenerationService.markFindingFixed(findingId, req.user.organizationId, req.user.id);
  }

  @Delete('review-sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a code review session' })
  @ApiResponse({ status: 204, description: 'Review session deleted successfully' })
  @ApiResponse({ status: 404, description: 'Review session not found' })
  async deleteReviewSession(@Request() req: any, @Param('id') id: string) {
    return this.aiCodeGenerationService.deleteReviewSession(id, req.user.organizationId);
  }

  // ==================== ARCHITECTURE ANALYSIS ====================

  @Post('architecture-analyses')
  @ApiOperation({ summary: 'Create a new architecture analysis' })
  @ApiResponse({ status: 201, description: 'Architecture analysis created successfully' })
  async createArchitectureAnalysis(
    @Request() req: any,
    @Body() dto: CreateArchitectureAnalysisDto,
  ) {
    return this.aiCodeGenerationService.createArchitectureAnalysis(req.user.organizationId, req.user.id, dto);
  }

  @Get('architecture-analyses')
  @ApiOperation({ summary: 'Get architecture analyses with filters' })
  @ApiResponse({ status: 200, description: 'Architecture analyses retrieved successfully' })
  async getArchitectureAnalyses(
    @Request() req: any,
    @Query() filter: ArchitectureAnalysisFilterDto,
  ) {
    return this.aiCodeGenerationService.getArchitectureAnalyses(req.user.organizationId, filter);
  }

  @Get('architecture-analyses/:id')
  @ApiOperation({ summary: 'Get an architecture analysis by ID' })
  @ApiResponse({ status: 200, description: 'Architecture analysis retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Architecture analysis not found' })
  async getArchitectureAnalysisById(@Request() req: any, @Param('id') id: string) {
    return this.aiCodeGenerationService.getArchitectureAnalysisById(id, req.user.organizationId);
  }

  @Put('architecture-analyses/:id')
  @ApiOperation({ summary: 'Update an architecture analysis' })
  @ApiResponse({ status: 200, description: 'Architecture analysis updated successfully' })
  @ApiResponse({ status: 404, description: 'Architecture analysis not found' })
  async updateArchitectureAnalysis(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateArchitectureAnalysisDto,
  ) {
    return this.aiCodeGenerationService.updateArchitectureAnalysis(id, req.user.organizationId, dto);
  }

  @Delete('architecture-analyses/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an architecture analysis' })
  @ApiResponse({ status: 204, description: 'Architecture analysis deleted successfully' })
  @ApiResponse({ status: 404, description: 'Architecture analysis not found' })
  async deleteArchitectureAnalysis(@Request() req: any, @Param('id') id: string) {
    return this.aiCodeGenerationService.deleteArchitectureAnalysis(id, req.user.organizationId);
  }

  // ==================== ANALYTICS ====================

  @Get('analytics')
  @ApiOperation({ summary: 'Get code generation analytics' })
  @ApiResponse({ status: 200, description: 'Analytics retrieved successfully' })
  async getAnalytics(
    @Request() req: any,
    @Query() filter: AnalyticsFilterDto,
  ) {
    return this.aiCodeGenerationService.getAnalytics(req.user.organizationId, filter);
  }

  @Get('analytics/usage-stats')
  @ApiOperation({ summary: 'Get usage statistics' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Usage statistics retrieved successfully' })
  async getUsageStats(
    @Request() req: any,
    @Query('days') days?: number,
  ) {
    return this.aiCodeGenerationService.getUsageStats(req.user.organizationId, days || 30);
  }

  // ==================== WORKER ENDPOINTS (for async processing) ====================

  @Post('worker/tasks/:id/process')
  @ApiOperation({ summary: 'Process a code generation task (worker endpoint)' })
  @ApiResponse({ status: 200, description: 'Task processed successfully' })
  async processTask(@Param('id') id: string) {
    await this.aiCodeGenerationService.processTask(id);
    return { success: true };
  }

  @Post('worker/review-sessions/:id/process')
  @ApiOperation({ summary: 'Process a code review session (worker endpoint)' })
  @ApiResponse({ status: 200, description: 'Review session processed successfully' })
  async processReviewSession(@Param('id') id: string) {
    await this.aiCodeGenerationService.processReviewSession(id);
    return { success: true };
  }

  @Post('worker/architecture-analyses/:id/process')
  @ApiOperation({ summary: 'Process an architecture analysis (worker endpoint)' })
  @ApiResponse({ status: 200, description: 'Architecture analysis processed successfully' })
  async processArchitectureAnalysis(@Param('id') id: string) {
    await this.aiCodeGenerationService.processArchitectureAnalysis(id);
    return { success: true };
  }
}