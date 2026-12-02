import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Role } from '../auth/dto/login.dto';
import { User } from '../iam/entities/user.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { QualityNcr } from '../quality/entities/quality-ncr.entity';
import { SourcingBid } from '../sourcing/entities/sourcing-bid.entity';
import { SourcingRfx } from '../sourcing/entities/sourcing-rfx.entity';
import { OperationsService } from '../operations/operations.service';
import { NotificationService } from '../notifications/services/notification.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DomainEventsService, DomainEvent } from '../events/domain-events.service';
import {
  AutomationsServiceActor,
} from './automation.types';
import {
  evaluateConditions,
  normalizeRuleDefinition,
  renderTemplate,
} from './automation-conditions.util';
import {
  AUTOMATION_RULE_TEMPLATES,
  AUTOMATION_TRIGGER_EVENTS,
  AutomationRuleTemplate,
} from './automation-catalog';
import {
  AutomationAction,
  AutomationConditionGroup,
  AutomationRule,
} from './entities/automation-rule.entity';
import {
  AutomationRun,
  AutomationRunStatus,
} from './entities/automation-run.entity';
import {
  optionalUuid,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const MAX_RULES_PER_EVENT = 25;
const MAX_RECIPIENTS = 25;
const MAX_RUNS_PER_DAY = 5000;
const RUN_RETENTION_DAYS = 90;
const MAX_RUNS_PER_ORG = 20000;
const DEFAULT_CHECK_INTERVAL_MS = 3_600_000;

/** Events produced by `runScheduledChecks` instead of live domain traffic. */
const SCHEDULED_EVENTS = [
  'po.ack_overdue',
  'po.delivery_overdue',
  'quality.ncr_overdue',
  'sourcing.rfx_deadline_passed',
];

/**
 * Fallback creator for engine-generated operations tasks. `operations_tasks.creator_id`
 * is NOT NULL, and a rule is always attributed to the user who created it, so this
 * identifier only appears for rules installed outside a user context.
 */
const ENGINE_ACTOR_ID = '00000000-0000-4000-8000-000000000001';

/**
 * A synthetic actor for engine-generated work (operations tasks). It keeps the
 * task attributed to a workspace owner role so existing permission checks pass
 * without widening what an automation can do.
 */
const ENGINE_ROLE = 'workspace_owner';

interface ActionOutcome {
  type: string;
  status: 'succeeded' | 'failed' | 'skipped';
  detail?: string;
}

export interface AutomationRuleInput {
  name: string;
  description?: string;
  trigger_event: string;
  isActive?: boolean;
  priority?: number;
  conditions?: unknown;
  actions?: unknown;
  cooldown_seconds?: number;
  max_runs_per_day?: number;
}

@Injectable()
export class AutomationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AutomationService.name);
  private checkTimer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(AutomationRule)
    private readonly ruleRepo: Repository<AutomationRule>,
    @InjectRepository(AutomationRun)
    private readonly runRepo: Repository<AutomationRun>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(QualityNcr)
    private readonly ncrRepo: Repository<QualityNcr>,
    @InjectRepository(SourcingRfx)
    private readonly rfxRepo: Repository<SourcingRfx>,
    @InjectRepository(SourcingBid)
    private readonly bidRepo: Repository<SourcingBid>,
    private readonly auditService: AuditService,
    private readonly domainEvents: DomainEventsService,
    private readonly notifications: NotificationService,
    @Optional() private readonly operations?: OperationsService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  onModuleInit(): void {
    this.domainEvents.register((event) => {
      void this.handleDomainEvent(event).catch((error) => {
        this.logger.warn(
          `Automation handling failed for ${event.event_type}: ${
            error?.message || error
          }`,
        );
      });
    });

    if (process.env.AUTOMATION_CHECKS_ENABLED !== 'false') {
      const configured = Number(
        process.env.AUTOMATION_CHECK_INTERVAL_MS || DEFAULT_CHECK_INTERVAL_MS,
      );
      const intervalMs = Math.min(
        86_400_000,
        Math.max(60_000, Number.isFinite(configured) ? configured : DEFAULT_CHECK_INTERVAL_MS),
      );
      this.checkTimer = setInterval(() => {
        void this.runScheduledChecks().catch((error) => {
          this.logger.warn(
            `Automation scheduled checks failed: ${error?.message || error}`,
          );
        });
      }, intervalMs);
      this.checkTimer.unref?.();
    }
  }

  onModuleDestroy(): void {
    if (this.checkTimer) clearInterval(this.checkTimer);
  }

  // ------------------------------------------------------------------ rules

  async listRules(
    orgId: string,
    filters: { q?: string; is_active?: boolean; trigger_event?: string } = {},
  ): Promise<AutomationRule[]> {
    const qb = this.ruleRepo
      .createQueryBuilder('rule')
      .where('rule.organization_id = :orgId', { orgId });
    if (filters.q) {
      const pattern = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere('LOWER(rule.name) LIKE :pattern', { pattern });
    }
    if (filters.is_active !== undefined) {
      qb.andWhere('rule.is_active = :active', { active: filters.is_active });
    }
    if (filters.trigger_event) {
      qb.andWhere('rule.trigger_event = :trigger', {
        trigger: filters.trigger_event,
      });
    }
    return qb.orderBy('rule.priority', 'DESC').addOrderBy('rule.created_at', 'ASC').getMany();
  }

  async createRule(
    actor: AutomationsServiceActor,
    body: AutomationRuleInput,
  ): Promise<AutomationRule> {
    const orgId = this.requireOrg(actor);
    requireFields(body, ['name']);
    const name = requireString(body.name, 'name', { min: 2, max: 160 });
    const triggerEvent = requireString(body.trigger_event, 'trigger_event', {
      min: 2,
      max: 80,
    });
    if (
      triggerEvent !== '*' &&
      !AUTOMATION_TRIGGER_EVENTS.includes(triggerEvent)
    ) {
      throw new BadRequestException(
        `trigger_event must be * or a known event topic (see GET /private/automation/events)`,
      );
    }
    const normalized = normalizeRuleDefinition(body);

    const rule = this.ruleRepo.create({
      organization_id: orgId,
      name,
      description: requireString(body.description, 'description', { max: 500 }) || '',
      trigger_event: triggerEvent,
      is_active: body.isActive !== false,
      priority: Math.round(
        requireNumber(body.priority, 'priority', { min: 0, max: 1000 }) ?? 50,
      ),
      conditions: normalized.conditions,
      actions: normalized.actions,
      cooldown_seconds: Math.round(
        requireNumber(body.cooldown_seconds, 'cooldown_seconds', {
          min: 0,
          max: 604800,
        }) ?? 0,
      ),
      max_runs_per_day: Math.round(
        requireNumber(body.max_runs_per_day, 'max_runs_per_day', {
          min: 1,
          max: MAX_RUNS_PER_DAY,
        }) ?? 200,
      ),
      created_by: actor.id || null,
    });
    const saved = await this.ruleRepo.save(rule);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'automation.rule_create',
      resource_type: 'automation_rule',
      resource_id: saved.id,
      metadata: {
        name,
        trigger_event: saved.trigger_event,
        actions: saved.actions.map((action) => action.type),
      },
    });
    return saved;
  }

  async updateRule(
    actor: AutomationsServiceActor,
    id: string,
    body: Partial<AutomationRuleInput>,
  ): Promise<AutomationRule> {
    const orgId = this.requireOrg(actor);
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Automation rule not found');

    if (body.name !== undefined) {
      rule.name = requireString(body.name, 'name', { min: 2, max: 160 });
    }
    if (body.description !== undefined) {
      rule.description = String(body.description).trim().slice(0, 500);
    }
    if (body.trigger_event !== undefined) {
      const triggerEvent = requireString(body.trigger_event, 'trigger_event', {
        min: 2,
        max: 80,
      });
      if (
        triggerEvent !== '*' &&
        !AUTOMATION_TRIGGER_EVENTS.includes(triggerEvent)
      ) {
        throw new BadRequestException('trigger_event is not a known event topic');
      }
      rule.trigger_event = triggerEvent;
    }
    if (body.priority !== undefined) {
      rule.priority = Math.round(
        requireNumber(body.priority, 'priority', { min: 0, max: 1000 }) ?? 50,
      );
    }
    if (body.cooldown_seconds !== undefined) {
      rule.cooldown_seconds = Math.round(
        requireNumber(body.cooldown_seconds, 'cooldown_seconds', {
          min: 0,
          max: 604800,
        }) ?? 0,
      );
    }
    if (body.max_runs_per_day !== undefined) {
      rule.max_runs_per_day = Math.round(
        requireNumber(body.max_runs_per_day, 'max_runs_per_day', {
          min: 1,
          max: MAX_RUNS_PER_DAY,
        }) ?? 200,
      );
    }
    if (body.isActive !== undefined) {
      rule.is_active = Boolean(body.isActive);
      if (rule.is_active) rule.failure_count = 0;
    }
    if (body.conditions !== undefined || body.actions !== undefined) {
      const normalized = normalizeRuleDefinition({
        conditions: body.conditions ?? rule.conditions,
        actions: body.actions ?? rule.actions,
      });
      rule.conditions = normalized.conditions;
      rule.actions = normalized.actions;
    }
    rule.version += 1;
    const saved = await this.ruleRepo.save(rule);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'automation.rule_update',
      resource_type: 'automation_rule',
      resource_id: saved.id,
      metadata: { name: saved.name, trigger_event: saved.trigger_event },
    });
    return saved;
  }

  async deleteRule(actor: AutomationsServiceActor, id: string): Promise<{ deleted: true }> {
    const orgId = this.requireOrg(actor);
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Automation rule not found');
    await this.runRepo.delete({ organization_id: orgId, rule_id: id });
    await this.ruleRepo.remove(rule);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'automation.rule_delete',
      resource_type: 'automation_rule',
      resource_id: id,
      metadata: { name: rule.name },
    });
    return { deleted: true };
  }

  async setRuleActive(
    actor: AutomationsServiceActor,
    id: string,
    isActive: boolean,
  ): Promise<AutomationRule> {
    const orgId = this.requireOrg(actor);
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Automation rule not found');
    rule.is_active = Boolean(isActive);
    if (rule.is_active) rule.failure_count = 0;
    rule.version += 1;
    const saved = await this.ruleRepo.save(rule);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: saved.is_active ? 'automation.rule_enable' : 'automation.rule_disable',
      resource_type: 'automation_rule',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });
    return saved;
  }

  async getRuleDetail(orgId: string, id: string) {
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Automation rule not found');
    const [runs, since] = await Promise.all([
      this.runRepo.find({
        where: { organization_id: orgId, rule_id: id },
        order: { created_at: 'DESC' },
        take: 25,
      }),
      Promise.resolve(new Date(Date.now() - 24 * 60 * 60 * 1000)),
    ]);
    const runs24h = runs.filter((run) => run.created_at >= since);
    return {
      rule,
      runs,
      stats: {
        runs_24h: runs24h.length,
        matched_24h: runs24h.filter((run) => run.status === AutomationRunStatus.MATCHED).length,
        failed_24h: runs24h.filter((run) => run.status === AutomationRunStatus.FAILED).length,
      },
    };
  }

  async listRuns(
    orgId: string,
    filters: { rule_id?: string; status?: string; limit?: number } = {},
  ) {
    const qb = this.runRepo
      .createQueryBuilder('run')
      .where('run.organization_id = :orgId', { orgId });
    if (filters.rule_id) {
      qb.andWhere('run.rule_id = :ruleId', { rule_id: filters.rule_id });
    }
    if (filters.status) {
      if (!Object.values(AutomationRunStatus).includes(filters.status as AutomationRunStatus)) {
        throw new BadRequestException('status must be matched, failed or throttled');
      }
      qb.andWhere('run.status = :status', { status: filters.status });
    }
    return qb
      .orderBy('run.created_at', 'DESC')
      .take(Math.min(100, Math.max(1, Number(filters.limit) || 50)))
      .getMany();
  }

  async getSummary(orgId: string) {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [rules, runs] = await Promise.all([
      this.ruleRepo.find({ where: { organization_id: orgId } }),
      this.runRepo.find({
        where: { organization_id: orgId },
        order: { created_at: 'DESC' },
        take: 500,
      }),
    ]);
    const recent = runs.filter((run) => run.created_at >= since);

    const actionTotals: Record<string, number> = {};
    for (const run of recent) {
      for (const result of run.action_results || []) {
        actionTotals[result.type] = (actionTotals[result.type] || 0) + 1;
      }
    }

    return {
      total_rules: rules.length,
      active_rules: rules.filter((rule) => rule.is_active).length,
      wildcard_rules: rules.filter((rule) => rule.trigger_event === '*').length,
      scheduled_rules: rules.filter((rule) => SCHEDULED_EVENTS.includes(rule.trigger_event))
        .length,
      runs_24h: recent.length,
      matched_24h: recent.filter((run) => run.status === AutomationRunStatus.MATCHED).length,
      failed_24h: recent.filter((run) => run.status === AutomationRunStatus.FAILED).length,
      throttled_24h: recent.filter((run) => run.status === AutomationRunStatus.THROTTLED).length,
      action_totals_24h: actionTotals,
      last_run_at: runs.length ? runs[0].created_at : null,
      top_rules: [...rules]
        .sort((a, b) => b.run_count - a.run_count)
        .slice(0, 5)
        .map((rule) => ({
          id: rule.id,
          name: rule.name,
          trigger_event: rule.trigger_event,
          run_count: rule.run_count,
          failure_count: rule.failure_count,
          last_run_at: rule.last_run_at,
        })),
    };
  }

  listEventCatalog() {
    return {
      wildcard: '*',
      events: AUTOMATION_TRIGGER_EVENTS,
      count: AUTOMATION_TRIGGER_EVENTS.length,
    };
  }

  listTemplates(): Array<
    Pick<
      AutomationRuleTemplate,
      'key' | 'name' | 'description' | 'trigger_event' | 'conditions' | 'actions' | 'priority'
    >
  > {
    return AUTOMATION_RULE_TEMPLATES;
  }

  async installTemplate(
    actor: AutomationsServiceActor,
    key: string,
  ): Promise<AutomationRule> {
    const orgId = this.requireOrg(actor);
    const template = AUTOMATION_RULE_TEMPLATES.find((item) => item.key === key);
    if (!template) {
      throw new NotFoundException('Automation template not found');
    }
    const existing = await this.ruleRepo.findOne({
      where: { organization_id: orgId, name: template.name },
    });
    if (existing) {
      throw new ConflictException('This template is already installed');
    }
    const rule = await this.ruleRepo.save(
      this.ruleRepo.create({
        organization_id: orgId,
        name: template.name,
        description: template.description,
        trigger_event: template.trigger_event,
        is_active: true,
        priority: template.priority,
        conditions: template.conditions as AutomationConditionGroup,
        actions: template.actions,
        cooldown_seconds: 3600,
        max_runs_per_day: 200,
        created_by: actor.id || null,
      }),
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'automation.template_install',
      resource_type: 'automation_rule',
      resource_id: rule.id,
      metadata: { template: template.key },
    });
    return rule;
  }

  // ---------------------------------------------------------------- execution

  async handleDomainEvent(event: DomainEvent): Promise<void> {
    if (!event?.organization_id || !event?.event_type) return;
    const rules = await this.ruleRepo.find({
      where: { organization_id: event.organization_id, is_active: true },
    });
    const candidates = rules.filter(
      (rule) =>
        rule.trigger_event === event.event_type || rule.trigger_event === '*',
    );
    if (!candidates.length) return;

    candidates.sort(
      (a, b) =>
        b.priority - a.priority ||
        a.created_at.getTime() - b.created_at.getTime(),
    );

    for (const rule of candidates.slice(0, MAX_RULES_PER_EVENT)) {
      await this.evaluateRule(rule, event, { record: true, dryRun: false });
    }
  }

  /**
   * Evaluate a rule against a real or synthetic event and, when it matches,
   * run its actions. Never throws: a failing rule is recorded in the ledger.
   */
  private async evaluateRule(
    rule: AutomationRule,
    event: DomainEvent,
    options: { record: boolean; dryRun: boolean },
  ): Promise<{ throttled: boolean; matched: boolean }> {
    const context = this.buildContext(event);

    if (!options.dryRun && !evaluateConditions(rule.conditions, context)) {
      return { throttled: false, matched: false };
    }

    if (!options.dryRun) {
      const gate = await this.throttle(rule);
      if (gate === 'cooldown' || gate === 'daily_cap') {
        if (options.record) await this.recordThrottled(rule, event, gate);
        return { throttled: true, matched: false };
      }
    }

    if (options.dryRun) {
      return { throttled: false, matched: evaluateConditions(rule.conditions, context) };
    }

    const started = Date.now();
    const outcomes: ActionOutcome[] = [];
    for (const action of (rule.actions || []).slice(0, 10)) {
      try {
        const detail = await this.executeAction(rule, action, event, context);
        outcomes.push({ type: action.type, status: 'succeeded', detail });
      } catch (error: any) {
        outcomes.push({
          type: action.type,
          status: 'failed',
          detail: String(error?.message || error).slice(0, 300),
        });
      }
    }

    const failed = outcomes.filter((outcome) => outcome.status === 'failed');
    const duration = Math.max(1, Date.now() - started);
    const status = failed.length ? AutomationRunStatus.FAILED : AutomationRunStatus.MATCHED;

    if (options.record) {
      await this.runRepo.save(
        this.runRepo.create({
          organization_id: rule.organization_id,
          rule_id: rule.id,
          rule_name: rule.name,
          event_type: event.event_type,
          status,
          source: 'event',
          event_id: null,
          action_results: outcomes,
          actions_executed: outcomes.filter((o) => o.status === 'succeeded').length,
          duration_ms: duration,
          error_message: failed.length
            ? failed.map((f) => `${f.type}: ${f.detail}`).join(' | ').slice(0, 1000)
            : null,
          context_excerpt: this.excerpt(event),
          triggered_by: null,
        }),
      );
    }

    rule.run_count += 1;
    rule.last_run_at = new Date();
    rule.failure_count = failed.length ? rule.failure_count + 1 : 0;
    rule.last_error = failed.length ? failed[0].detail || 'Action failed' : null;
    await this.ruleRepo.save(rule);

    await this.auditService.log({
      organization_id: rule.organization_id,
      actor_user_id: rule.created_by,
      action: 'automation.rule_triggered',
      resource_type: 'automation_rule',
      resource_id: rule.id,
      metadata: {
        event_type: event.event_type,
        actions: outcomes.map((outcome) => outcome.type),
        status,
        duration_ms: duration,
      },
    });

    return { throttled: false, matched: true };
  }

  private buildContext(event: DomainEvent): Record<string, any> {
    const data = event.data && typeof event.data === 'object' ? event.data : {};
    return {
      event: {
        type: event.event_type,
        organization_id: event.organization_id,
        occurred_at: (event.occurred_at || new Date()).toISOString(),
      },
      data,
    };
  }

  /**
   * Returns 'cooldown' when the rule is still resting, 'daily_cap' when the
   * rolling 24h budget is exhausted, and 'ok' when the rule may run.
   */
  private async throttle(rule: AutomationRule): Promise<'ok' | 'cooldown' | 'daily_cap'> {
    const now = Date.now();
    if (
      rule.cooldown_seconds > 0 &&
      rule.last_run_at &&
      now - rule.last_run_at.getTime() < rule.cooldown_seconds * 1000
    ) {
      return 'cooldown';
    }
    const since = new Date(now - 24 * 60 * 60 * 1000);
    const runsToday = await this.runRepo
      .createQueryBuilder('run')
      .where('run.organization_id = :orgId', { orgId: rule.organization_id })
      .andWhere('run.rule_id = :ruleId', { rule_id: rule.id })
      .andWhere('run.created_at >= :since', { since })
      .getCount();
    const limit = Math.min(MAX_RUNS_PER_DAY, Math.max(1, rule.max_runs_per_day));
    if (runsToday >= limit) return 'daily_cap';
    return 'ok';
  }

  /**
   * Throttled evaluations are visible in the ledger, but at most once per rule
   * per hour, so a chatty `*` rule cannot flood the table.
   */
  private async recordThrottled(
    rule: AutomationRule,
    event: DomainEvent,
    reason: 'cooldown' | 'daily_cap',
  ): Promise<void> {
    const since = new Date(Date.now() - 60 * 60 * 1000);
    const recent = await this.runRepo
      .createQueryBuilder('run')
      .where('run.organization_id = :orgId', { orgId: rule.organization_id })
      .andWhere('run.rule_id = :ruleId', { rule_id: rule.id })
      .andWhere('run.status = :status', { status: AutomationRunStatus.THROTTLED })
      .andWhere('run.created_at >= :since', { since })
      .getCount();
    if (recent > 0) return;

    await this.runRepo.save(
      this.runRepo.create({
        organization_id: rule.organization_id,
        rule_id: rule.id,
        rule_name: rule.name,
        event_type: event.event_type,
        status: AutomationRunStatus.THROTTLED,
        source: 'event',
        event_id: null,
        action_results: [],
        actions_executed: 0,
        duration_ms: 0,
        error_message: reason === 'cooldown' ? 'Rule cooldown active' : 'Daily run cap reached',
        context_excerpt: this.excerpt(event),
        triggered_by: null,
      }),
    );
  }

  private excerpt(event: DomainEvent): string | null {
    try {
      return JSON.stringify({
        event: event.event_type,
        occurred_at: (event.occurred_at || new Date()).toISOString(),
        data: event.data,
      }).slice(0, 1000);
    } catch {
      return null;
    }
  }

  private async executeAction(
    rule: AutomationRule,
    action: AutomationAction,
    event: DomainEvent,
    context: Record<string, any>,
  ): Promise<string> {
    const orgId = rule.organization_id;
    switch (action.type) {
      case 'notify_roles':
        return this.executeNotifyRoles(rule, action, context);
      case 'notify_user':
        return this.executeNotifyUser(orgId, action, context);
      case 'create_operations_task':
        return this.executeCreateTask(rule, action, event, context);
      case 'emit_webhook':
        return this.executeEmitWebhook(orgId, rule, event, context);
      default:
        throw new BadRequestException(`Unsupported action type ${action.type}`);
    }
  }

  private async executeNotifyRoles(
    rule: AutomationRule,
    action: AutomationAction,
    context: Record<string, any>,
  ): Promise<string> {
    const title = renderTemplate(action.title, context, 300);
    const body = renderTemplate(action.body, context, 2000);
    if (!title) throw new BadRequestException('notify_roles action needs a title');
    const roles = (action.roles || []).filter((role) => role !== Role.VIEWER);
    if (!roles.length) throw new BadRequestException('notify_roles action has no roles');

    const recipients = await this.userRepo.find({
      where: {
        organization_id: rule.organization_id,
        role: In(roles),
        status: 'active',
      },
      take: MAX_RECIPIENTS,
    });
    if (!recipients.length) return 'No active recipients matched the selected roles';

    let inApp = 0;
    let email = 0;
    for (const recipient of recipients) {
      // In-app is the default channel so automation never depends on mail
      // configuration being present on the server.
      if (action.channel !== 'email') {
        const sent = await this.notifications.sendInApp(recipient.id, {
          title,
          body,
          type: 'automation',
          priority: action.priority || 'normal',
          metadata: {
            rule_id: rule.id,
            rule_name: rule.name,
            event: context.event?.type,
          },
        });
        if (sent) inApp += 1;
      }
      if ((action.channel === 'email' || action.channel === 'both') && recipient.email) {
        const sent = await this.notifications
          .sendEmail({ to: recipient.email, subject: title, text: body })
          .catch(() => false);
        if (sent) email += 1;
      }
    }
    return `Notified ${recipients.length} recipients (in-app ${inApp}, email ${email})`;
  }

  private async executeNotifyUser(
    orgId: string,
    action: AutomationAction,
    context: Record<string, any>,
  ): Promise<string> {
    const rawId = renderTemplate(String(action.user_id || ''), context, 80).trim();
    if (!rawId) throw new BadRequestException('notify_user action needs a user id');
    optionalUuid(rawId, 'actions.user_id');
    const recipient = await this.userRepo.findOne({
      where: { id: rawId, organization_id: orgId },
    });
    if (!recipient) throw new NotFoundException('Notification recipient is not a workspace member');

    const title = renderTemplate(action.title, context, 300);
    const body = renderTemplate(action.body, context, 2000);
    if (!title) throw new BadRequestException('notify_user action needs a title');

    let inApp = 0;
    let email = 0;
    if (action.channel !== 'email') {
      const sent = await this.notifications.sendInApp(recipient.id, {
        title,
        body,
        type: 'automation',
        priority: action.priority || 'normal',
      });
      if (sent) inApp += 1;
    }
    if ((action.channel === 'email' || action.channel === 'both') && recipient.email) {
      const sent = await this.notifications
        .sendEmail({ to: recipient.email, subject: title, text: body })
        .catch(() => false);
      if (sent) email += 1;
    }
    return `Notified ${recipient.email || recipient.id} (in-app ${inApp}, email ${email})`;
  }

  private async executeCreateTask(
    rule: AutomationRule,
    action: AutomationAction,
    event: DomainEvent,
    context: Record<string, any>,
  ): Promise<string> {
    if (!this.operations) {
      throw new BadRequestException('The operations module is unavailable');
    }
    const title = renderTemplate(action.title, context, 200);
    if (!title) throw new BadRequestException('create_operations_task action needs a title');
    const description = renderTemplate(action.description, context, 4000);

    const entityId = this.firstEntityId(event.data);
    // Deterministic source key: the same event never re-opens the same task.
    const sourceKey = `automation:${rule.id}:${event.event_type}:${entityId || 'na'}`;

    const dueAt =
      action.due_in_hours && action.due_in_hours > 0
        ? new Date(Date.now() + action.due_in_hours * 3_600_000).toISOString()
        : undefined;

    const task = await this.operations.create(
      {
        id: rule.created_by || ENGINE_ACTOR_ID,
        organization_id: rule.organization_id,
        role: ENGINE_ROLE,
      },
      {
        title,
        description,
        priority: (action.priority as any) || 'normal',
        assignee_id: action.assignee_id || null,
        due_at: dueAt,
      },
      sourceKey,
    );
    return `Operations task ${task.id}`;
  }

  private async executeEmitWebhook(
    orgId: string,
    rule: AutomationRule,
    event: DomainEvent,
    context: Record<string, any>,
  ): Promise<string> {
    if (!this.webhooks) {
      throw new BadRequestException('The webhooks module is unavailable');
    }
    await this.webhooks.dispatchEvent(orgId, 'automation.rule_triggered', {
      rule_id: rule.id,
      rule_name: rule.name,
      source_event: event.event_type,
      event_occurred_at: (event.occurred_at || new Date()).toISOString(),
      subject: renderTemplate(rule.name, context, 200),
      data: event.data,
    });
    return 'Emitted automation.rule_triggered to subscribed endpoints';
  }

  private firstEntityId(data: Record<string, any> | undefined): string | undefined {
    if (!data || typeof data !== 'object') return undefined;
    for (const key of [
      'po_id',
      'purchase_order_id',
      'invoice_id',
      'id',
      'return_id',
      'receipt_id',
      'ncr_id',
      'rfx_id',
      'deal_id',
      'lead_id',
      'contact_id',
      'entity_id',
    ]) {
      const value = (data as any)[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return undefined;
  }

  // ------------------------------------------------------- scheduled checks

  /** Org-scoped evaluation used by both the bus and the scheduled checks. */
  async dispatchToOrg(orgId: string, event_type: string, data: Record<string, any>): Promise<number> {
    const event: DomainEvent = { organization_id: orgId, event_type: event_type, data };
    const rules = await this.ruleRepo.find({ where: { organization_id: orgId, is_active: true } });
    const candidates = rules.filter(
      (rule) => rule.trigger_event === event_type || rule.trigger_event === '*',
    );
    if (!candidates.length) return 0;
    candidates.sort(
      (a, b) => b.priority - a.priority || a.created_at.getTime() - b.created_at.getTime(),
    );
    let executed = 0;
    for (const rule of candidates.slice(0, MAX_RULES_PER_EVENT)) {
      const result = await this.evaluateRule(rule, event, { record: true, dryRun: false });
      if (result.matched) executed += 1;
    }
    return executed;
  }

  /**
   * Time-based checks. Domain events cover things that happen; this covers
   * things that should have happened. Every emitted event flows through the
   * same rule engine, so users configure them with the same conditions.
   */
  async runScheduledChecks(): Promise<{
    organizations: number;
    events: number;
    rules_executed: number;
  }> {
    const rules = await this.ruleRepo.find({ where: { is_active: true } });
    const orgIds = Array.from(
      new Set(
        rules
          .filter((rule) => SCHEDULED_EVENTS.includes(rule.trigger_event) || rule.trigger_event === '*')
          .map((rule) => rule.organization_id),
      ),
    );

    let events = 0;
    let executed = 0;
    for (const orgId of orgIds) {
      const subscribed = new Set(
        rules
          .filter((rule) => rule.organization_id === orgId)
          .map((rule) => rule.trigger_event),
      );
      const pending = await this.collectScheduledEvents(orgId, subscribed);
      for (const event of pending) {
        events += 1;
        executed += await this.dispatchToOrg(orgId, event.event_type, event.data);
      }
      await this.pruneRuns(orgId);
    }

    return { organizations: orgIds.length, events, rules_executed: executed };
  }

  private async collectScheduledEvents(
    orgId: string,
    subscribed: Set<string>,
  ): Promise<Array<{ event_type: string; data: Record<string, any> }>> {
    const events: Array<{ event_type: string; data: Record<string, any> }> = [];
    const now = new Date();

    if (subscribed.has('po.ack_overdue')) {
      const cutoff = new Date(now.getTime() - 2 * 86_400_000);
      const orders = await this.poRepo.find({
        where: { organization_id: orgId, status: 'pending_acknowledgement' },
        order: { created_at: 'ASC' },
        take: 50,
      });
      for (const po of orders.filter((order) => order.created_at && order.created_at < cutoff)) {
        events.push({
          event_type: 'po.ack_overdue',
          data: {
            po_id: po.id,
            po_number: po.po_number,
            supplier_name: po.supplier_name,
            total_amount: Number(po.total_amount || 0),
            days_pending: Math.max(
              2,
              Math.floor((now.getTime() - po.created_at.getTime()) / 86_400_000),
            ),
          },
        });
      }
    }

    if (subscribed.has('po.delivery_overdue')) {
      const active = [
        'pending_acknowledgement',
        'acknowledged',
        'in_transit',
        'released',
        'approved',
        'sent',
        'partially_received',
      ];
      const orders = await this.poRepo.find({
        where: { organization_id: orgId, status: In(active) },
        take: 100,
      });
      for (const po of orders) {
        if (!po.expected_delivery_date) continue;
        const due = new Date(po.expected_delivery_date).getTime();
        if (due >= now.getTime()) continue;
        events.push({
          event_type: 'po.delivery_overdue',
          data: {
            po_id: po.id,
            po_number: po.po_number,
            supplier_name: po.supplier_name,
            total_amount: Number(po.total_amount || 0),
            days_overdue: Math.max(
              1,
              Math.floor((now.getTime() - due) / 86_400_000),
            ),
          },
        });
      }
    }

    if (subscribed.has('quality.ncr_overdue')) {
      const openStatuses = ['open', 'containment', 'root_cause', 'capa_verified'];
      const ncrs = await this.ncrRepo.find({
        where: { organization_id: orgId, status: In(openStatuses) },
        take: 100,
      });
      for (const ncr of ncrs) {
        if (!ncr.due_date) continue;
        const due = new Date(`${ncr.due_date}T23:59:59.000Z`).getTime();
        if (due >= now.getTime()) continue;
        events.push({
          event_type: 'quality.ncr_overdue',
          data: {
            ncr_id: ncr.id,
            ncr_number: ncr.ncr_number,
            title: ncr.title,
            severity: ncr.severity,
            supplier_name: ncr.supplier_name,
            days_overdue: Math.max(
              1,
              Math.floor((now.getTime() - due) / 86_400_000),
            ),
          },
        });
      }
    }

    if (subscribed.has('sourcing.rfx_deadline_passed')) {
      const today = now.toISOString().slice(0, 10);
      const rfxs = await this.rfxRepo.find({
        where: { organization_id: orgId, status: 'published' },
        take: 100,
      });
      for (const rfx of rfxs) {
        if (!rfx.submission_deadline || String(rfx.submission_deadline) >= today) {
          continue;
        }
        const bids = await this.bidRepo.count({
          where: { organization_id: orgId, rfx_id: rfx.id },
        });
        events.push({
          event_type: 'sourcing.rfx_deadline_passed',
          data: {
            rfx_id: rfx.id,
            rfx_number: rfx.rfx_number,
            title: rfx.title,
            bid_count: bids,
          },
        });
      }
    }

    return events;
  }

  /** Bound the execution ledger: 90-day retention plus a hard per-org cap. */
  private async pruneRuns(orgId: string): Promise<void> {
    try {
      const cutoff = new Date(Date.now() - RUN_RETENTION_DAYS * 86_400_000);
      await this.runRepo
        .createQueryBuilder('run')
        .delete()
        .where('organization_id = :orgId', { orgId })
        .andWhere('created_at < :cutoff', { cutoff })
        .execute();

      const total = await this.runRepo.count({ where: { organization_id: orgId } });
      if (total <= MAX_RUNS_PER_ORG) return;
      const overflow = total - MAX_RUNS_PER_ORG;
      const oldest = await this.runRepo.find({
        where: { organization_id: orgId },
        order: { created_at: 'ASC' },
        take: Math.min(overflow, 1000),
        select: ['id'],
      });
      if (oldest.length) {
        await this.runRepo.delete(oldest.map((run) => run.id));
      }
    } catch (error: any) {
      this.logger.warn(
        `Automation run retention skipped for ${orgId}: ${error?.message || error}`,
      );
    }
  }

  // -------------------------------------------------------------- utilities

  private requireOrg(actor: AutomationsServiceActor): string {
    const orgId = actor?.organization_id;
    if (!orgId) throw new BadRequestException('A workspace is required');
    return orgId;
  }

  /**
   * Manual execution (also used for dry-run previews in the UI): the caller
   * supplies the event payload, the engine evaluates conditions and reports
   * what would happen without sending anything when `dry_run` is set.
   */
  async runRuleManually(
    actor: AutomationsServiceActor,
    ruleId: string,
    body: { data?: Record<string, any>; dry_run?: boolean } = {},
  ): Promise<{
    matched: boolean;
    dry_run: boolean;
    actions: Array<{ type: string; detail: string }>;
  }> {
    const orgId = this.requireOrg(actor);
    const rule = await this.ruleRepo.findOne({ where: { id: ruleId, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Automation rule not found');

    const event: DomainEvent = {
      organization_id: orgId,
      event_type: rule.trigger_event === '*' ? 'manual.test' : rule.trigger_event,
      data: body.data && typeof body.data === 'object' ? body.data : {},
      occurred_at: new Date(),
    };
    const context = this.buildContext(event);
    const matched = evaluateConditions(rule.conditions, context);

    if (body.dry_run) {
      return {
        matched,
        dry_run: true,
        actions: (rule.actions || []).map((action) => ({
          type: action.type,
          detail: renderTemplate(action.title || (action as any).subject || action.body || '', context, 400),
        })),
      };
    }

    const outcomes: ActionOutcome[] = [];
    for (const action of (rule.actions || []).slice(0, 10)) {
      try {
        const detail = await this.executeAction(rule, action, event, context);
        outcomes.push({ type: action.type, status: 'succeeded', detail });
      } catch (error: any) {
        outcomes.push({
          type: action.type,
          status: 'failed',
          detail: String(error?.message || error).slice(0, 300),
        });
      }
    }

    await this.runRepo.save(
      this.runRepo.create({
        organization_id: orgId,
        rule_id: rule.id,
        rule_name: rule.name,
        event_type: event.event_type,
        status: matched
          ? outcomes.some((o) => o.status === 'failed')
            ? AutomationRunStatus.FAILED
            : AutomationRunStatus.MATCHED
          : AutomationRunStatus.THROTTLED,
        source: 'manual',
        event_id: null,
        action_results: outcomes,
        actions_executed: outcomes.filter((o) => o.status === 'succeeded').length,
        duration_ms: 1,
        error_message: matched ? null : 'Conditions did not match the supplied payload',
        context_excerpt: this.excerpt(event),
        triggered_by: actor.id || null,
      }),
    );

    if (matched) {
      rule.run_count += 1;
      rule.last_run_at = new Date();
      await this.ruleRepo.save(rule);
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'automation.rule_manual_run',
      resource_type: 'automation_rule',
      resource_id: rule.id,
      metadata: { matched, actions: outcomes.length },
    });

    return {
      matched,
      dry_run: false,
      actions: outcomes.map((outcome) => ({ type: outcome.type, detail: outcome.detail || '' })),
    };
  }
}
