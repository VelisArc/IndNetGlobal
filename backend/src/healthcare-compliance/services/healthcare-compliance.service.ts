import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, ILike, Between } from 'typeorm';
import { HealthcareComplianceProgram, HealthcareRegulation, ComplianceStatus } from '../entities/healthcare-compliance.entity';
import { HealthcareComplianceControl } from '../entities/healthcare-compliance.entity';
import { HealthcareComplianceEvidence } from '../entities/healthcare-compliance.entity';
import { HealthcareRiskAssessment, RiskLevel } from '../entities/healthcare-compliance.entity';
import { HealthcareIncident } from '../entities/healthcare-compliance.entity';
import { HealthcareDataInventory, DataClassification } from '../entities/healthcare-compliance.entity';
import { HealthcareBusinessAssociateAgreement } from '../entities/healthcare-compliance.entity';
import { HealthcareTrainingRecord } from '../entities/healthcare-compliance.entity';
import { HealthcareAuditLog } from '../entities/healthcare-compliance.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CreateComplianceProgramDto, CreateControlDto, CreateEvidenceDto, CreateRiskAssessmentDto, CreateIncidentDto, CreateDataInventoryDto, CreateBAADto, CreateTrainingRecordDto } from '../dto/create-healthcare-compliance.dto';

@Injectable()
export class HealthcareComplianceService {
  constructor(
    @InjectRepository(HealthcareComplianceProgram)
    private readonly programRepository: Repository<HealthcareComplianceProgram>,
    @InjectRepository(HealthcareComplianceControl)
    private readonly controlRepository: Repository<HealthcareComplianceControl>,
    @InjectRepository(HealthcareComplianceEvidence)
    private readonly evidenceRepository: Repository<HealthcareComplianceEvidence>,
    @InjectRepository(HealthcareRiskAssessment)
    private readonly riskAssessmentRepository: Repository<HealthcareRiskAssessment>,
    @InjectRepository(HealthcareIncident)
    private readonly incidentRepository: Repository<HealthcareIncident>,
    @InjectRepository(HealthcareDataInventory)
    private readonly dataInventoryRepository: Repository<HealthcareDataInventory>,
    @InjectRepository(HealthcareBusinessAssociateAgreement)
    private readonly baaRepository: Repository<HealthcareBusinessAssociateAgreement>,
    @InjectRepository(HealthcareTrainingRecord)
    private readonly trainingRepository: Repository<HealthcareTrainingRecord>,
    @InjectRepository(HealthcareAuditLog)
    private readonly auditLogRepository: Repository<HealthcareAuditLog>,
  ) {}

  // ==================== Compliance Programs ====================

  async createProgram(
    organizationId: string,
    userId: string,
    createProgramDto: CreateComplianceProgramDto,
  ): Promise<HealthcareComplianceProgram> {
    const program = this.programRepository.create({
      ...createProgramDto,
      organizationId,
      assessedById: userId,
      status: ComplianceStatus.NOT_ASSESSED,
    });
    return this.programRepository.save(program);
  }

  async findPrograms(
    organizationId: string,
    filters: { status?: ComplianceStatus; regulation?: HealthcareRegulation; page?: number; limit?: number } = {},
  ): Promise<{ data: HealthcareComplianceProgram[]; total: number }> {
    const query = this.programRepository
      .createQueryBuilder('program')
      .where('program.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('program.status = :status', { status: filters.status });
    }
    if (filters.regulation) {
      query.andWhere(':regulation = ANY(program.regulations)', { regulation: filters.regulation });
    }

    query.orderBy('program.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findProgramById(organizationId: string, programId: string): Promise<HealthcareComplianceProgram> {
    const program = await this.programRepository.findOne({
      where: { id: programId, organizationId },
      relations: ['organization', 'assessedBy', 'controls', 'riskAssessments', 'incidents'],
    });
    if (!program) throw new NotFoundException('Compliance program not found');
    return program;
  }

  async updateProgram(
    organizationId: string,
    programId: string,
    updateData: Partial<HealthcareComplianceProgram>,
  ): Promise<HealthcareComplianceProgram> {
    const program = await this.findProgramById(organizationId, programId);
    Object.assign(program, updateData);
    return this.programRepository.save(program);
  }

  async assessProgram(
    organizationId: string,
    programId: string,
    userId: string,
    assessmentResults: Record<string, any>,
    overallScore: number,
    status: ComplianceStatus,
  ): Promise<HealthcareComplianceProgram> {
    const program = await this.findProgramById(organizationId, programId);
    program.assessmentResults = assessmentResults;
    program.overallScore = overallScore;
    program.status = status;
    program.assessedById = userId;
    program.assessmentDate = new Date();
    program.nextAssessmentDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year
    return this.programRepository.save(program);
  }

  // ==================== Controls ====================

  async createControl(
    organizationId: string,
    programId: string,
    createControlDto: CreateControlDto,
  ): Promise<HealthcareComplianceControl> {
    const program = await this.findProgramById(organizationId, programId);
    const control = this.controlRepository.create({
      ...createControlDto,
      programId,
    });
    return this.controlRepository.save(control);
  }

  async findControls(
    organizationId: string,
    programId: string,
    filters: { status?: ComplianceStatus; regulation?: HealthcareRegulation; riskLevel?: RiskLevel; page?: number; limit?: number } = {},
  ): Promise<{ data: HealthcareComplianceControl[]; total: number }> {
    const query = this.controlRepository
      .createQueryBuilder('control')
      .where('control.programId = :programId', { programId });

    if (filters.status) {
      query.andWhere('control.status = :status', { status: filters.status });
    }
    if (filters.regulation) {
      query.andWhere('control.regulation = :regulation', { regulation: filters.regulation });
    }
    if (filters.riskLevel) {
      query.andWhere('control.riskLevel = :riskLevel', { riskLevel: filters.riskLevel });
    }

    query.orderBy('control.controlId', 'ASC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async testControl(
    controlId: string,
    userId: string,
    testResults: Record<string, any>,
    status: ComplianceStatus,
  ): Promise<HealthcareComplianceControl> {
    const control = await this.controlRepository.findOne({ where: { id: controlId } });
    if (!control) throw new NotFoundException('Control not found');

    control.testedById = userId;
    control.lastTestedAt = new Date();
    control.testResults = testResults;
    control.status = status;
    control.nextTestDueAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year

    if (status === ComplianceStatus.NON_COMPLIANT || status === ComplianceStatus.PARTIALLY_COMPLIANT) {
      // Create remediation plan placeholder
      control.remediationPlan = {
        required: true,
        createdAt: new Date(),
        description: 'Remediation required based on test results',
      };
    }

    return this.controlRepository.save(control);
  }

  // ==================== Evidence ====================

  async createEvidence(
    controlId: string,
    userId: string,
    createEvidenceDto: CreateEvidenceDto,
  ): Promise<HealthcareComplianceEvidence> {
    const evidence = this.evidenceRepository.create({
      ...createEvidenceDto,
      controlId,
      collectedById: userId,
      collectedAt: new Date(),
      status: 'draft',
    });
    return this.evidenceRepository.save(evidence);
  }

  async findEvidence(controlId: string): Promise<HealthcareComplianceEvidence[]> {
    return this.evidenceRepository.find({
      where: { controlId },
      relations: ['collectedBy', 'reviewedBy'],
      order: { createdAt: 'DESC' },
    });
  }

  async reviewEvidence(
    evidenceId: string,
    userId: string,
    status: 'approved' | 'rejected',
    reviewNotes?: string,
  ): Promise<HealthcareComplianceEvidence> {
    const evidence = await this.evidenceRepository.findOne({ where: { id: evidenceId } });
    if (!evidence) throw new NotFoundException('Evidence not found');

    evidence.reviewedById = userId;
    evidence.reviewedAt = new Date();
    evidence.status = status;
    evidence.reviewNotes = reviewNotes;
    return this.evidenceRepository.save(evidence);
  }

  // ==================== Risk Assessments ====================

  async createRiskAssessment(
    organizationId: string,
    programId: string,
    createRiskAssessmentDto: CreateRiskAssessmentDto,
  ): Promise<HealthcareRiskAssessment> {
    const program = await this.findProgramById(organizationId, programId);
    const riskAssessment = this.riskAssessmentRepository.create({
      ...createRiskAssessmentDto,
      programId,
      status: 'identified',
    });
    return this.riskAssessmentRepository.save(riskAssessment);
  }

  async findRiskAssessments(
    organizationId: string,
    programId: string,
    filters: { status?: string; riskLevel?: RiskLevel; page?: number; limit?: number } = {},
  ): Promise<{ data: HealthcareRiskAssessment[]; total: number }> {
    const query = this.riskAssessmentRepository
      .createQueryBuilder('risk')
      .where('risk.programId = :programId', { programId });

    if (filters.status) {
      query.andWhere('risk.status = :status', { status: filters.status });
    }
    if (filters.riskLevel) {
      query.andWhere('risk.riskLevel = :riskLevel', { riskLevel: filters.riskLevel });
    }

    query.orderBy('risk.riskScore', 'DESC').addOrderBy('risk.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateRiskAssessmentStatus(
    riskId: string,
    status: string,
    treatmentPlan?: Record<string, any>,
  ): Promise<HealthcareRiskAssessment> {
    const risk = await this.riskAssessmentRepository.findOne({ where: { id: riskId } });
    if (!risk) throw new NotFoundException('Risk assessment not found');

    risk.status = status;
    if (treatmentPlan) risk.treatmentPlan = treatmentPlan;
    if (status === 'treated' || status === 'closed') {
      risk.reviewDate = new Date();
      risk.nextReviewDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    }
    return this.riskAssessmentRepository.save(risk);
  }

  // ==================== Incidents ====================

  async createIncident(
    organizationId: string,
    programId: string,
    userId: string,
    createIncidentDto: CreateIncidentDto,
  ): Promise<HealthcareIncident> {
    const program = await this.findProgramById(organizationId, programId);
    
    // Generate incident number
    const count = await this.incidentRepository.count({ where: { programId } });
    const incidentNumber = `INC-${programId.slice(0, 8)}-${String(count + 1).padStart(4, '0')}`;

    const incident = this.incidentRepository.create({
      ...createIncidentDto,
      programId,
      incidentNumber,
      reportedById: userId,
      reportedAt: new Date(),
      status: 'reported',
    });
    return this.incidentRepository.save(incident);
  }

  async findIncidents(
    organizationId: string,
    programId: string,
    filters: { status?: string; severity?: string; incidentType?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: HealthcareIncident[]; total: number }> {
    const query = this.incidentRepository
      .createQueryBuilder('incident')
      .where('incident.programId = :programId', { programId });

    if (filters.status) {
      query.andWhere('incident.status = :status', { status: filters.status });
    }
    if (filters.severity) {
      query.andWhere('incident.severity = :severity', { severity: filters.severity });
    }
    if (filters.incidentType) {
      query.andWhere('incident.incidentType = :incidentType', { incidentType: filters.incidentType });
    }

    query.orderBy('incident.detectedAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateIncidentStatus(
    incidentId: string,
    status: string,
    updateData: Partial<HealthcareIncident> = {},
  ): Promise<HealthcareIncident> {
    const incident = await this.incidentRepository.findOne({ where: { id: incidentId } });
    if (!incident) throw new NotFoundException('Incident not found');

    incident.status = status;
    Object.assign(incident, updateData);

    if (status === 'contained') incident.containedAt = new Date();
    if (status === 'resolved') incident.resolvedAt = new Date();
    if (status === 'closed') incident.resolvedAt = incident.resolvedAt || new Date();

    return this.incidentRepository.save(incident);
  }

  // ==================== Data Inventory ====================

  async createDataInventory(
    organizationId: string,
    createDataInventoryDto: CreateDataInventoryDto,
  ): Promise<HealthcareDataInventory> {
    const inventory = this.dataInventoryRepository.create({
      ...createDataInventoryDto,
      organizationId,
    });
    return this.dataInventoryRepository.save(inventory);
  }

  async findDataInventory(
    organizationId: string,
    filters: { dataClassification?: DataClassification; systemName?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: HealthcareDataInventory[]; total: number }> {
    const query = this.dataInventoryRepository
      .createQueryBuilder('inventory')
      .where('inventory.organizationId = :organizationId', { organizationId });

    if (filters.dataClassification) {
      query.andWhere('inventory.dataClassification = :dataClassification', { dataClassification: filters.dataClassification });
    }
    if (filters.systemName) {
      query.andWhere('inventory.systemName ILIKE :systemName', { systemName: `%${filters.systemName}%` });
    }

    query.orderBy('inventory.systemName', 'ASC').addOrderBy('inventory.dataElementName', 'ASC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findPHIData(organizationId: string): Promise<HealthcareDataInventory[]> {
    return this.dataInventoryRepository.find({
      where: { organizationId, dataClassification: In([DataClassification.PHI, DataClassification.PII]) },
      order: { systemName: 'ASC' },
    });
  }

  // ==================== Business Associate Agreements ====================

  async createBAA(
    organizationId: string,
    createBAADto: CreateBAADto,
  ): Promise<HealthcareBusinessAssociateAgreement> {
    const baa = this.baaRepository.create({
      ...createBAADto,
      organizationId,
    });
    return this.baaRepository.save(baa);
  }

  async findBAAs(
    organizationId: string,
    filters: { status?: string; baaType?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: HealthcareBusinessAssociateAgreement[]; total: number }> {
    const query = this.baaRepository
      .createQueryBuilder('baa')
      .where('baa.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('baa.status = :status', { status: filters.status });
    }
    if (filters.baaType) {
      query.andWhere('baa.baaType = :baaType', { baaType: filters.baaType });
    }

    query.orderBy('baa.effectiveDate', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async getExpiringBAAs(organizationId: string, days: number = 90): Promise<HealthcareBusinessAssociateAgreement[]> {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + days);
    
    return this.baaRepository
      .createQueryBuilder('baa')
      .where('baa.organizationId = :organizationId', { organizationId })
      .andWhere('baa.status = :status', { status: 'active' })
      .andWhere('baa.expirationDate IS NOT NULL')
      .andWhere('baa.expirationDate <= :futureDate', { futureDate })
      .getMany();
  }

  // ==================== Training Records ====================

  async createTrainingRecord(
    organizationId: string,
    createTrainingRecordDto: CreateTrainingRecordDto,
  ): Promise<HealthcareTrainingRecord> {
    const training = this.trainingRepository.create({
      ...createTrainingRecordDto,
      organizationId,
    });
    return this.trainingRepository.save(training);
  }

  async findTrainingRecords(
    organizationId: string,
    filters: { userId?: string; trainingType?: string; status?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: HealthcareTrainingRecord[]; total: number }> {
    const query = this.trainingRepository
      .createQueryBuilder('training')
      .where('training.organizationId = :organizationId', { organizationId });

    if (filters.userId) {
      query.andWhere('training.userId = :userId', { userId: filters.userId });
    }
    if (filters.trainingType) {
      query.andWhere('training.trainingType = :trainingType', { trainingType: filters.trainingType });
    }
    if (filters.status) {
      query.andWhere('training.status = :status', { status: filters.status });
    }

    query.orderBy('training.dueDate', 'ASC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async completeTraining(
    trainingId: string,
    score?: number,
  ): Promise<HealthcareTrainingRecord> {
    const training = await this.trainingRepository.findOne({ where: { id: trainingId } });
    if (!training) throw new NotFoundException('Training record not found');

    training.status = 'completed';
    training.completedDate = new Date();
    if (score !== undefined) training.score = score;
    return this.trainingRepository.save(training);
  }

  async getOverdueTraining(organizationId: string): Promise<HealthcareTrainingRecord[]> {
    return this.trainingRepository
      .createQueryBuilder('training')
      .where('training.organizationId = :organizationId', { organizationId })
      .andWhere('training.status IN (:...statuses)', { statuses: ['assigned', 'in_progress'] })
      .andWhere('training.dueDate < :now', { now: new Date() })
      .getMany();
  }

  // ==================== Audit Logs ====================

  async logAuditEvent(
    organizationId: string,
    eventData: Partial<HealthcareAuditLog>,
  ): Promise<HealthcareAuditLog> {
    const auditLog = this.auditLogRepository.create({
      ...eventData,
      organizationId,
      timestamp: new Date(),
    });
    return this.auditLogRepository.save(auditLog);
  }

  async findAuditLogs(
    organizationId: string,
    filters: { userId?: string; eventType?: string; startDate?: Date; endDate?: Date; phiAccessed?: boolean; page?: number; limit?: number } = {},
  ): Promise<{ data: HealthcareAuditLog[]; total: number }> {
    const query = this.auditLogRepository
      .createQueryBuilder('audit')
      .where('audit.organizationId = :organizationId', { organizationId });

    if (filters.userId) {
      query.andWhere('audit.userId = :userId', { userId: filters.userId });
    }
    if (filters.eventType) {
      query.andWhere('audit.eventType = :eventType', { eventType: filters.eventType });
    }
    if (filters.startDate) {
      query.andWhere('audit.timestamp >= :startDate', { startDate: filters.startDate });
    }
    if (filters.endDate) {
      query.andWhere('audit.timestamp <= :endDate', { endDate: filters.endDate });
    }
    if (filters.phiAccessed !== undefined) {
      query.andWhere('audit.phiAccessed = :phiAccessed', { phiAccessed: filters.phiAccessed });
    }

    query.orderBy('audit.timestamp', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 100;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ==================== Compliance Dashboard ====================

  async getComplianceDashboard(organizationId: string): Promise<any> {
    const programs = await this.programRepository.find({ where: { organizationId } });
    const totalPrograms = programs.length;
    const compliantPrograms = programs.filter(p => p.status === ComplianceStatus.COMPLIANT).length;
    const nonCompliantPrograms = programs.filter(p => p.status === ComplianceStatus.NON_COMPLIANT).length;
    const inProgressPrograms = programs.filter(p => p.status === ComplianceStatus.IN_PROGRESS).length;

    const controls = await this.controlRepository
      .createQueryBuilder('control')
      .innerJoin('control.program', 'program')
      .where('program.organizationId = :organizationId', { organizationId })
      .getMany();

    const totalControls = controls.length;
    const compliantControls = controls.filter(c => c.status === ComplianceStatus.COMPLIANT).length;
    const nonCompliantControls = controls.filter(c => c.status === ComplianceStatus.NON_COMPLIANT).length;
    const overdueControls = controls.filter(c => c.nextTestDueAt && c.nextTestDueAt < new Date()).length;

    const openIncidents = await this.incidentRepository
      .createQueryBuilder('incident')
      .innerJoin('incident.program', 'program')
      .where('program.organizationId = :organizationId', { organizationId })
      .andWhere('incident.status IN (:...statuses)', { statuses: ['reported', 'investigating', 'contained'] })
      .getCount();

    const criticalIncidents = await this.incidentRepository
      .createQueryBuilder('incident')
      .innerJoin('incident.program', 'program')
      .where('program.organizationId = :organizationId', { organizationId })
      .andWhere('incident.severity = :severity', { severity: 'critical' })
      .andWhere('incident.status IN (:...statuses)', { statuses: ['reported', 'investigating', 'contained'] })
      .getCount();

    const overdueTraining = await this.getOverdueTraining(organizationId);
    const expiringBAAs = await this.getExpiringBAAs(organizationId, 90);

    return {
      programs: {
        total: totalPrograms,
        compliant: compliantPrograms,
        nonCompliant: nonCompliantPrograms,
        inProgress: inProgressPrograms,
        complianceRate: totalPrograms > 0 ? (compliantPrograms / totalPrograms) * 100 : 0,
      },
      controls: {
        total: totalControls,
        compliant: compliantControls,
        nonCompliant: nonCompliantControls,
        overdue: overdueControls,
        complianceRate: totalControls > 0 ? (compliantControls / totalControls) * 100 : 0,
      },
      incidents: {
        open: openIncidents,
        critical: criticalIncidents,
      },
      training: {
        overdue: overdueTraining.length,
      },
      baas: {
        expiring: expiringBAAs.length,
      },
    };
  }
}