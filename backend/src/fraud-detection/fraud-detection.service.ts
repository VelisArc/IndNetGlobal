import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { FraudRule } from './entities/fraud-rule.entity';
import { FraudAlert } from './entities/fraud-alert.entity';
import { FraudCase } from './entities/fraud-case.entity';
import {
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class FraudDetectionService {
  private readonly logger = new Logger(FraudDetectionService.name);

  constructor(
    @InjectRepository(FraudRule)
    private readonly ruleRepo: Repository<FraudRule>,
    @InjectRepository(FraudAlert)
    private readonly alertRepo: Repository<FraudAlert>,
    @InjectRepository(FraudCase)
    private readonly caseRepo: Repository<FraudCase>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async getSummary(orgId: string) {
    const [rules, alerts, cases] = await Promise.all([
      this.ruleRepo.find({ where: { organization_id: orgId } }),
      this.alertRepo.find({
        where: { organization_id: orgId },
        order: { created_at: 'DESC' },
        take: 1000,
      }),
      this.caseRepo.find({ where: { organization_id: orgId } }),
    ]);

    const activeRules = rules.filter((r) => r.status === 'active').length;
    const openAlerts = alerts.filter(
      (a) => a.status === 'open' || a.status === 'under_review',
    ).length;
    const confirmedAlerts = alerts.filter((a) => a.status === 'confirmed').length;
    const dismissedAlerts = alerts.filter(
      (a) => a.status === 'dismissed' || a.status === 'false_positive',
    ).length;

    const openCases = cases.filter(
      (c) => c.status === 'open' || c.status === 'investigating' || c.status === 'escalated',
    ).length;
    const resolvedCases = cases.filter((c) => c.status === 'resolved').length;
    const totalFinancialImpact = round2(
      cases.reduce((acc, c) => acc + c.total_financial_impact, 0),
    );
    const totalRecovered = round2(
      cases.reduce((acc, c) => acc + c.total_recovered, 0),
    );

    const bySeverity: Record<string, number> = {};
    for (const a of alerts) {
      for (const r of a.triggered_rules || []) {
        bySeverity[r.severity] = (bySeverity[r.severity] || 0) + 1;
      }
    }

    return {
      total_rules: rules.length,
      active_rules: activeRules,
      total_alerts: alerts.length,
      open_alerts: openAlerts,
      confirmed_alerts: confirmedAlerts,
      dismissed_alerts: dismissedAlerts,
      total_cases: cases.length,
      open_cases: openCases,
      resolved_cases: resolvedCases,
      total_financial_impact: totalFinancialImpact,
      total_recovered: totalRecovered,
      alerts_by_severity: bySeverity,
    };
  }

  async listRules(orgId: string) {
    return this.ruleRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async createRule(
    actor: any,
    body: {
      name: string;
      description?: string;
      type: string;
      severity: string;
      conditions: any[];
      actions: any[];
      thresholds?: Record<string, unknown>;
      schedule?: Record<string, unknown>;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['name', 'type', 'severity', 'conditions', 'actions']);
    const name = requireString(body.name, 'name', { min: 2, max: 200 });
    const type = requireEnum(body.type, 'type', [
      'transaction_amount',
      'velocity',
      'location_anomaly',
      'device_anomaly',
      'new_supplier',
      'duplicate_invoice',
      'round_number',
      'weekend_transaction',
      'high_risk_country',
      'concentration',
      'custom',
    ]);
    const severity = requireEnum(body.severity, 'severity', [
      'low',
      'medium',
      'high',
      'critical',
    ]);

    const existing = await this.ruleRepo.findOne({
      where: { organization_id: orgId, name },
    });
    if (existing) {
      throw new ConflictException(
        'A fraud rule with this name already exists',
      );
    }

    if (!Array.isArray(body.conditions) || body.conditions.length === 0) {
      throw new BadRequestException('At least one condition is required');
    }
    if (!Array.isArray(body.actions) || body.actions.length === 0) {
      throw new BadRequestException('At least one action is required');
    }

    const saved = await this.ruleRepo.save(
      this.ruleRepo.create({
        organization_id: orgId,
        name,
        description: String(body.description || '').slice(0, 2000),
        type,
        severity,
        status: 'draft',
        conditions: body.conditions,
        actions: body.actions,
        thresholds: body.thresholds || {},
        schedule: body.schedule || {},
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'fraud.rule_create',
      resource_type: 'fraud_rule',
      resource_id: saved.id,
      metadata: { name: saved.name, type: saved.type, severity: saved.severity },
    });

    return saved;
  }

  async activateRule(orgId: string, id: string, actor: any) {
    const rule = await this.ruleRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!rule) throw new NotFoundException('Fraud rule not found');
    if (rule.status === 'active') {
      throw new ConflictException('Rule is already active');
    }
    rule.status = 'active';
    rule.version += 1;
    const saved = await this.ruleRepo.save(rule);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'fraud.rule_activate',
      resource_type: 'fraud_rule',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });

    return saved;
  }

  async pauseRule(orgId: string, id: string, actor: any) {
    const rule = await this.ruleRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!rule) throw new NotFoundException('Fraud rule not found');
    rule.status = 'paused';
    rule.version += 1;
    const saved = await this.ruleRepo.save(rule);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'fraud.rule_pause',
      resource_type: 'fraud_rule',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });

    return saved;
  }

  async evaluateTransaction(
    orgId: string,
    body: {
      reference_type: string;
      reference_id: string;
      amount?: number;
      currency?: string;
      transaction_date?: string;
      customer_id?: string | null;
      supplier_id?: string | null;
      location?: Record<string, unknown>;
      device_id?: string | null;
      ip_address?: string | null;
      payment_method?: string | null;
      invoice_number?: string | null;
      metadata?: Record<string, unknown>;
    },
    actor: any,
  ) {
    const referenceType = requireString(
      body.reference_type,
      'reference_type',
    );
    const referenceId = requireString(body.reference_id, 'reference_id');
    const amount = requireNumber(body.amount, 'amount', {
      min: 0,
      required: true,
    })!;

    const existingAlert = await this.alertRepo.findOne({
      where: { organization_id: orgId, reference_type: referenceType, reference_id: referenceId },
    });
    if (existingAlert) {
      throw new ConflictException(
        'A fraud alert already exists for this reference',
      );
    }

    const activeRules = await this.ruleRepo.find({
      where: { organization_id: orgId, status: 'active' },
    });

    const triggeredRules: Array<{
      rule_id: string;
      rule_name: string;
      rule_type: string;
      severity: string;
      score: number;
      matched_conditions: string[];
    }> = [];
    const evidence: Array<{
      field: string;
      observed_value: unknown;
      expected_value: unknown;
      deviation_score: number;
    }> = [];

    for (const rule of activeRules) {
      const matched: string[] = [];
      let ruleScore = 0;

      for (const condition of rule.conditions || []) {
        const observed = this.getFieldValue(body, condition.field);
        const expected = condition.value;
        const weight = condition.weight || 1;
        let matchedCondition = false;
        let deviationScore = 0;

        switch (condition.operator) {
          case 'gt':
            matchedCondition = Number(observed) > Number(expected);
            deviationScore = matchedCondition
              ? Math.min(100, ((Number(observed) - Number(expected)) / Math.max(1, Number(expected))) * 100)
              : 0;
            break;
          case 'gte':
            matchedCondition = Number(observed) >= Number(expected);
            deviationScore = matchedCondition
              ? Math.min(100, ((Number(observed) - Number(expected)) / Math.max(1, Number(expected))) * 100)
              : 0;
            break;
          case 'lt':
            matchedCondition = Number(observed) < Number(expected);
            break;
          case 'lte':
            matchedCondition = Number(observed) <= Number(expected);
            break;
          case 'eq':
            matchedCondition = String(observed) === String(expected);
            break;
          case 'neq':
            matchedCondition = String(observed) !== String(expected);
            break;
          case 'contains':
            matchedCondition = String(observed).includes(String(expected));
            break;
          case 'in':
            matchedCondition = Array.isArray(expected) && expected.includes(observed);
            break;
          case 'not_in':
            matchedCondition = Array.isArray(expected) && !expected.includes(observed);
            break;
        }

        if (matchedCondition) {
          matched.push(condition.field);
          ruleScore += weight * 20;
          evidence.push({
            field: condition.field,
            observed_value: observed,
            expected_value: expected,
            deviation_score: deviationScore,
          });
        }
      }

      if (matched.length > 0) {
        triggeredRules.push({
          rule_id: rule.id,
          rule_name: rule.name,
          rule_type: rule.type,
          severity: rule.severity,
          score: Math.min(100, ruleScore),
          matched_conditions: matched,
        });
      }
    }

    triggeredRules.sort((a, b) => b.score - a.score);

    const overallRiskScore = triggeredRules.length
      ? Math.min(100, Math.round(triggeredRules.reduce((acc, r) => acc + r.score, 0) / triggeredRules.length))
      : 0;

    const severityOrder = { low: 1, medium: 2, high: 3, critical: 4 };
    const maxSeverity = triggeredRules.reduce(
      (max, r) =>
        severityOrder[r.severity] > severityOrder[max] ? r.severity : max,
      'low' as const,
    );

    const status = overallRiskScore >= 70 ? 'open' : overallRiskScore >= 40 ? 'under_review' : 'dismissed';

    const alert = await this.alertRepo.save(
      this.alertRepo.create({
        organization_id: orgId,
        reference_type: referenceType,
        reference_id: referenceId,
        status: status,
        triggered_rules: triggeredRules,
        evidence: evidence,
        risk_score: {
          overall: overallRiskScore,
          components: {},
          factors: triggeredRules.map((r) => `${r.rule_name}: ${r.score}`),
        },
        context: {
          amount,
          currency: body.currency || 'INR',
          transaction_date: body.transaction_date || null,
          customer_id: body.customer_id || null,
          supplier_id: body.supplier_id || null,
          location: body.location || {},
          device_id: body.device_id || null,
          ip_address: body.ip_address || null,
          payment_method: body.payment_method || null,
          invoice_number: body.invoice_number || null,
          metadata: body.metadata || {},
        },
        created_by: actor.id || null,
      }),
    );

    ruleScoreUpdate: for (const tr of triggeredRules) {
      const rule = await this.ruleRepo.findOne({
        where: { id: tr.rule_id, organization_id: orgId },
      });
      if (rule) {
        rule.trigger_count += 1;
        rule.last_triggered_at = new Date();
        await this.ruleRepo.save(rule);
      }
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'fraud.transaction_evaluate',
      resource_type: 'fraud_alert',
      resource_id: alert.id,
      metadata: {
        reference_type: referenceType,
        reference_id: referenceId,
        risk_score: overallRiskScore,
        status: alert.status,
        triggered_count: triggeredRules.length,
      },
    });

    if (status === 'open' || status === 'under_review') {
      await this.webhooks?.dispatchEvent(orgId, 'fraud.alert_raised', {
        alert_id: alert.id,
        reference_type: referenceType,
        reference_id: referenceId,
        risk_score: overallRiskScore,
        severity: maxSeverity,
      });
    }

    return alert;
  }

  async listAlerts(orgId: string, filters: { status?: string; reference_type?: string } = {}) {
    const qb = this.alertRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters.reference_type) {
      qb.andWhere('a.reference_type = :referenceType', {
        reference_type: filters.reference_type,
      });
    }
    return qb.orderBy('a.created_at', 'DESC').getMany();
  }

  async getAlert(orgId: string, id: string) {
    const alert = await this.alertRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!alert) throw new NotFoundException('Fraud alert not found');
    return alert;
  }

  async decideAlert(
    orgId: string,
    id: string,
    actor: any,
    body: { decision: string; reason: string },
  ) {
    const alert = await this.alertRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!alert) throw new NotFoundException('Fraud alert not found');

    const decision = requireEnum(body.decision, 'decision', [
      'approve',
      'reject',
      'flag_for_review',
      'escalate',
    ]);

    alert.decision = {
      decision,
      reason: String(body.reason || '').slice(0, 1000),
      decided_by: actor.id || null,
      decided_at: new Date().toISOString(),
    };

    if (decision === 'approve') {
      alert.status = 'dismissed';
    } else if (decision === 'reject') {
      alert.status = 'confirmed';
    } else if (decision === 'flag_for_review') {
      alert.status = 'under_review';
    } else if (decision === 'escalate') {
      alert.status = 'under_review';
    }

    alert.version += 1;
    const saved = await this.alertRepo.save(alert);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'fraud.alert_decide',
      resource_type: 'fraud_alert',
      resource_id: saved.id,
      metadata: { decision, reason: body.reason },
    });

    await this.webhooks?.dispatchEvent(orgId, 'fraud.alert_decided', {
      alert_id: saved.id,
      reference_id: saved.reference_id,
      decision,
    });

    return saved;
  }

  async createCase(
    actor: any,
    body: {
      title: string;
      description?: string;
      priority: string;
      alert_ids?: string[];
      assigned_to?: string | null;
      due_date?: string | null;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['title', 'priority']);
    const title = requireString(body.title, 'title', { min: 2, max: 200 });
    const priority = requireEnum(body.priority, 'priority', [
      'low',
      'medium',
      'high',
      'critical',
    ]);

    const caseNumber = `FRAUD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const saved = await this.caseRepo.save(
      this.caseRepo.create({
        organization_id: orgId,
        case_number: caseNumber,
        title,
        description: String(body.description || '').slice(0, 2000),
        status: 'open',
        priority,
        alert_ids: Array.isArray(body.alert_ids) ? body.alert_ids : [],
        findings: [],
        actions: [],
        resolution: null,
        assigned_to: body.assigned_to || null,
        assigned_at: body.assigned_to ? new Date() : null,
        due_date: body.due_date ? new Date(body.due_date) : null,
        total_financial_impact: 0,
        total_recovered: 0,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'fraud.case_create',
      resource_type: 'fraud_case',
      resource_id: saved.id,
      metadata: { case_number: saved.case_number, priority: saved.priority },
    });

    await this.webhooks?.dispatchEvent(orgId, 'fraud.case_created', {
      case_id: saved.id,
      case_number: saved.case_number,
      title: saved.title,
      priority: saved.priority,
    });

    return saved;
  }

  async listCases(orgId: string) {
    return this.caseRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async getCase(orgId: string, id: string) {
    const caseItem = await this.caseRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!caseItem) throw new NotFoundException('Fraud case not found');
    return caseItem;
  }

  async resolveCase(
    orgId: string,
    id: string,
    actor: any,
    body: {
      resolution: string;
      summary: string;
      financial_loss: number;
      recovered_amount: number;
      lessons_learned?: string;
    },
  ) {
    const caseItem = await this.caseRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!caseItem) throw new NotFoundException('Fraud case not found');
    if (caseItem.status === 'closed') {
      throw new ConflictException('Case is already closed');
    }

    const resolution = requireEnum(body.resolution, 'resolution', [
      'confirmed_fraud',
      'false_positive',
      'policy_violation',
      'no_action',
    ]);

    caseItem.resolution = {
      resolution,
      summary: String(body.summary || '').slice(0, 2000),
      financial_loss: requireNumber(body.financial_loss, 'financial_loss', { min: 0 }) || 0,
      recovered_amount: requireNumber(body.recovered_amount, 'recovered_amount', { min: 0 }) || 0,
      resolved_by: actor.id || null,
      resolved_at: new Date().toISOString(),
      lessons_learned: body.lessons_learned || '',
    };
    caseItem.status = 'resolved';
    caseItem.closed_at = new Date();
    caseItem.total_financial_impact = caseItem.resolution.financial_loss;
    caseItem.total_recovered = caseItem.resolution.recovered_amount;
    caseItem.version += 1;

    const saved = await this.caseRepo.save(caseItem);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'fraud.case_resolve',
      resource_type: 'fraud_case',
      resource_id: saved.id,
      metadata: { resolution, financial_loss: body.financial_loss },
    });

    await this.webhooks?.dispatchEvent(orgId, 'fraud.case_resolved', {
      case_id: saved.id,
      case_number: saved.case_number,
      resolution,
      financial_loss: body.financial_loss,
    });

    return saved;
  }

  private getFieldValue(body: any, field: string): unknown {
    const parts = field.split('.');
    let value: any = body;
    for (const part of parts) {
      if (value === null || value === undefined) return undefined;
      value = value[part];
    }
    return value;
  }
}
