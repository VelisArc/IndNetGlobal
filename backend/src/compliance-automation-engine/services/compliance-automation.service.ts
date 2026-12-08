import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, IsNull, MoreThan, LessThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  ComplianceProgramEntity,
  ComplianceFramework,
  ComplianceStatus,
  ComplianceControlEntity,
  ControlStatus,
  ComplianceAssessmentEntity,
  AssessmentType,
  ComplianceEvidenceEntity,
  EvidenceType,
  ComplianceFindingEntity,
  AutomatedCheckEntity,
} from '../entities/compliance-automation.entity';

import {
  CreateComplianceProgramDto,
  UpdateComplianceProgramDto,
  CreateControlDto,
  UpdateControlDto,
  CreateAssessmentDto,
  CreateEvidenceDto,
  CreateFindingDto,
  CreateAutomatedCheckDto,
} from '../dto/compliance-automation.dto';

@Injectable()
export class ComplianceAutomationService {
  private readonly logger = new Logger(ComplianceAutomationService.name);

  constructor(
    @InjectRepository(ComplianceProgramEntity)
    private readonly programRepository: Repository<ComplianceProgramEntity>,
    @InjectRepository(ComplianceControlEntity)
    private readonly controlRepository: Repository<ComplianceControlEntity>,
    @InjectRepository(ComplianceAssessmentEntity)
    private readonly assessmentRepository: Repository<ComplianceAssessmentEntity>,
    @InjectRepository(ComplianceEvidenceEntity)
    private readonly evidenceRepository: Repository<ComplianceEvidenceEntity>,
    @InjectRepository(ComplianceFindingEntity)
    private readonly findingRepository: Repository<ComplianceFindingEntity>,
    @InjectRepository(AutomatedCheckEntity)
    private readonly checkRepository: Repository<AutomatedCheckEntity>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== PROGRAM MANAGEMENT ====================

  async createProgram(dto: CreateComplianceProgramDto): Promise<ComplianceProgramEntity> {
    const existing = await this.programRepository.findOne({
      where: { name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Compliance program with name '${dto.name}' already exists`);
    }

    const program = this.programRepository.create({
      ...dto,
      scope: dto.scope || { entities: [], locations: [], dataTypes: [], exclusions: [] },
      configuration: dto.configuration || {
        assessmentFrequency: '0 0 1 * *', // Monthly
        evidenceRetentionDays: 2555, // 7 years
        autoEvidenceCollection: true,
        continuousMonitoring: true,
        riskThreshold: 'medium',
        notificationChannels: ['email', 'slack'],
      },
      metadata: dto.metadata || {},
      statistics: {},
      status: ComplianceStatus.NOT_ASSESSED,
    });

    const saved = await this.programRepository.save(program);

    this.eventEmitter.emit('complianceProgram.created', {
      programId: saved.id,
      name: saved.name,
      framework: saved.framework,
    });

    this.logger.log(`Created compliance program: ${saved.name} (${saved.id}) - ${saved.framework}`);
    return saved;
  }

  async getProgram(id: string): Promise<ComplianceProgramEntity> {
    const program = await this.programRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['controls', 'assessments', 'evidence', 'findings'],
    });

    if (!program) {
      throw new NotFoundException(`Compliance program with id '${id}' not found`);
    }

    return program;
  }

  async listPrograms(filters?: {
    framework?: ComplianceFramework;
    status?: ComplianceStatus;
    limit?: number;
    offset?: number;
  }): Promise<{ items: ComplianceProgramEntity[]; total: number }> {
    const qb = this.programRepository.createQueryBuilder('p')
      .where('p.deletedAt IS NULL');

    if (filters?.framework) {
      qb.andWhere('p.framework = :framework', { framework: filters.framework });
    }

    if (filters?.status) {
      qb.andWhere('p.status = :status', { status: filters.status });
    }

    const total = await qb.getCount();

    const items = await qb
      .orderBy('p.createdAt', 'DESC')
      .skip(filters?.offset || 0)
      .take(filters?.limit || 20)
      .getMany();

    return { items, total };
  }

  async updateProgram(id: string, dto: UpdateComplianceProgramDto): Promise<ComplianceProgramEntity> {
    const program = await this.getProgram(id);

    Object.assign(program, dto);

    if (dto.scope) {
      program.scope = { ...program.scope, ...dto.scope };
    }

    if (dto.configuration) {
      program.configuration = { ...program.configuration, ...dto.configuration };
    }

    if (dto.metadata) {
      program.metadata = { ...program.metadata, ...dto.metadata };
    }

    const saved = await this.programRepository.save(program);

    this.eventEmitter.emit('complianceProgram.updated', {
      programId: saved.id,
      changes: dto,
    });

    return saved;
  }

  // ==================== CONTROL MANAGEMENT ====================

  async createControl(dto: CreateControlDto): Promise<ComplianceControlEntity> {
    const program = await this.getProgram(dto.programId);

    const existing = await this.controlRepository.findOne({
      where: { programId: dto.programId, controlId: dto.controlId },
    });

    if (existing) {
      throw new ConflictException(`Control with ID '${dto.controlId}' already exists in this program`);
    }

    const control = this.controlRepository.create({
      ...dto,
      programId: dto.programId,
      implementation: dto.implementation || {
        description: '',
        responsibleParty: '',
        automationStatus: 'manual',
      },
      testing: dto.testing || {
        frequency: 'annually',
        testProcedure: '',
        expectedResult: '',
      },
      risk: dto.risk || {
        likelihood: 'medium',
        impact: 'moderate',
        riskScore: 9,
      },
      metadata: dto.metadata || {},
      status: ControlStatus.NOT_IMPLEMENTED,
    });

    const saved = await this.controlRepository.save(control);

    // Update program statistics
    await this.updateProgramStatistics(dto.programId);

    this.eventEmitter.emit('control.created', {
      entityId: saved.id,
      programId: dto.programId,
      controlId: saved.controlId,
    });

    return saved;
  }

  async getControl(id: string): Promise<ComplianceControlEntity> {
    const control = await this.controlRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['program', 'evidence', 'findings'],
    });

    if (!control) {
      throw new NotFoundException(`Control with id '${id}' not found`);
    }

    return control;
  }

  async listControls(programId: string, filters?: {
    status?: ControlStatus;
    category?: string;
  }): Promise<ComplianceControlEntity[]> {
    const qb = this.controlRepository.createQueryBuilder('c')
      .where('c.programId = :programId', { programId })
      .andWhere('c.deletedAt IS NULL');

    if (filters?.status) {
      qb.andWhere('c.status = :status', { status: filters.status });
    }

    if (filters?.category) {
      qb.andWhere('c.category = :category', { category: filters.category });
    }

    return qb.orderBy('c.controlId', 'ASC').getMany();
  }

  async updateControl(id: string, dto: UpdateControlDto): Promise<ComplianceControlEntity> {
    const control = await this.getControl(id);

    Object.assign(control, dto);

    if (dto.implementation) {
      control.implementation = { ...control.implementation, ...dto.implementation };
    }

    if (dto.testing) {
      control.testing = { ...control.testing, ...dto.testing };
    }

    if (dto.risk) {
      control.risk = { ...control.risk, ...dto.risk };
    }

    if (dto.metadata) {
      control.metadata = { ...control.metadata, ...dto.metadata };
    }

    const saved = await this.controlRepository.save(control);

    // Update program statistics
    await this.updateProgramStatistics(control.programId);

    this.eventEmitter.emit('control.updated', {
      controlId: saved.id,
      programId: control.programId,
      changes: dto,
    });

    return saved;
  }

  private async updateProgramStatistics(programId: string): Promise<void> {
    const program = await this.getProgram(programId);

    const [
      totalControls,
      implementedControls,
      partiallyImplementedControls,
      notImplementedControls,
      openFindings,
      criticalFindings,
    ] = await Promise.all([
      this.controlRepository.count({ where: { programId, deletedAt: IsNull() } }),
      this.controlRepository.count({ where: { programId, status: ControlStatus.IMPLEMENTED, deletedAt: IsNull() } }),
      this.controlRepository.count({ where: { programId, status: ControlStatus.PARTIALLY_IMPLEMENTED, deletedAt: IsNull() } }),
      this.controlRepository.count({ where: { programId, status: ControlStatus.NOT_IMPLEMENTED, deletedAt: IsNull() } }),
      this.findingRepository.count({ where: { programId, status: In(['open', 'in_progress']), deletedAt: IsNull() } }),
      this.findingRepository.count({ where: { programId, severity: 'critical', status: In(['open', 'in_progress']), deletedAt: IsNull() } }),
    ]);

    const complianceScore = totalControls > 0
      ? Math.round(((implementedControls + partiallyImplementedControls * 0.5) / totalControls) * 100)
      : 0;

    program.statistics = {
      totalControls,
      implementedControls,
      partiallyImplementedControls,
      notImplementedControls,
      complianceScore,
      openFindings,
      criticalFindings,
      lastAssessmentDate: program.lastAssessmentAt,
      nextAssessmentDate: program.nextAssessmentAt,
    };

    // Update program status based on score
    if (complianceScore >= 95) {
      program.status = ComplianceStatus.COMPLIANT;
    } else if (complianceScore >= 70) {
      program.status = ComplianceStatus.PARTIAL;
    } else if (totalControls > 0) {
      program.status = ComplianceStatus.NON_COMPLIANT;
    }

    await this.programRepository.save(program);
  }

  // ==================== ASSESSMENT MANAGEMENT ====================

  async createAssessment(dto: CreateAssessmentDto): Promise<ComplianceAssessmentEntity> {
    const program = await this.getProgram(dto.programId);

    const assessment = this.assessmentRepository.create({
      ...dto,
      programId: dto.programId,
      scope: dto.scope || { controlIds: [], entities: [] },
      team: dto.team,
      schedule: dto.schedule,
      status: 'planned',
      results: {},
      metadata: {},
    });

    const saved = await this.assessmentRepository.save(assessment);

    // Update program next assessment date
    program.nextAssessmentAt = dto.schedule.plannedStart;
    await this.programRepository.save(program);

    this.eventEmitter.emit('assessment.created', {
      assessmentId: saved.id,
      programId: dto.programId,
      type: dto.type,
    });

    return saved;
  }

  async startAssessment(assessmentId: string): Promise<ComplianceAssessmentEntity> {
    const assessment = await this.assessmentRepository.findOne({
      where: { id: assessmentId, deletedAt: IsNull() },
    });

    if (!assessment) {
      throw new NotFoundException(`Assessment with id '${assessmentId}' not found`);
    }

    assessment.status = 'in_progress';
    assessment.schedule = {
      ...assessment.schedule,
      actualStart: new Date(),
    };

    const saved = await this.assessmentRepository.save(assessment);

    // If continuous monitoring, trigger automated checks
    const program = await this.getProgram(assessment.programId);
    if (program.configuration?.continuousMonitoring) {
      await this.runAutomatedChecks(program.id, assessment.scope?.controlIds);
    }

    this.eventEmitter.emit('assessment.started', {
      assessmentId: saved.id,
    });

    return saved;
  }

  async completeAssessment(assessmentId: string, results: any): Promise<ComplianceAssessmentEntity> {
    const assessment = await this.assessmentRepository.findOne({
      where: { id: assessmentId, deletedAt: IsNull() },
    });

    if (!assessment) {
      throw new NotFoundException(`Assessment with id '${assessmentId}' not found`);
    }

    assessment.status = 'completed';
    assessment.schedule = {
      ...assessment.schedule,
      actualEnd: new Date(),
    };
    assessment.results = results;

    const saved = await this.assessmentRepository.save(assessment);

    // Update program last assessment date
    const program = await this.getProgram(assessment.programId);
    program.lastAssessmentAt = new Date();
    await this.updateProgramStatistics(program.id);

    this.eventEmitter.emit('assessment.completed', {
      assessmentId: saved.id,
      score: results.overallScore,
    });

    return saved;
  }

  // ==================== EVIDENCE MANAGEMENT ====================

  async createEvidence(dto: CreateEvidenceDto): Promise<ComplianceEvidenceEntity> {
    const program = await this.getProgram(dto.programId);

    if (dto.controlId) {
      const control = await this.getControl(dto.controlId);
      if (control.programId !== program.id) {
        throw new BadRequestException('Control does not belong to this program');
      }
    }

    const evidence = this.evidenceRepository.create({
      ...dto,
      programId: dto.programId,
      collection: dto.collection,
      metadata: {
        tags: [],
        confidentialityLevel: 'internal',
      },
    });

    const saved = await this.evidenceRepository.save(evidence);

    // Update control evidence references
    if (dto.controlId) {
      const control = await this.getControl(dto.controlId);
      if (!control.implementation.evidenceReferences.includes(saved.id)) {
        control.implementation.evidenceReferences.push(saved.id);
        await this.controlRepository.save(control);
      }
    }

    this.eventEmitter.emit('evidence.collected', {
      evidenceId: saved.id,
      programId: dto.programId,
      controlId: dto.controlId,
      type: dto.type,
    });

    return saved;
  }

  async collectAutomatedEvidence(programId: string, controlId: string, checkResult: any): Promise<ComplianceEvidenceEntity> {
    const control = await this.getControl(controlId);

    const evidence = this.evidenceRepository.create({
      programId,
      controlId,
      title: `Automated evidence for ${control.controlId}`,
      description: `Automatically collected on ${new Date().toISOString()}`,
      type: EvidenceType.AUTOMATED,
      content: {
        textContent: JSON.stringify(checkResult, null, 2),
        metadata: { checkResult },
      },
      collection: {
        method: 'automated',
        source: 'automated_check',
        collectorId: 'system',
        collectorName: 'Automated Compliance Engine',
        collectedAt: new Date(),
        validationStatus: 'validated',
        validatedBy: 'system',
        validatedAt: new Date(),
      },
      metadata: {
        tags: ['automated'],
        confidentialityLevel: 'internal',
      },
    });

    const saved = await this.evidenceRepository.save(evidence);

    if (!control.implementation.evidenceReferences.includes(saved.id)) {
      control.implementation.evidenceReferences.push(saved.id);
      await this.controlRepository.save(control);
    }

    this.eventEmitter.emit('evidence.automated', {
      evidenceId: saved.id,
      programId,
      controlId,
    });

    return saved;
  }

  // ==================== FINDING MANAGEMENT ====================

  async createFinding(dto: CreateFindingDto): Promise<ComplianceFindingEntity> {
    const program = await this.getProgram(dto.programId);

    if (dto.assessmentId) {
      const assessment = await this.assessmentRepository.findOne({ where: { id: dto.assessmentId } });
      if (!assessment || assessment.programId !== program.id) {
        throw new BadRequestException('Assessment does not belong to this program');
      }
    }

    if (dto.controlId) {
      const control = await this.getControl(dto.controlId);
      if (control.programId !== program.id) {
        throw new BadRequestException('Control does not belong to this program');
      }
    }

    const finding = this.findingRepository.create({
      ...dto,
      programId: dto.programId,
      status: 'open',
      remediation: dto.remediation || {
        plan: '',
        responsibleParty: '',
        targetDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        verificationMethod: '',
        status: 'not_started',
      },
      riskAcceptance: dto.riskAcceptance || { accepted: false },
      metadata: dto.metadata || { tags: [] },
    });

    const saved = await this.findingRepository.save(finding);

    // Update program statistics
    await this.updateProgramStatistics(program.id);

    this.eventEmitter.emit('finding.created', {
      findingId: saved.id,
      programId: dto.programId,
      severity: dto.severity,
    });

    return saved;
  }

  async resolveFinding(findingId: string, userId: string, verificationEvidence?: string[]): Promise<ComplianceFindingEntity> {
    const finding = await this.findingRepository.findOne({
      where: { id: findingId, deletedAt: IsNull() },
    });

    if (!finding) {
      throw new NotFoundException(`Finding with id '${findingId}' not found`);
    }

    finding.status = 'resolved';
    finding.remediation = {
      ...finding.remediation,
      actualDate: new Date(),
      verificationEvidence: verificationEvidence || [],
      status: 'verified',
    };

    const saved = await this.findingRepository.save(finding);

    // Update program statistics
    await this.updateProgramStatistics(finding.programId);

    this.eventEmitter.emit('finding.resolved', {
      findingId: saved.id,
      resolvedBy: userId,
    });

    return saved;
  }

  // ==================== AUTOMATED CHECKS ====================

  async createAutomatedCheck(dto: CreateAutomatedCheckDto): Promise<AutomatedCheckEntity> {
    const program = await this.getProgram(dto.programId);
    const control = await this.getControl(dto.controlId);

    if (control.programId !== program.id) {
      throw new BadRequestException('Control does not belong to this program');
    }

    const check = this.checkRepository.create({
      ...dto,
      programId: dto.programId,
      controlId: dto.controlId,
      checkDefinition: dto.checkDefinition,
      schedule: dto.schedule || {
        frequency: '0 * * * *', // Hourly
        timezone: 'UTC',
        enabled: true,
      },
      status: 'active',
    });

    // Calculate next run
    check.nextRunAt = this.calculateNextRun(check.schedule?.frequency || '0 * * * *');

    const saved = await this.checkRepository.save(check);

    this.eventEmitter.emit('automatedCheck.created', {
      checkId: saved.id,
      programId: dto.programId,
      controlId: dto.controlId,
    });

    return saved;
  }

  async runAutomatedChecks(programId: string, controlIds?: string[]): Promise<AutomatedCheckEntity[]> {
    const qb = this.checkRepository.createQueryBuilder('c')
      .where('c.programId = :programId', { programId })
      .andWhere('c.status = :status', { status: 'active' })
      .andWhere('c.deletedAt IS NULL')
      .andWhere('c.schedule.enabled = :enabled', { enabled: true });

    if (controlIds?.length) {
      qb.andWhere('c.controlId IN (:...controlIds)', { controlIds });
    }

    const checks = await qb.getMany();

    const results: AutomatedCheckEntity[] = [];

    for (const check of checks) {
      try {
        const result = await this.executeCheck(check);
        check.lastRun = {
          status: result.pass ? 'pass' : 'fail',
          executedAt: new Date(),
          durationMs: result.durationMs,
          result: result.result,
          evidenceId: result.evidenceId,
        };
        check.nextRunAt = this.calculateNextRun(check.schedule?.frequency || '0 * * * *');
        await this.checkRepository.save(check);
        results.push(check);

        // If failed, create finding
        if (!result.pass) {
          await this.createFinding({
            programId: check.programId,
            controlId: check.controlId,
            title: `Automated check failed: ${check.name}`,
            description: `Check ${check.name} failed with result: ${JSON.stringify(result.result)}`,
            severity: 'high',
          });
        }
      } catch (error) {
        check.lastRun = {
          status: 'error',
          executedAt: new Date(),
          durationMs: 0,
          error: error.message,
        };
        await this.checkRepository.save(check);
      }
    }

    return results;
  }

  private async executeCheck(check: AutomatedCheckEntity): Promise<{ pass: boolean; durationMs: number; result: any; evidenceId?: string }> {
    const startTime = Date.now();

    try {
      let result: any;
      let pass = false;

      switch (check.checkDefinition.type) {
        case 'query':
          // In production, execute database query
          result = { mock: true, query: check.checkDefinition.query };
          pass = this.compareResults(result, check.checkDefinition.expectedResult, check.checkDefinition.comparisonOperator);
          break;

        case 'api':
          // In production, call API endpoint
          result = { mock: true, api: check.checkDefinition.apiEndpoint };
          pass = this.compareResults(result, check.checkDefinition.expectedResult, check.checkDefinition.comparisonOperator);
          break;

        case 'script':
          // In production, execute script
          result = { mock: true, script: check.checkDefinition.script };
          pass = this.compareResults(result, check.checkDefinition.expectedResult, check.checkDefinition.comparisonOperator);
          break;

        case 'configuration':
          // In production, check configuration
          result = { mock: true, config: check.checkDefinition.parameters };
          pass = this.compareResults(result, check.checkDefinition.expectedResult, check.checkDefinition.comparisonOperator);
          break;

        case 'log_analysis':
          // In production, analyze logs
          result = { mock: true, logs: check.checkDefinition.parameters };
          pass = this.compareResults(result, check.checkDefinition.expectedResult, check.checkDefinition.comparisonOperator);
          break;
      }

      // Create evidence for the check
      let evidenceId: string | undefined;
      if (pass || check.metadata?.alertOnFailure) {
        const evidence = await this.collectAutomatedEvidence(check.programId, check.controlId, {
          checkId: check.id,
          checkName: check.name,
          result,
          pass,
          executedAt: new Date(),
        });
        evidenceId = evidence.id;
      }

      return {
        pass,
        durationMs: Date.now() - startTime,
        result,
        evidenceId,
      };
    } catch (error) {
      throw new Error(`Check execution failed: ${error.message}`);
    }
  }

  private compareResults(actual: any, expected: any, operator: string): boolean {
    switch (operator) {
      case 'equals':
        return JSON.stringify(actual) === JSON.stringify(expected);
      case 'not_equals':
        return JSON.stringify(actual) !== JSON.stringify(expected);
      case 'contains':
        return JSON.stringify(actual).includes(JSON.stringify(expected));
      case 'not_contains':
        return !JSON.stringify(actual).includes(JSON.stringify(expected));
      case 'greater_than':
        return Number(actual) > Number(expected);
      case 'less_than':
        return Number(actual) < Number(expected);
      case 'regex_match':
        return new RegExp(expected).test(JSON.stringify(actual));
      default:
        return false;
    }
  }

  private calculateNextRun(cronExpression: string): Date {
    // Simplified - in production use a proper cron library
    return new Date(Date.now() + 60 * 60 * 1000); // 1 hour
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async runScheduledChecks(): Promise<void> {
    this.logger.debug('Running scheduled automated checks');

    const now = new Date();
    const checks = await this.checkRepository
      .createQueryBuilder('c')
      .where('c.status = :status', { status: 'active' })
      .andWhere('c.schedule.enabled = :enabled', { enabled: true })
      .andWhere('c.nextRunAt <= :now', { now })
      .andWhere('c.deletedAt IS NULL')
      .getMany();

    for (const check of checks) {
      try {
        await this.executeCheck(check);
      } catch (error) {
        this.logger.error(`Scheduled check ${check.id} failed: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async updateComplianceScores(): Promise<void> {
    this.logger.debug('Updating compliance scores');

    const programs = await this.programRepository.find({
      where: { deletedAt: IsNull() },
    });

    for (const program of programs) {
      await this.updateProgramStatistics(program.id);
    }
  }

  @Cron(CronExpression.EVERY_6_MONTHS)
  async generateComplianceReports(): Promise<void> {
    this.logger.debug('Generating monthly compliance reports');

    const programs = await this.programRepository.find({
      where: { deletedAt: IsNull() },
    });

    for (const program of programs) {
      this.eventEmitter.emit('compliance.report.generated', {
        programId: program.id,
        framework: program.framework,
        score: program.statistics?.complianceScore,
      });
    }
  }
}