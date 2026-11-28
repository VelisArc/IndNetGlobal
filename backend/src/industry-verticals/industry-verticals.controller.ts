import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { CurrentUser } from '../decorators/current-user.decorator';
import { OrganizationScope } from '../decorators/organization-scope.decorator';
import { Role } from '../iam/enums/role.enum';
import { IndustryVerticalsService } from './services/industry-verticals.service';
import {
  CreateTemplateDto,
  UpdateTemplateDto,
  DeployTemplateDto,
  ModuleConfigDto,
  ComplianceMappingDto,
  BestPracticeDto,
  KPIDto,
} from './services/industry-verticals.service';
import * as __decoratedTypes0 from './services/industry-verticals.service';
import { IndustryVerticalType, VerticalTemplateStatus } from './entities/industry-vertical.entity';

@ApiTags('Industry Verticals')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/industry-verticals')
export class IndustryVerticalsController {
  constructor(private verticalsService: IndustryVerticalsService) {}

  @Get('stats')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Get industry vertical statistics' })
  async getStats() {
    return this.verticalsService.getTemplateStats();
  }

  @Get('industry/:industryType')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Get templates for an industry' })
  async getIndustryTemplates(@Param('industryType') industryType: IndustryVerticalType) {
    return this.verticalsService.getIndustryTemplates(industryType);
  }

  @Post('templates')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Create industry vertical template' })
  async createTemplate(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.CreateTemplateDto,
  ) {
    return this.verticalsService.createTemplate(organizationId, user.id, dto);
  }

  @Get('templates')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'List industry vertical templates' })
  async findTemplates(
    @OrganizationScope() organizationId: string,
    @Query('industryType') industryType?: IndustryVerticalType,
    @Query('status') status?: VerticalTemplateStatus,
    @Query('includeSystem') includeSystem = 'true',
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.verticalsService.findTemplates({
      industryType: industryType as any,
      status: status as any,
      organizationId: includeSystem === 'true' ? null : organizationId,
      includeSystem: includeSystem === 'true',
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('templates/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'Get template by ID' })
  async findTemplate(@Param('id') id: string) {
    return this.verticalsService.findById(id);
  }

  @Patch('templates/:id')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Update template' })
  async updateTemplate(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.UpdateTemplateDto,
  ) {
    return this.verticalsService.updateTemplate(id, user.id, dto);
  }

  @Post('templates/:id/publish')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Publish template' })
  async publishTemplate(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.verticalsService.publishTemplate(id, user.id);
  }

  @Post('templates/:id/deprecate')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Deprecate template' })
  async deprecateTemplate(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.verticalsService.deprecateTemplate(id, user.id);
  }

  @Delete('templates/:id')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete template' })
  async deleteTemplate(@Param('id') id: string) {
    await this.verticalsService.deleteTemplate(id);
  }

  @Post('templates/:id/clone')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Clone template' })
  async cloneTemplate(
    @Param('id') id: string,
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() body: { name: string },
  ) {
    return this.verticalsService.cloneTemplate(id, organizationId, user.id, body.name);
  }

  @Post('templates/:id/modules')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Add module configuration' })
  async addModuleConfig(
    @Param('id') templateId: string,
    @Body() dto: __decoratedTypes0.ModuleConfigDto,
  ) {
    return this.verticalsService.addModuleConfig(templateId, dto);
  }

  @Patch('templates/:id/modules/:moduleKey')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Update module configuration' })
  async updateModuleConfig(
    @Param('id') templateId: string,
    @Param('moduleKey') moduleKey: string,
    @Body() dto: Partial<ModuleConfigDto>,
  ) {
    return this.verticalsService.updateModuleConfig(templateId, moduleKey, dto);
  }

  @Delete('templates/:id/modules/:moduleKey')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove module configuration' })
  async removeModuleConfig(
    @Param('id') templateId: string,
    @Param('moduleKey') moduleKey: string,
  ) {
    await this.verticalsService.removeModuleConfig(templateId, moduleKey);
  }

  @Post('templates/:id/compliance')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Add compliance mapping' })
  async addComplianceMapping(
    @Param('id') templateId: string,
    @Body() dto: __decoratedTypes0.ComplianceMappingDto,
  ) {
    return this.verticalsService.addComplianceMapping(templateId, dto);
  }

  @Get('templates/:id/compliance')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'Get compliance mappings' })
  async getComplianceMappings(@Param('id') templateId: string) {
    return this.verticalsService.getComplianceMappings(templateId);
  }

  @Post('templates/:id/best-practices')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Add best practice' })
  async addBestPractice(
    @Param('id') templateId: string,
    @Body() dto: __decoratedTypes0.BestPracticeDto,
  ) {
    return this.verticalsService.addBestPractice(templateId, dto);
  }

  @Get('templates/:id/best-practices')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'Get best practices' })
  async getBestPractices(
    @Param('id') templateId: string,
    @Query('category') category?: string,
  ) {
    return this.verticalsService.getBestPractices(templateId, category);
  }

  @Post('templates/:id/kpis')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Add KPI' })
  async addKPI(
    @Param('id') templateId: string,
    @Body() dto: __decoratedTypes0.KPIDto,
  ) {
    return this.verticalsService.addKPI(templateId, dto);
  }

  @Get('templates/:id/kpis')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'Get KPIs' })
  async getKPIs(
    @Param('id') templateId: string,
    @Query('category') category?: string,
  ) {
    return this.verticalsService.getKPIs(templateId, category);
  }

  @Post('deployments')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Deploy template to organization' })
  async deployTemplate(
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.DeployTemplateDto,
  ) {
    return this.verticalsService.deployTemplate(user.id, dto);
  }

  @Post('deployments/:id/rollback')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Rollback deployment' })
  async rollbackDeployment(
    @Param('id') deploymentId: string,
    @CurrentUser() user: any,
  ) {
    return this.verticalsService.rollbackDeployment(deploymentId, user.id);
  }

  @Get('deployments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List deployments' })
  async findDeployments(
    @OrganizationScope() organizationId: string,
    @Query('templateId') templateId?: string,
    @Query('status') status?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.verticalsService.findDeployments(organizationId, {
      templateId,
      status,
      page: Number(page),
      limit: Number(limit),
    });
  }
}