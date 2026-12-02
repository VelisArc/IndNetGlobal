import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, Like, ILike, FindOptionsWhere } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  SupplierLifecycle,
  SupplierLifecycleStage,
  SupplierTier,
  SupplierStatus,
} from '../entities/supplier-lifecycle.entity';
import {
  SupplierQualification,
  QualificationStatus,
  QualificationType,
} from '../entities/supplier-qualification.entity';
import {
  SupplierOnboarding,
  OnboardingStatus,
  OnboardingPhase,
} from '../entities/supplier-onboarding.entity';
import {
  SupplierPerformance,
  PerformanceReviewType,
  PerformanceStatus,
} from '../entities/supplier-performance.entity';
import {
  SupplierDevelopment,
  DevelopmentStatus,
  DevelopmentType,
  DevelopmentPriority,
} from '../entities/supplier-development.entity';
import {
  SupplierRelationship,
  RelationshipType,
  RelationshipStatus,
  EngagementLevel,
} from '../entities/supplier-relationship.entity';
import {
  SupplierRisk,
  RiskCategory,
  RiskStatus,
  RiskProbability,
  RiskImpact,
} from '../entities/supplier-risk.entity';
import {
  SupplierSegmentation,
  SegmentationModel,
  SegmentationStatus,
} from '../entities/supplier-segmentation.entity';
import {
  SupplierContract,
  ContractStatus,
  ContractType,
} from '../entities/supplier-contract.entity';
import {
  SupplierExit,
  ExitReason,
  ExitType,
  ExitStatus,
  ExitPhase,
} from '../entities/supplier-exit.entity';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CreateSupplierLifecycleDto, UpdateSupplierLifecycleDto, SupplierLifecycleQueryDto, AdvanceStageDto, BulkStageAdvanceDto } from '../dto/supplier-lifecycle.dto';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AiService } from '../../ai/ai.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { ContractManagementService } from '../../contract-management/contract-management.service';

@Injectable()
export class SupplierLifecycleManagementService {
  constructor(
    @InjectRepository(SupplierLifecycle)
    private readonly lifecycleRepository: Repository<SupplierLifecycle>,
    @InjectRepository(SupplierQualification)
    private readonly qualificationRepository: Repository<SupplierQualification>,
    @InjectRepository(SupplierOnboarding)
    private readonly onboardingRepository: Repository<SupplierOnboarding>,
    @InjectRepository(SupplierPerformance)
    private readonly performanceRepository: Repository<SupplierPerformance>,
    @InjectRepository(SupplierDevelopment)
    private readonly developmentRepository: Repository<SupplierDevelopment>,
    @InjectRepository(SupplierRelationship)
    private readonly relationshipRepository: Repository<SupplierRelationship>,
    @InjectRepository(SupplierRisk)
    private readonly riskRepository: Repository<SupplierRisk>,
    @InjectRepository(SupplierSegmentation)
    private readonly segmentationRepository: Repository<SupplierSegmentation>,
    @InjectRepository(SupplierContract)
    private readonly contractRepository: Repository<SupplierContract>,
    @InjectRepository(SupplierExit)
    private readonly exitRepository: Repository<SupplierExit>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
    @Inject(forwardRef(() => SupplierIntelligenceService))
    private readonly supplierIntelligenceService: SupplierIntelligenceService,
    @Inject(forwardRef(() => SpendAnalyticsService))
    private readonly spendAnalyticsService: SpendAnalyticsService,
    @Inject(forwardRef(() => ContractManagementService))
    private readonly contractManagementService: ContractManagementService,
  ) {}

  // ==================== LIFECYCLE CRUD ====================

  async createLifecycle(createDto: CreateSupplierLifecycleDto, userId: string): Promise<SupplierLifecycle> {
    const organization = await this.organizationRepository.findOne({
      where: { id: createDto.organizationId },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Check if supplier already has a lifecycle
    const existing = await this.lifecycleRepository.findOne({
      where: { organizationId: createDto.organizationId, supplierId: createDto.supplierId },
    });
    if (existing) {
      throw new BadRequestException('Supplier already has a lifecycle record');
    }

    const lifecycle = this.lifecycleRepository.create({
      ...createDto,
      createdById: userId,
      stage: createDto.stage || SupplierLifecycleStage.IDENTIFIED,
      status: createDto.status || SupplierStatus.ACTIVE,
      identifiedData: {
        source: createDto.classification?.industry || 'manual',
        identifiedBy: userId,
        identifiedAt: new Date().toISOString(),
        initialAssessment: {},
        priority: 'medium',
      },
      kpis: {},
      scorecardHistory: [],
      riskProfile: {},
      complianceStatus: {},
      stakeholderMap: [],
      communicationPlan: {},
      developmentPlan: {},
      innovationProgram: {},
      contractSummary: {},
      governance: {},
      metadata: createDto.metadata || {},
      customFields: createDto.customFields || {},
    });

    const saved = await this.lifecycleRepository.save(lifecycle);

    await this.auditService.log({
      action: 'supplier_lifecycle.created',
      resourceType: 'supplier_lifecycle',
      resourceId: saved.id,
      userId,
      organizationId: createDto.organizationId,
      metadata: { supplierName: saved.supplierName, stage: saved.stage },
    });

    this.eventEmitter.emit('supplier_lifecycle.created', { lifecycle: saved, userId });

    return saved;
  }

  async getLifecycle(id: string, userId: string, organizationId: string): Promise<SupplierLifecycle> {
    const lifecycle = await this.lifecycleRepository.findOne({
      where: { id, organizationId },
      relations: ['organization', 'createdBy', 'updatedBy', 'relationshipManager', 'executiveSponsor'],
    });

    if (!lifecycle) {
      throw new NotFoundException('Supplier lifecycle not found');
    }

    if (!this.canAccessLifecycle(lifecycle, userId, organizationId)) {
      throw new ForbiddenException('Access denied to this supplier lifecycle');
    }

    return lifecycle;
  }

  async updateLifecycle(id: string, updateDto: UpdateSupplierLifecycleDto, userId: string, organizationId: string): Promise<SupplierLifecycle> {
    const lifecycle = await this.getLifecycle(id, userId, organizationId);

    Object.assign(lifecycle, updateDto);
    lifecycle.updatedById = userId;

    const saved = await this.lifecycleRepository.save(lifecycle);

    await this.auditService.log({
      action: 'supplier_lifecycle.updated',
      resourceType: 'supplier_lifecycle',
      resourceId: saved.id,
      userId,
      organizationId,
      metadata: { changes: Object.keys(updateDto) },
    });

    this.eventEmitter.emit('supplier_lifecycle.updated', { lifecycle: saved, userId });

    return saved;
  }

  async advanceStage(id: string, advanceDto: AdvanceStageDto, userId: string, organizationId: string): Promise<SupplierLifecycle> {
    const lifecycle = await this.getLifecycle(id, userId, organizationId);

    const validTransitions = this.getValidTransitions(lifecycle.stage);
    if (!validTransitions.includes(advanceDto.targetStage)) {
      throw new BadRequestException(`Invalid stage transition from ${lifecycle.stage} to ${advanceDto.targetStage}`);
    }

    const previousStage = lifecycle.stage;
    lifecycle.stage = advanceDto.targetStage;
    lifecycle.updatedById = userId;

    // Update stage-specific data
    this.updateStageData(lifecycle, advanceDto.targetStage, advanceDto.data);

    // Add to history
    if (!lifecycle.metadata.stageHistory) {
      lifecycle.metadata.stageHistory = [];
    }
    lifecycle.metadata.stageHistory.push({
      fromStage: previousStage,
      toStage: advanceDto.targetStage,
      reason: advanceDto.reason,
      changedBy: userId,
      changedAt: new Date().toISOString(),
      approvals: advanceDto.approvals || [],
    });

    const saved = await this.lifecycleRepository.save(lifecycle);

    await this.auditService.log({
      action: 'supplier_lifecycle.stage_advanced',
      resourceType: 'supplier_lifecycle',
      resourceId: saved.id,
      userId,
      organizationId,
      metadata: { fromStage: previousStage, toStage: advanceDto.targetStage, reason: advanceDto.reason },
    });

    this.eventEmitter.emit('supplier_lifecycle.stage_advanced', { lifecycle: saved, previousStage, newStage: advanceDto.targetStage, userId });

    // Trigger stage-specific actions
    await this.triggerStageActions(saved, advanceDto.targetStage, userId);

    return saved;
  }

  private getValidTransitions(currentStage: SupplierLifecycleStage): SupplierLifecycleStage[] {
    const transitions: Record<SupplierLifecycleStage, SupplierLifecycleStage[]> = {
      [SupplierLifecycleStage.IDENTIFIED]: [SupplierLifecycleStage.QUALIFIED, SupplierLifecycleStage.BLOCKED],
      [SupplierLifecycleStage.QUALIFIED]: [SupplierLifecycleStage.ONBOARDING, SupplierLifecycleStage.BLOCKED, SupplierLifecycleStage.IDENTIFIED],
      [SupplierLifecycleStage.ONBOARDING]: [SupplierLifecycleStage.ACTIVE, SupplierLifecycleStage.QUALIFIED, SupplierLifecycleStage.BLOCKED],
      [SupplierLifecycleStage.ACTIVE]: [SupplierLifecycleStage.STRATEGIC, SupplierLifecycleStage.PREFERRED, SupplierLifecycleStage.UNDER_REVIEW, SupplierLifecycleStage.PROBATION, SupplierLifecycleStage.PHASING_OUT],
      [SupplierLifecycleStage.STRATEGIC]: [SupplierLifecycleStage.ACTIVE, SupplierLifecycleStage.PREFERRED, SupplierLifecycleStage.UNDER_REVIEW, SupplierLifecycleStage.PHASING_OUT],
      [SupplierLifecycleStage.PREFERRED]: [SupplierLifecycleStage.ACTIVE, SupplierLifecycleStage.STRATEGIC, SupplierLifecycleStage.UNDER_REVIEW, SupplierLifecycleStage.PHASING_OUT],
      [SupplierLifecycleStage.UNDER_REVIEW]: [SupplierLifecycleStage.ACTIVE, SupplierLifecycleStage.PROBATION, SupplierLifecycleStage.PHASING_OUT, SupplierLifecycleStage.BLOCKED],
      [SupplierLifecycleStage.PROBATION]: [SupplierLifecycleStage.ACTIVE, SupplierLifecycleStage.PHASING_OUT, SupplierLifecycleStage.BLOCKED],
      [SupplierLifecycleStage.PHASING_OUT]: [SupplierLifecycleStage.EXITED, SupplierLifecycleStage.ACTIVE],
      [SupplierLifecycleStage.EXITED]: [],
      [SupplierLifecycleStage.BLOCKED]: [SupplierLifecycleStage.IDENTIFIED, SupplierLifecycleStage.EXITED],
    };

    return transitions[currentStage] || [];
  }

  private updateStageData(lifecycle: SupplierLifecycle, newStage: SupplierLifecycleStage, data?: any): void {
    switch (newStage) {
      case SupplierLifecycleStage.QUALIFIED:
        lifecycle.qualifications = { ...lifecycle.qualifications, ...data, qualifiedAt: new Date().toISOString() };
        break;
      case SupplierLifecycleStage.ONBOARDING:
        lifecycle.onboarding = { ...lifecycle.onboarding, ...data };
        break;
      case SupplierLifecycleStage.ACTIVE:
        lifecycle.activeData = { ...lifecycle.activeData, ...data, contractStartDate: new Date().toISOString() };
        break;
      case SupplierLifecycleStage.STRATEGIC:
        lifecycle.strategicData = { ...lifecycle.strategicData, ...data };
        break;
      case SupplierLifecycleStage.PHASING_OUT:
        lifecycle.phasingOutData = { ...lifecycle.phasingOutData, ...data, initiatedAt: new Date().toISOString() };
        break;
      case SupplierLifecycleStage.EXITED:
        lifecycle.exitData = { ...lifecycle.exitData, ...data, completedAt: new Date().toISOString() };
        break;
    }
  }

  private async triggerStageActions(lifecycle: SupplierLifecycle, newStage: SupplierLifecycleStage, userId: string): Promise<void> {
    switch (newStage) {
      case SupplierLifecycleStage.QUALIFIED:
        // Trigger qualification process
        await this.initiateQualification(lifecycle.id, userId);
        break;
      case SupplierLifecycleStage.ONBOARDING:
        // Create onboarding plan
        await this.createOnboardingPlan(lifecycle.id, userId);
        break;
      case SupplierLifecycleStage.ACTIVE:
        // Set up performance monitoring
        await this.setupPerformanceMonitoring(lifecycle.id, userId);
        break;
      case SupplierLifecycleStage.STRATEGIC:
        // Create strategic relationship
        await this.createStrategicRelationship(lifecycle.id, userId);
        break;
      case SupplierLifecycleStage.PHASING_OUT:
        // Initiate exit planning
        await this.initiateExitPlanning(lifecycle.id, userId);
        break;
    }
  }

  private async initiateQualification(lifecycleId: string, userId: string): Promise<void> {
    const qualification = this.qualificationRepository.create({
      organizationId: (await this.lifecycleRepository.findOne({ where: { id: lifecycleId } }))?.organizationId,
      lifecycleId,
      name: 'Initial Qualification',
      type: QualificationType.INITIAL,
      status: QualificationStatus.NOT_STARTED,
      initiatedDate: new Date(),
      targetCompletionDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      createdById: userId,
      metadata: {},
    });
    await this.qualificationRepository.save(qualification);
  }

  private async createOnboardingPlan(lifecycleId: string, userId: string): Promise<void> {
    const onboarding = this.onboardingRepository.create({
      organizationId: (await this.lifecycleRepository.findOne({ where: { id: lifecycleId } }))?.organizationId,
      lifecycleId,
      name: 'Standard Onboarding',
      status: OnboardingStatus.PLANNING,
      currentPhase: OnboardingPhase.PRE_ONBOARDING,
      plannedStartDate: new Date(),
      plannedEndDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      onboardingPlan: [],
      milestones: [],
      documents: [],
      systemSetup: {},
      training: {},
      pilot: {},
      transition: {},
      issues: [],
      risks: [],
      approvals: [],
      createdById: userId,
      metadata: {},
    });
    await this.onboardingRepository.save(onboarding);
  }

  private async setupPerformanceMonitoring(lifecycleId: string, userId: string): Promise<void> {
    // Set up monthly performance reviews
    await this.notificationsService.createNotification({
      userId,
      type: 'performance_review_scheduled',
      title: 'Monthly Performance Review Setup',
      body: 'Performance monitoring has been activated for this supplier',
    });
  }

  private async createStrategicRelationship(lifecycleId: string, userId: string): Promise<void> {
    const relationship = this.relationshipRepository.create({
      organizationId: (await this.lifecycleRepository.findOne({ where: { id: lifecycleId } }))?.organizationId,
      lifecycleId,
      type: RelationshipType.STRATEGIC,
      status: RelationshipStatus.ACTIVE,
      engagementLevel: EngagementLevel.HIGH,
      establishedDate: new Date(),
      governance: { model: 'strategic', steeringCommittee: [], workingGroups: [], decisionRights: {}, escalationMatrix: [], meetingCadence: 'quarterly' },
      communication: { channels: [], frequency: 'monthly', languages: [], primaryContacts: {}, escalationPath: [], qbrSchedule: [] },
      jointInitiatives: [],
      sharedResources: {},
      riskSharing: {},
      valueCreation: {},
      alignment: { strategicAlignment: 0, culturalFit: 0, operationalAlignment: 0, technologyAlignment: 0, gaps: [], improvementActions: [] },
      contractFramework: { activeContracts: 0, totalValue: 0, keyTerms: {}, renewalPipeline: [] },
      exitStrategy: { defined: true, triggerEvents: [], transitionPlan: [], assetRecovery: {}, ipProtection: {}, noticePeriod: 180 },
      healthIndicators: { trustScore: 0, satisfactionScore: 0, commitmentLevel: 0, conflictFrequency: 0, resolutionEffectiveness: 0 },
      createdById: userId,
      metadata: {},
    });
    await this.relationshipRepository.save(relationship);
  }

  private async initiateExitPlanning(lifecycleId: string, userId: string): Promise<void> {
    const exit = this.exitRepository.create({
      organizationId: (await this.lifecycleRepository.findOne({ where: { id: lifecycleId } }))?.organizationId,
      lifecycleId,
      name: 'Exit Planning',
      reason: ExitReason.STRATEGIC_CHANGE,
      exitType: ExitType.PLANNED,
      status: ExitStatus.PLANNING,
      currentPhase: ExitPhase.TRANSITION_PLANNING,
      initiatedDate: new Date(),
      plannedExitDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      noticePeriodDays: 90,
      justification: { primaryReason: '', supportingReasons: [], evidence: [], financialImpact: {}, operationalImpact: {}, riskAssessment: {}, stakeholderImpact: {} },
      transitionPlan: { phases: [], alternateSuppliers: [], knowledgeTransfer: [], assetRecovery: [], systemDisengagement: [], finalAudit: { scope: [], auditor: '', scheduledDate: '', findings: [], status: 'pending' } },
      financialSettlement: { outstandingPayments: 0, disputedAmounts: 0, credits: 0, penalties: 0, earlyTerminationFees: 0, transitionCosts: 0, netSettlement: 0, paymentSchedule: [], status: 'pending' },
      legal: { contractTerminationClause: '', noticeCompliance: true, disputeResolution: '', ipHandling: {}, dataReturn: {}, confidentialityObligations: {}, nonCompete: {}, legalReviewCompleted: false, legalReviewerId: '' },
      communication: { internalStakeholders: [], supplierCommunication: [], customerCommunication: [], regulatoryNotifications: [], publicAnnouncement: {} },
      lessonsLearned: [],
      postExitReview: { conducted: false, objectivesMet: false, transitionEffectiveness: 0, costAccuracy: 0, timelineAdherence: 0, stakeholderSatisfaction: 0, keySuccesses: [], keyChallenges: [], recommendations: [] },
      createdById: userId,
      metadata: {},
    });
    await this.exitRepository.save(exit);
  }

  async bulkAdvanceStage(bulkDto: BulkStageAdvanceDto, userId: string, organizationId: string): Promise<{ advanced: number; failed: string[] }> {
    const lifecycles = await this.lifecycleRepository.find({
      where: { id: In(bulkDto.lifecycleIds), organizationId },
    });

    let advanced = 0;
    const failed: string[] = [];

    for (const lifecycle of lifecycles) {
      try {
        const validTransitions = this.getValidTransitions(lifecycle.stage);
        if (validTransitions.includes(bulkDto.targetStage)) {
          await this.advanceStage(lifecycle.id, { targetStage: bulkDto.targetStage, reason: bulkDto.reason }, userId, organizationId);
          advanced++;
        } else {
          failed.push(`${lifecycle.supplierName}: Invalid transition`);
        }
      } catch (error: any) {
        failed.push(`${lifecycle.supplierName}: ${error.message}`);
      }
    }

    return { advanced, failed };
  }

  async listLifecycles(dto: SupplierLifecycleQueryDto, userId: string): Promise<{ data: SupplierLifecycle[]; total: number }> {
    const query = this.lifecycleRepository.createQueryBuilder('lifecycle')
      .where('lifecycle.organizationId = :orgId', { orgId: dto.organizationId });

    if (dto.search) {
      query.andWhere('(lifecycle.supplierName ILIKE :search OR lifecycle.supplierId ILIKE :search)', { search: `%${dto.search}%` });
    }
    if (dto.stage) {
      query.andWhere('lifecycle.stage = :stage', { stage: dto.stage });
    }
    if (dto.status) {
      query.andWhere('lifecycle.status = :status', { status: dto.status });
    }
    if (dto.tier) {
      query.andWhere('lifecycle.tier = :tier', { tier: dto.tier });
    }
    if (dto.category) {
      query.andWhere('lifecycle.category = :category', { category: dto.category });
    }
    if (dto.relationshipManagerId) {
      query.andWhere('lifecycle.relationshipManagerId = :managerId', { managerId: dto.relationshipManagerId });
    }

    query.orderBy(`lifecycle.${dto.sortBy || 'createdAt'}`, dto.sortOrder || 'DESC');
    query.skip((dto.page - 1) * dto.pageSize);
    query.take(dto.pageSize);

    const [data, total] = await query.getManyAndCount();

    return { data, total };
  }

  // ==================== QUALIFICATION ====================

  async createQualification(lifecycleId: string, qualificationData: any, userId: string): Promise<SupplierQualification> {
    const lifecycle = await this.lifecycleRepository.findOne({ where: { id: lifecycleId } });
    if (!lifecycle) {
      throw new NotFoundException('Lifecycle not found');
    }

    const qualification = this.qualificationRepository.create({
      ...qualificationData,
      organizationId: lifecycle.organizationId,
      lifecycleId,
      createdById: userId,
      status: QualificationStatus.NOT_STARTED,
      questionnaire: qualificationData.questionnaire || { sections: [] },
      documents: qualificationData.documents || [],
      audit: {},
      evaluation: {},
      conditions: [],
      scope: qualificationData.scope || {},
      metadata: {},
    });

    return this.qualificationRepository.save(qualification) as any;
  }

  // ==================== ONBOARDING ====================

  async createOnboarding(lifecycleId: string, onboardingData: any, userId: string): Promise<SupplierOnboarding> {
    const lifecycle = await this.lifecycleRepository.findOne({ where: { id: lifecycleId } });
    if (!lifecycle) {
      throw new NotFoundException('Lifecycle not found');
    }

    const onboarding = this.onboardingRepository.create({
      ...onboardingData,
      organizationId: lifecycle.organizationId,
      lifecycleId,
      createdById: userId,
      status: OnboardingStatus.NOT_STARTED,
      currentPhase: OnboardingPhase.PRE_ONBOARDING,
      onboardingPlan: onboardingData.onboardingPlan || [],
      milestones: onboardingData.milestones || [],
      documents: onboardingData.documents || [],
      systemSetup: {},
      training: {},
      pilot: {},
      transition: {},
      issues: [],
      risks: [],
      approvals: [],
      metadata: {},
    });

    return this.onboardingRepository.save(onboarding) as any;
  }

  // ==================== PERFORMANCE ====================

  async createPerformanceReview(lifecycleId: string, performanceData: any, userId: string): Promise<SupplierPerformance> {
    const lifecycle = await this.lifecycleRepository.findOne({ where: { id: lifecycleId } });
    if (!lifecycle) {
      throw new NotFoundException('Lifecycle not found');
    }

    const performance = this.performanceRepository.create({
      ...performanceData,
      organizationId: lifecycle.organizationId,
      lifecycleId,
      createdById: userId,
      status: PerformanceStatus.DRAFT,
      metrics: performanceData.metrics || {},
      scores: performanceData.scores || {},
      benchmarks: performanceData.benchmarks || {},
      trends: performanceData.trends || {},
      strengths: [],
      improvementAreas: [],
      actionPlan: [],
      incidents: [],
      recognitions: [],
      feedback: {},
      supplierResponse: { acknowledged: false, actionPlanAccepted: false },
      metadata: {},
    });

    return this.performanceRepository.save(performance) as any;
  }

  // ==================== DEVELOPMENT ====================

  async createDevelopmentPlan(lifecycleId: string, developmentData: any, userId: string): Promise<SupplierDevelopment> {
    const lifecycle = await this.lifecycleRepository.findOne({ where: { id: lifecycleId } });
    if (!lifecycle) {
      throw new NotFoundException('Lifecycle not found');
    }

    const development = this.developmentRepository.create({
      ...developmentData,
      organizationId: lifecycle.organizationId,
      lifecycleId,
      createdById: userId,
      status: DevelopmentStatus.PLANNED,
      objectives: developmentData.objectives || [],
      milestones: developmentData.milestones || [],
      activities: developmentData.activities || [],
      resources: developmentData.resources || {},
      risks: [],
      issues: [],
      outcomes: {},
      measurements: [],
      supplierCommitment: { committed: false },
      governance: {},
      metadata: {},
    });

    return this.developmentRepository.save(development) as any;
  }

  // ==================== RELATIONSHIP ====================

  async createRelationship(lifecycleId: string, relationshipData: any, userId: string): Promise<SupplierRelationship> {
    const lifecycle = await this.lifecycleRepository.findOne({ where: { id: lifecycleId } });
    if (!lifecycle) {
      throw new NotFoundException('Lifecycle not found');
    }

    const relationship = this.relationshipRepository.create({
      ...relationshipData,
      organizationId: lifecycle.organizationId,
      lifecycleId,
      createdById: userId,
      type: relationshipData.type || RelationshipType.COLLABORATIVE,
      status: RelationshipStatus.ACTIVE,
      engagementLevel: relationshipData.engagementLevel || EngagementLevel.MEDIUM,
      establishedDate: new Date(),
      governance: relationshipData.governance || {},
      communication: relationshipData.communication || {},
      jointInitiatives: [],
      sharedResources: {},
      riskSharing: {},
      valueCreation: {},
      alignment: {},
      contractFramework: {},
      exitStrategy: { defined: true, triggerEvents: [], transitionPlan: [], assetRecovery: {}, ipProtection: {}, noticePeriod: 180 },
      healthIndicators: {},
      metadata: {},
    });

    return this.relationshipRepository.save(relationship) as any;
  }

  // ==================== RISK ====================

  async createRisk(lifecycleId: string, riskData: any, userId: string): Promise<SupplierRisk> {
    const lifecycle = await this.lifecycleRepository.findOne({ where: { id: lifecycleId } });
    if (!lifecycle) {
      throw new NotFoundException('Lifecycle not found');
    }

    const risk = this.riskRepository.create({
      ...riskData,
      organizationId: lifecycle.organizationId,
      lifecycleId,
      createdById: userId,
      identifiedById: userId,
      identifiedDate: new Date(),
      status: RiskStatus.IDENTIFIED,
      riskScore: this.calculateRiskScore(riskData.probability, riskData.impact),
      assessment: {},
      indicators: [],
      mitigation: { strategy: '', actions: [], contingencyPlan: '', fallbackPlan: '', residualRiskAfterMitigation: 0 },
      monitoring: { frequency: 'monthly', keyIndicators: [], thresholds: {}, escalationTriggers: [], reportingRequirements: [], tools: [] },
      scenarios: [],
      insurance: {},
      businessContinuity: { planExists: false, gaps: [], testingSchedule: [] },
      metadata: {},
    });

    return this.riskRepository.save(risk) as any;
  }

  private calculateRiskScore(probability: RiskProbability, impact: RiskImpact): number {
    const probMap: Record<RiskProbability, number> = {
      [RiskProbability.RARE]: 1,
      [RiskProbability.UNLIKELY]: 2,
      [RiskProbability.POSSIBLE]: 3,
      [RiskProbability.LIKELY]: 4,
      [RiskProbability.ALMOST_CERTAIN]: 5,
    };
    const impactMap: Record<RiskImpact, number> = {
      [RiskImpact.INSIGNIFICANT]: 1,
      [RiskImpact.MINOR]: 2,
      [RiskImpact.MODERATE]: 3,
      [RiskImpact.MAJOR]: 4,
      [RiskImpact.CATASTROPHIC]: 5,
    };
    return probMap[probability] * impactMap[impact] * 4; // Scale to 100
  }

  // ==================== SEGMENTATION ====================

  async createSegmentation(lifecycleId: string, segmentationData: any, userId: string): Promise<SupplierSegmentation> {
    const lifecycle = await this.lifecycleRepository.findOne({ where: { id: lifecycleId } });
    if (!lifecycle) {
      throw new NotFoundException('Lifecycle not found');
    }

    // Auto-segment using Kraljic matrix if not specified
    if (!segmentationData.model || segmentationData.model === SegmentationModel.KRALJIC) {
      segmentationData = await this.autoSegmentKraljic(lifecycle, segmentationData);
    }

    const segmentation = this.segmentationRepository.create({
      ...segmentationData,
      organizationId: lifecycle.organizationId,
      lifecycleId,
      createdById: userId,
      model: segmentationData.model || SegmentationModel.KRALJIC,
      status: SegmentationStatus.ACTIVE,
      segment: segmentationData.segment || {},
      previousSegment: null,
      criteria: segmentationData.criteria || {},
      segmentProfile: segmentationData.segmentProfile || {},
      managementStrategy: segmentationData.managementStrategy || {},
      transitionRules: [],
      benchmarks: {},
      metadata: {},
    });

    return this.segmentationRepository.save(segmentation) as any;
  }

  private async autoSegmentKraljic(lifecycle: SupplierLifecycle, segmentationData: any): Promise<any> {
    const spend = lifecycle.activeData?.spendYTD || 0;
    const riskScore = lifecycle.riskProfile?.riskScore || 50;
    const criticality = lifecycle.tier === SupplierTier.STRATEGIC || lifecycle.tier === SupplierTier.CRITICAL ? 'high' : 'low';

    let segment = '';
    let strategy = '';

    if (spend > 1000000 && riskScore > 60) {
      segment = 'strategic';
      strategy = 'partnership';
    } else if (spend > 1000000 && riskScore <= 60) {
      segment = 'leverage';
      strategy = 'competitive_bid';
    } else if (spend <= 1000000 && riskScore > 60) {
      segment = 'bottleneck';
      strategy = 'secure_supply';
    } else {
      segment = 'routine';
      strategy = 'standardize';
    }

    return {
      ...segmentationData,
      model: SegmentationModel.KRALJIC,
      segment: { name: segment, code: segment.toUpperCase(), description: `${segment} supplier`, strategy },
      managementStrategy: { engagementModel: strategy, reviewCadence: segment === 'strategic' ? 'quarterly' : 'annual' },
    };
  }

  // ==================== CONTRACT ====================

  async createContract(lifecycleId: string, contractData: any, userId: string): Promise<SupplierContract> {
    const lifecycle = await this.lifecycleRepository.findOne({ where: { id: lifecycleId } });
    if (!lifecycle) {
      throw new NotFoundException('Lifecycle not found');
    }

    const contract = this.contractRepository.create({
      ...contractData,
      organizationId: lifecycle.organizationId,
      lifecycleId,
      createdById: userId,
      status: ContractStatus.DRAFT,
      contractNumber: contractData.contractNumber || `CTR-${Date.now()}`,
      autoRenewal: { enabled: false, noticePeriodDays: 90, renewalCount: 0 },
      paymentTerms: contractData.paymentTerms || {},
      scope: contractData.scope || {},
      keyTerms: contractData.keyTerms || {},
      slas: [],
      kpis: [],
      amendments: [],
      renewals: [],
      approvalWorkflow: { currentStep: 0, status: 'pending', approvers: [], history: [] },
      documents: [],
      compliance: {},
      risk: {},
      metadata: {},
    });

    return this.contractRepository.save(contract) as any;
  }

  // ==================== EXIT ====================

  async createExit(lifecycleId: string, exitData: any, userId: string): Promise<SupplierExit> {
    const lifecycle = await this.lifecycleRepository.findOne({ where: { id: lifecycleId } });
    if (!lifecycle) {
      throw new NotFoundException('Lifecycle not found');
    }

    const exit = this.exitRepository.create({
      ...exitData,
      organizationId: lifecycle.organizationId,
      lifecycleId,
      createdById: userId,
      status: ExitStatus.INITIATED,
      currentPhase: ExitPhase.NOTIFICATION,
      initiatedDate: new Date(),
      noticePeriodDays: exitData.noticePeriodDays || 90,
      justification: exitData.justification || { primaryReason: '', supportingReasons: [], evidence: [], financialImpact: {}, operationalImpact: {}, riskAssessment: {}, stakeholderImpact: {} },
      transitionPlan: exitData.transitionPlan || { phases: [], alternateSuppliers: [], knowledgeTransfer: [], assetRecovery: [], systemDisengagement: [], finalAudit: { scope: [], auditor: '', scheduledDate: '', findings: [], status: 'pending' } },
      financialSettlement: { outstandingPayments: 0, disputedAmounts: 0, credits: 0, penalties: 0, earlyTerminationFees: 0, transitionCosts: 0, netSettlement: 0, paymentSchedule: [], status: 'pending' },
      legal: { contractTerminationClause: '', noticeCompliance: true, disputeResolution: '', ipHandling: {}, dataReturn: {}, confidentialityObligations: {}, nonCompete: {}, legalReviewCompleted: false, legalReviewerId: '' },
      communication: { internalStakeholders: [], supplierCommunication: [], customerCommunication: [], regulatoryNotifications: [], publicAnnouncement: {} },
      lessonsLearned: [],
      postExitReview: { conducted: false, objectivesMet: false, transitionEffectiveness: 0, costAccuracy: 0, timelineAdherence: 0, stakeholderSatisfaction: 0, keySuccesses: [], keyChallenges: [], recommendations: [] },
      metadata: {},
    });

    return this.exitRepository.save(exit) as any;
  }

  // ==================== AI-POWERED INSIGHTS ====================

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async generateLifecycleInsights(): Promise<void> {
    const organizations = await this.organizationRepository.find({ where: { status: 'active' } });

    for (const org of organizations) {
      const lifecycles = await this.lifecycleRepository.find({
        where: { organizationId: org.id, status: In([SupplierStatus.ACTIVE, SupplierStatus.PENDING_APPROVAL]) },
      });

      for (const lifecycle of lifecycles) {
        try {
          const insights = await this.aiService.generateSupplierLifecycleInsights({
            supplierId: lifecycle.supplierId,
            supplierName: lifecycle.supplierName,
            stage: lifecycle.stage,
            tier: lifecycle.tier,
            annualSpend: lifecycle.activeData?.spendYTD || 0,
            performanceScore: lifecycle.kpis?.overallScore || 0,
            riskScore: lifecycle.riskProfile?.riskScore || 0,
            contractValue: lifecycle.contractSummary?.totalContractValue || 0,
          });

          // Update lifecycle with AI insights
          lifecycle.metadata.aiInsights = {
            ...lifecycle.metadata.aiInsights,
            ...insights,
            lastAnalyzedAt: new Date().toISOString(),
          };

          await this.lifecycleRepository.save(lifecycle);
        } catch (error) {
          console.error(`Failed to generate insights for lifecycle ${lifecycle.id}:`, error);
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_6_MONTHS)
  async reviewLifecycleStages(): Promise<void> {
    // Auto-advance stages based on criteria
    const lifecycles = await this.lifecycleRepository.find({
      where: { stage: In([SupplierLifecycleStage.ACTIVE, SupplierLifecycleStage.PREFERRED, SupplierLifecycleStage.STRATEGIC]) },
    });

    for (const lifecycle of lifecycles) {
      // Check if should advance to strategic
      if (lifecycle.stage === SupplierLifecycleStage.ACTIVE) {
        const spend = lifecycle.activeData?.spendYTD || 0;
        const performance = lifecycle.kpis?.overallScore || 0;
        const relationshipDuration = lifecycle.createdAt ? (Date.now() - new Date(lifecycle.createdAt).getTime()) / (1000 * 60 * 60 * 24) : 0;

        if (spend > 5000000 && performance > 85 && relationshipDuration > 365) {
          await this.advanceStage(lifecycle.id, { targetStage: SupplierLifecycleStage.STRATEGIC, reason: 'Auto-promoted based on spend, performance, and tenure' }, 'system', lifecycle.organizationId);
        }
      }

      // Check if should phase out
      if (lifecycle.stage === SupplierLifecycleStage.ACTIVE || lifecycle.stage === SupplierLifecycleStage.PREFERRED) {
        const performance = lifecycle.kpis?.overallScore || 100;
        const riskScore = lifecycle.riskProfile?.riskScore || 0;

        if (performance < 50 || riskScore > 80) {
          await this.advanceStage(lifecycle.id, { targetStage: SupplierLifecycleStage.PHASING_OUT, reason: 'Auto-flagged for phasing out due to poor performance or high risk' }, 'system', lifecycle.organizationId);
        }
      }
    }
  }

  // ==================== PERMISSION HELPERS ====================

  private canAccessLifecycle(lifecycle: SupplierLifecycle, userId: string, organizationId: string): boolean {
    return lifecycle.organizationId === organizationId;
  }

  // ==================== ANALYTICS & REPORTING ====================

  async getLifecycleDashboard(organizationId: string): Promise<any> {
    const lifecycles = await this.lifecycleRepository.find({
      where: { organizationId, status: In([SupplierStatus.ACTIVE, SupplierStatus.PENDING_APPROVAL]) },
    });

    const stageDistribution = lifecycles.reduce((acc, l) => {
      acc[l.stage] = (acc[l.stage] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const tierDistribution = lifecycles.reduce((acc, l) => {
      acc[l.tier || 'unclassified'] = (acc[l.tier || 'unclassified'] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const totalSpend = lifecycles.reduce((sum, l) => sum + (l.activeData?.spendYTD || 0), 0);
    const avgPerformance = lifecycles.length > 0
      ? lifecycles.reduce((sum, l) => sum + (l.kpis?.overallScore || 0), 0) / lifecycles.length
      : 0;
    const avgRisk = lifecycles.length > 0
      ? lifecycles.reduce((sum, l) => sum + (l.riskProfile?.riskScore || 0), 0) / lifecycles.length
      : 0;

    const activeQualifications = await this.qualificationRepository.count({
      where: { organizationId, status: In([QualificationStatus.IN_PROGRESS, QualificationStatus.UNDER_REVIEW]) },
    });

    const activeOnboarding = await this.onboardingRepository.count({
      where: { organizationId, status: In([OnboardingStatus.IN_PROGRESS, OnboardingStatus.DOCUMENT_COLLECTION, OnboardingStatus.SYSTEM_SETUP, OnboardingStatus.TRAINING, OnboardingStatus.TESTING, OnboardingStatus.PILOT]) },
    });

    const activeDevelopments = await this.developmentRepository.count({
      where: { organizationId, status: In([DevelopmentStatus.ACTIVE, DevelopmentStatus.PLANNED]) },
    });

    const openRisks = await this.riskRepository.count({
      where: { organizationId, status: In([RiskStatus.IDENTIFIED, RiskStatus.ASSESSED, RiskStatus.MITIGATING, RiskStatus.MONITORING]) },
    });

    const activeExits = await this.exitRepository.count({
      where: { organizationId, status: In([ExitStatus.INITIATED, ExitStatus.PLANNING, ExitStatus.TRANSITION, ExitStatus.KNOWLEDGE_TRANSFER, ExitStatus.ASSET_RECOVERY, ExitStatus.FINAL_SETTLEMENT]) },
    });

    return {
      totalSuppliers: lifecycles.length,
      stageDistribution,
      tierDistribution,
      totalSpend,
      avgPerformance,
      avgRisk,
      activeQualifications,
      activeOnboarding,
      activeDevelopments,
      openRisks,
      activeExits,
      suppliersByStage: Object.entries(stageDistribution).map(([stage, count]) => ({ stage, count })),
      suppliersByTier: Object.entries(tierDistribution).map(([tier, count]) => ({ tier, count })),
      topSuppliersBySpend: lifecycles
        .sort((a, b) => (b.activeData?.spendYTD || 0) - (a.activeData?.spendYTD || 0))
        .slice(0, 10)
        .map(l => ({ id: l.id, name: l.supplierName, spend: l.activeData?.spendYTD || 0, stage: l.stage, tier: l.tier })),
      atRiskSuppliers: lifecycles
        .filter(l => (l.riskProfile?.riskScore || 0) > 70)
        .slice(0, 10)
        .map(l => ({ id: l.id, name: l.supplierName, riskScore: l.riskProfile?.riskScore, stage: l.stage })),
    };
  }

  async getSupplier360View(organizationId: string, supplierId: string): Promise<any> {
    const lifecycle = await this.lifecycleRepository.findOne({
      where: { organizationId, supplierId },
      relations: ['qualifications', 'onboarding', 'performances', 'developments', 'relationships', 'risks', 'segmentations', 'contracts', 'exits'],
    });

    if (!lifecycle) {
      throw new NotFoundException('Supplier lifecycle not found');
    }

    // Get latest performance
    const latestPerformance = lifecycle.performances
      .sort((a, b) => new Date(b.reviewDate).getTime() - new Date(a.reviewDate).getTime())[0];

    // Get active qualification
    const activeQualification = lifecycle.qualifications
      .filter(q => q.status !== QualificationStatus.EXPIRED && q.status !== QualificationStatus.REJECTED)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

    // Get active onboarding
    const activeOnboarding = lifecycle.onboarding
      .filter(o => o.status !== OnboardingStatus.COMPLETED && o.status !== OnboardingStatus.CANCELLED)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

    // Get active risks
    const activeRisks = lifecycle.risks.filter(r => r.status !== RiskStatus.CLOSED && r.status !== RiskStatus.ACCEPTED);

    // Get current segmentation
    const currentSegmentation = lifecycle.segmentations
      .filter(s => s.status === SegmentationStatus.ACTIVE)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

    // Get active contracts
    const activeContracts = lifecycle.contracts.filter(c => c.status === ContractStatus.ACTIVE);

    // Get active exit
    const activeExit = lifecycle.exits
      .filter(e => e.status !== ExitStatus.COMPLETED && e.status !== ExitStatus.CANCELLED)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

    return {
      lifecycle,
      latestPerformance,
      activeQualification,
      activeOnboarding,
      activeRisks,
      currentSegmentation,
      activeContracts,
      activeExit,
      activeDevelopments: lifecycle.developments.filter(d => d.status === DevelopmentStatus.ACTIVE),
      activeRelationship: lifecycle.relationships.find(r => r.status === RelationshipStatus.ACTIVE),
      stageHistory: lifecycle.metadata?.stageHistory || [],
      aiInsights: lifecycle.metadata?.aiInsights || {},
    };
  }
}
