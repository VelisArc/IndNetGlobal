import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In, IsNull } from 'typeorm';
import { SecurityThreat, ThreatLevel, ThreatStatus } from '../entities/security-compliance.entity';
import { SecurityVulnerability, VulnerabilitySeverity } from '../entities/security-compliance.entity';
import { SecurityIncident } from '../entities/security-compliance.entity';
import { ComplianceFramework, ComplianceStandard } from '../entities/security-compliance.entity';
import { ComplianceControl } from '../entities/security-compliance.entity';
import { SecurityPolicy } from '../entities/security-compliance.entity';
import { SecurityAccessReview } from '../entities/security-compliance.entity';
import { SecurityAuditLog } from '../entities/security-compliance.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

@Injectable()
export class SecurityComplianceService {
  constructor(
    @InjectRepository(SecurityThreat)
    private readonly threatRepository: Repository<SecurityThreat>,
    @InjectRepository(SecurityVulnerability)
    private readonly vulnerabilityRepository: Repository<SecurityVulnerability>,
    @InjectRepository(SecurityIncident)
    private readonly incidentRepository: Repository<SecurityIncident>,
    @InjectRepository(ComplianceFramework)
    private readonly frameworkRepository: Repository<ComplianceFramework>,
    @InjectRepository(ComplianceControl)
    private readonly controlRepository: Repository<ComplianceControl>,
    @InjectRepository(SecurityPolicy)
    private readonly policyRepository: Repository<SecurityPolicy>,
    @InjectRepository(SecurityAccessReview)
    private readonly accessReviewRepository: Repository<SecurityAccessReview>,
    @InjectRepository(SecurityAuditLog)
    private readonly auditLogRepository: Repository<SecurityAuditLog>,
  ) {}

  // ==================== Threats ====================

  async createThreat(
    organizationId: string,
    threatData: Partial<SecurityThreat>,
  ): Promise<SecurityThreat> {
    const threat = this.threatRepository.create({
      ...threatData,
      organizationId,
      status: ThreatStatus.DETECTED,
      detectedAt: new Date(),
    });
    return this.threatRepository.save(threat);
  }

  async findThreats(
    organizationId: string,
    filters: {
      status?: ThreatStatus;
      threatLevel?: ThreatLevel;
      startDate?: Date;
      endDate?: Date;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SecurityThreat[]; total: number }> {
    const query = this.threatRepository
      .createQueryBuilder('threat')
      .where('threat.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('threat.status = :status', { status: filters.status });
    }
    if (filters.threatLevel) {
      query.andWhere('threat.threatLevel = :threatLevel', { threatLevel: filters.threatLevel });
    }
    if (filters.startDate && filters.endDate) {
      query.andWhere('threat.detectedAt BETWEEN :startDate AND :endDate', { startDate: filters.startDate, endDate: filters.endDate });
    }
    if (filters.search) {
      query.andWhere('threat.title ILIKE :search OR threat.description ILIKE :search', { search: `%${filters.search}%` });
    }

    query.orderBy('threat.detectedAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateThreatStatus(
    threatId: string,
    status: ThreatStatus,
    updateData: Partial<SecurityThreat> = {},
  ): Promise<SecurityThreat> {
    const threat = await this.threatRepository.findOne({ where: { id: threatId } });
    if (!threat) throw new NotFoundException('Threat not found');

    threat.status = status;
    Object.assign(threat, updateData);

    if (status === ThreatStatus.CONTAINED && !threat.containedAt) threat.containedAt = new Date();
    if (status === ThreatStatus.MITIGATED && !threat.mitigatedAt) threat.mitigatedAt = new Date();
    if (status === ThreatStatus.RESOLVED && !threat.resolvedAt) threat.resolvedAt = new Date();

    return this.threatRepository.save(threat);
  }

  async assignThreat(threatId: string, userId: string): Promise<SecurityThreat> {
    const threat = await this.threatRepository.findOne({ where: { id: threatId } });
    if (!threat) throw new NotFoundException('Threat not found');

    threat.assignedTo = userId;
    return this.threatRepository.save(threat);
  }

  // ==================== Vulnerabilities ====================

  async createVulnerability(
    organizationId: string,
    vulnData: Partial<SecurityVulnerability>,
  ): Promise<SecurityVulnerability> {
    const vuln = this.vulnerabilityRepository.create({
      ...vulnData,
      organizationId,
      status: 'open',
      discoveredAt: new Date(),
    });
    return this.vulnerabilityRepository.save(vuln);
  }

  async findVulnerabilities(
    organizationId: string,
    filters: {
      status?: string;
      severity?: VulnerabilitySeverity;
      minCvss?: number;
      affectedComponent?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SecurityVulnerability[]; total: number }> {
    const query = this.vulnerabilityRepository
      .createQueryBuilder('vuln')
      .where('vuln.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('vuln.status = :status', { status: filters.status });
    }
    if (filters.severity) {
      query.andWhere('vuln.severity = :severity', { severity: filters.severity });
    }
    if (filters.minCvss) {
      query.andWhere('vuln.cvssScore >= :minCvss', { minCvss: filters.minCvss });
    }
    if (filters.affectedComponent) {
      query.andWhere('vuln.affectedComponent ILIKE :affectedComponent', { affectedComponent: `%${filters.affectedComponent}%` });
    }
    if (filters.search) {
      query.andWhere('vuln.title ILIKE :search OR vuln.description ILIKE :search OR vuln.cveId ILIKE :search', { search: `%${filters.search}%` });
    }

    query.orderBy('vuln.cvssScore', 'DESC', 'NULLS LAST');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateVulnerabilityStatus(
    vulnId: string,
    status: string,
    updateData: Partial<SecurityVulnerability> = {},
  ): Promise<SecurityVulnerability> {
    const vuln = await this.vulnerabilityRepository.findOne({ where: { id: vulnId } });
    if (!vuln) throw new NotFoundException('Vulnerability not found');

    vuln.status = status;
    Object.assign(vuln, updateData);

    if (status === 'resolved' && !vuln.resolvedAt) vuln.resolvedAt = new Date();

    return this.vulnerabilityRepository.save(vuln);
  }

  async assignVulnerability(vulnId: string, userId: string): Promise<SecurityVulnerability> {
    const vuln = await this.vulnerabilityRepository.findOne({ where: { id: vulnId } });
    if (!vuln) throw new NotFoundException('Vulnerability not found');

    vuln.assignedTo = userId;
    return this.vulnerabilityRepository.save(vuln);
  }

  // ==================== Incidents ====================

  async createIncident(
    organizationId: string,
    incidentData: Partial<SecurityIncident>,
  ): Promise<SecurityIncident> {
    const incident = this.incidentRepository.create({
      ...incidentData,
      organizationId,
      status: 'open',
      reportedAt: new Date(),
    });
    return this.incidentRepository.save(incident);
  }

  async findIncidents(
    organizationId: string,
    filters: {
      status?: string;
      severity?: VulnerabilitySeverity;
      startDate?: Date;
      endDate?: Date;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SecurityIncident[]; total: number }> {
    const query = this.incidentRepository
      .createQueryBuilder('incident')
      .where('incident.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('incident.status = :status', { status: filters.status });
    }
    if (filters.severity) {
      query.andWhere('incident.severity = :severity', { severity: filters.severity });
    }
    if (filters.startDate && filters.endDate) {
      query.andWhere('incident.reportedAt BETWEEN :startDate AND :endDate', { startDate: filters.startDate, endDate: filters.endDate });
    }
    if (filters.search) {
      query.andWhere('incident.title ILIKE :search OR incident.description ILIKE :search', { search: `%${filters.search}%` });
    }

    query.orderBy('incident.reportedAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateIncident(
    incidentId: string,
    updateData: Partial<SecurityIncident>,
  ): Promise<SecurityIncident> {
    const incident = await this.incidentRepository.findOne({ where: { id: incidentId } });
    if (!incident) throw new NotFoundException('Incident not found');

    if (updateData.status === 'contained' && !incident.containedAt) {
      incident.containedAt = new Date();
    }
    if (updateData.status === 'closed' && !incident.resolvedAt) {
      incident.resolvedAt = new Date();
    }

    Object.assign(incident, updateData);
    return this.incidentRepository.save(incident);
  }

  async addIncidentTimelineEntry(
    incidentId: string,
    entry: Record<string, any>,
  ): Promise<SecurityIncident> {
    const incident = await this.incidentRepository.findOne({ where: { id: incidentId } });
    if (!incident) throw new NotFoundException('Incident not found');

    const timeline = incident.timeline || [];
    timeline.push({ ...entry, timestamp: new Date() });
    incident.timeline = timeline;
    return this.incidentRepository.save(incident);
  }

  // ==================== Compliance ====================

  async createFramework(
    organizationId: string,
    frameworkData: Partial<ComplianceFramework>,
  ): Promise<ComplianceFramework> {
    const framework = this.frameworkRepository.create({
      ...frameworkData,
      organizationId,
    });
    return this.frameworkRepository.save(framework);
  }

  async findFrameworks(
    organizationId: string,
    filters: { standard?: ComplianceStandard; status?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: ComplianceFramework[]; total: number }> {
    const query = this.frameworkRepository
      .createQueryBuilder('framework')
      .where('framework.organizationId = :organizationId', { organizationId });

    if (filters.standard) {
      query.andWhere('framework.standard = :standard', { standard: filters.standard });
    }
    if (filters.status) {
      query.andWhere('framework.status = :status', { status: filters.status });
    }

    query.orderBy('framework.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateFrameworkScore(frameworkId: string, overallScore: number): Promise<ComplianceFramework> {
    const framework = await this.frameworkRepository.findOne({ where: { id: frameworkId } });
    if (!framework) throw new NotFoundException('Compliance framework not found');

    framework.overallScore = overallScore;
    return this.frameworkRepository.save(framework);
  }

  async createControl(controlData: Partial<ComplianceControl>): Promise<ComplianceControl> {
    const control = this.controlRepository.create(controlData);
    return this.controlRepository.save(control);
  }

  async updateControlStatus(
    controlId: string,
    status: string,
    testResults?: Record<string, any>,
    userId?: string,
  ): Promise<ComplianceControl> {
    const control = await this.controlRepository.findOne({ where: { id: controlId } });
    if (!control) throw new NotFoundException('Control not found');

    control.status = status;
    if (testResults) control.testResults = testResults;
    if (userId) {
      control.testedBy = userId;
      control.lastTestedAt = new Date();
    }

    return this.controlRepository.save(control);
  }

  // ==================== Policies ====================

  async createPolicy(
    organizationId: string,
    userId: string,
    policyData: Partial<SecurityPolicy>,
  ): Promise<SecurityPolicy> {
    const policy = this.policyRepository.create({
      ...policyData,
      organizationId,
      createdBy: userId,
      status: 'draft',
    });
    return this.policyRepository.save(policy);
  }

  async findPolicies(
    organizationId: string,
    filters: { status?: string; policyType?: string; search?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: SecurityPolicy[]; total: number }> {
    const query = this.policyRepository
      .createQueryBuilder('policy')
      .where('policy.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('policy.status = :status', { status: filters.status });
    }
    if (filters.policyType) {
      query.andWhere('policy.policyType = :policyType', { policyType: filters.policyType });
    }
    if (filters.search) {
      query.andWhere('policy.title ILIKE :search OR policy.description ILIKE :search', { search: `%${filters.search}%` });
    }

    query.orderBy('policy.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async approvePolicy(policyId: string, userId: string): Promise<SecurityPolicy> {
    const policy = await this.policyRepository.findOne({ where: { id: policyId } });
    if (!policy) throw new NotFoundException('Policy not found');

    policy.status = 'active';
    policy.approvedBy = userId;
    policy.approvedAt = new Date();
    policy.effectiveDate = new Date();
    return this.policyRepository.save(policy);
  }

  // ==================== Access Reviews ====================

  async createAccessReview(
    organizationId: string,
    userId: string,
    reviewData: Partial<SecurityAccessReview>,
  ): Promise<SecurityAccessReview> {
    const review = this.accessReviewRepository.create({
      ...reviewData,
      organizationId,
      status: 'scheduled',
      assignedTo: userId,
    });
    return this.accessReviewRepository.save(review);
  }

  async findAccessReviews(
    organizationId: string,
    filters: { status?: string; reviewPeriod?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: SecurityAccessReview[]; total: number }> {
    const query = this.accessReviewRepository
      .createQueryBuilder('review')
      .where('review.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('review.status = :status', { status: filters.status });
    }
    if (filters.reviewPeriod) {
      query.andWhere('review.reviewPeriod = :reviewPeriod', { reviewPeriod: filters.reviewPeriod });
    }

    query.orderBy('review.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async completeAccessReview(reviewId: string): Promise<SecurityAccessReview> {
    const review = await this.accessReviewRepository.findOne({ where: { id: reviewId } });
    if (!review) throw new NotFoundException('Access review not found');

    review.status = 'completed';
    review.completedAt = new Date();
    return this.accessReviewRepository.save(review);
  }

  // ==================== Audit Logs ====================

  async createAuditLog(
    organizationId: string,
    logData: Partial<SecurityAuditLog>,
  ): Promise<SecurityAuditLog> {
    const auditLog = this.auditLogRepository.create({
      ...logData,
      organizationId,
      timestamp: new Date(),
    });
    return this.auditLogRepository.save(auditLog);
  }

  async findAuditLogs(
    organizationId: string,
    filters: {
      action?: string;
      userId?: string;
      resourceType?: string;
      resourceId?: string;
      startDate?: Date;
      endDate?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SecurityAuditLog[]; total: number }> {
    const query = this.auditLogRepository
      .createQueryBuilder('log')
      .where('log.organizationId = :organizationId', { organizationId });

    if (filters.action) {
      query.andWhere('log.action = :action', { action: filters.action });
    }
    if (filters.userId) {
      query.andWhere('log.userId = :userId', { userId: filters.userId });
    }
    if (filters.resourceType) {
      query.andWhere('log.resourceType = :resourceType', { resourceType: filters.resourceType });
    }
    if (filters.resourceId) {
      query.andWhere('log.resourceId = :resourceId', { resourceId: filters.resourceId });
    }
    if (filters.startDate && filters.endDate) {
      query.andWhere('log.timestamp BETWEEN :startDate AND :endDate', { startDate: filters.startDate, endDate: filters.endDate });
    }

    query.orderBy('log.timestamp', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 100;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }
}