import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  Risk,
  RiskCategory,
  RiskStatus,
  RiskLikelihood,
  RiskImpact,
  RiskRating,
  RiskMitigation,
  MitigationStatus,
  RiskReview,
  RiskIncident,
  IncidentSeverity,
  IncidentStatus,
  RiskHeatMap,
  HeatMapType,
  RiskAppetite,
  RiskAppetiteType,
  RiskAppetiteLevel,
  BusinessContinuityPlan,
  BCPlanStatus,
  BCPriority,
  ThirdPartyRisk,
  ThirdPartyRiskTier,
} from './entities/risk.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService as NotificationsService } from '../notifications/services/notification.service';

export interface CreateRiskDto {
  title: string;
  description?: string;
  category: RiskCategory;
  likelihood: RiskLikelihood;
  impact: RiskImpact;
  supplier_id?: string;
  product_id?: string;
  purchase_order_id?: string;
  contract_id?: string;
  project_id?: string;
  location_id?: string;
  business_unit_id?: string;
  owner_id?: string;
  risk_cause?: string;
  risk_consequence?: string;
  risk_drivers?: Record<string, any>;
  existing_controls?: Record<string, any>;
  estimated_financial_impact?: number;
  currency?: string;
  key_risk_indicators?: Record<string, any>;
}

export interface CreateMitigationDto {
  risk_id: string;
  title: string;
  description?: string;
  strategy: string;
  owner_id?: string;
  due_date?: Date;
  estimated_cost?: number;
  action_plan?: Record<string, any>;
  success_criteria?: Record<string, any>;
}

export interface AssessRiskDto {
  risk_id: string;
  likelihood: RiskLikelihood;
  impact: RiskImpact;
  review_notes?: string;
  control_effectiveness?: Record<string, any>;
}

export interface CreateIncidentDto {
  risk_id?: string;
  title: string;
  description?: string;
  severity: IncidentSeverity;
  occurred_date?: Date;
  reported_by_id?: string;
  assigned_to_id?: string;
  financial_impact?: number;
  currency?: string;
  root_cause?: Record<string, any>;
}

export interface CreateBCPDto {
  plan_code: string;
  name: string;
  description?: string;
  priority: BCPriority;
  business_process_id?: string;
  business_process_name?: string;
  rto_hours?: number;
  rpo_hours?: number;
  recovery_strategies?: Record<string, any>;
  dependencies?: Record<string, any>;
  resources_required?: Record<string, any>;
  contact_list?: Record<string, any>;
  escalation_procedures?: Record<string, any>;
  owner_id?: string;
}

export interface AssessThirdPartyRiskDto {
  supplier_id: string;
  tier: ThirdPartyRiskTier;
  category_scores?: Record<string, any>;
  questionnaire_responses?: Record<string, any>;
  evidence_documents?: Record<string, any>;
  assessed_by_id?: string;
}

@Injectable()
export class RiskManagementService {
  private readonly logger = new Logger(RiskManagementService.name);

  constructor(
    @InjectRepository(Risk)
    private readonly riskRepo: Repository<Risk>,
    @InjectRepository(RiskMitigation)
    private readonly mitigationRepo: Repository<RiskMitigation>,
    @InjectRepository(RiskReview)
    private readonly reviewRepo: Repository<RiskReview>,
    @InjectRepository(RiskIncident)
    private readonly incidentRepo: Repository<RiskIncident>,
    @InjectRepository(RiskHeatMap)
    private readonly heatMapRepo: Repository<RiskHeatMap>,
    @InjectRepository(RiskAppetite)
    private readonly appetiteRepo: Repository<RiskAppetite>,
    @InjectRepository(BusinessContinuityPlan)
    private readonly bcpRepo: Repository<BusinessContinuityPlan>,
    @InjectRepository(ThirdPartyRisk)
    private readonly thirdPartyRiskRepo: Repository<ThirdPartyRisk>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private calculateRiskScore(likelihood: RiskLikelihood, impact: RiskImpact): number {
    const likelihoodValues: Record<RiskLikelihood, number> = {
      [RiskLikelihood.RARE]: 1,
      [RiskLikelihood.UNLIKELY]: 2,
      [RiskLikelihood.POSSIBLE]: 3,
      [RiskLikelihood.LIKELY]: 4,
      [RiskLikelihood.ALMOST_CERTAIN]: 5,
    };

    const impactValues: Record<RiskImpact, number> = {
      [RiskImpact.INSIGNIFICANT]: 1,
      [RiskImpact.MINOR]: 2,
      [RiskImpact.MODERATE]: 3,
      [RiskImpact.MAJOR]: 4,
      [RiskImpact.CATASTROPHIC]: 5,
    };

    return likelihoodValues[likelihood] * impactValues[impact];
  }

  private calculateRiskRating(score: number): RiskRating {
    if (score >= 20) return RiskRating.CRITICAL;
    if (score >= 15) return RiskRating.HIGH;
    if (score >= 10) return RiskRating.MEDIUM;
    return RiskRating.LOW;
  }

  async createRisk(organizationId: string, userId: string, dto: CreateRiskDto): Promise<Risk> {
    const organization = await this.organizationRepo.findOne({ where: { id: organizationId } });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    // Validate supplier
    if (dto.supplier_id) {
      const supplier = await this.supplierRepo.findOne({ where: { id: dto.supplier_id, org_id: organizationId } });
      if (!supplier) throw new NotFoundException('Supplier not found');
    }

    // Validate product
    if (dto.product_id) {
      const product = await this.productRepo.findOne({ where: { id: dto.product_id, organization_id: organizationId } });
      if (!product) throw new NotFoundException('Product not found');
    }

    // Validate PO
    if (dto.purchase_order_id) {
      const po = await this.poRepo.findOne({ where: { id: dto.purchase_order_id, organization_id: organizationId } });
      if (!po) throw new NotFoundException('Purchase Order not found');
    }

    // Validate owner
    if (dto.owner_id) {
      const owner = await this.userRepo.findOne({ where: { id: dto.owner_id } });
      if (!owner) throw new NotFoundException('Owner not found');
    }

    const riskScore = this.calculateRiskScore(dto.likelihood, dto.impact);
    const riskRating = this.calculateRiskRating(riskScore);

    const riskNumber = await this.generateRiskNumber(organizationId);

    const risk = this.riskRepo.create({
      risk_number: riskNumber,
      title: dto.title,
      description: dto.description,
      category: dto.category,
      likelihood: dto.likelihood,
      impact: dto.impact,
      risk_score: riskScore,
      risk_rating: riskRating,
      inherent_risk_score: riskScore,
      residual_risk_score: riskScore,
      supplier_id: dto.supplier_id,
      product_id: dto.product_id,
      purchase_order_id: dto.purchase_order_id,
      contract_id: dto.contract_id,
      project_id: dto.project_id,
      location_id: dto.location_id,
      business_unit_id: dto.business_unit_id,
      owner_id: dto.owner_id,
      identified_by_id: userId,
      identified_date: new Date(),
      risk_cause: dto.risk_cause,
      risk_consequence: dto.risk_consequence,
      risk_drivers: dto.risk_drivers,
      existing_controls: dto.existing_controls,
      estimated_financial_impact: dto.estimated_financial_impact || 0,
      currency: dto.currency || 'USD',
      key_risk_indicators: dto.key_risk_indicators,
      organization_id: organizationId,
    });

    const saved = await this.riskRepo.save(risk);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'CREATE',
      resource_type: 'Risk',
      resource_id: saved.id,
      metadata: { new_values: saved },
    });

    // Notify owner
    if (dto.owner_id && dto.owner_id !== userId) {
      await this.notificationsService.sendInApp(dto.owner_id, {
        title: 'New Risk Assigned',
        body: `Risk ${riskNumber} has been assigned to you`,
        type: 'warning',
        metadata: { resource_type: 'Risk', resource_id: saved.id },
      });
    }

    this.eventEmitter.emit('risk.created', { risk: saved, userId, organizationId });

    return saved;
  }

  private async generateRiskNumber(organizationId: string): Promise<string> {
    const prefix = 'RSK';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.riskRepo.count({
      where: { organization_id: organizationId, risk_number: `${prefix}-${dateStr}-%` },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  async getRisk(organizationId: string, id: string): Promise<Risk> {
    const risk = await this.riskRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['supplier', 'product', 'purchase_order', 'owner', 'identified_by', 'mitigations', 'reviews', 'incidents'],
    });
    if (!risk) throw new NotFoundException('Risk not found');
    return risk;
  }

  async getRisks(
    organizationId: string,
    filters: {
      status?: RiskStatus;
      category?: RiskCategory;
      risk_rating?: RiskRating;
      supplier_id?: string;
      product_id?: string;
      owner_id?: string;
      date_from?: Date;
      date_to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: Risk[]; total: number; page: number; limit: number }> {
    const { status, category, risk_rating, supplier_id, product_id, owner_id, date_from, date_to, page = 1, limit = 20 } = filters;

    const query = this.riskRepo.createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('r.supplier', 'supplier')
      .leftJoinAndSelect('r.product', 'product')
      .leftJoinAndSelect('r.owner', 'owner')
      .leftJoinAndSelect('r.mitigations', 'mitigations');

    if (status) query.andWhere('r.status = :status', { status });
    if (category) query.andWhere('r.category = :category', { category });
    if (risk_rating) query.andWhere('r.risk_rating = :risk_rating', { risk_rating });
    if (supplier_id) query.andWhere('r.supplier_id = :supplier_id', { supplier_id });
    if (product_id) query.andWhere('r.product_id = :product_id', { product_id });
    if (owner_id) query.andWhere('r.owner_id = :owner_id', { owner_id });
    if (date_from) query.andWhere('r.identified_date >= :date_from', { date_from });
    if (date_to) query.andWhere('r.identified_date <= :date_to', { date_to });

    query.orderBy('r.identified_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total, page, limit };
  }

  async assessRisk(organizationId: string, userId: string, dto: AssessRiskDto): Promise<Risk> {
    const risk = await this.getRisk(organizationId, dto.risk_id);

    const oldScore = risk.risk_score;
    const oldRating = risk.risk_rating;

    risk.likelihood = dto.likelihood;
    risk.impact = dto.impact;
    risk.risk_score = this.calculateRiskScore(dto.likelihood, dto.impact);
    risk.risk_rating = this.calculateRiskRating(risk.risk_score);
    risk.residual_risk_score = risk.risk_score; // Would be adjusted based on controls
    risk.status = RiskStatus.ASSESSED;
    risk.assessed_date = new Date();
    risk.assessed_by_id = userId;
    risk.control_effectiveness = dto.control_effectiveness;

    const saved = await this.riskRepo.save(risk);

    // Create review record
    const review = this.reviewRepo.create({
      risk_id: risk.id,
      review_date: new Date(),
      reviewer_id: userId,
      likelihood: dto.likelihood,
      impact: dto.impact,
      risk_score: risk.risk_score,
      risk_rating: risk.risk_rating,
      review_notes: dto.review_notes,
      changes: {
        old_score: oldScore,
        new_score: risk.risk_score,
        old_rating: oldRating,
        new_rating: risk.risk_rating,
      },
      organization_id: organizationId,
    });
    await this.reviewRepo.save(review);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ASSESS',
      resource_type: 'Risk',
      resource_id: risk.id,
      metadata: {
        old_values: { risk_score: oldScore, risk_rating: oldRating },
        new_values: { risk_score: risk.risk_score, risk_rating: risk.risk_rating },
      },
    });

    this.eventEmitter.emit('risk.assessed', { risk: saved, userId, organizationId });

    return saved;
  }

  async addMitigation(organizationId: string, userId: string, dto: CreateMitigationDto): Promise<RiskMitigation> {
    const risk = await this.getRisk(organizationId, dto.risk_id);

    const mitigation = this.mitigationRepo.create({
      risk_id: dto.risk_id,
      title: dto.title,
      description: dto.description,
      strategy: dto.strategy,
      owner_id: dto.owner_id,
      due_date: dto.due_date,
      estimated_cost: dto.estimated_cost || 0,
      action_plan: dto.action_plan,
      success_criteria: dto.success_criteria,
      organization_id: organizationId,
    });

    const saved = await this.mitigationRepo.save(mitigation);

    // Update risk status
    if (risk.status === RiskStatus.ASSESSED || risk.status === RiskStatus.IDENTIFIED) {
      risk.status = RiskStatus.MITIGATING;
      await this.riskRepo.save(risk);
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'CREATE',
      resource_type: 'RiskMitigation',
      resource_id: saved.id,
      metadata: { new_values: saved },
    });

    // Notify owner
    if (dto.owner_id) {
      await this.notificationsService.sendInApp(dto.owner_id, {
        title: 'New Risk Mitigation Assigned',
        body: `Mitigation "${dto.title}" has been assigned to you for risk ${risk.risk_number}`,
        type: 'info',
        metadata: { resource_type: 'RiskMitigation', resource_id: saved.id },
      });
    }

    this.eventEmitter.emit('risk.mitigation.created', { mitigation: saved, risk, userId, organizationId });

    return saved;
  }

  async updateMitigationStatus(
    organizationId: string,
    mitigationId: string,
    status: MitigationStatus,
    userId: string,
    progress?: number,
  ): Promise<RiskMitigation> {
    const mitigation = await this.mitigationRepo.findOne({
      where: { id: mitigationId },
      relations: ['risk'],
    });

    if (!mitigation || mitigation.risk.organization_id !== organizationId) {
      throw new NotFoundException('Mitigation not found');
    }

    const oldStatus = mitigation.status;
    mitigation.status = status;
    if (progress !== undefined) mitigation.progress_percentage = progress;

    if (status === MitigationStatus.IN_PROGRESS && !mitigation.start_date) {
      mitigation.start_date = new Date();
    }

    if (status === MitigationStatus.COMPLETED) {
      mitigation.completed_date = new Date();
      mitigation.progress_percentage = 100;
    }

    const saved = await this.mitigationRepo.save(mitigation);

    // Check if all mitigations for this risk are completed
    const allMitigations = await this.mitigationRepo.find({ where: { risk_id: mitigation.risk_id } });
    const allCompleted = allMitigations.every(m => m.status === MitigationStatus.COMPLETED);
    const anyInProgress = allMitigations.some(m => m.status === MitigationStatus.IN_PROGRESS);

    if (allCompleted) {
      mitigation.risk.status = RiskStatus.MONITORED;
      await this.riskRepo.save(mitigation.risk);
    } else if (anyInProgress) {
      mitigation.risk.status = RiskStatus.MITIGATING;
      await this.riskRepo.save(mitigation.risk);
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'UPDATE',
      resource_type: 'RiskMitigation',
      resource_id: mitigationId,
      metadata: { old_values: { status: oldStatus }, new_values: { status } },
    });

    this.eventEmitter.emit('risk.mitigation.status_changed', { mitigation: saved, oldStatus, newStatus: status, userId, organizationId });

    return saved;
  }

  async createIncident(organizationId: string, userId: string, dto: CreateIncidentDto): Promise<RiskIncident> {
    const incidentNumber = await this.generateIncidentNumber(organizationId);

    const incident = this.incidentRepo.create({
      incident_number: incidentNumber,
      risk_id: dto.risk_id,
      title: dto.title,
      description: dto.description,
      severity: dto.severity,
      status: IncidentStatus.REPORTED,
      reported_date: new Date(),
      occurred_date: dto.occurred_date || new Date(),
      reported_by_id: dto.reported_by_id || userId,
      assigned_to_id: dto.assigned_to_id,
      financial_impact: dto.financial_impact || 0,
      currency: dto.currency || 'USD',
      root_cause: dto.root_cause,
      organization_id: organizationId,
    });

    const saved = await this.incidentRepo.save(incident);

    // If linked to risk, update risk status
    if (dto.risk_id) {
      const risk = await this.getRisk(organizationId, dto.risk_id);
      if (risk.status !== RiskStatus.ESCALATED) {
        risk.status = RiskStatus.ESCALATED;
        await this.riskRepo.save(risk);
      }
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'CREATE',
      resource_type: 'RiskIncident',
      resource_id: saved.id,
      metadata: { new_values: saved },
    });

    // Notify assigned user
    if (dto.assigned_to_id) {
      await this.notificationsService.sendInApp(dto.assigned_to_id, {
        title: 'New Risk Incident Assigned',
        body: `Incident ${incidentNumber} has been assigned to you`,
        type: 'warning',
        metadata: { resource_type: 'RiskIncident', resource_id: saved.id },
      });
    }

    this.eventEmitter.emit('risk.incident.created', { incident: saved, userId, organizationId });

    return saved;
  }

  private async generateIncidentNumber(organizationId: string): Promise<string> {
    const prefix = 'INC';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.incidentRepo.count({
      where: { organization_id: organizationId, incident_number: `${prefix}-${dateStr}-%` },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  async getIncidents(
    organizationId: string,
    filters: {
      status?: IncidentStatus;
      severity?: IncidentSeverity;
      risk_id?: string;
      assigned_to_id?: string;
      date_from?: Date;
      date_to?: Date;
    } = {},
  ): Promise<RiskIncident[]> {
    const { status, severity, risk_id, assigned_to_id, date_from, date_to } = filters;

    const query = this.incidentRepo.createQueryBuilder('i')
      .where('i.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('i.risk', 'risk')
      .leftJoinAndSelect('i.assigned_to', 'assigned_to')
      .leftJoinAndSelect('i.reported_by', 'reported_by');

    if (status) query.andWhere('i.status = :status', { status });
    if (severity) query.andWhere('i.severity = :severity', { severity });
    if (risk_id) query.andWhere('i.risk_id = :risk_id', { risk_id });
    if (assigned_to_id) query.andWhere('i.assigned_to_id = :assigned_to_id', { assigned_to_id });
    if (date_from) query.andWhere('i.reported_date >= :date_from', { date_from });
    if (date_to) query.andWhere('i.reported_date <= :date_to', { date_to });

    return query.orderBy('i.reported_date', 'DESC').getMany();
  }

  async createHeatMap(organizationId: string, userId: string, dto: {
    name: string;
    heat_map_type: HeatMapType;
    filters?: Record<string, any>;
    configuration?: Record<string, any>;
  }): Promise<RiskHeatMap> {
    // Generate heat map data based on type
    const data = await this.generateHeatMapData(organizationId, dto.heat_map_type, dto.filters);

    const heatMap = this.heatMapRepo.create({
      name: dto.name,
      heat_map_type: dto.heat_map_type,
      filters: dto.filters,
      data,
      configuration: dto.configuration,
      created_by_id: userId,
      organization_id: organizationId,
    });

    return this.heatMapRepo.save(heatMap);
  }

  private async generateHeatMapData(organizationId: string, type: HeatMapType, filters?: Record<string, any>): Promise<Record<string, any>> {
    const query = this.riskRepo.createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });

    if (filters?.status) query.andWhere('r.status = :status', { status: filters.status });
    if (filters?.category) query.andWhere('r.category = :category', { category: filters.category });
    if (filters?.date_from) query.andWhere('r.identified_date >= :date_from', { date_from: filters.date_from });
    if (filters?.date_to) query.andWhere('r.identified_date <= :date_to', { date_to: filters.date_to });

    const risks = await query.getMany();

    const data: Record<string, any> = {};

    switch (type) {
      case HeatMapType.LIKELIHOOD_IMPACT:
        const matrix: Record<string, Record<string, number>> = {};
        risks.forEach(r => {
          if (!matrix[r.likelihood]) matrix[r.likelihood] = {};
          matrix[r.likelihood][r.impact] = (matrix[r.likelihood][r.impact] || 0) + 1;
        });
        data.matrix = matrix;
        break;

      case HeatMapType.CATEGORY_RATING:
        const categoryRating: Record<string, Record<string, number>> = {};
        risks.forEach(r => {
          if (!categoryRating[r.category]) categoryRating[r.category] = {};
          categoryRating[r.category][r.risk_rating] = (categoryRating[r.category][r.risk_rating] || 0) + 1;
        });
        data.matrix = categoryRating;
        break;

      case HeatMapType.SUPPLIER_RISK:
        const supplierRisk: Record<string, any> = {};
        risks.filter(r => r.supplier_id).forEach(r => {
          if (!supplierRisk[r.supplier_id]) {
            supplierRisk[r.supplier_id] = {
              supplier_name: r.supplier?.company_name || 'Unknown',
              count: 0,
              total_score: 0,
              max_rating: RiskRating.LOW,
            };
          }
          supplierRisk[r.supplier_id].count++;
          supplierRisk[r.supplier_id].total_score += r.risk_score;
          const ratings = [RiskRating.LOW, RiskRating.MEDIUM, RiskRating.HIGH, RiskRating.CRITICAL];
          if (ratings.indexOf(r.risk_rating) > ratings.indexOf(supplierRisk[r.supplier_id].max_rating)) {
            supplierRisk[r.supplier_id].max_rating = r.risk_rating;
          }
        });
        data.suppliers = supplierRisk;
        break;
    }

    return data;
  }

  async getHeatMaps(organizationId: string, type?: HeatMapType): Promise<RiskHeatMap[]> {
    const query = this.heatMapRepo.createQueryBuilder('hm')
      .where('hm.organization_id = :organizationId', { organizationId });
    if (type) query.andWhere('hm.heat_map_type = :type', { type });
    return query.orderBy('hm.created_at', 'DESC').getMany();
  }

  async setRiskAppetite(organizationId: string, userId: string, dto: {
    appetite_type: RiskAppetiteType;
    level: RiskAppetiteLevel;
    statement?: string;
    thresholds?: Record<string, any>;
    metrics?: Record<string, any>;
    effective_date?: Date;
    review_date?: Date;
  }): Promise<RiskAppetite> {
    const appetite = this.appetiteRepo.create({
      appetite_type: dto.appetite_type,
      level: dto.level,
      statement: dto.statement,
      thresholds: dto.thresholds,
      metrics: dto.metrics,
      approved_by_id: userId,
      approved_at: new Date(),
      effective_date: dto.effective_date || new Date(),
      review_date: dto.review_date,
      organization_id: organizationId,
    });

    return this.appetiteRepo.save(appetite);
  }

  async getRiskAppetite(organizationId: string): Promise<RiskAppetite[]> {
    return this.appetiteRepo.find({
      where: { organization_id: organizationId },
      order: { appetite_type: 'ASC' },
    });
  }

  async createBCP(organizationId: string, userId: string, dto: CreateBCPDto): Promise<BusinessContinuityPlan> {
    const existing = await this.bcpRepo.findOne({
      where: { plan_code: dto.plan_code, organization_id: organizationId },
    });
    if (existing) throw new BadRequestException('BCP with this code already exists');

    const bcp = this.bcpRepo.create({
      ...dto,
      owner_id: dto.owner_id || userId,
      organization_id: organizationId,
    });

    return this.bcpRepo.save(bcp);
  }

  async getBCPs(organizationId: string, status?: BCPlanStatus): Promise<BusinessContinuityPlan[]> {
    const query = this.bcpRepo.createQueryBuilder('b')
      .where('b.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('b.owner', 'owner')
      .leftJoinAndSelect('b.approved_by', 'approved_by');
    if (status) query.andWhere('b.status = :status', { status });
    return query.orderBy('b.priority', 'ASC').getMany();
  }

  async assessThirdPartyRisk(organizationId: string, userId: string, dto: AssessThirdPartyRiskDto): Promise<ThirdPartyRisk> {
    const supplier = await this.supplierRepo.findOne({
      where: { id: dto.supplier_id, org_id: organizationId },
    });
    if (!supplier) throw new NotFoundException('Supplier not found');

    // Calculate overall risk score from category scores
    let overallScore = 0;
    if (dto.category_scores) {
      const scores = Object.values(dto.category_scores) as number[];
      overallScore = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    }

    let tpr = await this.thirdPartyRiskRepo.findOne({
      where: { supplier_id: dto.supplier_id, organization_id: organizationId },
    });

    if (!tpr) {
      tpr = this.thirdPartyRiskRepo.create({
        supplier_id: dto.supplier_id,
        organization_id: organizationId,
      });
    }

    tpr.tier = dto.tier;
    tpr.assessment_status = 'COMPLETED';
    tpr.overall_risk_score = overallScore;
    tpr.category_scores = dto.category_scores;
    tpr.questionnaire_responses = dto.questionnaire_responses;
    tpr.evidence_documents = dto.evidence_documents;
    tpr.assessed_by_id = dto.assessed_by_id || userId;
    tpr.assessment_date = new Date();
    tpr.next_assessment_date = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year

    return this.thirdPartyRiskRepo.save(tpr);
  }

  async getThirdPartyRisks(organizationId: string, tier?: ThirdPartyRiskTier): Promise<ThirdPartyRisk[]> {
    const query = this.thirdPartyRiskRepo.createQueryBuilder('tpr')
      .where('tpr.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('tpr.supplier', 'supplier')
      .leftJoinAndSelect('tpr.assessed_by', 'assessed_by');
    if (tier) query.andWhere('tpr.tier = :tier', { tier });
    return query.orderBy('tpr.overall_risk_score', 'DESC').getMany();
  }

  async getRiskMetrics(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any> {
    const risks = await this.riskRepo.find({
      where: {
        organization_id: organizationId,
        identified_date: Between(dateFrom, dateTo),
      },
    });

    const total = risks.length;
    const byStatus = risks.reduce((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byCategory = risks.reduce((acc, r) => {
      acc[r.category] = (acc[r.category] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byRating = risks.reduce((acc, r) => {
      acc[r.risk_rating] = (acc[r.risk_rating] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const overdueMitigations = await this.mitigationRepo
      .createQueryBuilder('m')
      .innerJoin('m.risk', 'r')
      .where('r.organization_id = :organizationId', { organizationId })
      .andWhere('m.status IN (:...statuses)', { statuses: [MitigationStatus.NOT_STARTED, MitigationStatus.IN_PROGRESS] })
      .andWhere('m.due_date < :now', { now: new Date() })
      .getCount();

    const totalFinancialImpact = risks.reduce((sum, r) => sum + r.estimated_financial_impact, 0);

    return {
      period: { from: dateFrom, to: dateTo },
      summary: {
        total_risks: total,
        overdue_mitigations: overdueMitigations,
        total_financial_exposure: totalFinancialImpact,
        avg_risk_score: total > 0 ? risks.reduce((sum, r) => sum + r.risk_score, 0) / total : 0,
      },
      by_status: byStatus,
      by_category: byCategory,
      by_rating: byRating,
      risk_trend: risks.reduce((acc, r) => {
        const week = r.identified_date.toISOString().slice(0, 10);
        acc[week] = (acc[week] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }
}
