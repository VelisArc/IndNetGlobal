import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { ReconciliationJob } from '../entities/reconciliation-job.entity';
import { ReconciliationRule } from '../entities/reconciliation-rule.entity';
import { ReconciliationResult } from '../entities/reconciliation-result.entity';

@Injectable()
export class ReconciliationEngineService {
  private readonly logger = new Logger(ReconciliationEngineService.name);

  constructor(
    @InjectRepository(ReconciliationJob)
    private readonly jobRepo: Repository<ReconciliationJob>,
    @InjectRepository(ReconciliationRule)
    private readonly ruleRepo: Repository<ReconciliationRule>,
    @InjectRepository(ReconciliationResult)
    private readonly resultRepo: Repository<ReconciliationResult>,
  ) {}

  // ============================================================
  // JOB MANAGEMENT
  // ============================================================

  async createReconciliationJob(
    data: {
      name: string;
      description?: string;
      source_system: string;
      target_system: string;
      schedule?: string;
      created_by: string;
    },
  ): Promise<ReconciliationJob> {
    const job = this.jobRepo.create({
      name: data.name,
      description: data.description || '',
      source_system: data.source_system,
      target_system: data.target_system,
      schedule: data.schedule || null,
      status: 'pending' as any,
      created_by: data.created_by,
    });
    return this.jobRepo.save(job);
  }

  async listJobs(
    organizationId: string,
    options: {
      status?: string;
      limit?: number;
    } = {},
  ): Promise<ReconciliationJob[]> {
    const where: any = { organization_id: organizationId };
    if (options.status) where.status = options.status;

    return this.jobRepo.find({
      where,
      order: { created_at: 'DESC' },
      take: options.limit || 50,
      relations: ['results'],
    });
  }

  async getJob(jobId: string): Promise<ReconciliationJob> {
    const job = await this.jobRepo.findOne({
      where: { id: jobId },
      relations: ['rules', 'results'],
    });
    if (!job) throw new NotFoundException('Reconciliation job not found');
    return job;
  }

  async deleteJob(jobId: string): Promise<void> {
    const result = await this.jobRepo.delete(jobId);
    if (result.affected === 0) {
      throw new NotFoundException('Job not found');
    }
  }

  // ============================================================
  // RULE MANAGEMENT
  // ============================================================

  async createReconciliationRule(
    data: {
      job_id: string;
      name: string;
      source_field: string;
      target_field: string;
      match_condition: string;
      action: 'match' | 'create' | 'update' | 'skip';
      confidence_threshold?: number;
    },
  ): Promise<ReconciliationRule> {
    const rule = this.ruleRepo.create({
      job_id: data.job_id,
      name: data.name,
      source_field: data.source_field,
      target_field: data.target_field,
      match_condition: data.match_condition,
      action: data.action,
      confidence_threshold: data.confidence_threshold || 0.8,
    });
    return this.ruleRepo.save(rule);
  }

  async listRulesForJob(jobId: string): Promise<ReconciliationRule[]> {
    return this.ruleRepo.find({ where: { job_id: jobId } });
  }

  async updateRule(ruleId: string, updates: Partial<ReconciliationRule>): Promise<ReconciliationRule> {
    const rule = await this.ruleRepo.findOne({ where: { id: ruleId } });
    if (!rule) throw new NotFoundException('Rule not found');

    Object.assign(rule, updates);
    return this.ruleRepo.save(rule);
  }

  async deleteRule(ruleId: string): Promise<void> {
    const result = await this.ruleRepo.delete(ruleId);
    if (result.affected === 0) {
      throw new NotFoundException('Rule not found');
    }
  }

  // ============================================================
  // RECONCILIATION EXECUTION
  // ============================================================

  async executeReconciliation(
    jobId: string,
    options: {
      dryRun?: boolean;
      batchSize?: number;
      parallel?: number;
    } = {},
  ): Promise<{
    job: ReconciliationJob;
    summary: {
      total_records: number;
      matched: number;
      created: number;
      updated: number;
      skipped: number;
      errors: number;
      duration_seconds: number;
    };
    results: ReconciliationResult[];
  }> {
    const startTime = Date.now();

    const job = await this.getJob(jobId);
    job.status = 'running';
    job.started_at = new Date();
    await this.jobRepo.save(job);

    const rules = await this.listRulesForJob(jobId);

    try {
      // In a real implementation, this would connect to actual source/target systems
      // For now, we'll simulate the reconciliation process
      const results: ReconciliationResult[] = [];
      const summary = await this.simulateReconciliation(rules, options);

      // Save results
      for (const result of results) {
        await this.resultRepo.save(result);
      }

      job.status = 'completed';
      job.completed_at = new Date();
      job.total_records = summary.total_records;
      job.matched_count = summary.matched;
      job.created_count = summary.created;
      job.updated_count = summary.updated;
      job.skipped_count = summary.skipped;
      job.error_count = summary.errors;
      await this.jobRepo.save(job);

      this.logger.log(`Reconciliation job ${jobId} completed successfully`);

      return {
        job,
        summary: {
          ...summary,
          duration_seconds: Math.round((Date.now() - startTime) / 1000),
        },
        results: results.slice(0, 100), // Return first 100 results
      };
    } catch (error) {
      job.status = 'failed';
      job.completed_at = new Date();
      job.error_message = error.message;
      await this.jobRepo.save(job);

      this.logger.error(`Reconciliation job ${jobId} failed: ${error.message}`);
      throw error;
    }
  }

  private async simulateReconciliation(
    rules: ReconciliationRule[],
    options: { dryRun?: boolean; batchSize?: number; parallel?: number },
  ): Promise<{
    total_records: number;
    matched: number;
    created: number;
    updated: number;
    skipped: number;
    errors: number;
  }> {
    // Simulate reconciliation results
    // In a real system, this would connect to actual data sources
    const totalRecords = 1000;
    const matched = Math.floor(totalRecords * 0.75);
    const created = Math.floor(totalRecords * 0.15);
    const updated = Math.floor(totalRecords * 0.08);
    const skipped = Math.floor(totalRecords * 0.02);
    const errors = 0;

    return {
      total_records: totalRecords,
      matched,
      created,
      updated,
      skipped,
      errors,
    };
  }

  // ============================================================
  // RECONCILIATION RESULTS
  // ============================================================

  async listResults(
    jobId: string,
    options: {
      status?: string;
      limit?: number;
    } = {},
  ): Promise<ReconciliationResult[]> {
    const where: any = { job_id: jobId };
    if (options.status) where.status = options.status;

    return this.resultRepo.find({
      where,
      order: { processed_at: 'DESC' },
      take: options.limit || 100,
    });
  }

  async getResult(resultId: string): Promise<ReconciliationResult> {
    const result = await this.resultRepo.findOne({
      where: { id: resultId },
      relations: ['job'],
    });
    if (!result) throw new NotFoundException('Result not found');
    return result;
  }

  // ============================================================
  // VALIDATION & REPORTING
  // ============================================================

  async validateJobConfiguration(jobId: string): Promise<{
    valid: boolean;
    issues: string[];
  }> {
    const job = await this.getJob(jobId);
    const rules = await this.listRulesForJob(jobId);

    const issues: string[] = [];

    if (!job.source_system || !job.target_system) {
      issues.push('Source and target systems must be specified');
    }

    if (rules.length === 0) {
      issues.push('No reconciliation rules defined');
    }

    for (const rule of rules) {
      if (!rule.source_field || !rule.target_field) {
        issues.push(`Rule "${rule.name}" missing source or target field`);
      }
      if (!rule.match_condition) {
        issues.push(`Rule "${rule.name}" missing match condition`);
      }
    }

    return {
      valid: issues.length === 0,
      issues,
    };
  }

  async generateReconciliationReport(
    jobId: string,
  ): Promise<{
    job_info: ReconciliationJob;
    rules: ReconciliationRule[];
    statistics: {
      total_results: number;
      by_status: Record<string, number>;
      by_rule: Record<string, { total: number; matches: number; errors: number }>;
      time_range: { start: Date; end: Date };
    };
    top_discrepancies: Array<{
      source_id: string;
      target_id: string;
      discrepancy_type: string;
      severity: 'low' | 'medium' | 'high';
    }>;
  }> {
    const job = await this.getJob(jobId);
    const rules = await this.listRulesForJob(jobId);
    const results = await this.listResults(jobId, { limit: 10000 });

    const byStatus: Record<string, number> = {};
    const byRule: Record<string, { total: number; matches: number; errors: number }> = {};

    for (const result of results) {
      const status = result.status;
      byStatus[status] = (byStatus[status] || 0) + 1;

      if (result.rule_id) {
        if (!byRule[result.rule_id]) {
          byRule[result.rule_id] = { total: 0, matches: 0, errors: 0 };
        }
        byRule[result.rule_id].total++;
        if (status === 'match') byRule[result.rule_id].matches++;
        if (status === 'error') byRule[result.rule_id].errors++;
      }
    }

    return {
      job_info: job,
      rules,
      statistics: {
        total_results: results.length,
        by_status: byStatus,
        by_rule: byRule,
        time_range: {
          start: job.started_at || new Date(),
          end: job.completed_at || new Date(),
        },
      },
      top_discrepancies: [], // Would be populated from actual data
    };
  }
}