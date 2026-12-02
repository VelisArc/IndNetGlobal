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
import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  pickDefined,
  requireBoolean,
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  CLAIM_ACTIVITY_TYPES,
  CLAIM_STATUSES,
  CLAIM_TYPES,
  CargoClaim,
  ClaimActivity,
  ClaimActivityType,
  ClaimDenial,
  ClaimEvidence,
  ClaimReserve,
  ClaimSettlement,
  ClaimStatus,
  ClaimType,
  DENIAL_REASON_CODES,
  EVIDENCE_TYPES,
  SETTLEMENT_METHODS,
  type AppealStatus,
  type DenialReasonCode,
  type EvidenceType,
  type SettlementMethod,
} from './entities';
import {
  CLAIM_FILING_MONTHS,
  claimAgingSummary,
  claimPriority,
  damageRatio,
  daysBetween,
  daysPastFilingDeadline,
  daysToDeadline,
  evidenceStrength,
  filingDeadline,
  isLateFiling,
  lateFilingRisk,
  liabilityScore,
  netExposure,
  recoveryRate,
  reserveAdequacy,
  round2,
  settlementRatio,
} from './freight-claims-math.util';

const MAX_ROWS = 500;
const CURRENCY_RE = /^[A-Z]{3}$/;

export interface FreightClaimsActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

const CLAIM_TRANSITIONS: Record<ClaimStatus, ClaimStatus[]> = {
  draft: ['submitted', 'withdrawn'],
  submitted: ['acknowledged', 'withdrawn'],
  acknowledged: ['investigating', 'settled', 'denied', 'withdrawn'],
  investigating: ['settled', 'denied', 'withdrawn'],
  settled: [],
  denied: [],
  withdrawn: [],
};

const APPEAL_STATUSES = ['none', 'filed', 'overturned', 'upheld'] as const;

const APPEAL_TRANSITIONS: Record<string, string[]> = {
  none: ['filed'],
  filed: ['overturned', 'upheld'],
  overturned: [],
  upheld: [],
};

/**
 * Freight & cargo claims recovery engine: claims against carriers with a
 * nine-month filing deadline, evidence-weighted liability assessment, loss
 * reserves, settlements, denials with appeal tracking and an append-only
 * activity timeline. Every read and write is scoped to the caller's
 * organisation; all money math runs through the pure math utility.
 */
@Injectable()
export class FreightClaimsService {
  private readonly logger = new Logger(FreightClaimsService.name);

  constructor(
    @InjectRepository(CargoClaim)
    private readonly claims: Repository<CargoClaim>,
    @InjectRepository(ClaimEvidence)
    private readonly evidence: Repository<ClaimEvidence>,
    @InjectRepository(ClaimReserve)
    private readonly reserves: Repository<ClaimReserve>,
    @InjectRepository(ClaimSettlement)
    private readonly settlements: Repository<ClaimSettlement>,
    @InjectRepository(ClaimDenial)
    private readonly denials: Repository<ClaimDenial>,
    @InjectRepository(ClaimActivity)
    private readonly activities: Repository<ClaimActivity>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async emit(
    org: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(
        `Freight claims event ${topic} could not be dispatched: ${String(error)}`,
      );
    }
  }

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private isoDate(value: Date | string | null | undefined): string | null {
    if (value === null || value === undefined || value === '') return null;
    if (value instanceof Date) {
      return Number.isFinite(value.getTime())
        ? value.toISOString().slice(0, 10)
        : null;
    }
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime())
      ? parsed.toISOString().slice(0, 10)
      : String(value);
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = this.today().replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private requireCurrency(value: unknown, field: string): string {
    if (value === undefined || value === null || value === '') return 'INR';
    const code = String(value).trim().toUpperCase();
    if (!CURRENCY_RE.test(code)) {
      throw new BadRequestException(`${field} must be a 3-letter ISO code`);
    }
    return code;
  }

  private async loadClaim(
    organizationId: string,
    claimId: string,
  ): Promise<CargoClaim> {
    const claim = await this.claims.findOne({
      where: { organization_id: organizationId, id: claimId },
    });
    if (!claim) throw new NotFoundException('Cargo claim not found');
    return claim;
  }

  private async loadEvidence(
    organizationId: string,
    evidenceId: string,
  ): Promise<ClaimEvidence> {
    const row = await this.evidence.findOne({
      where: { organization_id: organizationId, id: evidenceId },
    });
    if (!row) throw new NotFoundException('Evidence not found');
    return row;
  }

  private async loadDenial(
    organizationId: string,
    denialId: string,
  ): Promise<ClaimDenial> {
    const row = await this.denials.findOne({
      where: { organization_id: organizationId, id: denialId },
    });
    if (!row) throw new NotFoundException('Denial not found');
    return row;
  }

  /** Evidence-weighted carrier-liability share, 0..100. */
  private async liabilityFor(claim: CargoClaim): Promise<number> {
    const items = await this.evidence.find({
      where: { organization_id: claim.organization_id, claim_id: claim.id },
      take: MAX_ROWS,
    });
    const verifiedTypes = items
      .filter((row) => row.verified)
      .map((row) => row.evidence_type);
    return liabilityScore({
      osd_notation: verifiedTypes.includes('osd_report'),
      packaging_defect: verifiedTypes.includes('inspection') && claim.claim_type === 'damage',
      seal_intact: verifiedTypes.includes('pod') && claim.claim_type !== 'shortage',
      carrier_fault_evidence:
        verifiedTypes.includes('pod') ||
        verifiedTypes.includes('temperature_log') ||
        verifiedTypes.includes('correspondence'),
    }).carrier_pct;
  }

  private async evidenceStrengthFor(claim: CargoClaim): Promise<number> {
    const items = await this.evidence.find({
      where: { organization_id: claim.organization_id, claim_id: claim.id },
      take: MAX_ROWS,
    });
    return evidenceStrength(items);
  }

  /** Recompute priority, aging and derived money columns on a claim. */
  private async refreshClaimDerived(
    manager: Repository<CargoClaim> | DataSource,
    claim: CargoClaim,
  ): Promise<CargoClaim> {
    const repo = manager instanceof DataSource ? manager.getRepository(CargoClaim) : manager;
    const now = new Date();
    const ageDays = Math.max(
      0,
      daysBetween(claim.created_at ?? now, now),
    );
    const priority = claimPriority({
      claimed_amount: claim.claimed_amount,
      age_days: ageDays,
      evidence_strength: await this.evidenceStrengthFor(claim),
      liability_pct: claim.liability_pct,
      late_filing: claim.late_filing,
    });
    claim.aging_days = ageDays;
    claim.priority_score = priority.score;
    claim.priority = priority.priority;
    return repo.save(claim);
  }

  private async recordActivity(
    manager: Repository<ClaimActivity>,
    organizationId: string,
    claimId: string,
    activityType: ClaimActivityType,
    summary: string,
    detail: string,
    actorId: string | null,
  ): Promise<void> {
    await manager.save(
      manager.create({
        organization_id: organizationId,
        claim_id: claimId,
        activity_type: activityType,
        summary: summary.slice(0, 240),
        detail: detail.slice(0, 4000),
        actor_id: actorId,
      }),
    );
  }

  // ------------------------------------------------------------------
  // Claims
  // ------------------------------------------------------------------

  async listClaims(
    organizationId: string,
    filters: {
      status?: ClaimStatus;
      claimType?: ClaimType;
      priority?: string;
      carrierName?: string;
      assignedTo?: string;
      lateFiling?: boolean;
    } = {},
  ): Promise<CargoClaim[]> {
    const qb = this.claims
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId })
      .orderBy('c.priority_score', 'DESC')
      .addOrderBy('c.created_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.status) {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters.claimType) {
      qb.andWhere('c.claim_type = :claimType', { claimType: filters.claimType });
    }
    if (filters.priority) {
      qb.andWhere('c.priority = :priority', { priority: filters.priority });
    }
    if (filters.carrierName) {
      qb.andWhere('c.carrier_name ILIKE :carrier', {
        carrier: `%${filters.carrierName}%`,
      });
    }
    if (filters.assignedTo) {
      qb.andWhere('c.assigned_to = :assignedTo', { assignedTo: filters.assignedTo });
    }
    if (filters.lateFiling) {
      qb.andWhere('c.late_filing = TRUE');
    }
    return qb.getMany();
  }

  async getClaim(
    organizationId: string,
    claimId: string,
  ): Promise<Record<string, unknown>> {
    const claim = await this.loadClaim(organizationId, claimId);
    const [evidence, reserves, settlements, denials, activities] =
      await Promise.all([
        this.evidence.find({
          where: { organization_id: organizationId, claim_id: claimId },
          order: { created_at: 'DESC' },
        }),
        this.reserves.find({
          where: { organization_id: organizationId, claim_id: claimId },
          order: { sequence_number: 'ASC' },
        }),
        this.settlements.find({
          where: { organization_id: organizationId, claim_id: claimId },
          order: { settlement_date: 'DESC' },
        }),
        this.denials.find({
          where: { organization_id: organizationId, claim_id: claimId },
          order: { denial_date: 'DESC' },
        }),
        this.activities.find({
          where: { organization_id: organizationId, claim_id: claimId },
          order: { created_at: 'DESC' },
          take: MAX_ROWS,
        }),
      ]);
    const strength = evidenceStrength(evidence);
    const liability = await this.liabilityFor(claim);
    return {
      claim,
      evidence,
      reserves,
      settlements,
      denials,
      activities,
      analytics: {
        evidence_strength: strength,
        liability_pct: liability,
        reserve_adequacy: reserveAdequacy(claim.reserve_amount, claim.claimed_amount),
        recovery_rate: recoveryRate(claim.recovered_amount, claim.settled_amount),
        settlement_ratio: settlementRatio(claim.settled_amount, claim.claimed_amount),
        net_exposure: netExposure(claim.claimed_amount, claim.recovered_amount),
        days_to_deadline: claim.incident_date
          ? daysToDeadline(claim.incident_date)
          : null,
        late_filing_risk: claim.incident_date
          ? lateFilingRisk(daysToDeadline(claim.incident_date))
          : null,
      },
    };
  }

  async createClaim(
    actor: FreightClaimsActor,
    body: LooseBody,
  ): Promise<CargoClaim> {
    requireFields(body, ['carrier_name', 'claim_type', 'claimed_amount'], 'claim');
    const claimType = requireEnum(body.claim_type, 'claim_type', CLAIM_TYPES);
    const claimedAmount = requireNumber(body.claimed_amount, 'claimed_amount', {
      min: 0,
      required: true,
    })!;
    const incidentDate =
      this.isoDate(optionalDate(body.incident_date, 'incident_date')) ??
      this.today();
    const carrierPct = liabilityScore({
      osd_notation: body.osd_notation === true,
      packaging_defect: body.packaging_defect === true,
      seal_intact: body.seal_intact !== false,
      carrier_fault_evidence: body.carrier_fault_evidence === true,
    }).carrier_pct;

    const claim = this.claims.create({
      organization_id: actor.organization_id,
      claim_number: await this.nextNumber(
        this.claims,
        actor.organization_id,
        'claim_number',
        'CLM',
      ),
      carrier_name: requireString(body.carrier_name, 'carrier_name', {
        min: 2,
        max: 200,
        required: true,
      })!,
      carrier_id: (body.carrier_id as string) ?? null,
      carrier_scac: requireString(body.carrier_scac, 'carrier_scac', { max: 20 }),
      shipment_ref: requireString(body.shipment_ref, 'shipment_ref', { max: 80 }),
      bol_number: requireString(body.bol_number, 'bol_number', { max: 60 }),
      pro_number: requireString(body.pro_number, 'pro_number', { max: 60 }),
      claim_type: claimType,
      incident_date: incidentDate,
      filing_deadline: filingDeadline(incidentDate),
      claimed_amount: claimedAmount,
      liability_pct: carrierPct,
      status: 'draft',
      currency: this.requireCurrency(body.currency, 'currency'),
      late_filing: false,
      late_filing_days: 0,
      aging_days: 0,
      description: requireString(body.description, 'description', { max: 4000 }),
      assigned_to: (body.assigned_to as string) ?? null,
      assigned_name: requireString(body.assigned_name, 'assigned_name', {
        max: 200,
      }),
      created_by: actor.id,
    });
    const saved = await this.refreshClaimDerived(this.claims, claim);
    await this.recordActivity(
      this.activities,
      actor.organization_id,
      saved.id,
      'note',
      `Claim ${saved.claim_number} created`,
      `${claimType} claim against ${saved.carrier_name} for ${saved.claimed_amount} ${saved.currency}`,
      actor.id,
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.claim.created',
      resource_type: 'fc_claim',
      resource_id: saved.id,
      metadata: { claim_number: saved.claim_number, claim_type: claimType },
    });
    await this.emit(actor.organization_id, 'freight_claims.claim.created', {
      claim_id: saved.id,
      claim_number: saved.claim_number,
      claim_type: claimType,
    });
    return saved;
  }

  async updateClaim(
    actor: FreightClaimsActor,
    claimId: string,
    body: LooseBody,
  ): Promise<CargoClaim> {
    const claim = await this.loadClaim(actor.organization_id, claimId);
    if (claim.status !== 'draft') {
      throw new ConflictException('Only draft claims can be edited');
    }
    if (body.claimed_amount !== undefined) {
      requireNumber(body.claimed_amount, 'claimed_amount', { min: 0 });
    }
    const patch = pickDefined<CargoClaim>(body, [
      'carrier_name',
      'carrier_id',
      'carrier_scac',
      'shipment_ref',
      'bol_number',
      'pro_number',
      'incident_date',
      'claimed_amount',
      'currency',
      'description',
      'assigned_to',
      'assigned_name',
    ]);
    if (patch.incident_date) {
      const incident = this.isoDate(patch.incident_date)!;
      patch.incident_date = incident;
      claim.filing_deadline = filingDeadline(incident);
    }
    Object.assign(claim, patch);
    const saved = await this.claims.save(claim);
    await this.recordActivity(
      this.activities,
      actor.organization_id,
      saved.id,
      'note',
      'Claim details updated',
      `Fields updated: ${Object.keys(patch).join(', ')}`,
      actor.id,
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.claim.updated',
      resource_type: 'fc_claim',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.emit(actor.organization_id, 'freight_claims.claim.updated', {
      claim_id: saved.id,
      fields: Object.keys(patch),
    });
    return saved;
  }

  private ensureTransition(current: ClaimStatus, next: ClaimStatus): void {
    const allowed = CLAIM_TRANSITIONS[current] || [];
    if (!allowed.includes(next)) {
      throw new ConflictException(
        `Cannot move a claim from ${current} to ${next}`,
      );
    }
  }

  async setClaimStatus(
    actor: FreightClaimsActor,
    claimId: string,
    body: LooseBody,
  ): Promise<CargoClaim> {
    const claim = await this.loadClaim(actor.organization_id, claimId);
    const next = requireEnum(body.status, 'status', CLAIM_STATUSES);
    this.ensureTransition(claim.status, next);
    if (next === 'acknowledged' && claim.filed_date) {
      claim.acknowledged_date = this.today();
    }
    if (next === 'settled' || next === 'denied' || next === 'withdrawn') {
      if ((Number(claim.claimed_amount) || 0) <= 0) {
        throw new ConflictException(
          'A claim must have a claimed amount before it can close',
        );
      }
      claim.closed_at = this.today();
    }
    claim.status = next;
    const saved = await this.refreshClaimDerived(this.claims, claim);
    await this.recordActivity(
      this.activities,
      actor.organization_id,
      saved.id,
      'status',
      `Status moved to ${next}`,
      '',
      actor.id,
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.claim.status_changed',
      resource_type: 'fc_claim',
      resource_id: saved.id,
      metadata: { to: next },
    });
    await this.emit(actor.organization_id, 'freight_claims.claim.status_changed', {
      claim_id: saved.id,
      to: next,
    });
    return saved;
  }

  /** Submit a draft claim: the nine-month deadline is evaluated on submit. */
  async submitClaim(
    actor: FreightClaimsActor,
    claimId: string,
    body: LooseBody,
  ): Promise<CargoClaim> {
    const claim = await this.loadClaim(actor.organization_id, claimId);
    this.ensureTransition(claim.status, 'submitted');
    if (!claim.incident_date) {
      throw new BadRequestException('An incident date is required to file');
    }
    const filedDate = this.today();
    claim.filed_date = filedDate;
    claim.late_filing = isLateFiling(claim.incident_date, filedDate);
    claim.late_filing_days = Math.max(
      0,
      daysPastFilingDeadline(claim.incident_date, filedDate),
    );
    claim.filing_deadline = filingDeadline(claim.incident_date);
    claim.liability_pct = await this.liabilityFor(claim);
    claim.status = 'submitted';
    const saved = await this.refreshClaimDerived(this.claims, claim);
    await this.recordActivity(
      this.activities,
      actor.organization_id,
      saved.id,
      'filing',
      saved.late_filing
        ? `Claim filed ${saved.late_filing_days} day(s) past the deadline`
        : 'Claim filed inside the statutory window',
      requireString(body.notes, 'notes', { max: 4000 }) ?? '',
      actor.id,
    );
    if (saved.late_filing) {
      await this.emit(actor.organization_id, 'freight_claims.claim.late_filing', {
        claim_id: saved.id,
        late_filing_days: saved.late_filing_days,
      });
    }
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.claim.submitted',
      resource_type: 'fc_claim',
      resource_id: saved.id,
      metadata: { late_filing: saved.late_filing },
    });
    await this.emit(actor.organization_id, 'freight_claims.claim.submitted', {
      claim_id: saved.id,
      claim_number: saved.claim_number,
      late_filing: saved.late_filing,
    });
    return saved;
  }

  /** Explicit file action: same deadline evaluation as submit. */
  async fileClaim(
    actor: FreightClaimsActor,
    claimId: string,
    body: LooseBody,
  ): Promise<CargoClaim> {
    return this.submitClaim(actor, claimId, body || {});
  }

  async acknowledgeClaim(
    actor: FreightClaimsActor,
    claimId: string,
    body: LooseBody,
  ): Promise<CargoClaim> {
    const claim = await this.loadClaim(actor.organization_id, claimId);
    this.ensureTransition(claim.status, 'acknowledged');
    claim.acknowledged_date = this.today();
    claim.status = 'acknowledged';
    const saved = await this.claims.save(claim);
    await this.recordActivity(
      this.activities,
      actor.organization_id,
      saved.id,
      'status',
      'Carrier acknowledged the claim',
      requireString(body.notes, 'notes', { max: 2000 }) ?? '',
      actor.id,
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.claim.acknowledged',
      resource_type: 'fc_claim',
      resource_id: saved.id,
    });
    await this.emit(actor.organization_id, 'freight_claims.claim.acknowledged', {
      claim_id: saved.id,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // Evidence
  // ------------------------------------------------------------------

  async listEvidence(
    organizationId: string,
    claimId: string,
  ): Promise<ClaimEvidence[]> {
    return this.evidence.find({
      where: { organization_id: organizationId, claim_id: claimId },
      order: { created_at: 'DESC' },
    });
  }

  async addEvidence(
    actor: FreightClaimsActor,
    claimId: string,
    body: LooseBody,
  ): Promise<ClaimEvidence> {
    const claim = await this.loadClaim(actor.organization_id, claimId);
    requireFields(body, ['evidence_type'], 'evidence');
    const evidenceType = requireEnum(
      body.evidence_type,
      'evidence_type',
      EVIDENCE_TYPES,
    );
    const row = this.evidence.create({
      organization_id: actor.organization_id,
      claim_id: claim.id,
      evidence_type: evidenceType as EvidenceType,
      description: requireString(body.description, 'description', { max: 2000 }),
      reference_url: requireString(body.reference_url, 'reference_url', {
        max: 500,
      }),
      file_name: requireString(body.file_name, 'file_name', { max: 200 }),
      collected_by: requireString(body.collected_by, 'collected_by', {
        max: 200,
      }),
      collected_at:
        this.isoDate(optionalDate(body.collected_at, 'collected_at')) ??
        this.today(),
      verified: false,
      notes: requireString(body.notes, 'notes', { max: 4000 }),
      created_by: actor.id,
    });
    const saved = await this.evidence.save(row);
    await this.refreshClaimDerived(this.claims, claim);
    await this.recordActivity(
      this.activities,
      actor.organization_id,
      claim.id,
      'evidence',
      `Evidence added: ${evidenceType}`,
      saved.description,
      actor.id,
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.evidence.created',
      resource_type: 'fc_evidence',
      resource_id: saved.id,
      metadata: { claim_id: claim.id, evidence_type: evidenceType },
    });
    await this.emit(actor.organization_id, 'freight_claims.evidence.created', {
      evidence_id: saved.id,
      claim_id: claim.id,
      evidence_type: evidenceType,
    });
    return saved;
  }

  async verifyEvidence(
    actor: FreightClaimsActor,
    evidenceId: string,
    body: LooseBody,
  ): Promise<ClaimEvidence> {
    const row = await this.loadEvidence(actor.organization_id, evidenceId);
    const verified = requireBoolean(body.verified, true);
    row.verified = verified;
    row.verified_by = actor.id;
    row.verified_by_name = requireString(
      body.verified_by_name,
      'verified_by_name',
      { max: 200 },
    );
    row.verified_at = this.today();
    const saved = await this.evidence.save(row);
    const claim = await this.loadClaim(actor.organization_id, row.claim_id);
    claim.liability_pct = await this.liabilityFor(claim);
    await this.refreshClaimDerived(this.claims, claim);
    await this.recordActivity(
      this.activities,
      actor.organization_id,
      claim.id,
      'evidence',
      `Evidence ${verified ? 'verified' : 'unverified'}: ${row.evidence_type}`,
      '',
      actor.id,
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.evidence.verified',
      resource_type: 'fc_evidence',
      resource_id: saved.id,
      metadata: { verified },
    });
    await this.emit(actor.organization_id, 'freight_claims.evidence.verified', {
      evidence_id: saved.id,
      claim_id: row.claim_id,
      verified,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // Reserves
  // ------------------------------------------------------------------

  async listReserves(
    organizationId: string,
    claimId: string,
  ): Promise<ClaimReserve[]> {
    return this.reserves.find({
      where: { organization_id: organizationId, claim_id: claimId },
      order: { sequence_number: 'ASC' },
    });
  }

  async addReserve(
    actor: FreightClaimsActor,
    claimId: string,
    body: LooseBody,
  ): Promise<ClaimReserve> {
    const claim = await this.loadClaim(actor.organization_id, claimId);
    if (claim.status === 'draft' || claim.status === 'withdrawn') {
      throw new ConflictException('Reserves require a filed or later claim');
    }
    const amount = requireNumber(body.amount, 'amount', {
      min: 0,
      required: true,
    })!;
    const count = await this.reserves.count({
      where: { organization_id: actor.organization_id, claim_id: claim.id },
    });
    const reserve = await this.dataSource.transaction(async (manager) => {
      const created = manager.create(ClaimReserve, {
        organization_id: actor.organization_id,
        claim_id: claim.id,
        reserve_number: await this.nextNumber(
          this.reserves,
          actor.organization_id,
          'reserve_number',
          'RSV',
        ),
        sequence_number: count + 1,
        amount,
        adequacy_pct: reserveAdequacy(amount, claim.claimed_amount),
        currency: this.requireCurrency(body.currency, 'currency'),
        reason: requireString(body.reason, 'reason', { max: 1000 }),
        created_by: actor.id,
      });
      const savedReserve = await manager.save(ClaimReserve, created);
      claim.reserve_amount = round2(amount);
      await manager.save(CargoClaim, claim);
      return savedReserve;
    });
    await this.recordActivity(
      this.activities,
      actor.organization_id,
      claim.id,
      'reserve',
      `Reserve set to ${amount}`,
      reserve.reason,
      actor.id,
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.reserve.created',
      resource_type: 'fc_reserve',
      resource_id: reserve.id,
      metadata: { claim_id: claim.id, amount },
    });
    await this.emit(actor.organization_id, 'freight_claims.reserve.created', {
      reserve_id: reserve.id,
      claim_id: claim.id,
      amount,
    });
    return reserve;
  }

  // ------------------------------------------------------------------
  // Settlements
  // ------------------------------------------------------------------

  async listSettlements(
    organizationId: string,
    claimId: string,
  ): Promise<ClaimSettlement[]> {
    return this.settlements.find({
      where: { organization_id: organizationId, claim_id: claimId },
      order: { settlement_date: 'DESC' },
    });
  }

  async addSettlement(
    actor: FreightClaimsActor,
    claimId: string,
    body: LooseBody,
  ): Promise<ClaimSettlement> {
    const claim = await this.loadClaim(actor.organization_id, claimId);
    if (claim.status !== 'acknowledged' && claim.status !== 'investigating') {
      throw new ConflictException(
        'Settlements require an acknowledged or investigating claim',
      );
    }
    requireFields(body, ['settled_amount', 'settlement_date', 'method'], 'settlement');
    const settledAmount = requireNumber(body.settled_amount, 'settled_amount', {
      min: 0,
      required: true,
    })!;
    const method = requireEnum(body.method, 'method', SETTLEMENT_METHODS);
    const settlementDate = this.isoDate(
      optionalDate(body.settlement_date, 'settlement_date'),
    )!;

    const settlement = await this.dataSource.transaction(async (manager) => {
      const created = manager.create(ClaimSettlement, {
        organization_id: actor.organization_id,
        claim_id: claim.id,
        settlement_number: await this.nextNumber(
          this.settlements,
          actor.organization_id,
          'settlement_number',
          'STL',
        ),
        settled_amount: settledAmount,
        settlement_date: settlementDate,
        method: method as SettlementMethod,
        authority: requireString(body.authority, 'authority', { max: 200 }),
        reference: requireString(body.reference, 'reference', { max: 120 }),
        currency: this.requireCurrency(body.currency, 'currency'),
        notes: requireString(body.notes, 'notes', { max: 4000 }),
        created_by: actor.id,
      });
      const savedSettlement = await manager.save(ClaimSettlement, created);
      claim.settled_amount = round2(
        (Number(claim.settled_amount) || 0) + settledAmount,
      );
      claim.recovered_amount = claim.settled_amount;
      claim.status = 'settled';
      claim.closed_at = settlementDate;
      await manager.save(CargoClaim, claim);
      return savedSettlement;
    });

    await this.recordActivity(
      this.activities,
      actor.organization_id,
      claim.id,
      'settlement',
      `Settled ${settlement.settled_amount} (${settlement.method})`,
      settlement.notes,
      actor.id,
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.claim.settled',
      resource_type: 'fc_settlement',
      resource_id: settlement.id,
      metadata: { claim_id: claim.id, settled_amount: settledAmount },
    });
    await this.emit(actor.organization_id, 'freight_claims.claim.settled', {
      claim_id: claim.id,
      settled_amount: settledAmount,
      method,
    });
    return settlement;
  }

  // ------------------------------------------------------------------
  // Denials & appeals
  // ------------------------------------------------------------------

  async listDenials(
    organizationId: string,
    claimId: string,
  ): Promise<ClaimDenial[]> {
    return this.denials.find({
      where: { organization_id: organizationId, claim_id: claimId },
      order: { denial_date: 'DESC' },
    });
  }

  async addDenial(
    actor: FreightClaimsActor,
    claimId: string,
    body: LooseBody,
  ): Promise<ClaimDenial> {
    const claim = await this.loadClaim(actor.organization_id, claimId);
    if (claim.status !== 'acknowledged' && claim.status !== 'investigating') {
      throw new ConflictException(
        'Only acknowledged or investigating claims can be denied',
      );
    }
    requireFields(body, ['reason_code', 'denial_date'], 'denial');
    const reasonCode = requireEnum(
      body.reason_code,
      'reason_code',
      DENIAL_REASON_CODES,
    );
    const denialDate = this.isoDate(
      optionalDate(body.denial_date, 'denial_date'),
    )!;
    const appealDeadline = this.isoDate(
      optionalDate(body.appeal_deadline, 'appeal_deadline'),
    );

    const denial = await this.dataSource.transaction(async (manager) => {
      const created = manager.create(ClaimDenial, {
        organization_id: actor.organization_id,
        claim_id: claim.id,
        denial_number: await this.nextNumber(
          this.denials,
          actor.organization_id,
          'denial_number',
          'DEN',
        ),
        reason_code: reasonCode as DenialReasonCode,
        reason_detail: requireString(body.reason_detail, 'reason_detail', {
          max: 2000,
        }),
        denial_date: denialDate,
        appeal_deadline: appealDeadline,
        appeal_status: 'none',
        appeal_notes: '',
        created_by: actor.id,
      });
      const savedDenial = await manager.save(ClaimDenial, created);
      claim.status = 'denied';
      claim.closed_at = denialDate;
      await manager.save(CargoClaim, claim);
      return savedDenial;
    });

    await this.recordActivity(
      this.activities,
      actor.organization_id,
      claim.id,
      'denial',
      `Claim denied: ${reasonCode}`,
      denial.reason_detail,
      actor.id,
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.claim.denied',
      resource_type: 'fc_denial',
      resource_id: denial.id,
      metadata: { claim_id: claim.id, reason_code: reasonCode },
    });
    await this.emit(actor.organization_id, 'freight_claims.claim.denied', {
      claim_id: claim.id,
      denial_id: denial.id,
      reason_code: reasonCode,
    });
    return denial;
  }

  async fileAppeal(
    actor: FreightClaimsActor,
    denialId: string,
    body: LooseBody,
  ): Promise<ClaimDenial> {
    const denial = await this.loadDenial(actor.organization_id, denialId);
    const allowed = APPEAL_TRANSITIONS[denial.appeal_status] || [];
    if (!allowed.includes('filed')) {
      throw new ConflictException(
        `A ${denial.appeal_status} denial cannot be appealed`,
      );
    }
    if (
      denial.appeal_deadline &&
      this.today() > String(denial.appeal_deadline)
    ) {
      throw new ConflictException('The appeal window has closed');
    }
    denial.appeal_status = 'filed' as AppealStatus;
    denial.appeal_filed_date = this.today();
    denial.appeal_notes = requireString(body.appeal_notes, 'appeal_notes', {
      max: 4000,
    });
    const saved = await this.denials.save(denial);
    await this.recordActivity(
      this.activities,
      actor.organization_id,
      denial.claim_id,
      'note',
      `Appeal filed for ${denial.denial_number}`,
      saved.appeal_notes,
      actor.id,
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.denial.appealed',
      resource_type: 'fc_denial',
      resource_id: saved.id,
    });
    await this.emit(actor.organization_id, 'freight_claims.denial.appealed', {
      denial_id: saved.id,
      claim_id: saved.claim_id,
    });
    return saved;
  }

  async decideAppeal(
    actor: FreightClaimsActor,
    denialId: string,
    body: LooseBody,
  ): Promise<ClaimDenial> {
    const denial = await this.loadDenial(actor.organization_id, denialId);
    const decision = requireEnum(body.decision, 'decision', [
      'overturned',
      'upheld',
    ] as const);
    const allowed = APPEAL_TRANSITIONS[denial.appeal_status] || [];
    if (!allowed.includes(decision)) {
      throw new ConflictException(
        `Cannot move a ${denial.appeal_status} appeal to ${decision}`,
      );
    }
    denial.appeal_status = decision as AppealStatus;
    denial.appeal_decided_date = this.today();
    denial.appeal_notes = requireString(body.appeal_notes, 'appeal_notes', {
      max: 4000,
    }) ?? denial.appeal_notes;
    const saved = await this.dataSource.transaction(async (manager) => {
      const savedDenial = await manager.save(ClaimDenial, denial);
      if (decision === 'overturned') {
        const claim = await this.loadClaim(
          actor.organization_id,
          denial.claim_id,
        );
        claim.status = 'investigating';
        claim.closed_at = null;
        await manager.save(CargoClaim, claim);
      }
      return savedDenial;
    });
    await this.recordActivity(
      this.activities,
      actor.organization_id,
      denial.claim_id,
      'note',
      `Appeal ${decision} for ${denial.denial_number}`,
      saved.appeal_notes,
      actor.id,
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.denial.appeal_decided',
      resource_type: 'fc_denial',
      resource_id: saved.id,
      metadata: { decision },
    });
    await this.emit(actor.organization_id, 'freight_claims.denial.appeal_decided', {
      denial_id: saved.id,
      decision,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // Activity
  // ------------------------------------------------------------------

  async listActivity(
    organizationId: string,
    claimId: string,
  ): Promise<ClaimActivity[]> {
    return this.activities.find({
      where: { organization_id: organizationId, claim_id: claimId },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }

  async addActivity(
    actor: FreightClaimsActor,
    claimId: string,
    body: LooseBody,
  ): Promise<ClaimActivity> {
    await this.loadClaim(actor.organization_id, claimId);
    requireFields(body, ['activity_type', 'summary'], 'activity');
    const activityType = requireEnum(
      body.activity_type,
      'activity_type',
      CLAIM_ACTIVITY_TYPES,
    );
    const summary = requireString(body.summary, 'summary', {
      min: 2,
      max: 240,
      required: true,
    })!;
    const row = await this.recordActivityReturn(
      actor,
      claimId,
      activityType as ClaimActivityType,
      summary,
      requireString(body.detail, 'detail', { max: 4000 }) ?? '',
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'freight_claims.activity.created',
      resource_type: 'fc_activity',
      resource_id: row.id,
      metadata: { claim_id: claimId, activity_type: activityType },
    });
    await this.emit(actor.organization_id, 'freight_claims.activity.created', {
      activity_id: row.id,
      claim_id: claimId,
      activity_type: activityType,
    });
    return row;
  }

  private async recordActivityReturn(
    actor: FreightClaimsActor,
    claimId: string,
    activityType: ClaimActivityType,
    summary: string,
    detail: string,
  ): Promise<ClaimActivity> {
    return this.activities.save(
      this.activities.create({
        organization_id: actor.organization_id,
        claim_id: claimId,
        activity_type: activityType,
        summary: summary.slice(0, 240),
        detail: detail.slice(0, 4000),
        actor_id: actor.id,
      }),
    );
  }

  // ------------------------------------------------------------------
  // Analytics
  // ------------------------------------------------------------------

  async summary(organizationId: string): Promise<Record<string, unknown>> {
    const claims = await this.claims.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
      order: { created_at: 'DESC' },
    });
    const settlements = await this.settlements.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const denials = await this.denials.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const openClaims = claims.filter((claim) =>
      ['draft', 'submitted', 'acknowledged', 'investigating'].includes(
        claim.status,
      ),
    );
    const claimed = claims.reduce(
      (sum, claim) => sum + (Number(claim.claimed_amount) || 0),
      0,
    );
    const recovered = claims.reduce(
      (sum, claim) => sum + (Number(claim.recovered_amount) || 0),
      0,
    );
    const settled = claims.reduce(
      (sum, claim) => sum + (Number(claim.settled_amount) || 0),
      0,
    );
    const carrierExposure = new Map<string, number>();
    for (const claim of openClaims) {
      carrierExposure.set(
        claim.carrier_name || 'unknown',
        round2(
          (carrierExposure.get(claim.carrier_name || 'unknown') ?? 0) +
            netExposure(claim.claimed_amount, claim.recovered_amount),
        ),
      );
    }
    const topCarriers = [...carrierExposure.entries()]
      .map(([carrier_name, exposure]) => ({ carrier_name, exposure }))
      .sort((a, b) => b.exposure - a.exposure)
      .slice(0, 10);

    return {
      totals: {
        claims: claims.length,
        open: openClaims.length,
        late_filings: claims.filter((claim) => claim.late_filing).length,
        denied: claims.filter((claim) => claim.status === 'denied').length,
        settled: claims.filter((claim) => claim.status === 'settled').length,
        appeals_open: denials.filter((row) => row.appeal_status === 'filed')
          .length,
      },
      money: {
        claimed: round2(claimed),
        recovered: round2(recovered),
        settled: round2(settled),
        net_exposure: round2(netExposure(claimed, recovered)),
        recovery_rate: recoveryRate(recovered, settled),
        settlement_ratio: settlementRatio(settled, claimed),
      },
      aging: claimAgingSummary(
        claims.map((claim) => ({
          claimed_amount: claim.claimed_amount,
          incident_date: claim.incident_date ?? claim.created_at,
          recovered_amount: claim.recovered_amount,
        })),
      ),
      risk: {
        late_filing_counts: claims
          .filter((claim) => claim.incident_date)
          .reduce<Record<string, number>>((acc, claim) => {
            const risk = lateFilingRisk(
              daysToDeadline(claim.incident_date as string),
            );
            acc[risk] = (acc[risk] ?? 0) + 1;
            return acc;
          }, {}),
        claims_at_risk: openClaims.filter(
          (claim) =>
            claim.incident_date &&
            daysToDeadline(claim.incident_date) <= 30,
        ).length,
      },
      settlements: {
        count: settlements.length,
        by_method: SETTLEMENT_METHODS.map((method) => ({
          method,
          count: settlements.filter((row) => row.method === method).length,
          amount: round2(
            settlements
              .filter((row) => row.method === method)
              .reduce(
                (sum, row) => sum + (Number(row.settled_amount) || 0),
                0,
              ),
          ),
        })),
      },
      top_carriers: topCarriers,
      damage_ratio: damageRatio(claimed, recovered),
    };
  }

  async claimAging(
    organizationId: string,
    filters: { status?: ClaimStatus } = {},
  ): Promise<Record<string, unknown>> {
    const claims = await this.claims.find({
      where: { organization_id: organizationId, ...(filters.status ? { status: filters.status } : {}) },
      take: MAX_ROWS,
    });
    return {
      ...claimAgingSummary(
        claims.map((claim) => ({
          claimed_amount: claim.claimed_amount,
          incident_date: claim.incident_date ?? claim.created_at,
          recovered_amount: claim.recovered_amount,
        })),
      ),
    };
  }

  async claimExposure(
    organizationId: string,
  ): Promise<Record<string, unknown>> {
    const claims = await this.claims.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const rows = claims.map((claim) => ({
      claim_id: claim.id,
      claim_number: claim.claim_number,
      carrier_name: claim.carrier_name,
      status: claim.status,
      claimed_amount: claim.claimed_amount,
      reserve_amount: claim.reserve_amount,
      recovered_amount: claim.recovered_amount,
      net_exposure: netExposure(claim.claimed_amount, claim.recovered_amount),
      reserve_adequacy: reserveAdequacy(
        claim.reserve_amount,
        claim.claimed_amount,
      ),
      adequacy_band:
        reserveAdequacy(claim.reserve_amount, claim.claimed_amount) < 80
          ? 'under_reserved'
          : 'adequate',
      days_to_deadline: claim.incident_date
        ? daysToDeadline(claim.incident_date)
        : null,
    }));
    return {
      claims: rows.filter((row) => row.status !== 'draft'),
      total_net_exposure: round2(
        rows.reduce((sum, row) => sum + row.net_exposure, 0),
      ),
      under_reserved_count: rows.filter(
        (row) => row.adequacy_band === 'under_reserved',
      ).length,
      filing_months: CLAIM_FILING_MONTHS,
    };
  }
}