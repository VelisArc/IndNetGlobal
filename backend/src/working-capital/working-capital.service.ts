import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { WorkingCapitalProgram } from './entities/working-capital-program.entity';
import {
  WORKING_CAPITAL_PRODUCT_TYPE,
  WORKING_CAPITAL_STATUS,
} from './entities/working-capital-program.entity';
import {
  requireFields,
  requireEnum,
  requireNumber,
  requireString,
  parsePagination,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class WorkingCapitalService {
  private readonly logger = new Logger(WorkingCapitalService.name);

  constructor(
    @InjectRepository(WorkingCapitalProgram)
    private readonly wcRepo: Repository<WorkingCapitalProgram>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listPrograms(orgId: string, filters: {
    status?: string;
    productType?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.wcRepo
      .createQueryBuilder('w')
      .where('w.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('w.status = :status', { status: filters.status });
    }
    if (filters.productType) {
      qb.andWhere('w.product_type = :productType', { productType: filters.productType });
    }
    const [programs, total] = await qb
      .orderBy('w.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      programs,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createProgram(actor: any, body: {
    program_name: string;
    product_type?: string;
    total_facility_amount?: number;
    terms_and_conditions?: string | null;
    start_date?: string | null;
    maturity_date?: string | null;
    parties?: any[];
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['program_name']);
    const programName = requireString(body.program_name, 'program_name', {
      min: 2, max: 200,
    });

    const productType = requireEnum(
      body.product_type || 'supply_chain_finance',
      'product_type',
      WORKING_CAPITAL_PRODUCT_TYPE,
    );

    const facilityAmount = requireNumber(body.total_facility_amount, 'total_facility_amount', {
      min: 0,
    });

    const existing = await this.wcRepo.findOne({
      where: { organization_id: orgId, program_name: programName },
    });
    if (existing) {
      throw new BadRequestException('A program with this name already exists');
    }

    const parties = Array.isArray(body.parties) ? body.parties : [];

    const saved = await this.wcRepo.save(this.wcRepo.create({
      organization_id: orgId,
      program_name: programName,
      product_type: productType,
      status: 'draft',
      total_facility_amount: facilityAmount ?? 0,
      total_utilized_amount: 0,
      average_discount_rate_pct: 0,
      parties,
      tranches: [],
      terms_and_conditions: requireString(body.terms_and_conditions, 'terms_and_conditions', { max: 4000 }) || null,
      start_date: body.start_date || null,
      maturity_date: body.maturity_date || null,
      supplier_count: 0,
      invoice_count: 0,
      financed_invoice_count: 0,
      created_by: actor.id || null,
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'working_capital.program_create',
      resource_type: 'working_capital_program',
      resource_id: saved.id,
      metadata: { program_name: saved.program_name, product_type: saved.product_type },
    });

    await this.webhooks?.dispatchEvent(orgId, 'working_capital.program_created', {
      program_id: saved.id,
      program_name: saved.program_name,
      product_type: saved.product_type,
      total_facility_amount: saved.total_facility_amount,
    });

    return saved;
  }

  async getProgram(orgId: string, id: string) {
    const program = await this.wcRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!program) throw new NotFoundException('Working capital program not found');
    return program;
  }

  async updateProgram(actor: any, orgId: string, id: string, body: any) {
    const program = await this.wcRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!program) throw new NotFoundException('Working capital program not found');

    const updated = await this.wcRepo.save(this.wcRepo.merge(program, {
      program_name: requireString(body.program_name, 'program_name', { min: 2, max: 200 }) ?? program.program_name,
      product_type: body.product_type !== undefined
        ? requireEnum(body.product_type, 'product_type', WORKING_CAPITAL_PRODUCT_TYPE)
        : program.product_type,
      total_facility_amount: requireNumber(body.total_facility_amount, 'total_facility_amount', { min: 0 }) ?? program.total_facility_amount,
      terms_and_conditions: requireString(body.terms_and_conditions, 'terms_and_conditions', { max: 4000 }) ?? null,
      start_date: body.start_date !== undefined ? body.start_date || null : program.start_date,
      maturity_date: body.maturity_date !== undefined ? body.maturity_date || null : program.maturity_date,
      parties: Array.isArray(body.parties) ? body.parties : program.parties,
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'working_capital.program_update',
      resource_type: 'working_capital_program',
      resource_id: id,
    });

    await this.webhooks?.dispatchEvent(orgId, 'working_capital.program_updated', {
      program_id: id,
      program_name: updated.program_name,
    });

    return updated;
  }

  async addTranche(actor: any, orgId: string, id: string, body: {
    tranche_id?: string;
    invoice_id: string;
    invoice_amount: number;
    discount_rate_pct: number;
    amount_advanced: number;
    due_date?: string | null;
  }) {
    const program = await this.wcRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!program) throw new NotFoundException('Working capital program not found');

    const invoiceAmount = requireNumber(body.invoice_amount, 'invoice_amount', { min: 0 });
    const discountRate = requireNumber(body.discount_rate_pct, 'discount_rate_pct', { min: 0, max: 100 });
    const amountAdvanced = requireNumber(body.amount_advanced, 'amount_advanced', { min: 0 });

    const tranche = {
      tranche_id: requireString(body.tranche_id || crypto.randomUUID(), 'tranche_id'),
      invoice_id: requireString(body.invoice_id, 'invoice_id'),
      invoice_amount: invoiceAmount,
      discount_rate_pct: discountRate,
      amount_advanced: amountAdvanced,
      status: 'active',
      due_date: body.due_date || null,
    };

    const tranches = [...(program.tranches || []), tranche];
    const totalUtilized = round2(
      tranches.reduce((sum: number, t: any) => sum + (Number(t.amount_advanced) || 0), 0),
    );
    const avgDiscount = tranches.length > 0
      ? round2(tranches.reduce((sum: number, t: any) => sum + (Number(t.discount_rate_pct) || 0), 0) / tranches.length)
      : 0;

    const updated = await this.wcRepo.save(this.wcRepo.merge(program, {
      tranches,
      total_utilized_amount: totalUtilized,
      average_discount_rate_pct: avgDiscount,
      financed_invoice_count: tranches.length,
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'working_capital.tranche_add',
      resource_type: 'working_capital_program',
      resource_id: id,
      metadata: { invoice_id: body.invoice_id, amount_advanced: amountAdvanced },
    });

    await this.webhooks?.dispatchEvent(orgId, 'working_capital.tranche_added', {
      program_id: id,
      program_name: updated.program_name,
      invoice_id: body.invoice_id,
      amount_advanced: amountAdvanced,
    });

    return updated;
  }

  async archiveProgram(actor: any, orgId: string, id: string) {
    const program = await this.wcRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!program) throw new NotFoundException('Working capital program not found');

    const updated = await this.wcRepo.save(this.wcRepo.merge(program, {
      status: 'archived',
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'working_capital.program_archive',
      resource_type: 'working_capital_program',
      resource_id: id,
    });

    return updated;
  }

  async getSummary(orgId: string) {
    const total = await this.wcRepo.count({ where: { organization_id: orgId } });
    const active = await this.wcRepo.count({
      where: { organization_id: orgId, status: 'active' },
    });
    const approved = await this.wcRepo.count({
      where: { organization_id: orgId, status: 'approved' },
    });

    const totals = await this.wcRepo
      .createQueryBuilder('w')
      .select('COALESCE(SUM(w.total_facility_amount), 0)', 'facility_total')
      .addSelect('COALESCE(SUM(w.total_utilized_amount), 0)', 'utilized_total')
      .where('w.organization_id = :orgId', { orgId })
      .getRawOne();

    return {
      total,
      active,
      approved,
      total_facility_amount: Number(totals?.facility_total || 0),
      total_utilized_amount: Number(totals?.utilized_total || 0),
    };
  }
}
