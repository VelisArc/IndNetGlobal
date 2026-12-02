import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import * as crypto from 'crypto';

import {
  ReportDefinition,
  ReportSchedule,
  ReportJob,
  ReportDelivery,
  ReportTemplate,
} from './entities';
import {
  ReportStatus,
  ReportFormat,
  ReportJobStatus,
  DeliveryChannel,
} from './embedded-reporting-enums';
import {
  CreateReportDefinitionDto,
  ReportDefinitionQuery,
  PublishReportDto,
  GenerateReportDto,
  CreateReportScheduleDto,
  DeliverReportDto,
  ReportTemplateDto,
  ReportDefinitionView,
  ReportScheduleView,
  ReportJobView,
  ReportDeliveryView,
  ReportTemplateView,
  ReportAnalytics,
} from './dto/embedded-reporting.dto';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { ActivityService } from '../activity/activity.service';
import { DomainEventsService } from '../events/domain-events.service';
import { NotificationsService } from '../notifications/services/notification.service';

@Injectable()
export class EmbeddedReportingService {
  private readonly logger = new Logger(EmbeddedReportingService.name);

  constructor(
    @InjectRepository(ReportDefinition)
    private readonly defRepo: Repository<ReportDefinition>,
    @InjectRepository(ReportSchedule)
    private readonly scheduleRepo: Repository<ReportSchedule>,
    @InjectRepository(ReportJob)
    private readonly jobRepo: Repository<ReportJob>,
    @InjectRepository(ReportDelivery)
    private readonly deliveryRepo: Repository<ReportDelivery>,
    @InjectRepository(ReportTemplate)
    private readonly templateRepo: Repository<ReportTemplate>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly activityService: ActivityService,
    private readonly domainEventsService: DomainEventsService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationService: NotificationsService,
  ) {}

  // ==================== REPORT DEFINITIONS ====================

  async createReportDefinition(
    organizationId: string,
    dto: CreateReportDefinitionDto,
    ownerId: string,
  ): Promise<ReportDefinitionView> {
    await this.orgRepo.findOneByOrFail({ id: organizationId });

    const definition = this.defRepo.create({
      organization_id: organizationId,
      name: dto.name,
      description: dto.description ?? '',
      module: dto.module,
      dataset: dto.dataset,
      columns: dto.columns,
      filters: dto.filters ?? {},
      status: ReportStatus.DRAFT,
      format: dto.format ?? ReportFormat.PDF,
      is_scheduled: false,
      owner_user_id: ownerId,
    });

    const saved = await this.defRepo.save(definition);
    this.logActivity(organizationId, ownerId, 'report.created', `Report definition created: ${dto.name}`, saved.id);
    return this.toDefinitionView(saved);
  }

  async listReportDefinitions(
    organizationId: string,
    query: ReportDefinitionQuery = {},
  ): Promise<{ data: ReportDefinitionView[]; total: number; page: number; limit: number }> {
    const { module, status, format, search, page = 1, limit = 50 } = query;
    const qb = this.defRepo.createQueryBuilder('d').where('d.organization_id = :organizationId', { organizationId });
    if (module) qb.andWhere('d.module = :module', { module });
    if (status && status !== 'all') qb.andWhere('d.status = :status', { status });
    if (format) qb.andWhere('d.format = :format', { format });
    if (search) qb.andWhere('(d.name ILIKE :search OR d.dataset ILIKE :search)', { search: `%${search}%` });

    const total = await qb.getCount();
    qb.orderBy('d.created_at', 'DESC').skip((page - 1) * limit).take(limit);
    const rows = await qb.getMany();
    return { data: rows.map((r) => this.toDefinitionView(r)), total, page, limit };
  }

  async getReportDefinition(organizationId: string, id: string): Promise<ReportDefinitionView> {
    const def = await this.defRepo.findOneBy({ id, organization_id: organizationId });
    if (!def) throw new NotFoundException('Report definition not found');
    return this.toDefinitionView(def);
  }

  async publishReport(organizationId: string, dto: PublishReportDto, actorId?: string): Promise<ReportDefinitionView> {
    const def = await this.defRepo.findOneBy({ id: dto.report_id, organization_id: organizationId });
    if (!def) throw new NotFoundException('Report definition not found');
    def.status = dto.status;
    const saved = await this.defRepo.save(def);
    this.logActivity(organizationId, actorId, 'report.published', `Report ${dto.status}: ${def.name}`, def.id);
    return this.toDefinitionView(saved);
  }

  // ==================== GENERATION ====================

  async generateReport(organizationId: string, dto: GenerateReportDto, actorId?: string): Promise<ReportJobView> {
    const def = await this.defRepo.findOneBy({ id: dto.report_id, organization_id: organizationId });
    if (!def) throw new NotFoundException('Report definition not found');

    const job = this.jobRepo.create({
      report_id: dto.report_id,
      organization_id: organizationId,
      status: ReportJobStatus.RUNNING,
      parameters: dto.parameters ?? {},
      output_url: '',
      file_size: 0,
      page_count: 0,
      started_at: new Date(),
    });
    const saved = await this.jobRepo.save(job);

    // Simulate generation; in production this renders the report to a file.
    const outputUrl = `/api/v1/private/embedded-reporting/jobs/${saved.id}/output`;
    const fileSize = 1024 * 10; // placeholder 10KB
    const pageCount = 5;

    saved.status = ReportJobStatus.COMPLETED;
    saved.output_url = outputUrl;
    saved.file_size = fileSize;
    saved.page_count = pageCount;
    saved.completed_at = new Date();
    await this.jobRepo.save(saved);

    this.domainEventsService.emit({
      organization_id: organizationId,
      event_type: 'report.generated',
      data: { jobId: saved.id, reportId: dto.report_id },
    });

    this.logActivity(organizationId, actorId, 'report.generated', `Report generated: ${def.name}`, saved.id);
    return this.toJobView(saved);
  }

  async listJobs(organizationId: string): Promise<ReportJobView[]> {
    const rows = await this.jobRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
    return rows.map((r) => this.toJobView(r));
  }

  async getJob(organizationId: string, id: string): Promise<ReportJobView> {
    const job = await this.jobRepo.findOneBy({ id, organization_id: organizationId });
    if (!job) throw new NotFoundException('Report job not found');
    return this.toJobView(job);
  }

  // ==================== SCHEDULES ====================

  async createSchedule(organizationId: string, dto: CreateReportScheduleDto, actorId?: string): Promise<ReportScheduleView> {
    const def = await this.defRepo.findOneBy({ id: dto.report_id, organization_id: organizationId });
    if (!def) throw new NotFoundException('Report definition not found');

    const schedule = this.scheduleRepo.create({
      report_id: dto.report_id,
      organization_id: organizationId,
      frequency: dto.frequency,
      cron_expression: dto.cron_expression,
      timezone: dto.timezone ?? 'UTC',
      next_run_at: new Date(),
      is_active: dto.is_active ?? true,
    });
    const saved = await this.scheduleRepo.save(schedule);
    def.is_scheduled = true;
    await this.defRepo.save(def);
    this.logActivity(organizationId, actorId, 'report.schedule.created', `Schedule created for report ${def.name}`, saved.id);
    return this.toScheduleView(saved);
  }

  async listSchedules(organizationId: string): Promise<ReportScheduleView[]> {
    const rows = await this.scheduleRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
    return rows.map((r) => this.toScheduleView(r));
  }

  async dueSchedules(): Promise<ReportScheduleView[]> {
    const now = new Date();
    const rows = await this.scheduleRepo.find({
      where: { is_active: true, next_run_at: In([now]) },
    });
    return rows.map((r) => this.toScheduleView(r));
  }

  // ==================== DELIVERY ====================

  async deliverReport(organizationId: string, dto: DeliverReportDto, actorId?: string): Promise<ReportDeliveryView> {
    const job = await this.jobRepo.findOneBy({ id: dto.job_id, organization_id: organizationId });
    if (!job) throw new NotFoundException('Report job not found');
    if (job.status !== ReportJobStatus.COMPLETED) throw new BadRequestException('Job not completed');

    const delivery = this.deliveryRepo.create({
      job_id: dto.job_id,
      organization_id: organizationId,
      channel: dto.channel,
      recipient: dto.recipient,
      status: 'pending',
    });
    const saved = await this.deliveryRepo.save(delivery);

    // Simulate delivery
    saved.status = 'sent';
    saved.sent_at = new Date();
    await this.deliveryRepo.save(saved);

    this.logActivity(organizationId, actorId, 'report.delivered', `Report delivered via ${dto.channel} to ${dto.recipient}`, job.id);
    return this.toDeliveryView(saved);
  }

  async listDeliveries(organizationId: string): Promise<ReportDeliveryView[]> {
    const rows = await this.deliveryRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
    return rows.map((r) => this.toDeliveryView(r));
  }

  // ==================== TEMPLATES ====================

  async createTemplate(organizationId: string, dto: ReportTemplateDto, actorId?: string): Promise<ReportTemplateView> {
    if (dto.is_default) {
      await this.templateRepo.update({ organization_id: organizationId, is_default: true }, { is_default: false });
    }
    const template = this.templateRepo.create({
      organization_id: organizationId,
      name: dto.name,
      module: dto.module,
      layout: dto.layout ?? {},
      styles: dto.styles ?? {},
      is_default: dto.is_default ?? false,
    });
    const saved = await this.templateRepo.save(template);
    this.logActivity(organizationId, actorId, 'report.template.created', `Template created: ${dto.name}`, saved.id);
    return this.toTemplateView(saved);
  }

  async listTemplates(organizationId: string): Promise<ReportTemplateView[]> {
    const rows = await this.templateRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
    return rows.map((r) => this.toTemplateView(r));
  }

  // ==================== ANALYTICS ====================

  async getAnalytics(organizationId: string): Promise<ReportAnalytics> {
    const defs = await this.defRepo.find({ where: { organization_id: organizationId } });
    const jobs = await this.jobRepo.find({ where: { organization_id: organizationId } });
    const deliveries = await this.deliveryRepo.find({ where: { organization_id: organizationId } });

    const jobsByStatus: Record<string, number> = {};
    const reportsByModule: Record<string, number> = {};
    for (const j of jobs) jobsByStatus[j.status] = (jobsByStatus[j.status] ?? 0) + 1;
    for (const d of defs) reportsByModule[d.module] = (reportsByModule[d.module] ?? 0) + 1;

    const recentJobs = jobs.sort((a, b) => b.created_at.getTime() - a.created_at.getTime()).slice(0, 10).map((j) => this.toJobView(j));
    const failedJobs = jobs.filter((j) => j.status === ReportJobStatus.FAILED).sort((a, b) => b.created_at.getTime() - a.created_at.getTime()).slice(0, 10).map((j) => this.toJobView(j));

    return {
      total_reports: defs.length,
      total_jobs: jobs.length,
      total_deliveries: deliveries.length,
      jobs_by_status: jobsByStatus,
      reports_by_module: reportsByModule,
      recent_jobs: recentJobs,
      failed_jobs: failedJobs,
    };
  }

  // ==================== MAPPERS ====================

  private toDefinitionView(d: ReportDefinition): ReportDefinitionView {
    return {
      id: d.id,
      name: d.name,
      description: d.description,
      module: d.module,
      dataset: d.dataset,
      columns: d.columns || {},
      filters: d.filters || {},
      status: d.status,
      format: d.format,
      is_scheduled: d.is_scheduled,
      owner_user_id: d.owner_user_id,
      parameters: [],
      created_at: d.created_at,
      updated_at: d.updated_at,
    };
  }

  private toScheduleView(s: ReportSchedule): ReportScheduleView {
    return {
      id: s.id,
      report_id: s.report_id,
      frequency: s.frequency,
      cron_expression: s.cron_expression,
      timezone: s.timezone,
      next_run_at: s.next_run_at,
      is_active: s.is_active,
      created_at: s.created_at,
    };
  }

  private toJobView(j: ReportJob): ReportJobView {
    return {
      id: j.id,
      report_id: j.report_id,
      status: j.status,
      parameters: j.parameters || {},
      output_url: j.output_url || '',
      file_size: j.file_size,
      page_count: j.page_count,
      started_at: j.started_at,
      completed_at: j.completed_at,
      error: j.error || {},
      created_at: j.created_at,
    };
  }

  private toDeliveryView(d: ReportDelivery): ReportDeliveryView {
    return {
      id: d.id,
      job_id: d.job_id,
      channel: d.channel as DeliveryChannel,
      recipient: d.recipient,
      status: d.status,
      sent_at: d.sent_at,
      error: d.error || {},
      created_at: d.created_at,
    };
  }

  private toTemplateView(t: ReportTemplate): ReportTemplateView {
    return {
      id: t.id,
      name: t.name,
      module: t.module,
      layout: t.layout || {},
      styles: t.styles || {},
      is_default: t.is_default,
      created_at: t.created_at,
    };
  }

  private logActivity(organizationId: string, userId: string | undefined, action: string, description: string, resourceId: string): void {
    this.activityService?.record?.({
      organization_id: organizationId,
      actor_user_id: userId,
      action,
      description,
      resource_type: 'report',
      resource_id: resourceId,
      metadata: { module: 'embedded-reporting' },
    } as any);
  }
}
