import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import {
  CertificationStatus,
  LeadStatus,
  MdfClaimStatus,
  MdfProgramStatus,
  PrmDealRegistration,
  PrmEvent,
  PrmLeadDistribution,
  PrmMdfClaim,
  PrmMdfProgram,
  PrmPartner,
  PrmPartnerCertification,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  dealProtectionActive,
  dealSummary,
  mdfUtilization,
  partnerRollup,
  partnerScore,
  roundRobinPartner,
  tierRecommendation,
} from './prm-math.util';

export interface PrmActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

function dealNumber(seq: number, year: number): string {
  return `DEAL-${year}-${String(seq).padStart(4, '0')}`;
}
function claimCode(seq: number): string {
  return `MDF-${String(seq).padStart(4, '0')}`;
}
function leadCode(seq: number): string {
  return `LEAD-${String(seq).padStart(4, '0')}`;
}

@Injectable()
export class PrmService {
  private readonly logger = new Logger(PrmService.name);

  constructor(
    @InjectRepository(PrmPartner)
    private readonly partners: Repository<PrmPartner>,
    @InjectRepository(PrmDealRegistration)
    private readonly deals: Repository<PrmDealRegistration>,
    @InjectRepository(PrmMdfProgram)
    private readonly programs: Repository<PrmMdfProgram>,
    @InjectRepository(PrmMdfClaim)
    private readonly claims: Repository<PrmMdfClaim>,
    @InjectRepository(PrmLeadDistribution)
    private readonly leads: Repository<PrmLeadDistribution>,
    @InjectRepository(PrmPartnerCertification)
    private readonly certifications: Repository<PrmPartnerCertification>,
    @InjectRepository(PrmEvent)
    private readonly events: Repository<PrmEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): PrmActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: PrmActor,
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
      this.logger.warn(`PRM audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`PRM event ${topic} failed: ${String(error)}`);
    }
  }

  private async recordEvent(
    organizationId: string,
    actorId: string,
    entityType: string,
    entityId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    const event = this.events.create({
      organizationId,
      entityType,
      entityId,
      action,
      detail: detail || null,
      actorUserId: actorId,
    });
    await this.events.save(event);
  }

  private async partnerOrThrow(organizationId: string, id: string) {
    const partner = await this.partners.findOne({ where: { id, organizationId } });
    if (!partner) throw new NotFoundException('Partner not found');
    return partner;
  }

  private async dealOrThrow(organizationId: string, id: string) {
    const deal = await this.deals.findOne({ where: { id, organizationId } });
    if (!deal) throw new NotFoundException('Deal registration not found');
    return deal;
  }

  private async programOrThrow(organizationId: string, id: string) {
    const program = await this.programs.findOne({ where: { id, organizationId } });
    if (!program) throw new NotFoundException('MDF program not found');
    return program;
  }

  private async claimOrThrow(organizationId: string, id: string) {
    const claim = await this.claims.findOne({ where: { id, organizationId } });
    if (!claim) throw new NotFoundException('MDF claim not found');
    return claim;
  }

  // ------------------------------------------------------------------ Partners

  async createPartner(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.partnerCode || '').trim().toUpperCase();
    const name = String(input.name || '').trim();
    if (!code) throw new BadRequestException('partnerCode is required');
    if (!name) throw new BadRequestException('name is required');
    const duplicate = await this.partners.findOne({
      where: { organizationId, partnerCode: code },
    });
    if (duplicate) throw new ConflictException(`Partner code ${code} already exists`);

    const partner = this.partners.create({
      organizationId,
      partnerCode: code,
      name,
      classification: input.classification || 'reseller',
      tier: input.tier || 'bronze',
      status: input.status || 'prospect',
      contactName: input.contactName || null,
      contactEmail: input.contactEmail || null,
      contactPhone: input.contactPhone || null,
      address: input.address || null,
      city: input.city || null,
      state: input.state || null,
      postalCode: input.postalCode || null,
      country: input.country || null,
      website: input.website || null,
      notes: input.notes || null,
    });
    const saved = await this.partners.save(partner);
    await this.recordEvent(organizationId, actor.id, 'partner', saved.id, 'created', code);
    await this.log(actor, 'prm.partner.created', 'prm_partner', saved.id, { code, classification: saved.classification, tier: saved.tier });
    return saved;
  }

  async listPartners(
    organizationId: string,
    filters: { status?: string; tier?: string; classification?: string; page?: number; limit?: number; search?: string } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.partners
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('p.status = :status', { status: filters.status });
    if (filters.tier && filters.tier !== 'all') qb.andWhere('p.tier = :tier', { tier: filters.tier });
    if (filters.classification && filters.classification !== 'all') {
      qb.andWhere('p.classification = :classification', { classification: filters.classification });
    }
    if (filters.search) {
      qb.andWhere('(p.name ILIKE :search OR p.partnerCode ILIKE :search OR p.contactEmail ILIKE :search)', { search: `%${filters.search}%` });
    }
    const [items, total] = await qb.orderBy('p.created_at', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async getPartner(organizationId: string, id: string) {
    return this.partnerOrThrow(organizationId, id);
  }

  async updatePartner(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const partner = await this.partnerOrThrow(organizationId, id);
    const whitelist = [
      'name', 'classification', 'tier', 'status', 'contactName', 'contactEmail',
      'contactPhone', 'address', 'city', 'state', 'postalCode', 'country', 'website', 'notes',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (partner as any)[key] = input[key];
        changed.push(key);
      }
    }
    const saved = await this.partners.save(partner);
    await this.recordEvent(organizationId, actor.id, 'partner', id, 'updated', changed.join(','));
    await this.log(actor, 'prm.partner.updated', 'prm_partner', id, { changed });
    return saved;
  }

  async setPartnerStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const partner = await this.partnerOrThrow(organizationId, id);
    if (!['prospect', 'active', 'suspended', 'terminated'].includes(status)) {
      throw new BadRequestException('Invalid partner status');
    }
    partner.status = status as any;
    const saved = await this.partners.save(partner);
    await this.recordEvent(organizationId, actor.id, 'partner', id, 'status', status);
    await this.log(actor, 'prm.partner.status_changed', 'prm_partner', id, { status });
    await this.emit(organizationId, 'prm.partner.status_changed', { partner_id: id, status });
    return saved;
  }

  async scorePartner(organizationId: string, id: string) {
    const partner = await this.partnerOrThrow(organizationId, id);
    const dealRows = await this.deals.find({ where: { organizationId, partnerId: id } });
    const programRows = await this.programs.find({ where: { organizationId } });
    const mdf = programRows.reduce(
      (acc, p) => ({
        totalBudget: acc.totalBudget + Number(p.totalBudget || 0),
        allocatedBudget: acc.allocatedBudget + Number(p.allocatedBudget || 0),
        spentBudget: acc.spentBudget + Number(p.spentBudget || 0),
      }),
      { totalBudget: 0, allocatedBudget: 0, spentBudget: 0 },
    );
    const wonPipeline = dealRows
      .filter((d) => d.status === 'won')
      .reduce((s, d) => s + Number(d.actualValue || d.estimatedValue || 0), 0);
    const wonDeals = dealRows.filter((d) => d.status === 'won');
    const score = partnerScore({
      tier: partner.tier,
      status: partner.status,
      totalRegisteredDeals: dealRows.length,
      totalWonDeals: wonDeals.length,
      registeredPipelineValue: dealRows.reduce((s, d) => s + Number(d.estimatedValue || 0), 0),
      wonPipelineValue: wonPipeline,
      certified: partner.certified === true,
      mdfSpentRatio: mdf.allocatedBudget > 0 ? mdf.spentBudget / mdf.allocatedBudget : 0,
    });
    const tierRec = tierRecommendation(partner.tier, {
      score,
      totalWonDeals: wonDeals.length,
      wonPipelineValue: wonPipeline,
    });
    await this.log({ id: '', organization_id: organizationId }, 'prm.partner.scored', 'prm_partner', id, { score, tier: tierRec.recommendedTier, action: tierRec.action });
    return { partnerId: id, score, tier: partner.tier, tierRecommendation: tierRec };
  }

  async partnerRollup(organizationId: string, id: string) {
    const partner = await this.partnerOrThrow(organizationId, id);
    const dealRows = await this.deals.find({ where: { organizationId, partnerId: id } });
    const programRows = await this.programs.find({ where: { organizationId } });
    const mdf = programRows.reduce(
      (acc, p) => ({
        totalBudget: acc.totalBudget + Number(p.totalBudget || 0),
        allocatedBudget: acc.allocatedBudget + Number(p.allocatedBudget || 0),
        spentBudget: acc.spentBudget + Number(p.spentBudget || 0),
      }),
      { totalBudget: 0, allocatedBudget: 0, spentBudget: 0 },
    );
    const wonPipeline = dealRows
      .filter((d) => d.status === 'won')
      .reduce((s, d) => s + Number(d.actualValue || d.estimatedValue || 0), 0);
    const wonDeals = dealRows.filter((d) => d.status === 'won');
    const score = partnerScore({
      tier: partner.tier,
      status: partner.status,
      totalRegisteredDeals: dealRows.length,
      totalWonDeals: wonDeals.length,
      registeredPipelineValue: dealRows.reduce((s, d) => s + Number(d.estimatedValue || 0), 0),
      wonPipelineValue: wonPipeline,
      certified: partner.certified === true,
      mdfSpentRatio: mdf.allocatedBudget > 0 ? mdf.spentBudget / mdf.allocatedBudget : 0,
    });
    const tierRec = tierRecommendation(partner.tier, {
      score,
      totalWonDeals: wonDeals.length,
      wonPipelineValue: wonPipeline,
    });
    return partnerRollup({
      partnerId: id,
      tier: partner.tier,
      status: partner.status,
      totalRegisteredDeals: dealRows.length,
      totalWonDeals: wonDeals.length,
      registeredPipelineValue: dealRows.reduce((s, d) => s + Number(d.estimatedValue || 0), 0),
      wonPipelineValue: wonPipeline,
      certified: partner.certified === true,
      mdfSpentRatio: mdf.allocatedBudget > 0 ? mdf.spentBudget / mdf.allocatedBudget : 0,
      deals: dealRows.map((d) => ({
        status: d.status,
        estimatedValue: Number(d.estimatedValue || 0),
        actualValue: d.actualValue ? Number(d.actualValue) : undefined,
        registeredOn: d.registeredOn ? new Date(d.registeredOn) : null,
        closedAt: d.closedAt ? new Date(d.closedAt) : null,
      })),
      mdf,
    });
  }

  async deletePartner(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const partner = await this.partnerOrThrow(organizationId, id);
    const activeDeals = await this.deals.count({
      where: { organizationId, partnerId: id, status: 'registered' },
    });
    if (activeDeals > 0) {
      throw new BadRequestException('Cannot delete a partner with active registered deals');
    }
    await this.partners.remove(partner);
    await this.recordEvent(organizationId, actor.id, 'partner', id, 'deleted', partner.partnerCode);
    await this.log(actor, 'prm.partner.deleted', 'prm_partner', id, { code: partner.partnerCode });
    return { deleted: true, id };
  }

  // ------------------------------------------------------------ Deal registrations

  async listDeals(
    organizationId: string,
    filters: { status?: string; partnerId?: string; page?: number; limit?: number; search?: string } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.deals
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('d.status = :status', { status: filters.status });
    if (filters.partnerId) qb.andWhere('d.partner_id = :partnerId', { partnerId: filters.partnerId });
    if (filters.search) {
      qb.andWhere('(d.dealName ILIKE :search OR d.dealCode ILIKE :search OR d.accountName ILIKE :search)', { search: `%${filters.search}%` });
    }
    const [items, total] = await qb.orderBy('d.created_at', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async createDeal(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const partner = await this.partners.findOne({
      where: { id: input.partnerId, organizationId },
    });
    if (!partner) throw new NotFoundException('Partner not found');

    const count = await this.deals.count({ where: { organizationId } });
    const year = new Date().getFullYear();
    const dealCode = dealNumber(count + 1, year);
    const dealName = String(input.dealName || '').trim();
    if (!dealName) throw new BadRequestException('dealName is required');

    const protectionExpiry = input.protectionExpiresOn
      ? new Date(input.protectionExpiresOn)
      : null;
    if (protectionExpiry && protectionExpiry.getTime() <= Date.now()) {
      throw new BadRequestException('protectionExpiresOn must be in the future');
    }

    const deal = this.deals.create({
      organizationId,
      partnerId: input.partnerId,
      partnerProgramId: input.partnerProgramId || null,
      dealCode,
      dealName,
      accountName: input.accountName || null,
      contactName: input.contactName || null,
      contactEmail: input.contactEmail || null,
      estimatedValue: Number(input.estimatedValue || 0),
      estimatedMarginPct: Number(input.estimatedMarginPct || 0),
      status: 'registered',
      registeredOn: new Date(),
      protectionExpiresOn: protectionExpiry,
      expectedCloseOn: input.expectedCloseOn ? new Date(input.expectedCloseOn) : null,
      products: input.products || null,
      notes: input.notes || null,
    });
    const saved = await this.deals.save(deal);
    partner.totalRegisteredDeals = (partner.totalRegisteredDeals || 0) + 1;
    partner.registeredPipelineValue =
      (partner.registeredPipelineValue || 0) + Number(saved.estimatedValue || 0);
    await this.partners.save(partner);
    await this.recordEvent(organizationId, actor.id, 'deal', saved.id, 'registered', dealCode);
    await this.log(actor, 'prm.deal.registered', 'prm_deal_registration', saved.id, { dealCode, partnerId: input.partnerId });
    await this.emit(organizationId, 'prm.deal.registered', { deal_id: saved.id, partner_id: input.partnerId, dealCode });
    return saved;
  }

  async updateDeal(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const deal = await this.deals.findOne({ where: { id, organizationId } });
    if (!deal) throw new NotFoundException('Deal registration not found');

    const whitelist = [
      'dealName', 'accountName', 'contactName', 'contactEmail', 'estimatedValue',
      'estimatedMarginPct', 'products', 'notes', 'expectedCloseOn',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (deal as any)[key] = input[key];
        changed.push(key);
      }
    }
    if (input.protectionExpiresOn !== undefined) {
      deal.protectionExpiresOn = new Date(input.protectionExpiresOn);
      changed.push('protectionExpiresOn');
    }
    const saved = await this.deals.save(deal);
    await this.recordEvent(organizationId, actor.id, 'deal', id, 'updated', changed.join(','));
    await this.log(actor, 'prm.deal.updated', 'prm_deal_registration', id, { changed });
    return saved;
  }

  async setDealStatus(userId: string, organizationId: string, id: string, status: string, actualValue?: number) {
    const actor = this.actor(userId, organizationId);
    const deal = await this.deals.findOne({ where: { id, organizationId } });
    if (!deal) throw new NotFoundException('Deal registration not found');
    if (
      !['registered', 'accepted', 'rejected', 'in_pipeline', 'won', 'lost', 'expired'].includes(status)
    ) {
      throw new BadRequestException('Invalid deal status');
    }
    deal.status = status as any;
    if (status === 'won' || status === 'lost' || status === 'rejected') {
      deal.closedAt = new Date();
    }
    if (status === 'won' && actualValue != null) {
      deal.actualValue = Number(actualValue);
    }
    const saved = await this.deals.save(deal);

    if (status === 'won') {
      const partner = await this.partners.findOne({ where: { id: deal.partnerId, organizationId } });
      if (partner) {
        partner.totalWonDeals = (partner.totalWonDeals || 0) + 1;
        partner.wonPipelineValue =
          (partner.wonPipelineValue || 0) + Number(saved.actualValue || saved.estimatedValue || 0);
        await this.partners.save(partner);
      }
    }

    await this.recordEvent(organizationId, actor.id, 'deal', id, 'status', status);
    await this.log(actor, 'prm.deal.status_changed', 'prm_deal_registration', id, { status, actualValue: deal.actualValue });
    await this.emit(organizationId, 'prm.deal.status_changed', { deal_id: id, status, partner_id: deal.partnerId });
    return saved;
  }

  async expireProtections(userId: string, organizationId: string, asOf: Date = new Date()) {
    const actor = this.actor(userId, organizationId);
    const expired = await this.deals.find({
      where: {
        organizationId,
        status: 'registered',
        protectionExpiresOn: new Date(asOf.getTime() - 1),
      },
    });
    const results = [];
    for (const deal of expired) {
      deal.status = 'expired';
      deal.closedAt = new Date();
      await this.deals.save(deal);
      await this.recordEvent(organizationId, actor.id, 'deal', deal.id, 'expired', 'protection window lapsed');
      await this.log(actor, 'prm.deal.expired', 'prm_deal_registration', deal.id, { dealCode: deal.dealCode });
      results.push(deal);
    }
    await this.emit(organizationId, 'prm.protection_expired', { count: results.length, dealIds: results.map((d) => d.id) });
    return { expired: results.length, deals: results };
  }

  // ------------------------------------------------------------ MDF Programs

  async listMdfPrograms(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number; search?: string } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.programs
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('p.status = :status', { status: filters.status });
    if (filters.search) {
      qb.andWhere('(p.name ILIKE :search OR p.programCode ILIKE :search)', { search: `%${filters.search}%` });
    }
    const [items, total] = await qb.orderBy('p.created_at', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async getMdfProgram(organizationId: string, id: string) {
    return this.programOrThrow(organizationId, id);
  }

  async createMdfProgram(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.programCode || '').trim().toUpperCase();
    const name = String(input.name || '').trim();
    if (!code) throw new BadRequestException('programCode is required');
    if (!name) throw new BadRequestException('name is required');
    const exists = await this.programs.findOne({
      where: { organizationId, programCode: code },
    });
    if (exists) throw new ConflictException(`MDF program code ${code} already exists`);

    const program = this.programs.create({
      organizationId,
      programCode: code,
      name,
      description: input.description || null,
      totalBudget: Number(input.totalBudget || 0),
      allocatedBudget: 0,
      spentBudget: 0,
      startsOn: input.startsOn ? new Date(input.startsOn) : null,
      endsOn: input.endsOn ? new Date(input.endsOn) : null,
      status: input.status || 'draft',
      eligibleTiers: input.eligibleTiers || null,
      eligibleClassifications: input.eligibleClassifications || null,
      allowedActivities: input.allowedActivities || null,
      maxClaimPerPartner: input.maxClaimPerPartner != null ? Number(input.maxClaimPerPartner) : null,
    });
    const saved = await this.programs.save(program);
    await this.recordEvent(organizationId, actor.id, 'mdf_program', saved.id, 'created', code);
    await this.log(actor, 'prm.mdf_program.created', 'prm_mdf_program', saved.id, { programCode: code, totalBudget: saved.totalBudget });
    await this.emit(organizationId, 'prm.mdf_program.created', { programId: saved.id, programCode: code, totalBudget: saved.totalBudget });
    return saved;
  }

  async updateMdfProgram(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const program = await this.programOrThrow(organizationId, id);
    const whitelist = [
      'name', 'description', 'totalBudget', 'startsOn', 'endsOn', 'status',
      'eligibleTiers', 'eligibleClassifications', 'allowedActivities', 'maxClaimPerPartner',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (program as any)[key] = key.startsWith('startsOn') || key.endsWith('On') ? new Date(input[key]) : input[key];
        changed.push(key);
      }
    }
    const saved = await this.programs.save(program);
    await this.recordEvent(organizationId, actor.id, 'mdf_program', id, 'updated', changed.join(','));
    await this.log(actor, 'prm.mdf_program.updated', 'prm_mdf_program', id, { changed });
    return saved;
  }

  async setMdfProgramStatus(userId: string, organizationId: string, id: string, status: MdfProgramStatus) {
    const actor = this.actor(userId, organizationId);
    const program = await this.programOrThrow(organizationId, id);
    if (!['draft', 'active', 'suspended', 'closed'].includes(status)) {
      throw new BadRequestException('Invalid MDF program status');
    }
    program.status = status;
    const saved = await this.programs.save(program);
    await this.recordEvent(organizationId, actor.id, 'mdf_program', id, 'status', status);
    await this.log(actor, 'prm.mdf_program.status_changed', 'prm_mdf_program', id, { status });
    await this.emit(organizationId, 'prm.mdf_program.status_changed', { program_id: id, status });
    return saved;
  }

  async deleteMdfProgram(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const program = await this.programOrThrow(organizationId, id);
    const claims = await this.claims.count({ where: { organizationId, programId: id } });
    if (claims > 0) {
      throw new BadRequestException('Cannot delete an MDF program with existing claims');
    }
    await this.programs.remove(program);
    await this.recordEvent(organizationId, actor.id, 'mdf_program', id, 'deleted', program.programCode);
    await this.log(actor, 'prm.mdf_program.deleted', 'prm_mdf_program', id, { programCode: program.programCode });
    return { deleted: true, id };
  }

  // ------------------------------------------------------------ MDF Claims

  async listMdfClaims(
    organizationId: string,
    filters: { status?: string; partnerId?: string; programId?: string; page?: number; limit?: number; search?: string } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.claims
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('c.status = :status', { status: filters.status });
    if (filters.partnerId) qb.andWhere('c.partner_id = :partnerId', { partnerId: filters.partnerId });
    if (filters.programId) qb.andWhere('c.program_id = :programId', { programId: filters.programId });
    if (filters.search) {
      qb.andWhere('(c.activityName ILIKE :search OR c.claimCode ILIKE :search)', { search: `%${filters.search}%` });
    }
    const [items, total] = await qb.orderBy('c.created_at', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async getMdfClaim(organizationId: string, id: string) {
    return this.claimOrThrow(organizationId, id);
  }

  async createMdfClaim(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const partner = await this.partners.findOne({ where: { id: input.partnerId, organizationId } });
    if (!partner) throw new NotFoundException('Partner not found');
    const program = await this.programs.findOne({ where: { id: input.programId, organizationId } });
    if (!program) throw new NotFoundException('MDF program not found');
    if (program.status !== 'active') throw new BadRequestException('MDF program is not active');

    const count = await this.claims.count({ where: { organizationId } });
    const code = claimCode(count + 1);

    const partnerClaims = await this.claims.find({
      where: { organizationId, partnerId: partner.id },
      select: ['claimAmount', 'status'],
    });
    const partnerSpentToDate = partnerClaims.reduce((sum, c) => sum + Number(c.claimAmount || 0), 0);

    const programClaims = await this.claims.find({
      where: { organizationId, programId: program.id },
      select: ['claimAmount', 'status'],
    });
    const programSpentToDate = programClaims.reduce((sum, c) => sum + Number(c.claimAmount || 0), 0);
    const programRemainingBudget = Number(program.totalBudget || 0) - programSpentToDate;

    const claimAmount = Number(input.claimAmount || 0);
    if (claimAmount <= 0) throw new BadRequestException('claimAmount must be greater than zero');
    if (program.maxClaimPerPartner != null && partnerSpentToDate + claimAmount > Number(program.maxClaimPerPartner)) {
      throw new BadRequestException('Claim exceeds per-partner cap for this program');
    }
    if (claimAmount > programRemainingBudget) {
      throw new BadRequestException('Claim exceeds remaining program budget');
    }

    const claim = this.claims.create({
      organizationId,
      partnerId: input.partnerId,
      programId: input.programId,
      claimCode: code,
      activityName: input.activityName || null,
      activityDescription: input.activityDescription || null,
      activityDate: input.activityDate ? new Date(input.activityDate) : null,
      claimAmount,
      status: 'submitted',
      supportingEvidence: input.supportingEvidence || null,
    });
    const saved = await this.claims.save(claim);
    await this.recordEvent(organizationId, actor.id, 'mdf_claim', saved.id, 'submitted', code);
    await this.log(actor, 'prm.mdf_claim.submitted', 'prm_mdf_claim', saved.id, { claimCode: code, programId: input.programId });
    await this.emit(organizationId, 'prm.mdf_claim.submitted', { claim_id: saved.id, claimCode: code, partner_id: input.partnerId, claimAmount: saved.claimAmount });
    return saved;
  }

  async setMdfClaimStatus(userId: string, organizationId: string, id: string, status: MdfClaimStatus, reviewNotes?: string) {
    const actor = this.actor(userId, organizationId);
    const claim = await this.claims.findOne({ where: { id, organizationId } });
    if (!claim) throw new NotFoundException('MDF claim not found');
    const program = await this.programs.findOne({ where: { id: claim.programId, organizationId } });
    if (!program) throw new NotFoundException('MDF program not found');

    if (!['submitted', 'under_review', 'approved', 'rejected', 'paid', 'clawed_back'].includes(status)) {
      throw new BadRequestException('Invalid MDF claim status');
    }
    const beforeStatus = claim.status;
    claim.status = status;
    claim.reviewedByUserId = actor.id;
    claim.reviewedAt = new Date();
    claim.reviewNotes = reviewNotes || null;

    if (status === 'paid') {
      claim.paidAmount = claim.claimAmount;
      claim.paidAt = new Date();
      program.spentBudget = Number(program.spentBudget || 0) + claim.claimAmount;
    }

    const [savedClaim, savedProgram] = await this.dataSource.transaction(async (manager) => {
      const c = await manager.save(claim);
      const p = await manager.save(program);
      return [c, p];
    });

    await this.recordEvent(organizationId, actor.id, 'mdf_claim', id, 'status_changed', `${beforeStatus} -> ${status}`);
    await this.log(actor, 'prm.mdf_claim.status_changed', 'prm_mdf_claim', id, { beforeStatus, afterStatus: savedClaim.status });
    await this.emit(organizationId, 'prm.mdf_claim.status_changed', { claim_id: id, claim_code: savedClaim.claimCode, status: savedClaim.status });
    return savedClaim;
  }

  async deleteMdfClaim(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const claim = await this.claims.findOne({ where: { id, organizationId } });
    if (!claim) throw new NotFoundException('MDF claim not found');
    await this.claims.remove(claim);
    await this.recordEvent(organizationId, actor.id, 'mdf_claim', id, 'deleted', claim.claimCode);
    await this.log(actor, 'prm.mdf_claim.deleted', 'prm_mdf_claim', id, { claimCode: claim.claimCode });
    return { deleted: true, id };
  }

  // ------------------------------------------------------------ Partner Certifications

  async listCertifications(
    organizationId: string,
    filters: { status?: string; partnerId?: string; page?: number; limit?: number; search?: string } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.certifications
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('c.status = :status', { status: filters.status });
    if (filters.partnerId) qb.andWhere('c.partner_id = :partnerId', { partnerId: filters.partnerId });
    if (filters.search) {
      qb.andWhere('(c.certificationName ILIKE :search OR c.certificateNumber ILIKE :search)', { search: `%${filters.search}%` });
    }
    const [items, total] = await qb.orderBy('c.created_at', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async createCertification(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const partner = await this.partners.findOne({ where: { id: input.partnerId, organizationId } });
    if (!partner) throw new NotFoundException('Partner not found');

    const certification = this.certifications.create({
      organizationId,
      partnerId: input.partnerId,
      certificationName: input.certificationName || null,
      certificationType: input.certificationType || null,
      status: input.status || 'pending',
      certifiedOn: input.certifiedOn ? new Date(input.certifiedOn) : null,
      expiresOn: input.expiresOn ? new Date(input.expiresOn) : null,
      certificateNumber: input.certificateNumber || null,
      evidenceUrl: input.evidenceUrl || null,
      notes: input.notes || null,
    });
    const saved = await this.certifications.save(certification);
    await this.recordEvent(organizationId, actor.id, 'certification', saved.id, 'created', input.certificationName || '');
    await this.log(actor, 'prm.certification.created', 'prm_partner_certification', saved.id, { certificationName: input.certificationName });
    await this.emit(organizationId, 'prm.certification.created', { certification_id: saved.id, partner_id: input.partnerId, status: saved.status });
    return saved;
  }

  async updateCertification(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const certification = await this.certifications.findOne({ where: { id, organizationId } });
    if (!certification) throw new NotFoundException('Partner certification not found');

    const whitelist = [
      'certificationName', 'certificationType', 'status', 'certifiedOn', 'expiresOn',
      'certificateNumber', 'evidenceUrl', 'notes',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (certification as any)[key] = key.endsWith('On') ? new Date(input[key]) : input[key];
        changed.push(key);
      }
    }
    const saved = await this.certifications.save(certification);
    await this.recordEvent(organizationId, actor.id, 'certification', id, 'updated', changed.join(','));
    await this.log(actor, 'prm.certification.updated', 'prm_partner_certification', id, { changed });
    return saved;
  }

  async setCertificationStatus(userId: string, organizationId: string, id: string, status: CertificationStatus) {
    const actor = this.actor(userId, organizationId);
    const certification = await this.certifications.findOne({ where: { id, organizationId } });
    if (!certification) throw new NotFoundException('Partner certification not found');
    if (!['pending', 'certified', 'expired', 'revoked'].includes(status)) {
      throw new BadRequestException('Invalid certification status');
    }
    certification.status = status;
    if (status === 'certified') certification.certifiedOn = certification.certifiedOn || new Date();
    const saved = await this.certifications.save(certification);
    await this.recordEvent(organizationId, actor.id, 'certification', id, 'status', status);
    await this.log(actor, 'prm.certification.status_changed', 'prm_partner_certification', id, { status });
    await this.emit(organizationId, 'prm.certification.status_changed', { certification_id: id, partner_id: certification.partnerId, status });
    return saved;
  }

  async deleteCertification(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const certification = await this.certifications.findOne({ where: { id, organizationId } });
    if (!certification) throw new NotFoundException('Partner certification not found');
    await this.certifications.remove(certification);
    await this.recordEvent(organizationId, actor.id, 'certification', id, 'deleted', certification.certificationName || '');
    await this.log(actor, 'prm.certification.deleted', 'prm_partner_certification', id, { name: certification.certificationName });
    return { deleted: true, id };
  }

  // ------------------------------------------------------------ Lead Distributions

  async listLeads(
    organizationId: string,
    filters: { status?: string; partnerId?: string; page?: number; limit?: number; search?: string } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.leads
      .createQueryBuilder('l')
      .where('l.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('l.status = :status', { status: filters.status });
    if (filters.partnerId) qb.andWhere('l.partner_id = :partnerId', { partnerId: filters.partnerId });
    if (filters.search) {
      qb.andWhere('(l.source ILIKE :search OR l.leadCode ILIKE :search OR l.accountName ILIKE :search)', { search: `%${filters.search}%` });
    }
    const [items, total] = await qb.orderBy('l.created_at', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async createLead(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const partner = input.partnerId
      ? await this.partners.findOne({ where: { id: input.partnerId, organizationId } })
      : null;
    if (input.partnerId && !partner) throw new NotFoundException('Partner not found');

    const count = await this.leads.count({ where: { organizationId } });
    const lead = this.leads.create({
      organizationId,
      partnerId: input.partnerId || null,
      leadCode: leadCode(count + 1),
      source: input.source || null,
      accountName: input.accountName || null,
      contactName: input.contactName || null,
      contactEmail: input.contactEmail || null,
      industry: input.industry || null,
      estimatedValue: input.estimatedValue != null ? Number(input.estimatedValue) : null,
      status: input.status || 'new',
      notes: input.notes || null,
    });
    const saved = await this.leads.save(lead);
    await this.recordEvent(organizationId, actor.id, 'lead', saved.id, 'created', input.source || '');
    await this.log(actor, 'prm.lead.created', 'prm_lead_distribution', saved.id, { leadCode: saved.leadCode, partner_id: input.partnerId });
    await this.emit(organizationId, 'prm.lead.created', { lead_id: saved.id, partner_id: input.partnerId, source: input.source });
    return saved;
  }

  async assignLeadToPartner(userId: string, organizationId: string, id: string, partnerId: string) {
    const actor = this.actor(userId, organizationId);
    const lead = await this.leads.findOne({ where: { id, organizationId } });
    if (!lead) throw new NotFoundException('Lead not found');
    const partner = await this.partners.findOne({ where: { id: partnerId, organizationId } });
    if (!partner) throw new NotFoundException('Partner not found');

    const activeLeadCount = await this.leads.count({
      where: { organizationId, partnerId, status: In(['new', 'assigned', 'contacted']) },
    });
    const eligiblePartners = await this.partners.find({
      where: { organizationId, status: 'active' },
    });
    const scored = eligiblePartners.map((p) => ({
      id: p.id,
      score: Number(p.score || 0),
      activeLeads: p.id === partnerId ? activeLeadCount : 0,
    }));
    const picker = roundRobinPartner(scored);
    if (!picker || picker.id !== partnerId) {
      throw new BadRequestException('Partner is not the round-robin eligible choice for this lead');
    }

    lead.partnerId = partnerId;
    lead.status = 'assigned';
    lead.assignedOn = new Date();
    const saved = await this.leads.save(lead);
    await this.recordEvent(organizationId, actor.id, 'lead', id, 'assigned', partnerId);
    await this.log(actor, 'prm.lead.assigned', 'prm_lead_distribution', id, { partner_id: partnerId });
    await this.emit(organizationId, 'prm.lead.assigned', { lead_id: id, partner_id: partnerId });
    return saved;
  }

  async setLeadStatus(userId: string, organizationId: string, id: string, status: LeadStatus) {
    const actor = this.actor(userId, organizationId);
    const lead = await this.leads.findOne({ where: { id, organizationId } });
    if (!lead) throw new NotFoundException('Lead not found');
    if (!['new', 'assigned', 'contacted', 'qualified', 'converted', 'rejected'].includes(status)) {
      throw new BadRequestException('Invalid lead status');
    }
    lead.status = status;
    if (status === 'contacted') lead.contactedOn = new Date();
    if (status === 'converted') lead.convertedOn = new Date();
    const saved = await this.leads.save(lead);
    await this.recordEvent(organizationId, actor.id, 'lead', id, 'status', status);
    await this.log(actor, 'prm.lead.status_changed', 'prm_lead_distribution', id, { status });
    await this.emit(organizationId, 'prm.lead.status_changed', { lead_id: id, status, partner_id: lead.partnerId });
    return saved;
  }

  async deleteLead(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const lead = await this.leads.findOne({ where: { id, organizationId } });
    if (!lead) throw new NotFoundException('Lead not found');
    await this.leads.remove(lead);
    await this.recordEvent(organizationId, actor.id, 'lead', id, 'deleted', lead.leadCode);
    await this.log(actor, 'prm.lead.deleted', 'prm_lead_distribution', id, { leadCode: lead.leadCode });
    return { deleted: true, id };
  }
}
