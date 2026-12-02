import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { WorkflowTemplateService } from '../services/workflow-template.service';
import {
  CreateCategoryDto,
  CreateDebugSessionDto,
  CreateTemplateDto,
  CreateTestRunDto,
  InstallTemplateDto,
  ReviewDto,
  TemplateQueryDto,
  UpdateTemplateDto,
} from '../dto/workflow-template.dto';

@ApiTags('Workflow Templates')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/workflow-templates')
export class WorkflowTemplateController {
  constructor(private readonly templates: WorkflowTemplateService) {}

  @Post()
  @ApiOperation({ summary: 'Create a workflow template' })
  create(@Req() req: any, @Body() dto: CreateTemplateDto) {
    return this.templates.createTemplate(dto, req.user.organization_id, req.user.id);
  }

  @Get()
  @ApiOperation({ summary: 'List workflow templates' })
  list(@Req() req: any, @Query() query: TemplateQueryDto) {
    return this.templates.getTemplates(query, req.user.organization_id);
  }

  @Get('categories')
  @ApiOperation({ summary: 'List template categories' })
  categories(@Req() req: any) {
    return this.templates.getCategories(req.user.organization_id);
  }

  @Post('categories')
  @ApiOperation({ summary: 'Create a template category' })
  createCategory(@Req() req: any, @Body() dto: CreateCategoryDto) {
    return this.templates.createCategory(dto, req.user.organization_id);
  }

  @Get('installations')
  @ApiOperation({ summary: 'List installed templates' })
  installations(@Req() req: any, @Query('templateId') templateId?: string) {
    return this.templates.getInstallations(req.user.organization_id, templateId);
  }

  @Post('installations')
  @ApiOperation({ summary: 'Install a workflow template' })
  install(@Req() req: any, @Body() dto: InstallTemplateDto) {
    return this.templates.installTemplate(dto, req.user.organization_id, req.user.id);
  }

  @Delete('installations/:id')
  @ApiOperation({ summary: 'Uninstall a workflow template' })
  uninstall(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.templates.uninstallTemplate(id, req.user.organization_id, req.user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a workflow template' })
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.templates.getTemplate(id, req.user.organization_id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a workflow template' })
  update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTemplateDto,
  ) {
    return this.templates.updateTemplate(id, dto, req.user.organization_id, req.user.id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a workflow template' })
  remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.templates.deleteTemplate(id, req.user.organization_id, req.user.id);
  }

  @Post(':id/publish')
  @ApiOperation({ summary: 'Publish a workflow template' })
  publish(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.templates.publishTemplate(id, req.user.organization_id, req.user.id);
  }

  @Post(':id/versions')
  @ApiOperation({ summary: 'Create a new template version' })
  newVersion(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { changelog?: string; breakingChanges?: boolean },
  ) {
    return this.templates.createNewVersion(
      id,
      req.user.organization_id,
      req.user.id,
      body.changelog || '',
      body.breakingChanges || false,
    );
  }

  @Post(':id/reviews')
  @ApiOperation({ summary: 'Review a workflow template' })
  review(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDto,
  ) {
    return this.templates.createReview(id, dto, req.user.organization_id, req.user.id);
  }

  @Post('debug-sessions')
  @ApiOperation({ summary: 'Create a template debug session' })
  createDebugSession(@Req() req: any, @Body() dto: CreateDebugSessionDto) {
    return this.templates.createDebugSession(dto, req.user.organization_id, req.user.id);
  }

  @Get('debug-sessions/:id')
  @ApiOperation({ summary: 'Get a debug session' })
  getDebugSession(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.templates.getDebugSession(id, req.user.organization_id);
  }

  @Post('debug-sessions/:id/step')
  @ApiOperation({ summary: 'Step a debug session' })
  stepDebugSession(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { action: 'step_into' | 'step_over' | 'step_out' | 'continue' | 'pause' | 'stop' },
  ) {
    return this.templates.stepDebugSession(id, req.user.organization_id, body.action);
  }

  @Post('test-runs')
  @ApiOperation({ summary: 'Create a template test run' })
  createTestRun(@Req() req: any, @Body() dto: CreateTestRunDto) {
    return this.templates.createTestRun(dto, req.user.organization_id, req.user.id);
  }
}
