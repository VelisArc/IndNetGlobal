import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BackupJob,
  RestorePoint,
  DisasterRecoveryDrill,
  BackupType,
  BackupStatus,
} from './entities';

@Injectable()
export class BackupRecoveryService {
  constructor(
    @InjectRepository(BackupJob)
    private readonly jobRepo: Repository<BackupJob>,
    @InjectRepository(RestorePoint)
    private readonly pointRepo: Repository<RestorePoint>,
    @InjectRepository(DisasterRecoveryDrill)
    private readonly drillRepo: Repository<DisasterRecoveryDrill>,
  ) {}

  async listJobs(): Promise<BackupJob[]> {
    return this.jobRepo.find({ order: { created_at: 'DESC' } });
  }

  async createJob(data: any, triggeredBy: string): Promise<BackupJob> {
    const job = this.jobRepo.create({
      backup_type: data.backup_type ?? 'full',
      status: 'pending' as BackupStatus,
      storage_path: null,
      file_size_bytes: null,
      checksum: null,
      error_message: null,
      metadata: data.metadata ?? {},
      triggered_by: triggeredBy,
    });
    return this.jobRepo.save(job);
  }

  async getJob(id: string): Promise<BackupJob> {
    const job = await this.jobRepo.findOne({ where: { id } });
    if (!job) throw new NotFoundException('Backup job not found');
    return job;
  }

  async cancelJob(id: string): Promise<void> {
    const job = await this.getJob(id);
    if (job.status === 'completed' || job.status === 'failed') {
      throw new BadRequestException('Cannot cancel a finished job');
    }
    job.status = 'failed' as BackupStatus;
    job.error_message = 'Cancelled by user';
    await this.jobRepo.save(job);
  }

  async listRestorePoints(): Promise<RestorePoint[]> {
    return this.pointRepo.find({ order: { created_at: 'DESC' } });
  }

  async createRestorePoint(backupId: string, label: string, createdBy: string): Promise<RestorePoint> {
    const point = this.pointRepo.create({
      backup_id: backupId,
      label,
      status: 'pending',
      restored_by: createdBy,
    });
    return this.pointRepo.save(point);
  }

  async listDrills(): Promise<DisasterRecoveryDrill[]> {
    return this.drillRepo.find({ order: { created_at: 'DESC' } });
  }

  async createDrill(data: any, executedBy: string): Promise<DisasterRecoveryDrill> {
    const drill = this.drillRepo.create({
      name: data.name,
      status: 'pending',
      rto_minutes: data.rto_minutes ?? 0,
      rpo_minutes: data.rpo_minutes ?? 0,
      actual_recovery_minutes: 0,
      notes: data.notes ?? null,
      results: {},
      executed_by: executedBy,
    });
    return this.drillRepo.save(drill);
  }

  async completeDrill(id: string, data: any): Promise<DisasterRecoveryDrill> {
    const drill = await this.drillRepo.findOne({ where: { id } });
    if (!drill) throw new NotFoundException('Drill not found');
    drill.status = 'completed';
    drill.rto_minutes = data.rto_minutes ?? drill.rto_minutes;
    drill.rpo_minutes = data.rpo_minutes ?? drill.rpo_minutes;
    drill.actual_recovery_minutes = data.actual_recovery_minutes ?? 0;
    drill.notes = data.notes ?? drill.notes;
    drill.results = data.results ?? {};
    return this.drillRepo.save(drill);
  }
}
