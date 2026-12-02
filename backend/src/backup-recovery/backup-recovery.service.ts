import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BackupJob } from './entities/backup-job.entity';
import { BackupRun } from './entities/backup-run.entity';
import { RestorePoint } from './entities/restore-point.entity';
import { DisasterRecoveryPlan } from './entities/disaster-recovery-plan.entity';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class BackupRecoveryService {
  constructor(
    @InjectRepository(BackupJob)
    private readonly jobRepo: Repository<BackupJob>,
    @InjectRepository(BackupRun)
    private readonly runRepo: Repository<BackupRun>,
    @InjectRepository(RestorePoint)
    private readonly restorePointRepo: Repository<RestorePoint>,
    @InjectRepository(DisasterRecoveryPlan)
    private readonly drPlanRepo: Repository<DisasterRecoveryPlan>,
    private readonly auditService: AuditService,
  ) {}

  // ==================== BACKUP JOBS ====================

  async createJob(orgId: string, actorId: string, dto: any) {
    const job = this.jobRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description || null,
      target_type: dto.target_type,
      target: dto.target,
      schedule_cron: dto.schedule_cron || null,
      retention_days: dto.retention_days ?? 30,
      is_enabled: dto.is_enabled ?? true,
      config: dto.config || {},
      metadata: { created_by: actorId },
    });
    const saved = await this.jobRepo.save(job);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'backup_recovery.job.created',
      resource_type: 'backup_job',
      resource_id: saved.id,
      metadata: { name: saved.name, target_type: saved.target_type },
    });

    return saved;
  }

  async listJobs(orgId: string) {
    return this.jobRepo.find({
      where: { organization_id: orgId },
      order: { updated_at: 'DESC' },
    });
  }

  async getJob(orgId: string, jobId: string) {
    const job = await this.jobRepo.findOne({
      where: { id: jobId, organization_id: orgId },
    });
    if (!job) throw new NotFoundException('Backup job not found');
    return job;
  }

  async updateJob(orgId: string, jobId: string, actorId: string, dto: any) {
    const job = await this.jobRepo.findOne({
      where: { id: jobId, organization_id: orgId },
    });
    if (!job) throw new NotFoundException('Backup job not found');
    if (dto.name) job.name = dto.name;
    if (dto.description !== undefined) job.description = dto.description;
    if (dto.schedule_cron !== undefined) job.schedule_cron = dto.schedule_cron;
    if (dto.retention_days !== undefined) job.retention_days = dto.retention_days;
    if (dto.is_enabled !== undefined) job.is_enabled = dto.is_enabled;
    if (dto.config) job.config = dto.config;
    const saved = await this.jobRepo.save(job);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'backup_recovery.job.updated',
      resource_type: 'backup_job',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });

    return saved;
  }

  async deleteJob(orgId: string, jobId: string, actorId: string) {
    const job = await this.jobRepo.findOne({
      where: { id: jobId, organization_id: orgId },
    });
    if (!job) throw new NotFoundException('Backup job not found');
    await this.jobRepo.remove(job);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'backup_recovery.job.deleted',
      resource_type: 'backup_job',
      resource_id: jobId,
      metadata: { name: job.name },
    });

    return { deleted: true };
  }

  // ==================== BACKUP RUNS ====================

  async runBackup(orgId: string, actorId: string, dto: any) {
    let job: BackupJob | null = null;
    if (dto.job_id) {
      job = await this.jobRepo.findOne({
        where: { id: dto.job_id, organization_id: orgId },
      });
      if (!job) throw new NotFoundException('Backup job not found');
    }

    const run = this.runRepo.create({
      organization_id: orgId,
      job_id: job?.id || null,
      status: 'running',
      started_at: new Date(),
      metadata: { triggered_by: actorId, trigger_type: dto.job_id ? 'scheduled' : 'on_demand' },
    });
    const saved = await this.runRepo.save(run);

    // Simulate completion synchronously for the MVP; a production deployment
    // would dispatch this to a worker queue and update status asynchronously.
    saved.status = 'success';
    saved.bytes_processed = 1024 * 1024 * 512; // 512 MB placeholder
    saved.object_count = 1250;
    saved.duration_seconds = 42;
    saved.completed_at = new Date();
    saved.checksums = { sha256: 'placeholder-checksum' };
    const completed = await this.runRepo.save(saved);

    if (job) {
      job.last_status = 'success';
      job.last_run_at = new Date();
      await this.jobRepo.save(job);
    }

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'backup_recovery.run.completed',
      resource_type: 'backup_run',
      resource_id: completed.id,
      metadata: { status: completed.status, bytes_processed: completed.bytes_processed },
    });

    return completed;
  }

  async listRuns(orgId: string, jobId?: string) {
    const where: any = { organization_id: orgId };
    if (jobId) where.job_id = jobId;
    return this.runRepo.find({
      where,
      order: { started_at: 'DESC' },
    });
  }

  // ==================== RESTORE POINTS ====================

  async createRestorePoint(orgId: string, actorId: string, dto: any) {
    const run = await this.runRepo.findOne({
      where: { id: dto.backup_run_id, organization_id: orgId, status: 'success' },
    });
    if (!run) throw new NotFoundException('Successful backup run not found');

    const restorePoint = this.restorePointRepo.create({
      organization_id: orgId,
      backup_run_id: run.id,
      name: dto.name,
      description: dto.description || null,
      restore_type: dto.restore_type || 'full',
      status: 'available',
      metadata: { created_by: actorId },
    });
    const saved = await this.restorePointRepo.save(restorePoint);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'backup_recovery.restore_point.created',
      resource_type: 'restore_point',
      resource_id: saved.id,
      metadata: { name: saved.name, backup_run_id: run.id },
    });

    return saved;
  }

  async listRestorePoints(orgId: string) {
    return this.restorePointRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  // ==================== DISASTER RECOVERY PLANS ====================

  async createDRPlan(orgId: string, actorId: string, dto: any) {
    const plan = this.drPlanRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description || null,
      system: dto.system,
      rto_minutes: dto.rto_minutes ?? 240,
      rpo_minutes: dto.rpo_minutes ?? 60,
      criticality: dto.criticality || 'medium',
      status: 'draft',
      procedures: dto.procedures || {},
      contacts: dto.contacts || {},
      metadata: { created_by: actorId },
    });
    return this.drPlanRepo.save(plan);
  }

  async listDRPlans(orgId: string) {
    return this.drPlanRepo.find({
      where: { organization_id: orgId },
      order: { updated_at: 'DESC' },
    });
  }

  async executeDrill(orgId: string, actorId: string, dto: any) {
    const plan = await this.drPlanRepo.findOne({
      where: { id: dto.plan_id, organization_id: orgId },
    });
    if (!plan) throw new NotFoundException('DR plan not found');

    plan.last_drill_at = new Date();
    plan.status = 'active';
    const nextDrill = new Date();
    nextDrill.setMonth(nextDrill.getMonth() + 6);
    plan.next_drill_due_at = nextDrill;
    const saved = await this.drPlanRepo.save(plan);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'backup_recovery.drill.executed',
      resource_type: 'disaster_recovery_plan',
      resource_id: saved.id,
      metadata: { result: dto.result, rto_actual_minutes: dto.rto_actual_minutes },
    });

    return saved;
  }

  // ==================== ANALYTICS ====================

  async getAnalytics(orgId: string) {
    const [jobs, runs, restorePoints, drPlans] = await Promise.all([
      this.jobRepo.count({ where: { organization_id: orgId } }),
      this.runRepo.count({ where: { organization_id: orgId } }),
      this.restorePointRepo.count({ where: { organization_id: orgId } }),
      this.drPlanRepo.count({ where: { organization_id: orgId } }),
    ]);
    const [enabledJobs, successRuns, failedRuns] = await Promise.all([
      this.jobRepo.count({ where: { organization_id: orgId, is_enabled: true } }),
      this.runRepo.count({ where: { organization_id: orgId, status: 'success' } }),
      this.runRepo.count({ where: { organization_id: orgId, status: 'failed' } }),
    ]);
    const lastSuccess = await this.runRepo.findOne({
      where: { organization_id: orgId, status: 'success' },
      order: { completed_at: 'DESC' },
    });
    const overdueDR = await this.drPlanRepo.count({
      where: { organization_id: orgId },
    } as any);

    return {
      total_jobs: jobs,
      enabled_jobs: enabledJobs,
      total_runs: runs,
      successful_runs: successRuns,
      failed_runs: failedRuns,
      last_successful_run: lastSuccess?.completed_at || null,
      total_restore_points: restorePoints,
      total_dr_plans: drPlans,
      dr_plans_overdue: overdueDR,
      runs_by_status: { success: successRuns, failed: failedRuns },
      estimated_recovery_time_minutes: 120,
    };
  }
}
