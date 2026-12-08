import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { DataImportJob } from './entities/data-import-job.entity';
import { DataImportRow } from './entities/data-import-row.entity';
import { DataImportTemplate } from './entities/data-import-template.entity';
import { DataImportFieldMapping } from './entities/data-import-field-mapping.entity';
import {
  IMPORT_ENTITY_TYPES,
  type ImportEntityType,
} from './entities/data-import-template.entity';
import { parseCsvFile } from './csv-parser.util';
import { AuditService } from '../audit/audit.service';
import { Organization } from '../iam/entities/organization.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { CostCenter } from '../procurement/entities/cost-center.entity';
import { Budget } from '../procurement/entities/budget.entity';
import { validateEmail, validateGST, validatePAN } from '../utils/validation.util';

// The supported entity types are declared by the template entity (the source of
// truth); they are re-exported here so existing consumers keep importing them
// from the service.
export { IMPORT_ENTITY_TYPES, type ImportEntityType };

export interface ImportValidationError {
  field: string;
  messages: string[];
}

export interface ImportPreview {
  jobId: string;
  headers: string[];
  totalRows: number;
  validRows: number;
  errorRows: number;
  sampleRows: Array<{ rowNumber: number; mapped: Record<string, any>; errors: ImportValidationError[] }>;
  columnSuggestions: Record<string, string[]>;
}

export interface CommitResult {
  committed: number;
  failed: number;
  results: Array<{ rowNumber: number; entityId?: string; errors?: ImportValidationError[] }>;
}

@Injectable()
export class DataImportService {
  private readonly logger = new Logger(DataImportService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(DataImportJob)
    private readonly jobRepo: Repository<DataImportJob>,
    @InjectRepository(DataImportRow)
    private readonly rowRepo: Repository<DataImportRow>,
    @InjectRepository(DataImportTemplate)
    private readonly templateRepo: Repository<DataImportTemplate>,
    @InjectRepository(DataImportFieldMapping)
    private readonly mappingRepo: Repository<DataImportFieldMapping>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(CostCenter)
    private readonly costCenterRepo: Repository<CostCenter>,
    @InjectRepository(Budget)
    private readonly budgetRepo: Repository<Budget>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    private readonly auditService: AuditService,
  ) {}

  async createJob(
    orgId: string,
    actorId: string,
    data: {
      fileName: string;
      fileSize: number;
      entityType: ImportEntityType;
      templateId?: string;
    },
  ): Promise<DataImportJob> {
    const org = await this.organizationRepo.findOne({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    if (!IMPORT_ENTITY_TYPES.includes(data.entityType)) {
      throw new BadRequestException(
        `Unsupported entity type: ${data.entityType}`,
      );
    }

    const job = this.jobRepo.create({
      organization_id: orgId,
      entity_type: data.entityType,
      template_id: data.templateId ?? null,
      file_name: data.fileName,
      file_size: data.fileSize,
      status: 'pending',
      created_by: actorId,
    });

    const saved = await this.jobRepo.save(job);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'data_import_job.create',
      resource_type: 'data_import_job',
      resource_id: saved.id,
      metadata: { entity_type: data.entityType, file_name: data.fileName },
    });

    return saved;
  }

  async getJob(orgId: string, jobId: string): Promise<DataImportJob> {
    const job = await this.jobRepo.findOne({
      where: { id: jobId, organization_id: orgId },
      relations: ['rows'],
    });
    if (!job) {
      throw new NotFoundException('Import job not found');
    }
    return job;
  }

  async listJobs(
    orgId: string,
    options: { page?: number; limit?: number; status?: string; entityType?: string } = {},
  ): Promise<{ jobs: DataImportJob[]; total: number }> {
    const where: any = { organization_id: orgId };
    if (options.status) where.status = options.status;
    if (options.entityType) where.entity_type = options.entityType;

    const page = Math.max(options.page || 1, 1);
    const limit = Math.min(Math.max(options.limit || 20, 1), 100);

    const [jobs, total] = await this.jobRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { jobs, total };
  }

  async deleteJob(orgId: string, jobId: string, actorId: string): Promise<void> {
    const job = await this.getJob(orgId, jobId);
    if (job.status === 'committing' || job.status === 'committed') {
      throw new ConflictException(
        'Cannot delete a job that is being committed or has been committed',
      );
    }

    await this.rowRepo.delete({ job_id: jobId });
    await this.jobRepo.remove(job);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'data_import_job.delete',
      resource_type: 'data_import_job',
      resource_id: jobId,
    });
  }

  async parseAndPreview(
    orgId: string,
    actorId: string,
    jobId: string,
    csvText: string,
  ): Promise<ImportPreview> {
    const job = await this.getJob(orgId, jobId);
    if (job.status !== 'pending' && job.status !== 'failed') {
      throw new BadRequestException(
        `Cannot re-parse a job in status ${job.status}`,
      );
    }

    const { headers, rows } = parseCsvFile(csvText, { hasHeader: true });
    if (headers.length === 0) {
      throw new BadRequestException('CSV file has no header row');
    }

    // Build default template-based mappings for suggestions
    const template = job.template_id
      ? await this.templateRepo.findOne({ where: { id: job.template_id } })
      : null;

    const defaultMappings = this.getDefaultMappings(job.entity_type);
    const columnSuggestions: Record<string, string[]> = {};

    for (const header of headers) {
      columnSuggestions[header] = defaultMappings
        .filter((m) => m.source_field.toLowerCase().includes(header.toLowerCase()) ||
                       header.toLowerCase().includes(m.source_field.toLowerCase()))
        .map((m) => m.target_field);
    }

    // Persist parsed rows
    await this.rowRepo.delete({ job_id: jobId });

    const rowEntities = rows.map((row, index) => {
      const mapped = this.mapRow(row, defaultMappings);
      const errors = this.validateRow(job.entity_type, mapped);
      return this.rowRepo.create({
        job_id: jobId,
        row_number: index + 1,
        raw_row: row,
        mapped_row: errors.length ? {} : mapped,
        status: errors.length ? 'error' : 'valid',
        errors: errors.length
          ? Object.fromEntries(errors.map((e) => [e.field, e.messages]))
          : null,
      });
    });

    const validRows = rowEntities.filter((r) => r.status === 'valid').length;
    const errorRows = rowEntities.length - validRows;

    await this.jobRepo.save({
      ...job,
      status: 'parsing',
      total_rows: rowEntities.length,
      valid_rows: validRows,
      error_rows: errorRows,
      source_columns: headers,
    });

    await this.rowRepo.save(rowEntities);

    // Build sample preview (first 10 rows)
    const sampleRows = rowEntities.slice(0, 10).map((r) => ({
      rowNumber: r.row_number,
      mapped: r.mapped_row,
      errors: r.errors
        ? Object.entries(r.errors).map(([field, messages]) => ({
            field,
            messages,
          }))
        : [],
    }));

    return {
      jobId: job.id,
      headers,
      totalRows: rowEntities.length,
      validRows,
      errorRows,
      sampleRows,
      columnSuggestions,
    };
  }

  private getDefaultMappings(entityType: ImportEntityType): Array<{
    source_field: string;
    target_field: string;
    required: boolean;
  }> {
    const mappings: Record<ImportEntityType, Array<{ source_field: string; target_field: string; required: boolean }>> = {
      product: [
        { source_field: 'name', target_field: 'name', required: true },
        { source_field: 'sku', target_field: 'sku', required: false },
        { source_field: 'description', target_field: 'description', required: false },
        { source_field: 'category', target_field: 'category_id', required: false },
        { source_field: 'brand', target_field: 'brand_id', required: false },
        { source_field: 'base_price', target_field: 'base_price', required: false },
        { source_field: 'currency', target_field: 'currency', required: false },
        { source_field: 'hs_code', target_field: 'hs_code', required: false },
        { source_field: 'moq', target_field: 'moq', required: false },
        { source_field: 'lead_time_days', target_field: 'lead_time_days', required: false },
      ],
      supplier: [
        { source_field: 'company_name', target_field: 'company_name', required: true },
        { source_field: 'region', target_field: 'region', required: false },
        { source_field: 'country', target_field: 'country', required: false },
        { source_field: 'state', target_field: 'state', required: false },
        { source_field: 'city', target_field: 'city', required: false },
        { source_field: 'description', target_field: 'description', required: false },
      ],
      cost_center: [
        { source_field: 'name', target_field: 'name', required: true },
        { source_field: 'code', target_field: 'code', required: true },
        { source_field: 'description', target_field: 'description', required: false },
        { source_field: 'parent', target_field: 'parent_id', required: false },
      ],
      budget: [
        { source_field: 'name', target_field: 'name', required: true },
        { source_field: 'total_amount', target_field: 'total_amount', required: true },
        { source_field: 'cost_center', target_field: 'cost_center_id', required: false },
        { source_field: 'start_date', target_field: 'start_date', required: true },
        { source_field: 'end_date', target_field: 'end_date', required: true },
        { source_field: 'status', target_field: 'status', required: false },
      ],
    };
    return mappings[entityType];
  }

  private mapRow(
    row: Record<string, string>,
    mappings: Array<{ source_field: string; target_field: string; required: boolean }>,
  ): Record<string, any> {
    const mapped: Record<string, any> = {};
    for (const m of mappings) {
      const value = row[m.source_field];
      if (value === undefined || value === '') continue;
      mapped[m.target_field] = value;
    }
    return mapped;
  }

  private validateRow(
    entityType: ImportEntityType,
    mapped: Record<string, any>,
  ): ImportValidationError[] {
    const errors: ImportValidationError[] = [];

    if (entityType === 'product') {
      if (!mapped.name) {
        errors.push({ field: 'name', messages: ['Name is required'] });
      }
      if (mapped.base_price !== undefined) {
        const n = Number(mapped.base_price);
        if (!Number.isFinite(n) || n < 0) {
          errors.push({ field: 'base_price', messages: ['Must be a non-negative number'] });
        }
      }
      if (mapped.moq !== undefined) {
        const n = Number(mapped.moq);
        if (!Number.isFinite(n) || n < 0) {
          errors.push({ field: 'moq', messages: ['Must be a non-negative number'] });
        }
      }
      if (mapped.currency && !/^[A-Z]{3}$/.test(mapped.currency)) {
        errors.push({ field: 'currency', messages: ['Must be a 3-letter currency code'] });
      }
    }

    if (entityType === 'supplier') {
      if (!mapped.company_name) {
        errors.push({ field: 'company_name', messages: ['Company name is required'] });
      }
      if (mapped.country && mapped.country.length > 2) {
        errors.push({ field: 'country', messages: ['Country must be a 2-letter code'] });
      }
    }

    if (entityType === 'cost_center') {
      if (!mapped.name) {
        errors.push({ field: 'name', messages: ['Name is required'] });
      }
      if (!mapped.code) {
        errors.push({ field: 'code', messages: ['Code is required'] });
      }
    }

    if (entityType === 'budget') {
      if (!mapped.name) {
        errors.push({ field: 'name', messages: ['Name is required'] });
      }
      if (!mapped.total_amount) {
        const n = Number(mapped.total_amount);
        if (!Number.isFinite(n) || n < 0) {
          errors.push({ field: 'total_amount', messages: ['Must be a non-negative number'] });
        }
      }
      if (!mapped.start_date) {
        errors.push({ field: 'start_date', messages: ['Start date is required'] });
      }
      if (!mapped.end_date) {
        errors.push({ field: 'end_date', messages: ['End date is required'] });
      }
    }

    return errors;
  }

  async getRows(
    orgId: string,
    jobId: string,
    options: {
      status?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ rows: DataImportRow[]; total: number }> {
    const job = await this.getJob(orgId, jobId);
    const where: any = { job_id: jobId };
    if (options.status) where.status = options.status;

    const page = Math.max(options.page || 1, 1);
    const limit = Math.min(Math.max(options.limit || 50, 1), 200);

    const [rows, total] = await this.rowRepo.findAndCount({
      where,
      order: { row_number: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { rows, total };
  }

  async commitJob(
    orgId: string,
    actorId: string,
    jobId: string,
    options: { rowIds?: string[]; dryRun?: boolean } = {},
  ): Promise<CommitResult> {
    const job = await this.getJob(orgId, jobId);
    if (job.status !== 'validated' && job.status !== 'parsing' && job.status !== 'failed') {
      throw new BadRequestException(
        `Cannot commit a job in status ${job.status}. Validate rows first.`,
      );
    }

    const where: any = { job_id: jobId };
    if (options.rowIds && options.rowIds.length) {
      where.id = In(options.rowIds);
    } else {
      where.status = 'valid';
    }

    const rows = await this.rowRepo.find({ where, order: { row_number: 'ASC' } });
    if (rows.length === 0) {
      throw new BadRequestException('No rows to commit');
    }

    const results: CommitResult['results'] = [];
    let committed = 0;
    let failed = 0;

    if (options.dryRun) {
      for (const row of rows) {
        const errors = this.validateRow(job.entity_type, row.mapped_row || {});
        if (errors.length) {
          failed++;
          results.push({ rowNumber: row.row_number, errors });
        } else {
          committed++;
          results.push({ rowNumber: row.row_number });
        }
      }
      return { committed, failed, results };
    }

    await this.dataSource.transaction(async (manager) => {
      for (const row of rows) {
        const mapped = row.mapped_row || {};
        const errors = this.validateRow(job.entity_type, mapped);
        if (errors.length) {
          failed++;
          results.push({ rowNumber: row.row_number, errors });
          await manager.update(DataImportRow, row.id, {
            status: 'error',
            errors: Object.fromEntries(errors.map((e) => [e.field, e.messages])),
          });
          continue;
        }

        let entityId: string | undefined;
        try {
          entityId = await this.commitRow(manager, job.entity_type, mapped, orgId);
          await manager.update(DataImportRow, row.id, {
            status: 'committed',
            committed_entity_id: entityId,
            committed_entity_type: job.entity_type,
          });
          committed++;
          results.push({ rowNumber: row.row_number, entityId });
        } catch (error: any) {
          failed++;
          const commitErrors: ImportValidationError[] = [
            { field: '__commit__', messages: [error?.message || 'Commit failed'] },
          ];
          results.push({
            rowNumber: row.row_number,
            errors: commitErrors,
          });
          await manager.update(DataImportRow, row.id, {
            status: 'error',
            errors: Object.fromEntries(commitErrors.map((e) => [e.field, e.messages])),
          });
        }
      }

      await manager.update(DataImportJob, job.id, {
        status: 'committed',
        committed_rows: committed,
        completed_at: new Date(),
      });
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'data_import_job.commit',
      resource_type: 'data_import_job',
      resource_id: jobId,
      metadata: { entity_type: job.entity_type, committed, failed, total_rows: rows.length },
    });

    return { committed, failed, results };
  }

  private async commitRow(
    manager: any,
    entityType: ImportEntityType,
    mapped: Record<string, any>,
    orgId: string,
  ): Promise<string> {
    switch (entityType) {
      case 'product': {
        const product = this.productRepo.create({
          ...mapped,
          organization_id: orgId,
          status: mapped.status || 'active',
        });
        const saved = await manager.save(Product, product);
        return saved.id;
      }
      case 'supplier': {
        const org = await manager.findOne(Organization, { where: { id: orgId } });
        const supplier = this.supplierRepo.create({
          ...mapped,
          org_id: orgId,
          company_name: mapped.company_name || mapped.name,
          verification_status: 'unverified',
          reliability_score: 0,
          rating: 0,
          total_reviews: 0,
          response_rate: 0,
          on_time_delivery_rate: 0,
          quality_score: 0,
        });
        const saved = await manager.save(SupplierProfile, supplier);
        return saved.id;
      }
      case 'cost_center': {
        const costCenter = this.costCenterRepo.create({
          ...mapped,
          organization_id: orgId,
          is_active: mapped.is_active !== false,
        });
        const saved = await manager.save(CostCenter, costCenter);
        return saved.id;
      }
      case 'budget': {
        const budget = this.budgetRepo.create({
          ...mapped,
          organization_id: orgId,
          total_amount: Number(mapped.total_amount || 0),
          spent_amount: 0,
          status: mapped.status || 'active',
        });
        const saved = await manager.save(Budget, budget);
        return saved.id;
      }
      default:
        throw new BadRequestException(`Unsupported entity type: ${entityType}`);
    }
  }
}

