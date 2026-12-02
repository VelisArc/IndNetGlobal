import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  In,
  MoreThan,
  LessThan,
  MoreThanOrEqual,
  LessThanOrEqual,
} from 'typeorm';
import { ReportTemplate } from './entities/report-template.entity';
import { ReportExecution } from './entities/report-execution.entity';
import { ReportSchedule } from './entities/report-schedule.entity';
import { ReportDelivery } from './entities/report-delivery.entity';
import { Product } from '../catalog/entities/product.entity';
import { Category } from '../catalog/entities/category.entity';

export interface ReportColumn {
  field: string;
  label: string;
  aggregate?: 'sum' | 'avg' | 'min' | 'max' | 'count';
}

export interface ReportFilter {
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'in';
  value: any;
}

export interface ReportQueryConfig {
  entity: 'products' | 'categories';
  columns: ReportColumn[];
  filters: ReportFilter[];
  sort_by?: string;
  sort_order?: 'ASC' | 'DESC';
  limit?: number;
  group_by?: string;
}

@Injectable()
export class ReportBuilderService {
  private readonly logger = new Logger(ReportBuilderService.name);

  constructor(
    @InjectRepository(ReportTemplate)
    private readonly templateRepo: Repository<ReportTemplate>,
    @InjectRepository(ReportExecution)
    private readonly executionRepo: Repository<ReportExecution>,
    @InjectRepository(ReportSchedule)
    private readonly scheduleRepo: Repository<ReportSchedule>,
    @InjectRepository(ReportDelivery)
    private readonly deliveryRepo: Repository<ReportDelivery>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
  ) {}

  // ========================================================================
  // Template CRUD
  // ========================================================================

  async listTemplates(organizationId: string): Promise<ReportTemplate[]> {
    return this.templateRepo.find({
      where: { organization_id: organizationId },
      order: { category: 'ASC', name: 'ASC' },
    });
  }

  async getTemplate(organizationId: string, templateId: string): Promise<ReportTemplate> {
    const template = await this.templateRepo.findOne({
      where: { id: templateId, organization_id: organizationId },
    });
    if (!template) throw new NotFoundException('Report template not found');
    return template;
  }

  async createTemplate(
    organizationId: string,
    userId: string,
    data: Partial<ReportTemplate>,
  ): Promise<ReportTemplate> {
    const template = this.templateRepo.create({
      ...data,
      organization_id: organizationId,
      status: data.status ?? 'active',
      export_formats: data.export_formats ?? ['pdf', 'excel', 'csv'],
      chart_type: data.chart_type ?? 'table',
      created_by: userId,
    });
    return this.templateRepo.save(template);
  }

  async updateTemplate(
    organizationId: string,
    templateId: string,
    data: Partial<ReportTemplate>,
  ): Promise<ReportTemplate> {
    const template = await this.getTemplate(organizationId, templateId);
    Object.assign(template, data);
    return this.templateRepo.save(template);
  }

  async deleteTemplate(organizationId: string, templateId: string): Promise<void> {
    const template = await this.getTemplate(organizationId, templateId);
    template.status = 'archived';
    await this.templateRepo.save(template);
  }

  // ========================================================================
  // Report execution
  // ========================================================================

  async executeReport(
    organizationId: string,
    userId: string,
    templateId: string,
    parameters: Record<string, any> = {},
    options?: { format?: 'pdf' | 'excel' | 'csv'; deliver?: boolean },
  ): Promise<ReportExecution> {
    const template = await this.getTemplate(organizationId, templateId);
    const format = options?.format ?? 'csv';

    const execution = this.executionRepo.create({
      organization_id: organizationId,
      template_id: templateId,
      status: 'running',
      parameters,
      started_at: new Date(),
    });
    const savedExecution = await this.executionRepo.save(execution);

    try {
      const queryConfig = (template.query_config || {}) as ReportQueryConfig;
      const result = await this.runQuery(queryConfig, organizationId, parameters);

      savedExecution.status = 'completed';
      savedExecution.completed_at = new Date();
      savedExecution.row_count = result.rows.length;
      savedExecution.file_format = format;

      const fileContent = this.exportToCsv(result.columns, result.rows);
      const fileName = `report_${templateId}_${Date.now()}.csv`;
      savedExecution.file_url = `/reports/${organizationId}/${fileName}`;
      savedExecution.file_size_bytes = Buffer.byteLength(fileContent, 'utf8');

      await this.executionRepo.save(savedExecution);
      return savedExecution;
    } catch (err: any) {
      savedExecution.status = 'failed';
      savedExecution.completed_at = new Date();
      savedExecution.error_message = err.message;
      await this.executionRepo.save(savedExecution);
      this.logger.error(`Report execution failed: ${err.message}`);
      throw err;
    }
  }

  async listExecutions(
    organizationId: string,
    templateId?: string,
    limit = 50,
  ): Promise<ReportExecution[]> {
    const where: any = { organization_id: organizationId };
    if (templateId) where.template_id = templateId;
    return this.executionRepo.find({
      where,
      order: { started_at: 'DESC' },
      take: limit,
    });
  }

  async getExecution(
    organizationId: string,
    executionId: string,
  ): Promise<ReportExecution> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId, organization_id: organizationId },
    });
    if (!execution) throw new NotFoundException('Report execution not found');
    return execution;
  }

  // ========================================================================
  // Schedules
  // ========================================================================

  async createSchedule(
    organizationId: string,
    data: Partial<ReportSchedule>,
  ): Promise<ReportSchedule> {
    const schedule = this.scheduleRepo.create({
      ...data,
      organization_id: organizationId,
      is_active: data.is_active ?? true,
    });
    return this.scheduleRepo.save(schedule);
  }

  async listSchedules(organizationId: string): Promise<ReportSchedule[]> {
    return this.scheduleRepo.find({
      where: { organization_id: organizationId },
      order: { next_run_at: 'ASC' },
    });
  }

  async deleteSchedule(organizationId: string, scheduleId: string): Promise<void> {
    const schedule = await this.scheduleRepo.findOne({
      where: { id: scheduleId, organization_id: organizationId },
    });
    if (!schedule) throw new NotFoundException('Schedule not found');
    await this.scheduleRepo.remove(schedule);
  }

  // ========================================================================
  // Deliveries
  // ========================================================================

  async listDeliveries(organizationId: string, limit = 50): Promise<ReportDelivery[]> {
    return this.deliveryRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  async markDeliverySent(
    organizationId: string,
    deliveryId: string,
  ): Promise<ReportDelivery> {
    const delivery = await this.deliveryRepo.findOne({
      where: { id: deliveryId, organization_id: organizationId },
    });
    if (!delivery) throw new NotFoundException('Delivery not found');
    delivery.status = 'sent';
    delivery.sent_at = new Date();
    return this.deliveryRepo.save(delivery);
  }

  // ========================================================================
  // Query engine
  // ========================================================================

  private async runQuery(
    config: ReportQueryConfig,
    organizationId: string,
    parameters: Record<string, any>,
  ): Promise<{ columns: ReportColumn[]; rows: any[] }> {
    const repo = this.getRepository(config.entity);
    const where: any = { organization_id: organizationId };

    for (const filter of (config.filters || [])) {
      const runtimeValue = parameters[filter.field] ?? filter.value;
      if (runtimeValue === undefined || runtimeValue === null) continue;
      switch (filter.operator) {
        case 'eq':
          where[filter.field] = runtimeValue;
          break;
        case 'neq':
          where[filter.field] = In([runtimeValue]);
          break;
        case 'gt':
          where[filter.field] = MoreThan(runtimeValue);
          break;
        case 'gte':
          where[filter.field] = MoreThanOrEqual(runtimeValue);
          break;
        case 'lt':
          where[filter.field] = LessThan(runtimeValue);
          break;
        case 'lte':
          where[filter.field] = LessThanOrEqual(runtimeValue);
          break;
        case 'like':
          where[filter.field] = In([`%${runtimeValue}%`]);
          break;
        case 'in':
          where[filter.field] = In(
            Array.isArray(runtimeValue) ? runtimeValue : [runtimeValue],
          );
          break;
      }
    }

    const order: any = {};
    if (config.sort_by) order[config.sort_by] = config.sort_order ?? 'DESC';

    const [rows, count] = await repo.findAndCount({
      where,
      order,
      take: config.limit ?? 100,
    });

    const columns = (config.columns || []).map((c) => ({
      field: c.field,
      label: c.label || c.field,
      aggregate: c.aggregate,
    }));

    return { columns, rows };
  }

  private getRepository(entity: string) {
    switch (entity) {
      case 'products':
        return this.productRepo;
      case 'categories':
        return this.categoryRepo;
      default:
        throw new BadRequestException(`Unsupported report entity: ${entity}`);
    }
  }

  private exportToCsv(columns: ReportColumn[], rows: any[]): string {
    const header = columns.map((c) => c.label).join(',');
    const lines = rows.map((row) =>
      columns.map((c) => {
        const val = row[c.field];
        const escaped = String(val ?? '').replace(/"/g, '""');
        return `"${escaped}"`;
      }).join(','),
    );
    return [header, ...lines].join('\n');
  }
}
