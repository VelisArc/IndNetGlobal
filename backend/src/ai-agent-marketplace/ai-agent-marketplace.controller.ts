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
  Request,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';

import { AiAgentMarketplaceService } from './ai-agent-marketplace.service';
import {
  CreateTemplateDto,
  UpdateTemplateDto,
  CreateVersionDto,
  CreateInstallationDto,
  ExecuteAgentDto,
  CreateReviewDto,
  UpdateReviewDto,
  ModerateReviewDto,
  RespondToReviewDto,
  VoteReviewDto,
  ReportReviewDto,
  CreateConfigurationDto,
  UpdateConfigurationDto,
  DeployConfigurationDto,
} from './dto';
import { AgentCategory, AgentStatus, AgentVisibility, AgentPricingModel } from './entities/ai-agent-template.entity';
import { InstallationStatus } from './entities/ai-agent-installation.entity';
import { ExecutionStatus } from './entities/ai-agent-execution.entity';
import { ReviewStatus } from './entities/ai-agent-review.entity';
import { AgentVersionStatus } from './entities/ai-agent-version.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrganizationContext } from '../iam/decorators/organization-context.decorator';

@ApiTags('AI Agent Marketplace')
@ApiBearerAuth()
@Controller('api/v1/ai-agent-marketplace')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AiAgentMarketplaceController {
  constructor(private readonly marketplaceService: AiAgentMarketplaceService) {}

  @Post('templates')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Create a new AI agent template' })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  @ApiResponse({ status: 409, description: 'Template with this slug already exists' })
  async createTemplate(
    @Body() createTemplateDto: CreateTemplateDto,
    @Request() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.createTemplate(createTemplateDto, req.user.id, organizationId);
  }

  @Get('templates')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'List AI agent templates with filters' })
  @ApiQuery({ name: 'category', required: false, enum: AgentCategory })
  @ApiQuery({ name: 'status', required: false, enum: AgentStatus })
  @ApiQuery({ name: 'visibility', required: false, enum: AgentVisibility })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'tags', required: false, type: [String] })
  @ApiQuery({ name: 'authorId', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['name', 'createdAt', 'updatedAt', 'rating', 'installs'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'] })
  async findAllTemplates(
    @Query('category') category?: AgentCategory,
    @Query('status') status?: AgentStatus,
    @Query('visibility') visibility?: AgentVisibility,
    @Query('search') search?: string,
    @Query('tags') tags?: string[],
    @Query('authorId') authorId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('sortBy') sortBy?: 'name' | 'createdAt' | 'updatedAt' | 'rating' | 'installs',
    @Query('sortOrder') sortOrder?: 'ASC' | 'DESC',
    @OrganizationContext() organizationId?: string,
  ) {
    return this.marketplaceService.findAllTemplates(organizationId, {
      category,
      status,
      visibility,
      search,
      tags,
      authorId,
      page,
      limit,
      sortBy,
      sortOrder,
    });
  }

  @Get('templates/search')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Search AI agent templates' })
  @ApiQuery({ name: 'q', required: true, type: String })
  @ApiQuery({ name: 'category', required: false, enum: AgentCategory })
  @ApiQuery({ name: 'tags', required: false, type: [String] })
  @ApiQuery({ name: 'pricingModel', required: false, enum: AgentPricingModel })
  @ApiQuery({ name: 'minRating', required: false, type: Number })
  @ApiQuery({ name: 'maxPrice', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async searchTemplates(
    @Query('q') query: string,
    @Query('category') category?: AgentCategory,
    @Query('tags') tags?: string[],
    @Query('pricingModel') pricingModel?: AgentPricingModel,
    @Query('minRating') minRating?: number,
    @Query('maxPrice') maxPrice?: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.marketplaceService.searchTemplates(organizationId, query, {
      category,
      tags,
      pricingModel,
      minRating,
      maxPrice,
      page,
      limit,
    });
  }

  @Get('templates/stats')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Get marketplace statistics' })
  async getMarketplaceStats(@OrganizationContext() organizationId: string) {
    return this.marketplaceService.getMarketplaceStats(organizationId);
  }

  @Get('templates/:id')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get AI agent template by ID' })
  @ApiResponse({ status: 200, description: 'Template found' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  @ApiResponse({ status: 403, description: 'Access denied' })
  async findTemplateById(
    @Param('id', ParseUUIDPipe) id: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.findTemplateById(id, organizationId);
  }

  @Put('templates/:id')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Update AI agent template' })
  @ApiResponse({ status: 200, description: 'Template updated successfully' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  @ApiResponse({ status: 403, description: 'Access denied' })
  async updateTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateTemplateDto: UpdateTemplateDto,
    @Request() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.updateTemplate(id, updateTemplateDto, req.user.id, organizationId);
  }

  @Delete('templates/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete (archive) AI agent template' })
  @ApiResponse({ status: 204, description: 'Template archived successfully' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    await this.marketplaceService.deleteTemplate(id, req.user.id, organizationId);
  }

  @Post('templates/:id/submit-review')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Submit template for review' })
  async submitForReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.submitForReview(id, req.user.id, organizationId);
  }

  @Post('templates/:id/publish')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Publish approved template' })
  async publishTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.publishTemplate(id, req.user.id, organizationId);
  }

  @Post('templates/:id/deprecate')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Deprecate published template' })
  async deprecateTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.deprecateTemplate(id, req.user.id, organizationId);
  }

  @Post('templates/:id/versions')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Create a new version for template' })
  async createVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() createVersionDto: CreateVersionDto,
    @Request() req: any,
  ) {
    return this.marketplaceService.createVersion(id, createVersionDto, req.user.id);
  }

  @Post('versions/:id/publish')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Publish a version to production' })
  async publishVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: any,
  ) {
    return this.marketplaceService.publishVersion(id, req.user.id);
  }

  @Post('installations')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Install an AI agent template' })
  async createInstallation(
    @Body() createInstallationDto: CreateInstallationDto,
    @Request() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.createInstallation(organizationId, createInstallationDto, req.user.id);
  }

  @Get('installations')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'List installations' })
  @ApiQuery({ name: 'status', required: false, enum: InstallationStatus })
  @ApiQuery({ name: 'templateId', required: false, type: String })
  async findInstallations(
    @Query('status') status?: InstallationStatus,
    @Query('templateId') templateId?: string,
    @OrganizationContext() organizationId?: string,
  ) {
    const query: any = { organizationId };
    if (status) query.status = status;
    if (templateId) query.templateId = templateId;

    return this.marketplaceService.findAllTemplates(organizationId, query);
  }

  @Post('executions')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Execute an installed AI agent' })
  async executeAgent(
    @Body() executeAgentDto: ExecuteAgentDto,
    @Request() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.executeAgent(organizationId, executeAgentDto, req.user.id);
  }

  @Get('executions')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'List organization AI agent executions' })
  async listExecutions(
    @OrganizationContext() organizationId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: ExecutionStatus,
  ) {
    return this.marketplaceService.listExecutions(organizationId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status,
    });
  }

  @Get('executions/:id')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get execution details' })
  async getExecution(
    @Param('id', ParseUUIDPipe) id: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.getExecution(id, organizationId);
  }

  @Post('executions/:id/cancel')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Cancel a running execution' })
  async cancelExecution(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.cancelExecution(id, organizationId, req.user.id);
  }

  @Post('executions/:id/retry')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Retry a failed execution' })
  @ApiQuery({ name: 'fromCheckpoint', required: false, type: Boolean })
  async retryExecution(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('fromCheckpoint') fromCheckpoint?: boolean,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.marketplaceService.retryExecution(id, organizationId, fromCheckpoint);
  }

  @Post('reviews')
  @Roles('admin', 'owner', 'developer', 'user')
  @ApiOperation({ summary: 'Create a review for a template' })
  async createReview(
    @Body() createReviewDto: CreateReviewDto,
    @Request() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.createReview(organizationId, createReviewDto, req.user.id);
  }

  @Put('reviews/:id')
  @Roles('admin', 'owner', 'developer', 'user')
  @ApiOperation({ summary: 'Update a review' })
  async updateReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateReviewDto: UpdateReviewDto,
    @Request() req: any,
  ) {
    return this.marketplaceService.updateReview(id, updateReviewDto, req.user.id);
  }

  @Post('reviews/:id/moderate')
  @Roles('admin', 'moderator')
  @ApiOperation({ summary: 'Moderate a review' })
  async moderateReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() moderateReviewDto: ModerateReviewDto,
    @Request() req: any,
  ) {
    return this.marketplaceService.moderateReview(id, moderateReviewDto, req.user.id);
  }

  @Post('reviews/:id/respond')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Respond to a review' })
  async respondToReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() respondToReviewDto: RespondToReviewDto,
    @Request() req: any,
  ) {
    return this.marketplaceService.respondToReview(id, respondToReviewDto, req.user.id);
  }

  @Post('reviews/:id/vote')
  @Roles('admin', 'owner', 'developer', 'user')
  @ApiOperation({ summary: 'Vote on a review (helpful/unhelpful)' })
  async voteReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() voteReviewDto: VoteReviewDto,
    @Request() req: any,
  ) {
    return this.marketplaceService.voteReview(id, voteReviewDto, req.user.id);
  }

  @Post('reviews/:id/report')
  @Roles('admin', 'owner', 'developer', 'user')
  @ApiOperation({ summary: 'Report a review' })
  async reportReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() reportReviewDto: ReportReviewDto,
    @Request() req: any,
  ) {
    return this.marketplaceService.reportReview(id, reportReviewDto, req.user.id);
  }

  @Post('configurations')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Create a configuration for an installation' })
  async createConfiguration(
    @Body() createConfigurationDto: CreateConfigurationDto,
    @Request() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.createConfiguration(organizationId, createConfigurationDto, req.user.id);
  }

  @Get('configurations')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'List configurations' })
  @ApiQuery({ name: 'installationId', required: false, type: String })
  @ApiQuery({ name: 'scope', required: false, type: String })
  @ApiQuery({ name: 'type', required: false, type: String })
  async findConfigurations(
    @Query('installationId') installationId?: string,
    @Query('scope') scope?: string,
    @Query('type') type?: string,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.marketplaceService.findConfigurations(organizationId, {
      installationId,
      scope,
      type,
    });
  }

  @Put('configurations/:id')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Update a configuration' })
  async updateConfiguration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateConfigurationDto: UpdateConfigurationDto,
    @Request() req: any,
  ) {
    return this.marketplaceService.updateConfiguration(id, updateConfigurationDto, req.user.id);
  }

  @Post('configurations/:id/deploy')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Deploy a configuration to environments' })
  async deployConfiguration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() deployConfigurationDto: DeployConfigurationDto,
    @Request() req: any,
  ) {
    return this.marketplaceService.deployConfiguration(id, deployConfigurationDto, req.user.id);
  }
}
