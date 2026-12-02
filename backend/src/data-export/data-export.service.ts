import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { DataExportJob } from './entities/data-export-job.entity';
import { AuditService } from '../audit/audit.service';

export type DataExportFormat = 'csv' | 'xlsx' | 'json';

export interface ExportRequest {
  module: string;
  entity: string;
  format?: DataExportFormat;
  filters?: Record<string, any>;
  columns?: string[];
}

export interface ExportResult {
  job_id: string;
  status: string;
  download_url?: string;
  row_count: number;
}

@Injectable()
export class DataExportService {
  private readonly logger = new Logger(DataExportService.name);

  constructor(
    @InjectRepository(DataExportJob)
    private readonly jobRepo: Repository<DataExportJob>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  async listJobs(organizationId: string) {
    const items = await this.jobRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: 50,
    });
    return { items, total: items.length };
  }

  async getJob(organizationId: string, jobId: string) {
    const job = await this.jobRepo.findOne({
      where: { id: jobId, organization_id: organizationId },
    });
    if (!job) throw new NotFoundException('Export job not found');
    return job;
  }

  async createJob(actor: { id: string; organization_id: string }, request: ExportRequest): Promise<ExportResult> {
    const orgId = actor.organization_id;
    const format = request.format || 'csv';
    const job = this.jobRepo.create({
      organization_id: orgId,
      created_by: actor.id,
      module: request.module,
      entity: request.entity,
      format,
      filters: request.filters || {},
      columns: request.columns || [],
      status: 'queued',
    });
    const saved = await this.jobRepo.save(job);

    this.processJob(saved.id, orgId).catch((error) => {
      this.logger.error(`Export job ${saved.id} failed: ${error?.message || error}`);
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'data.export_create',
      resource_type: 'data_export_job',
      resource_id: saved.id,
      metadata: { module: saved.module, entity: saved.entity, format: saved.format },
    });

    return {
      job_id: saved.id,
      status: saved.status,
      row_count: saved.row_count,
    };
  }

  async cancelJob(organizationId: string, jobId: string) {
    const job = await this.jobRepo.findOne({
      where: { id: jobId, organization_id: organizationId },
    });
    if (!job) throw new NotFoundException('Export job not found');
    if (job.status === 'completed' || job.status === 'failed') {
      throw new BadRequestException('Cannot cancel a finished job');
    }
    job.status = 'cancelled';
    await this.jobRepo.save(job);
    return { cancelled: true };
  }

  async deleteJob(organizationId: string, jobId: string) {
    const job = await this.jobRepo.findOne({
      where: { id: jobId, organization_id: organizationId },
    });
    if (!job) throw new NotFoundException('Export job not found');
    await this.jobRepo.remove(job);
    return { deleted: true };
  }

  private async processJob(jobId: string, organizationId: string) {
    const job = await this.jobRepo.findOne({ where: { id: jobId } });
    if (!job) return;
    job.status = 'running';
    job.started_at = new Date();
    await this.jobRepo.save(job);

    try {
      const rows = await this.fetchRows(job.module, job.entity, job.filters || {}, organizationId);
      const content = this.serialize(rows, job.format, job.columns);
      const fileName = `exports/${organizationId}/${job.id}.${job.format}`;
      job.row_count = rows.length;
      job.file_path = fileName;
      job.status = 'completed';
      job.completed_at = new Date();
      await this.jobRepo.save(job);
      this.logger.log(`Export job ${jobId} completed with ${rows.length} rows`);
    } catch (error: any) {
      job.status = 'failed';
      job.error = String(error?.message || error).slice(0, 1000);
      job.completed_at = new Date();
      await this.jobRepo.save(job);
      throw error;
    }
  }

  private async fetchRows(moduleName: string, entity: string, filters: Record<string, any>, organizationId: string): Promise<any[]> {
    let table = '';
    switch (moduleName) {
      case 'crm':
        table = entity === 'contacts' ? 'crm_contacts' : entity === 'deals' ? 'crm_deals' : 'crm_activities';
        break;
      case 'procurement':
        table = 'purchase_orders';
        break;
      case 'payment':
        table = 'payments';
        break;
      case 'inventory':
        table = 'inventory_items';
        break;
      case 'shipment':
        table = 'shipments';
        break;
      case 'support':
        table = 'support_tickets';
        break;
      default:
        throw new BadRequestException(`Export module "${moduleName}" is not supported`);
    }
    const rows = await this.dataSource.query(`SELECT * FROM ${table} WHERE organization_id = $1 LIMIT 10000`, [organizationId]);
    return rows;
  }

  private serialize(rows: any[], format: DataExportFormat, columns?: string[]): string {
    if (format === 'json') return JSON.stringify(rows, null, 2);
    if (!rows.length) return '';
    const cols = columns || Object.keys(rows[0]);
    const header = cols.join(',');
    const lines = [header];
    for (const row of rows) {
      lines.push(cols.map((c) => this.csvCell(row[c])).join(','));
    }
    return lines.join('\n');
  }

  private csvCell(value: any): string {
    if (value === null || value === undefined) return '';
    const s = String(value);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }
}
