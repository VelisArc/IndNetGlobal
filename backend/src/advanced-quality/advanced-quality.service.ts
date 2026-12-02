import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between, IsNull, Not } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import * as math from 'mathjs';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

import {
  FMEAAnalysis,
  FMEAType,
  FMEAStatus,
  FMEAFunction,
  FMEAFailureMode,
  SeverityClassification,
  OccurrenceClassification,
  DetectionClassification,
  APQPProject,
  APQPPhase,
  APQPStatus,
  PPAPSubmission,
  PPAPLevel,
  PPAPStatus,
  ControlPlan,
  ControlPlanType,
  MSAStudy,
  MSAStudyType,
  ProcessCapabilityStudy,
  CapabilityIndexType,
  AdvancedQualityKPI,
} from './entities/advanced-quality.entity';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';

@Injectable()
export class AdvancedQualityService {
  private readonly logger = new Logger(AdvancedQualityService.name);

  constructor(
    @InjectRepository(FMEAAnalysis)
    private readonly fmeaRepo: Repository<FMEAAnalysis>,
    @InjectRepository(FMEAFunction)
    private readonly fmeaFunctionRepo: Repository<FMEAFunction>,
    @InjectRepository(FMEAFailureMode)
    private readonly fmeaFailureModeRepo: Repository<FMEAFailureMode>,
    @InjectRepository(APQPProject)
    private readonly apqpRepo: Repository<APQPProject>,
    @InjectRepository(PPAPSubmission)
    private readonly ppapRepo: Repository<PPAPSubmission>,
    @InjectRepository(ControlPlan)
    private readonly controlPlanRepo: Repository<ControlPlan>,
    @InjectRepository(MSAStudy)
    private readonly msaRepo: Repository<MSAStudy>,
    @InjectRepository(ProcessCapabilityStudy)
    private readonly capabilityRepo: Repository<ProcessCapabilityStudy>,
    @InjectRepository(AdvancedQualityKPI)
    private readonly kpiRepo: Repository<AdvancedQualityKPI>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== FMEA ====================

  async createFMEA(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      version: string;
      description?: string;
      type: FMEAType;
      productId?: string;
      supplierId?: string;
      scope?: FMEAAnalysis['scope'];
      team: FMEAAnalysis['team'];
      header?: FMEAAnalysis['header'];
    },
  ): Promise<FMEAAnalysis> {
    await this.validateOrgAccess(userId, organizationId);

    const fmea = this.fmeaRepo.create({
      organization_id: organizationId,
      name: data.name,
      version: data.version,
      description: data.description,
      type: data.type,
      product_id: data.productId,
      supplier_id: data.supplierId,
      scope: data.scope,
      team: data.team,
      header: data.header,
      status: FMEAStatus.DRAFT,
      created_by_id: userId,
    });

    const saved = await this.fmeaRepo.save(fmea);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'fmea_created',
      resource_type: 'fmea_analysis',
      resource_id: saved.id,
      metadata: { name: data.name, type: data.type },
    });

    this.eventEmitter.emit('fmea.created', { fmea: saved, organizationId });
    return saved;
  }

  async addFunction(
    organizationId: string,
    userId: string,
    fmeaId: string,
    data: {
      function_number: string;
      functionName: string;
      functionDescription?: string;
      requirements?: string;
      characteristics?: FMEAFunction['characteristics'];
      parentFunctionId?: string;
    },
  ): Promise<FMEAFunction> {
    const fmea = await this.getFMEAById(organizationId, fmeaId);

    const maxOrder = await this.fmeaFunctionRepo
      .createQueryBuilder('fn')
      .where('fn.fmea_id = :fmeaId', { fmeaId })
      .select('MAX(fn.sort_order)', 'maxOrder')
      .getRawOne();

    const func = this.fmeaFunctionRepo.create({
      organization_id: organizationId,
      fmea_id: fmeaId,
      function_number: data.function_number,
      function_name: data.functionName,
      function_description: data.functionDescription,
      requirements: data.requirements,
      characteristics: data.characteristics,
      sort_order: (maxOrder?.maxOrder || 0) + 1,
      parent_function_id: data.parentFunctionId,
    });

    const saved = await this.fmeaFunctionRepo.save(func);

    // Update FMEA totals
    await this.updateFMETotals(organizationId, fmeaId);

    return saved;
  }

  async addFailureMode(
    organizationId: string,
    userId: string,
    fmeaId: string,
    function_id: string,
    data: {
      failure_mode_number: string;
      failureModeName: string;
      failureModeDescription: string;
      failureEffectLocal?: string;
      failureEffectNextLevel?: string;
      failureEffectEndUser?: string;
      severity: SeverityClassification;
      severityJustification?: string;
      failureCause?: string;
      occurrence: OccurrenceClassification;
      occurrenceJustification?: string;
      currentPreventionControls?: string;
      currentDetectionControls?: string;
      detection: DetectionClassification;
      detectionJustification?: string;
      isCritical?: boolean;
      isKeyCharacteristic?: boolean;
      recommendedActions?: FMEAFailureMode['recommended_actions'];
    },
  ): Promise<FMEAFailureMode> {
    const fmea = await this.getFMEAById(organizationId, fmeaId);
    const func = await this.fmeaFunctionRepo.findOne({
      where: { id: function_id, fmea_id: fmeaId, organization_id: organizationId },
    });
    if (!func) throw new NotFoundException('Function not found in this FMEA');

    const rpn = data.severity * data.occurrence * data.detection;

    // Calculate Action Priority (AIAG-VDA)
    let ap = 0;
    if (data.severity >= 9) ap = 1;
    else if (data.severity >= 7 && data.occurrence >= 4) ap = 2;
    else if (data.severity >= 5 && data.occurrence >= 6) ap = 3;
    else ap = 4;

    const maxOrder = await this.fmeaFailureModeRepo
      .createQueryBuilder('fm')
      .where('fm.fmea_id = :fmeaId', { fmeaId })
      .select('MAX(fm.sort_order)', 'maxOrder')
      .getRawOne();

    const fm = this.fmeaFailureModeRepo.create({
      organization_id: organizationId,
      fmea_id: fmeaId,
      function_id: function_id,
      failure_mode_number: data.failure_mode_number,
      failure_mode_name: data.failureModeName,
      failure_mode_description: data.failureModeDescription,
      failure_effect_local: data.failureEffectLocal,
      failure_effect_next_level: data.failureEffectNextLevel,
      failure_effect_end_user: data.failureEffectEndUser,
      severity: data.severity,
      severity_justification: data.severityJustification,
      failure_cause: data.failureCause,
      occurrence: data.occurrence,
      occurrence_justification: data.occurrenceJustification,
      current_prevention_controls: data.currentPreventionControls,
      current_detection_controls: data.currentDetectionControls,
      detection: data.detection,
      detection_justification: data.detectionJustification,
      rpn,
      ap,
      is_critical: data.isCritical || false,
      is_key_characteristic: data.isKeyCharacteristic || false,
      recommended_actions: data.recommendedActions || [],
      sort_order: (maxOrder?.maxOrder || 0) + 1,
    });

    const saved = await this.fmeaFailureModeRepo.save(fm);

    await this.updateFMETotals(organizationId, fmeaId);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'fmea_failure_mode_added',
      resource_type: 'fmea_failure_mode',
      resource_id: saved.id,
      metadata: { fmea_id: fmeaId, function_id: function_id, rpn, ap },
    });

    return saved;
  }

  async updateFailureModeAction(
    organizationId: string,
    userId: string,
    failureModeId: string,
    actionId: string,
    data: {
      status?: 'open' | 'in_progress' | 'completed' | 'cancelled';
      severityAfter?: SeverityClassification;
      occurrenceAfter?: OccurrenceClassification;
      detectionAfter?: DetectionClassification;
      completionDate?: Date;
      verificationMethod?: string;
      evidence?: string[];
    },
  ): Promise<FMEAFailureMode> {
    const fm = await this.fmeaFailureModeRepo.findOne({
      where: { id: failureModeId, organization_id: organizationId },
    });
    if (!fm) throw new NotFoundException('Failure mode not found');

    const action = fm.recommended_actions?.find((a) => a.action_id === actionId);
    if (!action) throw new NotFoundException('Action not found');

    if (data.status) action.status = data.status;
    if (data.severityAfter) action.severity_after = data.severityAfter;
    if (data.occurrenceAfter) action.occurrence_after = data.occurrenceAfter;
    if (data.detectionAfter) action.detection_after = data.detectionAfter;
    if (data.completionDate) action.completion_date = data.completionDate;
    if (data.verificationMethod) action.verification_method = data.verificationMethod;
    if (data.evidence) action.evidence = data.evidence;

    // Calculate post-action RPN/AP
    if (data.severityAfter || data.occurrenceAfter || data.detectionAfter) {
      const s = data.severityAfter || fm.severity;
      const o = data.occurrenceAfter || fm.occurrence;
      const d = data.detectionAfter || fm.detection;
      action.rpn_after = s * o * d;

      if (s >= 9) action.ap_after = 1;
      else if (s >= 7 && o >= 4) action.ap_after = 2;
      else if (s >= 5 && o >= 6) action.ap_after = 3;
      else action.ap_after = 4;
    }

    const saved = await this.fmeaFailureModeRepo.save(fm);
    await this.updateFMETotals(organizationId, fm.fmea_id);

    return saved;
  }

  async completeFailureModeAction(
    organizationId: string,
    userId: string,
    failureModeId: string,
    actionId: string,
    data: {
      implemented: boolean;
      implementationDate?: Date;
      severityNew?: SeverityClassification;
      occurrenceNew?: OccurrenceClassification;
      detectionNew?: DetectionClassification;
      verificationEvidence?: string[];
    },
  ): Promise<FMEAFailureMode> {
    const fm = await this.fmeaFailureModeRepo.findOne({
      where: { id: failureModeId, organization_id: organizationId },
    });
    if (!fm) throw new NotFoundException('Failure mode not found');

    const action = fm.recommended_actions?.find((a) => a.action_id === actionId);
    if (!action) throw new NotFoundException('Action not found');

    const result = {
      action_id: actionId,
      implemented: data.implemented,
      implementation_date: data.implementationDate || new Date(),
      severity_new: data.severityNew,
      occurrence_new: data.occurrenceNew,
      detection_new: data.detectionNew,
      rpn_new: data.severityNew && data.occurrenceNew && data.detectionNew
        ? data.severityNew * data.occurrenceNew * data.detectionNew
        : undefined,
      ap_new: data.severityNew && data.occurrenceNew
        ? (data.severityNew >= 9 ? 1 : data.severityNew >= 7 && data.occurrenceNew >= 4 ? 2 : data.severityNew >= 5 && data.occurrenceNew >= 6 ? 3 : 4)
        : undefined,
      verification_evidence: data.verificationEvidence,
    };

    fm.action_results = [...(fm.action_results || []), result];

    // Update current ratings if action implemented
    if (data.implemented) {
      if (data.severityNew) fm.severity = data.severityNew;
      if (data.occurrenceNew) fm.occurrence = data.occurrenceNew;
      if (data.detectionNew) fm.detection = data.detectionNew;
      fm.rpn = fm.severity * fm.occurrence * fm.detection;
      if (fm.severity >= 9) fm.ap = 1;
      else if (fm.severity >= 7 && fm.occurrence >= 4) fm.ap = 2;
      else if (fm.severity >= 5 && fm.occurrence >= 6) fm.ap = 3;
      else fm.ap = 4;
    }

    const saved = await this.fmeaFailureModeRepo.save(fm);
    await this.updateFMETotals(organizationId, fm.fmea_id);

    return saved;
  }

  private async updateFMETotals(organizationId: string, fmea_id: string): Promise<void> {
    const [funcCount, fmCount, highRpnCount, actionsOpen, actionsCompleted] = await Promise.all([
      this.fmeaFunctionRepo.count({ where: { fmea_id: fmea_id, organization_id: organizationId } }),
      this.fmeaFailureModeRepo.count({ where: { fmea_id: fmea_id, organization_id: organizationId } }),
      this.fmeaFailureModeRepo
        .createQueryBuilder('fm')
        .where('fm.fmea_id = :fmea_id', { fmea_id })
        .andWhere('fm.organization_id = :orgId', { org_id: organizationId })
        .andWhere('fm.rpn > 100') // Typical threshold
        .getCount(),
      this.fmeaFailureModeRepo
        .createQueryBuilder('fm')
        .where('fm.fmea_id = :fmea_id', { fmea_id })
        .andWhere('fm.organization_id = :orgId', { org_id: organizationId })
        .andWhere('EXISTS (SELECT 1 FROM jsonb_array_elements(fm.recommended_actions) ra WHERE ra->>\'status\' IN (\'open\', \'in_progress\'))')
        .getCount(),
      this.fmeaFailureModeRepo
        .createQueryBuilder('fm')
        .where('fm.fmea_id = :fmea_id', { fmea_id })
        .andWhere('fm.organization_id = :orgId', { org_id: organizationId })
        .andWhere('EXISTS (SELECT 1 FROM jsonb_array_elements(fm.recommended_actions) ra WHERE ra->>\'status\' = \'completed\')')
        .getCount(),
    ]);

    await this.fmeaRepo.update(
      { id: fmea_id, organization_id: organizationId },
      {
        total_functions: funcCount,
        total_failure_modes: fmCount,
        high_rpn_count: highRpnCount,
        actions_open: actionsOpen,
        actions_completed: actionsCompleted,
      },
    );
  }

  async getFMEAById(organizationId: string, fmea_id: string): Promise<FMEAAnalysis> {
    const fmea = await this.fmeaRepo.findOne({
      where: { id: fmea_id, organization_id: organizationId },
      relations: ['product', 'supplier', 'createdBy', 'approvedBy'],
    });
    if (!fmea) throw new NotFoundException('FMEA not found');
    return fmea;
  }

  async getFMEAs(
    organizationId: string,
    filters?: { type?: FMEAType; status?: FMEAStatus; productId?: string; supplierId?: string },
  ): Promise<FMEAAnalysis[]> {
    const qb = this.fmeaRepo
      .createQueryBuilder('f')
      .leftJoinAndSelect('f.product', 'product')
      .leftJoinAndSelect('f.supplier', 'supplier')
      .leftJoinAndSelect('f.createdBy', 'creator')
      .where('f.organization_id = :orgId', { org_id: organizationId });

    if (filters?.type) qb.andWhere('f.type = :type', { type: filters.type });
    if (filters?.status) qb.andWhere('f.status = :status', { status: filters.status });
    if (filters?.productId) qb.andWhere('f.product_id = :productId', { product_id: filters.productId });
    if (filters?.supplierId) qb.andWhere('f.supplier_id = :supplierId', { supplier_id: filters.supplierId });

    return qb.orderBy('f.created_at', 'DESC').getMany();
  }

  async getFMEAFunctions(organizationId: string, fmea_id: string): Promise<FMEAFunction[]> {
    return this.fmeaFunctionRepo.find({
      where: { fmea_id: fmea_id, organization_id: organizationId },
      order: { sort_order: 'ASC' },
    });
  }

  async getFMEAFailureModes(
    organizationId: string,
    fmeaId: string,
    filters?: { functionId?: string; isCritical?: boolean; minRPN?: number },
  ): Promise<FMEAFailureMode[]> {
    const qb = this.fmeaFailureModeRepo
      .createQueryBuilder('fm')
      .where('fm.fmea_id = :fmeaId', { fmeaId })
      .andWhere('fm.organization_id = :orgId', { org_id: organizationId });

    if (filters?.functionId) qb.andWhere('fm.function_id = :functionId', { function_id: filters.functionId });
    if (filters?.isCritical !== undefined) qb.andWhere('fm.is_critical = :isCritical', { is_critical: filters.isCritical });
    if (filters?.minRPN) qb.andWhere('fm.rpn >= :minRPN', { minRPN: filters.minRPN });

    return qb.orderBy('fm.sort_order', 'ASC').getMany();
  }

  async updateFMEAStatus(
    organizationId: string,
    userId: string,
    fmeaId: string,
    status: FMEAStatus,
  ): Promise<FMEAAnalysis> {
    const fmea = await this.getFMEAById(organizationId, fmeaId);
    const oldStatus = fmea.status;
    fmea.status = status;

    if (status === FMEAStatus.APPROVED || status === FMEAStatus.RELEASED) {
      fmea.approved_by_id = userId;
      fmea.approved_at = new Date();
    }

    const saved = await this.fmeaRepo.save(fmea);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'fmea_status_changed',
      resource_type: 'fmea_analysis',
      resource_id: fmeaId,
      metadata: { old_status: oldStatus, new_status: status },
    });

    return saved;
  }

  // ==================== APQP ====================

  async createAPQPProject(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      productId?: string;
      supplierId?: string;
      fmeaDesignId?: string;
      fmeaProcessId?: string;
      customerRequirements: APQPProject['customer_requirements'];
      team?: APQPProject['team'];
      targetProductionDate?: Date;
    },
  ): Promise<APQPProject> {
    await this.validateOrgAccess(userId, organizationId);

    // Initialize phases with default deliverables
    const phases = this.initializeAPQPPhases();

    const project = this.apqpRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      product_id: data.productId,
      supplier_id: data.supplierId,
      fmea_design_id: data.fmeaDesignId,
      fmea_process_id: data.fmeaProcessId,
      phases,
      milestones: this.generateDefaultMilestones(),
      customer_requirements: data.customerRequirements,
      team: data.team || [],
      overall_status: 'not_started',
      overall_completion_percentage: 0,
      target_production_date: data.targetProductionDate,
      created_by_id: userId,
    });

    const saved = await this.apqpRepo.save(project);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'apqp_project_created',
      resource_type: 'apqp_project',
      resource_id: saved.id,
      metadata: { name: data.name, product_id: data.productId },
    });

    return saved;
  }

  private initializeAPQPPhases(): APQPProject['phases'] {
    const defaultDeliverables: Record<APQPPhase, Array<{
      id: string;
      name: string;
      description?: string;
      responsible: string;
      due_date: Date;
      status: 'pending' | 'in_progress' | 'completed' | 'overdue' | 'na';
    }>> = {
      [APQPPhase.PLANNING]: [
        { id: 'p1', name: 'Voice of Customer', responsible: 'Product Manager', due_date: new Date(Date.now() + 7 * 86400000), status: 'pending' },
        { id: 'p2', name: 'Design Goals', responsible: 'Design Engineer', due_date: new Date(Date.now() + 14 * 86400000), status: 'pending' },
        { id: 'p3', name: 'Reliability Goals', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 14 * 86400000), status: 'pending' },
        { id: 'p4', name: 'Preliminary Bill of Materials', responsible: 'Design Engineer', due_date: new Date(Date.now() + 21 * 86400000), status: 'pending' },
        { id: 'p5', name: 'DFMEA', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 21 * 86400000), status: 'pending' },
      ],
      [APQPPhase.PRODUCT_DESIGN]: [
        { id: 'pd1', name: 'Design FMEA', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 28 * 86400000), status: 'pending' },
        { id: 'pd2', name: 'Design for Manufacturing', responsible: 'Design Engineer', due_date: new Date(Date.now() + 35 * 86400000), status: 'pending' },
        { id: 'pd3', name: 'Design Verification Plan', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 35 * 86400000), status: 'pending' },
        { id: 'pd4', name: 'Prototype Build Plan', responsible: 'Manufacturing Engineer', due_date: new Date(Date.now() + 42 * 86400000), status: 'pending' },
      ],
      [APQPPhase.PROCESS_DESIGN]: [
        { id: 'pr1', name: 'Process Flow Diagram', responsible: 'Process Engineer', due_date: new Date(Date.now() + 49 * 86400000), status: 'pending' },
        { id: 'pr2', name: 'Process FMEA', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 56 * 86400000), status: 'pending' },
        { id: 'pr3', name: 'Control Plan (Prototype)', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 63 * 86400000), status: 'pending' },
        { id: 'pr4', name: 'MSA Plan', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 63 * 86400000), status: 'pending' },
      ],
      [APQPPhase.PRODUCT_PROCESS_VALIDATION]: [
        { id: 'v1', name: 'Trial Run', responsible: 'Manufacturing Engineer', due_date: new Date(Date.now() + 70 * 86400000), status: 'pending' },
        { id: 'v2', name: 'Measurement System Analysis', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 77 * 86400000), status: 'pending' },
        { id: 'v3', name: 'Process Capability Studies', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 84 * 86400000), status: 'pending' },
        { id: 'v4', name: 'Control Plan (Pre-launch)', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 84 * 86400000), status: 'pending' },
        { id: 'v5', name: 'PPAP Package', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 91 * 86400000), status: 'pending' },
      ],
      [APQPPhase.PRODUCTION]: [
        { id: 'prod1', name: 'Control Plan (Production)', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 98 * 86400000), status: 'pending' },
        { id: 'prod2', name: 'Standard Work Instructions', responsible: 'Manufacturing Engineer', due_date: new Date(Date.now() + 105 * 86400000), status: 'pending' },
        { id: 'prod3', name: 'Operator Training', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 112 * 86400000), status: 'pending' },
        { id: 'prod4', name: 'Production Part Approval', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 119 * 86400000), status: 'pending' },
      ],
      [APQPPhase.FEEDBACK]: [
        { id: 'f1', name: 'Early Production Containment', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 126 * 86400000), status: 'pending' },
        { id: 'f2', name: 'Lessons Learned', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 133 * 86400000), status: 'pending' },
        { id: 'f3', name: 'Continuous Improvement', responsible: 'Quality Engineer', due_date: new Date(Date.now() + 140 * 86400000), status: 'pending' },
      ],
    };

    const phases: APQPProject['phases'] = {} as any;
    for (const phase of Object.values(APQPPhase)) {
      phases[phase] = {
        status: APQPStatus.NOT_STARTED,
        completion_percentage: 0,
        deliverables: defaultDeliverables[phase]?.map(d => ({ ...d, status: 'pending' as const })) || [],
      };
    }
    return phases;
  }

  private generateDefaultMilestones(): APQPProject['milestones'] {
    return [
      { id: 'm1', name: 'Design Freeze', phase: APQPPhase.PRODUCT_DESIGN, planned_date: new Date(Date.now() + 42 * 86400000), status: 'pending' },
      { id: 'm2', name: 'Prototype Complete', phase: APQPPhase.PROCESS_DESIGN, planned_date: new Date(Date.now() + 70 * 86400000), status: 'pending' },
      { id: 'm3', name: 'PPAP Submission', phase: APQPPhase.PRODUCT_PROCESS_VALIDATION, planned_date: new Date(Date.now() + 91 * 86400000), status: 'pending' },
      { id: 'm4', name: 'Production Start', phase: APQPPhase.PRODUCTION, planned_date: new Date(Date.now() + 119 * 86400000), status: 'pending' },
    ];
  }

  async updateAPQPDeliverable(
    organizationId: string,
    userId: string,
    projectId: string,
    phase: APQPPhase,
    deliverableId: string,
    data: {
      status?: 'pending' | 'in_progress' | 'completed' | 'overdue' | 'na';
      completionDate?: Date;
      evidence?: string[];
      reviewer?: string;
      reviewDate?: Date;
      reviewStatus?: 'approved' | 'rejected' | 'conditional';
      reviewComments?: string;
    },
  ): Promise<APQPProject> {
    const project = await this.getAPQPProjectById(organizationId, projectId);

    const phaseData = project.phases[phase];
    if (!phaseData) throw new BadRequestException(`Invalid phase: ${phase}`);

    const deliverable = phaseData.deliverables.find((d) => d.id === deliverableId);
    if (!deliverable) throw new NotFoundException('Deliverable not found');

    if (data.status) deliverable.status = data.status;
    if (data.completionDate) deliverable.completion_date = data.completionDate;
    if (data.evidence) deliverable.evidence = data.evidence;
    if (data.reviewer) deliverable.reviewer = data.reviewer;
    if (data.reviewDate) deliverable.review_date = data.reviewDate;
    if (data.reviewStatus) deliverable.review_status = data.reviewStatus;
    if (data.reviewComments) deliverable.review_comments = data.reviewComments;

    // Recalculate phase completion
    const completed = phaseData.deliverables.filter((d) => d.status === 'completed').length;
    const total = phaseData.deliverables.filter((d) => d.status !== 'na').length;
    phaseData.completion_percentage = total > 0 ? Math.round((completed / total) * 100) : 0;

    if (phaseData.completion_percentage === 100) {
      phaseData.status = APQPStatus.COMPLETED;
      phaseData.end_date = new Date();
    } else if (phaseData.completion_percentage > 0) {
      phaseData.status = APQPStatus.IN_PROGRESS;
      if (!phaseData.start_date) phaseData.start_date = new Date();
    }

    // Recalculate overall completion
    const allDeliverables = Object.values(project.phases).flatMap((p) => p.deliverables);
    const allCompleted = allDeliverables.filter((d) => d.status === 'completed').length;
    const allTotal = allDeliverables.filter((d) => d.status !== 'na').length;
    project.overall_completion_percentage = allTotal > 0 ? Math.round((allCompleted / allTotal) * 100) : 0;

    if (project.overall_completion_percentage === 100) {
      project.overall_status = 'completed';
      project.actual_production_date = new Date();
    } else if (project.overall_completion_percentage > 0) {
      project.overall_status = 'in_progress';
    }

    const saved = await this.apqpRepo.save(project);
    return saved;
  }

  async updateAPQPGateReview(
    organizationId: string,
    userId: string,
    projectId: string,
    phase: APQPPhase,
    data: {
      scheduledDate?: Date;
      actualDate?: Date;
      status: 'pending' | 'passed' | 'failed' | 'conditional';
      attendees: string[];
      minutes?: string;
      actionItems?: Array<{ description: string; responsible: string; due_date: Date; status: string }>;
    },
  ): Promise<APQPProject> {
    const project = await this.getAPQPProjectById(organizationId, projectId);

    project.phases[phase].gate_review = {
      scheduled_date: data.scheduledDate,
      actual_date: data.actualDate,
      status: data.status,
      attendees: data.attendees,
      minutes: data.minutes,
      action_items: data.actionItems,
    };

    return this.apqpRepo.save(project);
  }

  async getAPQPProjectById(organizationId: string, projectId: string): Promise<APQPProject> {
    const project = await this.apqpRepo.findOne({
      where: { id: projectId, organization_id: organizationId },
      relations: ['product', 'supplier', 'fmeaDesign', 'fmeaProcess', 'createdBy'],
    });
    if (!project) throw new NotFoundException('APQP project not found');
    return project;
  }

  async getAPQPProjects(
    organizationId: string,
    filters?: { status?: string; productId?: string; supplierId?: string },
  ): Promise<APQPProject[]> {
    const qb = this.apqpRepo
      .createQueryBuilder('ap')
      .leftJoinAndSelect('ap.product', 'product')
      .leftJoinAndSelect('ap.supplier', 'supplier')
      .leftJoinAndSelect('ap.createdBy', 'creator')
      .where('ap.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('ap.overall_status = :status', { status: filters.status });
    if (filters?.productId) qb.andWhere('ap.product_id = :productId', { product_id: filters.productId });
    if (filters?.supplierId) qb.andWhere('ap.supplier_id = :supplierId', { supplier_id: filters.supplierId });

    return qb.orderBy('ap.created_at', 'DESC').getMany();
  }

  // ==================== PPAP ====================

  async createPPAPSubmission(
    organizationId: string,
    userId: string,
    data: {
      apqp_project_id: string;
      submissionNumber: string;
      version: string;
      ppapLevel: PPAPLevel;
      elements: PPAPSubmission['elements'];
      psw?: PPAPSubmission['psw'];
    },
  ): Promise<PPAPSubmission> {
    await this.validateOrgAccess(userId, organizationId);

    const project = await this.getAPQPProjectById(organizationId, data.apqp_project_id);

    const submission = this.ppapRepo.create({
      organization_id: organizationId,
      apqp_project_id: data.apqp_project_id,
      submission_number: data.submissionNumber,
      version: data.version,
      ppap_level: data.ppapLevel,
      status: PPAPStatus.DRAFT,
      elements: data.elements,
      psw: data.psw,
      created_by_id: userId,
    });

    const saved = await this.ppapRepo.save(submission);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ppap_submission_created',
      resource_type: 'ppap_submission',
      resource_id: saved.id,
      metadata: { project_id: data.apqp_project_id, level: data.ppapLevel },
    });

    return saved;
  }

  async submitPPAP(
    organizationId: string,
    userId: string,
    submissionId: string,
  ): Promise<PPAPSubmission> {
    const submission = await this.ppapRepo.findOne({
      where: { id: submissionId, organization_id: organizationId },
    });
    if (!submission) throw new NotFoundException('PPAP submission not found');

    submission.status = PPAPStatus.SUBMITTED;
    submission.submitted_at = new Date();
    submission.submitted_by_id = userId;
    submission.submission_log = [
      ...(submission.submission_log || []),
      {
        version: submission.version,
        submitted_at: new Date(),
        submitted_by: userId,
        status: PPAPStatus.SUBMITTED,
      },
    ];

    const saved = await this.ppapRepo.save(submission);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ppap_submitted',
      resource_type: 'ppap_submission',
      resource_id: submissionId,
      metadata: { submission_number: submission.submission_number },
    });

    return saved;
  }

  async reviewPPAP(
    organizationId: string,
    userId: string,
    submissionId: string,
    data: {
      status: PPAPStatus;
      elementReviews?: Record<string, { reviewStatus: 'approved' | 'rejected' | 'conditional'; reviewComments?: string }>;
      reviewerComments?: string;
    },
  ): Promise<PPAPSubmission> {
    const submission = await this.ppapRepo.findOne({
      where: { id: submissionId, organization_id: organizationId },
    });
    if (!submission) throw new NotFoundException('PPAP submission not found');

    submission.status = data.status;
    submission.reviewed_at = new Date();
    submission.reviewed_by_id = userId;

    if (data.elementReviews) {
      for (const [key, review] of Object.entries(data.elementReviews)) {
        if (submission.elements[key]) {
          submission.elements[key].review_status = review.reviewStatus;
          submission.elements[key].review_date = new Date();
          submission.elements[key].reviewer = userId;
          submission.elements[key].review_comments = review.reviewComments;
        }
      }
    }

    submission.submission_log = [
      ...(submission.submission_log || []),
      {
        version: submission.version,
        submitted_at: new Date(),
        submitted_by: userId,
        status: data.status,
        reviewer: userId,
        review_date: new Date(),
        comments: data.reviewerComments,
      },
    ];

    const saved = await this.ppapRepo.save(submission);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ppap_reviewed',
      resource_type: 'ppap_submission',
      resource_id: submissionId,
      metadata: { status: data.status },
    });

    return saved;
  }

  async getPPAPSubmissions(
    organizationId: string,
    filters?: { apqpProjectId?: string; status?: PPAPStatus; ppapLevel?: PPAPLevel },
  ): Promise<PPAPSubmission[]> {
    const qb = this.ppapRepo
      .createQueryBuilder('pp')
      .leftJoinAndSelect('pp.apqpProject', 'ap')
      .leftJoinAndSelect('pp.createdBy', 'creator')
      .where('pp.organization_id = :orgId', { org_id: organizationId });

    if (filters?.apqpProjectId) qb.andWhere('pp.apqp_project_id = :apqpProjectId', { apqp_project_id: filters.apqpProjectId });
    if (filters?.status) qb.andWhere('pp.status = :status', { status: filters.status });
    if (filters?.ppapLevel) qb.andWhere('pp.ppap_level = :ppapLevel', { ppap_level: filters.ppapLevel });

    return qb.orderBy('pp.created_at', 'DESC').getMany();
  }

  // ==================== CONTROL PLANS ====================

  async createControlPlan(
    organizationId: string,
    userId: string,
    data: {
      productId?: string;
      fmeaProcessId?: string;
      controlPlanNumber: string;
      version: string;
      type: ControlPlanType;
      header: ControlPlan['header'];
      characteristics: ControlPlan['characteristics'];
      specialCharacteristics?: ControlPlan['special_characteristics'];
    },
  ): Promise<ControlPlan> {
    await this.validateOrgAccess(userId, organizationId);

    const plan = this.controlPlanRepo.create({
      organization_id: organizationId,
      product_id: data.productId,
      fmea_process_id: data.fmeaProcessId,
      control_plan_number: data.controlPlanNumber,
      version: data.version,
      type: data.type,
      header: data.header,
      characteristics: data.characteristics,
      special_characteristics: data.specialCharacteristics,
      status: 'draft',
      created_by_id: userId,
    });

    const saved = await this.controlPlanRepo.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'control_plan_created',
      resource_type: 'control_plan',
      resource_id: saved.id,
      metadata: { number: data.controlPlanNumber, type: data.type },
    });

    return saved;
  }

  async getControlPlans(
    organizationId: string,
    filters?: { productId?: string; type?: ControlPlanType; status?: string },
  ): Promise<ControlPlan[]> {
    const qb = this.controlPlanRepo
      .createQueryBuilder('cp')
      .leftJoinAndSelect('cp.product', 'product')
      .leftJoinAndSelect('cp.fmeaProcess', 'fmea')
      .leftJoinAndSelect('cp.createdBy', 'creator')
      .where('cp.organization_id = :orgId', { org_id: organizationId });

    if (filters?.productId) qb.andWhere('cp.product_id = :productId', { product_id: filters.productId });
    if (filters?.type) qb.andWhere('cp.type = :type', { type: filters.type });
    if (filters?.status) qb.andWhere('cp.status = :status', { status: filters.status });

    return qb.orderBy('cp.created_at', 'DESC').getMany();
  }

  // ==================== MSA STUDIES ====================

  async createMSAStudy(
    organizationId: string,
    userId: string,
    data: {
      controlPlanId?: string;
      studyNumber: string;
      studyType: MSAStudyType;
      characteristicName: string;
      characteristicDescription?: string;
      gageInformation: MSAStudy['gage_information'];
      studyDesign: MSAStudy['study_design'];
    },
  ): Promise<MSAStudy> {
    await this.validateOrgAccess(userId, organizationId);

    const study = this.msaRepo.create({
      organization_id: organizationId,
      control_plan_id: data.controlPlanId,
      study_number: data.studyNumber,
      study_type: data.studyType,
      characteristic_name: data.characteristicName,
      characteristic_description: data.characteristicDescription,
      gage_information: data.gageInformation,
      study_design: data.studyDesign,
      status: 'in_progress',
      conducted_by_id: userId,
      conducted_at: new Date(),
    });

    const saved = await this.msaRepo.save(study);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'msa_study_created',
      resource_type: 'msa_study',
      resource_id: saved.id,
      metadata: { study_number: data.studyNumber, type: data.studyType },
    });

    return saved;
  }

  async calculateMSAResults(
    organizationId: string,
    studyId: string,
    raw_data: Record<string, number[]>, // appraiser -> part -> trials
  ): Promise<MSAStudy> {
    const study = await this.msaRepo.findOne({
      where: { id: studyId, organization_id: organizationId },
    });
    if (!study) throw new NotFoundException('MSA study not found');

    study.raw_data = raw_data;
    study.results = this.performMSACalculation(study.study_type, raw_data, study.study_design);
    study.conclusion = this.interpretMSAResults(study.study_type, study.results);
    study.status = 'completed';

    const saved = await this.msaRepo.save(study);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: (await this.userRepo.findOneByOrFail({ id: study.conducted_by_id })).id,
      action: 'msa_study_calculated',
      resource_type: 'msa_study',
      resource_id: studyId,
      metadata: { grr_percentage: study.results.grr_percentage, status: study.conclusion?.status },
    });

    return saved;
  }

  private performMSACalculation(
    studyType: MSAStudyType,
    raw_data: Record<string, number[]>,
    design: MSAStudy['study_design'],
  ): MSAStudy['results'] {
    // Simplified MSA calculation - in production would use proper statistical libraries
    const appraisers = Object.keys(raw_data);
    const numAppraisers = appraisers.length;
    const numParts = design.parts.length;
    const numTrials = design.trials;

    // Flatten all measurements
    const allMeasurements: number[] = [];
    const partMeans: Record<string, number> = {};
    const appraiserMeans: Record<string, number> = {};

    for (const appraiser of appraisers) {
      const measurements = raw_data[appraiser];
      let appraiserSum = 0;
      let count = 0;

      for (let p = 0; p < numParts; p++) {
        const partId = design.parts[p].id;
        for (let t = 0; t < numTrials; t++) {
          const idx = p * numTrials + t;
          if (idx < measurements.length) {
            const value = measurements[idx];
            allMeasurements.push(value);
            appraiserSum += value;
            count++;

            if (!partMeans[partId]) partMeans[partId] = 0;
            partMeans[partId] += value;
          }
        }
      }
      appraiserMeans[appraiser] = appraiserSum / count;
    }

    // Calculate variance components (simplified ANOVA)
    const grandMean = allMeasurements.reduce((a, b) => a + b, 0) / allMeasurements.length;
    const totalSS = allMeasurements.reduce((sum, x) => sum + Math.pow(x - grandMean, 2), 0);

    // Part variation
    let partSS = 0;
    for (const [partId, mean] of Object.entries(partMeans)) {
      const partMean = mean / (numAppraisers * numTrials);
      partSS += numAppraisers * numTrials * Math.pow(partMean - grandMean, 2);
    }

    // Appraiser variation
    let appraiserSS = 0;
    for (const [appraiser, mean] of Object.entries(appraiserMeans)) {
      appraiserSS += numParts * numTrials * Math.pow(mean - grandMean, 2);
    }

    // Equipment variation (repeatability)
    let equipmentSS = 0;
    for (const appraiser of appraisers) {
      const measurements = raw_data[appraiser];
      for (let p = 0; p < numParts; p++) {
        const partId = design.parts[p].id;
        const partMean = partMeans[partId] / (numAppraisers * numTrials);
        for (let t = 0; t < numTrials; t++) {
          const idx = p * numTrials + t;
          if (idx < measurements.length) {
            equipmentSS += Math.pow(measurements[idx] - partMean, 2);
          }
        }
      }
    }

    // Interaction (simplified)
    const interactionSS = totalSS - partSS - appraiserSS - equipmentSS;

    const totalVariation = totalSS / (allMeasurements.length - 1);
    const partVariation = partSS / (numParts - 1);
    const appraiserVariation = appraiserSS / (numAppraisers - 1);
    const equipmentVariation = equipmentSS / (numAppraisers * numParts * (numTrials - 1));
    const interactionVariation = interactionSS / ((numParts - 1) * (numAppraisers - 1));
    const grr = appraiserVariation + equipmentVariation + (interactionVariation > 0 ? interactionVariation : 0);

    const grrPercentage = Math.sqrt(grr / totalVariation) * 100;
    const ndc = Math.max(1, Math.floor(1.41 * Math.sqrt(partVariation / grr)));

    return {
      variance_components: {
        total_variation: totalVariation,
        part_variation: partVariation,
        appraiser_variation: appraiserVariation,
        interaction_variation: interactionVariation > 0 ? interactionVariation : 0,
        equipment_variation: equipmentVariation,
        grr,
      },
      grr_percentage: grrPercentage,
      ndc,
      percent_tolerance: 0, // Would need tolerance
      percent_process_variation: grrPercentage,
    };
  }

  private interpretMSAResults(
    studyType: MSAStudyType,
    results: MSAStudy['results'],
  ): MSAStudy['conclusion'] {
    const grr = results.grr_percentage;

    if (grr < 10) {
      return { status: 'acceptable', recommendation: 'Measurement system is acceptable', action_required: 'None' };
    } else if (grr < 30) {
      return {
        status: 'marginal',
        recommendation: 'Measurement system may be acceptable depending on application',
        action_required: 'Investigate sources of variation; consider improving measurement system',
      };
    } else {
      return {
        status: 'unacceptable',
        recommendation: 'Measurement system needs improvement',
        action_required: 'Immediate action required to improve measurement system',
      };
    }
  }

  async getMSAStudies(
    organizationId: string,
    filters?: { controlPlanId?: string; studyType?: MSAStudyType; status?: string },
  ): Promise<MSAStudy[]> {
    const qb = this.msaRepo
      .createQueryBuilder('msa')
      .leftJoinAndSelect('msa.controlPlan', 'cp')
      .leftJoinAndSelect('msa.conductedBy', 'conductor')
      .leftJoinAndSelect('msa.approvedBy', 'approver')
      .where('msa.organization_id = :orgId', { org_id: organizationId });

    if (filters?.controlPlanId) qb.andWhere('msa.control_plan_id = :controlPlanId', { control_plan_id: filters.controlPlanId });
    if (filters?.studyType) qb.andWhere('msa.study_type = :studyType', { study_type: filters.studyType });
    if (filters?.status) qb.andWhere('msa.status = :status', { status: filters.status });

    return qb.orderBy('msa.created_at', 'DESC').getMany();
  }

  // ==================== PROCESS CAPABILITY ====================

  async createCapabilityStudy(
    organizationId: string,
    userId: string,
    data: {
      controlPlanId?: string;
      studyNumber: string;
      characteristicName: string;
      characteristicDescription?: string;
      specification: ProcessCapabilityStudy['specification'];
      sampleData: ProcessCapabilityStudy['sample_data'];
    },
  ): Promise<ProcessCapabilityStudy> {
    await this.validateOrgAccess(userId, organizationId);

    const study = this.capabilityRepo.create({
      organization_id: organizationId,
      control_plan_id: data.controlPlanId,
      study_number: data.studyNumber,
      characteristic_name: data.characteristicName,
      characteristic_description: data.characteristicDescription,
      specification: data.specification,
      sample_data: data.sampleData,
      status: 'in_progress',
      conducted_by_id: userId,
      conducted_at: new Date(),
    });

    const saved = await this.capabilityRepo.save(study);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'capability_study_created',
      resource_type: 'process_capability_study',
      resource_id: saved.id,
      metadata: { study_number: data.studyNumber },
    });

    return saved;
  }

  async calculateCapabilityResults(
    organizationId: string,
    studyId: string,
  ): Promise<ProcessCapabilityStudy> {
    const study = await this.capabilityRepo.findOne({
      where: { id: studyId, organization_id: organizationId },
    });
    if (!study) throw new NotFoundException('Capability study not found');

    const { sample_data, specification } = study;
    const dataPoints = sample_data.data_points;
    const n = dataPoints.length;

    const mean = dataPoints.reduce((a, b) => a + b, 0) / n;
    const stdDev = Math.sqrt(dataPoints.reduce((sum, x) => sum + Math.pow(x - mean, 2), 0) / (n - 1));
    const min = Math.min(...dataPoints);
    const max = Math.max(...dataPoints);

    const USL = specification.upper_limit;
    const LSL = specification.lower_limit;
    const nominal = specification.nominal;

    const cp = (USL - LSL) / (6 * stdDev);
    const cpk = Math.min((USL - mean) / (3 * stdDev), (mean - LSL) / (3 * stdDev));
    const cpku = (USL - mean) / (3 * stdDev);
    const cpkl = (mean - LSL) / (3 * stdDev);

    // Pp/Ppk (using overall std dev - same for now)
    const pp = cp;
    const ppk = cpk;
    const ppku = cpku;
    const ppkl = cpkl;

    // Cpm
    const cpm = (USL - LSL) / (6 * Math.sqrt(stdDev * stdDev + Math.pow(mean - nominal, 2)));

    // Z-scores
    const zBench = Math.min((USL - mean) / stdDev, (mean - LSL) / stdDev);
    const zLt = zBench + 1.5; // Shift
    const zSt = zBench;

    // DPMO/PPM
    const dpmo = this.calculateDPMO(zBench);
    const ppm = dpmo;

    // Yield
    const yield_ = Math.exp(-dpmo / 1e6);
    const rtYield = Math.pow(yield_, 1); // Simplified

    // Normality test (Anderson-Darling simplified)
    const normalityTest = this.performNormalityTest(dataPoints);

    // Stability (Western Electric rules simplified)
    const stability = this.checkStability(dataPoints, mean, stdDev);

    study.statistics = {
      mean,
      std_dev: stdDev,
      std_dev_within: stdDev,
      std_dev_between: 0,
      min,
      max,
      range: max - min,
      cp,
      cpk,
      cpku,
      cpkl,
      pp,
      ppk,
      ppku,
      ppkl,
      cpm,
      z_bench: zBench,
      z_lt: zLt,
      z_st: zSt,
      dpmo,
      ppm,
      yield: yield_,
      rt_yield: rtYield,
      normality_test: normalityTest,
      stability,
    };

    study.conclusion = this.interpretCapabilityResults(cpk, ppk, normalityTest.is_normal, stability.in_control);
    study.status = 'completed';

    const saved = await this.capabilityRepo.save(study);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: (await this.userRepo.findOneByOrFail({ id: study.conducted_by_id })).id,
      action: 'capability_study_calculated',
      resource_type: 'process_capability_study',
      resource_id: studyId,
      metadata: { cpk, ppk, assessment: study.conclusion?.overall_assessment },
    });

    return saved;
  }

  private calculateDPMO(z: number): number {
    // Approximate DPMO from Z-score
    if (z >= 6) return 3.4;
    if (z >= 5) return 233;
    if (z >= 4) return 6210;
    if (z >= 3) return 66807;
    if (z >= 2) return 308537;
    if (z >= 1) return 691462;
    return 1000000;
  }

  private performNormalityTest(dataPoints: number[]): ProcessCapabilityStudy['statistics']['normality_test'] {
    // Simplified Anderson-Darling test
    const n = dataPoints.length;
    const sorted = [...dataPoints].sort((a, b) => a - b);
    const mean = sorted.reduce((a, b) => a + b, 0) / n;
    const stdDev = Math.sqrt(sorted.reduce((sum, x) => sum + Math.pow(x - mean, 2), 0) / (n - 1));

    let adStat = -n;
    for (let i = 0; i < n; i++) {
      const z = (sorted[i] - mean) / stdDev;
      const cdf = 0.5 * (1 + this.erf(z / Math.sqrt(2)));
      adStat -= (2 * i + 1) / n * (Math.log(cdf) + Math.log(1 - cdf));
    }

    // Adjusted for small samples
    const adAdj = adStat * (1 + 0.75 / n + 2.25 / (n * n));
    const pValue = Math.exp(-1.2337 * adAdj); // Approximation

    return {
      test: 'anderson_darling',
      statistic: adAdj,
      p_value: pValue,
      is_normal: pValue > 0.05,
    };
  }

  private erf(x: number): number {
    // Approximation of error function
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const p = 0.3275911;

    const sign = x >= 0 ? 1 : -1;
    x = Math.abs(x);

    const t = 1 / (1 + p * x);
    const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);

    return sign * y;
  }

  private checkStability(dataPoints: number[], mean: number, stdDev: number): ProcessCapabilityStudy['statistics']['stability'] {
    const rulesViolated: string[] = [];
    const n = dataPoints.length;

    // Rule 1: 1 point beyond 3 sigma
    for (let i = 0; i < n; i++) {
      if (Math.abs(dataPoints[i] - mean) > 3 * stdDev) {
        rulesViolated.push('Rule 1: Point beyond 3 sigma');
        break;
      }
    }

    // Rule 2: 9 points in a row on same side of center
    let sameSide = 0;
    let lastSide = 0;
    for (let i = 0; i < n; i++) {
      const side = dataPoints[i] > mean ? 1 : -1;
      if (side === lastSide) {
        sameSide++;
        if (sameSide >= 9) {
          rulesViolated.push('Rule 2: 9 points on same side of center');
          break;
        }
      } else {
        sameSide = 1;
        lastSide = side;
      }
    }

    // Rule 3: 6 points in a row increasing/decreasing
    let trend = 0;
    for (let i = 1; i < n; i++) {
      if (dataPoints[i] > dataPoints[i - 1]) {
        trend = trend > 0 ? trend + 1 : 1;
      } else if (dataPoints[i] < dataPoints[i - 1]) {
        trend = trend < 0 ? trend - 1 : -1;
      } else {
        trend = 0;
      }
      if (Math.abs(trend) >= 6) {
        rulesViolated.push('Rule 3: 6 points trending');
        break;
      }
    }

    return {
      in_control: rulesViolated.length === 0,
      rules_violated: rulesViolated,
    };
  }

  private interpretCapabilityResults(
    cpk: number,
    ppk: number,
    isNormal: boolean,
    inControl: boolean,
  ): ProcessCapabilityStudy['conclusion'] {
    let assessment: 'capable' | 'marginal' | 'not_capable' = 'not_capable';
    if (cpk >= 1.67 && ppk >= 1.67) assessment = 'capable';
    else if (cpk >= 1.33 && ppk >= 1.33) assessment = 'marginal';

    const recommendations: string[] = [];
    if (!isNormal) recommendations.push('Data is not normally distributed; consider transformation or non-parametric methods');
    if (!inControl) recommendations.push('Process is not stable; address special causes before assessing capability');
    if (cpk < 1.33) recommendations.push('Cpk below 1.33; process not capable - reduce variation or center process');
    if (ppk < 1.33) recommendations.push('Ppk below 1.33; long-term capability insufficient');

    return {
      overall_assessment: assessment,
      cpk_assessment: cpk >= 1.67 ? 'capable' : cpk >= 1.33 ? 'marginal' : 'not_capable',
      ppk_assessment: ppk >= 1.67 ? 'capable' : ppk >= 1.33 ? 'marginal' : 'not_capable',
      recommendations,
    };
  }

  async getCapabilityStudies(
    organizationId: string,
    filters?: { controlPlanId?: string; status?: string },
  ): Promise<ProcessCapabilityStudy[]> {
    const qb = this.capabilityRepo
      .createQueryBuilder('cs')
      .leftJoinAndSelect('cs.controlPlan', 'cp')
      .leftJoinAndSelect('cs.conductedBy', 'conductor')
      .leftJoinAndSelect('cs.approvedBy', 'approver')
      .where('cs.organization_id = :orgId', { org_id: organizationId });

    if (filters?.controlPlanId) qb.andWhere('cs.control_plan_id = :controlPlanId', { control_plan_id: filters.controlPlanId });
    if (filters?.status) qb.andWhere('cs.status = :status', { status: filters.status });

    return qb.orderBy('cs.created_at', 'DESC').getMany();
  }

  // ==================== KPIs ====================

  async recordKPI(
    organizationId: string,
    userId: string,
    data: {
      kpi_type: AdvancedQualityKPI['kpi_type'];
      kpiName: string;
      value: number;
      unit: string;
      periodStart: Date;
      periodEnd: Date;
      breakdown?: AdvancedQualityKPI['breakdown'];
      targets?: AdvancedQualityKPI['targets'];
    },
  ): Promise<AdvancedQualityKPI> {
    await this.validateOrgAccess(userId, organizationId);

    const kpi = this.kpiRepo.create({
      organization_id: organizationId,
      kpi_type: data.kpi_type,
      kpi_name: data.kpiName,
      value: data.value,
      unit: data.unit,
      period_start: data.periodStart,
      period_end: data.periodEnd,
      breakdown: data.breakdown,
      targets: data.targets,
      created_by_id: userId,
    });

    const saved = await this.kpiRepo.save(kpi);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_kpi_recorded',
      resource_type: 'advanced_quality_kpi',
      resource_id: saved.id,
      metadata: { kpi_type: data.kpi_type, value: data.value },
    });

    return saved;
  }

  async getKPIs(
    organizationId: string,
    filters?: { kpiType?: string; fromDate?: Date; toDate?: Date },
  ): Promise<AdvancedQualityKPI[]> {
    const qb = this.kpiRepo
      .createQueryBuilder('kpi')
      .where('kpi.organization_id = :orgId', { org_id: organizationId });

    if (filters?.kpiType) qb.andWhere('kpi.kpi_type = :kpiType', { kpi_type: filters.kpiType });
    if (filters?.fromDate) qb.andWhere('kpi.period_start >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('kpi.period_end <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('kpi.period_start', 'DESC').getMany();
  }

  async calculateQualityIndicators(organizationId: string, period_start: Date, period_end: Date): Promise<{
    fmeaCoverage: number;
    apqpOnTimeRate: number;
    ppapFirstTimeApprovalRate: number;
    msaAcceptableRate: number;
    avgCpk: number;
    scrapRate: number;
    reworkRate: number;
  }> {
    // FMEA Coverage
    const products = await this.productRepo.count({ where: { organization_id: organizationId } });
    const fmeas = await this.fmeaRepo.count({
      where: {
        organization_id: organizationId,
        created_at: Between(period_start, period_end),
        type: In([FMEAType.DESIGN, FMEAType.PROCESS]),
      },
    });
    const fmeaCoverage = products > 0 ? (fmeas / products) * 100 : 0;

    // APQP On-time
    const apqpProjects = await this.apqpRepo.find({
      where: { organization_id: organizationId },
    });
    const onTimeProjects = apqpProjects.filter(p =>
      p.target_production_date && p.actual_production_date &&
      p.actual_production_date <= p.target_production_date
    ).length;
    const apqpOnTimeRate = apqpProjects.length > 0 ? (onTimeProjects / apqpProjects.length) * 100 : 0;

    // PPAP First-time approval
    const ppapSubmissions = await this.ppapRepo.find({
      where: { organization_id: organizationId, submitted_at: Between(period_start, period_end) },
    });
    const firstTimeApproved = ppapSubmissions.filter(p =>
      p.status === PPAPStatus.APPROVED &&
      p.submission_log && p.submission_log.length === 1
    ).length;
    const ppapFirstTimeApprovalRate = ppapSubmissions.length > 0 ? (firstTimeApproved / ppapSubmissions.length) * 100 : 0;

    // MSA Acceptable rate
    const msaStudies = await this.msaRepo.find({
      where: { organization_id: organizationId, conducted_at: Between(period_start, period_end), status: 'completed' },
    });
    const acceptableMSA = msaStudies.filter(m => m.conclusion?.status === 'acceptable').length;
    const msaAcceptableRate = msaStudies.length > 0 ? (acceptableMSA / msaStudies.length) * 100 : 0;

    // Average Cpk
    const capabilityStudies = await this.capabilityRepo.find({
      where: { organization_id: organizationId, conducted_at: Between(period_start, period_end), status: 'completed' },
    });
    const avgCpk = capabilityStudies.length > 0
      ? capabilityStudies.reduce((sum, s) => sum + (s.statistics?.cpk || 0), 0) / capabilityStudies.length
      : 0;

    return {
      fmeaCoverage,
      apqpOnTimeRate,
      ppapFirstTimeApprovalRate,
      msaAcceptableRate,
      avgCpk,
      scrapRate: 0, // Would need scrap data
      reworkRate: 0, // Would need rework data
    };
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organization_id: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organization_id) {
      throw new ForbiddenException('Access denied to organization');
    }
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async generateDailyQualityKPIs(): Promise<void> {
    const organizations = await this.orgRepo.find();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const today = new Date();

    for (const org of organizations) {
      try {
        const indicators = await this.calculateQualityIndicators(org.id, yesterday, today);

        await this.recordKPI(org.id, 'system', {
          kpi_type: 'fmea_coverage',
          kpiName: 'FMEA Coverage (Daily)',
          value: indicators.fmeaCoverage,
          unit: 'percentage',
          periodStart: yesterday,
          periodEnd: today,
        });

        await this.recordKPI(org.id, 'system', {
          kpi_type: 'process_capability_index',
          kpiName: 'Average Cpk (Daily)',
          value: indicators.avgCpk,
          unit: 'index',
          periodStart: yesterday,
          periodEnd: today,
        });
      } catch (error) {
        this.logger.error(`Failed to generate daily quality KPIs for org ${org.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async checkOverdueAPQPDeliverables(): Promise<void> {
    const projects = await this.apqpRepo.find({
      where: { overall_status: In(['not_started', 'in_progress']) },
    });

    for (const project of projects) {
      for (const [phase, phaseData] of Object.entries(project.phases)) {
        for (const deliverable of phaseData.deliverables) {
          if (deliverable.status === 'pending' || deliverable.status === 'in_progress') {
            if (deliverable.due_date < new Date()) {
              await this.notificationsService.createNotification({
                userId: project.created_by_id,
                type: 'apqp_deliverable_overdue',
                title: 'APQP Deliverable Overdue',
                body: `Deliverable "${deliverable.name}" in phase ${phase} for project ${project.name} is overdue`,
                priority: 'high',
                action_data: { project_id: project.id, phase, deliverable_id: deliverable.id },
              });
            }
          }
        }
      }
    }
  }
}
