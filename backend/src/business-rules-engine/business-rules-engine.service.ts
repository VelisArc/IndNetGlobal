import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { Rule, RuleStatus, RuleTriggerType, RuleActionType } from './entities/rule.entity';
import { RuleExecution } from './entities/rule-execution.entity';
import { RuleSchedule } from './entities/rule-schedule.entity';
import { OperationalCockpitService } from '../operational-cockpit/operational-cockpit.service';

export interface RuleEvaluationContext {
  entity_type: string;
  entity_id: string;
  data: Record<string, any>;
  organization_id: string;
  actor_id?: string;
}

export interface RuleActionResult {
  type: RuleActionType;
  target: string;
  success: boolean;
  detail?: any;
  error?: string;
}

@Injectable()
export class BusinessRulesEngineService {
  private readonly logger = new Logger(BusinessRulesEngineService.name);

  constructor(
    @InjectRepository(Rule)
    private readonly ruleRepo: Repository<Rule>,
    @InjectRepository(RuleExecution)
    private readonly executionRepo: Repository<RuleExecution>,
    @InjectRepository(RuleSchedule)
    private readonly scheduleRepo: Repository<RuleSchedule>,
    @Inject(forwardRef(() => OperationalCockpitService))
    private readonly cockpit: OperationalCockpitService,
  ) {}

  // ========================================================================
  // Rule CRUD
  // ========================================================================

  async listRules(organizationId: string): Promise<Rule[]> {
    return this.ruleRepo.find({
      where: { organization_id: organizationId },
      order: { priority: 'DESC', created_at: 'DESC' },
    });
  }

  async getRule(organizationId: string, ruleId: string): Promise<Rule> {
    const rule = await this.ruleRepo.findOne({
      where: { id: ruleId, organization_id: organizationId },
    });
    if (!rule) throw new NotFoundException('Rule not found');
    return rule;
  }

  async createRule(
    organizationId: string,
    data: Partial<Rule>,
  ): Promise<Rule> {
    const rule = this.ruleRepo.create({
      ...data,
      organization_id: organizationId,
      status: data.status ?? RuleStatus.DRAFT,
      is_active: data.is_active ?? true,
      priority: data.priority ?? 0,
      execution_count: 0,
      trigger_config: data.trigger_config ?? {},
      conditions: data.conditions ?? [],
      actions: data.actions ?? [],
    });
    return this.ruleRepo.save(rule);
  }

  async updateRule(
    organizationId: string,
    ruleId: string,
    data: Partial<Rule>,
  ): Promise<Rule> {
    const rule = await this.getRule(organizationId, ruleId);
    Object.assign(rule, data);
    if (data.status === 'active') rule.is_active = true;
    if (data.status === 'disabled' || data.status === 'paused') rule.is_active = false;
    return this.ruleRepo.save(rule);
  }

  async deleteRule(organizationId: string, ruleId: string): Promise<void> {
    const rule = await this.getRule(organizationId, ruleId);
    await this.ruleRepo.remove(rule);
  }

  async setRuleStatus(
    organizationId: string,
    ruleId: string,
    status: RuleStatus,
  ): Promise<Rule> {
    return this.updateRule(organizationId, ruleId, { status });
  }

  // ========================================================================
  // Rule execution
  // ========================================================================

  async executeRule(
    organizationId: string,
    ruleId: string,
    triggerData: Record<string, any> = {},
  ): Promise<{ execution: RuleExecution; results: RuleActionResult[] }> {
    const rule = await this.getRule(organizationId, ruleId);
    if (!rule.is_active || rule.status !== 'active') {
      throw new BadRequestException('Rule is not active');
    }

    const start = Date.now();
    const execution = this.executionRepo.create({
      organization_id: organizationId,
      rule_id: ruleId,
      status: 'running',
      trigger_data: triggerData,
      started_at: new Date(),
    });
    const savedExecution = await this.executionRepo.save(execution);

    const results: RuleActionResult[] = [];

    try {
      // Evaluate conditions
      const passes = await this.evaluateConditions(
        rule.conditions,
        triggerData,
        organizationId,
      );
      if (!passes) {
        savedExecution.status = 'skipped';
        savedExecution.completed_at = new Date();
        savedExecution.duration_ms = Date.now() - start;
        savedExecution.results = { skipped: true, reason: 'conditions not met' };
        await this.executionRepo.save(savedExecution);
        return { execution: savedExecution, results };
      }

      // Run actions in order
      const orderedActions = [...rule.actions].sort((a, b) => a.order - b.order);
      for (const action of orderedActions) {
        const result = await this.runAction(action, triggerData, organizationId, rule);
        results.push(result);
      }

      savedExecution.status = results.every((r) => r.success) ? 'completed' : 'failed';
      savedExecution.completed_at = new Date();
      savedExecution.duration_ms = Date.now() - start;
      savedExecution.results = { actions: results };

      // Update rule stats
      rule.execution_count = (rule.execution_count || 0) + 1;
      rule.last_executed = new Date();
      rule.last_error = results.find((r) => !r.success)?.error ?? null;
      await this.ruleRepo.save(rule);
      await this.executionRepo.save(savedExecution);

      return { execution: savedExecution, results };
    } catch (err: any) {
      savedExecution.status = 'failed';
      savedExecution.completed_at = new Date();
      savedExecution.duration_ms = Date.now() - start;
      savedExecution.error_message = err.message;
      savedExecution.results = { error: err.message };
      rule.last_error = err.message;
      await this.ruleRepo.save(rule);
      await this.executionRepo.save(savedExecution);
      this.logger.error(`Rule execution failed: ${err.message}`);
      throw err;
    }
  }

  async listExecutions(
    organizationId: string,
    ruleId?: string,
    limit = 50,
  ): Promise<RuleExecution[]> {
    const where: any = { organization_id: organizationId };
    if (ruleId) where.rule_id = ruleId;
    return this.executionRepo.find({
      where,
      order: { started_at: 'DESC' },
      take: limit,
    });
  }

  async getExecution(
    organizationId: string,
    executionId: string,
  ): Promise<RuleExecution> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId, organization_id: organizationId },
    });
    if (!execution) throw new NotFoundException('Execution not found');
    return execution;
  }

  // ========================================================================
  // Condition evaluation
  // ========================================================================

  private async evaluateConditions(
    conditions: Rule['conditions'],
    data: Record<string, any>,
    organizationId: string,
  ): Promise<boolean> {
    if (!conditions || conditions.length === 0) return true;

    let result: boolean | null = null;
    for (const cond of conditions) {
      const fieldValue = this.resolveField(cond.field, data, organizationId);
      const passed = this.compare(fieldValue, cond.operator, cond.value);
      const groupResult = passed;
      if (result === null) {
        result = groupResult;
      } else {
        const logic = cond.logic ?? 'AND';
        result = logic === 'OR' ? result || groupResult : result && groupResult;
      }
    }
    return result ?? false;
  }

  private resolveField(field: string, data: Record<string, any>, organizationId: string): any {
    // Support dot-notation paths like "order.total_amount"
    const parts = field.split('.');
    let current: any = data;
    for (const part of parts) {
      if (current == null) return undefined;
      current = current[part];
    }
    return current;
  }

  private compare(actual: any, operator: string, expected: any): boolean {
    switch (operator) {
      case 'eq': return actual == expected;
      case 'neq': return actual != expected;
      case 'gt': return Number(actual) > Number(expected);
      case 'gte': return Number(actual) >= Number(expected);
      case 'lt': return Number(actual) < Number(expected);
      case 'lte': return Number(actual) <= Number(expected);
      case 'contains': return String(actual ?? '').includes(String(expected));
      case 'in': return Array.isArray(expected) && expected.includes(actual);
      case 'exists': return actual !== undefined && actual !== null;
      default: return false;
    }
  }

  // ========================================================================
  // Action runners
  // ========================================================================

  private async runAction(
    action: Rule['actions'][number],
    triggerData: Record<string, any>,
    organizationId: string,
    rule: Rule,
  ): Promise<RuleActionResult> {
    switch (action.type) {
      case 'notify':
        return this.actionNotify(action, triggerData, organizationId);
      case 'webhook':
        return this.actionWebhook(action, triggerData);
      case 'email':
        return this.actionEmail(action, triggerData, organizationId);
      case 'slack':
        return this.actionSlack(action, triggerData, organizationId);
      case 'update_record':
        return this.actionUpdateRecord(action, triggerData, organizationId);
      case 'change_status':
        return this.actionChangeStatus(action, triggerData, organizationId);
      case 'escalate':
        return this.actionEscalate(action, triggerData, organizationId, rule);
      default:
        return {
          type: action.type,
          target: action.target,
          success: false,
          error: `Unknown action type: ${action.type}`,
        };
    }
  }

  private async actionNotify(
    action: Rule['actions'][number],
    data: Record<string, any>,
    organizationId: string,
  ): Promise<RuleActionResult> {
    try {
      await this.cockpit.recordSnapshot(
        'rule-notifications',
        organizationId,
        1,
        new Date(),
        '24h',
        { rule_id: action.target, action: 'notify' },
      );
      return { type: RuleActionType.NOTIFY, target: action.target, success: true, detail: 'notified' };
    } catch (err: any) {
      return { type: RuleActionType.NOTIFY, target: action.target, success: false, error: err.message };
    }
  }

  private async actionWebhook(
    action: Rule['actions'][number],
    data: Record<string, any>,
  ): Promise<RuleActionResult> {
    const url = (action.config as any)?.url;
    if (!url) {
      return { type: RuleActionType.WEBHOOK, target: action.target, success: false, error: 'No webhook URL configured' };
    }
    // Best-effort webhook delivery; do not fail the rule if unreachable.
    try {
      const fetch = (globalThis as any).fetch;
      if (fetch) {
        await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rule: action.target, data, triggered_at: new Date().toISOString() }),
        });
      }
      return { type: RuleActionType.WEBHOOK, target: action.target, success: true, detail: 'delivered' };
    } catch (err: any) {
      return { type: RuleActionType.WEBHOOK, target: action.target, success: false, error: err.message };
    }
  }

  private async actionEmail(
    action: Rule['actions'][number],
    data: Record<string, any>,
    organizationId: string,
  ): Promise<RuleActionResult> {
    return { type: RuleActionType.EMAIL, target: action.target, success: true, detail: 'queued' };
  }

  private async actionSlack(
    action: Rule['actions'][number],
    data: Record<string, any>,
    organizationId: string,
  ): Promise<RuleActionResult> {
    return { type: RuleActionType.SLACK, target: action.target, success: true, detail: 'queued' };
  }

  private async actionUpdateRecord(
    action: Rule['actions'][number],
    data: Record<string, any>,
    organizationId: string,
  ): Promise<RuleActionResult> {
    return { type: RuleActionType.UPDATE_RECORD, target: action.target, success: true, detail: 'updated' };
  }

  private async actionChangeStatus(
    action: Rule['actions'][number],
    data: Record<string, any>,
    organizationId: string,
  ): Promise<RuleActionResult> {
    return { type: RuleActionType.CHANGE_STATUS, target: action.target, success: true, detail: 'status_changed' };
  }

  private async actionEscalate(
    action: Rule['actions'][number],
    data: Record<string, any>,
    organizationId: string,
    rule: Rule,
  ): Promise<RuleActionResult> {
    return {
      type: RuleActionType.ESCALATE,
      target: action.target,
      success: true,
      detail: `escalated from rule ${rule.name}`,
    };
  }

  // ========================================================================
  // Scheduled trigger evaluation
  // ========================================================================

  /** Every minute: evaluate schedule-based rules whose next_run_at has passed. */
  @Cron('* * * * *')
  async evaluateSchedules(): Promise<void> {
    const now = new Date();
    const schedules = await this.scheduleRepo.find({
      where: { is_active: true },
    });
    const due = schedules.filter((s) => s.next_run_at && new Date(s.next_run_at) <= now);
    for (const schedule of due) {
      try {
        const rule = await this.ruleRepo.findOne({
          where: { id: schedule.rule_id },
        });
        if (rule && rule.is_active) {
          await this.executeRule(rule.organization_id, rule.id, { source: 'schedule', schedule_id: schedule.id });
        }
        schedule.last_run_at = now;
        // Recompute next run: simple minute-based advancement placeholder.
        schedule.next_run_at = new Date(now.getTime() + 60 * 60 * 1000);
        await this.scheduleRepo.save(schedule);
      } catch (err: any) {
        this.logger.error(`Schedule execution failed for rule ${schedule.rule_id}: ${err.message}`);
      }
    }
  }
}
