import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  optionalUuid,
  parseBoundedInt,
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
  PTW_APPROVAL_DECISIONS,
  PTW_APPROVER_ROLES,
  PTW_ENERGY_TYPES,
  PTW_GAS_TYPES,
  PTW_ISOLATION_STATUSES,
  PTW_PERMIT_STATUSES,
  PTW_PERMIT_TYPES,
  PTW_RISK_LEVELS,
  PtwApproval,
  PtwApprovalDecision,
  PtwApproverRole,
  PtwCloseout,
  PtwEnergyType,
  PtwGasTest,
  PtwGasType,
  PtwIsolation,
  PtwIsolationStatus,
  PtwJsaStep,
  PtwPermit,
  PtwPermitStatus,
  PtwPermitType,
  PtwRiskLevel,
} from './entities';
import {
  approvalCompleteness,
  confinementEntryDelayMinutes,
  gasTestFresh,
  hotWorkFireWatchMinutes,
  isolationCompleteness,
  jsaExposure,
  permitValidity,
  ptwComplianceScore,
  requiredApproverRoles,
  residualRisk,
  riskBand,
  riskRating,
} from './permit-to-work-math.util';

const MAX_ROWS = 500;
const GAS_STALE_MINUTES = 30;

/** Permits that cannot be worked without a fresh atmospheric reading. */
const GAS_REQUIRED_TYPES: PtwPermitType[] = ['confined_space'];

export interface PtwActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

const PERMIT_TRANSITIONS: Record<PtwPermitStatus, PtwPermitStatus[]> = {
  draft: ['pending_approval', 'cancelled'],
  pending_approval: ['active', 'draft', 'cancelled'],
  active: ['suspended', 'closed', 'expired', 'cancelled'],
  suspended: ['active', 'closed', 'expired', 'cancelled'],
  closed: [],
  cancelled: [],
  expired: [],
};

const ISOLATION_TRANSITIONS: Record<PtwIsolationStatus, PtwIsolationStatus[]> = {
  pending: ['applied', 'removed'],
  applied: ['verified', 'removed'],
  verified: ['removed'],
  removed: [],
};

/**
 * Permit-to-work and job safety engine: controlled-activity authorisation,
 * lock-out/tag-out isolation programmes, atmospheric monitoring, JSA hazard
 * analysis, multi-role approvals and closeout verification. Every read and
 * write is scoped to the caller's organisation.
 */
@Injectable()
export class PermitToWorkService {
  private readonly logger = new Logger(PermitToWorkService.name);

  constructor(
    @InjectRepository(PtwPermit)
    private readonly permits: Repository<PtwPermit>,
    @InjectRepository(PtwIsolation)
    private readonly isolations: Repository<PtwIsolation>,
    @InjectRepository(PtwGasTest)
    private readonly gasTests: Repository<PtwGasTest>,
    @InjectRepository(PtwJsaStep)
    private readonly jsaSteps: Repository<PtwJsaStep>,
    @InjectRepository(PtwApproval)
    private readonly approvals: Repository<PtwApproval>,
    @InjectRepository(PtwCloseout)
    private readonly closeouts: Repository<PtwCloseout>,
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
        `Permit-to-work event ${topic} could not be dispatched: ${String(error)}`,
      );
    }
  }

  /**
   * Server-generated permit number: PTW-<sequence>-<year>. The sequence is the
   * count of permits already issued this year for the organisation, so numbers
   * are human-readable across shifts and never repeat within a year.
   */
  private async nextPermitNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.permits
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId })
      .andWhere('p.permit_number LIKE :pattern', { pattern: `PTW-%-${year}` })
      .getCount();
    return `PTW-${String(count + 1).padStart(4, '0')}-${year}`;
  }

  private async loadPermit(
    organizationId: string,
    permitId: string,
  ): Promise<PtwPermit> {
    const permit = await this.permits.findOne({
      where: { organization_id: organizationId, id: permitId },
    });
    if (!permit) {
      throw new NotFoundException('Permit not found');
    }
    return permit;
  }

  private async loadIsolation(
    organizationId: string,
    isolationId: string,
  ): Promise<PtwIsolation> {
    const isolation = await this.isolations.findOne({
      where: { organization_id: organizationId, id: isolationId },
    });
    if (!isolation) {
      throw new NotFoundException('Isolation not found');
    }
    return isolation;
  }

  private async loadCloseout(
    organizationId: string,
    permitId: string,
  ): Promise<PtwCloseout | null> {
    return this.closeouts.findOne({
      where: { organization_id: organizationId, permit_id: permitId },
    });
  }

  private ensureTransition(
    current: PtwPermitStatus,
    next: PtwPermitStatus,
  ): void {
    const allowed = PERMIT_TRANSITIONS[current] || [];
    if (!allowed.includes(next)) {
      throw new BadRequestException(
        `Cannot move a permit from ${current} to ${next}`,
      );
    }
  }

  /**
   * Recompute the denormalised isolation / gas / JSA counters on a permit.
   * Accepts an optional transactional manager so child writes and the parent
   * counter update commit atomically.
   */
  private async refreshPermitSignals(
    permit: PtwPermit,
    manager?: EntityManager,
  ): Promise<void> {
    const isolationRepo = manager
      ? manager.getRepository(PtwIsolation)
      : this.isolations;
    const isolations = await isolationRepo.find({
      where: { organization_id: permit.organization_id, permit_id: permit.id },
    });
    const summary = isolationCompleteness(isolations);
    permit.isolation_required_count = summary.required;
    permit.isolation_verified_count = summary.verified;

    const gasRepo = manager ? manager.getRepository(PtwGasTest) : this.gasTests;
    const latestGas = await gasRepo.findOne({
      where: {
        organization_id: permit.organization_id,
        permit_id: permit.id,
      },
      order: { measured_at: 'DESC' },
    });
    permit.last_gas_test_at = latestGas?.measured_at ?? null;

    const jsaRepo = manager ? manager.getRepository(PtwJsaStep) : this.jsaSteps;
    const steps = await jsaRepo.find({
      where: { organization_id: permit.organization_id, permit_id: permit.id },
    });
    permit.jsa_step_count = steps.length;
    permit.jsa_max_residual_rating = jsaExposure(steps).max_residual_rating;

    const permitRepo = manager ? manager.getRepository(PtwPermit) : this.permits;
    await permitRepo.save(permit);
  }

  /**
   * Guard for activation/resumption: required approvals, a verified isolation
   * programme, a fresh passing gas reading where the work demands one, at
   * least one JSA step, and a validity window that contains now.
   */
  private async assertActivatable(
    permit: PtwPermit,
    now: Date,
  ): Promise<void> {
    const approvals = await this.approvals.find({
      where: { organization_id: permit.organization_id, permit_id: permit.id },
    });
    const roles = requiredApproverRoles(permit.risk_level);
    const approval = approvalCompleteness(roles, approvals);
    if (approval.rejected_roles.length > 0) {
      throw new ConflictException(
        `Permit was rejected by: ${approval.rejected_roles.join(', ')}`,
      );
    }
    if (!approval.complete) {
      throw new ConflictException(
        `Missing approvals from: ${approval.missing_roles.join(', ')}`,
      );
    }

    const isolations = await this.isolations.find({
      where: { organization_id: permit.organization_id, permit_id: permit.id },
    });
    const isolationSummary = isolationCompleteness(isolations);
    if (isolationSummary.required > 0 && !isolationSummary.complete) {
      throw new ConflictException(
        `All ${isolationSummary.required} isolations must be verified before activation (${isolationSummary.verified} verified)`,
      );
    }

    const steps = await this.jsaSteps.find({
      where: { organization_id: permit.organization_id, permit_id: permit.id },
    });
    if (steps.length === 0) {
      throw new ConflictException(
        'A job safety analysis with at least one step is required',
      );
    }

    if (GAS_REQUIRED_TYPES.includes(permit.permit_type)) {
      const latest = await this.gasTests.findOne({
        where: { organization_id: permit.organization_id, permit_id: permit.id },
        order: { measured_at: 'DESC' },
      });
      if (!latest || !latest.passed) {
        throw new ConflictException(
          'A passing atmospheric reading is required for confined-space work',
        );
      }
      if (!gasTestFresh(latest.measured_at, GAS_STALE_MINUTES, now)) {
        throw new ConflictException(
          `The latest atmospheric reading is older than ${GAS_STALE_MINUTES} minutes`,
        );
      }
    }

    const validity = permitValidity(permit.valid_from, permit.valid_to, now);
    if (validity.status === 'expired' || validity.status === 'invalid') {
      throw new ConflictException('The permit validity window has expired');
    }
    if (validity.status === 'not_started') {
      throw new ConflictException('The permit validity window has not started');
    }
  }

  // ------------------------------------------------------------------
  // Permits
  // ------------------------------------------------------------------

  async createPermit(actor: PtwActor, body: LooseBody): Promise<PtwPermit> {
    requireFields(body, ['title'], 'permit');
    const permitType = requireEnum(
      body.permit_type,
      'permit_type',
      PTW_PERMIT_TYPES,
    );
    const riskLevel = requireEnum(
      body.risk_level ?? 'low',
      'risk_level',
      PTW_RISK_LEVELS,
    );
    const validFrom = optionalDate(body.valid_from, 'valid_from');
    const validTo = optionalDate(body.valid_to, 'valid_to');
    if (validFrom && validTo && validTo.getTime() < validFrom.getTime()) {
      throw new BadRequestException('valid_to must be on or after valid_from');
    }
    optionalUuid(body.requested_by, 'requested_by');

    const permit = this.permits.create({
      organization_id: actor.organization_id,
      permit_number: await this.nextPermitNumber(actor.organization_id),
      permit_type: permitType,
      risk_level: riskLevel,
      title: requireString(body.title, 'title', { min: 2, max: 240 })!,
      work_order_ref: requireString(body.work_order_ref, 'work_order_ref', {
        max: 80,
      }),
      work_location: requireString(body.work_location, 'work_location', {
        max: 200,
      }),
      work_area: requireString(body.work_area, 'work_area', { max: 120 }),
      contractor_company: requireString(
        body.contractor_company,
        'contractor_company',
        { max: 200 },
      ),
      contractor_contact: requireString(
        body.contractor_contact,
        'contractor_contact',
        { max: 120 },
      ),
      crew_size: requireNumber(body.crew_size, 'crew_size', {
        min: 0,
        max: 500,
      }),
      fire_watch_required: requireBoolean(
        body.fire_watch_required ?? permitType === 'hot_work',
        permitType === 'hot_work',
      ),
      valid_from: validFrom ?? null,
      valid_to: validTo ?? null,
      suspension_reason: '',
      cancellation_reason: '',
      notes: requireString(body.notes, 'notes', { max: 4000 }),
      requested_by: (body.requested_by as string) ?? null,
      requested_by_name: requireString(
        body.requested_by_name,
        'requested_by_name',
        { max: 200 },
      ),
      status: 'draft',
      created_by: actor.id,
    });

    const saved = await this.permits.save(permit);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.permit.created',
      resource_type: 'ptw_permit',
      resource_id: saved.id,
      metadata: { permit_number: saved.permit_number, permit_type: permitType },
    });
    await this.emit(actor.organization_id, 'permit_to_work.permit.created', {
      permit_id: saved.id,
      permit_number: saved.permit_number,
      permit_type: permitType,
      risk_level: riskLevel,
    });
    return saved;
  }

  async listPermits(
    organizationId: string,
    filters: {
      status?: PtwPermitStatus;
      permitType?: PtwPermitType;
      riskLevel?: PtwRiskLevel;
      contractorCompany?: string;
    } = {},
  ): Promise<PtwPermit[]> {
    const qb = this.permits
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId })
      .orderBy('p.created_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.status) {
      qb.andWhere('p.status = :status', { status: filters.status });
    }
    if (filters.permitType) {
      qb.andWhere('p.permit_type = :permitType', {
        permitType: filters.permitType,
      });
    }
    if (filters.riskLevel) {
      qb.andWhere('p.risk_level = :riskLevel', { riskLevel: filters.riskLevel });
    }
    if (filters.contractorCompany) {
      qb.andWhere('p.contractor_company ILIKE :contractor', {
        contractor: `%${filters.contractorCompany}%`,
      });
    }
    return qb.getMany();
  }

  async getPermit(organizationId: string, permitId: string): Promise<PtwPermit> {
    return this.loadPermit(organizationId, permitId);
  }

  async updatePermit(
    actor: PtwActor,
    permitId: string,
    body: LooseBody,
  ): Promise<PtwPermit> {
    const permit = await this.loadPermit(actor.organization_id, permitId);
    if (permit.status !== 'draft' && permit.status !== 'pending_approval') {
      throw new ConflictException(
        'Only draft or pending-approval permits can be edited',
      );
    }
    if (body.title !== undefined) {
      requireString(body.title, 'title', { min: 2, max: 240 });
    }
    if (body.valid_from !== undefined || body.valid_to !== undefined) {
      const from = optionalDate(body.valid_from, 'valid_from') ?? permit.valid_from;
      const to = optionalDate(body.valid_to, 'valid_to') ?? permit.valid_to;
      if (from && to && to.getTime() < from.getTime()) {
        throw new BadRequestException('valid_to must be on or after valid_from');
      }
    }
    if (body.crew_size !== undefined) {
      requireNumber(body.crew_size, 'crew_size', { min: 0, max: 500 });
    }
    optionalUuid(body.requested_by, 'requested_by');
    optionalDate(body.valid_from, 'valid_from');
    optionalDate(body.valid_to, 'valid_to');

    const patch = pickDefined<PtwPermit>(body, [
      'title',
      'permit_type',
      'risk_level',
      'work_order_ref',
      'work_location',
      'work_area',
      'contractor_company',
      'contractor_contact',
      'crew_size',
      'fire_watch_required',
      'valid_from',
      'valid_to',
      'notes',
      'requested_by',
      'requested_by_name',
    ]);
    if (patch.permit_type) {
      requireEnum(patch.permit_type, 'permit_type', PTW_PERMIT_TYPES);
    }
    if (patch.risk_level) {
      requireEnum(patch.risk_level, 'risk_level', PTW_RISK_LEVELS);
    }
    Object.assign(permit, patch);
    const saved = await this.permits.save(permit);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.permit.updated',
      resource_type: 'ptw_permit',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.emit(actor.organization_id, 'permit_to_work.permit.updated', {
      permit_id: saved.id,
      permit_number: saved.permit_number,
      fields: Object.keys(patch),
    });
    return saved;
  }

  async requestApproval(
    actor: PtwActor,
    permitId: string,
  ): Promise<PtwPermit> {
    const permit = await this.loadPermit(actor.organization_id, permitId);
    this.ensureTransition(permit.status, 'pending_approval');
    const stepCount = await this.jsaSteps.count({
      where: { organization_id: actor.organization_id, permit_id: permitId },
    });
    if (stepCount === 0) {
      throw new ConflictException(
        'Add at least one job safety analysis step before requesting approval',
      );
    }
    permit.status = 'pending_approval';
    const saved = await this.permits.save(permit);

    // Materialise one pending decision row per required approver role so the
    // approval matrix is explicit rather than inferred.
    const roles = requiredApproverRoles(permit.risk_level);
    for (const role of roles as PtwApproverRole[]) {
      const existing = await this.approvals.findOne({
        where: {
          organization_id: actor.organization_id,
          permit_id: permitId,
          approver_role: role,
        },
      });
      if (!existing) {
        await this.approvals.save(
          this.approvals.create({
            organization_id: actor.organization_id,
            permit_id: permitId,
            approver_role: role,
            decision: 'pending',
            created_by: actor.id,
          }),
        );
      }
    }

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.permit.approval_requested',
      resource_type: 'ptw_permit',
      resource_id: saved.id,
      metadata: { required_roles: roles },
    });
    await this.emit(
      actor.organization_id,
      'permit_to_work.permit.approval_requested',
      { permit_id: saved.id, required_roles: roles },
    );
    return saved;
  }

  async activatePermit(
    actor: PtwActor,
    permitId: string,
  ): Promise<PtwPermit> {
    const permit = await this.loadPermit(actor.organization_id, permitId);
    if (permit.status !== 'pending_approval' && permit.status !== 'suspended') {
      throw new ConflictException(
        'Only pending-approval or suspended permits can be activated',
      );
    }
    const now = new Date();
    await this.assertActivatable(permit, now);

    permit.status = 'active';
    if (!permit.valid_from) permit.valid_from = now;
    if (!permit.valid_to) {
      const end = new Date(now.getTime() + 8 * 60 * 60 * 1000);
      permit.valid_to = end;
    }
    permit.activated_at = permit.activated_at ?? now;
    permit.resumed_at = now;
    permit.suspended_at = null;
    permit.expired_at = null;
    const saved = await this.permits.save(permit);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.permit.activated',
      resource_type: 'ptw_permit',
      resource_id: saved.id,
      metadata: { activated_at: now.toISOString() },
    });
    await this.emit(actor.organization_id, 'permit_to_work.permit.activated', {
      permit_id: saved.id,
      permit_number: saved.permit_number,
    });
    return saved;
  }

  /**
   * Resume a suspended permit. Resumption re-runs the full activation guard:
   * a permit paused mid-shift must still hold fresh atmospheric readings and a
   * still-open validity window before anyone goes back to work.
   */
  async resumePermit(
    actor: PtwActor,
    permitId: string,
    body: LooseBody = {},
  ): Promise<PtwPermit> {
    const permit = await this.loadPermit(actor.organization_id, permitId);
    this.ensureTransition(permit.status, 'active');
    const now = new Date();
    await this.assertActivatable(permit, now);

    permit.status = 'active';
    permit.resumed_at = now;
    permit.suspended_at = null;
    if (body.note !== undefined && body.note !== null) {
      requireString(body.note, 'note', { max: 1000 });
      permit.suspension_reason = `${permit.suspension_reason}\nresumed: ${body.note}`.trim();
    }
    const saved = await this.permits.save(permit);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.permit.resumed',
      resource_type: 'ptw_permit',
      resource_id: saved.id,
      metadata: { resumed_at: now.toISOString() },
    });
    await this.emit(actor.organization_id, 'permit_to_work.permit.resumed', {
      permit_id: saved.id,
      permit_number: saved.permit_number,
    });
    return saved;
  }

  async suspendPermit(
    actor: PtwActor,
    permitId: string,
    body: LooseBody,
  ): Promise<PtwPermit> {
    const permit = await this.loadPermit(actor.organization_id, permitId);
    this.ensureTransition(permit.status, 'suspended');
    const reason = requireString(body.reason, 'reason', {
      min: 3,
      max: 1000,
      required: true,
    })!;
    permit.status = 'suspended';
    permit.suspended_at = new Date();
    permit.suspension_reason = reason;
    const saved = await this.permits.save(permit);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.permit.suspended',
      resource_type: 'ptw_permit',
      resource_id: saved.id,
      metadata: { reason },
    });
    await this.emit(actor.organization_id, 'permit_to_work.permit.suspended', {
      permit_id: saved.id,
      reason,
    });
    return saved;
  }

  async cancelPermit(
    actor: PtwActor,
    permitId: string,
    body: LooseBody,
  ): Promise<PtwPermit> {
    const permit = await this.loadPermit(actor.organization_id, permitId);
    this.ensureTransition(permit.status, 'cancelled');
    const reason = requireString(body.reason, 'reason', {
      min: 3,
      max: 1000,
      required: true,
    })!;
    permit.status = 'cancelled';
    permit.cancelled_at = new Date();
    permit.cancellation_reason = reason;
    const saved = await this.permits.save(permit);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.permit.cancelled',
      resource_type: 'ptw_permit',
      resource_id: saved.id,
      metadata: { reason },
    });
    await this.emit(actor.organization_id, 'permit_to_work.permit.cancelled', {
      permit_id: saved.id,
      reason,
    });
    return saved;
  }

  async closePermit(
    actor: PtwActor,
    permitId: string,
    body: LooseBody,
  ): Promise<PtwCloseout> {
    const permit = await this.loadPermit(actor.organization_id, permitId);
    this.ensureTransition(permit.status, 'closed');
    requireFields(
      body,
      ['work_completed_at', 'isolations_removed_all', 'area_cleaned', 'equipment_restored'],
      'closeout',
    );
    const isolationsRemovedAll = requireBoolean(
      body.isolations_removed_all,
      false,
    );
    const areaCleaned = requireBoolean(body.area_cleaned, false);
    const equipmentRestored = requireBoolean(body.equipment_restored, false);
    if (!isolationsRemovedAll || !areaCleaned || !equipmentRestored) {
      throw new ConflictException(
        'All isolations must be removed, the area cleaned and equipment restored before closeout',
      );
    }

    const pendingIsolations = await this.isolations.count({
      where: {
        organization_id: actor.organization_id,
        permit_id: permitId,
        status: 'pending',
      },
    });
    const unverified = await this.isolations.count({
      where: {
        organization_id: actor.organization_id,
        permit_id: permitId,
        status: 'applied',
      },
    });
    if (pendingIsolations > 0 || unverified > 0) {
      throw new ConflictException(
        'Every isolation must be verified and removed before closeout',
      );
    }

    const workCompletedAt = requireDate(body.work_completed_at, 'work_completed_at');
    const entryAt = optionalDate(body.entry_at, 'entry_at') ?? permit.activated_at;
    const fireWatchMinutes =
      requireNumber(body.fire_watch_minutes, 'fire_watch_minutes', {
        min: 0,
        max: 10_000,
      }) ??
      (permit.fire_watch_required
        ? hotWorkFireWatchMinutes({
            work_started_at: permit.activated_at,
            work_completed_at: workCompletedAt,
            post_watch_minutes: 30,
          })
        : 0);
    const closedAt = new Date();
    const timeOnPermit = permit.activated_at
      ? Math.max(
          0,
          Math.round((closedAt.getTime() - permit.activated_at.getTime()) / 60000),
        )
      : 0;

    const closeout = await this.dataSource.transaction(async (manager) => {
      const existing = await manager.findOne(PtwCloseout, {
        where: { organization_id: actor.organization_id, permit_id: permitId },
      });
      const draft = existing ?? manager.create(PtwCloseout);
      draft.organization_id = actor.organization_id;
      draft.permit_id = permitId;
      draft.entry_at = entryAt ?? null;
      draft.work_completed_at = workCompletedAt;
      draft.isolations_removed_all = isolationsRemovedAll;
      draft.area_cleaned = areaCleaned;
      draft.equipment_restored = equipmentRestored;
      draft.fire_watch_minutes = fireWatchMinutes;
      draft.closed_by = actor.id;
      draft.closed_by_name = requireString(
        body.closed_by_name,
        'closed_by_name',
        { max: 200 },
      );
      draft.time_on_permit_minutes = timeOnPermit;
      draft.notes = requireString(body.notes, 'notes', { max: 4000 });
      draft.created_by = actor.id;
      const savedCloseout = await manager.save(PtwCloseout, draft);

      permit.status = 'closed';
      permit.closed_at = closedAt;
      await manager.save(PtwPermit, permit);
      return savedCloseout;
    });

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.permit.closed',
      resource_type: 'ptw_permit',
      resource_id: permitId,
      metadata: { time_on_permit_minutes: timeOnPermit },
    });
    await this.emit(actor.organization_id, 'permit_to_work.permit.closed', {
      permit_id: permitId,
      time_on_permit_minutes: timeOnPermit,
    });
    return closeout;
  }

  async getCloseout(
    organizationId: string,
    permitId: string,
  ): Promise<PtwCloseout> {
    const closeout = await this.loadCloseout(organizationId, permitId);
    if (!closeout) {
      throw new NotFoundException('Closeout not found');
    }
    return closeout;
  }

  /**
   * Sweep every active or suspended permit whose validity window has passed
   * into `expired`. Idempotent and bulk-safe.
   */
  async sweepExpired(actor: PtwActor): Promise<{ expired: number }> {
    const now = new Date();
    const candidates = await this.permits
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId: actor.organization_id })
      .andWhere('p.status IN (:...statuses)', {
        statuses: ['active', 'suspended'],
      })
      .andWhere('p.valid_to IS NOT NULL')
      .andWhere('p.valid_to < :now', { now })
      .take(MAX_ROWS)
      .getMany();

    let expired = 0;
    for (const permit of candidates) {
      permit.status = 'expired';
      permit.expired_at = now;
      await this.permits.save(permit);
      expired += 1;
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action: 'permit_to_work.permit.expired',
        resource_type: 'ptw_permit',
        resource_id: permit.id,
        metadata: { valid_to: permit.valid_to },
      });
      await this.emit(actor.organization_id, 'permit_to_work.permit.expired', {
        permit_id: permit.id,
        permit_number: permit.permit_number,
      });
    }
    return { expired };
  }

  // ------------------------------------------------------------------
  // Isolations (lock-out / tag-out)
  // ------------------------------------------------------------------

  async listIsolations(
    organizationId: string,
    permitId: string,
  ): Promise<PtwIsolation[]> {
    return this.isolations.find({
      where: { organization_id: organizationId, permit_id: permitId },
      order: { created_at: 'ASC' },
    });
  }

  async addIsolation(
    actor: PtwActor,
    permitId: string,
    body: LooseBody,
  ): Promise<PtwIsolation> {
    await this.loadPermit(actor.organization_id, permitId);
    requireFields(body, ['energy_type', 'isolation_point'], 'isolation');
    const energyType = requireEnum(
      body.energy_type,
      'energy_type',
      PTW_ENERGY_TYPES,
    );
    const isolation = this.isolations.create({
      organization_id: actor.organization_id,
      permit_id: permitId,
      energy_type: energyType,
      isolation_point: requireString(body.isolation_point, 'isolation_point', {
        min: 2,
        max: 200,
      })!,
      lock_number: requireString(body.lock_number, 'lock_number', { max: 80 }),
      tag_number: requireString(body.tag_number, 'tag_number', { max: 80 }),
      verification_method: requireString(
        body.verification_method,
        'verification_method',
        { max: 120 },
      ),
      status: 'pending',
      notes: requireString(body.notes, 'notes', { max: 2000 }),
      created_by: actor.id,
    });
    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(PtwIsolation, isolation);
      const permit = await manager.findOne(PtwPermit, {
        where: { organization_id: actor.organization_id, id: permitId },
      });
      if (permit) await this.refreshPermitSignals(permit, manager);
      return created;
    });
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.isolation.created',
      resource_type: 'ptw_isolation',
      resource_id: saved.id,
      metadata: { permit_id: permitId, energy_type: energyType },
    });
    await this.emit(actor.organization_id, 'permit_to_work.isolation.created', {
      permit_id: permitId,
      isolation_id: saved.id,
      energy_type: energyType,
    });
    return saved;
  }

  /**
   * Move one isolation through pending → applied → verified → removed. Each
   * transition stamps the acting user and refreshes the permit counters.
   */
  async transitionIsolation(
    actor: PtwActor,
    isolationId: string,
    body: LooseBody,
  ): Promise<PtwIsolation> {
    const isolation = await this.loadIsolation(actor.organization_id, isolationId);
    const next = requireEnum(
      body.status,
      'status',
      PTW_ISOLATION_STATUSES,
    );
    const allowed = ISOLATION_TRANSITIONS[isolation.status] || [];
    if (!allowed.includes(next)) {
      throw new BadRequestException(
        `Cannot move an isolation from ${isolation.status} to ${next}`,
      );
    }
    if (next === 'verified' && !isolation.verification_method?.trim()) {
      throw new BadRequestException(
        'A verification method is required before an isolation can be verified',
      );
    }
    const now = new Date();
    isolation.status = next;
    if (next === 'applied') {
      isolation.applied_by = actor.id;
      isolation.applied_by_name =
        requireString(body.actor_name, 'actor_name', { max: 200 }) ??
        isolation.applied_by_name;
      isolation.applied_at = now;
    } else if (next === 'verified') {
      isolation.verified_by = actor.id;
      isolation.verified_by_name =
        requireString(body.actor_name, 'actor_name', { max: 200 }) ??
        isolation.verified_by_name;
      isolation.verified_at = now;
    } else if (next === 'removed') {
      isolation.removed_by = actor.id;
      isolation.removed_by_name =
        requireString(body.actor_name, 'actor_name', { max: 200 }) ??
        isolation.removed_by_name;
      isolation.removed_at = now;
    }
    const saved = await this.dataSource.transaction(async (manager) => {
      const updated = await manager.save(PtwIsolation, isolation);
      const permit = await manager.findOne(PtwPermit, {
        where: {
          organization_id: actor.organization_id,
          id: isolation.permit_id,
        },
      });
      if (permit) await this.refreshPermitSignals(permit, manager);
      return updated;
    });
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.isolation.transitioned',
      resource_type: 'ptw_isolation',
      resource_id: saved.id,
      metadata: { to: next, permit_id: isolation.permit_id },
    });
    await this.emit(actor.organization_id, 'permit_to_work.isolation.transitioned', {
      permit_id: isolation.permit_id,
      isolation_id: saved.id,
      to: next,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // Gas tests
  // ------------------------------------------------------------------

  async listGasTests(
    organizationId: string,
    permitId: string,
  ): Promise<PtwGasTest[]> {
    return this.gasTests.find({
      where: { organization_id: organizationId, permit_id: permitId },
      order: { measured_at: 'DESC' },
      take: MAX_ROWS,
    });
  }

  async addGasTest(
    actor: PtwActor,
    permitId: string,
    body: LooseBody,
  ): Promise<PtwGasTest> {
    await this.loadPermit(actor.organization_id, permitId);
    requireFields(
      body,
      ['gas_type', 'reading', 'threshold_min', 'threshold_max'],
      'gas test',
    );
    const gasType = requireEnum(body.gas_type, 'gas_type', PTW_GAS_TYPES);
    const reading = requireNumber(body.reading, 'reading', { required: true })!;
    const thresholdMin = requireNumber(
      body.threshold_min,
      'threshold_min',
      { required: true },
    )!;
    const thresholdMax = requireNumber(
      body.threshold_max,
      'threshold_max',
      { required: true },
    )!;
    if (thresholdMax < thresholdMin) {
      throw new BadRequestException('threshold_max must be >= threshold_min');
    }
    const gasTest = this.gasTests.create({
      organization_id: actor.organization_id,
      permit_id: permitId,
      gas_type: gasType,
      reading,
      units: requireString(body.units, 'units', { max: 20 }) ?? '%',
      measured_at: optionalDate(body.measured_at, 'measured_at') ?? new Date(),
      tester_id: actor.id,
      tester_name: requireString(body.tester_name, 'tester_name', { max: 200 }),
      threshold_min: thresholdMin,
      threshold_max: thresholdMax,
      passed: reading >= thresholdMin && reading <= thresholdMax,
      notes: requireString(body.notes, 'notes', { max: 2000 }),
      created_by: actor.id,
    });
    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(PtwGasTest, gasTest);
      const permit = await manager.findOne(PtwPermit, {
        where: { organization_id: actor.organization_id, id: permitId },
      });
      if (permit) await this.refreshPermitSignals(permit, manager);
      return created;
    });
    if (!saved.passed) {
      await this.emit(actor.organization_id, 'permit_to_work.gas_test.failed', {
        permit_id: permitId,
        gas_type: gasType,
        reading,
        threshold_min: thresholdMin,
        threshold_max: thresholdMax,
      });
    }
    const permit = await this.loadPermit(actor.organization_id, permitId);
    await this.refreshPermitSignals(permit);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.gas_test.created',
      resource_type: 'ptw_gas_test',
      resource_id: saved.id,
      metadata: { permit_id: permitId, gas_type: gasType, passed: saved.passed },
    });
    await this.emit(actor.organization_id, 'permit_to_work.gas_test.created', {
      permit_id: permitId,
      gas_type: gasType,
      passed: saved.passed,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // JSA steps
  // ------------------------------------------------------------------

  async listJsaSteps(
    organizationId: string,
    permitId: string,
  ): Promise<PtwJsaStep[]> {
    return this.jsaSteps.find({
      where: { organization_id: organizationId, permit_id: permitId },
      order: { step_number: 'ASC' },
    });
  }

  async addJsaStep(
    actor: PtwActor,
    permitId: string,
    body: LooseBody,
  ): Promise<PtwJsaStep> {
    await this.loadPermit(actor.organization_id, permitId);
    requireFields(body, ['task', 'severity', 'likelihood'], 'jsa step');
    const severity = requireNumber(body.severity, 'severity', {
      min: 1,
      max: 5,
      required: true,
    })!;
    const likelihood = requireNumber(body.likelihood, 'likelihood', {
      min: 1,
      max: 5,
      required: true,
    })!;
    const residualSeverity =
      requireNumber(body.residual_severity, 'residual_severity', {
        min: 1,
        max: 5,
      }) ?? severity;
    const residualLikelihood =
      requireNumber(body.residual_likelihood, 'residual_likelihood', {
        min: 1,
        max: 5,
      }) ?? likelihood;

    const existingCount = await this.jsaSteps.count({
      where: { organization_id: actor.organization_id, permit_id: permitId },
    });

    const step = this.jsaSteps.create({
      organization_id: actor.organization_id,
      permit_id: permitId,
      step_number:
        parseBoundedInt(body.step_number, existingCount + 1, 1, 200),
      task: requireString(body.task, 'task', { min: 2, max: 240 })!,
      hazard: requireString(body.hazard, 'hazard', { max: 1000 }),
      severity,
      likelihood,
      risk_rating: riskRating(severity, likelihood),
      controls: requireString(body.controls, 'controls', { max: 2000 }),
      residual_severity: residualSeverity,
      residual_likelihood: residualLikelihood,
      residual_rating: riskRating(residualSeverity, residualLikelihood),
      created_by: actor.id,
    });
    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(PtwJsaStep, step);
      const permit = await manager.findOne(PtwPermit, {
        where: { organization_id: actor.organization_id, id: permitId },
      });
      if (permit) await this.refreshPermitSignals(permit, manager);
      return created;
    });
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.jsa_step.created',
      resource_type: 'ptw_jsa_step',
      resource_id: saved.id,
      metadata: {
        permit_id: permitId,
        risk_rating: saved.risk_rating,
        residual_rating: saved.residual_rating,
      },
    });
    await this.emit(actor.organization_id, 'permit_to_work.jsa_step.created', {
      permit_id: permitId,
      step_id: saved.id,
      residual_rating: saved.residual_rating,
    });
    return saved;
  }

  async updateJsaStep(
    actor: PtwActor,
    stepId: string,
    body: LooseBody,
  ): Promise<PtwJsaStep> {
    const step = await this.jsaSteps.findOne({
      where: { organization_id: actor.organization_id, id: stepId },
    });
    if (!step) {
      throw new NotFoundException('JSA step not found');
    }
    const patch = pickDefined<PtwJsaStep>(body, [
      'task',
      'hazard',
      'severity',
      'likelihood',
      'controls',
      'residual_severity',
      'residual_likelihood',
      'step_number',
    ]);
    if (patch.severity !== undefined) {
      requireNumber(patch.severity, 'severity', { min: 1, max: 5 });
    }
    if (patch.likelihood !== undefined) {
      requireNumber(patch.likelihood, 'likelihood', { min: 1, max: 5 });
    }
    if (patch.residual_severity !== undefined) {
      requireNumber(patch.residual_severity, 'residual_severity', {
        min: 1,
        max: 5,
      });
    }
    if (patch.residual_likelihood !== undefined) {
      requireNumber(patch.residual_likelihood, 'residual_likelihood', {
        min: 1,
        max: 5,
      });
    }
    Object.assign(step, patch);
    const risk = residualRisk(step);
    step.severity = risk.severity;
    step.likelihood = risk.likelihood;
    step.risk_rating = risk.score;
    step.residual_severity = risk.residual_severity;
    step.residual_likelihood = risk.residual_likelihood;
    step.residual_rating = risk.residual_score;
    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(PtwJsaStep, step);
      const permit = await manager.findOne(PtwPermit, {
        where: { organization_id: actor.organization_id, id: step.permit_id },
      });
      if (permit) await this.refreshPermitSignals(permit, manager);
      return created;
    });
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.jsa_step.updated',
      resource_type: 'ptw_jsa_step',
      resource_id: saved.id,
      metadata: { residual_rating: saved.residual_rating },
    });
    await this.emit(actor.organization_id, 'permit_to_work.jsa_step.updated', {
      permit_id: step.permit_id,
      step_id: saved.id,
      residual_rating: saved.residual_rating,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // Approvals
  // ------------------------------------------------------------------

  async listApprovals(
    organizationId: string,
    permitId: string,
  ): Promise<PtwApproval[]> {
    return this.approvals.find({
      where: { organization_id: organizationId, permit_id: permitId },
      order: { approver_role: 'ASC' },
    });
  }

  async decideApproval(
    actor: PtwActor,
    permitId: string,
    approverRole: PtwApproverRole,
    body: LooseBody,
  ): Promise<PtwApproval> {
    await this.loadPermit(actor.organization_id, permitId);
    requireEnum(approverRole, 'approver_role', PTW_APPROVER_ROLES);
    const decision = requireEnum(
      body.decision,
      'decision',
      PTW_APPROVAL_DECISIONS,
    );
    if (decision === 'pending') {
      throw new BadRequestException('decision must be approved or rejected');
    }
    const approval = await this.approvals.findOne({
      where: {
        organization_id: actor.organization_id,
        permit_id: permitId,
        approver_role: approverRole,
      },
    });
    if (!approval) {
      throw new NotFoundException(
        `No approval row exists for role ${approverRole} on this permit`,
      );
    }
    if (approval.decision === decision) {
      return approval;
    }
    approval.decision = decision as PtwApprovalDecision;
    approval.approver_id = actor.id;
    approval.approver_name =
      requireString(body.approver_name, 'approver_name', { max: 200 }) ??
      approval.approver_name;
    approval.comments = requireString(body.comments, 'comments', { max: 2000 });
    approval.decided_at = new Date();
    const saved = await this.approvals.save(approval);

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'permit_to_work.approval.decided',
      resource_type: 'ptw_approval',
      resource_id: saved.id,
      metadata: { permit_id: permitId, approver_role: approverRole, decision },
    });
    await this.emit(actor.organization_id, 'permit_to_work.approval.decided', {
      permit_id: permitId,
      approver_role: approverRole,
      decision,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // Analytics
  // ------------------------------------------------------------------

  async summary(organizationId: string): Promise<Record<string, unknown>> {
    const permits = await this.permits.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
      order: { created_at: 'DESC' },
    });
    const now = new Date();

    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    const byRisk: Record<string, number> = {};
    for (const permit of permits) {
      byStatus[permit.status] = (byStatus[permit.status] ?? 0) + 1;
      byType[permit.permit_type] = (byType[permit.permit_type] ?? 0) + 1;
      byRisk[permit.risk_level] = (byRisk[permit.risk_level] ?? 0) + 1;
    }

    const activeOrSuspended = permits.filter(
      (permit) => permit.status === 'active' || permit.status === 'suspended',
    );
    const expiring24h = activeOrSuspended.filter((permit) => {
      const validity = permitValidity(permit.valid_from, permit.valid_to, now);
      return (
        validity.status === 'valid' &&
        validity.minutes_remaining <= 24 * 60 &&
        validity.minutes_remaining >= 0
      );
    });
    const alreadyExpired = permits.filter((permit) => {
      const validity = permitValidity(permit.valid_from, permit.valid_to, now);
      return (
        validity.expired &&
        (permit.status === 'active' || permit.status === 'suspended')
      );
    });

    const openIsolations = await this.isolations.count({
      where: { organization_id: organizationId, status: 'pending' },
    });
    const gasTests = await this.gasTests.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
      order: { measured_at: 'DESC' },
    });
    const failedGas = gasTests.filter((test) => !test.passed).length;
    const staleGas = gasTests.filter(
      (test) => !gasTestFresh(test.measured_at, GAS_STALE_MINUTES, now),
    ).length;

    const steps = await this.jsaSteps.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const exposure = jsaExposure(steps);

    const approvals = await this.approvals.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const pendingApprovals = approvals.filter(
      (approval) => approval.decision === 'pending',
    ).length;

    const compliance = ptwComplianceScore(permits);

    return {
      totals: {
        permits: permits.length,
        active: byStatus.active ?? 0,
        suspended: byStatus.suspended ?? 0,
        closed: byStatus.closed ?? 0,
        cancelled: byStatus.cancelled ?? 0,
        expired: byStatus.expired ?? 0,
      },
      by_status: byStatus,
      by_type: byType,
      by_risk: byRisk,
      expiring_within_24h: expiring24h.length,
      overdue_for_expiry: alreadyExpired.length,
      overdue_closeouts: alreadyExpired.length,
      open_isolation_points: openIsolations,
      failed_gas_tests: failedGas,
      stale_gas_tests: staleGas,
      pending_approvals: pendingApprovals,
      jsa_exposure: exposure,
      compliance_score: compliance,
    };
  }

  /** Confinement delay statistics for confined-space permits. */
  async confinementDelayStats(
    organizationId: string,
  ): Promise<Record<string, unknown>> {
    const permits = await this.permits.find({
      where: { organization_id: organizationId, permit_type: 'confined_space' },
      take: MAX_ROWS,
    });
    const closeouts = await this.closeouts.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const closeoutByPermit = new Map(
      closeouts.map((closeout) => [closeout.permit_id, closeout]),
    );
    const delays = permits.map((permit) =>
      confinementEntryDelayMinutes({
        permit_activated_at: permit.activated_at,
        entry_at: closeoutByPermit.get(permit.id)?.entry_at ?? null,
      }),
    );
    const entered = delays.filter((delay) => delay > 0);
    return {
      permits: permits.length,
      permits_with_entry: entered.length,
      average_entry_delay_minutes:
        entered.length > 0
          ? Math.round(
              (entered.reduce((sum, value) => sum + value, 0) / entered.length) *
                100,
            ) / 100
          : 0,
      max_entry_delay_minutes: entered.length > 0 ? Math.max(...entered) : 0,
    };
  }

  /** Fire-watch minutes served across hot-work permits. */
  async fireWatchStats(organizationId: string): Promise<Record<string, unknown>> {
    const permits = await this.permits.find({
      where: { organization_id: organizationId, permit_type: 'hot_work' },
      take: MAX_ROWS,
    });
    const closeouts = await this.closeouts.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const byPermit = new Map(
      closeouts.map((closeout) => [closeout.permit_id, closeout]),
    );
    let total = 0;
    let over30 = 0;
    for (const permit of permits) {
      const closeout = byPermit.get(permit.id);
      const minutes =
        closeout?.fire_watch_minutes ??
        hotWorkFireWatchMinutes({
          work_started_at: permit.activated_at,
          work_completed_at: permit.closed_at,
          post_watch_minutes: 30,
        });
      total += minutes;
      if (minutes > 30) over30 += 1;
    }
    return {
      hot_work_permits: permits.length,
      total_fire_watch_minutes: Math.round(total * 100) / 100,
      permits_with_extended_watch: over30,
    };
  }

  async compliance(organizationId: string): Promise<Record<string, unknown>> {
    const permits = await this.permits.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
      order: { created_at: 'DESC' },
    });
    return { ...ptwComplianceScore(permits) };
  }

  /** Per-band JSA hazard distribution for the safety dashboard. */
  async riskProfile(organizationId: string): Promise<Record<string, unknown>> {
    const steps = await this.jsaSteps.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const exposure = jsaExposure(steps);
    const permits = await this.permits.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const worstPermits = permits
      .map((permit) => ({
        permit_id: permit.id,
        permit_number: permit.permit_number,
        max_residual_rating: permit.jsa_max_residual_rating,
        band: riskBand(permit.jsa_max_residual_rating),
      }))
      .sort((a, b) => b.max_residual_rating - a.max_residual_rating)
      .slice(0, 10);
    return { exposure, worst_permits: worstPermits };
  }
}