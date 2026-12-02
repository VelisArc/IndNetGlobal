import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import {
  SmartContractAudit,
  ContractVulnerability,
  AuditFinding,
  ContractRemediation,
  AuditStatus,
  Severity,
  RemediationStatus,
  RiskLevel,
  ContractType,
} from '../entities';
import {
  CreateSmartContractAuditDto,
  UpdateSmartContractAuditDto,
  AuditResponseDto,
  ListSmartContractAuditsDto,
  CreateContractVulnerabilityDto,
  CreateAuditFindingDto,
  CreateContractRemediationDto,
  UpdateContractRemediationDto,
  AuditStatsDto,
  SecurityScoreBreakdownDto,
} from '../dto';

@Injectable()
export class SmartContractAuditService {
  private readonly logger = new Logger(SmartContractAuditService.name);

  constructor(
    @InjectRepository(SmartContractAudit)
    private readonly auditRepository: Repository<SmartContractAudit>,
    @InjectRepository(ContractVulnerability)
    private readonly vulnerabilityRepository: Repository<ContractVulnerability>,
    @InjectRepository(AuditFinding)
    private readonly findingRepository: Repository<AuditFinding>,
    @InjectRepository(ContractRemediation)
    private readonly remediationRepository: Repository<ContractRemediation>,
  ) {}

  // ==================== AUDIT MANAGEMENT ====================

  async createAudit(
    organizationId: string,
    createAuditDto: CreateSmartContractAuditDto,
    userId: string,
  ): Promise<SmartContractAudit> {
    const auditId = `AUD-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const audit = this.auditRepository.create({
        ...createAuditDto,
        organizationId,
        auditId,
        createdById: userId,
        status: AuditStatus.PENDING,
        securityScore: 0,
        riskScore: 0,
        totalFindings: 0,
        criticalFindings: 0,
        highFindings: 0,
        mediumFindings: 0,
        lowFindings: 0,
        infoFindings: 0,
      });
      return await this.auditRepository.save(audit);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create smart contract audit: ${error.message}`,
      );
    }
  }

  async findAudits(
    organizationId: string,
    filters: ListSmartContractAuditsDto,
  ): Promise<{ data: SmartContractAudit[]; total: number }> {
    const query = this.auditRepository
      .createQueryBuilder('audit')
      .where('audit.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('audit.status = :status', { status: filters.status });
    }
    if (filters.contractType) {
      query.andWhere('audit.contractType = :contractType', {
        contractType: filters.contractType,
      });
    }
    if (filters.search) {
      query.andWhere(
        '(audit.name ILIKE :search OR audit.contractAddress ILIKE :search OR audit.auditId ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit).orderBy('audit.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findAuditById(
    organizationId: string,
    auditId: string,
  ): Promise<SmartContractAudit> {
    const audit = await this.auditRepository.findOne({
      where: { id: auditId, organizationId },
      relations: ['vulnerabilities', 'findings', 'remediations'],
    });

    if (!audit) {
      throw new NotFoundException(`Smart contract audit not found: ${auditId}`);
    }
    return audit;
  }

  async findAuditByAuditId(
    organizationId: string,
    auditId: string,
  ): Promise<SmartContractAudit> {
    const audit = await this.auditRepository.findOne({
      where: { auditId, organizationId },
      relations: ['vulnerabilities', 'findings', 'remediations'],
    });

    if (!audit) {
      throw new NotFoundException(
        `Smart contract audit not found with auditId: ${auditId}`,
      );
    }
    return audit;
  }

  async updateAudit(
    organizationId: string,
    auditId: string,
    updateAuditDto: UpdateSmartContractAuditDto,
    userId: string,
  ): Promise<SmartContractAudit> {
    const audit = await this.findAuditById(organizationId, auditId);
    Object.assign(audit, updateAuditDto, { updatedById: userId });
    return await this.auditRepository.save(audit);
  }

  async deleteAudit(organizationId: string, auditId: string): Promise<void> {
    const audit = await this.findAuditById(organizationId, auditId);
    await this.auditRepository.remove(audit);
  }

  async startAudit(
    organizationId: string,
    auditId: string,
    userId: string,
  ): Promise<SmartContractAudit> {
    const audit = await this.findAuditById(organizationId, auditId);

    if (audit.status !== AuditStatus.PENDING) {
      throw new BadRequestException('Only pending audits can be started');
    }

    audit.status = AuditStatus.IN_PROGRESS;
    audit.startedAt = new Date();
    return await this.auditRepository.save(audit);
  }

  async completeAudit(
    organizationId: string,
    auditId: string,
    results: {
      securityScore: number;
      riskScore: number;
      totalFindings: number;
      criticalFindings: number;
      highFindings: number;
      mediumFindings: number;
      lowFindings: number;
      infoFindings: number;
      toolResults?: Record<string, any>;
      summary?: Record<string, any>;
    },
  ): Promise<SmartContractAudit> {
    const audit = await this.findAuditById(organizationId, auditId);

    audit.status = AuditStatus.COMPLETED;
    audit.completedAt = new Date();
    audit.securityScore = results.securityScore;
    audit.riskScore = results.riskScore;
    audit.totalFindings = results.totalFindings;
    audit.criticalFindings = results.criticalFindings;
    audit.highFindings = results.highFindings;
    audit.mediumFindings = results.mediumFindings;
    audit.lowFindings = results.lowFindings;
    audit.infoFindings = results.infoFindings;
    audit.durationSeconds = audit.startedAt
      ? Math.floor(
          (audit.completedAt.getTime() - audit.startedAt.getTime()) / 1000,
        )
      : 0;
    if (results.toolResults) audit.toolResults = results.toolResults;
    if (results.summary) audit.summary = results.summary;

    return await this.auditRepository.save(audit);
  }

  async failAudit(
    organizationId: string,
    auditId: string,
    reason: string,
  ): Promise<SmartContractAudit> {
    const audit = await this.findAuditById(organizationId, auditId);
    audit.status = AuditStatus.FAILED;
    audit.completedAt = new Date();
    audit.auditMetadata = { ...audit.auditMetadata, failureReason: reason };
    return await this.auditRepository.save(audit);
  }

  // ==================== VULNERABILITY MANAGEMENT ====================

  async createVulnerability(
    organizationId: string,
    createVulnerabilityDto: CreateContractVulnerabilityDto,
    auditId: string,
  ): Promise<ContractVulnerability> {
    const audit = await this.findAuditById(organizationId, auditId);

    const vulnerabilityId = `VULN-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const vulnerability = this.vulnerabilityRepository.create({
        ...createVulnerabilityDto,
        organizationId,
        auditId,
        vulnerabilityId,
      });
      const saved = await this.vulnerabilityRepository.save(vulnerability);

      // Update audit finding counts
      await this.recalculateAuditFindings(organizationId, auditId);

      return saved;
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create vulnerability: ${error.message}`,
      );
    }
  }

  async findVulnerabilities(
    organizationId: string,
    auditId: string,
    filters: {
      severity?: Severity;
      riskLevel?: RiskLevel;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: ContractVulnerability[]; total: number }> {
    const query = this.vulnerabilityRepository
      .createQueryBuilder('vuln')
      .where('vuln.organizationId = :organizationId', { organizationId })
      .andWhere('vuln.auditId = :auditId', { auditId });

    if (filters.severity) {
      query.andWhere('vuln.severity = :severity', { severity: filters.severity });
    }
    if (filters.riskLevel) {
      query.andWhere('vuln.riskLevel = :riskLevel', { riskLevel: filters.riskLevel });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit).orderBy('vuln.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findVulnerabilityById(
    organizationId: string,
    vulnerabilityId: string,
  ): Promise<ContractVulnerability> {
    const vuln = await this.vulnerabilityRepository.findOne({
      where: { id: vulnerabilityId, organizationId },
    });

    if (!vuln) {
      throw new NotFoundException(
        `Contract vulnerability not found: ${vulnerabilityId}`,
      );
    }
    return vuln;
  }

  // ==================== FINDING MANAGEMENT ====================

  async createFinding(
    organizationId: string,
    createFindingDto: CreateAuditFindingDto,
    auditId: string,
  ): Promise<AuditFinding> {
    const audit = await this.findAuditById(organizationId, auditId);

    const findingId = `FIND-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const finding = this.findingRepository.create({
        ...createFindingDto,
        organizationId,
        auditId,
        findingId,
      });
      return await this.findingRepository.save(finding);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create audit finding: ${error.message}`,
      );
    }
  }

  async findFindings(
    organizationId: string,
    auditId: string,
    filters: {
      severity?: Severity;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: AuditFinding[]; total: number }> {
    const query = this.findingRepository
      .createQueryBuilder('finding')
      .where('finding.organizationId = :organizationId', { organizationId })
      .andWhere('finding.auditId = :auditId', { auditId });

    if (filters.severity) {
      query.andWhere('finding.severity = :severity', { severity: filters.severity });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit).orderBy('finding.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ==================== REMEDIATION MANAGEMENT ====================

  async createRemediation(
    organizationId: string,
    createRemediationDto: CreateContractRemediationDto,
    auditId: string,
    userId: string,
  ): Promise<ContractRemediation> {
    const audit = await this.findAuditById(organizationId, auditId);

    const remediationId = `REM-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const remediation = this.remediationRepository.create({
        ...createRemediationDto,
        organizationId,
        auditId,
        remediationId,
        status: RemediationStatus.PENDING,
      });
      return await this.remediationRepository.save(remediation);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create remediation: ${error.message}`,
      );
    }
  }

  async findRemediations(
    organizationId: string,
    auditId: string,
    filters: {
      status?: RemediationStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: ContractRemediation[]; total: number }> {
    const query = this.remediationRepository
      .createQueryBuilder('remediation')
      .where('remediation.organizationId = :organizationId', { organizationId })
      .andWhere('remediation.auditId = :auditId', { auditId });

    if (filters.status) {
      query.andWhere('remediation.status = :status', {
        status: filters.status,
      });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit).orderBy('remediation.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateRemediation(
    organizationId: string,
    remediationId: string,
    updateRemediationDto: UpdateContractRemediationDto,
    userId: string,
  ): Promise<ContractRemediation> {
    const remediation = await this.remediationRepository.findOne({
      where: { id: remediationId, organizationId },
    });

    if (!remediation) {
      throw new NotFoundException(
        `Contract remediation not found: ${remediationId}`,
      );
    }

    Object.assign(remediation, updateRemediationDto);

    if (
      updateRemediationDto.status === RemediationStatus.RESOLVED &&
      !remediation.completedAt
    ) {
      remediation.completedAt = new Date();
    }

    return await this.remediationRepository.save(remediation);
  }

  async deleteRemediation(
    organizationId: string,
    remediationId: string,
  ): Promise<void> {
    const remediation = await this.remediationRepository.findOne({
      where: { id: remediationId, organizationId },
    });

    if (!remediation) {
      throw new NotFoundException(
        `Contract remediation not found: ${remediationId}`,
      );
    }

    await this.remediationRepository.remove(remediation);
  }

  // ==================== STATS & REPORTING ====================

  async getAuditStats(
    organizationId: string,
  ): Promise<AuditStatsDto> {
    const audits = await this.auditRepository.find({
      where: { organizationId },
    });

    const totalAudits = audits.length;
    const pendingAudits = audits.filter(
      (a) => a.status === AuditStatus.PENDING,
    ).length;
    const inProgressAudits = audits.filter(
      (a) => a.status === AuditStatus.IN_PROGRESS,
    ).length;
    const completedAudits = audits.filter(
      (a) => a.status === AuditStatus.COMPLETED,
    ).length;
    const failedAudits = audits.filter(
      (a) => a.status === AuditStatus.FAILED,
    ).length;

    const totalFindings = audits.reduce((sum, a) => sum + a.totalFindings, 0);
    const criticalFindings = audits.reduce(
      (sum, a) => sum + a.criticalFindings,
      0,
    );
    const highFindings = audits.reduce((sum, a) => sum + a.highFindings, 0);
    const mediumFindings = audits.reduce((sum, a) => sum + a.mediumFindings, 0);
    const lowFindings = audits.reduce((sum, a) => sum + a.lowFindings, 0);
    const infoFindings = audits.reduce((sum, a) => sum + a.infoFindings, 0);

    const averageSecurityScore =
      totalAudits > 0
        ? audits.reduce((sum, a) => sum + Number(a.securityScore), 0) /
          totalAudits
        : 0;
    const averageRiskScore =
      totalAudits > 0
        ? audits.reduce((sum, a) => sum + Number(a.riskScore), 0) /
          totalAudits
        : 0;

    const auditsByType: Record<ContractType, number> = {
      [ContractType.SOLIDITY]: 0,
      [ContractType.VYPER]: 0,
      [ContractType.RUST]: 0,
      [ContractType.MOVE]: 0,
      [ContractType.CAIRO]: 0,
    };
    for (const audit of audits) {
      auditsByType[audit.contractType] = (auditsByType[audit.contractType] || 0) + 1;
    }

    const findingsBySeverity: Record<Severity, number> = {
      [Severity.CRITICAL]: criticalFindings,
      [Severity.HIGH]: highFindings,
      [Severity.MEDIUM]: mediumFindings,
      [Severity.LOW]: lowFindings,
      [Severity.INFO]: infoFindings,
    };

    const recentAudits = audits
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 10)
      .map((a) => this.toAuditResponseDto(a));

    return {
      totalAudits,
      pendingAudits,
      inProgressAudits,
      completedAudits,
      failedAudits,
      totalFindings,
      criticalFindings,
      highFindings,
      mediumFindings,
      lowFindings,
      infoFindings,
      averageSecurityScore: Math.round(averageSecurityScore * 100) / 100,
      averageRiskScore: Math.round(averageRiskScore * 100) / 100,
      auditsByType,
      findingsBySeverity,
      recentAudits,
    };
  }

  async getSecurityScoreBreakdown(
    organizationId: string,
  ): Promise<SecurityScoreBreakdownDto[]> {
    const audits = await this.auditRepository.find({
      where: { organizationId, status: AuditStatus.COMPLETED },
      order: { updatedAt: 'DESC' },
    });

    return audits.map((a) => ({
      contractAddress: a.contractAddress,
      contractName: a.contractName,
      securityScore: Number(a.securityScore),
      riskScore: Number(a.riskScore),
      totalFindings: a.totalFindings,
      criticalFindings: a.criticalFindings,
      highFindings: a.highFindings,
      lastAuditDate: a.completedAt,
      status: a.status,
    }));
  }

  async runAutomatedAudit(
    organizationId: string,
    auditId: string,
    userId: string,
  ): Promise<SmartContractAudit> {
    const audit = await this.findAuditById(organizationId, auditId);

    if (audit.status !== AuditStatus.PENDING) {
      throw new BadRequestException('Only pending audits can be run');
    }

    audit.status = AuditStatus.IN_PROGRESS;
    audit.startedAt = new Date();
    await this.auditRepository.save(audit);

    // Simulate automated analysis results
    const mockResults = this.generateMockAuditResults(audit);

    return this.completeAudit(organizationId, auditId, mockResults);
  }

  private generateMockAuditResults(
    audit: SmartContractAudit,
  ): {
    securityScore: number;
    riskScore: number;
    totalFindings: number;
    criticalFindings: number;
    highFindings: number;
    mediumFindings: number;
    lowFindings: number;
    infoFindings: number;
    toolResults: Record<string, any>;
    summary: Record<string, any>;
  } {
    const critical = Math.floor(Math.random() * 3);
    const high = Math.floor(Math.random() * 5);
    const medium = Math.floor(Math.random() * 8);
    const low = Math.floor(Math.random() * 10);
    const info = Math.floor(Math.random() * 5);
    const total = critical + high + medium + low + info;

    const securityScore = Math.max(
      0,
      100 - critical * 25 - high * 15 - medium * 8 - low * 3 - info * 1,
    );
    const riskScore = Math.min(100, critical * 30 + high * 20 + medium * 10 + low * 4 + info * 1);

    return {
      securityScore: Math.round(securityScore * 100) / 100,
      riskScore: Math.round(riskScore * 100) / 100,
      totalFindings: total,
      criticalFindings: critical,
      highFindings: high,
      mediumFindings: medium,
      lowFindings: low,
      infoFindings: info,
      toolResults: {
        slither: { findings: critical + high, status: 'completed' },
        mythril: { findings: medium, status: 'completed' },
        echidna: { findings: low, status: 'completed' },
        custom: { findings: info, status: 'completed' },
      },
      summary: {
        contractsAnalyzed: 1,
        functionsAnalyzed: Math.floor(Math.random() * 20) + 5,
        linesAnalyzed: Math.floor(Math.random() * 500) + 100,
        riskAssessment:
          securityScore >= 80 ? 'LOW' : securityScore >= 60 ? 'MEDIUM' : 'HIGH',
      },
    };
  }

  private async recalculateAuditFindings(
    organizationId: string,
    auditId: string,
  ): Promise<void> {
    const vulnerabilities = await this.vulnerabilityRepository.find({
      where: { organizationId, auditId },
    });

    const totalFindings = vulnerabilities.length;
    const criticalFindings = vulnerabilities.filter(
      (v) => v.severity === Severity.CRITICAL,
    ).length;
    const highFindings = vulnerabilities.filter(
      (v) => v.severity === Severity.HIGH,
    ).length;
    const mediumFindings = vulnerabilities.filter(
      (v) => v.severity === Severity.MEDIUM,
    ).length;
    const lowFindings = vulnerabilities.filter(
      (v) => v.severity === Severity.LOW,
    ).length;
    const infoFindings = vulnerabilities.filter(
      (v) => v.severity === Severity.INFO,
    ).length;

    let securityScore = 100;
    securityScore -= criticalFindings * 25;
    securityScore -= highFindings * 15;
    securityScore -= mediumFindings * 8;
    securityScore -= lowFindings * 3;
    securityScore -= infoFindings * 1;
    securityScore = Math.max(0, securityScore);

    let riskScore = 0;
    riskScore += criticalFindings * 30;
    riskScore += highFindings * 20;
    riskScore += mediumFindings * 10;
    riskScore += lowFindings * 4;
    riskScore += infoFindings * 1;
    riskScore = Math.min(100, riskScore);

    await this.auditRepository.update(auditId, {
      totalFindings,
      criticalFindings,
      highFindings,
      mediumFindings,
      lowFindings,
      infoFindings,
      securityScore,
      riskScore,
    });
  }

  private toAuditResponseDto(
    audit: SmartContractAudit,
  ): AuditResponseDto {
    return {
      id: audit.id,
      organizationId: audit.organizationId,
      auditId: audit.auditId,
      name: audit.name,
      description: audit.description,
      contractAddress: audit.contractAddress,
      contractType: audit.contractType,
      contractName: audit.contractName,
      compilerVersion: audit.compilerVersion,
      status: audit.status,
      securityScore: Number(audit.securityScore),
      riskScore: Number(audit.riskScore),
      totalFindings: audit.totalFindings,
      criticalFindings: audit.criticalFindings,
      highFindings: audit.highFindings,
      mediumFindings: audit.mediumFindings,
      lowFindings: audit.lowFindings,
      infoFindings: audit.infoFindings,
      startedAt: audit.startedAt,
      completedAt: audit.completedAt,
      durationSeconds: audit.durationSeconds,
      createdAt: audit.createdAt,
      updatedAt: audit.updatedAt,
    };
  }

  @OnEvent('smart.contract.audit.completed')
  async handleAuditCompleted(payload: {
    organizationId: string;
    auditId: string;
  }) {
    this.logger.log(
      `Smart contract audit completed: ${payload.auditId} for org ${payload.organizationId}`,
    );
  }
}
