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
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { BusinessRulesService } from '../services/business-rules.service';
import {
  CreateBusinessRuleDto,
  UpdateBusinessRuleDto,
  BusinessRuleFilterDto,
  ExecuteRuleDto,
  ExecuteRuleSetDto,
  CreateRuleSetDto,
  CreateTemplateDto,
} from '../dto/business-rule.dto';
import { BusinessRule } from '../entities/business-rule.entity';
import { BusinessRuleExecution } from '../entities/business-rule.entity';
import { BusinessRuleTemplate } from '../entities/business-rule.entity';
import { BusinessRuleSet } from '../entities/business-rule.entity';
import { BusinessRuleStatus, BusinessRuleType } from '../entities/business-rule.entity';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@ApiTags('AI Business Rules Engine')
@ApiBearerAuth()
@Controller('ai-business-rules')
@UseGuards(JwtAuthGuard)
export class BusinessRulesController {
  constructor(private readonly businessRulesService: BusinessRulesService) {}

  @Post('rules')
  @ApiOperation({ summary: 'Create a new business rule from natural language' })
  @ApiResponse({ status: 201, description: 'Rule created', type: BusinessRule })
  async createRule(
    @Body() dto: CreateBusinessRuleDto,
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
  ): Promise<BusinessRule> {
    return this.businessRulesService.createRule(dto, organizationId, userId);
  }

  @Post('rules/from-template')
  @ApiOperation({ summary: 'Create rule from template' })
  @ApiResponse({ status: 201, description: 'Rule created from template', type: BusinessRule })
  async createRuleFromTemplate(
    @Body() body: { templateId: string; parameters: Record<string, any> },
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
  ): Promise<BusinessRule> {
    return this.businessRulesService.createRuleFromTemplate(
      body.templateId,
      body.parameters,
      organizationId,
      userId,
    );
  }

  @Get('rules')
  @ApiOperation({ summary: 'List business rules' })
  @ApiResponse({ status: 200, description: 'List of rules' })
  @ApiQuery({ name: 'status', required: false, enum: BusinessRuleStatus })
  @ApiQuery({ name: 'ruleType', required: false, enum: BusinessRuleType })
  @ApiQuery({ name: 'scope', required: false, type: String })
  @ApiQuery({ name: 'scopeRef', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'tags', required: false, type: [String] })
  @ApiQuery({ name: 'isTemplate', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listRules(
    @CurrentUser('organizationId') organizationId: string,
    @Query() filters: BusinessRuleFilterDto,
  ): Promise<{ data: BusinessRule[]; total: number }> {
    return this.businessRulesService.listRules(organizationId, filters);
  }

  @Get('rules/stats')
  @ApiOperation({ summary: 'Get organization rules statistics' })
  @ApiResponse({ status: 200, description: 'Rules statistics' })
  async getOrganizationStats(
    @CurrentUser('organizationId') organizationId: string,
  ): Promise<any> {
    const rules = await this.businessRulesService.listRules(organizationId, { limit: 10000 });
    const activeRules = rules.data.filter((r) => r.status === BusinessRuleStatus.ACTIVE);
    const draftRules = rules.data.filter((r) => r.status === BusinessRuleStatus.DRAFT);
    const totalExecutions = rules.data.reduce((sum, r) => sum + r.executionCount, 0);
    const totalErrors = rules.data.reduce((sum, r) => sum + r.errorCount, 0);

    return {
      totalRules: rules.total,
      activeRules: activeRules.length,
      draftRules: draftRules.length,
      pausedRules: rules.data.filter((r) => r.status === BusinessRuleStatus.PAUSED).length,
      deprecatedRules: rules.data.filter((r) => r.status === BusinessRuleStatus.DEPRECATED).length,
      totalExecutions,
      totalErrors,
      successRate: totalExecutions > 0 ? ((totalExecutions - totalErrors) / totalExecutions) * 100 : 0,
      rulesByType: this.groupBy(rules.data, 'ruleType'),
      rulesByScope: this.groupBy(rules.data, 'scope'),
    };
  }

  @Get('rules/:id')
  @ApiOperation({ summary: 'Get business rule by ID' })
  @ApiResponse({ status: 200, description: 'Rule details', type: BusinessRule })
  async getRule(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BusinessRule> {
    return this.businessRulesService.getRule(id);
  }

  @Get('rules/:id/stats')
  @ApiOperation({ summary: 'Get rule execution statistics' })
  @ApiResponse({ status: 200, description: 'Rule statistics' })
  async getRuleStats(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<any> {
    return this.businessRulesService.getRuleStats(id);
  }

  @Put('rules/:id')
  @ApiOperation({ summary: 'Update business rule' })
  @ApiResponse({ status: 200, description: 'Rule updated', type: BusinessRule })
  async updateRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBusinessRuleDto,
    @CurrentUser('sub') userId: string,
  ): Promise<BusinessRule> {
    return this.businessRulesService.updateRule(id, dto, userId);
  }

  @Delete('rules/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete business rule' })
  @ApiResponse({ status: 204, description: 'Rule deleted' })
  async deleteRule(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.businessRulesService.deleteRule(id);
  }

  @Post('rules/:id/compile')
  @ApiOperation({ summary: 'Compile business rule' })
  @ApiResponse({ status: 200, description: 'Rule compiled', type: BusinessRule })
  async compileRule(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ): Promise<BusinessRule> {
    return this.businessRulesService.compileRule(id, userId);
  }

  @Post('rules/:id/activate')
  @ApiOperation({ summary: 'Activate business rule' })
  @ApiResponse({ status: 200, description: 'Rule activated', type: BusinessRule })
  async activateRule(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ): Promise<BusinessRule> {
    return this.businessRulesService.activateRule(id, userId);
  }

  @Post('rules/:id/pause')
  @ApiOperation({ summary: 'Pause business rule' })
  @ApiResponse({ status: 200, description: 'Rule paused', type: BusinessRule })
  async pauseRule(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ): Promise<BusinessRule> {
    return this.businessRulesService.pauseRule(id, userId);
  }

  @Post('rules/:id/deprecate')
  @ApiOperation({ summary: 'Deprecate business rule' })
  @ApiResponse({ status: 200, description: 'Rule deprecated', type: BusinessRule })
  async deprecateRule(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ): Promise<BusinessRule> {
    return this.businessRulesService.deprecateRule(id, userId);
  }

  @Post('rules/:id/execute')
  @ApiOperation({ summary: 'Execute business rule' })
  @ApiResponse({ status: 200, description: 'Execution result', type: BusinessRuleExecution })
  async executeRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExecuteRuleDto,
    @CurrentUser('sub') userId: string,
  ): Promise<BusinessRuleExecution> {
    return this.businessRulesService.executeRule(id, dto, userId);
  }

  @Post('rules/:id/test')
  @ApiOperation({ summary: 'Test business rule with test cases' })
  @ApiResponse({ status: 200, description: 'Test results' })
  async testRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { testCases: { inputData: Record<string, any>; expectedOutput: Record<string, any> }[] },
  ): Promise<any> {
    return this.businessRulesService.testRule(id, body.testCases);
  }

  @Get('rules/:id/executions')
  @ApiOperation({ summary: 'Get rule executions' })
  @ApiResponse({ status: 200, description: 'List of executions' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, type: String })
  async getExecutions(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Query('status') status?: string,
  ): Promise<{ data: BusinessRuleExecution[]; total: number }> {
    return this.businessRulesService.getExecutions(id, { page, limit, status });
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create rule template' })
  @ApiResponse({ status: 201, description: 'Template created', type: BusinessRuleTemplate })
  async createTemplate(
    @Body() dto: CreateTemplateDto,
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
  ): Promise<BusinessRuleTemplate> {
    return this.businessRulesService.createTemplate(dto, organizationId, userId);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List rule templates' })
  @ApiResponse({ status: 200, description: 'List of templates' })
  @ApiQuery({ name: 'category', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTemplates(
    @CurrentUser('organizationId') organizationId: string,
    @Query('category') category?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ data: BusinessRuleTemplate[]; total: number }> {
    return this.businessRulesService.listTemplates(organizationId, { category, page, limit });
  }

  @Post('rule-sets')
  @ApiOperation({ summary: 'Create rule set' })
  @ApiResponse({ status: 201, description: 'Rule set created', type: BusinessRuleSet })
  async createRuleSet(
    @Body() dto: CreateRuleSetDto,
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
  ): Promise<BusinessRuleSet> {
    return this.businessRulesService.createRuleSet(dto, organizationId, userId);
  }

  @Get('rule-sets')
  @ApiOperation({ summary: 'List rule sets' })
  @ApiResponse({ status: 200, description: 'List of rule sets' })
  @ApiQuery({ name: 'status', required: false, enum: BusinessRuleStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listRuleSets(
    @CurrentUser('organizationId') organizationId: string,
    @Query('status') status?: BusinessRuleStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ data: BusinessRuleSet[]; total: number }> {
    return this.businessRulesService.listRuleSets(organizationId, { status, page, limit });
  }

  @Post('rule-sets/:id/execute')
  @ApiOperation({ summary: 'Execute rule set' })
  @ApiResponse({ status: 200, description: 'Execution results', type: [BusinessRuleExecution] })
  async executeRuleSet(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExecuteRuleSetDto,
    @CurrentUser('sub') userId: string,
  ): Promise<BusinessRuleExecution[]> {
    return this.businessRulesService.executeRuleSet(id, dto, userId);
  }

  private groupBy<T>(array: T[], key: keyof T): Record<string, number> {
    return array.reduce((acc, item) => {
      const value = String(item[key]);
      acc[value] = (acc[value] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
  }
}