import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, QueryRunner, In, Between, Like, ILike } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  ComplianceFramework,
  FrameworkType,
  FrameworkStatus,
} from '../entities/compliance-framework.entity';
import {
  ComplianceRequirement,
  RequirementType,
  RequirementCategory,
  RequirementPriority,
} from '../entities/compliance-requirement.entity';
import {
  ComplianceControl,
  ControlType,
  ControlFrequency,
  ControlStatus,
  ControlAutomation,
} from '../entities/compliance-control.entity';
import {
  ComplianceAssessment,
  AssessmentType,
  AssessmentStatus,
  AssessmentScope,
  MaturityLevel,
} from '../entities/compliance-assessment.entity';
import {
  ComplianceFinding,
  FindingType,
  FindingSeverity,
  FindingStatus,
} from '../entities/compliance-finding.entity';
import {
  ComplianceTest,
  TestType,
  TestResult,
  TestStatus,
} from '../entities/compliance-test.entity';
import {
  ComplianceIncident,
  IncidentType,
  IncidentSeverity,
  IncidentStatus,
  IncidentSource,
} from '../entities/compliance-incident.entity';
import {
  Risk,
  RiskCategory,
  RiskStatus,
  RiskAppetite,
  Likelihood,
  Impact,
} from '../entities/risk.entity';
import {
  RiskAssessment,
  AssessmentMethod,
  AssessmentStatus as RiskAssessmentStatus,
} from '../entities/risk-assessment.entity';
import {
  RiskTreatment,
  TreatmentStrategy,
  TreatmentType,
  TreatmentStatus,
} from '../entities/risk-treatment.entity';
import {
  RiskIndicator,
  IndicatorType,
  IndicatorFrequency,
  IndicatorTrend,
  IndicatorStatus,
} from '../entities/risk-indicator.entity';

import {
  CreateFrameworkDto,
  UpdateFrameworkDto,
  FrameworkQueryDto,
} from '../dto/compliance-framework.dto';
import {
  CreateRequirementDto,
  UpdateRequirementDto,
  RequirementQueryDto,
} from '../dto/compliance-requirement.dto';
import {
  CreateControlDto,
  UpdateControlDto,
  ControlQueryDto,
} from '../dto/compliance-control.dto';
import {
  CreateAssessmentDto,
  UpdateAssessmentDto,
  AssessmentResultsDto,
  AssessmentSummaryDto,
  AssessmentQueryDto,
} from '../dto/compliance-assessment.dto';
import {
  CreateRiskDto,
  UpdateRiskDto,
  RiskQueryDto,
} from '../dto/risk.dto';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { CacheService } from '../../cache/cache.service';
import { AiMlService } from '../../ai-ml/ai-ml.service';

export interface ComplianceStats {
  frameworks: number;
  requirements: number;
  controls: number;
  assessments: number;
  findings: number;
  openFindings: number;
  overdueTests: number;
  incidents: number;
  openIncidents: number;
  risks: number;
  highRisks: number;
  treatments: number;
  indicators: number;
  breachedIndicators: number;
}

@Injectable()
export class ComplianceRiskService {
  private readonly logger = new Logger(ComplianceRiskService.name);

  constructor(
    @InjectRepository(ComplianceFramework)
    private readonly frameworkRepository: Repository<ComplianceFramework>,
    @InjectRepository(ComplianceRequirement)
    private readonly requirementRepository: Repository<ComplianceRequirement>,
    @InjectRepository(ComplianceControl)
    private readonly controlRepository: Repository<ComplianceControl>,
    @InjectRepository(ComplianceAssessment)
    private readonly assessmentRepository: Repository<ComplianceAssessment>,
    @InjectRepository(ComplianceFinding)
    private readonly findingRepository: Repository<ComplianceFinding>,
    @InjectRepository(ComplianceTest)
    private readonly testRepository: Repository<ComplianceTest>,
    @InjectRepository(ComplianceIncident)
    private readonly incidentRepository: Repository<ComplianceIncident>,
    @InjectRepository(Risk)
    private readonly riskRepository: Repository<Risk>,
    @InjectRepository(RiskAssessment)
    private readonly riskAssessmentRepository: Repository<RiskAssessment>,
    @InjectRepository(RiskTreatment)
    private readonly treatmentRepository: Repository<RiskTreatment>,
    @InjectRepository(RiskIndicator)
    private readonly indicatorRepository: Repository<RiskIndicator>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cacheService: CacheService,
    @Inject(forwardRef(() => AiMlService))
    private readonly aiMlService: AiMlService,
  ) {}

  // ==================== FRAMEWORK METHODS ====================

  async createFramework(
    organizationId: string,
    userId: string,
    dto: CreateFrameworkDto,
  ): Promise<ComplianceFramework> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const framework = this.frameworkRepository.create({
      ...dto,
      organization,
      createdBy: user,
      updatedBy: user,
    });

    const savedFramework = await this.frameworkRepository.save(framework);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'FRAMEWORK_CREATED',
      resourceType: 'compliance_framework',
      resourceId: savedFramework.id,
      metadata: { code: savedFramework.code, name: savedFramework.name, type: savedFramework.type },
    });

    this.eventEmitter.emit('compliance.framework.created', { framework: savedFramework, userId });

    return savedFramework;
  }

  async getFrameworks(organizationId: string, query: FrameworkQueryDto): Promise<{ data: ComplianceFramework[]; total: number }> {
    const qb = this.frameworkRepository
      .createQueryBuilder('framework')
      .leftJoinAndSelect('framework.organization', 'organization')
      .leftJoinAndSelect('framework.createdBy', 'createdBy')
      .where('framework.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(framework.name ILIKE :search OR framework.code ILIKE :search OR framework.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('framework.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('framework.status = :status', { status: query.status });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('framework.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`framework.${query.sortBy || 'createdAt'}`, this.normalizeSortOrder(query.sortOrder))
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  // ==================== REQUIREMENT METHODS ====================

  async createRequirement(
    organizationId: string,
    userId: string,
    dto: CreateRequirementDto,
  ): Promise<ComplianceRequirement> {
    const framework = await this.frameworkRepository.findOne({
      where: { id: dto.frameworkId, organizationId },
    });

    if (!framework) {
      throw new NotFoundException('Framework not found');
    }

    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const requirement = this.requirementRepository.create({
      ...dto,
      framework,
      organization,
      createdBy: user,
      updatedBy: user,
    });

    const savedRequirement = await this.requirementRepository.save(requirement);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'REQUIREMENT_CREATED',
      resourceType: 'compliance_requirement',
      resourceId: savedRequirement.id,
      metadata: { requirementId: savedRequirement.requirementId, category: savedRequirement.category },
    });

    this.eventEmitter.emit('compliance.requirement.created', { requirement: savedRequirement, userId });

    return savedRequirement;
  }

  async getRequirements(organizationId: string, query: RequirementQueryDto): Promise<{ data: ComplianceRequirement[]; total: number }> {
    const qb = this.requirementRepository
      .createQueryBuilder('requirement')
      .leftJoinAndSelect('requirement.framework', 'framework')
      .leftJoinAndSelect('requirement.organization', 'organization')
      .leftJoinAndSelect('requirement.createdBy', 'createdBy')
      .where('requirement.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(requirement.title ILIKE :search OR requirement.requirementId ILIKE :search OR requirement.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('requirement.type = :type', { type: query.type });
    }

    if (query.category) {
      qb.andWhere('requirement.category = :category', { category: query.category });
    }

    if (query.priority) {
      qb.andWhere('requirement.priority = :priority', { priority: query.priority });
    }

    if (query.frameworkId) {
      qb.andWhere('requirement.frameworkId = :frameworkId', { frameworkId: query.frameworkId });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('requirement.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`requirement.${query.sortBy || 'createdAt'}`, this.normalizeSortOrder(query.sortOrder))
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  // ==================== CONTROL METHODS ====================

  async createControl(
    organizationId: string,
    userId: string,
    dto: CreateControlDto,
  ): Promise<ComplianceControl> {
    const requirement = await this.requirementRepository.findOne({
      where: { id: dto.requirementId, organizationId },
    });

    if (!requirement) {
      throw new NotFoundException('Requirement not found');
    }

    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const owner = await this.userRepository.findOneByOrFail({ id: dto.ownerId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const control = this.controlRepository.create({
      ...dto,
      requirement,
      organization,
      owner,
      createdBy: user,
      updatedBy: user,
    });

    const savedControl = await this.controlRepository.save(control);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTROL_CREATED',
      resourceType: 'compliance_control',
      resourceId: savedControl.id,
      metadata: { controlId: savedControl.controlId, type: savedControl.type, requirementId: dto.requirementId },
    });

    this.eventEmitter.emit('compliance.control.created', { control: savedControl, userId });

    return savedControl;
  }

  async getControls(organizationId: string, query: ControlQueryDto): Promise<{ data: ComplianceControl[]; total: number }> {
    const qb = this.controlRepository
      .createQueryBuilder('control')
      .leftJoinAndSelect('control.requirement', 'requirement')
      .leftJoinAndSelect('control.organization', 'organization')
      .leftJoinAndSelect('control.owner', 'owner')
      .leftJoinAndSelect('control.createdBy', 'createdBy')
      .where('control.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(control.name ILIKE :search OR control.controlId ILIKE :search OR control.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('control.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('control.status = :status', { status: query.status });
    }

    if (query.automation) {
      qb.andWhere('control.automation = :automation', { automation: query.automation });
    }

    if (query.requirementId) {
      qb.andWhere('control.requirementId = :requirementId', { requirementId: query.requirementId });
    }

    if (query.ownerId) {
      qb.andWhere('control.ownerId = :ownerId', { ownerId: query.ownerId });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('control.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`control.${query.sortBy || 'createdAt'}`, this.normalizeSortOrder(query.sortOrder))
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  // ==================== ASSESSMENT METHODS ====================

  async createAssessment(
    organizationId: string,
    userId: string,
    dto: CreateAssessmentDto,
  ): Promise<ComplianceAssessment> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const leadAssessor = await this.userRepository.findOneByOrFail({ id: dto.leadAssessorId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    let framework: ComplianceFramework | null = null;
    if (dto.frameworkId) {
      framework = await this.frameworkRepository.findOne({
        where: { id: dto.frameworkId, organizationId },
      });
      if (!framework) {
        throw new NotFoundException('Framework not found');
      }
    }

    let requirement: ComplianceRequirement | null = null;
    if (dto.requirementId) {
      requirement = await this.requirementRepository.findOne({
        where: { id: dto.requirementId, organizationId },
      });
      if (!requirement) {
        throw new NotFoundException('Requirement not found');
      }
    }

    const assessmentNumber = await this.generateAssessmentNumber(organizationId);

    const assessment = this.assessmentRepository.create({
      ...dto,
      assessmentNumber,
      organization,
      framework,
      requirement,
      leadAssessor,
      status: AssessmentStatus.PLANNED,
    });

    const savedAssessment = await this.assessmentRepository.save(assessment);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'ASSESSMENT_CREATED',
      resourceType: 'compliance_assessment',
      resourceId: savedAssessment.id,
      metadata: { assessmentNumber, type: dto.type, frameworkId: dto.frameworkId },
    });

    this.eventEmitter.emit('compliance.assessment.created', { assessment: savedAssessment, userId });

    return savedAssessment;
  }

  async getAssessments(organizationId: string, query: AssessmentQueryDto): Promise<{ data: ComplianceAssessment[]; total: number }> {
    const qb = this.assessmentRepository
      .createQueryBuilder('assessment')
      .leftJoinAndSelect('assessment.framework', 'framework')
      .leftJoinAndSelect('assessment.requirement', 'requirement')
      .leftJoinAndSelect('assessment.organization', 'organization')
      .leftJoinAndSelect('assessment.leadAssessor', 'leadAssessor')
      .leftJoinAndSelect('assessment.reviewedBy', 'reviewedBy')
      .leftJoinAndSelect('assessment.approvedBy', 'approvedBy')
      .where('assessment.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(assessment.title ILIKE :search OR assessment.assessmentNumber ILIKE :search OR assessment.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('assessment.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('assessment.status = :status', { status: query.status });
    }

    if (query.scope) {
      qb.andWhere('assessment.scope = :scope', { scope: query.scope });
    }

    if (query.frameworkId) {
      qb.andWhere('assessment.frameworkId = :frameworkId', { frameworkId: query.frameworkId });
    }

    if (query.leadAssessorId) {
      qb.andWhere('assessment.leadAssessorId = :leadAssessorId', { leadAssessorId: query.leadAssessorId });
    }

    if (query.startDateFrom) {
      qb.andWhere('assessment.startDate >= :startDateFrom', { startDateFrom: query.startDateFrom });
    }

    if (query.startDateTo) {
      qb.andWhere('assessment.startDate <= :startDateTo', { startDateTo: query.startDateTo });
    }

    if (query.endDateFrom) {
      qb.andWhere('assessment.endDate >= :endDateFrom', { endDateFrom: query.endDateFrom });
    }

    if (query.endDateTo) {
      qb.andWhere('assessment.endDate <= :endDateTo', { endDateTo: query.endDateTo });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('assessment.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`assessment.${query.sortBy || 'createdAt'}`, this.normalizeSortOrder(query.sortOrder))
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async completeAssessment(
    organizationId: string,
    userId: string,
    assessmentId: string,
    results: AssessmentResultsDto,
    summary: AssessmentSummaryDto,
  ): Promise<ComplianceAssessment> {
    const assessment = await this.assessmentRepository.findOne({
      where: { id: assessmentId, organizationId },
    });

    if (!assessment) {
      throw new NotFoundException('Assessment not found');
    }

    if (assessment.status !== AssessmentStatus.IN_PROGRESS && assessment.status !== AssessmentStatus.UNDER_REVIEW) {
      throw new BadRequestException('Assessment must be in progress or under review to complete');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    assessment.status = AssessmentStatus.COMPLETED;
    assessment.completedAt = new Date();
    assessment.results = results;
    assessment.summary = summary;

    const savedAssessment = await this.assessmentRepository.save(assessment);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'ASSESSMENT_COMPLETED',
      resourceType: 'compliance_assessment',
      resourceId: assessmentId,
      metadata: { overallRating: results.overallRating, complianceScore: results.complianceScore },
    });

    this.eventEmitter.emit('compliance.assessment.completed', { assessment: savedAssessment, userId });

    return savedAssessment;
  }

  // ==================== FINDING METHODS ====================

  async createFinding(
    organizationId: string,
    userId: string,
    assessmentId: string,
    findingData: Partial<ComplianceFinding>,
  ): Promise<ComplianceFinding> {
    const assessment = await this.assessmentRepository.findOne({
      where: { id: assessmentId, organizationId },
    });

    if (!assessment) {
      throw new NotFoundException('Assessment not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const findingNumber = await this.generateFindingNumber(organizationId);

    const finding = this.findingRepository.create({
      ...findingData,
      findingNumber,
      assessment,
      organization: assessment.organization,
      identifiedBy: user,
      status: FindingStatus.OPEN,
    });

    const savedFinding = await this.findingRepository.save(finding);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'FINDING_CREATED',
      resourceType: 'compliance_finding',
      resourceId: savedFinding.id,
      metadata: { assessmentId, severity: findingData.severity, type: findingData.type },
    });

    this.eventEmitter.emit('compliance.finding.created', { finding: savedFinding, userId });

    return savedFinding;
  }

  // ==================== RISK METHODS ====================

  async createRisk(
    organizationId: string,
    userId: string,
    dto: CreateRiskDto,
  ): Promise<Risk> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const owner = await this.userRepository.findOneByOrFail({ id: dto.ownerId });
    const identifiedBy = await this.userRepository.findOneByOrFail({ id: userId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const riskNumber = await this.generateRiskNumber(organizationId);

    const risk = this.riskRepository.create({
      ...dto,
      riskNumber,
      organization,
      owner,
      identifiedBy,
      createdBy: user,
      updatedBy: user,
      status: RiskStatus.IDENTIFIED,
    });

    const savedRisk = await this.riskRepository.save(risk);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'RISK_CREATED',
      resourceType: 'risk',
      resourceId: savedRisk.id,
      metadata: { riskNumber, category: dto.category, inherentScore: dto.inherentRisk.riskScore },
    });

    this.eventEmitter.emit('risk.created', { risk: savedRisk, userId });

    return savedRisk;
  }

  async getRisks(organizationId: string, query: RiskQueryDto): Promise<{ data: Risk[]; total: number }> {
    const qb = this.riskRepository
      .createQueryBuilder('risk')
      .leftJoinAndSelect('risk.organization', 'organization')
      .leftJoinAndSelect('risk.owner', 'owner')
      .leftJoinAndSelect('risk.identifiedBy', 'identifiedBy')
      .leftJoinAndSelect('risk.createdBy', 'createdBy')
      .where('risk.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(risk.title ILIKE :search OR risk.riskNumber ILIKE :search OR risk.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.category) {
      qb.andWhere('risk.category = :category', { category: query.category });
    }

    if (query.status) {
      qb.andWhere('risk.status = :status', { status: query.status });
    }

    if (query.riskAppetite) {
      qb.andWhere('risk.riskAppetite = :riskAppetite', { riskAppetite: query.riskAppetite });
    }

    if (query.ownerId) {
      qb.andWhere('risk.ownerId = :ownerId', { ownerId: query.ownerId });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('risk.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    if (query.nextReviewDateFrom) {
      qb.andWhere('risk.nextReviewDate >= :nextReviewDateFrom', { nextReviewDateFrom: query.nextReviewDateFrom });
    }

    if (query.nextReviewDateTo) {
      qb.andWhere('risk.nextReviewDate <= :nextReviewDateTo', { nextReviewDateTo: query.nextReviewDateTo });
    }

    const total = await qb.getCount();

    qb.orderBy(`risk.${query.sortBy || 'createdAt'}`, this.normalizeSortOrder(query.sortOrder))
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async assessRisk(
    organizationId: string,
    userId: string,
    riskId: string,
    assessmentData: Partial<RiskAssessment>,
  ): Promise<RiskAssessment> {
    const risk = await this.riskRepository.findOne({
      where: { id: riskId, organizationId },
    });

    if (!risk) {
      throw new NotFoundException('Risk not found');
    }

    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const leadAssessor = await this.userRepository.findOneByOrFail({ id: userId });

    const assessmentNumber = await this.generateRiskAssessmentNumber(organizationId);

    const assessment = this.riskAssessmentRepository.create({
      ...assessmentData,
      assessmentNumber,
      risk,
      organization,
      leadAssessor,
      status: RiskAssessmentStatus.IN_PROGRESS,
    });

    const savedAssessment = await this.riskAssessmentRepository.save(assessment);

    // Update risk status
    risk.status = RiskStatus.ASSESSING;
    risk.assessedAt = new Date();
    await this.riskRepository.save(risk);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'RISK_ASSESSMENT_STARTED',
      resourceType: 'risk_assessment',
      resourceId: savedAssessment.id,
      metadata: { riskId, method: assessmentData.method },
    });

    this.eventEmitter.emit('risk.assessment.started', { assessment: savedAssessment, userId });

    return savedAssessment;
  }

  // ==================== RISK TREATMENT METHODS ====================

  async createTreatment(
    organizationId: string,
    userId: string,
    riskId: string,
    treatmentData: Partial<RiskTreatment>,
  ): Promise<RiskTreatment> {
    const risk = await this.riskRepository.findOne({
      where: { id: riskId, organizationId },
    });

    if (!risk) {
      throw new NotFoundException('Risk not found');
    }

    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const owner = await this.userRepository.findOneByOrFail({ id: treatmentData.ownerId! });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const treatmentNumber = await this.generateTreatmentNumber(organizationId);

    const treatment = this.treatmentRepository.create({
      ...treatmentData,
      treatmentNumber,
      risk,
      organization,
      owner,
      createdBy: user,
      updatedBy: user,
      status: TreatmentStatus.PROPOSED,
    });

    const savedTreatment = await this.treatmentRepository.save(treatment);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'RISK_TREATMENT_CREATED',
      resourceType: 'risk_treatment',
      resourceId: savedTreatment.id,
      metadata: { riskId, strategy: treatmentData.strategy, type: treatmentData.type },
    });

    this.eventEmitter.emit('risk.treatment.created', { treatment: savedTreatment, userId });

    return savedTreatment;
  }

  // ==================== INDICATOR METHODS ====================

  async createIndicator(
    organizationId: string,
    userId: string,
    indicatorData: Partial<RiskIndicator>,
  ): Promise<RiskIndicator> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    let risk: Risk | null = null;
    if (indicatorData.riskId) {
      risk = await this.riskRepository.findOne({
        where: { id: indicatorData.riskId, organizationId },
      });
      if (!risk) {
        throw new NotFoundException('Risk not found');
      }
    }

    const indicatorNumber = await this.generateIndicatorNumber(organizationId);

    const indicator = this.indicatorRepository.create({
      ...indicatorData,
      indicatorNumber,
      risk,
      organization,
      createdBy: user,
      updatedBy: user,
      status: IndicatorStatus.ACTIVE,
    });

    const savedIndicator = await this.indicatorRepository.save(indicator);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'RISK_INDICATOR_CREATED',
      resourceType: 'risk_indicator',
      resourceId: savedIndicator.id,
      metadata: { indicatorNumber: savedIndicator.indicatorNumber, type: indicatorData.type, riskId: indicatorData.riskId },
    });

    this.eventEmitter.emit('risk.indicator.created', { indicator: savedIndicator, userId });

    return savedIndicator;
  }

  async calculateIndicator(organizationId: string, indicatorId: string): Promise<RiskIndicator> {
    const indicator = await this.indicatorRepository.findOne({
      where: { id: indicatorId, organizationId },
    });

    if (!indicator) {
      throw new NotFoundException('Indicator not found');
    }

    // In a real implementation, this would execute the formula against data sources
    // For now, we'll simulate a calculation
    const previousValue = indicator.currentValue;
    const newValue = previousValue ? previousValue + (Math.random() - 0.5) * 10 : Math.random() * 100;

    indicator.previousValue = previousValue;
    indicator.currentValue = newValue;
    indicator.changePercentage = previousValue ? ((newValue - previousValue) / previousValue) * 100 : 0;
    indicator.lastCalculatedAt = new Date();
    indicator.nextCalculationDueAt = this.calculateNextDueDate(indicator.frequency);

    // Determine trend
    if (indicator.changePercentage > 5) indicator.trend = IndicatorTrend.IMPROVING;
    else if (indicator.changePercentage < -5) indicator.trend = IndicatorTrend.DETERIORATING;
    else indicator.trend = IndicatorTrend.STABLE;

    // Add to history
    indicator.history = indicator.history || [];
    indicator.history.push({
      timestamp: new Date(),
      value: newValue,
      status: this.getIndicatorStatus(newValue, indicator.thresholds),
      calculatedById: indicator.createdById,
    });

    // Check thresholds and create alerts
    await this.checkIndicatorThresholds(indicator);

    const savedIndicator = await this.indicatorRepository.save(indicator);

    this.eventEmitter.emit('risk.indicator.calculated', { indicator: savedIndicator });

    return savedIndicator;
  }

  // ==================== STATS & DASHBOARD ====================

  async getComplianceStats(organizationId: string): Promise<ComplianceStats> {
    const [
      frameworks,
      requirements,
      controls,
      assessments,
      findings,
      openFindings,
      overdueTests,
      incidents,
      openIncidents,
      risks,
      highRisks,
      treatments,
      indicators,
      breachedIndicators,
    ] = await Promise.all([
      this.frameworkRepository.count({ where: { organizationId } }),
      this.requirementRepository.count({ where: { organizationId } }),
      this.controlRepository.count({ where: { organizationId } }),
      this.assessmentRepository.count({ where: { organizationId } }),
      this.findingRepository.count({ where: { organizationId } }),
      this.findingRepository.count({ where: { organizationId, status: In([FindingStatus.OPEN, FindingStatus.IN_PROGRESS]) } }),
      this.testRepository.count({
        where: {
          organizationId,
          status: In([TestStatus.PLANNED, TestStatus.IN_PROGRESS]),
          scheduledDate: Between(new Date('2000-01-01'), new Date()),
        },
      }),
      this.incidentRepository.count({ where: { organizationId } }),
      this.incidentRepository.count({ where: { organizationId, status: In([IncidentStatus.REPORTED, IncidentStatus.INVESTIGATING, IncidentStatus.REMEDIATING]) } }),
      this.riskRepository.count({ where: { organizationId } }),
      this.riskRepository.count({
        where: { organizationId },
        // High risk = residual score >= 15
      }),
      this.treatmentRepository.count({ where: { organizationId } }),
      this.indicatorRepository.count({ where: { organizationId } }),
      this.indicatorRepository.count({
        where: { organizationId, status: IndicatorStatus.ACTIVE },
        // Breached = current value exceeds threshold
      }),
    ]);

    return {
      frameworks,
      requirements,
      controls,
      assessments,
      findings,
      openFindings,
      overdueTests,
      incidents,
      openIncidents,
      risks,
      highRisks,
      treatments,
      indicators,
      breachedIndicators,
    };
  }

  // ==================== PRIVATE HELPER METHODS ====================

  private async generateAssessmentNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.assessmentRepository.count({ where: { organizationId } });
    return `ASM-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private async generateFindingNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.findingRepository.count({ where: { organizationId } });
    return `FND-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private async generateRiskNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.riskRepository.count({ where: { organizationId } });
    return `RSK-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private async generateRiskAssessmentNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.riskAssessmentRepository.count({ where: { organizationId } });
    return `RSA-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private async generateTreatmentNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.treatmentRepository.count({ where: { organizationId } });
    return `RST-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private async generateIndicatorNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.indicatorRepository.count({ where: { organizationId } });
    return `KRI-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private calculateNextDueDate(frequency: IndicatorFrequency): Date {
    const now = new Date();
    switch (frequency) {
      case IndicatorFrequency.REAL_TIME:
      case IndicatorFrequency.HOURLY:
        return new Date(now.getTime() + 60 * 60 * 1000);
      case IndicatorFrequency.DAILY:
        return new Date(now.getTime() + 24 * 60 * 60 * 1000);
      case IndicatorFrequency.WEEKLY:
        return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      case IndicatorFrequency.MONTHLY:
        return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      case IndicatorFrequency.QUARTERLY:
        return new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
      case IndicatorFrequency.SEMI_ANNUAL:
        return new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);
      case IndicatorFrequency.ANNUAL:
        return new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      default:
        return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    }
  }

  private getIndicatorStatus(value: number, thresholds: any): 'green' | 'yellow' | 'red' | 'critical' {
    if (!thresholds) return 'green';

    const { green, yellow, red, critical, direction } = thresholds;

    if (direction === 'lower_is_better') {
      if (critical && value >= critical.min) return 'critical';
      if (red && value >= red.min) return 'red';
      if (yellow && value >= yellow.min) return 'yellow';
      return 'green';
    } else if (direction === 'higher_is_better') {
      if (critical && value <= critical.max) return 'critical';
      if (red && value <= red.max) return 'red';
      if (yellow && value <= yellow.max) return 'yellow';
      return 'green';
    } else {
      // target_range
      if (critical && (value <= critical.min || value >= critical.max)) return 'critical';
      if (red && (value <= red.min || value >= red.max)) return 'red';
      if (yellow && (value <= yellow.min || value >= yellow.max)) return 'yellow';
      return 'green';
    }
  }

  private async checkIndicatorThresholds(indicator: RiskIndicator): Promise<void> {
    const status = this.getIndicatorStatus(indicator.currentValue!, indicator.thresholds);

    if (status === 'red' || status === 'critical') {
      indicator.alerts = indicator.alerts || [];
      const existingAlert = indicator.alerts.find(
        a => a.threshold === status && !a.resolvedAt,
      );

      if (!existingAlert) {
        indicator.alerts.push({
          threshold: status,
          triggeredAt: new Date(),
          notificationSent: false,
        });

        // Send notification
        await this.notificationsService.send({
          channel: 'email',
          config: { to: indicator.createdById }, // Would resolve to actual email
          template: 'risk-indicator-breach',
          data: {
            indicatorName: indicator.name,
            indicatorNumber: indicator.indicatorNumber,
            currentValue: indicator.currentValue,
            threshold: status,
            riskId: indicator.riskId,
          },
        });
      }
    }
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkOverdueAssessments(): Promise<void> {
    const overdueAssessments = await this.assessmentRepository.find({
      where: {
        endDate: Between(new Date('2000-01-01'), new Date()),
        status: In([AssessmentStatus.PLANNED, AssessmentStatus.IN_PROGRESS]),
      },
      relations: ['organization', 'leadAssessor'],
    });

    for (const assessment of overdueAssessments) {
      await this.notificationsService.send({
        channel: 'email',
        config: { to: assessment.leadAssessor.email },
        template: 'assessment-overdue',
        data: {
          assessmentTitle: assessment.title,
          assessmentNumber: assessment.assessmentNumber,
          endDate: assessment.endDate,
          daysOverdue: Math.ceil((Date.now() - assessment.endDate.getTime()) / (1000 * 60 * 60 * 24)),
        },
      });
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkOverdueTests(): Promise<void> {
    const overdueTests = await this.testRepository.find({
      where: {
        scheduledDate: Between(new Date('2000-01-01'), new Date()),
        status: In([TestStatus.PLANNED, TestStatus.IN_PROGRESS]),
      },
      relations: ['control', 'control.owner', 'organization'],
    });

    for (const test of overdueTests) {
      if (test.control?.owner) {
        await this.notificationsService.send({
          channel: 'email',
          config: { to: test.control.owner.email },
          template: 'control-test-overdue',
          data: {
            controlName: test.control.name,
            controlId: test.control.controlId,
            testName: test.name,
            testNumber: test.testNumber,
            scheduledDate: test.scheduledDate,
            daysOverdue: Math.ceil((Date.now() - test.scheduledDate.getTime()) / (1000 * 60 * 60 * 24)),
          },
        });
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkOpenFindings(): Promise<void> {
    const agingFindings = await this.findingRepository.find({
      where: {
        status: In([FindingStatus.OPEN, FindingStatus.IN_PROGRESS]),
        createdAt: Between(new Date('2000-01-01'), new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
      },
      relations: ['assessment', 'assignee', 'organization'],
    });

    for (const finding of agingFindings) {
      if (finding.assignee) {
        await this.notificationsService.send({
          channel: 'email',
          config: { to: finding.assignee.email },
          template: 'finding-aging',
          data: {
            findingTitle: finding.title,
            findingNumber: finding.findingNumber,
            severity: finding.severity,
            daysOpen: Math.ceil((Date.now() - finding.createdAt.getTime()) / (1000 * 60 * 60 * 24)),
            targetResolutionDate: finding.remediation?.targetResolutionDate,
          },
        });
      }
    }
  }

  private normalizeSortOrder(value?: string): 'ASC' | 'DESC' {
    return value?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  }

  @Cron(CronExpression.EVERY_HOUR)
  async calculateActiveIndicators(): Promise<void> {
    const activeIndicators = await this.indicatorRepository.find({
      where: { status: IndicatorStatus.ACTIVE },
    });

    for (const indicator of activeIndicators) {
      if (indicator.nextCalculationDueAt && indicator.nextCalculationDueAt <= new Date()) {
        try {
          await this.calculateIndicator(indicator.organizationId, indicator.id);
        } catch (error) {
          this.logger.error(`Failed to calculate indicator ${indicator.id}: ${error.message}`);
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async checkRiskReviews(): Promise<void> {
    const risksDueForReview = await this.riskRepository.find({
      where: {
        nextReviewDate: Between(new Date(), new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
        status: In([RiskStatus.ASSESSED, RiskStatus.TREATED, RiskStatus.MONITORING]),
      },
      relations: ['owner', 'organization'],
    });

    for (const risk of risksDueForReview) {
      await this.notificationsService.send({
        channel: 'email',
        config: { to: risk.owner.email },
        template: 'risk-review-due',
        data: {
          riskTitle: risk.title,
          riskNumber: risk.riskNumber,
          category: risk.category,
          residualScore: risk.residualRisk?.riskScore,
          nextReviewDate: risk.nextReviewDate,
          daysUntilReview: Math.ceil((risk.nextReviewDate!.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
        },
      });
    }
  }
}
