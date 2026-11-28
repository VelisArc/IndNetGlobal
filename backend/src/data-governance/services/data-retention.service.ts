import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { DataRetentionPolicy, RetentionAction, RetentionTrigger, RetentionPolicyStatus } from '../entities/data-retention-policy.entity';
import { DataClassification } from '../entities/data-classification.entity';

export interface RetentionExecutionResult {
  policyId: string;
  policyName: string;
  status: 'success' | 'failed' | 'partial';
  totalRecordsEvaluated: number;
  recordsActioned: number;
  recordsSkipped: number;
  recordsFailed: number;
  errors: Array<{ recordId: string; error: string }>;
  executionTimeMs: number;
  actionedRecordIds: string[];
}

export interface RetentionReport {
  summary: {
    totalPolicies: number;
    executedPolicies: number;
    successfulPolicies: number;
    failedPolicies: number;
    totalRecordsEvaluated: number;
    totalRecordsActioned: number;
    totalRecordsSkipped: number;
    totalRecordsFailed: number;
  };
  results: RetentionExecutionResult[];
  executedAt: Date;
  durationMs: number;
}

@Injectable()
export class DataRetentionService {
  private readonly logger = new Logger(DataRetentionService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(DataRetentionPolicy)
    private readonly retentionPolicyRepo: Repository<DataRetentionPolicy>,
    @InjectRepository(DataClassification)
    private readonly classificationRepo: Repository<DataClassification>,
  ) {}

  async executePolicy(policyId: string): Promise<RetentionExecutionResult> {
    const policy = await this.retentionPolicyRepo.findOne({ where: { id: policyId } });
    if (!policy) {
      throw new Error(`Retention policy ${policyId} not found`);
    }

    if (policy.status !== RetentionPolicyStatus.ACTIVE) {
      throw new Error(`Retention policy ${policyId} is not active`);
    }

    const startTime = Date.now();
    let totalRecordsEvaluated = 0;
    let recordsActioned = 0;
    let recordsSkipped = 0;
    let recordsFailed = 0;
    const errors: Array<{ recordId: string; error: string }> = [];
    const actionedRecordIds: string[] = [];

    try {
      // Build query to find records eligible for retention action
      const query = this.buildRetentionQuery(policy);
      const records = await query.getMany();
      totalRecordsEvaluated = records.length;

      this.logger.log(`Executing retention policy ${policy.policy_code} on ${totalRecordsEvaluated} records`);

      // Process records in batches
      const batchSize = policy.schedule?.batch_size || 100;
      for (let i = 0; i < records.length; i += batchSize) {
        const batch = records.slice(i, i + batchSize);

        for (const record of batch) {
          try {
            // Check legal hold
            if (!policy.legal_hold_exempt && await this.isUnderLegalHold(record)) {
              recordsSkipped++;
              continue;
            }

            // Check grace period
            if (!this.isPastGracePeriod(record, policy)) {
              recordsSkipped++;
              continue;
            }

            // Apply retention action
            const actionResult = await this.applyRetentionAction(record, policy);
            if (actionResult.success) {
              recordsActioned++;
              actionedRecordIds.push(record.id);
            } else {
              recordsFailed++;
              errors.push({ recordId: record.id, error: actionResult.error || 'Unknown error' });
            }
          } catch (error) {
            recordsFailed++;
            errors.push({ recordId: record.id, error: error.message });
          }
        }

        // Rate limiting between batches
        if (policy.schedule?.batch_window) {
          await this.waitForBatchWindow(policy.schedule.batch_window);
        }
      }

      const executionTimeMs = Date.now() - startTime;

      // Update policy with results
      policy.last_run_at = new Date();
      policy.last_run_status = recordsFailed === 0 ? 'success' : recordsActioned === 0 ? 'failed' : 'partial';
      policy.last_run_results = {
        total_records_evaluated: totalRecordsEvaluated,
        records_actioned: recordsActioned,
        records_skipped: recordsSkipped,
        records_failed: recordsFailed,
        errors: errors.slice(0, 100).map(({ recordId, error }) => ({ record_id: recordId, error })),
        execution_time_ms: executionTimeMs,
      };

      // Schedule next run
      if (policy.schedule?.cron_expression) {
        policy.next_run_at = this.getNextCronRun(policy.schedule.cron_expression);
      }

      await this.retentionPolicyRepo.save(policy);

      return {
        policyId: policy.id,
        policyName: policy.name,
        status: recordsFailed === 0 ? 'success' : recordsActioned === 0 ? 'failed' : 'partial',
        totalRecordsEvaluated,
        recordsActioned,
        recordsSkipped,
        recordsFailed,
        errors,
        executionTimeMs,
        actionedRecordIds,
      };
    } catch (error) {
      this.logger.error(`Retention policy ${policyId} execution failed: ${error.message}`, error.stack);

      policy.last_run_at = new Date();
      policy.last_run_status = 'failed';
      policy.last_run_results = {
        total_records_evaluated: totalRecordsEvaluated,
        records_actioned: recordsActioned,
        records_skipped: recordsSkipped,
        records_failed: recordsFailed,
        errors: [...errors.map(({ recordId, error: message }) => ({ record_id: recordId, error: message })), { record_id: '', error: error.message }],
        execution_time_ms: Date.now() - startTime,
      };
      await this.retentionPolicyRepo.save(policy);

      throw error;
    }
  }

  async executeAllPolicies(organizationId: string): Promise<RetentionReport> {
    const startTime = Date.now();
    const policies = await this.retentionPolicyRepo.find({
      where: { organization_id: organizationId, status: RetentionPolicyStatus.ACTIVE },
    });

    const results: RetentionExecutionResult[] = [];

    for (const policy of policies) {
      try {
        const result = await this.executePolicy(policy.id);
        results.push(result);
      } catch (error) {
        this.logger.error(`Failed to execute retention policy ${policy.id}: ${error.message}`);
        results.push({
          policyId: policy.id,
          policyName: policy.name,
          status: 'failed',
          totalRecordsEvaluated: 0,
          recordsActioned: 0,
          recordsSkipped: 0,
          recordsFailed: 0,
          errors: [{ recordId: '', error: error.message }],
          executionTimeMs: 0,
          actionedRecordIds: [],
        });
      }
    }

    const successfulPolicies = results.filter(r => r.status === 'success').length;
    const failedPolicies = results.filter(r => r.status === 'failed').length;

    return {
      summary: {
        totalPolicies: policies.length,
        executedPolicies: results.length,
        successfulPolicies,
        failedPolicies,
        totalRecordsEvaluated: results.reduce((sum, r) => sum + r.totalRecordsEvaluated, 0),
        totalRecordsActioned: results.reduce((sum, r) => sum + r.recordsActioned, 0),
        totalRecordsSkipped: results.reduce((sum, r) => sum + r.recordsSkipped, 0),
        totalRecordsFailed: results.reduce((sum, r) => sum + r.recordsFailed, 0),
      },
      results,
      executedAt: new Date(),
      durationMs: Date.now() - startTime,
    };
  }

  private buildRetentionQuery(policy: DataRetentionPolicy) {
    // This would build a dynamic query based on the entity and filter conditions
    // For now, return a basic query builder
    let query = this.ds.createQueryBuilder()
      .from(policy.entity_name, 'entity')
      .select('entity.*');

    // Apply filter conditions
    if (policy.filter_conditions) {
      for (const [field, value] of Object.entries(policy.filter_conditions)) {
        query.andWhere(`entity.${field} = :${field}`, { [field]: value });
      }
    }

    // Apply retention trigger
    const triggerDate = this.calculateTriggerDate(policy);
    if (triggerDate) {
      const dateField = policy.trigger_date_field || 'created_at';
      query.andWhere(`entity.${dateField} <= :triggerDate`, { triggerDate });
    }

    return query;
  }

  private calculateTriggerDate(policy: DataRetentionPolicy): Date | null {
    const now = new Date();
    switch (policy.trigger_type) {
      case RetentionTrigger.CREATION_DATE:
      case RetentionTrigger.LAST_MODIFIED:
      case RetentionTrigger.LAST_ACCESSED:
        return new Date(now.getTime() - policy.retention_period_days * 24 * 60 * 60 * 1000);
      case RetentionTrigger.CUSTOM_DATE_FIELD:
        // Would use custom field
        return new Date(now.getTime() - policy.retention_period_days * 24 * 60 * 60 * 1000);
      case RetentionTrigger.BUSINESS_EVENT:
      case RetentionTrigger.CONTRACT_END:
      case RetentionTrigger.EMPLOYEE_TERMINATION:
        // Would need event-based lookup
        return null;
      default:
        return new Date(now.getTime() - policy.retention_period_days * 24 * 60 * 60 * 1000);
    }
  }

  private async isUnderLegalHold(record: any): Promise<boolean> {
    // Check if record is under legal hold
    // Would integrate with legal hold system
    return record.legal_hold === true || record.legalHold === true;
  }

  private isPastGracePeriod(record: any, policy: DataRetentionPolicy): boolean {
    if (policy.grace_period_days <= 0) return true;

    const triggerDate = this.calculateTriggerDate(policy);
    if (!triggerDate) return false;

    const graceEndDate = new Date(triggerDate.getTime() + policy.grace_period_days * 24 * 60 * 60 * 1000);
    return new Date() > graceEndDate;
  }

  private async applyRetentionAction(record: any, policy: DataRetentionPolicy): Promise<{ success: boolean; error?: string }> {
    try {
      switch (policy.action) {
        case RetentionAction.DELETE:
          return await this.deleteRecord(record, policy);
        case RetentionAction.ARCHIVE:
          return await this.archiveRecord(record, policy);
        case RetentionAction.ANONYMIZE:
          return await this.anonymizeRecord(record, policy);
        case RetentionAction.MASK:
          return await this.maskRecord(record, policy);
        case RetentionAction.ENCRYPT:
          return await this.encryptRecord(record, policy);
        case RetentionAction.MOVE_TO_COLD_STORAGE:
          return await this.moveToColdStorage(record, policy);
        case RetentionAction.LEGAL_HOLD:
          return await this.applyLegalHold(record, policy);
        case RetentionAction.REVIEW:
          return await this.flagForReview(record, policy);
        default:
          return { success: false, error: `Unknown action: ${policy.action}` };
      }
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async deleteRecord(record: any, policy: DataRetentionPolicy): Promise<{ success: boolean }> {
    // Soft delete or hard delete based on configuration
    const isHardDelete = policy.action_parameters?.hard_delete === true;

    if (isHardDelete) {
      await this.ds.createQueryBuilder()
        .delete()
        .from(policy.entity_name)
        .where('id = :id', { id: record.id })
        .execute();
    } else {
      await this.ds.createQueryBuilder()
        .update(policy.entity_name)
        .set({ deleted_at: new Date(), is_deleted: true })
        .where('id = :id', { id: record.id })
        .execute();
    }

    this.logger.log(`Deleted record ${record.id} from ${policy.entity_name} via policy ${policy.policy_code}`);
    return { success: true };
  }

  private async archiveRecord(record: any, policy: DataRetentionPolicy): Promise<{ success: boolean }> {
    const archiveLocation = policy.action_parameters?.archive_location || 'archive';

    // Move to archive table/location
    await this.ds.createQueryBuilder()
      .insert()
      .into(`${policy.entity_name}_archive`)
      .values({ ...record, archived_at: new Date(), archive_policy_id: policy.id })
      .execute();

    // Delete from main table
    await this.ds.createQueryBuilder()
      .delete()
      .from(policy.entity_name)
      .where('id = :id', { id: record.id })
      .execute();

    this.logger.log(`Archived record ${record.id} from ${policy.entity_name} via policy ${policy.policy_code}`);
    return { success: true };
  }

  private async anonymizeRecord(record: any, policy: DataRetentionPolicy): Promise<{ success: boolean }> {
    const method = policy.action_parameters?.anonymization_method || 'hash';
    const fieldsToAnonymize = policy.action_parameters?.fields || [];

    const updates: Record<string, any> = {};
    for (const field of fieldsToAnonymize) {
      const value = record[field];
      if (value !== undefined) {
        switch (method) {
          case 'hash':
            updates[field] = `anon_${this.hashValue(value)}`;
            break;
          case 'mask':
            updates[field] = this.maskValue(value);
            break;
          case 'remove':
            updates[field] = null;
            break;
          case 'randomize':
            updates[field] = this.randomizeValue(value);
            break;
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      await this.ds.createQueryBuilder()
        .update(policy.entity_name)
        .set(updates)
        .where('id = :id', { id: record.id })
        .execute();
    }

    this.logger.log(`Anonymized record ${record.id} in ${policy.entity_name} via policy ${policy.policy_code}`);
    return { success: true };
  }

  private async maskRecord(record: any, policy: DataRetentionPolicy): Promise<{ success: boolean }> {
    const maskingRules = policy.action_parameters?.masking_rules || {};
    const updates: Record<string, any> = {};

    for (const [field, rule] of Object.entries(maskingRules)) {
      const value = record[field];
      if (value !== undefined) {
        updates[field] = this.applyMasking(value, rule);
      }
    }

    if (Object.keys(updates).length > 0) {
      await this.ds.createQueryBuilder()
        .update(policy.entity_name)
        .set(updates)
        .where('id = :id', { id: record.id })
        .execute();
    }

    this.logger.log(`Masked record ${record.id} in ${policy.entity_name} via policy ${policy.policy_code}`);
    return { success: true };
  }

  private async encryptRecord(record: any, policy: DataRetentionPolicy): Promise<{ success: boolean }> {
    const encryptionKeyId = policy.action_parameters?.encryption_key_id;
    const fieldsToEncrypt = policy.action_parameters?.fields || [];

    // Would integrate with encryption service
    const updates: Record<string, any> = {};
    for (const field of fieldsToEncrypt) {
      const value = record[field];
      if (value !== undefined) {
        updates[field] = `enc_${this.encryptValue(value, encryptionKeyId)}`;
      }
    }

    if (Object.keys(updates).length > 0) {
      await this.ds.createQueryBuilder()
        .update(policy.entity_name)
        .set(updates)
        .where('id = :id', { id: record.id })
        .execute();
    }

    this.logger.log(`Encrypted record ${record.id} in ${policy.entity_name} via policy ${policy.policy_code}`);
    return { success: true };
  }

  private async moveToColdStorage(record: any, policy: DataRetentionPolicy): Promise<{ success: boolean }> {
    // Move to cold storage (e.g., S3 Glacier, Azure Archive Blob)
    // This is a placeholder implementation
    await this.ds.createQueryBuilder()
      .update(policy.entity_name)
      .set({ storage_tier: 'cold', cold_storage_at: new Date() })
      .where('id = :id', { id: record.id })
      .execute();

    this.logger.log(`Moved record ${record.id} to cold storage via policy ${policy.policy_code}`);
    return { success: true };
  }

  private async applyLegalHold(record: any, policy: DataRetentionPolicy): Promise<{ success: boolean }> {
    await this.ds.createQueryBuilder()
      .update(policy.entity_name)
      .set({ legal_hold: true, legal_hold_at: new Date(), legal_hold_policy_id: policy.id })
      .where('id = :id', { id: record.id })
      .execute();

    this.logger.log(`Applied legal hold to record ${record.id} via policy ${policy.policy_code}`);
    return { success: true };
  }

  private async flagForReview(record: any, policy: DataRetentionPolicy): Promise<{ success: boolean }> {
    const recipients = policy.action_parameters?.notification_recipients || [];

    await this.ds.createQueryBuilder()
      .update(policy.entity_name)
      .set({ retention_review_required: true, retention_review_at: new Date() })
      .where('id = :id', { id: record.id })
      .execute();

    // Notify reviewers
    for (const recipient of recipients) {
      this.logger.log(`Notifying ${recipient} for retention review of record ${record.id}`);
    }

    this.logger.log(`Flagged record ${record.id} for review via policy ${policy.policy_code}`);
    return { success: true };
  }

  private hashValue(value: any): string {
    // Simplified hash - would use crypto in production
    return Buffer.from(String(value)).toString('base64').substring(0, 16);
  }

  private maskValue(value: any): string {
    const str = String(value);
    if (str.length <= 4) return '****';
    return str.substring(0, 2) + '*'.repeat(str.length - 4) + str.substring(str.length - 2);
  }

  private randomizeValue(value: any): any {
    if (typeof value === 'number') return Math.floor(Math.random() * 1000000);
    if (typeof value === 'string') return `rand_${Math.random().toString(36).substring(7)}`;
    return value;
  }

  private applyMasking(value: any, rule: any): string {
    const str = String(value);
    if (rule.type === 'partial') {
      const visibleStart = rule.visibleStart || 2;
      const visibleEnd = rule.visibleEnd || 2;
      const maskChar = rule.maskChar || '*';
      if (str.length <= visibleStart + visibleEnd) return maskChar.repeat(str.length);
      return str.substring(0, visibleStart) + maskChar.repeat(str.length - visibleStart - visibleEnd) + str.substring(str.length - visibleEnd);
    }
    if (rule.type === 'full') {
      return rule.maskChar?.repeat(str.length) || '*'.repeat(str.length);
    }
    if (rule.type === 'format') {
      return rule.format.replace('{value}', this.maskValue(str));
    }
    return this.maskValue(str);
  }

  private encryptValue(value: any, keyId?: string): string {
    // Simplified encryption - would use proper encryption in production
    return Buffer.from(JSON.stringify({ value, keyId, encryptedAt: new Date().toISOString() })).toString('base64');
  }

  private waitForBatchWindow(window?: { start: string; end: string }): Promise<void> {
    // Simplified - would wait for the next batch window
    return new Promise(resolve => setTimeout(resolve, 1000));
  }

  private getNextCronRun(cronExpression: string): Date {
    // Simplified - would use a proper cron parser
    return new Date(Date.now() + 24 * 60 * 60 * 1000); // 1 day from now
  }

  async createRetentionPolicy(data: Partial<DataRetentionPolicy>): Promise<DataRetentionPolicy> {
    const policy = this.retentionPolicyRepo.create(data);
    return this.retentionPolicyRepo.save(policy);
  }

  async getRetentionPolicy(id: string): Promise<DataRetentionPolicy | null> {
    return this.retentionPolicyRepo.findOne({
      where: { id },
      relations: ['created_by', 'approved_by'],
    });
  }

  async getRetentionPolicies(organizationId: string, filters?: {
    status?: RetentionPolicyStatus;
    entityName?: string;
    action?: RetentionAction;
  }): Promise<DataRetentionPolicy[]> {
    const query = this.retentionPolicyRepo.createQueryBuilder('policy')
      .where('policy.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('policy.created_by', 'created_by')
      .leftJoinAndSelect('policy.approved_by', 'approved_by');

    if (filters?.status) query.andWhere('policy.status = :status', { status: filters.status });
    if (filters?.entityName) query.andWhere('policy.entity_name = :entityName', { entityName: filters.entityName });
    if (filters?.action) query.andWhere('policy.action = :action', { action: filters.action });

    return query.orderBy('policy.created_at', 'DESC').getMany();
  }

  async updateRetentionPolicy(id: string, data: Partial<DataRetentionPolicy>): Promise<DataRetentionPolicy | null> {
    await this.retentionPolicyRepo.update(id, data);
    return this.retentionPolicyRepo.findOne({ where: { id } });
  }

  async approveRetentionPolicy(id: string, approverId: string): Promise<DataRetentionPolicy | null> {
    const policy = await this.getRetentionPolicy(id);
    if (!policy) return null;

    policy.status = RetentionPolicyStatus.ACTIVE;
    policy.approved_by_id = approverId;
    policy.approved_at = new Date();

    // Schedule first run
    if (policy.schedule?.cron_expression) {
      policy.next_run_at = this.getNextCronRun(policy.schedule.cron_expression);
    }

    return this.retentionPolicyRepo.save(policy);
  }

  async getRetentionStats(organizationId: string): Promise<{
    totalPolicies: number;
    activePolicies: number;
    byAction: Record<RetentionAction, number>;
    byTrigger: Record<RetentionTrigger, number>;
    lastRunSuccess: number;
    lastRunFailed: number;
    totalRecordsActioned: number;
    upcomingRuns: number;
  }> {
    const policies = await this.retentionPolicyRepo.find({
      where: { organization_id: organizationId },
    });

    const stats = {
      totalPolicies: policies.length,
      activePolicies: policies.filter(p => p.status === RetentionPolicyStatus.ACTIVE).length,
      byAction: {} as Record<RetentionAction, number>,
      byTrigger: {} as Record<RetentionTrigger, number>,
      lastRunSuccess: policies.filter(p => p.last_run_status === 'success').length,
      lastRunFailed: policies.filter(p => p.last_run_status === 'failed').length,
      totalRecordsActioned: 0,
      upcomingRuns: 0,
    };

    for (const policy of policies) {
      stats.byAction[policy.action] = (stats.byAction[policy.action] || 0) + 1;
      stats.byTrigger[policy.trigger_type] = (stats.byTrigger[policy.trigger_type] || 0) + 1;
      if (policy.last_run_results?.records_actioned) {
        stats.totalRecordsActioned += policy.last_run_results.records_actioned;
      }
      if (policy.next_run_at && policy.next_run_at > new Date()) {
        stats.upcomingRuns++;
      }
    }

    return stats;
  }
}
