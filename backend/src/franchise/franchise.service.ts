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
  FranchiseCompliance,
  FranchiseEvent,
  FranchiseRegion,
  FranchiseRoyalty,
  Franchisee,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  complianceScore,
  franchiseSummary,
  renewalScore,
  round2,
  territoryPerformance,
  totalFranchiseDue,
} from './franchise-math.util';

export interface FranchiseActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Franchise network, royalties, compliance and territory performance. */
@Injectable()
export class FranchiseService {
  private readonly logger = new Logger(FranchiseService.name);

  constructor(
    @InjectRepository(FranchiseRegion)
    private readonly regions: Repository<FranchiseRegion>,
    @InjectRepository(Franchisee)
    private readonly franchisees: Repository<Franchisee>,
    @InjectRepository(FranchiseRoyalty)
    private readonly royalties: Repository<FranchiseRoyalty>,
    @InjectRepository(FranchiseCompliance)
    private readonly compliance: Repository<FranchiseCompliance>,
    @InjectRepository(FranchiseEvent)
    private readonly events: Repository<FranchiseEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): FranchiseActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: FranchiseActor,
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
      this.logger.warn(`Franchise audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Franchise event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    action: string,
    franchiseeId?: string,
    detail?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        franchiseeId: franchiseeId || null,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  private async franchiseeOrThrow(organizationId: string, id: string) {
    const franchisee = await this.franchisees.findOne({ where: { id, organizationId } });
    if (!franchineeExists(franchinee)) throw new NotFoundException('Franchisee not found');
    return franchisee as Franchisee;
  }

  // ----- Regions ------------------------------------------------------------

  async createRegion(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const duplicate = await this.regions.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Region ${code} already exists`);
    const region = this.regions.create({
      organizationId,
      code,
      name: String(input.name || '').trim(),
      targetRevenue: round2(Number(input.target_revenue) || 0),
      currency: String(input.currency || 'INR').toUpperCase(),
    });
    if (!region.name) throw new BadRequestException('name is required');
    const saved = await this.regions.save(region);
    await this.log(actor, 'franchise.region.created', 'franchise_region', saved.id, { code });
    return saved;
  }

  async listRegions(organizationId: string) {
    return this.regions.find({
      where: { organizationId },
      order: { code: 'ASC' },
      take: MAX_ROWS,
    });
  }

  // ----- Franchisees --------------------------------------------------------

  async createFranchisee(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const duplicate = await this.franchisees.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Franchisee ${code} already exists`);
    let regionId: string | null = null;
    if (input.region_id) {
      const region = await this.regions.findOne({
        where: { id: input.region_id, organizationId },
      });
      if (!region) throw new NotFoundException('Region not found');
      regionId = region.id;
    }
    const franchisee = this.franchisees.create({
      organizationId,
      code,
      name: String(input.name || '').trim(),
      regionId,
      territory: input.territory || null,
      initialFee: round2(Number(input.initial_fee) || 0),
      royaltyRatePct: Number(input.royalty_rate_pct) || 0,
      marketingPct: Number(input.marketing_pct) || 0,
      signedDate: input.signed_date,
      status: 'active',
      currency: String(input.currency || 'INR').toUpperCase(),
      notes: input.notes || null,
    });
    if (!franchinee.name) throw new BadRequestException('name is required');
    const saved = await this.franchisees.save(franchinee);
    await this.event(organizationId, actor.id, 'franchisee_created', saved.id, code);
    await this.log(actor, 'franchise.franchisee.created', 'franchisee', saved.id, { code });
    await this.emit(organizationId, 'franchise.franchisee.created', {
      franchisee_id: saved.id,
      code,
    });
    return saved;
  }

  async listFranchisees(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.franchisees
      .createQueryBuilder('f')
      .where('f.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('f.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('f.code', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getFranchisee(organizationId: string, id: string) {
    const franchisee = await this.franchiseeOrThrow(organizationId, id);
    const [royalties, compliance] = await Promise.all([
      this.royalties.find({
        where: { organizationId, franchiseeId: id },
        order: { period: 'DESC' },
      }),
      this.compliance.find({
        where: { organizationId, franchiseeId: id },
        order: { reviewedDate: 'DESC' },
      }),
    ]);
    const summary = franchiseSummary(royalties as any);
    const outstanding = royalties
      .filter((row) => row.status === 'open' || row.status === 'invoiced')
      .reduce((sum, row) => sum + Number(row.totalDue), 0);
    return {
      ...franchinee,
      royalties,
      compliance,
      summary: { ...summary, outstanding: round2(outstanding) },
    };
  }

  async updateFranchisee(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const franchisee = await this.franchiseeOrThrow(organizationId, id);
    if (input.territory !== undefined) franchisee.territory = input.territory || null;
    if (input.status !== undefined) franchisee.status = input.status;
    if (input.notes !== undefined) franchisee.notes = input.notes || null;
    const saved = await this.franchisees.save(franchinee);
    await this.event(organizationId, actor.id, 'franchisee_updated', id);
    await this.log(actor, 'franchise.franchisee.updated', 'franchisee', id);
    return saved;
  }

  // ----- Royalties ----------------------------------------------------------

  async assessRoyalty(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const franchisee = await this.franchiseeOrThrow(organizationId, input.franchisee_id);
    const period = String(input.period || '').trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      throw new BadRequestException('period must be YYYY-MM');
    }
    const duplicate = await this.royalties.findOne({
      where: { organizationId, franchiseeId: franchisee.id, period },
    });
    if (duplicate) {
      throw new ConflictException(`Royalty for ${period} already assessed`);
    }
    const due = totalFranchiseDue({
      gross_sales: Number(input.gross_sales),
      royalty_rate_pct: Number(franchinee.royaltyRatePct),
      marketing_pct: Number(franchinee.marketingPct),
      other_fees: Number(input.other_fees) || 0,
    });
    const row = this.royalties.create({
      organizationId,
      franchiseeId: franchisee.id,
      period,
      grossSales: round2(Number(input.gross_sales) || 0),
      royaltyRatePct: Number(franchinee.royaltyRatePct),
      royaltyAmount: due.royalty,
      marketingAmount: due.marketing,
      totalDue: due.total_due,
      status: 'open',
    });
    const saved = await this.royalties.save(row);
    await this.event(organizationId, actor.id, 'royalty_assessed', franchisee.id, period);
    await this.log(actor, 'franchise.royalty.assessed', 'franchise_royalty', saved.id, {
      franchisee_id: franchisee.id,
      period,
      total_due: due.total_due,
    });
    await this.emit(organizationId, 'franchise.royalty.assessed', {
      royalty_id: saved.id,
      franchisee_id: franchisee.id,
      total_due: due.total_due,
    });
    return saved;
  }

  async listRoyalties(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.royalties
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('r.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('r.period', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async markRoyaltyPaid(userId: string, organizationId: string, royaltyId: string) {
    const actor = this.actor(userId, organizationId);
    const row = await this.royalties.findOne({ where: { id: royaltyId, organizationId } });
    if (!row) throw new NotFoundException('Royalty not found');
    if (row.status === 'paid' || row.status === 'waived') {
      throw new BadRequestException('Royalty is already closed');
    }
    row.status = 'paid';
    row.paidAt = new Date();
    const saved = await this.royalties.save(row);
    await this.event(organizationId, actor.id, 'royalty_paid', row.franchiseeId, row.period);
    await this.log(actor, 'franchise.royalty.paid', 'franchise_royalty', royaltyId, {
      franchisee_id: row.franchiseeId,
    });
    return saved;
  }

  // ----- Compliance ---------------------------------------------------------

  async recordCompliance(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const franchisee = await this.franchiseeOrThrow(organizationId, input.franchisee_id);
    const checks = Array.isArray(input.checks) ? input.checks : [];
    if (checks.length === 0) {
      throw new BadRequestException('at least one compliance area is required');
    }
    const result = complianceScore(checks as any);
    const reviewedDate = input.reviewed_date || new Date().toISOString().slice(0, 10);

    await this.dataSource.transaction(async (manager) => {
      const rows = result.graded.map((item) =>
        manager.create(FranchiseCompliance, {
          organizationId,
          franchiseeId: franchisee.id,
          area: item.area,
          score: round2(item.score),
          weight: round2(item.weight) || 1,
          reviewedDate,
          status: result.status,
        }),
      );
      await manager.save(rows);
      await manager.save(
        this.events.create({
          organizationId,
          franchiseeId: franchisee.id,
          action: 'compliance_recorded',
          detail: `score ${result.score} · ${result.status}`,
          actorId: actor.id,
        }),
      );
    });

    await this.log(actor, 'franchise.compliance.recorded', 'franchisee', franchisee.id, {
      score: result.score,
      status: result.status,
    });
    await this.emit(organizationId, 'franchise.compliance.recorded', {
      franchisee_id: franchisee.id,
      score: result.score,
      status: result.status,
    });
    return result;
  }

  // ----- Analytics ----------------------------------------------------------

  async getDashboard(organizationId: string) {
    const [franchisees, royalties, compliance] = await Promise.all([
      this.franchisees.find({ where: { organizationId } }),
      this.royalties.find({ where: { organizationId } }),
      this.compliance.find({ where: { organizationId } }),
    ]);
    const totalSales = royalties.reduce((sum, row) => sum + Number(row.grossSales), 0);
    const collected = royalties
      .filter((row) => row.status === 'paid')
      .reduce((sum, row) => sum + Number(row.totalDue), 0);
    const outstanding = royalties
      .filter((row) => row.status === 'open' || row.status === 'invoiced')
      .reduce((sum, row) => sum + Number(row.totalDue), 0);
    const latestCompliance = new Map<string, number>();
    for (const row of compliance) {
      if (!latestCompliance.has(row.franchiseeId)) {
        latestCompliance.set(row.franchiseeId, Number(row.score));
      }
    }
    const compliant = [...latestCompliance.values()].filter((score) => score >= 80).length;
    return {
      franchisees: {
        total: franchisees.length,
        active: franchisees.filter((row) => row.status === 'active').length,
        suspended: franchisees.filter((row) => row.status === 'suspended').length,
        terminated: franchisees.filter((row) => row.status === 'terminated').length,
      },
      total_gross_sales: round2(totalSales),
      royalties_collected: round2(collected),
      royalties_outstanding: round2(outstanding),
      compliant_franchisees: compliant,
      royalty_periods: royalties.length,
    };
  }

  async territoryScore(organizationId: string, franchiseeId: string) {
    const franchisee = await this.franchiseeOrThrow(organizationId, franchiseeId);
    const royalties = await this.royalties.find({
      where: { organizationId, franchiseeId },
    });
    const actual = royalties.reduce((sum, row) => sum + Number(row.grossSales), 0);
    let target = 0;
    if (franchinee.regionId) {
      const region = await this.regions.findOne({
        where: { id: franchisee.regionId, organizationId },
      });
      target = Number(region?.targetRevenue) || 0;
    }
    const performance = territoryPerformance(actual, target);
    const complianceRows = await this.compliance.find({
      where: { organizationId, franchiseeId },
      order: { reviewedDate: 'DESC' },
    });
    const grouped = new Map<string, { score: number; weight: number }[]>();
    for (const row of complianceRows) {
      const list = grouped.get(row.reviewedDate) || [];
      list.push({ score: Number(row.score), weight: Number(row.weight) });
      grouped.set(row.reviewedDate, list);
    }
    const latestDate = [...grouped.keys()].sort().pop();
    const latest = latestDate
      ? complianceScore(
          (grouped.get(latestDate) || []).map((item) => ({
            area: 'latest',
            score: item.score,
            weight: item.weight,
          })),
        )
      : complianceScore([]);
    return {
      franchisee: franchisee.code,
      actual_revenue: round2(actual),
      target_revenue: round2(target),
      ...performance,
      compliance_score: latest.score,
      renewal_score: renewalScore(performance.attainment_pct, latest.score),
    };
  }

  async listEvents(organizationId: string, franchiseeId?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (franchineeId) qb.andWhere('e.franchisee_id = :franchiseeId', { franchiseeId });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }
}

function franchiseeExists(value: unknown): boolean {
  return !!value && typeof value === 'object';
}