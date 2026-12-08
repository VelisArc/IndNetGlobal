import {
  Injectable,
  Logger,
  OnModuleInit,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

import { 
  SupplierCollaboration, 
  CollaborationType,
  CollaborationStatus,
  CollaborationMaturity,
} from '../entities/supplier-collaboration.entity';
import { SupplierCollaborationActivity } from '../entities/supplier-collaboration.entity';
import { SupplierCollaborationIdea } from '../entities/supplier-collaboration.entity';
import { SupplierCollaborationPortalAccess } from '../entities/supplier-collaboration.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Supplier } from '../../supplier-lifecycle-management/entities/supplier.entity';

import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { SupplierIntelligenceProfile } from '../../supplier-intelligence/entities/supplier-profile-intelligence.entity';
import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { ContractManagementService } from '../../contract-management/contract-management.service';
import { AiService } from '../../ai/ai.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AuditService } from '../../audit/audit.service';
import { UtilsModule } from '../../utils/utils.module';

interface CollaborationRecommendation {
  supplierId: string;
  supplierName: string;
  collaborationType: CollaborationType;
  rationale: string;
  estimatedValue: number;
  confidence: number;
  prerequisites: string[];
}

@Injectable()
export class SupplierCollaborationService implements OnModuleInit {
  private readonly logger = new Logger(SupplierCollaborationService.name);

  constructor(
    @InjectRepository(SupplierCollaboration)
    private readonly collaborationRepository: Repository<SupplierCollaboration>,
    @InjectRepository(SupplierCollaborationActivity)
    private readonly activityRepository: Repository<SupplierCollaborationActivity>,
    @InjectRepository(SupplierCollaborationIdea)
    private readonly ideaRepository: Repository<SupplierCollaborationIdea>,
    @InjectRepository(SupplierCollaborationPortalAccess)
    private readonly portalAccessRepository: Repository<SupplierCollaborationPortalAccess>,
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,

    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,

    @Inject(forwardRef(() => SupplierIntelligenceService))
    private readonly supplierIntelligence: SupplierIntelligenceService,
    @Inject(forwardRef(() => SpendAnalyticsService))
    private readonly spendAnalytics: SpendAnalyticsService,
    @Inject(forwardRef(() => ContractManagementService))
    private readonly contractManagement: ContractManagementService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notifications: NotificationsService,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
    @Inject(forwardRef(() => UtilsModule))
    private readonly utilsModule: UtilsModule,
  ) {}

  async onModuleInit() {
    this.logger.log('Supplier Collaboration Network Service initialized');
  }

  // Collaboration Management
  async createCollaboration(data: Partial<SupplierCollaboration>, userId: string): Promise<SupplierCollaboration> {
    const collaboration = this.collaborationRepository.create({
      ...data,
      organizationId: data.organizationId,
      createdById: userId,
      status: CollaborationStatus.PROPOSED,
      maturity: CollaborationMaturity.EXPLORATORY,
      timeline: {
        startDate: data.timeline?.startDate || new Date(),
        milestones: data.timeline?.milestones || [],
        phases: data.timeline?.phases || [],
      },
    });

    const saved = await this.collaborationRepository.save(collaboration);

    // Create default portal access for key stakeholders
    await this.createDefaultPortalAccess(saved, userId);

    // Notify supplier
    await this.notifySupplier(saved, 'collaboration_proposed');

    this.eventEmitter.emit('supplier_collaboration.created', { collaboration: saved });
    return saved;
  }

  async getCollaboration(id: string): Promise<SupplierCollaboration> {
    return this.collaborationRepository.findOne({ 
      where: { id }, 
      relations: ['organization', 'supplier', 'createdBy', 'sponsor'] 
    });
  }

  async listCollaborations(filters: any): Promise<SupplierCollaboration[]> {
    const query = this.collaborationRepository.createQueryBuilder('collab')
      .where('collab.organizationId = :organizationId', { organizationId: filters.organizationId })
      .leftJoinAndSelect('collab.supplier', 'supplier')
      .leftJoinAndSelect('collab.createdBy', 'createdBy')
      .leftJoinAndSelect('collab.sponsor', 'sponsor');

    if (filters.supplierId) query.andWhere('collab.supplierId = :supplierId', { supplierId: filters.supplierId });
    if (filters.status) query.andWhere('collab.status = :status', { status: filters.status });
    if (filters.collaborationType) query.andWhere('collab.collaborationType = :collaborationType', { collaborationType: filters.collaborationType });
    if (filters.maturity) query.andWhere('collab.maturity = :maturity', { maturity: filters.maturity });

    return query.orderBy('collab.createdAt', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 20)
      .getMany();
  }

  async updateCollaboration(id: string, data: Partial<SupplierCollaboration>): Promise<SupplierCollaboration> {
    await this.collaborationRepository.update(id, data);
    return this.getCollaboration(id);
  }

  async activateCollaboration(id: string, userId: string): Promise<SupplierCollaboration> {
    const collaboration = await this.getCollaboration(id);
    if (!collaboration) throw new Error('Collaboration not found');

    collaboration.status = CollaborationStatus.ACTIVE;
    collaboration.activatedAt = new Date();
    collaboration.maturity = CollaborationMaturity.PILOT;

    await this.collaborationRepository.save(collaboration);

    // Notify all stakeholders
    await this.notifyStakeholders(collaboration, 'collaboration_activated');

    this.eventEmitter.emit('supplier_collaboration.activated', { collaboration });
    return collaboration;
  }

  async completeCollaboration(id: string, userId: string, outcomes: any): Promise<SupplierCollaboration> {
    const collaboration = await this.getCollaboration(id);
    if (!collaboration) throw new Error('Collaboration not found');

    collaboration.status = CollaborationStatus.COMPLETED;
    collaboration.completedAt = new Date();
    collaboration.maturity = CollaborationMaturity.MATURE;
    collaboration.outcomes = { ...collaboration.outcomes, ...outcomes };

    await this.collaborationRepository.save(collaboration);

    this.eventEmitter.emit('supplier_collaboration.completed', { collaboration });
    return collaboration;
  }

  private async createDefaultPortalAccess(collaboration: SupplierCollaboration, userId: string): Promise<void> {
    // Grant access to creator
    await this.portalAccessRepository.save(this.portalAccessRepository.create({
      organizationId: collaboration.organizationId,
      supplierId: collaboration.supplierId,
      userId,
      role: 'admin',
      permissions: {
        collaborations: { read: true, write: true, delete: true },
        activities: { read: true, write: true, delete: true },
        ideas: { read: true, write: true, delete: true, evaluate: true },
        documents: { read: true, write: true, delete: true },
        reports: { read: true, export: true },
        settings: { read: true, write: true },
      },
      isActive: true,
      grantedById: userId,
    }));

    // Grant access to supplier key contacts (would fetch from supplier profile)
    const supplier = await this.supplierRepository.findOne({ where: { id: collaboration.supplierId } });
    if (supplier?.keyContacts) {
      for (const contact of supplier.keyContacts) {
        if (contact.userId) {
          await this.portalAccessRepository.save(this.portalAccessRepository.create({
            organizationId: collaboration.organizationId,
            supplierId: collaboration.supplierId,
            userId: contact.userId,
            role: 'manager',
            permissions: {
              collaborations: { read: true, write: true, delete: false },
              activities: { read: true, write: true, delete: false },
              ideas: { read: true, write: true, delete: false, evaluate: false },
              documents: { read: true, write: true, delete: false },
              reports: { read: true, export: true },
              settings: { read: false, write: false },
            },
            isActive: true,
            grantedById: userId,
          }));
        }
      }
    }
  }

  // Activity Management
  async createActivity(data: Partial<SupplierCollaborationActivity>): Promise<SupplierCollaborationActivity> {
    const activity = this.activityRepository.create(data);
    return this.activityRepository.save(activity);
  }

  async getActivities(collaborationId: string, filters: any = {}): Promise<SupplierCollaborationActivity[]> {
    const query = this.activityRepository.createQueryBuilder('activity')
      .where('activity.collaborationId = :collaborationId', { collaborationId })
      .leftJoinAndSelect('activity.owner', 'owner');

    if (filters.status) query.andWhere('activity.status = :status', { status: filters.status });
    if (filters.activityType) query.andWhere('activity.activityType = :activityType', { activityType: filters.activityType });
    if (filters.dateFrom) query.andWhere('activity.activityDate >= :dateFrom', { dateFrom: filters.dateFrom });
    if (filters.dateTo) query.andWhere('activity.activityDate <= :dateTo', { dateTo: filters.dateTo });

    return query.orderBy('activity.activityDate', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 50)
      .getMany();
  }

  async updateActivity(id: string, data: Partial<SupplierCollaborationActivity>): Promise<SupplierCollaborationActivity> {
    await this.activityRepository.update(id, data);
    return this.activityRepository.findOne({ where: { id } });
  }

  // Idea Management
  async submitIdea(data: Partial<SupplierCollaborationIdea>, userId: string): Promise<SupplierCollaborationIdea> {
    const idea = this.ideaRepository.create({
      ...data,
      organizationId: data.organizationId,
      submittedById: userId,
      status: 'submitted',
    });

    const saved = await this.ideaRepository.save(idea);

    // Notify collaboration stakeholders
    if (saved.collaborationId) {
      await this.notifyCollaborationStakeholders(saved.collaborationId, 'new_idea_submitted', { ideaId: saved.id, title: saved.title });
    }

    return saved;
  }

  async evaluateIdea(ideaId: string, evaluation: any, userId: string): Promise<SupplierCollaborationIdea> {
    const idea = await this.ideaRepository.findOne({ where: { id: ideaId } });
    if (!idea) throw new Error('Idea not found');

    idea.evaluation = {
      ...idea.evaluation,
      ...evaluation,
      evaluatedBy: [...(idea.evaluation?.evaluatedBy || []), userId],
      evaluatedAt: new Date(),
    };

    idea.status = evaluation.overallScore >= 70 ? 'approved' : 'rejected';

    await this.ideaRepository.save(idea);

    // Notify submitter
    await this.notifications.createNotification({
      userId: idea.submittedById,
      type: 'idea_evaluated',
      title: `Idea "${idea.title}" ${idea.status}`,
      body: `Your idea has been ${idea.status} with score ${evaluation.overallScore}`,
      action_data: { ideaId: idea.id, evaluation },
      priority: 'medium',
    });

    return idea;
  }

  async getIdeas(filters: any): Promise<SupplierCollaborationIdea[]> {
    const query = this.ideaRepository.createQueryBuilder('idea')
      .where('idea.organizationId = :organizationId', { organizationId: filters.organizationId })
      .leftJoinAndSelect('idea.supplier', 'supplier')
      .leftJoinAndSelect('idea.submittedBy', 'submittedBy')
      .leftJoinAndSelect('idea.collaboration', 'collaboration');

    if (filters.supplierId) query.andWhere('idea.supplierId = :supplierId', { supplierId: filters.supplierId });
    if (filters.status) query.andWhere('idea.status = :status', { status: filters.status });
    if (filters.category) query.andWhere('idea.category = :category', { category: filters.category });
    if (filters.collaborationId) query.andWhere('idea.collaborationId = :collaborationId', { collaborationId: filters.collaborationId });

    return query.orderBy('idea.createdAt', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 50)
      .getMany();
  }

  // AI-Powered Collaboration Recommendations
  async getCollaborationRecommendations(organizationId: string): Promise<CollaborationRecommendation[]> {
    // Analyze supplier portfolio for collaboration opportunities
    const suppliers = await this.supplierRepository.find({ 
      where: { organizationId, status: 'active' },
      take: 100,
    });

    const recommendations: CollaborationRecommendation[] = [];

    for (const supplier of suppliers) {
      // Intelligence scores live on the supplier intelligence profile entity (snake_case).
      let intelligence: SupplierIntelligenceProfile | null = null;
      try {
        intelligence = await this.supplierIntelligence.getProfile(organizationId, supplier.id);
      } catch {
        intelligence = null;
      }

      // Total spend with this supplier over the trailing 12 months.
      const spendAnalysis = await this.spendAnalytics.getSpendAnalysis(organizationId, {
        supplierId: supplier.id,
        period: '12m',
      });
      const spend = Number(spendAnalysis?.totals?.spend || 0);

      // Contracts naming this supplier, used to detect development-style agreements.
      const contracts = await this.contractManagement.listContracts(organizationId, { q: supplier.name });
      const hasDevelopmentContract = contracts.some(
        (c) =>
          c.type === 'master_service_agreement' ||
          c.type === 'service_agreement' ||
          c.type === 'licensing_agreement',
      );

      const capabilityScore = intelligence?.overall_score || 0;
      const innovationScore = intelligence?.innovation_score || 0;
      const deliveryReliability = intelligence?.delivery_reliability_score || 0;
      const esgScore = intelligence?.esg_score || 0;
      const riskScore = intelligence?.financial_intelligence?.bankruptcy_risk_score || 0;
      const criticalDependency =
        intelligence?.strategic_tier === 'strategic' || intelligence?.risk_tier === 'critical';

      // Strategic partnership for high-spend, high-capability suppliers
      if (spend > 1000000 && capabilityScore > 80) {
        recommendations.push({
          supplierId: supplier.id,
          supplierName: supplier.name,
          collaborationType: CollaborationType.STRATEGIC_PARTNERSHIP,
          rationale: `High-spend supplier ($${spend.toLocaleString()}) with strong capabilities (${capabilityScore}/100). Strategic partnership could unlock co-innovation and volume discounts.`,
          estimatedValue: spend * 0.15,
          confidence: 0.8,
          prerequisites: ['Executive sponsorship', 'Joint business planning', 'Governance framework'],
        });
      }

      // Joint innovation for innovative suppliers
      if (innovationScore > 75 && hasDevelopmentContract) {
        recommendations.push({
          supplierId: supplier.id,
          supplierName: supplier.name,
          collaborationType: CollaborationType.JOINT_INNOVATION,
          rationale: `Supplier has high innovation score (${innovationScore}/100) and existing development contracts. Joint innovation program could accelerate time-to-market.`,
          estimatedValue: spend * 0.1,
          confidence: 0.75,
          prerequisites: ['IP agreement', 'Innovation fund', 'Dedicated teams'],
        });
      }

      // VMI for high-volume, stable-demand suppliers
      if (spend > 500000 && deliveryReliability > 95) {
        recommendations.push({
          supplierId: supplier.id,
          supplierName: supplier.name,
          collaborationType: CollaborationType.VENDOR_MANAGED_INVENTORY,
          rationale: `High-volume supplier ($${spend.toLocaleString()}) with excellent delivery reliability (${deliveryReliability}%). VMI could reduce inventory carrying costs by 20-30%.`,
          estimatedValue: spend * 0.05,
          confidence: 0.85,
          prerequisites: ['Demand visibility', 'System integration', 'Performance SLAs'],
        });
      }

      // Sustainability initiative for ESG-leading suppliers
      if (esgScore > 80) {
        recommendations.push({
          supplierId: supplier.id,
          supplierName: supplier.name,
          collaborationType: CollaborationType.SUSTAINABILITY_INITIATIVE,
          rationale: `Supplier is ESG leader (${esgScore}/100). Joint sustainability initiative could reduce Scope 3 emissions and enhance brand value.`,
          estimatedValue: spend * 0.03,
          confidence: 0.7,
          prerequisites: ['Carbon accounting alignment', 'Joint targets', 'Reporting framework'],
        });
      }

      // Risk sharing for critical single-source suppliers
      if (riskScore > 70 && criticalDependency) {
        recommendations.push({
          supplierId: supplier.id,
          supplierName: supplier.name,
          collaborationType: CollaborationType.RISK_SHARING,
          rationale: `Critical single-source supplier with high risk score (${riskScore}/100). Risk-sharing agreement could mitigate supply disruption impact.`,
          estimatedValue: spend * 0.2, // Risk mitigation value
          confidence: 0.9,
          prerequisites: ['Business continuity plan', 'Insurance alignment', 'Alternative source development'],
        });
      }
    }

    return recommendations.sort((a, b) => b.estimatedValue * b.confidence - a.estimatedValue * a.confidence);
  }

  // Portal Access Management
  async grantPortalAccess(data: Partial<SupplierCollaborationPortalAccess>, grantedById: string): Promise<SupplierCollaborationPortalAccess> {
    const access = this.portalAccessRepository.create({
      ...data,
      grantedById,
      isActive: true,
    });
    return this.portalAccessRepository.save(access);
  }

  async revokePortalAccess(accessId: string): Promise<void> {
    await this.portalAccessRepository.update(accessId, { isActive: false });
  }

  async getPortalAccess(organizationId: string, supplierId: string): Promise<SupplierCollaborationPortalAccess[]> {
    return this.portalAccessRepository.find({
      where: { organizationId, supplierId, isActive: true },
      relations: ['user'],
    });
  }

  // Analytics & Reporting
  async getCollaborationPortfolioSummary(organizationId: string): Promise<any> {
    const collaborations = await this.collaborationRepository.find({
      where: { organizationId },
      relations: ['supplier'],
      order: { updatedAt: 'DESC' },
    });
    const suppliers = await this.listNetworkSuppliers(organizationId);
    const byStatus = collaborations.reduce((acc, c) => {
      acc[c.status] = (acc[c.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const byType = collaborations.reduce((acc, c) => {
      acc[c.collaborationType] = (acc[c.collaborationType] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const byMaturity = collaborations.reduce((acc, c) => {
      acc[c.maturity] = (acc[c.maturity] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const activeCollaborations = collaborations.filter((c) => c.status === CollaborationStatus.ACTIVE);
    const totalInvestment = activeCollaborations.reduce((sum, c) => sum + (c.resources?.budget?.buyer || 0) + (c.resources?.budget?.supplier || 0), 0);
    const totalRevenueGenerated = collaborations.reduce((sum, c) => sum + (c.outcomes?.revenueGenerated || 0), 0);
    const totalCostSavings = collaborations.reduce((sum, c) => sum + (c.outcomes?.costSavings || 0), 0);
    const totalTargetSavings = collaborations.reduce((acc, c: any) => acc + Number(c.commercialModel?.targetSavings || 0), 0);

    return {
      total_suppliers: suppliers.length,
      active_suppliers: suppliers.filter((s) => s.status === 'active').length,
      total_collaborations: collaborations.length,
      active_collaborations: activeCollaborations.length,
      total_target_savings: totalTargetSavings,
      top_collaborations: collaborations.slice(0, 10),
      totalCollaborations: collaborations.length,
      byStatus,
      byType,
      byMaturity,
      activeCollaborations: activeCollaborations.length,
      totalInvestment,
      totalRevenueGenerated,
      totalCostSavings,
      netValue: totalRevenueGenerated + totalCostSavings - totalInvestment,
      roi: totalInvestment > 0 ? ((totalRevenueGenerated + totalCostSavings - totalInvestment) / totalInvestment) * 100 : 0,
      topSuppliers: this.getTopCollaboratingSuppliers(collaborations),
    };
  }

  async listNetworkSuppliers(organizationId: string): Promise<any[]> {
    const suppliers = await this.supplierRepository.find({
      where: { organizationId },
      order: { updatedAt: 'DESC' },
    });
    return suppliers.map((s) => ({
      id: s.id,
      organization_id: s.organizationId,
      supplier_profile_id: s.id,
      supplier_name: s.name,
      status: s.status || 'active',
      collaboration_level: (s.tier as any) || 'preferred',
      categories: s.category ? [s.category] : [],
      contact_person: s.keyContacts?.[0]?.name || null,
      contact_email: s.email || s.keyContacts?.[0]?.email || null,
      contact_phone: s.phone || s.keyContacts?.[0]?.phone || null,
      performance_score: Number(s.performanceScore || 0),
      risk_score: Number(s.riskScore || 0),
      created_at: s.createdAt,
      updated_at: s.updatedAt,
    }));
  }

  async createNetworkSupplier(organizationId: string, body: any): Promise<any> {
    const supplier = this.supplierRepository.create({
      organizationId,
      name: String(body?.supplier_name || body?.name || 'Supplier').trim(),
      status: body?.status || 'active',
      tier: body?.collaboration_level || body?.tier || 'preferred',
      category: Array.isArray(body?.categories) ? body.categories[0] : body?.category || null,
      email: body?.contact_email || body?.email || null,
      phone: body?.contact_phone || body?.phone || null,
      keyContacts: body?.contact_person
        ? [{ name: body.contact_person, email: body.contact_email, phone: body.contact_phone, isPrimary: true }]
        : undefined,
      performanceScore: Number(body?.performance_score || 0),
      riskScore: Number(body?.risk_score || 0),
    });
    const saved = await this.supplierRepository.save(supplier);
    return {
      id: saved.id,
      organization_id: saved.organizationId,
      supplier_profile_id: saved.id,
      supplier_name: saved.name,
      status: saved.status,
      collaboration_level: saved.tier || 'preferred',
      categories: saved.category ? [saved.category] : [],
      contact_person: body?.contact_person || null,
      contact_email: saved.email || null,
      contact_phone: saved.phone || null,
      performance_score: Number(saved.performanceScore || 0),
      risk_score: Number(saved.riskScore || 0),
      created_at: saved.createdAt,
      updated_at: saved.updatedAt,
    };
  }

  private getTopCollaboratingSuppliers(collaborations: SupplierCollaboration[]): any[] {
    const supplierMap = new Map<string, { count: number; value: number; name: string }>();
    
    for (const c of collaborations) {
      const existing = supplierMap.get(c.supplierId) || { count: 0, value: 0, name: c.supplier?.name || 'Unknown' };
      existing.count += 1;
      existing.value += (c.outcomes?.revenueGenerated || 0) + (c.outcomes?.costSavings || 0);
      supplierMap.set(c.supplierId, existing);
    }

    return Array.from(supplierMap.entries())
      .map(([supplierId, data]) => ({ supplierId, ...data }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }

  async getCollaborationHealthScore(collaborationId: string): Promise<any> {
    const collaboration = await this.getCollaboration(collaborationId);
    if (!collaboration) throw new Error('Collaboration not found');

    const activities = await this.activityRepository.find({ where: { collaborationId } });
    const ideas = await this.ideaRepository.find({ where: { collaborationId } });

    const completedActivities = activities.filter(a => a.status === 'completed').length;
    const totalActivities = activities.length;
    const activityCompletionRate = totalActivities > 0 ? (completedActivities / totalActivities) * 100 : 100;

    const implementedIdeas = ideas.filter(i => i.status === 'implemented').length;
    const totalIdeas = ideas.length;
    const ideaImplementationRate = totalIdeas > 0 ? (implementedIdeas / totalIdeas) * 100 : 0;

    const milestonesCompleted = collaboration.timeline?.milestones?.filter(m => m.status === 'completed').length || 0;
    const totalMilestones = collaboration.timeline?.milestones?.length || 1;
    const milestoneCompletionRate = (milestonesCompleted / totalMilestones) * 100;

    const objectiveProgress = collaboration.objectives?.reduce((sum, o) => sum + (o.currentValue / o.target) * 100, 0) / (collaboration.objectives?.length || 1) || 0;

    const overallHealth = (activityCompletionRate + ideaImplementationRate + milestoneCompletionRate + objectiveProgress) / 4;

    let healthStatus: 'healthy' | 'at_risk' | 'critical' = 'healthy';
    if (overallHealth < 50) healthStatus = 'critical';
    else if (overallHealth < 75) healthStatus = 'at_risk';

    return {
      collaborationId,
      overallHealth: Math.round(overallHealth),
      healthStatus,
      dimensions: {
        activityCompletion: Math.round(activityCompletionRate),
        ideaImplementation: Math.round(ideaImplementationRate),
        milestoneCompletion: Math.round(milestoneCompletionRate),
        objectiveProgress: Math.round(objectiveProgress),
      },
      recommendations: this.generateHealthRecommendations(collaboration, overallHealth),
    };
  }

  private generateHealthRecommendations(collaboration: SupplierCollaboration, health: number): string[] {
    const recommendations = [];
    
    if (health < 50) {
      recommendations.push('Escalate to steering committee for intervention');
      recommendations.push('Review governance structure and decision rights');
      recommendations.push('Realign objectives and timelines');
    } else if (health < 75) {
      recommendations.push('Schedule mid-course correction workshop');
      recommendations.push('Identify and resolve blocking issues');
      recommendations.push('Increase stakeholder engagement');
    } else {
      recommendations.push('Continue current trajectory');
      recommendations.push('Document best practices for replication');
      recommendations.push('Explore expansion opportunities');
    }

    return recommendations;
  }

  // Notifications
  private async notifySupplier(collaboration: SupplierCollaboration, event: string): Promise<void> {
    // Would integrate with supplier portal notifications
    this.logger.log(`Notifying supplier ${collaboration.supplierId} of ${event}`);
  }

  private async notifyStakeholders(collaboration: SupplierCollaboration, event: string): Promise<void> {
    const stakeholders = [
      ...collaboration.governance?.steeringCommittee?.map(m => m.email) || [],
      ...collaboration.governance?.workingGroups?.flatMap(g => g.members) || [],
    ];

    for (const stakeholder of stakeholders) {
      await this.notifications.createNotification({
        userId: stakeholder,
        type: 'collaboration_update',
        title: `Collaboration ${collaboration.name} ${event.replace('_', ' ')}`,
        body: `The collaboration "${collaboration.name}" with ${collaboration.supplier?.name} has been ${event.replace('_', ' ')}.`,
        action_data: { collaborationId: collaboration.id, event },
        priority: 'medium',
      });
    }
  }

  private async notifyCollaborationStakeholders(collaborationId: string, event: string, data: any): Promise<void> {
    const collaboration = await this.getCollaboration(collaborationId);
    if (!collaboration) return;

    const stakeholders = [
      ...collaboration.governance?.steeringCommittee?.map(m => m.email) || [],
      ...collaboration.governance?.workingGroups?.flatMap(g => g.members) || [],
    ];

    for (const stakeholder of stakeholders) {
      await this.notifications.createNotification({
        userId: stakeholder,
        type: 'collaboration_idea',
        title: `New ${event.replace('_', ' ')} in ${collaboration.name}`,
        body: data.title ? `New idea submitted: ${data.title}` : event,
        action_data: { collaborationId, ...data },
        priority: 'medium',
      });
    }
  }

  // Scheduled Tasks
  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async reviewActiveCollaborations(): Promise<void> {
    this.logger.log('Reviewing active collaborations for health checks');
    
    const activeCollaborations = await this.collaborationRepository.find({
      where: { status: CollaborationStatus.ACTIVE },
    });

    for (const collaboration of activeCollaborations) {
      try {
        const health = await this.getCollaborationHealthScore(collaboration.id);
        
        if (health.healthStatus === 'critical') {
          // Escalate
          await this.escalateCollaboration(collaboration.id, health);
        }
      } catch (error) {
        this.logger.error(`Health check failed for collaboration ${collaboration.id}:`, error);
      }
    }
  }

  private async escalateCollaboration(collaborationId: string, health: any): Promise<void> {
    const collaboration = await this.getCollaboration(collaborationId);
    if (!collaboration) return;

    const escalationContacts = collaboration.governance?.escalationPath?.map(e => e.role) || [];
    
    for (const contact of escalationContacts) {
      await this.notifications.createNotification({
        userId: contact,
        type: 'collaboration_escalation',
        title: `ESCALATION: Collaboration ${collaboration.name} Health Critical`,
        body: `Collaboration health score: ${health.overallHealth}/100. Immediate attention required.`,
        action_data: { collaborationId, health },
        priority: 'urgent',
      });
    }

    this.eventEmitter.emit('supplier_collaboration.escalated', { collaboration, health });
  }

  @Cron(CronExpression.EVERY_1ST_DAY_OF_MONTH_AT_NOON)
  async generateMonthlyCollaborationReport(): Promise<void> {
    this.logger.log('Generating monthly collaboration reports');
    
    const organizations = await this.orgRepository.find({ where: { is_active: true } });
    
    for (const org of organizations) {
      const summary = await this.getCollaborationPortfolioSummary(org.id);
      // Would send to executives
      this.logger.log(`Monthly report for org ${org.id}: ${summary.activeCollaborations} active, ROI: ${summary.roi.toFixed(1)}%`);
    }
  }
}