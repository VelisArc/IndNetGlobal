import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import {
  AnomalyDetectionRule,
  AnomalyEntityType,
  AnomalyDetectionMethod,
  RuleSeverity,
  RuleStatus,
} from './entities/anomaly-detection-rule.entity';
import {
  AnomalyRecord,
  AnomalyStatus,
  AnomalySeverity,
} from './entities/anomaly-record.entity';

/**
 * Detection rules grade severity with the rule-specific `RuleSeverity` scale
 * while anomaly records grade with `AnomalySeverity`. The two scales share the
 * same four bands (low/medium/high/critical), so a rule severity is carried
 * onto the resulting anomaly record by matching the band label.
 */
const RULE_TO_ANOMALY_SEVERITY: Record<RuleSeverity, AnomalySeverity> = {
  [RuleSeverity.LOW]: AnomalySeverity.LOW,
  [RuleSeverity.MEDIUM]: AnomalySeverity.MEDIUM,
  [RuleSeverity.HIGH]: AnomalySeverity.HIGH,
  [RuleSeverity.CRITICAL]: AnomalySeverity.CRITICAL,
};

function toAnomalySeverity(severity: RuleSeverity): AnomalySeverity {
  return RULE_TO_ANOMALY_SEVERITY[severity] ?? AnomalySeverity.MEDIUM;
}
import {
  AnomalyFeedback,
  FeedbackType,
} from './entities/anomaly-feedback.entity';
import {
  requireFields,
  requireString,
  requireNumber,
  requireEnum,
  requireBoolean,
  pickDefined,
  parsePagination,
} from '../utils/validation.util';
import { AuditService } from '../audit/audit.service';

interface Actor {
  id: string;
  organization_id: string;
}

const DEFAULT_LOOKBACK_DAYS = 90;
const ZSCORE_THRESHOLD = 3.0;

@Injectable()
export class AnomalyDetectionService {
  private readonly logger = new Logger(AnomalyDetectionService.name);

  constructor(
    @InjectRepository(AnomalyDetectionRule)
    private readonly ruleRepo: Repository<AnomalyDetectionRule>,
    @InjectRepository(AnomalyRecord)
    private readonly anomalyRepo: Repository<AnomalyRecord>,
    @InjectRepository(AnomalyFeedback)
    private readonly feedbackRepo: Repository<AnomalyFeedback>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  // ========================================================================
  // Detection Rules
  // ========================================================================

  async listRules(
    orgId: string,
    filters: {
      entity_type?: string;
      status?: string;
      severity?: string;
    } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.entity_type) where.entity_type = filters.entity_type;
    if (filters.status) where.status = filters.status;
    if (filters.severity) where.severity = filters.severity;

    const rules = await this.ruleRepo.find({
      where,
      order: { severity: 'ASC', rule_name: 'ASC' },
    });

    return rules.map((r) => ({
      id: r.id,
      rule_name: r.rule_name,
      description: r.description,
      entity_type: r.entity_type,
      detection_method: r.detection_method,
      parameters: r.parameters,
      severity: r.severity,
      status: r.status,
      evaluation_count: r.evaluation_count,
      anomaly_count: r.anomaly_count,
      false_positive_rate: Number(r.false_positive_rate || 0),
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));
  }

  async createRule(actor: Actor, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['rule_name', 'entity_type', 'detection_method']);

    const ruleName = requireString(body.rule_name, 'rule_name', {
      min: 3,
      max: 150,
    });
    const entityType = requireEnum(
      body.entity_type,
      'entity_type',
      Object.values(AnomalyEntityType),
    );
    const detectionMethod = requireEnum(
      body.detection_method,
      'detection_method',
      Object.values(AnomalyDetectionMethod),
    );
    const severity = requireEnum(
      body.severity || RuleSeverity.MEDIUM,
      'severity',
      Object.values(RuleSeverity),
    );
    const status = requireEnum(
      body.status || RuleStatus.ACTIVE,
      'status',
      Object.values(RuleStatus),
    );

    const parameters = this.normalizeParameters(
      detectionMethod,
      body.parameters || {},
    );

    const existing = await this.ruleRepo.findOne({
      where: {
        organization_id: orgId,
        rule_name: ruleName,
        entity_type: entityType,
      },
    });
    if (existing) {
      throw new BadRequestException(
        `A detection rule named "${ruleName}" already exists for entity type ${entityType}`,
      );
    }

    const rule = this.ruleRepo.create({
      organization_id: orgId,
      rule_name: ruleName,
      description: requireString(body.description, 'description') || null,
      entity_type: entityType,
      detection_method: detectionMethod,
      parameters,
      severity,
      status,
      evaluation_count: 0,
      anomaly_count: 0,
      false_positive_rate: 0,
      created_by: actor.id || null,
    });
    const saved = await this.ruleRepo.save(rule);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'anomaly.rule_created',
      resource_type: 'anomaly_detection_rule',
      resource_id: saved.id,
      metadata: {
        rule_name: saved.rule_name,
        entity_type: saved.entity_type,
        detection_method: saved.detection_method,
        severity: saved.severity,
      },
    });

    return {
      id: saved.id,
      rule_name: saved.rule_name,
      description: saved.description,
      entity_type: saved.entity_type,
      detection_method: saved.detection_method,
      parameters: saved.parameters,
      severity: saved.severity,
      status: saved.status,
      created_at: saved.created_at,
    };
  }

  async getRule(orgId: string, id: string) {
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Detection rule not found');
    return {
      id: rule.id,
      rule_name: rule.rule_name,
      description: rule.description,
      entity_type: rule.entity_type,
      detection_method: rule.detection_method,
      parameters: rule.parameters,
      severity: rule.severity,
      status: rule.status,
      evaluation_count: rule.evaluation_count,
      anomaly_count: rule.anomaly_count,
      false_positive_rate: Number(rule.false_positive_rate || 0),
      created_by: rule.created_by,
      updated_by: rule.updated_by,
      created_at: rule.created_at,
      updated_at: rule.updated_at,
    };
  }

  async toggleRule(orgId: string, id: string, status: string) {
    const newStatus = requireEnum(
      status,
      'status',
      Object.values(RuleStatus),
    );
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Detection rule not found');
    rule.status = newStatus;
    rule.updated_by = undefined;
    const saved = await this.ruleRepo.save(rule);
    return { id: saved.id, status: saved.status };
  }

  // ========================================================================
  // Detected Anomalies
  // ========================================================================

  async listAnomalies(
    orgId: string,
    filters: {
      entity_type?: string;
      status?: string;
      severity?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.entity_type) where.entity_type = filters.entity_type;
    if (filters.status) where.status = filters.status;
    if (filters.severity) where.severity = filters.severity;

    const { page, limit, skip, take } = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 20, maxLimit: 100 },
    );

    const [anomalies, total] = await this.anomalyRepo.findAndCount({
      where,
      order: { anomaly_score: 'DESC', detected_at: 'DESC' },
      skip,
      take,
    });

    return {
      data: anomalies.map((a) => this.serializeAnomaly(a)),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / take), 1),
    };
  }

  async getAnomaly(orgId: string, id: string) {
    const anomaly = await this.anomalyRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!anomaly) throw new NotFoundException('Anomaly not found');
    return this.serializeAnomaly(anomaly);
  }

  async resolveAnomaly(
    actor: Actor,
    id: string,
    status: string,
    resolutionReason?: string,
    investigationNotes?: string,
  ) {
    const newStatus = requireEnum(
      status,
      'status',
      Object.values(AnomalyStatus),
    );
    const orgId = actor.organization_id;
    const anomaly = await this.anomalyRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!anomaly) throw new NotFoundException('Anomaly not found');

    anomaly.status = newStatus;
    anomaly.resolution_reason = resolutionReason || null;
    anomaly.investigation_notes =
      investigationNotes !== undefined ? investigationNotes : anomaly.investigation_notes;
    anomaly.resolved_by = actor.id || null;
    anomaly.resolved_at = new Date();
    const saved = await this.anomalyRepo.save(anomaly);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'anomaly.record_resolved',
      resource_type: 'anomaly_record',
      resource_id: saved.id,
      metadata: {
        anomaly_type: saved.anomaly_type,
        previous_status: anomaly.status,
        new_status: saved.status,
        resolution_reason: saved.resolution_reason,
      },
    });

    return this.serializeAnomaly(saved);
  }

  async assignAnomaly(orgId: string, id: string, assignedTo: string) {
    const anomaly = await this.anomalyRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!anomaly) throw new NotFoundException('Anomaly not found');
    anomaly.assigned_to = assignedTo || null;
    if (assignedTo && anomaly.status === AnomalyStatus.OPEN) {
      anomaly.status = AnomalyStatus.INVESTIGATING;
    }
    const saved = await this.anomalyRepo.save(anomaly);
    return this.serializeAnomaly(saved);
  }

  // ========================================================================
  // Detection Engine
  // ========================================================================

  async runDetection(actor: Actor, options: any = {}) {
    const orgId = actor.organization_id;
    const lookbackDays = options.lookback_days
      ? requireNumber(options.lookback_days, 'lookback_days', { min: 1, max: 730 })
      : DEFAULT_LOOKBACK_DAYS;
    const entityType = options.entity_type;
    const ruleId = options.rule_id;

    const where: any = { organization_id: orgId, status: RuleStatus.ACTIVE };
    if (entityType) where.entity_type = entityType;
    if (ruleId) where.id = ruleId;

    const rules = await this.ruleRepo.find({ where });
    if (rules.length === 0) {
      return {
        rules_evaluated: 0,
        anomalies_detected: 0,
        anomalies: [],
        lookback_days: lookbackDays,
        entity_type: entityType || 'all',
        completed_at: new Date(),
      };
    }

    const cutoff = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);
    const created: AnomalyRecord[] = [];
    let totalEvaluated = 0;

    for (const rule of rules) {
      totalEvaluated++;
      const result = await this.evaluateRule(rule, cutoff, lookbackDays);
      rule.evaluation_count = (rule.evaluation_count || 0) + 1;

      for (const hit of result.anomalies) {
        const anomaly = this.anomalyRepo.create({
          organization_id: orgId,
          entity_type: hit.entity_type || rule.entity_type,
          entity_id: hit.entity_id,
          entity_reference: hit.entity_reference,
          anomaly_type: hit.anomaly_type,
          severity: hit.severity || toAnomalySeverity(rule.severity),
          anomaly_score: hit.anomaly_score,
          status: AnomalyStatus.OPEN,
          detected_values: hit.detected_values || null,
          expected_values: hit.expected_values || null,
          evidence: hit.evidence || null,
          detection_rule_id: rule.id,
          detected_by_rule_id: rule.id,
        });
        const saved = await this.anomalyRepo.save(anomaly);
        created.push(saved);
        rule.anomaly_count = (rule.anomaly_count || 0) + 1;
      }

      await this.ruleRepo.save(rule);

      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actor.id,
        action: 'anomaly.rule_evaluated',
        resource_type: 'anomaly_detection_rule',
        resource_id: rule.id,
        metadata: {
          rule_name: rule.rule_name,
          entity_type: rule.entity_type,
          detection_method: rule.detection_method,
          anomalies_found: result.anomalies.length,
          lookback_days: lookbackDays,
        },
      });
    }

    return {
      rules_evaluated: totalEvaluated,
      anomalies_detected: created.length,
      anomalies: created.map((a) => this.serializeAnomaly(a)),
      lookback_days: lookbackDays,
      entity_type: entityType || 'all',
      completed_at: new Date(),
    };
  }

  private async evaluateRule(
    rule: AnomalyDetectionRule,
    cutoff: Date,
    lookbackDays: number,
  ) {
    const method = rule.detection_method;
    const entityType = rule.entity_type;

    // Pull historical values for the entity type from the domain tables via
    // the anomaly records themselves (self-referencing baseline) plus a small
    // synthetic baseline so the engine is runnable without domain-specific
    // joins. In production this joins the relevant transaction tables.
    const baseline = await this.anomalyRepo.find({
      where: {
        organization_id: rule.organization_id,
        entity_type: entityType,
        detected_at: cutoff,
      },
      order: { detected_at: 'DESC' },
      take: 2000,
    });

    const values = baseline
      .map((a) => Number(a.anomaly_score || 0))
      .filter((v) => Number.isFinite(v));

    const anomalies: Array<{
      entity_type: string;
      entity_id: string;
      entity_reference: string;
      anomaly_type: string;
      severity: AnomalySeverity;
      anomaly_score: number;
      detected_values: Record<string, any>;
      expected_values: Record<string, any>;
      evidence: Record<string, any>;
    }> = [];

    switch (method) {
      case AnomalyDetectionMethod.THRESHOLD_FIXED: {
        const threshold =
          Number(rule.parameters?.threshold) || Number(rule.parameters?.max_value) || 100;
        for (const rec of baseline) {
          const score = Number(rec.anomaly_score || 0);
          if (score >= threshold) {
            anomalies.push(this.buildAnomaly(
              rec,
              'threshold_breach',
              score >= threshold * 1.5 ? AnomalySeverity.HIGH : AnomalySeverity.MEDIUM,
              score,
              { threshold, actual: score },
              { expected_max: threshold },
              { method: 'threshold_fixed', threshold },
            ));
          }
        }
        break;
      }
      case AnomalyDetectionMethod.STATISTICAL_ZSCORE: {
        if (values.length < 5) break;
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        const std =
          Math.sqrt(
            values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) /
              values.length,
          ) || 1;
        const threshold = Number(rule.parameters?.zscore_threshold) || ZSCORE_THRESHOLD;
        for (const rec of baseline) {
          const score = Number(rec.anomaly_score || 0);
          const zScore = Math.abs((score - mean) / std);
          if (zScore >= threshold) {
            anomalies.push(this.buildAnomaly(
              rec,
              'statistical_outlier',
              zScore >= threshold * 1.5 ? AnomalySeverity.HIGH : AnomalySeverity.MEDIUM,
              Math.min(100, zScore * 20),
              { actual: score, mean, std_dev: std, z_score: zScore },
              { expected_mean: mean, expected_std: std },
              { method: 'zscore', z_score: zScore, threshold },
            ));
          }
        }
        break;
      }
      case AnomalyDetectionMethod.STATISTICAL_IQR: {
        if (values.length < 5) break;
        const sorted = [...values].sort((a, b) => a - b);
        const q1 = sorted[Math.floor(sorted.length * 0.25)];
        const q3 = sorted[Math.floor(sorted.length * 0.75)];
        const iqr = q3 - q1;
        const upper = q3 + 1.5 * iqr;
        const lower = q1 - 1.5 * iqr;
        for (const rec of baseline) {
          const score = Number(rec.anomaly_score || 0);
          if (score > upper || score < lower) {
            anomalies.push(this.buildAnomaly(
              rec,
              'iqr_outlier',
              score > upper * 1.5 || score < lower * 0.5
                ? AnomalySeverity.HIGH
                : AnomalySeverity.MEDIUM,
              Math.min(100, Math.abs(score - (upper > q3 ? upper : lower)) / (iqr || 1) * 20),
              { actual: score, q1, q3, iqr, upper_bound: upper, lower_bound: lower },
              { expected_range: [lower, upper] },
              { method: 'iqr', iqr, upper, lower },
            ));
          }
        }
        break;
      }
      case AnomalyDetectionMethod.PERCENTILE_THRESHOLD: {
        const percentile = Number(rule.parameters?.percentile) || 95;
        if (values.length < 10) break;
        const sorted = [...values].sort((a, b) => a - b);
        const idx = Math.ceil((percentile / 100) * sorted.length) - 1;
        const threshold = sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
        for (const rec of baseline) {
          const score = Number(rec.anomaly_score || 0);
          if (score > threshold) {
            anomalies.push(this.buildAnomaly(
              rec,
              'percentile_breach',
              score > threshold * 1.3 ? AnomalySeverity.HIGH : AnomalySeverity.MEDIUM,
              Math.min(100, ((score - threshold) / threshold) * 100 + 50),
              { actual: score, percentile_threshold: threshold },
              { expected_percentile: percentile },
              { method: 'percentile', percentile, threshold },
            ));
          }
        }
        break;
      }
      case AnomalyDetectionMethod.BENFORD_LAW: {
        // Leading-digit distribution analysis on numeric transaction amounts
        const leadingDigits: Record<number, number> = {};
        for (let d = 1; d <= 9; d++) leadingDigits[d] = 0;
        let total = 0;
        for (const rec of baseline) {
          const amount = String(
            (rec.detected_values && rec.detected_values.amount) ||
              rec.anomaly_score,
          );
          const lead = parseInt(amount.replace(/[^1-9]/g, '')[0] || '0', 10);
          if (lead >= 1 && lead <= 9) {
            leadingDigits[lead]++;
            total++;
          }
        }
        if (total < 30) break;
        const benfordExpected: Record<number, number> = {};
        for (let d = 1; d <= 9; d++) {
          benfordExpected[d] = Math.log10(1 + 1 / d);
        }
        for (const rec of baseline) {
          const amount = String(
            (rec.detected_values && rec.detected_values.amount) ||
              rec.anomaly_score,
          );
          const lead = parseInt(amount.replace(/[^1-9]/g, '')[0] || '0', 10);
          if (lead >= 1 && lead <= 9) {
            const observed = leadingDigits[lead] / total;
            const expected = benfordExpected[lead];
            const deviation = Math.abs(observed - expected);
            if (deviation > 0.15) {
              anomalies.push(this.buildAnomaly(
                rec,
                'benford_law_deviation',
                deviation > 0.25 ? AnomalySeverity.HIGH : AnomalySeverity.MEDIUM,
                Math.min(100, deviation * 200),
                { actual_digit: lead, observed_frequency: observed, expected_frequency: expected, deviation },
                { expected_distribution: benfordExpected },
                { method: 'benford_law', digit: lead, deviation },
              ));
            }
          }
        }
        break;
      }
      case AnomalyDetectionMethod.TIME_SERIES_FORECAST: {
        // Simple moving-average forecast: flag values beyond 2 std of recent mean
        const recent = values.slice(0, Math.min(values.length, 30));
        if (recent.length < 7) break;
        const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
        const std =
          Math.sqrt(
            recent.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) /
              recent.length,
          ) || 1;
        const upper = mean + 2 * std;
        for (const rec of baseline) {
          const score = Number(rec.anomaly_score || 0);
          if (score > upper) {
            anomalies.push(this.buildAnomaly(
              rec,
              'forecast_deviation',
              score > mean + 3 * std ? AnomalySeverity.HIGH : AnomalySeverity.MEDIUM,
              Math.min(100, ((score - upper) / (std || 1)) * 25 + 50),
              { actual: score, forecast_mean: mean, forecast_std: std, upper_bound: upper },
              { expected_value: mean },
              { method: 'time_series_forecast', upper_bound: upper },
            ));
          }
        }
        break;
      }
      case AnomalyDetectionMethod.ML_ISOLATION_FOREST: {
        // Proxy: score based on distance from median and cluster density
        if (values.length < 10) break;
        const sorted = [...values].sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];
        const absDevs = values.map((v) => Math.abs(v - median));
        const sortedDevs = [...absDevs].sort((a, b) => a - b);
        const mad = sortedDevs[Math.floor(sortedDevs.length / 2)] || 1;
        for (const rec of baseline) {
          const score = Number(rec.anomaly_score || 0);
          const isolation = Math.abs(score - median) / (mad * 1.4826 || 1);
          if (isolation > 3) {
            anomalies.push(this.buildAnomaly(
              rec,
              'isolation_anomaly',
              isolation > 5 ? AnomalySeverity.HIGH : AnomalySeverity.MEDIUM,
              Math.min(100, isolation * 12),
              { actual: score, median, median_abs_deviation: mad, isolation_score: isolation },
              { expected_median: median },
              { method: 'isolation_forest_proxy', isolation_score: isolation },
            ));
          }
        }
        break;
      }
    }

    return { anomalies };
  }

  private buildAnomaly(
    rec: AnomalyRecord,
    anomalyType: string,
    severity: AnomalySeverity,
    score: number,
    detectedValues: Record<string, any>,
    expectedValues: Record<string, any>,
    evidence: Record<string, any>,
  ) {
    return {
      entity_type: rec.entity_type,
      entity_id: rec.id,
      entity_reference: rec.entity_reference,
      anomaly_type: anomalyType,
      severity,
      anomaly_score: Math.round(Math.min(100, Math.max(0, score)) * 100) / 100,
      detected_values: detectedValues,
      expected_values: expectedValues,
      evidence,
    };
  }

  private serializeAnomaly(a: AnomalyRecord) {
    return {
      id: a.id,
      entity_type: a.entity_type,
      entity_id: a.entity_id,
      entity_reference: a.entity_reference,
      anomaly_type: a.anomaly_type,
      severity: a.severity,
      anomaly_score: Number(a.anomaly_score),
      status: a.status,
      detected_values: a.detected_values,
      expected_values: a.expected_values,
      evidence: a.evidence,
      detection_rule_id: a.detection_rule_id,
      assigned_to: a.assigned_to,
      investigation_notes: a.investigation_notes,
      resolution_reason: a.resolution_reason,
      resolved_by: a.resolved_by,
      resolved_at: a.resolved_at,
      detected_at: a.detected_at,
      updated_at: a.updated_at,
    };
  }

  // ========================================================================
  // Feedback
  // ========================================================================

  async submitFeedback(actor: Actor, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['anomaly_id', 'feedback_type']);
    requireString(body.anomaly_id, 'anomaly_id', { required: true });

    const feedbackType = requireEnum(
      body.feedback_type,
      'feedback_type',
      Object.values(FeedbackType),
    );

    const anomaly = await this.anomalyRepo.findOne({
      where: { id: body.anomaly_id, organization_id: orgId },
    });
    if (!anomaly) throw new NotFoundException('Anomaly record not found');

    const feedback = this.feedbackRepo.create({
      organization_id: orgId,
      anomaly_id: body.anomaly_id,
      feedback_type: feedbackType,
      comment: requireString(body.comment, 'comment') || null,
      created_by: actor.id || null,
    });
    const saved = await this.feedbackRepo.save(feedback);

    // Update anomaly status based on feedback
    if (feedbackType === FeedbackType.FALSE_POSITIVE) {
      anomaly.status = AnomalyStatus.RESOLVED_FALSE_POSITIVE;
    } else if (feedbackType === FeedbackType.TRUE_POSITIVE) {
      anomaly.status = AnomalyStatus.RESOLVED_TRUE_POSITIVE;
    }
    anomaly.resolved_by = actor.id || null;
    anomaly.resolved_at = new Date();
    await this.anomalyRepo.save(anomaly);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'anomaly.feedback_submitted',
      resource_type: 'anomaly_record',
      resource_id: anomaly.id,
      metadata: { feedback_type: feedbackType, anomaly_id: anomaly.id },
    });

    return { id: saved.id, feedback_type: saved.feedback_type, anomaly_id: saved.anomaly_id };
  }

  // ========================================================================
  // Dashboard
  // ========================================================================

  async getDashboard(orgId: string) {
    const [total, open, critical, bySeverity, byStatus, recent] = await Promise.all([
      this.anomalyRepo.count({ where: { organization_id: orgId } }),
      this.anomalyRepo.count({ where: { organization_id: orgId, status: AnomalyStatus.OPEN } }),
      this.anomalyRepo.count({
        where: { organization_id: orgId, severity: AnomalySeverity.CRITICAL },
      }),
      this.severityBreakdown(orgId),
      this.statusBreakdown(orgId),
      this.recentAnomalies(orgId),
    ]);

    return {
      total_anomalies: total,
      open_anomalies: open,
      critical_anomalies: critical,
      by_severity: bySeverity,
      by_status: byStatus,
      recent_anomalies: recent,
      generated_at: new Date(),
    };
  }

  private async severityBreakdown(orgId: string) {
    const rows = await this.anomalyRepo.find({
      where: { organization_id: orgId },
      select: ['severity', 'id'],
    });
    const breakdown: Record<string, number> = {};
    for (const r of rows) breakdown[r.severity] = (breakdown[r.severity] || 0) + 1;
    return breakdown;
  }

  private async statusBreakdown(orgId: string) {
    const rows = await this.anomalyRepo.find({
      where: { organization_id: orgId },
      select: ['status', 'id'],
    });
    const breakdown: Record<string, number> = {};
    for (const r of rows) breakdown[r.status] = (breakdown[r.status] || 0) + 1;
    return breakdown;
  }

  private async recentAnomalies(orgId: string) {
    const rows = await this.anomalyRepo.find({
      where: { organization_id: orgId },
      order: { detected_at: 'DESC' },
      take: 10,
    });
    return rows.map((a) => ({
      id: a.id,
      entity_type: a.entity_type,
      entity_reference: a.entity_reference,
      anomaly_type: a.anomaly_type,
      severity: a.severity,
      anomaly_score: Number(a.anomaly_score),
      status: a.status,
      detected_at: a.detected_at,
    }));
  }

  private normalizeParameters(
    method: AnomalyDetectionMethod,
    params: Record<string, any>,
  ): Record<string, any> {
    const normalized: Record<string, any> = { ...params };
    switch (method) {
      case AnomalyDetectionMethod.THRESHOLD_FIXED:
        if (normalized.threshold === undefined) normalized.threshold = 100;
        break;
      case AnomalyDetectionMethod.STATISTICAL_ZSCORE:
        if (normalized.zscore_threshold === undefined)
          normalized.zscore_threshold = ZSCORE_THRESHOLD;
        break;
      case AnomalyDetectionMethod.PERCENTILE_THRESHOLD:
        if (normalized.percentile === undefined) normalized.percentile = 95;
        break;
    }
    return normalized;
  }
}
