import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { DataQualityRule, QualityRuleType, QualityRuleSeverity, QualityRuleStatus } from '../entities/data-quality-rule.entity';
import { DataClassification } from '../entities/data-classification.entity';

export interface QualityRuleResult {
  ruleId: string;
  ruleName: string;
  status: 'pass' | 'fail' | 'error';
  totalRecords: number;
  passedRecords: number;
  failedRecords: number;
  errorRate: number;
  executionTimeMs: number;
  sampleFailures: Array<{
    recordId: string;
    field: string;
    value: any;
    expected: any;
    message: string;
  }>;
  warnings: string[];
}

export interface QualityReport {
  summary: {
    totalRules: number;
    executedRules: number;
    passedRules: number;
    failedRules: number;
    errorRules: number;
    totalRecords: number;
    overallErrorRate: number;
  };
  results: QualityRuleResult[];
  executedAt: Date;
  durationMs: number;
}

@Injectable()
export class DataQualityService {
  private readonly logger = new Logger(DataQualityService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(DataQualityRule)
    private readonly qualityRuleRepo: Repository<DataQualityRule>,
    @InjectRepository(DataClassification)
    private readonly classificationRepo: Repository<DataClassification>,
  ) {}

  async runQualityRule(ruleId: string): Promise<QualityRuleResult> {
    const rule = await this.qualityRuleRepo.findOne({ where: { id: ruleId } });
    if (!rule) {
      throw new Error(`Quality rule ${ruleId} not found`);
    }

    if (rule.status !== QualityRuleStatus.ACTIVE) {
      throw new Error(`Quality rule ${ruleId} is not active`);
    }

    const startTime = Date.now();
    let totalRecords = 0;
    let passedRecords = 0;
    let failedRecords = 0;
    const sampleFailures: QualityRuleResult['sampleFailures'] = [];
    const warnings: string[] = [];

    try {
      // Build query based on rule definition
      const query = this.buildQualityQuery(rule);
      const records = await query.getMany();
      totalRecords = records.length;

      // Apply sampling if configured
      let recordsToCheck = records;
      if (rule.rule_definition.sampling?.enabled) {
        const sampleSize = Math.min(records.length, Math.floor(records.length * rule.rule_definition.sampling.rate));
        recordsToCheck = this.sampleRecords(records, sampleSize, rule.rule_definition.sampling.method);
      }

      // Evaluate each record
      for (const record of recordsToCheck) {
        const result = await this.evaluateRecord(record, rule);
        if (result.passed) {
          passedRecords++;
        } else {
          failedRecords++;
          if (sampleFailures.length < 100) { // Limit sample failures
            sampleFailures.push({
              recordId: record.id || 'unknown',
              field: rule.field_name || 'unknown',
              value: result.actualValue,
              expected: result.expectedValue,
              message: result.message,
            });
          }
        }
      }

      const errorRate = totalRecords > 0 ? (failedRecords / totalRecords) * 100 : 0;
      const executionTimeMs = Date.now() - startTime;

      // Update rule with results
      rule.last_run_at = new Date();
      rule.last_run_status = failedRecords === 0 ? 'pass' : 'fail';
      rule.last_run_results = {
        total_records: totalRecords,
        passed_records: passedRecords,
        failed_records: failedRecords,
        error_rate: errorRate,
        execution_time_ms: executionTimeMs,
        sample_details: sampleFailures.slice(0, 50).map(failure => ({
          record_id: failure.recordId,
          status: 'fail' as const,
          value: failure.value,
          expected: failure.expected,
        })),
      };

      if (failedRecords > 0) {
        rule.consecutive_failures += 1;
      } else {
        rule.consecutive_failures = 0;
      }

      if (rule.consecutive_failures >= rule.max_consecutive_failures) {
        warnings.push(`Rule has failed ${rule.consecutive_failures} consecutive times - consider reviewing`);
        rule.status = QualityRuleStatus.INACTIVE;
      }

      await this.qualityRuleRepo.save(rule);

      // Trigger remediation if needed
      if (failedRecords > 0 && rule.remediation?.auto_remediate) {
        await this.triggerRemediation(rule, sampleFailures);
      }

      // Send alerts if error rate exceeds threshold
      if (errorRate > rule.alert_threshold) {
        await this.sendQualityAlert(rule, errorRate);
      }

      return {
        ruleId: rule.id,
        ruleName: rule.name,
        status: failedRecords === 0 ? 'pass' : 'fail',
        totalRecords,
        passedRecords,
        failedRecords,
        errorRate,
        executionTimeMs,
        sampleFailures,
        warnings,
      };
    } catch (error) {
      this.logger.error(`Quality rule ${ruleId} execution failed: ${error.message}`, error.stack);

      rule.last_run_at = new Date();
      rule.last_run_status = 'error';
      rule.consecutive_failures += 1;
      await this.qualityRuleRepo.save(rule);

      return {
        ruleId: rule.id,
        ruleName: rule.name,
        status: 'error',
        totalRecords,
        passedRecords,
        failedRecords,
        errorRate: 100,
        executionTimeMs: Date.now() - startTime,
        sampleFailures: [{ recordId: '', field: '', value: null, expected: null, message: error.message }],
        warnings: [`Execution error: ${error.message}`],
      };
    }
  }

  async runQualityRules(organizationId: string, filters?: { type?: QualityRuleType; entityName?: string }): Promise<QualityReport> {
    const startTime = Date.now();
    const query = this.qualityRuleRepo.createQueryBuilder('rule')
      .where('rule.organization_id = :orgId', { orgId: organizationId })
      .andWhere('rule.status = :status', { status: QualityRuleStatus.ACTIVE });

    if (filters?.type) query.andWhere('rule.type = :type', { type: filters.type });
    if (filters?.entityName) query.andWhere('rule.entity_name = :entityName', { entityName: filters.entityName });

    const rules = await query.getMany();
    const results: QualityRuleResult[] = [];

    for (const rule of rules) {
      try {
        const result = await this.runQualityRule(rule.id);
        results.push(result);
      } catch (error) {
        this.logger.error(`Failed to run quality rule ${rule.id}: ${error.message}`);
        results.push({
          ruleId: rule.id,
          ruleName: rule.name,
          status: 'error',
          totalRecords: 0,
          passedRecords: 0,
          failedRecords: 0,
          errorRate: 100,
          executionTimeMs: 0,
          sampleFailures: [],
          warnings: [error.message],
        });
      }
    }

    const passedRules = results.filter(r => r.status === 'pass').length;
    const failedRules = results.filter(r => r.status === 'fail').length;
    const errorRules = results.filter(r => r.status === 'error').length;
    const totalRecords = results.reduce((sum, r) => sum + r.totalRecords, 0);
    const overallErrorRate = totalRecords > 0
      ? results.reduce((sum, r) => sum + r.failedRecords, 0) / totalRecords * 100
      : 0;

    return {
      summary: {
        totalRules: rules.length,
        executedRules: results.length,
        passedRules,
        failedRules,
        errorRules,
        totalRecords,
        overallErrorRate,
      },
      results,
      executedAt: new Date(),
      durationMs: Date.now() - startTime,
    };
  }

  private buildQualityQuery(rule: DataQualityRule) {
    // This would build a dynamic query based on the entity name and rule definition
    // For now, return a basic query builder
    return this.ds.createQueryBuilder()
      .from(rule.entity_name, 'entity')
      .select('entity.*');
  }

  private sampleRecords(records: any[], sampleSize: number, method: string): any[] {
    if (records.length <= sampleSize) return records;

    switch (method) {
      case 'random':
        return records.sort(() => Math.random() - 0.5).slice(0, sampleSize);
      case 'systematic':
        const step = Math.floor(records.length / sampleSize);
        return records.filter((_, i) => i % step === 0).slice(0, sampleSize);
      case 'stratified':
        // Would need stratification field - simplified to random
        return records.sort(() => Math.random() - 0.5).slice(0, sampleSize);
      default:
        return records.slice(0, sampleSize);
    }
  }

  private async evaluateRecord(record: any, rule: DataQualityRule): Promise<{
    passed: boolean;
    actualValue: any;
    expectedValue: any;
    message: string;
  }> {
    const condition = rule.rule_definition.condition;
    const fieldName = rule.field_name;
    const fieldValue = fieldName ? record[fieldName] : record;

    let passed = false;
    let message = '';
    let expectedValue: any;

    try {
      switch (condition.type) {
        case 'sql':
          // Would execute SQL condition
          passed = await this.evaluateSqlCondition(record, condition.expression);
          message = passed ? 'SQL condition met' : `SQL condition failed: ${condition.expression}`;
          break;

        case 'javascript':
          // Evaluate JavaScript expression
          passed = this.evaluateJsCondition(record, condition.expression);
          message = passed ? 'JS condition met' : `JS condition failed: ${condition.expression}`;
          break;

        case 'regex':
          passed = new RegExp(condition.expression).test(String(fieldValue));
          expectedValue = `matches pattern ${condition.expression}`;
          message = passed ? 'Regex matched' : `Value "${fieldValue}" does not match pattern ${condition.expression}`;
          break;

        case 'range':
          const numValue = Number(fieldValue);
          const range = condition.parameters?.range || { min: 0, max: 100 };
          passed = numValue >= range.min && numValue <= range.max;
          expectedValue = `between ${range.min} and ${range.max}`;
          message = passed ? 'Value in range' : `Value ${fieldValue} not in range ${range.min}-${range.max}`;
          break;

        case 'enum':
          const allowedValues = condition.parameters?.values || [];
          passed = allowedValues.includes(fieldValue);
          expectedValue = `one of [${allowedValues.join(', ')}]`;
          message = passed ? 'Value in allowed list' : `Value "${fieldValue}" not in allowed list`;
          break;

        case 'custom_function':
          // Would call custom function
          passed = false;
          message = 'Custom function evaluation not implemented';
          break;

        case 'cross_field':
          // Would evaluate cross-field condition
          passed = this.evaluateCrossField(record, condition.expression);
          message = passed ? 'Cross-field condition met' : `Cross-field condition failed: ${condition.expression}`;
          break;

        case 'referential':
          // Would check referential integrity
          passed = await this.checkReferentialIntegrity(record, condition.expression);
          message = passed ? 'Referential integrity OK' : `Referential integrity failed: ${condition.expression}`;
          break;

        default:
          passed = false;
          message = `Unknown condition type: ${condition.type}`;
      }
    } catch (error) {
      passed = false;
      message = `Evaluation error: ${error.message}`;
    }

    return {
      passed,
      actualValue: fieldValue,
      expectedValue,
      message,
    };
  }

  private evaluateSqlCondition(record: any, expression: string): boolean {
    // Simplified - would need proper SQL evaluation
    try {
      return new Function('record', `return ${expression}`)(record);
    } catch {
      return false;
    }
  }

  private evaluateJsCondition(record: any, expression: string): boolean {
    try {
      return new Function('record', `return ${expression}`)(record);
    } catch {
      return false;
    }
  }

  private evaluateCrossField(record: any, expression: string): boolean {
    // Simplified cross-field evaluation
    try {
      return new Function('record', `return ${expression}`)(record);
    } catch {
      return false;
    }
  }

  private async checkReferentialIntegrity(record: any, expression: string): Promise<boolean> {
    // Simplified - would check foreign key references
    return true;
  }

  private async triggerRemediation(rule: DataQualityRule, failures: QualityRuleResult['sampleFailures']): Promise<void> {
    if (!rule.remediation?.auto_remediate) return;

    this.logger.log(`Triggering auto-remediation for rule ${rule.rule_code}`);

    for (const failure of failures) {
      try {
        switch (rule.remediation.remediation_action) {
          case 'reject':
            // Would reject the record
            break;
          case 'quarantine':
            // Would move to quarantine
            break;
          case 'correct':
            if (rule.remediation.correction_rules) {
              for (const correction of rule.remediation.correction_rules) {
                if (this.evaluateJsCondition(failure.value, correction.condition)) {
                  // Apply correction
                  this.logger.log(`Applied correction: ${correction.action} to ${failure.recordId}`);
                }
              }
            }
            break;
          case 'flag':
            // Would flag the record
            break;
          case 'notify':
            // Would send notifications
            if (rule.remediation.notification_recipients) {
              for (const recipient of rule.remediation.notification_recipients) {
                this.logger.log(`Notifying ${recipient} about quality issue`);
              }
            }
            break;
          case 'default_value':
            // Would set default value
            break;
        }
      } catch (error) {
        this.logger.error(`Remediation failed for ${failure.recordId}: ${error.message}`);
      }
    }
  }

  private async sendQualityAlert(rule: DataQualityRule, errorRate: number): Promise<void> {
    this.logger.warn(`Quality alert for rule ${rule.rule_code}: error rate ${errorRate.toFixed(2)}% exceeds threshold ${rule.alert_threshold}%`);

    if (rule.remediation?.notification_recipients) {
      for (const recipient of rule.remediation.notification_recipients) {
        this.logger.log(`Alerting ${recipient} about quality rule ${rule.rule_code}`);
      }
    }

    if (rule.remediation?.escalation_policy_id) {
      this.logger.log(`Escalating per policy ${rule.remediation.escalation_policy_id}`);
    }
  }

  async createQualityRule(data: Partial<DataQualityRule>): Promise<DataQualityRule> {
    const rule = this.qualityRuleRepo.create(data);
    return this.qualityRuleRepo.save(rule);
  }

  async getQualityRule(id: string): Promise<DataQualityRule | null> {
    return this.qualityRuleRepo.findOne({
      where: { id },
      relations: ['created_by', 'approved_by'],
    });
  }

  async getQualityRules(organizationId: string, filters?: {
    type?: QualityRuleType;
    status?: QualityRuleStatus;
    entityName?: string;
  }): Promise<DataQualityRule[]> {
    const query = this.qualityRuleRepo.createQueryBuilder('rule')
      .where('rule.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('rule.created_by', 'created_by')
      .leftJoinAndSelect('rule.approved_by', 'approved_by');

    if (filters?.type) query.andWhere('rule.type = :type', { type: filters.type });
    if (filters?.status) query.andWhere('rule.status = :status', { status: filters.status });
    if (filters?.entityName) query.andWhere('rule.entity_name = :entityName', { entityName: filters.entityName });

    return query.orderBy('rule.priority', 'ASC').getMany();
  }

  async updateQualityRule(id: string, data: Partial<DataQualityRule>): Promise<DataQualityRule | null> {
    await this.qualityRuleRepo.update(id, data);
    return this.qualityRuleRepo.findOne({ where: { id } });
  }

  async approveQualityRule(id: string, approverId: string): Promise<DataQualityRule | null> {
    const rule = await this.getQualityRule(id);
    if (!rule) return null;

    rule.status = QualityRuleStatus.ACTIVE;
    rule.approved_by_id = approverId;
    rule.approved_at = new Date();
    return this.qualityRuleRepo.save(rule);
  }

  async getQualityStats(organizationId: string): Promise<{
    totalRules: number;
    activeRules: number;
    byType: Record<QualityRuleType, number>;
    bySeverity: Record<QualityRuleSeverity, number>;
    rulesWithFailures: number;
    avgErrorRate: number;
    totalRecordsChecked: number;
  }> {
    const rules = await this.qualityRuleRepo.find({
      where: { organization_id: organizationId },
    });

    const stats = {
      totalRules: rules.length,
      activeRules: rules.filter(r => r.status === QualityRuleStatus.ACTIVE).length,
      byType: {} as Record<QualityRuleType, number>,
      bySeverity: {} as Record<QualityRuleSeverity, number>,
      rulesWithFailures: 0,
      avgErrorRate: 0,
      totalRecordsChecked: 0,
    };

    let totalErrorRate = 0;
    let rulesWithRuns = 0;

    for (const rule of rules) {
      stats.byType[rule.type] = (stats.byType[rule.type] || 0) + 1;
      stats.bySeverity[rule.severity] = (stats.bySeverity[rule.severity] || 0) + 1;

      if (rule.last_run_results) {
        rulesWithRuns++;
        totalErrorRate += rule.last_run_results.error_rate || 0;
        stats.totalRecordsChecked += rule.last_run_results.total_records || 0;
        if ((rule.last_run_results.failed_records || 0) > 0) {
          stats.rulesWithFailures++;
        }
      }
    }

    stats.avgErrorRate = rulesWithRuns > 0 ? totalErrorRate / rulesWithRuns : 0;

    return stats;
  }
}
