import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Like } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { BusinessRule, BusinessRuleExecution, BusinessRuleTemplate, BusinessRuleSet } from '../entities/business-rule.entity';
import {
  BusinessRuleType,
  BusinessRuleStatus,
  BusinessRuleLanguage,
  BusinessRuleTrigger,
} from '../entities/business-rule.entity';
import { Organization } from '../../iam/entities/organization.entity';
import {
  CreateBusinessRuleDto,
  UpdateBusinessRuleDto,
  BusinessRuleFilterDto,
  ExecuteRuleDto,
  ExecuteRuleSetDto,
  CreateRuleSetDto,
  CreateTemplateDto,
} from '../dto/business-rule.dto';

interface CompiledRule {
  ast: RuleAST;
  parameters: Map<string, RuleParameter>;
  conditions: CompiledCondition[];
  actions: CompiledAction[];
  elseActions: CompiledAction[];
}

interface RuleAST {
  type: string;
  body: ASTNode[];
}

interface ASTNode {
  type: string;
  [key: string]: any;
}

interface RuleParameter {
  name: string;
  type: string;
  required: boolean;
  defaultValue?: any;
  validation?: Record<string, any>;
}

interface CompiledCondition {
  field: string;
  operator: string;
  value: any;
  evaluator: (data: Record<string, any>) => boolean;
}

interface CompiledAction {
  type: string;
  config: Record<string, any>;
  executor: (data: Record<string, any>, context: Record<string, any>) => Promise<any>;
}

@Injectable()
export class BusinessRulesService {
  private readonly logger = new Logger(BusinessRulesService.name);
  private compiledRulesCache: Map<string, CompiledRule> = new Map();

  constructor(
    @InjectRepository(BusinessRule)
    private readonly ruleRepository: Repository<BusinessRule>,
    @InjectRepository(BusinessRuleExecution)
    private readonly executionRepository: Repository<BusinessRuleExecution>,
    @InjectRepository(BusinessRuleTemplate)
    private readonly templateRepository: Repository<BusinessRuleTemplate>,
    @InjectRepository(BusinessRuleSet)
    private readonly ruleSetRepository: Repository<BusinessRuleSet>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createRule(
    dto: CreateBusinessRuleDto,
    organizationId: string,
    userId: string,
  ): Promise<BusinessRule> {
    const existing = await this.ruleRepository.findOne({
      where: { organizationId, code: dto.code },
    });

    if (existing) {
      throw new ConflictException(`Rule with code ${dto.code} already exists`);
    }

    const compiled = await this.compileNaturalLanguage(dto.naturalLanguageDescription, dto);

    const rule = this.ruleRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
      status: BusinessRuleStatus.DRAFT,
      generatedCode: compiled.generatedCode,
      compiledAST: compiled.ast,
      parameters: compiled.parameters,
      conditions: compiled.conditions,
      actions: compiled.actions,
      elseActions: compiled.elseActions || [],
    });

    const saved = await this.ruleRepository.save(rule);

    this.compiledRulesCache.set(saved.id, compiled.compiled);

    this.eventEmitter.emit('business-rule.created', {
      ruleId: saved.id,
      organizationId,
      ruleType: saved.ruleType,
    });

    return saved;
  }

  async createRuleFromTemplate(
    templateId: string,
    parameters: Record<string, any>,
    organizationId: string,
    userId: string,
  ): Promise<BusinessRule> {
    const template = await this.templateRepository.findOne({
      where: { id: templateId, organizationId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    const naturalLanguage = this.fillTemplate(template.naturalLanguagePattern, parameters);

    const dto: CreateBusinessRuleDto = {
      name: `${template.name} - ${new Date().toISOString().split('T')[0]}`,
      code: `${template.category.toUpperCase()}_${Date.now()}`,
      description: `Generated from template: ${template.name}`,
      ruleType: BusinessRuleType.VALIDATION,
      language: BusinessRuleLanguage.NATURAL,
      naturalLanguageDescription: naturalLanguage,
      parameters: template.parameterSchema ? Object.entries(template.parameterSchema).map(([name, schema]) => ({
        name,
        ...schema,
        defaultValue: parameters[name],
      })) : [],
      templateId: template.id,
      isTemplate: false,
    };

    const rule = await this.createRule(dto, organizationId, userId);

    template.usageCount++;
    await this.templateRepository.save(template);

    return rule;
  }

  async compileRule(ruleId: string, userId: string): Promise<BusinessRule> {
    const rule = await this.ruleRepository.findOne({ where: { id: ruleId } });

    if (!rule) {
      throw new NotFoundException('Rule not found');
    }

    try {
      const compiled = await this.compileNaturalLanguage(rule.naturalLanguageDescription, rule);

      rule.generatedCode = compiled.generatedCode;
      rule.compiledAST = compiled.ast;
      rule.parameters = compiled.parameters;
      rule.conditions = compiled.conditions;
      rule.actions = compiled.actions;
      rule.elseActions = compiled.elseActions || [];
      rule.updatedBy = userId;
      rule.status = BusinessRuleStatus.DRAFT;

      const saved = await this.ruleRepository.save(rule);

      this.compiledRulesCache.set(saved.id, compiled.compiled);

      this.eventEmitter.emit('business-rule.compiled', {
        ruleId: saved.id,
      });

      return saved;
    } catch (error) {
      this.logger.error(`Rule compilation failed: ${ruleId}`, error);
      throw new BadRequestException(`Compilation failed: ${error.message}`);
    }
  }

  async activateRule(ruleId: string, userId: string): Promise<BusinessRule> {
    const rule = await this.ruleRepository.findOne({ where: { id: ruleId } });

    if (!rule) {
      throw new NotFoundException('Rule not found');
    }

    if (rule.status === BusinessRuleStatus.DRAFT) {
      await this.compileRule(ruleId, userId);
    }

    rule.status = BusinessRuleStatus.ACTIVE;
    rule.updatedBy = userId;

    return this.ruleRepository.save(rule);
  }

  async pauseRule(ruleId: string, userId: string): Promise<BusinessRule> {
    const rule = await this.ruleRepository.findOne({ where: { id: ruleId } });

    if (!rule) {
      throw new NotFoundException('Rule not found');
    }

    rule.status = BusinessRuleStatus.PAUSED;
    rule.updatedBy = userId;
    this.compiledRulesCache.delete(ruleId);

    return this.ruleRepository.save(rule);
  }

  async deprecateRule(ruleId: string, userId: string): Promise<BusinessRule> {
    const rule = await this.ruleRepository.findOne({ where: { id: ruleId } });

    if (!rule) {
      throw new NotFoundException('Rule not found');
    }

    rule.status = BusinessRuleStatus.DEPRECATED;
    rule.updatedBy = userId;
    this.compiledRulesCache.delete(ruleId);

    return this.ruleRepository.save(rule);
  }

  async getRule(ruleId: string): Promise<BusinessRule> {
    const rule = await this.ruleRepository.findOne({
      where: { id: ruleId },
      relations: ['organization'],
    });

    if (!rule) {
      throw new NotFoundException('Rule not found');
    }

    return rule;
  }

  async listRules(
    organizationId: string,
    filters: BusinessRuleFilterDto = {},
  ): Promise<{ data: BusinessRule[]; total: number }> {
    const { status, ruleType, scope, scopeRef, search, tags, isTemplate, page = 1, limit = 20 } = filters;

    const query = this.ruleRepository
      .createQueryBuilder('rule')
      .where('rule.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('rule.organization', 'org')
      .orderBy('rule.createdAt', 'DESC');

    if (status) {
      query.andWhere('rule.status = :status', { status });
    }

    if (ruleType) {
      query.andWhere('rule.ruleType = :ruleType', { ruleType });
    }

    if (scope) {
      query.andWhere('rule.scope = :scope', { scope });
    }

    if (scopeRef) {
      query.andWhere('rule.scopeRef = :scopeRef', { scopeRef });
    }

    if (search) {
      query.andWhere('(rule.name ILIKE :search OR rule.code ILIKE :search OR rule.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    if (tags && tags.length > 0) {
      query.andWhere('rule.tags && :tags', { tags });
    }

    if (isTemplate !== undefined) {
      query.andWhere('rule.isTemplate = :isTemplate', { isTemplate });
    }

    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateRule(
    ruleId: string,
    dto: UpdateBusinessRuleDto,
    userId: string,
  ): Promise<BusinessRule> {
    const rule = await this.getRule(ruleId);

    if (rule.status === BusinessRuleStatus.ACTIVE) {
      throw new BadRequestException('Cannot modify active rule. Pause first.');
    }

    Object.assign(rule, dto, { updatedBy: userId });

    if (dto.naturalLanguageDescription || dto.parameters || dto.conditions || dto.actions || dto.elseActions) {
      rule.status = BusinessRuleStatus.DRAFT;
      this.compiledRulesCache.delete(ruleId);
    }

    return this.ruleRepository.save(rule);
  }

  async deleteRule(ruleId: string): Promise<void> {
    const rule = await this.getRule(ruleId);

    if (rule.status === BusinessRuleStatus.ACTIVE) {
      throw new BadRequestException('Cannot delete active rule. Deprecate first.');
    }

    this.compiledRulesCache.delete(ruleId);
    await this.ruleRepository.remove(rule);
  }

  async executeRule(
    ruleId: string,
    dto: ExecuteRuleDto,
    userId: string,
  ): Promise<BusinessRuleExecution> {
    const rule = await this.getRule(ruleId);

    if (rule.status !== BusinessRuleStatus.ACTIVE) {
      throw new BadRequestException(`Rule is not active (status: ${rule.status})`);
    }

    const compiled = this.compiledRulesCache.get(ruleId) || (await this.compileAndCache(rule));

    const startTime = Date.now();
    const execution: Partial<BusinessRuleExecution> = {
      ruleId,
      organizationId: rule.organizationId,
      correlationId: dto.correlationId,
      trigger: dto.trigger,
      inputData: dto.inputData,
      contextData: dto.contextData,
      executedAt: new Date(),
      executedBy: userId,
    };

    try {
      const context = { ...dto.contextData, ...dto.inputData };
      const matchedConditions: Record<string, any>[] = [];
      const executedActions: Record<string, any>[] = [];
      const skippedActions: Record<string, any>[] = [];

      for (const condition of compiled.conditions) {
        const result = condition.evaluator(context);
        matchedConditions.push({
          field: condition.field,
          operator: condition.operator,
          value: condition.value,
          matched: result,
        });

        if (!result && rule.stopOnMatch) {
          execution.status = 'skipped';
          execution.matchedConditions = matchedConditions;
          execution.executedActions = executedActions;
          execution.executionTimeMs = Date.now() - startTime;
          break;
        }
      }

      if (execution.status !== 'skipped') {
        for (const action of compiled.actions) {
          try {
            const result = await action.executor(context, dto.contextData || {});
            executedActions.push({
              type: action.type,
              config: action.config,
              result,
              success: true,
            });
            Object.assign(context, result);
          } catch (error) {
            executedActions.push({
              type: action.type,
              config: action.config,
              error: error.message,
              success: false,
            });

            if (action.config.stopOnError) {
              throw error;
            }
          }
        }

        execution.status = executedActions.some((a) => !a.success) ? 'partial' : 'success';
        execution.outputData = context;
        execution.matchedConditions = matchedConditions;
        execution.executedActions = executedActions;
      }

      execution.executionTimeMs = Date.now() - startTime;

      rule.executionCount++;
      rule.lastExecutedAt = new Date();
      if (execution.status === 'success') {
        rule.successCount++;
      } else {
        rule.errorCount++;
        rule.lastErrorAt = new Date();
        rule.lastError = executedActions.find((a) => !a.success)?.error;
      }
      rule.avgExecutionTimeMs =
        (rule.avgExecutionTimeMs * (rule.executionCount - 1) + execution.executionTimeMs) /
        rule.executionCount;

      await this.ruleRepository.save(rule);

      const saved = await this.executionRepository.save(execution as BusinessRuleExecution);

      this.eventEmitter.emit('business-rule.executed', {
        ruleId,
        executionId: saved.id,
        status: execution.status,
        executionTimeMs: execution.executionTimeMs,
      });

      return saved;
    } catch (error) {
      execution.status = 'error';
      execution.errorMessage = error.message;
      execution.executionTimeMs = Date.now() - startTime;

      rule.executionCount++;
      rule.errorCount++;
      rule.lastErrorAt = new Date();
      rule.lastError = error.message;
      rule.avgExecutionTimeMs =
        (rule.avgExecutionTimeMs * (rule.executionCount - 1) + execution.executionTimeMs) /
        rule.executionCount;

      await this.ruleRepository.save(rule);

      const saved = await this.executionRepository.save(execution as BusinessRuleExecution);

      this.eventEmitter.emit('business-rule.execution-error', {
        ruleId,
        executionId: saved.id,
        error: error.message,
      });

      return saved;
    }
  }

  async executeRuleSet(
    ruleSetId: string,
    dto: ExecuteRuleSetDto,
    userId: string,
  ): Promise<BusinessRuleExecution[]> {
    const ruleSet = await this.ruleSetRepository.findOne({
      where: { id: ruleSetId },
    });

    if (!ruleSet) {
      throw new NotFoundException('Rule set not found');
    }

    if (ruleSet.status !== BusinessRuleStatus.ACTIVE) {
      throw new BadRequestException('Rule set is not active');
    }

    const results: BusinessRuleExecution[] = [];
    const context = { ...dto.contextData, ...dto.inputData };

    for (const ruleId of ruleSet.ruleIds) {
      const result = await this.executeRule(ruleId, {
        inputData: context,
        contextData: dto.contextData,
        correlationId: dto.correlationId,
        trigger: dto.trigger,
      }, userId);

      results.push(result);

      if (result.outputData) {
        Object.assign(context, result.outputData);
      }

      if (dto.stopOnFirstMatch && result.status === 'success') {
        break;
      }
    }

    return results;
  }

  async testRule(
    ruleId: string,
    testCases: { inputData: Record<string, any>; expectedOutput: Record<string, any> }[],
  ): Promise<any> {
    const rule = await this.getRule(ruleId);
    const compiled = this.compiledRulesCache.get(ruleId) || (await this.compileAndCache(rule));

    const results = [];

    for (const testCase of testCases) {
      const execution = await this.executeRule(ruleId, {
        inputData: testCase.inputData,
      }, 'test');

      const passed = this.compareOutputs(execution.outputData || {}, testCase.expectedOutput);

      results.push({
        input: testCase.inputData,
        expected: testCase.expectedOutput,
        actual: execution.outputData,
        passed,
        executionTimeMs: execution.executionTimeMs,
        status: execution.status,
      });
    }

    const passedCount = results.filter((r) => r.passed).length;

    rule.testCases = testCases;
    rule.testResults = {
      total: testCases.length,
      passed: passedCount,
      failed: testCases.length - passedCount,
      passRate: (passedCount / testCases.length) * 100,
      results,
      testedAt: new Date(),
    };

    await this.ruleRepository.save(rule);

    return rule.testResults;
  }

  async getExecutions(
    ruleId: string,
    options: { page?: number; limit?: number; status?: string } = {},
  ): Promise<{ data: BusinessRuleExecution[]; total: number }> {
    const { page = 1, limit = 50, status } = options;

    const query = this.executionRepository
      .createQueryBuilder('exec')
      .where('exec.ruleId = :ruleId', { ruleId })
      .orderBy('exec.executedAt', 'DESC');

    if (status) {
      query.andWhere('exec.status = :status', { status });
    }

    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async getRuleStats(ruleId: string): Promise<any> {
    const rule = await this.getRule(ruleId);

    const executions = await this.executionRepository
      .createQueryBuilder('exec')
      .where('exec.ruleId = :ruleId', { ruleId })
      .select('exec.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('AVG(exec.executionTimeMs)', 'avgTime')
      .groupBy('exec.status')
      .getRawMany();

    const recentErrors = await this.executionRepository.find({
      where: { ruleId, status: 'error' },
      order: { executedAt: 'DESC' },
      take: 10,
    });

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      status: rule.status,
      executionCount: rule.executionCount,
      successCount: rule.successCount,
      errorCount: rule.errorCount,
      successRate: rule.executionCount > 0 ? (rule.successCount / rule.executionCount) * 100 : 0,
      avgExecutionTimeMs: rule.avgExecutionTimeMs,
      lastExecutedAt: rule.lastExecutedAt,
      lastErrorAt: rule.lastErrorAt,
      lastError: rule.lastError,
      executionsByStatus: executions,
      recentErrors: recentErrors.map((e) => ({
        id: e.id,
        errorMessage: e.errorMessage,
        executedAt: e.executedAt,
      })),
      testResults: rule.testResults,
    };
  }

  async createTemplate(
    dto: CreateTemplateDto,
    organizationId: string,
    userId: string,
  ): Promise<BusinessRuleTemplate> {
    const template = this.templateRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
    });

    return this.templateRepository.save(template);
  }

  async listTemplates(
    organizationId: string,
    options: { category?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: BusinessRuleTemplate[]; total: number }> {
    const { category, page = 1, limit = 20 } = options;

    const query = this.templateRepository
      .createQueryBuilder('template')
      .where('template.organizationId = :organizationId', { organizationId })
      .andWhere('template.isActive = true')
      .orderBy('template.usageCount', 'DESC');

    if (category) {
      query.andWhere('template.category = :category', { category });
    }

    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async createRuleSet(
    dto: CreateRuleSetDto,
    organizationId: string,
    userId: string,
  ): Promise<BusinessRuleSet> {
    const rules = await this.ruleRepository.findBy({
      id: In(dto.ruleIds),
      organizationId,
    });

    if (rules.length !== dto.ruleIds.length) {
      throw new NotFoundException('One or more rules not found');
    }

    const ruleSet = this.ruleSetRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
    });

    return this.ruleSetRepository.save(ruleSet);
  }

  async listRuleSets(
    organizationId: string,
    options: { status?: BusinessRuleStatus; page?: number; limit?: number } = {},
  ): Promise<{ data: BusinessRuleSet[]; total: number }> {
    const { status, page = 1, limit = 20 } = options;

    const query = this.ruleSetRepository
      .createQueryBuilder('set')
      .where('set.organizationId = :organizationId', { organizationId })
      .orderBy('set.createdAt', 'DESC');

    if (status) {
      query.andWhere('set.status = :status', { status });
    }

    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  private async compileNaturalLanguage(
    description: string,
    dto: Partial<CreateBusinessRuleDto> | BusinessRule,
  ): Promise<{
    generatedCode: string;
    ast: RuleAST;
    parameters: Record<string, any>;
    conditions: Record<string, any>[];
    actions: Record<string, any>[];
    elseActions: Record<string, any>[];
    compiled: CompiledRule;
  }> {
    const intent = this.extractIntent(description);
    const entities = this.extractEntities(description);

    const conditionsInput = Array.isArray(dto.conditions)
      ? dto.conditions
      : dto.conditions
      ? [dto.conditions]
      : [];
    const actionsInput = Array.isArray(dto.actions)
      ? dto.actions
      : dto.actions
      ? [dto.actions]
      : [];
    const elseActionsInput = Array.isArray(dto.elseActions)
      ? dto.elseActions
      : dto.elseActions
      ? [dto.elseActions]
      : [];
    const paramsInput = Array.isArray(dto.parameters)
      ? dto.parameters
      : dto.parameters
      ? [dto.parameters]
      : [];

    const ast: RuleAST = {
      type: 'rule',
      body: [
        {
          type: 'condition_block',
          conditions: this.buildConditions(intent, entities, conditionsInput),
        },
        {
          type: 'action_block',
          actions: this.buildActions(intent, entities, actionsInput),
        },
        {
          type: 'else_block',
          actions: this.buildActions(intent, entities, elseActionsInput, true),
        },
      ],
    };

    const parameters = this.buildParameters(paramsInput);
    const compiled = this.compileAST(ast, parameters);

    return {
      generatedCode: this.generateCode(ast, dto.ruleType),
      ast,
      parameters,
      conditions: dto.conditions || [],
      actions: dto.actions || [],
      elseActions: dto.elseActions || [],
      compiled,
    };
  }

  private extractIntent(description: string): string {
    const intents = [
      { pattern: /validate|check|verify|ensure/, intent: 'validation' },
      { pattern: /calculate|compute|determine/, intent: 'calculation' },
      { pattern: /route|direct|send|forward/, intent: 'routing' },
      { pattern: /approve|authorize|accept/, intent: 'approval' },
      { pattern: /reject|deny|decline/, intent: 'rejection' },
      { pattern: /notify|alert|inform/, intent: 'notification' },
      { pattern: /transform|convert|map/, intent: 'transformation' },
      { pattern: /price|cost|discount/, intent: 'pricing' },
      { pattern: /allocate|assign|distribute/, intent: 'allocation' },
      { pattern: /schedule|plan|timeline/, intent: 'scheduling' },
    ];

    for (const { pattern, intent } of intents) {
      if (pattern.test(description.toLowerCase())) {
        return intent;
      }
    }

    return 'custom';
  }

  private extractEntities(description: string): string[] {
    const entities: string[] = [];
    const patterns = [
      /\b(amount|total|price|cost|quantity|count)\b/gi,
      /\b(customer|user|client|supplier|vendor)\b/gi,
      /\b(order|purchase|request|invoice|payment)\b/gi,
      /\b(date|time|deadline|due|schedule)\b/gi,
      /\b(status|state|stage|phase)\b/gi,
      /\b(category|type|class|group)\b/gi,
    ];

    for (const pattern of patterns) {
      const matches = description.match(pattern);
      if (matches) {
        entities.push(...matches.map((m) => m.toLowerCase()));
      }
    }

    return [...new Set(entities)];
  }

  private buildConditions(
    intent: string,
    entities: string[],
    existingConditions?: Record<string, any>[],
  ): ASTNode[] {
    const conditions: ASTNode[] = [];

    if (existingConditions) {
      for (const cond of existingConditions) {
        conditions.push({
          type: 'condition',
          field: cond.field,
          operator: cond.operator,
          value: cond.value,
        });
      }
    }

    return conditions;
  }

  private buildActions(
    intent: string,
    entities: string[],
    existingActions?: Record<string, any>[],
    isElse = false,
  ): ASTNode[] {
    const actions: ASTNode[] = [];

    if (existingActions) {
      for (const action of existingActions) {
        actions.push({
          type: 'action',
          actionType: action.type,
          config: action.config,
        });
      }
    }

    return actions;
  }

  private buildParameters(params?: Record<string, any>[] | Record<string, any>): Record<string, any> {
    const result: Record<string, any> = {};

    if (!params) {
      return result;
    }

    if (!Array.isArray(params)) {
      return { ...params };
    }

    for (const param of params) {
      result[param.name] = {
        type: param.type,
        required: param.required ?? true,
        defaultValue: param.defaultValue,
        validation: param.validation,
      };
    }

    return result;
  }

  private compileAST(ast: RuleAST, parameters: Record<string, any>): CompiledRule {
    const compiledConditions: CompiledCondition[] = [];
    const compiledActions: CompiledAction[] = [];

    for (const node of ast.body) {
      if (node.type === 'condition_block') {
        for (const cond of node.conditions) {
          compiledConditions.push(this.compileCondition(cond));
        }
      } else if (node.type === 'action_block' || node.type === 'else_block') {
        for (const action of node.actions) {
          compiledActions.push(this.compileAction(action));
        }
      }
    }

    return {
      ast,
      parameters: new Map(Object.entries(parameters).map(([k, v]) => [k, v as RuleParameter])),
      conditions: compiledConditions,
      actions: compiledActions,
      elseActions: [],
    };
  }

  private compileCondition(cond: ASTNode): CompiledCondition {
    const evaluator = this.createConditionEvaluator(cond.field, cond.operator, cond.value);
    return {
      field: cond.field,
      operator: cond.operator,
      value: cond.value,
      evaluator,
    };
  }

  private createConditionEvaluator(
    field: string,
    operator: string,
    value: any,
  ): (data: Record<string, any>) => boolean {
    return (data: Record<string, any>) => {
      const fieldValue = this.getNestedValue(data, field);

      switch (operator) {
        case 'eq':
          return fieldValue === value;
        case 'neq':
          return fieldValue !== value;
        case 'gt':
          return fieldValue > value;
        case 'gte':
          return fieldValue >= value;
        case 'lt':
          return fieldValue < value;
        case 'lte':
          return fieldValue <= value;
        case 'in':
          return Array.isArray(value) && value.includes(fieldValue);
        case 'nin':
          return Array.isArray(value) && !value.includes(fieldValue);
        case 'contains':
          return String(fieldValue).includes(String(value));
        case 'regex':
          return new RegExp(value).test(String(fieldValue));
        case 'exists':
          return fieldValue !== undefined && fieldValue !== null;
        case 'between':
          return Array.isArray(value) && fieldValue >= value[0] && fieldValue <= value[1];
        default:
          return true;
      }
    };
  }

  private compileAction(action: ASTNode): CompiledAction {
    const executor = this.createActionExecutor(action.actionType, action.config);
    return {
      type: action.actionType,
      config: action.config,
      executor,
    };
  }

  private createActionExecutor(
    type: string,
    config: Record<string, any>,
  ): (data: Record<string, any>, context: Record<string, any>) => Promise<any> {
    switch (type) {
      case 'set_field':
        return async (data) => {
          const result = { ...data };
          for (const [key, value] of Object.entries<any>(config.fields || {})) {
            this.setNestedValue(result, key, this.evaluateExpression(value, data));
          }
          return result;
        };
      case 'calculate':
        return async (data) => {
          const result = { ...data };
          for (const [key, expression] of Object.entries<any>(config.expressions || {})) {
            this.setNestedValue(result, key, this.evaluateExpression(expression, data));
          }
          return result;
        };
      case 'validate':
        return async (data) => {
          const errors: string[] = [];
          for (const validation of config.validations || []) {
            if (!this.createConditionEvaluator(validation.field, validation.operator, validation.value)(data)) {
              errors.push(validation.message || `Validation failed for ${validation.field}`);
            }
          }
          if (errors.length > 0) {
            throw new Error(errors.join('; '));
          }
          return { validationPassed: true };
        };
      case 'notify':
        return async () => ({ notified: true, config });
      case 'route':
        return async () => ({ routed: true, target: config.target });
      case 'approve':
        return async () => ({ approved: true });
      case 'reject':
        return async () => {
          throw new Error(config.reason || 'Rejected by business rule');
        };
      case 'call_api':
        return async () => ({ apiCalled: true, endpoint: config.endpoint });
      case 'execute_workflow':
        return async () => ({ workflowTriggered: true, workflowId: config.workflowId });
      case 'log':
        return async () => ({ logged: true, message: config.message });
      default:
        return async () => ({ customAction: type, config });
    }
  }

  private evaluateExpression(expression: string, data: Record<string, any>): any {
    try {
      const func = new Function('data', `with(data) { return ${expression}; }`);
      return func(data);
    } catch {
      return expression;
    }
  }

  private getNestedValue(obj: Record<string, any>, path: string): any {
    return path.split('.').reduce((o, p) => o?.[p], obj);
  }

  private setNestedValue(obj: Record<string, any>, path: string, value: any): void {
    const parts = path.split('.');
    let current = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!current[parts[i]]) current[parts[i]] = {};
      current = current[parts[i]];
    }
    current[parts[parts.length - 1]] = value;
  }

  private fillTemplate(template: string, parameters: Record<string, any>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => parameters[key] || match);
  }

  private generateCode(ast: RuleAST, ruleType?: BusinessRuleType): string {
    let code = `// Generated Business Rule\n`;
    code += `// Type: ${ruleType || 'custom'}\n\n`;
    code += `function rule(input, context) {\n`;

    for (const node of ast.body) {
      if (node.type === 'condition_block') {
        code += `  // Conditions\n`;
        for (const cond of node.conditions) {
          code += `  if (!${this.conditionToCode(cond)}) return { skipped: true };\n`;
        }
      } else if (node.type === 'action_block') {
        code += `  // Actions\n`;
        for (const action of node.actions) {
          code += `  ${this.actionToCode(action)};\n`;
        }
      }
    }

    code += `  return input;\n`;
    code += `}\n`;

    return code;
  }

  private conditionToCode(cond: ASTNode): string {
    const field = `input.${cond.field}`;
    switch (cond.operator) {
      case 'eq':
        return `${field} === ${JSON.stringify(cond.value)}`;
      case 'neq':
        return `${field} !== ${JSON.stringify(cond.value)}`;
      case 'gt':
        return `${field} > ${cond.value}`;
      case 'gte':
        return `${field} >= ${cond.value}`;
      case 'lt':
        return `${field} < ${cond.value}`;
      case 'lte':
        return `${field} <= ${cond.value}`;
      case 'in':
        return `${JSON.stringify(cond.value)}.includes(${field})`;
      case 'contains':
        return `${field}.includes(${JSON.stringify(cond.value)})`;
      default:
        return `true`;
    }
  }

  private actionToCode(action: ASTNode): string {
    switch (action.actionType) {
      case 'set_field':
        return Object.entries(action.config.fields || {})
          .map(([k, v]) => `input.${k} = ${this.expressionToCode(v)}`)
          .join('; ');
      case 'calculate':
        return Object.entries(action.config.expressions || {})
          .map(([k, v]) => `input.${k} = ${this.expressionToCode(v)}`)
          .join('; ');
      default:
        return `// ${action.actionType}`;
    }
  }

  private expressionToCode(expr: any): string {
    if (typeof expr === 'string') {
      return expr;
    }
    return JSON.stringify(expr);
  }

  private compareOutputs(actual: Record<string, any>, expected: Record<string, any>): boolean {
    for (const key of Object.keys(expected)) {
      if (actual[key] !== expected[key]) {
        return false;
      }
    }
    return true;
  }

  private async compileAndCache(rule: BusinessRule): Promise<CompiledRule> {
    const compiled = await this.compileNaturalLanguage(rule.naturalLanguageDescription, rule);
    this.compiledRulesCache.set(rule.id, compiled.compiled);
    return compiled.compiled;
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldExecutions(): Promise<void> {
    const cutoffDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

    await this.executionRepository
      .createQueryBuilder()
      .delete()
      .where('executedAt < :cutoffDate', { cutoffDate })
      .execute();

    this.logger.log('Cleaned up old business rule executions');
  }
}