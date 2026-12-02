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
  ParseEnumPipe,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { ContentType, ContentGenerationStatus } from './entities/ai-content-generation.entity';
import { TemplateCategory } from './entities/content-template.entity';
import { AiContentGenerationService } from './ai-content-generation.service';
import { CreateContentGenerationDto, CreateGuardrailsDto, CreateSeoDto } from './dto/create-content-generation.dto';
import { ExecuteGenerationDto, GenerationPriority } from './dto/execute-generation.dto';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';

@ApiTags('AI Content Generation')
@Controller(['api/v1/private/ai-content-generation', 'private/ai-content-generation'])
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AiContentGenerationController {
  constructor(private readonly contentService: AiContentGenerationService) {}

  @Get('generators')
  @ApiOperation({ summary: 'Get all content generators for the organization' })
  @ApiResponse({ status: 200, description: 'List of content generators' })
  @ApiQuery({ name: 'type', enum: ContentType, required: false })
  @ApiQuery({ name: 'status', enum: ContentGenerationStatus, required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: () => Number, defaultValue: 1 })
  @ApiQuery({ name: 'limit', required: false, type: () => Number, defaultValue: 20 })
  async findAll(
    @Request() req,
    @Query('type') type?: ContentType,
    @Query('status') status?: ContentGenerationStatus,
    @Query('search') search?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number = 20,
  ) {
    return this.contentService.findAllGenerators(req.user.organizationId, {
      type,
      status,
      search,
      page,
      limit,
    });
  }

  @Post('generators')
  @ApiOperation({ summary: 'Create a new content generator' })
  @ApiResponse({ status: 201, description: 'Content generator created successfully' })
  async create(@Request() req, @Body() createDto: CreateContentGenerationDto) {
    return this.contentService.createGenerator(createDto, req.user.id, req.user.organizationId);
  }

  @Get('generators/:id')
  @ApiOperation({ summary: 'Get a specific content generator by ID' })
  @ApiResponse({ status: 200, description: 'Content generator found' })
  @ApiResponse({ status: 404, description: 'Content generator not found' })
  async findOne(@Request() req, @Param('id') id: string) {
    return this.contentService.findGeneratorById(id, req.user.organizationId);
  }

  @Put('generators/:id')
  @ApiOperation({ summary: 'Update a content generator' })
  @ApiResponse({ status: 200, description: 'Content generator updated successfully' })
  async update(@Request() req, @Param('id') id: string, @Body() updateDto: Partial<CreateContentGenerationDto>) {
    return this.contentService.updateGenerator(id, updateDto, req.user.organizationId);
  }

  @Delete('generators/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a content generator' })
  async delete(@Request() req, @Param('id') id: string) {
    await this.contentService.deleteGenerator(id, req.user.organizationId);
  }

  @Post('generators/:id/templates')
  @ApiOperation({ summary: 'Create a template for a content generator' })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  async createTemplate(
    @Request() req,
    @Param('id') generatorId: string,
    @Body() createDto: {
      key: string;
      name: string;
      description?: string;
      category: TemplateCategory;
      promptTemplate: string;
      variables?: any[];
      systemPrompt?: string;
      configuration?: any;
    },
  ) {
    return this.contentService.createTemplate(generatorId, createDto, req.user.organizationId, req.user.id);
  }

  @Post('generations')
  @ApiOperation({ summary: 'Execute a content generation job' })
  @ApiResponse({ status: 202, description: 'Generation job queued successfully' })
  async execute(@Request() req, @Body() executeDto: ExecuteGenerationDto) {
    return this.contentService.executeGeneration(
      executeDto,
      req.user.organizationId,
      req.user.id,
    );
  }

  @Get('jobs/:id')
  @ApiOperation({ summary: 'Get a generation job by ID' })
  @ApiResponse({ status: 200, description: 'Generation job found' })
  @ApiResponse({ status: 404, description: 'Generation job not found' })
  async getJob(@Request() req, @Param('id') id: string) {
    return this.contentService.getJob(id, req.user.organizationId);
  }

  @Get('jobs')
  @ApiOperation({ summary: 'Get all generation jobs for the organization' })
  @ApiResponse({ status: 200, description: 'List of generation jobs' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'tags', required: false })
  @ApiQuery({ name: 'dateFrom', required: false })
  @ApiQuery({ name: 'dateTo', required: false })
  @ApiQuery({ name: 'page', required: false, type: () => Number, defaultValue: 1 })
  @ApiQuery({ name: 'limit', required: false, type: () => Number, defaultValue: 20 })
  async getJobs(
    @Request() req,
    @Query('status') status?: string,
    @Query('tags') tags?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number = 20,
  ) {
    return this.contentService.getJobHistory(req.user.organizationId, {
      status,
      tags: tags ? tags.split(',') : undefined,
      page,
      limit,
    });
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Get content generation analytics' })
  @ApiResponse({ status: 200, description: 'Analytics data retrieved successfully' })
  async getAnalytics(@Request() req) {
    return this.contentService.getAnalytics(req.user.organizationId);
  }
}