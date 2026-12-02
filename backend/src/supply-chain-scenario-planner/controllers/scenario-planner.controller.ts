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

import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

import { ScenarioPlannerService } from '../services/scenario-planner.service';

import {
  CreateScenarioDto,
  UpdateScenarioDto,
  ScenarioFiltersDto,
  RunScenarioDto,
  CreateTemplateDto,
  CreateWhatIfAnalysisDto,
  CompareScenariosDto,
  MitigationStrategyDto,
  ScenarioResponseDto,
  ScenarioRunResponseDto,
  WhatIfAnalysisResponseDto,
  TemplateResponseDto,
} from '../dto/scenario.dto';

import {
  ScenarioType,
  ScenarioStatus,
  ScenarioSeverity,
  TimeHorizon,
} from '../entities/scenario.entity';

@ApiTags('Supply Chain Scenario Planner')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/supply-chain-scenario-planner')
export class ScenarioPlannerController {
  constructor(private readonly service: ScenarioPlannerService) {}

  // ============================================================
  // Scenario Endpoints
  // ============================================================

  @Post('scenarios')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Create a new supply chain scenario' })
  @ApiResponse({ status: 201, description: 'Scenario created successfully', type: ScenarioResponseDto })
  async createScenario(
    @Body() dto: CreateScenarioDto,
    @CurrentUser() user: User,
  ) {
    return this.service.createScenario(user.organization_id, dto, user.id);
  }

  @Get('scenarios')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get scenarios with filters' })
  @ApiResponse({ status: 200, description: 'List of scenarios' })
  async getScenarios(
    @Query() filters: ScenarioFiltersDto,
    @CurrentUser() user: User,
  ) {
    return this.service.getScenarios(user.organization_id, filters);
  }

  @Get('scenarios/:id')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get scenario by ID' })
  @ApiResponse({ status: 200, description: 'Scenario details', type: ScenarioResponseDto })
  async getScenario(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.service.getScenarioById(user.organization_id, id);
  }

  @Patch('scenarios/:id')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Update a scenario' })
  @ApiResponse({ status: 200, description: 'Scenario updated', type: ScenarioResponseDto })
  async updateScenario(
    @Param('id') id: string,
    @Body() dto: UpdateScenarioDto,
    @CurrentUser() user: User,
  ) {
    return this.service.updateScenario(user.organization_id, id, dto, user.id);
  }

  @Delete('scenarios/:id')
  @Roles('admin', 'supply_chain_manager')
  @ApiOperation({ summary: 'Delete a scenario' })
  @ApiResponse({ status: 200, description: 'Scenario deleted' })
  async deleteScenario(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    await this.service.deleteScenario(user.organization_id, id, user.id);
    return { success: true };
  }

  @Post('scenarios/:id/run')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Run a scenario simulation' })
  @ApiResponse({ status: 200, description: 'Scenario run started', type: ScenarioRunResponseDto })
  async runScenario(
    @Param('id') id: string,
    @Body() dto: RunScenarioDto,
    @CurrentUser() user: User,
  ) {
    return this.service.runScenario(user.organization_id, id, dto, user.id);
  }

  @Get('scenarios/:id/runs')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get scenario runs' })
  @ApiResponse({ status: 200, description: 'List of scenario runs', type: [ScenarioRunResponseDto] })
  async getScenarioRuns(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.service.getScenarioRuns(user.organization_id, id);
  }

  @Get('scenarios/:id/runs/:runId')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get scenario run by ID' })
  @ApiResponse({ status: 200, description: 'Scenario run details', type: ScenarioRunResponseDto })
  async getScenarioRun(
    @Param('id') scenarioId: string,
    @Param('runId') runId: string,
    @CurrentUser() user: User,
  ) {
    const runs = await this.service.getScenarioRuns(user.organization_id, scenarioId);
    return runs.find(r => r.id === runId);
  }

  // ============================================================
  // Template Endpoints
  // ============================================================

  @Post('templates')
  @Roles('admin', 'supply_chain_manager')
  @ApiOperation({ summary: 'Create a scenario template' })
  @ApiResponse({ status: 201, description: 'Template created', type: TemplateResponseDto })
  async createTemplate(
    @Body() dto: CreateTemplateDto,
    @CurrentUser() user: User,
  ) {
    return this.service.createTemplate(user.organization_id, dto, user.id);
  }

  @Get('templates')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get scenario templates' })
  @ApiResponse({ status: 200, description: 'List of templates', type: [TemplateResponseDto] })
  async getTemplates(
    @Query('scenarioType') scenarioType?: ScenarioType,
    @Query('isPublic') isPublic?: boolean,
    @Query('isActive') isActive?: boolean,
    @CurrentUser() user: User,
  ) {
    return this.service.getTemplates(user.organization_id, { scenarioType, isPublic, isActive });
  }

  @Get('templates/:id')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get template by ID' })
  @ApiResponse({ status: 200, description: 'Template details', type: TemplateResponseDto })
  async getTemplate(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    const templates = await this.service.getTemplates(user.organization_id, {});
    return templates.find(t => t.id === id);
  }

  @Post('templates/:id/create-scenario')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Create a scenario from a template' })
  @ApiResponse({ status: 201, description: 'Scenario created from template', type: ScenarioResponseDto })
  async createScenarioFromTemplate(
    @Param('id') templateId: string,
    @Body() customizations: Partial<CreateScenarioDto>,
    @CurrentUser() user: User,
  ) {
    return this.service.createScenarioFromTemplate(user.organization_id, templateId, customizations, user.id);
  }

  // ============================================================
  // What-If Analysis Endpoints
  // ============================================================

  @Post('what-if-analyses')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Create a what-if analysis' })
  @ApiResponse({ status: 201, description: 'What-if analysis created', type: WhatIfAnalysisResponseDto })
  async createWhatIfAnalysis(
    @Body() dto: CreateWhatIfAnalysisDto,
    @CurrentUser() user: User,
  ) {
    return this.service.createWhatIfAnalysis(user.organization_id, dto, user.id);
  }

  @Get('what-if-analyses')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get what-if analyses' })
  @ApiResponse({ status: 200, description: 'List of what-if analyses' })
  async getWhatIfAnalyses(
    @Query('scenarioId') scenarioId?: string,
    @Query('status') status?: string,
    @Query('limit') limit: number = 50,
    @Query('offset') offset: number = 0,
    @CurrentUser() user: User,
  ) {
    // Implementation would query what-if repo
    return { analyses: [], total: 0 };
  }

  @Get('what-if-analyses/:id')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get what-if analysis by ID' })
  @ApiResponse({ status: 200, description: 'What-if analysis details', type: WhatIfAnalysisResponseDto })
  async getWhatIfAnalysis(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    // Implementation
    return null;
  }

  @Post('what-if-analyses/:id/run')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Run a what-if analysis' })
  @ApiResponse({ status: 200, description: 'What-if analysis completed', type: WhatIfAnalysisResponseDto })
  async runWhatIfAnalysis(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.service.runWhatIfAnalysis(id, user.id);
  }

  // ============================================================
  // Scenario Comparison Endpoints
  // ============================================================

  @Post('scenarios/compare')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Compare two scenarios' })
  @ApiResponse({ status: 200, description: 'Comparison completed' })
  async compareScenarios(
    @Body() dto: CompareScenariosDto,
    @CurrentUser() user: User,
  ) {
    return this.service.compareScenarios(user.organization_id, dto, user.id);
  }

  // ============================================================
  // Dashboard Endpoints
  // ============================================================

  @Get('dashboard/stats')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get dashboard statistics' })
  @ApiResponse({ status: 200, description: 'Dashboard stats' })
  async getDashboardStats(
    @CurrentUser() user: User,
  ) {
    return this.service.getDashboardStats(user.organization_id);
  }

  @Get('dashboard/scenario-type-distribution')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get scenario type distribution' })
  @ApiResponse({ status: 200, description: 'Scenario type distribution' })
  async getScenarioTypeDistribution(
    @CurrentUser() user: User,
  ) {
    return this.service.getScenarioTypeDistribution(user.organization_id);
  }

  @Get('dashboard/severity-distribution')
  @Roles('admin', 'supply_chain_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get severity distribution' })
  @ApiResponse({ status: 200, description: 'Severity distribution' })
  async getSeverityDistribution(
    @CurrentUser() user: User,
  ) {
    return this.service.getSeverityDistribution(user.organization_id);
  }
}