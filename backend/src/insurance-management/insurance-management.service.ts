import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuditService } from '../audit/audit.service';
import { FreightBooking } from '../freight/entities/freight-booking.entity';
import {
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import {
  canTransition,
  calculateClaim,
  claimReserve,
  policyNumber,
  proratePremium,
  roundMoney,
  validateCoverage,
} from './insurance-math.util';
import {
  ClaimAssessment,
  ClaimSettlement,
  InsuranceClaim,
  InsuranceClaimStatus,
  InsuranceEvent,
  InsurancePolicy,
  InsurancePolicyStatus,
  PolicyCoverageEntity,
} from './entities';

export interface CreatePolicyDto {
  name: string;
  insurer_name: string;
  insured_id: string;
  insured_type?: string;
  start_date: string;
  end_date: string;
  premium: number;
  currency?: string;
  metadata?: Record<string, any>;
}

export interface CoverageDto {
  code: string;
  description?: string;
  sum_insured: number;
  deductible?: number;
  copay_pct?: number;
  aggregate_limit?: number;
}

export interface FileClaimDto {
  policy_id: string;
  coverage_id?: string;
  freight_booking_id?: string;
  incident_type: string;
  incident_date: string;
  reported_date?: string;
  reported_loss: number;
  metadata?: Record<string, any>;
}

export interface AssessClaimDto {
  assessed_loss: number;
  notes?: string;
}

export interface SettleClaimDto {
  amount: number;
  reference: string;
  settled_on?: string;
}

const POLICY_TRANSITIONS: Record<InsurancePolicyStatus, InsurancePolicyStatus[]> = {
  [InsurancePolicyStatus.DRAFT]: [InsurancePolicyStatus.ACTIVE, InsurancePolicyStatus.CANCELLED],
  [InsurancePolicyStatus.ACTIVE]: [InsurancePolicyStatus.SUSPENDED, InsurancePolicyStatus.EXPIRED, InsurancePolicyStatus.CANCELLED],
  [InsurancePolicyStatus.SUSPENDED]: [InsurancePolicyStatus.ACTIVE, InsurancePolicyStatus.CANCELLED],
  [InsurancePolicyStatus.EXPIRED]: [],
  [InsurancePolicyStatus.CANCELLED]: [],
};

@Injectable()
export class InsuranceManagementService {
  constructor(
    @InjectRepository(InsurancePolicy) private policyRepo: Repository<InsurancePolicy>,
    @InjectRepository(PolicyCoverageEntity) private coverageRepo: Repository<PolicyCoverageEntity>,
    @InjectRepository(InsuranceClaim) private claimRepo: Repository<InsuranceClaim>,
    @InjectRepository(ClaimAssessment) private assessmentRepo: Repository<ClaimAssessment>,
    @InjectRepository(ClaimSettlement) private settlementRepo: Repository<ClaimSettlement>,
    @InjectRepository(InsuranceEvent) private eventRepo: Repository<InsuranceEvent>,
    @InjectRepository(FreightBooking) private freightBookingRepo: Repository<FreightBooking>,
    private dataSource: DataSource,
    private auditService: AuditService,
    private eventEmitter: EventEmitter2,
  ) {}

  // ------------------------------------------------------------- policies

  async createPolicy(orgId: string, dto: CreatePolicyDto, userId: string): Promise<InsurancePolicy> {
    requireFields(dto, ['name', 'insurer_name', 'insured_id', 'start_date', 'end_date', 'premium']);
    requireUuid(dto.insured_id, 'insured_id');
    const start = requireDate(dto.start_date, 'start_date');
    const end = requireDate(dto.end_date, 'end_date');
    if (end <= start) throw new BadRequestException('end_date must be after start_date');
    const premium = roundMoney(requireNumber(dto.premium, 'premium', { required: true, min: 0 })!);
    const insuredType = requireString(dto.insured_type, 'insured_type', { max: 40 }) || 'asset';
    if (insuredType === 'freight_booking') {
      const booking = await this.freightBookingRepo.findOne({
        where: { id: dto.insured_id, organization_id: orgId },
      });
      if (!booking) throw new NotFoundException('Freight booking not found in this workspace');
      if (!['booked', 'in_transit'].includes(booking.status)) {
        throw new BadRequestException('Cargo can only be insured after the freight booking is confirmed');
      }
      if (Number(booking.declared_value) <= 0) {
        throw new BadRequestException('The freight booking must have a positive declared cargo value');
      }
      const existingCargoPolicy = await this.policyRepo.findOne({
        where: { organization_id: orgId, insured_id: booking.id, insured_type: 'freight_booking' },
      });
      if (existingCargoPolicy && ['draft', 'active', 'suspended'].includes(existingCargoPolicy.status)) {
        throw new ConflictException('This freight booking already has a current cargo policy');
      }
    }
    const number = policyNumber(new Date(), Math.random().toString(36).slice(2, 10));
    const collision = await this.policyRepo.findOne({ where: { organization_id: orgId, policy_number: number } });
    if (collision) throw new ConflictException('Policy number collision; please retry');

    const policy = this.policyRepo.create({
      organization_id: orgId,
      policy_number: number,
      name: requireString(dto.name, 'name', { required: true, min: 2, max: 255 })!,
      insurer_name: requireString(dto.insurer_name, 'insurer_name', { required: true, min: 2, max: 40 })!,
      insured_id: dto.insured_id,
      insured_type: insuredType,
      status: InsurancePolicyStatus.DRAFT,
      start_date: start,
      end_date: end,
      premium,
      currency: requireString(dto.currency, 'currency', { max: 8 }) || 'INR',
      earned_premium: 0,
      total_claims: 0,
      created_by: userId,
      metadata: dto.metadata || {},
    });
    try {
      await this.policyRepo.save(policy);
    } catch (error: any) {
      const code = String(error?.code || '');
      if (code === '23505' || code.startsWith('SQLITE_CONSTRAINT')) {
        throw new ConflictException('A policy already exists for this freight booking or policy number');
      }
      throw error;
    }
    await this.audit(orgId, userId, 'insurance.policy.created', 'insurance_policy', policy.id, { number });
    return policy;
  }

  async listPolicies(orgId: string, page = 1, limit = 20, status?: string) {
    const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(100, Math.floor(limit))) : 20;
    const qb = this.policyRepo.createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId })
      .orderBy('p.created_at', 'DESC')
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit);
    if (status) qb.andWhere('p.status = :status', { status });
    const [data, total] = await qb.getManyAndCount();
    return { data, meta: { total, page: safePage, limit: safeLimit, total_pages: Math.ceil(total / safeLimit) } };
  }

  async getPolicy(orgId: string, id: string): Promise<InsurancePolicy> {
    requireUuid(id, 'id');
    const policy = await this.policyRepo.findOne({ where: { id, organization_id: orgId } });
    if (!policy) throw new NotFoundException('Insurance policy not found');
    return policy;
  }

  async changePolicyStatus(orgId: string, id: string, to: InsurancePolicyStatus, userId: string) {
    const policy = await this.getPolicy(orgId, id);
    if (!POLICY_TRANSITIONS[policy.status]?.includes(to)) {
      throw new BadRequestException(`Cannot change policy from ${policy.status} to ${to}`);
    }
    const coverages = await this.coverageRepo.find({ where: { organization_id: orgId, policy_id: id } });
    if (to === InsurancePolicyStatus.ACTIVE && coverages.length === 0) {
      throw new BadRequestException('A policy must have at least one coverage before activation');
    }
    policy.status = to;
    await this.policyRepo.save(policy);
    await this.appendEvent(orgId, id, undefined, `policy.${to}`, userId, {});
    await this.audit(orgId, userId, `insurance.policy.${to}`, 'insurance_policy', id, {});
    this.emit(`insurance.policy.${to}`, orgId, { policy });
    return policy;
  }

  /** Recompute earned/unearned premium as of a date (idempotent). */
  async refreshEarnedPremium(orgId: string, id: string, asOf: string, userId: string) {
    const policy = await this.getPolicy(orgId, id);
    const date = requireDate(asOf, 'as_of');
    const result = proratePremium({
      premium: Number(policy.premium),
      start: policy.start_date,
      end: policy.end_date,
      as_of: date,
    });
    policy.earned_premium = result.earned_premium;
    await this.policyRepo.save(policy);
    await this.audit(orgId, userId, 'insurance.premium.refreshed', 'insurance_policy', id, { as_of: asOf });
    return { policy, ...result };
  }

  // ------------------------------------------------------------ coverages

  async addCoverage(orgId: string, policyId: string, dto: CoverageDto, userId: string) {
    const policy = await this.getPolicy(orgId, policyId);
    if (policy.status !== InsurancePolicyStatus.DRAFT) {
      throw new BadRequestException('Coverage can only be added while a policy is in draft');
    }
    requireFields(dto, ['code', 'sum_insured']);
    const coverage = {
      code: requireString(dto.code, 'code', { required: true, max: 40 })!,
      sum_insured: roundMoney(requireNumber(dto.sum_insured, 'sum_insured', { required: true, min: 0 })!),
      deductible: roundMoney(requireNumber(dto.deductible, 'deductible', { min: 0 }) ?? 0),
      copay_pct: requireNumber(dto.copay_pct, 'copay_pct', { min: 0, max: 1 }) ?? 0,
      aggregate_limit: dto.aggregate_limit === undefined
        ? undefined
        : roundMoney(requireNumber(dto.aggregate_limit, 'aggregate_limit', { min: 0 })!),
    };
    const issues = validateCoverage(coverage);
    if (issues.length) throw new BadRequestException(`Invalid coverage: ${issues.join('; ')}`);
    if (policy.insured_type === 'freight_booking') {
      const booking = await this.freightBookingRepo.findOne({
        where: { id: policy.insured_id, organization_id: orgId },
      });
      if (!booking) throw new NotFoundException('Insured freight booking not found');
      if (coverage.sum_insured > Number(booking.declared_value)) {
        throw new BadRequestException('Coverage cannot exceed the declared cargo value on the freight booking');
      }
    }
    const duplicate = await this.coverageRepo.findOne({
      where: { organization_id: orgId, policy_id: policyId, code: coverage.code },
    });
    if (duplicate) throw new ConflictException('Coverage code already exists on this policy');

    const saved = await this.coverageRepo.save(this.coverageRepo.create({
      organization_id: orgId,
      policy_id: policyId,
      code: coverage.code,
      description: requireString(dto.description, 'description', { max: 1000 }),
      sum_insured: coverage.sum_insured,
      deductible: coverage.deductible,
      copay_pct: coverage.copay_pct,
      aggregate_limit: coverage.aggregate_limit ?? coverage.sum_insured,
      paid_to_date: 0,
    }));
    await this.audit(orgId, userId, 'insurance.coverage.created', 'policy_coverage', saved.id, { code: saved.code });
    return saved;
  }

  async listCoverages(orgId: string, policyId: string): Promise<PolicyCoverageEntity[]> {
    await this.getPolicy(orgId, policyId);
    return this.coverageRepo.find({ where: { organization_id: orgId, policy_id: policyId }, order: { code: 'ASC' } });
  }

  // --------------------------------------------------------------- claims

  async fileClaim(orgId: string, dto: FileClaimDto, userId: string): Promise<InsuranceClaim> {
    requireFields(dto, ['policy_id', 'incident_type', 'incident_date', 'reported_loss']);
    requireUuid(dto.policy_id, 'policy_id');
    const policy = await this.getPolicy(orgId, dto.policy_id);
    if (policy.status !== InsurancePolicyStatus.ACTIVE) {
      throw new BadRequestException('Claims can only be filed against an active policy');
    }
    const incident = requireDate(dto.incident_date, 'incident_date');
    const reported = dto.reported_date ? requireDate(dto.reported_date, 'reported_date') : new Date();
    const incidentDay = incident.toISOString().slice(0, 10);
    const policyStartDay = new Date(policy.start_date).toISOString().slice(0, 10);
    const policyEndDay = new Date(policy.end_date).toISOString().slice(0, 10);
    if (incidentDay < policyStartDay || incidentDay > policyEndDay) {
      throw new BadRequestException('Incident date is outside the policy coverage window');
    }
    let freightBooking: FreightBooking | null = null;
    if (policy.insured_type === 'freight_booking') {
      requireUuid(dto.freight_booking_id, 'freight_booking_id');
      if (dto.freight_booking_id !== policy.insured_id) {
        throw new BadRequestException('The claim freight booking does not match the insured booking');
      }
      freightBooking = await this.freightBookingRepo.findOne({
        where: { id: dto.freight_booking_id, organization_id: orgId },
      });
      if (!freightBooking) throw new NotFoundException('Insured freight booking not found');
      if (['quote', 'cancelled'].includes(freightBooking.status)) {
        throw new BadRequestException('A claim cannot be filed against an unconfirmed or cancelled booking');
      }
      const bookingDay = freightBooking.booking_date
        ? String(freightBooking.booking_date).slice(0, 10)
        : new Date(freightBooking.created_at).toISOString().slice(0, 10);
      const deliveryDay = freightBooking.delivered_at
        ? new Date(freightBooking.delivered_at).toISOString().slice(0, 10)
        : null;
      if (incidentDay < bookingDay || (deliveryDay && incidentDay > deliveryDay)) {
        throw new BadRequestException('The incident date must fall within the freight transit window');
      }
    } else if (dto.freight_booking_id) {
      throw new BadRequestException('A freight booking can only be attached to a cargo policy');
    }
    if (incidentDay > new Date().toISOString().slice(0, 10)) {
      throw new BadRequestException('Incident date cannot be in the future');
    }
    if (reported < incident) {
      throw new BadRequestException('reported_date cannot be before incident_date');
    }
    if (reported.toISOString().slice(0, 10) > new Date().toISOString().slice(0, 10)) {
      throw new BadRequestException('reported_date cannot be in the future');
    }
    const loss = roundMoney(requireNumber(dto.reported_loss, 'reported_loss', { required: true, min: 0 })!);
    if (loss <= 0) throw new BadRequestException('reported_loss must be greater than zero');

    if (policy.insured_type === 'freight_booking' && !dto.coverage_id) {
      throw new BadRequestException('A cargo claim must reference one of the policy coverages');
    }
    if (dto.coverage_id) {
      requireUuid(dto.coverage_id, 'coverage_id');
      const coverage = await this.coverageRepo.findOne({
        where: { id: dto.coverage_id, organization_id: orgId, policy_id: dto.policy_id },
      });
      if (!coverage) throw new NotFoundException('Coverage not found on this policy');
      if (loss > Number(coverage.sum_insured)) throw new BadRequestException('Reported loss exceeds the sum insured');
    }

    const number = `CLM-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const claim = this.claimRepo.create({
      organization_id: orgId,
      policy_id: dto.policy_id,
      claim_number: number,
      coverage_id: dto.coverage_id || null,
      freight_booking_id: freightBooking?.id || null,
      incident_type: requireString(dto.incident_type, 'incident_type', { required: true, max: 20 })!,
      incident_date: incident,
      reported_date: reported,
      reported_loss: loss,
      approved_loss: null,
      reserve_amount: claimReserve(loss, InsuranceClaimStatus.INTAKE),
      paid_amount: 0,
      status: InsuranceClaimStatus.INTAKE,
      created_by: userId,
      metadata: dto.metadata || {},
    });
    await this.claimRepo.save(claim);
    await this.appendEvent(orgId, dto.policy_id, claim.id, 'claim.intake', userId, {
      number,
      loss,
      freight_booking_id: freightBooking?.id,
    });
    await this.audit(orgId, userId, 'insurance.claim.filed', 'insurance_claim', claim.id, {
      number,
      freight_booking_id: freightBooking?.id,
    });
    this.emit('insurance.claim.filed', orgId, { claim });
    return claim;
  }

  async moveClaim(orgId: string, id: string, to: InsuranceClaimStatus, userId: string, reason?: string) {
    if ([InsuranceClaimStatus.ASSESSING, InsuranceClaimStatus.APPROVED, InsuranceClaimStatus.SETTLED].includes(to)) {
      throw new BadRequestException('Use the assessment, approval, or settlement workflow for this claim status');
    }
    const claim = await this.getClaim(orgId, id);
    if (!canTransition(claim.status, to)) {
      throw new BadRequestException(`Cannot change claim from ${claim.status} to ${to}`);
    }
    if (to === InsuranceClaimStatus.REJECTED && !requireString(reason, 'reason', { min: 3 })) {
      throw new BadRequestException('A rejection reason is required');
    }
    claim.status = to;
    if (to === InsuranceClaimStatus.REJECTED) claim.rejection_reason = reason!;
    claim.reserve_amount = claimReserve(Number(claim.approved_loss ?? claim.reported_loss), to);
    await this.claimRepo.save(claim);
    await this.appendEvent(orgId, claim.policy_id, claim.id, `claim.${to}`, userId, { reason });
    await this.audit(orgId, userId, `insurance.claim.${to}`, 'insurance_claim', id, { reason });
    this.emit(`insurance.claim.${to}`, orgId, { claim });
    return claim;
  }

  async approveClaim(orgId: string, id: string, userId: string): Promise<InsuranceClaim> {
    const claim = await this.getClaim(orgId, id);
    if (claim.created_by && claim.created_by === userId) {
      throw new ForbiddenException('The claim filer cannot approve their own claim');
    }
    if (claim.status !== InsuranceClaimStatus.ASSESSING) {
      throw new BadRequestException('Only an assessing claim can be approved');
    }
    const assessment = await this.assessmentRepo.findOne({
      where: { organization_id: orgId, claim_id: id },
      order: { created_at: 'DESC' },
    });
    if (!assessment) throw new BadRequestException('A claim must be assessed before approval');
    if (Number(assessment.recommended_payable) <= 0) {
      throw new BadRequestException('A claim with no payable amount cannot be approved');
    }
    claim.status = InsuranceClaimStatus.APPROVED;
    claim.reserve_amount = claimReserve(Number(assessment.recommended_payable), InsuranceClaimStatus.APPROVED);
    await this.claimRepo.save(claim);
    await this.appendEvent(orgId, claim.policy_id, id, 'claim.approved', userId, {
      recommended_payable: Number(assessment.recommended_payable),
    });
    await this.audit(orgId, userId, 'insurance.claim.approved', 'insurance_claim', id, {
      recommended_payable: Number(assessment.recommended_payable),
    });
    const approved = await this.getClaim(orgId, id);
    this.emit('insurance.claim.approved', orgId, { claim: approved });
    return approved;
  }

  async assessClaim(orgId: string, id: string, dto: AssessClaimDto, userId: string) {
    const claim = await this.getClaim(orgId, id);
    if (claim.status !== InsuranceClaimStatus.VALIDATING && claim.status !== InsuranceClaimStatus.ASSESSING) {
      throw new BadRequestException('Only a validating or assessing claim can be assessed');
    }
    const assessed = roundMoney(requireNumber(dto.assessed_loss, 'assessed_loss', { required: true, min: 0 })!);
    if (assessed > Number(claim.reported_loss)) {
      throw new BadRequestException('Assessed loss cannot exceed the loss reported for this claim');
    }
    const coverage = claim.coverage_id
      ? await this.coverageRepo.findOne({ where: { id: claim.coverage_id, organization_id: orgId } })
      : undefined;
    const calculation = calculateClaim({
      coverage: {
        code: coverage?.code || 'DEFAULT',
        sum_insured: Number(coverage?.sum_insured ?? claim.reported_loss),
        deductible: Number(coverage?.deductible ?? 0),
        copay_pct: Number(coverage?.copay_pct ?? 0),
        aggregate_limit: coverage?.aggregate_limit === null || coverage?.aggregate_limit === undefined
          ? undefined
          : Number(coverage.aggregate_limit),
      },
      reported_loss: Number(claim.reported_loss),
      approved_loss: assessed,
      prior_payments: Number(coverage?.paid_to_date ?? 0),
    });

    const assessment = await this.assessmentRepo.save(this.assessmentRepo.create({
      organization_id: orgId,
      claim_id: id,
      assessed_loss: assessed,
      deductible: calculation.deductible,
      copay: calculation.copay,
      recommended_payable: calculation.payable,
      within_policy: !calculation.over_limit,
      notes: requireString(dto.notes, 'notes', { max: 4000 }),
      assessor_id: userId,
    }));
    claim.approved_loss = assessed;
    claim.status = InsuranceClaimStatus.ASSESSING;
    claim.reserve_amount = claimReserve(assessed, InsuranceClaimStatus.ASSESSING);
    await this.claimRepo.save(claim);
    await this.appendEvent(orgId, claim.policy_id, id, 'claim.assessed', userId, { payable: calculation.payable });
    await this.audit(orgId, userId, 'insurance.claim.assessed', 'insurance_claim', id, {});
    return { assessment, calculation };
  }

  async settleClaim(orgId: string, id: string, dto: SettleClaimDto, userId: string) {
    requireUuid(id, 'id');
    const amount = roundMoney(requireNumber(dto.amount, 'amount', { required: true, min: 0 })!);
    if (amount <= 0) throw new BadRequestException('Settlement amount must be positive');
    const reference = requireString(dto.reference, 'reference', { required: true, min: 2, max: 40 })!;
    const settledOn = dto.settled_on ? requireDate(dto.settled_on, 'settled_on') : new Date();

    const result = await this.dataSource.transaction(async (manager) => {
      const claimRepo = manager.getRepository(InsuranceClaim);
      const claimQuery = claimRepo.createQueryBuilder('claim')
        .where('claim.id = :id', { id })
        .andWhere('claim.organization_id = :orgId', { orgId });
      if (manager.connection.options.type === 'postgres') claimQuery.setLock('pessimistic_write');
      const claim = await claimQuery.getOne();
      if (!claim) throw new NotFoundException('Insurance claim not found');
      if (claim.status !== InsuranceClaimStatus.APPROVED) {
        throw new BadRequestException('Only an approved claim can be settled');
      }
      const assessment = await manager.getRepository(ClaimAssessment).findOne({
        where: { organization_id: orgId, claim_id: id },
        order: { created_at: 'DESC' },
      });
      if (!assessment) throw new BadRequestException('An approved claim must have an assessment');

      let coverage: PolicyCoverageEntity | null = null;
      if (claim.coverage_id) {
        const coverageRepo = manager.getRepository(PolicyCoverageEntity);
        const coverageQuery = coverageRepo.createQueryBuilder('coverage')
          .where('coverage.id = :coverageId', { coverageId: claim.coverage_id })
          .andWhere('coverage.organization_id = :orgId', { orgId });
        if (manager.connection.options.type === 'postgres') coverageQuery.setLock('pessimistic_write');
        coverage = await coverageQuery.getOne();
        if (!coverage) throw new NotFoundException('Claim coverage not found');
      }
      const claimRemaining = Math.max(0, Number(assessment.recommended_payable) - Number(claim.paid_amount));
      const perClaimRemaining = coverage
        ? Math.max(0, Number(coverage.sum_insured) - Number(claim.paid_amount))
        : Number.POSITIVE_INFINITY;
      const aggregateRemaining = coverage?.aggregate_limit === null || coverage?.aggregate_limit === undefined
        ? Number.POSITIVE_INFINITY
        : Math.max(0, Number(coverage.aggregate_limit) - Number(coverage.paid_to_date));
      const payableRemaining = Math.min(claimRemaining, perClaimRemaining, aggregateRemaining);
      if (payableRemaining <= 0) {
        throw new BadRequestException('No payable amount remains under the claim coverage limits');
      }
      if (amount > payableRemaining + 0.005) {
        throw new BadRequestException(`Settlement exceeds the remaining payable amount of ${payableRemaining.toFixed(2)}`);
      }
      const number = `SET-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const settlement = await manager.getRepository(ClaimSettlement).save(
        manager.getRepository(ClaimSettlement).create({
          organization_id: orgId,
          claim_id: id,
          settlement_number: number,
          amount,
          reference,
          settled_on: settledOn,
          settled_by: userId,
        }),
      );
      claim.status = (
        amount + Number(claim.paid_amount) >= Number(assessment.recommended_payable) - 0.005 ||
        amount >= payableRemaining - 0.005
      )
        ? InsuranceClaimStatus.SETTLED
        : InsuranceClaimStatus.APPROVED;
      claim.paid_amount = Number(claim.paid_amount) + amount;
      claim.reserve_amount = claim.status === InsuranceClaimStatus.SETTLED
        ? 0
        : Math.max(0, payableRemaining - amount);
      await claimRepo.save(claim);
      if (coverage) {
        coverage.paid_to_date = Number(coverage.paid_to_date) + amount;
        await manager.getRepository(PolicyCoverageEntity).save(coverage);
      }
      const policyRepo = manager.getRepository(InsurancePolicy);
      const policyQuery = policyRepo.createQueryBuilder('policy')
        .where('policy.id = :policyId', { policyId: claim.policy_id })
        .andWhere('policy.organization_id = :orgId', { orgId });
      if (manager.connection.options.type === 'postgres') policyQuery.setLock('pessimistic_write');
      const policy = await policyQuery.getOne();
      if (policy) {
        policy.total_claims = Number(policy.total_claims) + amount;
        await manager.getRepository(InsurancePolicy).save(policy);
      }
      await manager.getRepository(InsuranceEvent).save(
        manager.getRepository(InsuranceEvent).create({
          organization_id: orgId,
          policy_id: claim.policy_id,
          claim_id: id,
          action: claim.status === InsuranceClaimStatus.SETTLED
            ? 'claim.settled'
            : 'claim.payment_recorded',
          actor_user_id: userId,
          metadata: { amount, number, status: claim.status },
        }),
      );
      return { settlement, claim };
    });
    await this.audit(orgId, userId, 'insurance.claim.settlement_recorded', 'insurance_claim', id, {
      settlement_id: result.settlement.id,
      amount,
      status: result.claim.status,
    });
    this.emit('insurance.claim.settlement_recorded', orgId, result);
    return result.settlement;
  }

  async getClaim(orgId: string, id: string): Promise<InsuranceClaim> {
    requireUuid(id, 'id');
    const claim = await this.claimRepo.findOne({ where: { id, organization_id: orgId } });
    if (!claim) throw new NotFoundException('Insurance claim not found');
    return claim;
  }

  async listClaims(orgId: string, page = 1, limit = 20, status?: string, freightBookingId?: string) {
    const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(100, Math.floor(limit))) : 20;
    const qb = this.claimRepo.createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId })
      .orderBy('c.created_at', 'DESC')
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit);
    if (status) qb.andWhere('c.status = :status', { status });
    if (freightBookingId) {
      requireUuid(freightBookingId, 'freight_booking_id');
      qb.andWhere('c.freight_booking_id = :freightBookingId', { freightBookingId });
    }
    const [data, total] = await qb.getManyAndCount();
    return { data, meta: { total, page: safePage, limit: safeLimit, total_pages: Math.ceil(total / safeLimit) } };
  }

  async getClaimAssessments(orgId: string, claimId: string): Promise<ClaimAssessment[]> {
    await this.getClaim(orgId, claimId);
    return this.assessmentRepo.find({
      where: { organization_id: orgId, claim_id: claimId },
      order: { created_at: 'DESC' },
    });
  }

  async getClaimTimeline(orgId: string, id: string): Promise<InsuranceEvent[]> {
    await this.getClaim(orgId, id);
    return this.eventRepo.find({ where: { organization_id: orgId, claim_id: id }, order: { created_at: 'ASC' } });
  }

  async getSettlements(orgId: string, claimId: string): Promise<ClaimSettlement[]> {
    await this.getClaim(orgId, claimId);
    return this.settlementRepo.find({ where: { organization_id: orgId, claim_id: claimId }, order: { created_at: 'DESC' } });
  }

  async getStats(orgId: string) {
    const [policyStats, claimStats] = await Promise.all([
      this.policyRepo.createQueryBuilder('p')
        .select('COUNT(p.id)', 'total_policies')
        .addSelect("SUM(CASE WHEN p.status = 'active' THEN 1 ELSE 0 END)", 'active_policies')
        .addSelect('COALESCE(SUM(p.premium), 0)', 'total_premium')
        .addSelect('COALESCE(SUM(p.earned_premium), 0)', 'earned_premium')
        .where('p.organization_id = :orgId', { orgId })
        .getRawOne(),
      this.claimRepo.createQueryBuilder('c')
        .select('COUNT(c.id)', 'total_claims')
        .addSelect("SUM(CASE WHEN c.status NOT IN ('settled','rejected','withdrawn') THEN 1 ELSE 0 END)", 'open_claims')
        .addSelect('COALESCE(SUM(c.paid_amount), 0)', 'total_paid')
        .addSelect('COALESCE(SUM(c.reserve_amount), 0)', 'total_reserves')
        .where('c.organization_id = :orgId', { orgId })
        .getRawOne(),
    ]);
    const premiums = Number(policyStats?.total_premium || 0);
    const earnedPremium = Number(policyStats?.earned_premium || 0);
    const paid = Number(claimStats?.total_paid || 0);
    return {
      total_policies: Number(policyStats?.total_policies || 0),
      active_policies: Number(policyStats?.active_policies || 0),
      total_claims: Number(claimStats?.total_claims || 0),
      open_claims: Number(claimStats?.open_claims || 0),
      total_premium: premiums,
      earned_premium: earnedPremium,
      total_paid: paid,
      total_reserves: Number(claimStats?.total_reserves || 0),
      loss_ratio: earnedPremium > 0 ? Math.round((paid / earnedPremium) * 1000) / 10 : 0,
    };
  }

  private async appendEvent(
    orgId: string, policyId: string | undefined, claimId: string | undefined,
    action: string, userId: string, metadata: Record<string, any>,
  ): Promise<void> {
    await this.eventRepo.save(this.eventRepo.create({
      organization_id: orgId,
      policy_id: policyId || null,
      claim_id: claimId || null,
      action,
      actor_user_id: userId,
      metadata,
    }));
  }

  private async audit(
    orgId: string, userId: string, action: string,
    resourceType: string, resourceId: string, metadata: Record<string, any>,
  ): Promise<void> {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }

  private emit(name: string, orgId: string, payload: Record<string, any>): void {
    this.eventEmitter.emit(name, { ...payload, organizationId: orgId });
  }
}
