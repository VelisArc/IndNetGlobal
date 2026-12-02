import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import {
  TaxProvision,
  TaxReconciliationItem,
  TpMethod,
  TransferPricingPolicy,
  TransferPricingStudy,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  armLengthAdjustment,
  armLengthRange,
  deferredTax,
  effectiveRatePct,
  reconcileEffectiveRate,
  round2,
  totalTaxProvision,
  withinArmLength,
} from './transfer-pricing-math.util';

export interface TpActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;
const PERIOD_PATTERN = /^[0-9]{4}-(0[1-9]|1[0-2])$/;

/** Transfer-pricing studies and tax provision computation. */
@Injectable()
export class TransferPricingService {
  private readonly logger = new Logger(TransferPricingService.name);

  constructor(
    @InjectRepository(TransferPricingPolicy)
    private readonly policies: Repository<TransferPricingPolicy>,
    @InjectRepository(TransferPricingStudy)
    private readonly studies: Repository<TransferPricingStudy>,
    @InjectRepository(TaxProvision)
    private readonly provisions: Repository<TaxProvision>,
    @InjectRepository(TaxReconciliationItem)
    private readonly reconItems: Repository<TaxReconciliationItem>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): TpActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: TpActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`TP audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`TP event ${topic} failed: ${String(error)}`);
    }
  }

  private assertPeriod(period: string): void {
    if (!PERIOD_PATTERN.test(String(period || ''))) {
      throw new BadRequestException('period must be in YYYY-MM format');
    }
  }

  private async policyOrThrow(organizationId: string, id: string) {
    const policy = await this.policies.findOne({ where: { id, organizationId } });
    if (!policy) throw new NotFoundException('Transfer pricing policy not found');
    return policy;
  }

  // ----- Policies -----

  async createPolicy(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const name = String(input.name || '').trim();
    if (!code || !name) throw new BadRequestException('code and name are required');
    if (!String(input.entity_from || '').trim() || !String(input.entity_to || '').trim()) {
      throw new BadRequestException('entity_from and entity_to are required');
    }
    const duplicate = await this.policies.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Policy code ${code} already exists`);
    const policy = this.policies.create({
      organizationId,
      code,
      name,
      method: (String(input.method || 'tnmm') as TpMethod),
      entityFrom: String(input.entity_from).trim(),
      entityTo: String(input.entity_to).trim(),
      product: String(input.product || '').trim(),
      currency: String(input.currency || 'INR').toUpperCase(),
    });
    const saved = await this.policies.save(policy);
    await this.log(actor, 'tp.policy.created', 'tp_policy', saved.id, { code });
    await this.emit(organizationId, 'tp.policy.created', { policy_id: saved.id, code });
    return saved;
  }

  async listPolicies(organizationId: string) {
    return this.policies
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId })
      .orderBy('p.code', 'ASC')
      .take(MAX_ROWS)
      .getMany();
  }

  // ----- Studies -----

  async createStudy(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    this.assertPeriod(input.period);
    const policy = await this.policyOrThrow(organizationId, String(input.policy_id || ''));
    const tested = Number(input.tested_value);
    if (!Number.isFinite(tested) || tested < 0) {
      throw new BadRequestException('tested_value must be a non-negative number');
    }
    const comparables: number[] = (input.comparables || [])
      .map((row: any) => Number(row.value))
      .filter((value: number) => Number.isFinite(value));
    if (comparables.length < 2) {
      throw new BadRequestException('at least two comparables are required');
    }
    const range = armLengthRange(comparables);
    const adjustment = armLengthAdjustment(tested, range.low, range.high);
    const study = this.studies.create({
      organizationId,
      policyId: policy.id,
      period: String(input.period),
      testedValue: round2(tested),
      armLow: range.low,
      armMedian: range.median,
      armHigh: range.high,
      adjustment,
      withinRange: withinArmLength(tested, range.low, range.high),
      status: 'draft',
    });
    const saved = await this.studies.save(study);
    await this.log(actor, 'tp.study.created', 'tp_study', saved.id, {
      policy_id: policy.id,
      period: saved.period,
      adjustment,
    });
    await this.emit(organizationId, 'tp.study.created', {
      study_id: saved.id,
      within_range: saved.withinRange,
    });
    return saved;
  }

  async listStudies(
    organizationId: string,
    filters: { policyId?: string; period?: string } = {},
  ) {
    const qb = this.studies
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });
    if (filters.policyId) qb.andWhere('s.policy_id = :policyId', { policyId: filters.policyId });
    if (filters.period) qb.andWhere('s.period = :period', { period: filters.period });
    return qb.orderBy('s.period', 'DESC').take(MAX_ROWS).getMany();
  }

  async finalizeStudy(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const study = await this.studies.findOne({ where: { id, organizationId } });
    if (!study) throw new NotFoundException('Study not found');
    if (study.status === 'finalized') {
      throw new BadRequestException('Study is already finalized');
    }
    study.status = 'finalized';
    study.finalizedBy = actor.id;
    const saved = await this.studies.save(study);
    await this.log(actor, 'tp.study.finalized', 'tp_study', id, { period: study.period });
    await this.emit(organizationId, 'tp.study.finalized', { study_id: id });
    return saved;
  }

  // ----- Tax provisions -----

  async upsertProvision(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    this.assertPeriod(input.period);
    const pretax = Number(input.pretax_income);
    if (!Number.isFinite(pretax)) {
      throw new BadRequestException('pretax_income must be a number');
    }
    const statutoryRate = Number(input.statutory_rate_pct) || 0;
    const currentTax =
      input.current_tax !== undefined && input.current_tax !== null
        ? round2(Number(input.current_tax))
        : round2(pretax * (statutoryRate / 100));
    let deferred = 0;
    if (input.deferred_tax !== undefined && input.deferred_tax !== null) {
      deferred = round2(Number(input.deferred_tax));
    } else if (input.timing_difference !== undefined && input.timing_difference !== null) {
      deferred = deferredTax(Number(input.timing_difference), statutoryRate);
    }
    const total = totalTaxProvision(currentTax, deferred);
    const effective = effectiveRatePct(pretax, total);
    const existing = await this.provisions.findOne({
      where: { organizationId, period: String(input.period) },
    });
    if (existing) {
      if (existing.status === 'finalized') {
        throw new BadRequestException('A finalized provision cannot be recalculated');
      }
      existing.entity = String(input.entity || existing.entity || 'Group');
      existing.pretaxIncome = round2(pretax);
      existing.statutoryRatePct = statutoryRate;
      existing.currentTax = currentTax;
      existing.deferredTax = deferred;
      existing.totalTax = total;
      existing.effectiveRatePct = effective;
      const saved = await this.provisions.save(existing);
      await this.log(actor, 'tp.provision.updated', 'tp_tax_provision', saved.id, {
        period: saved.period,
      });
      return this.getProvision(organizationId, saved.id);
    }
    const provision = this.provisions.create({
      organizationId,
      period: String(input.period),
      entity: String(input.entity || 'Group'),
      pretaxIncome: round2(pretax),
      statutoryRatePct: statutoryRate,
      currentTax,
      deferredTax: deferred,
      totalTax: total,
      effectiveRatePct: effective,
      status: 'draft',
    });
    const saved = await this.provisions.save(provision);
    await this.log(actor, 'tp.provision.created', 'tp_tax_provision', saved.id, {
      period: saved.period,
      total_tax: total,
    });
    await this.emit(organizationId, 'tp.provision.created', {
      provision_id: saved.id,
      total_tax: total,
    });
    return this.getProvision(organizationId, saved.id);
  }

  async listProvisions(organizationId: string, status?: string) {
    const qb = this.provisions
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId });
    if (status && status !== 'all') qb.andWhere('p.status = :status', { status });
    return qb.orderBy('p.period', 'DESC').take(MAX_ROWS).getMany();
  }

  async getProvision(organizationId: string, id: string) {
    const provision = await this.provisions.findOne({ where: { id, organizationId } });
    if (!provision) throw new NotFoundException('Tax provision not found');
    const items = await this.reconItems.find({
      where: { organizationId, provisionId: id },
      order: { createdAt: 'ASC' },
    });
    const reconciliation = reconcileEffectiveRate(
      Number(provision.pretaxIncome),
      Number(provision.statutoryRatePct),
      items.map((item) => ({ amount: Number(item.amount) })),
    );
    return { ...provision, reconciliation_items: items, reconciliation };
  }

  async setReconciliation(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const provision = await this.provisions.findOne({ where: { id, organizationId } });
    if (!provision) throw new NotFoundException('Tax provision not found');
    if (provision.status === 'finalized') {
      throw new BadRequestException('A finalized provision is locked');
    }
    const items = (input.items || []).map((row: any) => ({
      category: String(row.category || '').trim(),
      amount: round2(Number(row.amount) || 0),
      note: row.note ? String(row.note) : null,
    }));
    if (items.some((row: any) => !row.category)) {
      throw new BadRequestException('each reconciliation item needs a category');
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(TaxReconciliationItem, { organizationId, provisionId: id });
      if (items.length > 0) {
        const rows = items.map((row: any) =>
          manager.create(TaxReconciliationItem, {
            organizationId,
            provisionId: id,
            category: row.category,
            amount: row.amount,
            note: row.note,
          }),
        );
        await manager.save(rows);
      }
    });
    await this.log(actor, 'tp.provision.reconciled', 'tp_tax_provision', id, {
      items: items.length,
    });
    return this.getProvision(organizationId, id);
  }

  async finalizeProvision(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const provision = await this.provisions.findOne({ where: { id, organizationId } });
    if (!provision) throw new NotFoundException('Tax provision not found');
    if (provision.status === 'finalized') {
      throw new BadRequestException('Provision is already finalized');
    }
    provision.status = 'finalized';
    provision.finalizedBy = actor.id;
    const saved = await this.provisions.save(provision);
    await this.log(actor, 'tp.provision.finalized', 'tp_tax_provision', id, {
      period: provision.period,
      total_tax: Number(provision.totalTax),
    });
    await this.emit(organizationId, 'tp.provision.finalized', {
      provision_id: id,
      total_tax: Number(provision.totalTax),
    });
    return this.getProvision(organizationId, id);
  }

  // ----- Dashboard -----

  async getDashboard(organizationId: string) {
    const [policies, studies, provisions] = await Promise.all([
      this.policies.find({ where: { organizationId } }),
      this.studies.find({ where: { organizationId } }),
      this.provisions.find({ where: { organizationId } }),
    ]);
    const finalized = provisions.filter((p) => p.status === 'finalized');
    return {
      policies: { total: policies.length },
      studies: {
        total: studies.length,
        finalized: studies.filter((s) => s.status === 'finalized').length,
        out_of_range: studies.filter((s) => !s.withinRange).length,
      },
      provisions: {
        total: provisions.length,
        draft: provisions.filter((p) => p.status === 'draft').length,
        finalized: finalized.length,
        total_tax: round2(provisions.reduce((sum, p) => sum + Number(p.totalTax), 0)),
        total_pretax: round2(provisions.reduce((sum, p) => sum + Number(p.pretaxIncome), 0)),
      },
      out_of_range_studies: studies
        .filter((s) => !s.withinRange)
        .sort((a, b) => Number(b.adjustment) - Number(a.adjustment))
        .slice(0, 10)
        .map((s) => ({
          id: s.id,
          period: s.period,
          tested_value: Number(s.testedValue),
          arm_low: Number(s.armLow),
          arm_high: Number(s.armHigh),
          adjustment: Number(s.adjustment),
        })),
    };
  }
}