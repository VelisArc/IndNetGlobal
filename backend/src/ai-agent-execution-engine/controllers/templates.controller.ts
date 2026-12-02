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
  HttpCode,
  HttpStatus,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';

import { AgentTemplateService, TemplateCategory, TemplateStatus } from '../services/agent-template.service';

export interface AgentTemplateResponse {
  id: string;
  name: string;
  description?: string;
  category: TemplateCategory;
  runtime: 'nodejs' | 'python' | 'wasm' | 'custom';
  code_template?: string;
  input_schema?: Record<string, any>;
  output_schema?: Record<string, any>;
  default_configuration?: Record<string, any>;
  tags?: Record<string, string>;
  version: string;
  status: TemplateStatus;
  created_by?: string;
  created_at?: Date;
  updated_at?: Date;
}

@ApiTags('AI Agent Templates')
@ApiBearerAuth()
@Controller('api/v1/ai-templates')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class TemplatesController {
  constructor(
    private readonly templateService: AgentTemplateService,
  ) {}

  @Post()
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Create a new agent template' })
  @ApiResponse({ status: 201, description: 'Template created' })
  async createTemplate(
    @Body() dto: {
      name: string;
      description?: string;
      category: string;
      runtime: 'nodejs' | 'python' | 'wasm' | 'custom';
      code_template?: string;
      input_schema?: Record<string, any>;
      output_schema?: Record<string, any>;
      default_configuration?: Record<string, any>;
      tags?: Record<string, string>;
    },
    @Req() req: any,
    @OrganizationContext() organizationId: string,
  ): Promise<AgentTemplateResponse> {
    const result = await this.templateService.createTemplate(organizationId, {
      name: dto.name,
      description: dto.description,
      category: dto.category as TemplateCategory,
      runtime: dto.runtime,
      code_template: dto.code_template,
      input_schema: dto.input_schema,
      output_schema: dto.output_schema,
      default_configuration: dto.default_configuration,
      tags: dto.tags,
      created_by: req.user.id,
    });

    return {
      id: result.id,
      name: result.name,
      description: result.description,
      category: result.category,
      runtime: result.runtime,
      code_template: result.code_template,
      input_schema: result.input_schema,
      output_schema: result.output_schema,
      default_configuration: result.default_configuration,
      tags: result.tags,
      version: result.version,
      status: result.status,
      created_by: result.created_by,
      created_at: result.created_at,
      updated_at: result.updated_at,
    };
  }

  @Get()
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'List agent templates' })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  async listTemplates(
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit = 50,
    @Query('search') search?: string,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.templateService.listTemplates({
      category: category as any,
      status: status as any,
      page,
      limit,
      search,
    });
  }

  @Get('suggestions')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get template suggestions for a use case' })
  async getSuggestions(
    @Query('useCase') useCase: string,
  ) {
    return this.templateService.getSuggestions(useCase);
  }

  @Get(':id')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get template by ID' })
  @ApiResponse({ status: 200, description: 'Template found' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  async getTemplate(
    @Param('id') templateId: string,
  ): Promise<AgentTemplateResponse> {
    const result = await this.templateService.getTemplate(templateId);
    return {
      id: result.id,
      name: result.name,
      description: result.description,
      category: result.category,
      runtime: result.runtime,
      code_template: result.code_template,
      input_schema: result.input_schema,
      output_schema: result.output_schema,
      default_configuration: result.default_configuration,
      tags: result.tags,
      version: result.version,
      status: result.status,
      created_by: result.created_by,
      created_at: result.created_at,
      updated_at: result.updated_at,
    };
  }

  @Get(':id/instantiate')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Instantiate template with configuration' })
  async instantiateTemplate(
    @Param('id') templateId: string,
    @Body() dto: {
      config?: Record<string, any>;
      input: Record<string, any>;
      name?: string;
      version?: string;
    },
  ) {
    return this.templateService.instantiateTemplate(
      templateId,
      'organizationId',
      dto.config || {},
      dto.input,
      dto.name,
      dto.version,
    );
  }

  @Put(':id')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Update template' })
  @ApiResponse({ status: 200, description: 'Template updated' })
  async updateTemplate(
    @Param('id') templateId: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      category: TemplateCategory;
      runtime: 'nodejs' | 'python' | 'wasm' | 'custom';
      code_template: string;
      input_schema: Record<string, any>;
      output_schema: Record<string, any>;
      default_configuration: Record<string, any>;
      tags: Record<string, string>;
    }>,
  ): Promise<AgentTemplateResponse> {
    const result = await this.templateService.updateTemplate(templateId, dto);
    return {
      id: result.id,
      name: result.name,
      description: result.description,
      category: result.category,
      runtime: result.runtime,
      code_template: result.code_template,
      input_schema: result.input_schema,
      output_schema: result.output_schema,
      default_configuration: result.default_configuration,
      tags: result.tags,
      version: result.version,
      status: result.status,
      created_by: result.created_by,
      created_at: result.created_at,
      updated_at: result.updated_at,
    };
  }

  @Delete(':id')
  @Roles('admin', 'owner', 'developer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete (archive) template' })
  async deleteTemplate(
    @Param('id') templateId: string,
  ) {
    await this.templateService.deleteTemplate(templateId);
  }

  @Post(':id/activate')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Activate template' })
  async activateTemplate(
    @Param('id') templateId: string,
  ): Promise<AgentTemplateResponse> {
    const result = await this.templateService.activateTemplate(templateId);
    return {
      id: result.id,
      name: result.name,
      description: result.description,
      category: result.category,
      runtime: result.runtime,
      code_template: result.code_template,
      input_schema: result.input_schema,
      output_schema: result.output_schema,
      default_configuration: result.default_configuration,
      tags: result.tags,
      version: result.version,
      status: result.status,
      created_by: result.created_by,
      created_at: result.created_at,
      updated_at: result.updated_at,
    };
  }

  @Post(':id/deprecate')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Deprecate template' })
  async deprecateTemplate(
    @Param('id') templateId: string,
  ): Promise<AgentTemplateResponse> {
    const result = await this.templateService.deprecateTemplate(templateId);
    return {
      id: result.id,
      name: result.name,
      description: result.description,
      category: result.category,
      runtime: result.runtime,
      code_template: result.code_template,
      input_schema: result.input_schema,
      output_schema: result.output_schema,
      default_configuration: result.default_configuration,
      tags: result.tags,
      version: result.version,
      status: result.status,
      created_by: result.created_by,
      created_at: result.created_at,
      updated_at: result.updated_at,
    };
  }

  @Post(':id/generate-code')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Generate code from template' })
  async generateCode(
    @Param('id') templateId: string,
    @Body() dto: { variables: Record<string, any> },
  ) {
    return this.templateService.generateCode(templateId, dto.variables);
  }
}