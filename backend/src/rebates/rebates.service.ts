import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  RebateAgreement,
  RebateAgreementStatus,
  RebateClaim,
  RebateClaimStatus,
} from './entities/rebate-agreement.entity';
import {
  calculateRebate,
  RebateCalculationResult,
  RebateTier,
  RebateBasis,
  TierMode,
} from './rebates-math.util';
import { AuditService } from '../audit/audit.service';

export interface CreateAgreementDto {
  supplier_id: string;
  name: string;
  description?: string;
  basis: RebateBasis;
  tier_mode: TierMode;
  tiers: RebateTier[];
  cap?: number;
  start_date: string;
  end_date: string;
  settlement_frequency?: 'monthly' | 'quarterly' | 'annually';
}

export interface GenerateClaimDto {
  period_key: string;
  period_start: string;
  period_end: string;
  eligible_spend: number;
  already_accrued?: number;
}

@Injectable()
export class RebatesService {
  constructor(
    @InjectRepository(RebateAgreement)
    private agreementRepo: Repository<RebateAgreement>,
    @InjectRepository(RebateClaim)
    private claimRepo: Repository<RebateClaim>,
    private auditService: AuditService,
    private eventEmitter: EventEmitter2,
  ) {}

  async createAgreement(
    organizationId: string,
    dto: CreateAgreementDto,
    userId: string,
  ): Promise<RebateAgreement> {
    this.validateTiers(dto.tiers);
    const start = new Date(dto.start_date);
    const end = new Date(dto.end_date);
    if (end <= start) throw new BadRequestException('end_date must be after start_date');

    const agreement = this.agreementRepo.create({
      organization_id: organizationId,
      supplier_id: dto.supplier_id,
      name: dto.name,
      description: dto.description,
      basis: dto.basis,
      tier_mode: dto.tier_mode,
      tiers: dto.tiers,
      cap: dto.cap,
      start_date: start,
      end_date: end,
      settlement_frequency: dto.settlement_frequency || 'quarterly',
      status: RebateAgreementStatus.DRAFT,
    });
    await this.agreementRepo.save(agreement);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'rebates.agreement.created',
      resource_type: 'rebate_agreement',
      resource_id: agreement.id,
      metadata: { supplier_id: agreement.supplier_id, name: agreement.name },
    });
    return agreement;
  }

  async activateAgreement(
    organizationId: string,
    agreementId: string,
    userId: string,
  ): Promise<RebateAgreement> {
    const agreement = await this.getAgreement(organizationId, agreementId);
    if (agreement.status !== RebateAgreementStatus.DRAFT) {
      throw new BadRequestException('Only draft agreements can be activated');
    }
    agreement.status = RebateAgreementStatus.ACTIVE;
    await this.agreementRepo.save(agreement);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'rebates.agreement.activated',
      resource_type: 'rebate_agreement',
      resource_id: agreement.id,
    });
    this.eventEmitter.emit('rebates.agreement.activated', { organizationId, agreement });
    return agreement;
  }

  async getAgreement(organizationId: string, id: string): Promise<RebateAgreement> {
    const agreement = await this.agreementRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!agreement) throw new NotFoundException('Rebate agreement not found');
    return agreement;
  }

  async listAgreements(
    organizationId: string,
    page = 1,
    limit = 20,
    status?: string,
  ): Promise<{ data: RebateAgreement[]; meta: { total: number; total_pages: number } }> {
    const qb = this.agreementRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId })
      .orderBy('a.created_at', 'DESC');
    if (status) qb.andWhere('a.status = :status', { status });
    const total = await qb.getCount();
    const data = await qb.skip((page - 1) * limit).take(limit).getMany();
    return { data, meta: { total, total_pages: Math.ceil(total / limit) } };
  }

  async generateClaim(
    organizationId: string,
    agreementId: string,
    dto: GenerateClaimDto,
    userId: string,
  ): Promise<RebateClaim> {
    const agreement = await this.getAgreement(organizationId, agreementId);
    if (agreement.status !== RebateAgreementStatus.ACTIVE) {
      throw new BadRequestException('Only active agreements can generate claims');
    }

    const existing = await this.claimRepo.findOne({
      where: { organization_id: organizationId, period_key: dto.period_key, agreement_id: agreementId },
    });
    if (existing) throw new BadRequestException('A claim already exists for this period');

    const result = calculateRebate({
      tiers: agreement.tiers,
      eligibleSpend: dto.eligible_spend,
      cap: agreement.cap,
      tierMode: agreement.tier_mode,
      alreadyAccrued: dto.already_accrued,
    });

    const claim = this.claimRepo.create({
      organization_id: organizationId,
      agreement_id: agreementId,
      period_key: dto.period_key,
      period_start: new Date(dto.period_start),
      period_end: new Date(dto.period_end),
      eligible_spend: dto.eligible_spend,
      earned_amount: result.earned,
      tier_breakdown: result.tierBreakdown,
      capped: result.capped,
      status: RebateClaimStatus.PENDING,
    });
    await this.claimRepo.save(claim);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'rebates.claim.generated',
      resource_type: 'rebate_claim',
      resource_id: claim.id,
      metadata: { earned: result.earned, eligible_spend: dto.eligible_spend },
    });
    this.eventEmitter.emit('rebates.claim.generated', { organizationId, claim, agreement });
    return claim;
  }

  async approveClaim(
    organizationId: string,
    claimId: string,
    userId: string,
  ): Promise<RebateClaim> {
    const claim = await this.getClaim(organizationId, claimId);
    if (claim.status !== RebateClaimStatus.PENDING) {
      throw new BadRequestException('Only pending claims can be approved');
    }
    const agreement = await this.getAgreement(organizationId, claim.agreement_id);
    if (agreement.supplier_id === userId) {
      throw new ForbiddenException('A supplier cannot approve its own rebate claim');
    }

    claim.status = RebateClaimStatus.APPROVED;
    claim.approved_by = userId;
    claim.approved_at = new Date();
    await this.claimRepo.save(claim);

    agreement.total_earned = Number(agreement.total_earned) + Number(claim.earned_amount);
    await this.agreementRepo.save(agreement);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'rebates.claim.approved',
      resource_type: 'rebate_claim',
      resource_id: claim.id,
    });
    return claim;
  }

  async markPaid(
    organizationId: string,
    claimId: string,
    userId: string,
  ): Promise<RebateClaim> {
    const claim = await this.getClaim(organizationId, claimId);
    if (claim.status !== RebateClaimStatus.APPROVED) {
      throw new BadRequestException('Only approved claims can be marked paid');
    }
    claim.status = RebateClaimStatus.PAID;
    claim.paid_at = new Date();
    await this.claimRepo.save(claim);

    const agreement = await this.getAgreement(organizationId, claim.agreement_id);
    agreement.total_paid = Number(agreement.total_paid) + Number(claim.earned_amount);
    await this.agreementRepo.save(agreement);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'rebates.claim.paid',
      resource_type: 'rebate_claim',
      resource_id: claim.id,
    });
    return claim;
  }

  async getClaim(organizationId: string, id: string): Promise<RebateClaim> {
    const claim = await this.claimRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!claim) throw new NotFoundException('Rebate claim not found');
    return claim;
  }

  async listClaims(
    organizationId: string,
    agreementId?: string,
    page = 1,
    limit = 20,
  ): Promise<{ data: RebateClaim[]; meta: { total: number; total_pages: number } }> {
    const qb = this.claimRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId })
      .orderBy('c.created_at', 'DESC');
    if (agreementId) qb.andWhere('c.agreement_id = :agreementId', { agreementId });
    const total = await qb.getCount();
    const data = await qb.skip((page - 1) * limit).take(limit).getMany();
    return { data, meta: { total, total_pages: Math.ceil(total / limit) } };
  }

  async previewRebate(
    organizationId: string,
    agreementId: string,
    eligibleSpend: number,
    alreadyAccrued = 0,
  ): Promise<RebateCalculationResult> {
    const agreement = await this.getAgreement(organizationId, agreementId);
    return calculateRebate({
      tiers: agreement.tiers,
      eligibleSpend,
      cap: agreement.cap,
      tierMode: agreement.tier_mode,
      alreadyAccrued,
    });
  }

  async getStats(organizationId: string) {
    const agreements = await this.agreementRepo.find({ where: { organization_id: organizationId } });
    const claims = await this.claimRepo.find({ where: { organization_id: organizationId } });
    return {
      total_agreements: agreements.length,
      active_agreements: agreements.filter((a) => a.status === RebateAgreementStatus.ACTIVE).length,
      total_earned: claims.reduce((s, c) => s + Number(c.earned_amount), 0),
      total_paid: claims.reduce((s, c) => s + Number(c.earned_amount * (c.status === RebateClaimStatus.PAID ? 1 : 0)), 0),
      pending_claims: claims.filter((c) => c.status === RebateClaimStatus.PENDING).length,
    };
  }

  private validateTiers(tiers: RebateTier[]): void {
    if (!Array.isArray(tiers) || tiers.length === 0) {
      throw new BadRequestException('At least one tier is required');
    }
    for (const tier of tiers) {
      if (!Number.isFinite(tier.rate) || tier.rate < 0) {
        throw new BadRequestException('Tier rates must be non-negative numbers');
      }
      if (!Number.isFinite(tier.from) || tier.from < 0) {
        throw new BadRequestException('Tier bounds must be non-negative numbers');
      }
    }
  }
}
