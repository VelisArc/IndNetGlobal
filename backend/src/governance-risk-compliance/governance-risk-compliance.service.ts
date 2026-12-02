import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AuditService } from '../audit/audit.service';
import {
  GRCRegulation,
  GRCRisk,
  GRCControl,
  GRCPolicy,
  GRCAudit,
  GRCFinding,
  GRCIncident,
  GRCTraining,
  GRCThirdPartyRisk,
  GRCBusinessContinuity,
  RegulationStatus,
  RiskRating,
  RiskCategory,
} from './entities';

/** Row counters are used to build the human readable business keys. */
async function nextNumber(
  repo: Repository<any>,
  organizationId: string,
  prefix: string,
  field: string,
): Promise<string> {
  const year = new Date().getFullYear();
  const count = await repo.count({ where: { organization_id: organizationId } as any });
  return `${prefix}-${year}-${String(count + 1).padStart(5, '0')}${field ? '' : ''}`;
}

function pageOf(query: any, max = 200) {
  const page = Math.max(1, parseInt(query?.page, 10) || 1);
  const limit = Math.min(max, Math.max(1, parseInt(query?.limit, 10) || 25));
  return { page, limit, skip: (page - 1) * limit };
}

@Injectable()
export class GovernanceRiskComplianceService {
  constructor(
    @InjectRepository(GRCRegulation)
    private readonly regulationRepo: Repository<GRCRegulation>,
    @InjectRepository(GRCRisk)
    private readonly riskRepo: Repository<GRCRisk>,
    @InjectRepository(GRCControl)
    private readonly controlRepo: Repository<GRCControl>,
    @InjectRepository(GRCPolicy)
    private readonly policyRepo: Repository<GRCPolicy>,
    @InjectRepository(GRCAudit)
    private readonly auditRepo: Repository<GRCAudit>,
    @InjectRepository(GRCFinding)
    private readonly findingRepo: Repository<GRCFinding>,
    @InjectRepository(GRCIncident)
    private readonly incidentRepo: Repository<GRCIncident>,
    @InjectRepository(GRCTraining)
    private readonly trainingRepo: Repository<GRCTraining>,
    @InjectRepository(GRCThirdPartyRisk)
    private readonly thirdPartyRepo: Repository<GRCThirdPartyRisk>,
    @InjectRepository(GRCBusinessContinuity)
    private readonly bcpRepo: Repository<GRCBusinessContinuity>,
    private readonly auditService: AuditService,
  ) {}

  // ---------------------------------------------------------------- regulations
  async createRegulation(organizationId: string, actorId: string, data: Partial<GRCRegulation>) {
    const regulation = this.regulationRepo.create({
      ...data,
      organization_id: organizationId,
      created_by_id: actorId,
    } as GRCRegulation);
    const saved = await this.regulationRepo.save(regulation);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.regulation.create',
      entityType: 'grc_regulation',
      entityId: saved.id,
      metadata: { name: saved.name, type: saved.regulation_type },
    } as any);
    return saved;
  }

  async listRegulations(organizationId: string, query: any = {}) {
    const { page, limit, skip } = pageOf(query);
    const qb = this.regulationRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :org', { org: organizationId });
    if (query.status) qb.andWhere('r.status = :status', { status: query.status });
    if (query.regulation_type)
      qb.andWhere('r.regulation_type = :type', { type: query.regulation_type });
    if (query.jurisdiction)
      qb.andWhere('r.jurisdiction = :jur', { jur: query.jurisdiction });
    if (query.q) qb.andWhere('r.name LIKE :q', { q: `%${query.q}%` });
    qb.skip(skip).take(limit).orderBy('r.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async updateRegulation(
    organizationId: string,
    actorId: string,
    id: string,
    data: Partial<GRCRegulation>,
  ) {
    const regulation = await this.regulationRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!regulation) throw new NotFoundException('Regulation not found');
    Object.assign(regulation, data);
    const saved = await this.regulationRepo.save(regulation);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.regulation.update',
      entityType: 'grc_regulation',
      entityId: id,
      metadata: data as any,
    } as any);
    return saved;
  }

  async removeRegulation(organizationId: string, actorId: string, id: string) {
    const regulation = await this.regulationRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!regulation) throw new NotFoundException('Regulation not found');
    await this.regulationRepo.remove(regulation);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.regulation.delete',
      entityType: 'grc_regulation',
      entityId: id,
    } as any);
    return { deleted: true };
  }

  // ---------------------------------------------------------------------- risks
  private ratingFrom(likelihood: string, impact: string): RiskRating {
    // 5x5 likelihood x impact matrix folded onto the 6-level rating scale.
    const l = ['rare', 'unlikely', 'possible', 'likely', 'almost_certain'].indexOf(likelihood);
    const i = ['insignificant', 'minor', 'moderate', 'major', 'catastrophic'].indexOf(impact);
    if (l < 0 || i < 0) throw new BadRequestException('Unknown likelihood or impact');
    const score = (l + 1) * (i + 1);
    if (score >= 20) return RiskRating.CRITICAL;
    if (score >= 15) return RiskRating.VERY_HIGH;
    if (score >= 10) return RiskRating.HIGH;
    if (score >= 5) return RiskRating.MEDIUM;
    if (score >= 3) return RiskRating.LOW;
    return RiskRating.VERY_LOW;
  }

  async createRisk(organizationId: string, actorId: string, data: Partial<GRCRisk>) {
    const inherent = this.ratingFrom(
      data.inherent_likelihood as string,
      data.inherent_impact as string,
    );
    const risk = this.riskRepo.create({
      ...data,
      risk_number: await nextNumber(
        this.riskRepo,
        organizationId,
        'RSK',
        '',
      ),
      inherent_rating: inherent,
      organization_id: organizationId,
      created_by_id: actorId,
    } as GRCRisk);
    // Residual/target ratings inherit the inherent one until an assessment
    // lowers them, which keeps the register internally consistent.
    (risk as any).residual_rating = inherent;
    (risk as any).target_rating = inherent;
    const saved = await this.riskRepo.save(risk);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.risk.create',
      entityType: 'grc_risk',
      entityId: saved.id,
      metadata: { riskNumber: saved.risk_number, rating: inherent },
    } as any);
    return saved;
  }

  async listRisks(organizationId: string, query: any = {}) {
    const { page, limit, skip } = pageOf(query);
    const qb = this.riskRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :org', { org: organizationId });
    if (query.category) qb.andWhere('r.category = :cat', { cat: query.category });
    if (query.inherent_rating)
      qb.andWhere('r.inherent_rating = :rating', { rating: query.inherent_rating });
    if (query.residual_rating)
      qb.andWhere('r.residual_rating = :rating', { rating: query.residual_rating });
    if (query.status) qb.andWhere('r.status = :status', { status: query.status });
    if (query.q) qb.andWhere('r.title LIKE :q', { q: `%${query.q}%` });
    qb.skip(skip).take(limit).orderBy('r.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async assessRisk(
    organizationId: string,
    actorId: string,
    id: string,
    data: {
      residual_likelihood: string;
      residual_impact: string;
      target_likelihood?: string;
      target_impact?: string;
      notes?: string;
    },
  ) {
    const risk = await this.riskRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!risk) throw new NotFoundException('Risk not found');
    const residual = this.ratingFrom(data.residual_likelihood, data.residual_impact);
    const target =
      data.target_likelihood && data.target_impact
        ? this.ratingFrom(data.target_likelihood, data.target_impact)
        : residual;
    risk.residual_likelihood = data.residual_likelihood as any;
    risk.residual_impact = data.residual_impact as any;
    risk.residual_rating = residual;
    risk.target_likelihood = (data.target_likelihood ?? data.residual_likelihood) as any;
    risk.target_impact = (data.target_impact ?? data.residual_impact) as any;
    risk.target_rating = target;
    risk.last_assessed_at = new Date();
    risk.assessed_by_id = actorId;
    const saved = await this.riskRepo.save(risk);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.risk.assess',
      entityType: 'grc_risk',
      entityId: id,
      metadata: { residual, target, notes: data.notes },
    } as any);
    return saved;
  }

  async updateRiskStatus(organizationId: string, actorId: string, id: string, status: string) {
    const risk = await this.riskRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!risk) throw new NotFoundException('Risk not found');
    risk.status = status as any;
    const saved = await this.riskRepo.save(risk);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.risk.status',
      entityType: 'grc_risk',
      entityId: id,
      metadata: { status },
    } as any);
    return saved;
  }

  // ------------------------------------------------------------------- controls
  async createControl(organizationId: string, actorId: string, data: Partial<GRCControl>) {
    const control = this.controlRepo.create({
      ...data,
      control_number: await nextNumber(this.controlRepo, organizationId, 'CTL', ''),
      organization_id: organizationId,
      created_by_id: actorId,
    } as GRCControl);
    const saved = await this.controlRepo.save(control);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.control.create',
      entityType: 'grc_control',
      entityId: saved.id,
      metadata: { controlNumber: saved.control_number, type: saved.type },
    } as any);
    return saved;
  }

  async listControls(organizationId: string, query: any = {}) {
    const { page, limit, skip } = pageOf(query);
    const qb = this.controlRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :org', { org: organizationId });
    if (query.type) qb.andWhere('c.type = :type', { type: query.type });
    if (query.status) qb.andWhere('c.status = :status', { status: query.status });
    if (query.owner_id) qb.andWhere('c.owner_id = :owner', { owner: query.owner_id });
    if (query.q) qb.andWhere('c.title LIKE :q', { q: `%${query.q}%` });
    qb.skip(skip).take(limit).orderBy('c.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async updateControl(
    organizationId: string,
    actorId: string,
    id: string,
    data: Partial<GRCControl>,
  ) {
    const control = await this.controlRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!control) throw new NotFoundException('Control not found');
    Object.assign(control, data);
    const saved = await this.controlRepo.save(control);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.control.update',
      entityType: 'grc_control',
      entityId: id,
      metadata: data as any,
    } as any);
    return saved;
  }

  // ------------------------------------------------------------------- policies
  async createPolicy(organizationId: string, actorId: string, data: Partial<GRCPolicy>) {
    const policy = this.policyRepo.create({
      ...data,
      policy_number: await nextNumber(this.policyRepo, organizationId, 'POL', ''),
      organization_id: organizationId,
      created_by_id: actorId,
    } as GRCPolicy);
    const saved = await this.policyRepo.save(policy);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.policy.create',
      entityType: 'grc_policy',
      entityId: saved.id,
      metadata: { policyNumber: saved.policy_number },
    } as any);
    return saved;
  }

  async listPolicies(organizationId: string, query: any = {}) {
    const { page, limit, skip } = pageOf(query);
    const qb = this.policyRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :org', { org: organizationId });
    if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    if (query.category) qb.andWhere('p.category = :cat', { cat: query.category });
    if (query.q) qb.andWhere('p.title LIKE :q', { q: `%${query.q}%` });
    qb.skip(skip).take(limit).orderBy('p.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async updatePolicy(
    organizationId: string,
    actorId: string,
    id: string,
    data: Partial<GRCPolicy>,
  ) {
    const policy = await this.policyRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!policy) throw new NotFoundException('Policy not found');
    Object.assign(policy, data);
    const saved = await this.policyRepo.save(policy);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.policy.update',
      entityType: 'grc_policy',
      entityId: id,
      metadata: data as any,
    } as any);
    return saved;
  }

  // --------------------------------------------------------------------- audits
  async createAudit(organizationId: string, actorId: string, data: Partial<GRCAudit>) {
    const audit = this.auditRepo.create({
      ...data,
      audit_number: await nextNumber(this.auditRepo, organizationId, 'AUD', ''),
      organization_id: organizationId,
      created_by_id: actorId,
    } as GRCAudit);
    const saved = await this.auditRepo.save(audit);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.audit.create',
      entityType: 'grc_audit',
      entityId: saved.id,
      metadata: { auditNumber: saved.audit_number, type: saved.type },
    } as any);
    return saved;
  }

  async listAudits(organizationId: string, query: any = {}) {
    const { page, limit, skip } = pageOf(query);
    const qb = this.auditRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org: organizationId });
    if (query.type) qb.andWhere('a.type = :type', { type: query.type });
    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.q) qb.andWhere('a.title LIKE :q', { q: `%${query.q}%` });
    qb.skip(skip).take(limit).orderBy('a.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async updateAudit(
    organizationId: string,
    actorId: string,
    id: string,
    data: Partial<GRCAudit>,
  ) {
    const audit = await this.auditRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!audit) throw new NotFoundException('Audit not found');
    Object.assign(audit, data);
    const saved = await this.auditRepo.save(audit);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.audit.update',
      entityType: 'grc_audit',
      entityId: id,
      metadata: data as any,
    } as any);
    return saved;
  }

  async createFinding(
    organizationId: string,
    actorId: string,
    auditId: string,
    data: Partial<GRCFinding>,
  ) {
    const audit = await this.auditRepo.findOne({
      where: { id: auditId, organization_id: organizationId } as any,
    });
    if (!audit) throw new NotFoundException('Audit not found');
    const finding = this.findingRepo.create({
      ...data,
      audit_id: auditId,
      finding_number: await nextNumber(this.findingRepo, organizationId, 'FND', ''),
      organization_id: organizationId,
    } as GRCFinding);
    return this.findingRepo.save(finding);
  }

  async listFindings(organizationId: string, query: any = {}) {
    const { page, limit, skip } = pageOf(query);
    const qb = this.findingRepo
      .createQueryBuilder('f')
      .where('f.organization_id = :org', { org: organizationId });
    if (query.audit_id) qb.andWhere('f.audit_id = :a', { a: query.audit_id });
    if (query.severity) qb.andWhere('f.severity = :s', { s: query.severity });
    if (query.status) qb.andWhere('f.status = :status', { status: query.status });
    qb.skip(skip).take(limit).orderBy('f.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async resolveFinding(
    organizationId: string,
    actorId: string,
    id: string,
    data: { resolution_notes?: string } = {},
  ) {
    const finding = await this.findingRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!finding) throw new NotFoundException('Finding not found');
    finding.status = 'resolved' as any;
    finding.resolved_at = new Date();
    finding.resolved_by_id = actorId;
    if (data.resolution_notes) (finding as any).resolution_notes = data.resolution_notes;
    const saved = await this.findingRepo.save(finding);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.finding.resolve',
      entityType: 'grc_finding',
      entityId: id,
    } as any);
    return saved;
  }

  // ------------------------------------------------------------------ incidents
  async createIncident(organizationId: string, actorId: string, data: Partial<GRCIncident>) {
    const incident = this.incidentRepo.create({
      ...data,
      incident_number: await nextNumber(this.incidentRepo, organizationId, 'INC', ''),
      organization_id: organizationId,
      reporter_id: actorId,
      reported_at: new Date(),
    } as GRCIncident);
    const saved = await this.incidentRepo.save(incident);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.incident.create',
      entityType: 'grc_incident',
      entityId: saved.id,
      metadata: { incidentNumber: saved.incident_number, severity: saved.severity },
    } as any);
    return saved;
  }

  async listIncidents(organizationId: string, query: any = {}) {
    const { page, limit, skip } = pageOf(query);
    const qb = this.incidentRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :org', { org: organizationId });
    if (query.severity) qb.andWhere('i.severity = :s', { s: query.severity });
    if (query.status) qb.andWhere('i.status = :status', { status: query.status });
    if (query.q) qb.andWhere('i.title LIKE :q', { q: `%${query.q}%` });
    qb.skip(skip).take(limit).orderBy('i.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async advanceIncident(
    organizationId: string,
    actorId: string,
    id: string,
    stage: 'triage' | 'contain' | 'resolve' | 'close',
  ) {
    const incident = await this.incidentRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!incident) throw new NotFoundException('Incident not found');
    const now = new Date();
    const statusMap: Record<string, string> = {
      triage: 'triaged',
      contain: 'contained',
      resolve: 'resolved',
      close: 'closed',
    };
    incident.status = statusMap[stage] as any;
    if (stage === 'triage') incident.triaged_at = now;
    if (stage === 'contain') incident.contained_at = now;
    if (stage === 'resolve') incident.resolved_at = now;
    if (stage === 'close') incident.closed_at = now;
    const saved = await this.incidentRepo.save(incident);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: `grc.incident.${stage}`,
      entityType: 'grc_incident',
      entityId: id,
      metadata: { status: saved.status },
    } as any);
    return saved;
  }

  // ---------------------------------------------------------------- third party
  async createThirdPartyAssessment(
    organizationId: string,
    actorId: string,
    data: Partial<GRCThirdPartyRisk>,
  ) {
    const assessment = this.thirdPartyRepo.create({
      ...data,
      assessment_number: await nextNumber(this.thirdPartyRepo, organizationId, 'TPR', ''),
      organization_id: organizationId,
      assessed_by_id: actorId,
      assessed_at: new Date(),
    } as GRCThirdPartyRisk);
    const saved = await this.thirdPartyRepo.save(assessment);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.third_party.assess',
      entityType: 'grc_third_party_risk',
      entityId: saved.id,
      metadata: { supplierId: saved.supplier_id, tier: saved.tier },
    } as any);
    return saved;
  }

  async listThirdPartyAssessments(organizationId: string, query: any = {}) {
    const { page, limit, skip } = pageOf(query);
    const qb = this.thirdPartyRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :org', { org: organizationId });
    if (query.supplier_id)
      qb.andWhere('t.supplier_id = :s', { s: query.supplier_id });
    if (query.tier) qb.andWhere('t.tier = :tier', { tier: query.tier });
    if (query.assessment_status)
      qb.andWhere('t.assessment_status = :st', { st: query.assessment_status });
    qb.skip(skip).take(limit).orderBy('t.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  // ------------------------------------------------------------------ training
  async assignTraining(organizationId: string, actorId: string, data: Partial<GRCTraining>) {
    const training = this.trainingRepo.create({
      ...data,
      organization_id: organizationId,
      assigned_by_id: actorId,
      assigned_at: new Date(),
      status: 'assigned' as any,
    } as GRCTraining);
    return this.trainingRepo.save(training);
  }

  async listTraining(organizationId: string, query: any = {}) {
    const { page, limit, skip } = pageOf(query);
    const qb = this.trainingRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :org', { org: organizationId });
    if (query.user_id) qb.andWhere('t.user_id = :u', { u: query.user_id });
    if (query.policy_id) qb.andWhere('t.policy_id = :p', { p: query.policy_id });
    if (query.status) qb.andWhere('t.status = :status', { status: query.status });
    qb.skip(skip).take(limit).orderBy('t.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async completeTraining(organizationId: string, actorId: string, id: string, score: number) {
    const training = await this.trainingRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!training) throw new NotFoundException('Training record not found');
    training.status = 'completed' as any;
    training.completed_at = new Date();
    training.score = score;
    return this.trainingRepo.save(training);
  }

  // ------------------------------------------------------- business continuity
  async createContinuityPlan(organizationId: string, actorId: string, data: Partial<GRCBusinessContinuity>) {
    const plan = this.bcpRepo.create({
      ...data,
      plan_number: await nextNumber(this.bcpRepo, organizationId, 'BCP', ''),
      organization_id: organizationId,
      created_by_id: actorId,
    } as GRCBusinessContinuity);
    const saved = await this.bcpRepo.save(plan);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.bcp.create',
      entityType: 'grc_business_continuity',
      entityId: saved.id,
      metadata: { planNumber: saved.plan_number },
    } as any);
    return saved;
  }

  async listContinuityPlans(organizationId: string, query: any = {}) {
    const { page, limit, skip } = pageOf(query);
    const qb = this.bcpRepo
      .createQueryBuilder('b')
      .where('b.organization_id = :org', { org: organizationId });
    if (query.status) qb.andWhere('b.status = :status', { status: query.status });
    if (query.q) qb.andWhere('b.title LIKE :q', { q: `%${query.q}%` });
    qb.skip(skip).take(limit).orderBy('b.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async updateContinuityPlan(
    organizationId: string,
    actorId: string,
    id: string,
    data: Partial<GRCBusinessContinuity>,
  ) {
    const plan = await this.bcpRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!plan) throw new NotFoundException('Continuity plan not found');
    Object.assign(plan, data);
    const saved = await this.bcpRepo.save(plan);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'grc.bcp.update',
      entityType: 'grc_business_continuity',
      entityId: id,
      metadata: data as any,
    } as any);
    return saved;
  }

  // ------------------------------------------------------------------- summary
  async summary(organizationId: string) {
    const [
      regulations,
      applicableRegulations,
      nonCompliantRegulations,
      risks,
      highRisks,
      openIncidents,
      criticalIncidents,
      controls,
      ineffectiveControls,
      policies,
      audits,
      openFindings,
      overdueTraining,
    ] = await Promise.all([
      this.regulationRepo.count({ where: { organization_id: organizationId } as any }),
      this.regulationRepo.count({
        where: { organization_id: organizationId, status: RegulationStatus.APPLICABLE } as any,
      }),
      this.regulationRepo.count({
        where: {
          organization_id: organizationId,
          status: RegulationStatus.NON_COMPLIANT,
        } as any,
      }),
      this.riskRepo.count({ where: { organization_id: organizationId } as any }),
      this.riskRepo.count({
        where: { organization_id: organizationId, residual_rating: RiskRating.HIGH } as any,
      }),
      this.incidentRepo.count({
        where: { organization_id: organizationId, status: 'open' } as any,
      }),
      this.incidentRepo.count({
        where: { organization_id: organizationId, severity: 'critical' } as any,
      }),
      this.controlRepo.count({ where: { organization_id: organizationId } as any }),
      this.controlRepo.count({
        where: { organization_id: organizationId, status: 'ineffective' } as any,
      }),
      this.policyRepo.count({ where: { organization_id: organizationId } as any }),
      this.auditRepo.count({ where: { organization_id: organizationId } as any }),
      this.findingRepo.count({
        where: { organization_id: organizationId, status: 'open' } as any,
      }),
      this.trainingRepo.count({
        where: { organization_id: organizationId, status: 'overdue' } as any,
      }),
    ]);

    const risksByCategory = await this.riskRepo
      .createQueryBuilder('r')
      .select('r.category', 'category')
      .addSelect('COUNT(*)', 'total')
      .where('r.organization_id = :org', { org: organizationId })
      .groupBy('r.category')
      .getRawMany();

    return {
      regulations: {
        total: regulations,
        applicable: applicableRegulations,
        nonCompliant: nonCompliantRegulations,
      },
      risks: { total: risks, highResidual: highRisks, byCategory: risksByCategory },
      controls: { total: controls, ineffective: ineffectiveControls },
      policies: { total: policies },
      audits: { total: audits, openFindings },
      incidents: { open: openIncidents, critical: criticalIncidents },
      training: { overdue: overdueTraining },
    };
  }
}
