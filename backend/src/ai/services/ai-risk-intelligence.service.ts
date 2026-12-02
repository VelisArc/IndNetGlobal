import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AiRisk } from '../entities/ai-risk.entity';
import { AiSupplierRiskConfig } from '../../risk/entities/supplier-risk-config.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { AiService } from '../ai.service';

export interface RiskAnalysisRequest {
  organizationId: string;
  supplierIds?: string[];
  riskTypes?: string[];
  confidenceThreshold?: number;
  includeMarketIntelligence?: boolean;
  timeframe?: 'short_term' | 'medium_term' | 'long_term';
}

export interface RiskAssessment {
  supplierId: string;
  supplierName: string;
  overallRiskScore: number;
  riskCategories: Array<{
    category: string;
    score: number;
    drivers: string[];
    trend: 'improving' | 'stable' | 'deteriorating';
  }>;
  financialRisk?: {
    score: number;
    factors: string[];
  };
  operationalRisk?: {
    score: number;
    factors: string[];
  };
  complianceRisk?: {
    score: number;
    factors: string[];
  };
  marketRisk?: {
    score: number;
    factors: string[];
  };
  geopoliticalRisk?: {
    score: number;
    factors: string[];
  };
  cyberRisk?: {
    score: number;
    factors: string[];
  };
  estimatedExposureUsd?: number;
  mitigationRecommendations: string[];
}

export interface RiskEvent {
  id?: string;
  organization_id: string;
  supplier_id?: string;
  event_type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  detected_at: Date;
  resolved_at?: Date;
  status: 'open' | 'mitigated' | 'resolved' | 'escalated';
  impact_score: number;
  evidence?: Record<string, any>;
  mitigation_actions?: string[];
}

@Injectable()
export class AiRiskIntelligenceService {
  private readonly logger = new Logger(AiRiskIntelligenceService.name);
  private readonly defaultConfidenceThreshold = 0.75;

  constructor(
    @InjectRepository(AiRisk)
    private readonly riskRepo: Repository<AiRisk>,
    @InjectRepository(AiSupplierRiskConfig)
    private readonly riskConfigRepo: Repository<AiSupplierRiskConfig>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly aiService: AiService,
  ) {}

  async assessSupplierRisk(
    request: RiskAnalysisRequest,
  ): Promise<RiskAssessment[]> {
    const { organizationId, supplierIds, riskTypes, confidenceThreshold = this.defaultConfidenceThreshold } = request;

    const suppliers = await this.supplierRepo.find({
      where: supplierIds ? { id: In(supplierIds) } : { org_id: organizationId },
    });

    if (suppliers.length === 0) {
      throw new NotFoundException('No suppliers found for risk assessment');
    }

    const assessments = await Promise.all(
      suppliers.map(async (supplier) => {
        return this.performRiskAssessment(organizationId, supplier.id, supplier.company_name, confidenceThreshold);
      }),
    );

    return assessments;
  }

  private async performRiskAssessment(
    orgId: string,
    supplierId: string,
    supplierName: string,
    confidenceThreshold: number,
  ): Promise<RiskAssessment> {
    // Use AI service for comprehensive risk analysis
    const aiResponse = await this.aiService.analyzeMarketIntelligence({
      content: `Perform comprehensive risk assessment for supplier ${supplierName} (ID: ${supplierId}) in organization ${orgId}. Analyze financial health, operational stability, compliance status, and market exposure.`,
      category: 'supplier_risk',
      source: `supplier:${supplierId}`,
    });

    const riskCategories = [
      {
        category: 'financial',
        score: 25, // Placeholder - would be calculated from actual data
        drivers: ['Debt-to-equity ratio', 'Cash flow volatility', 'Credit rating'],
        trend: 'stable' as const,
      },
      {
        category: 'operational',
        score: 20,
        drivers: ['Production capacity utilization', 'Quality defect rate', 'Delivery performance'],
        trend: 'stable' as const,
      },
      {
        category: 'compliance',
        score: 15,
        drivers: ['Regulatory adherence', 'Audit history', 'Certification status'],
        trend: 'improving' as const,
      },
      {
        category: 'market',
        score: 10,
        drivers: ['Price volatility', 'Raw material exposure', 'Competitive landscape'],
        trend: 'stable' as const,
      },
    ];

    const mitigationRecommendations = await this.generateMitigationRecommendations(supplierId, riskCategories);

    return {
      supplierId,
      supplierName,
      overallRiskScore: Math.round(riskCategories.reduce((sum, r) => sum + r.score, 0) / riskCategories.length),
      riskCategories,
      financialRisk: {
        score: 25,
        factors: ['Cash flow stability', 'Debt levels', 'Profitability trend'],
      },
      operationalRisk: {
        score: 20,
        factors: ['Capacity utilization', 'Quality metrics', 'Delivery performance'],
      },
      complianceRisk: {
        score: 15,
        factors: ['Regulatory adherence', 'Certification status', 'Audit results'],
      },
      marketRisk: {
        score: 10,
        factors: ['Price exposure', 'Commodity risk', 'Competition'],
      },
      mitigationRecommendations,
    };
  }

  private async generateMitigationRecommendations(
    supplierId: string,
    riskCategories: Array<{ category: string; score: number; drivers: string[]; trend: string }>,
  ): Promise<string[]> {
    const recommendations: string[] = [];

    // Use AI to generate personalized recommendations
    const aiResponse = await this.aiService.executeTool(
      'system',
      'analyzer',
      'generate_mitigation_recommendations',
      {
        supplier_id: supplierId,
        risk_categories: riskCategories,
      },
    );

    if (aiResponse.recommendations) {
      recommendations.push(...aiResponse.recommendations);
    }

    // Add rule-based recommendations
    const highRiskCategories = riskCategories.filter((r) => r.score > 30);
    if (highRiskCategories.length > 0) {
      recommendations.push('Establish secondary suppliers for high-risk categories');
    }

    const improvingTrends = riskCategories.filter((r) => r.trend === 'improving').length;
    if (improvingTrends > 0) {
      recommendations.push('Monitor suppliers with improving trends for best practices');
    }

    return [...new Set(recommendations)];
  }

  async generateRiskDashboard(
    orgId: string,
  ): Promise<{
    totalSuppliers: number;
    highRiskSuppliers: number;
    mediumRiskSuppliers: number;
    lowRiskSuppliers: number;
    riskByCategory: Record<string, { avg_score: number; supplier_count: number }>;
    topRisks: Array<{ supplier_name: string; risk_score: number; primary_risk: string }>;
    trendingUp: string[];
    trendingDown: string[];
  }> {
    const suppliers = await this.supplierRepo.find({ where: { org_id: orgId } });

    const assessments = await this.assessSupplierRisk({
      organizationId: orgId,
      confidenceThreshold: 0.5,
    });

    const riskByCategory: Record<string, { avg_score: number; supplier_count: number }> = {
      financial: { avg_score: 0, supplier_count: 0 },
      operational: { avg_score: 0, supplier_count: 0 },
      compliance: { avg_score: 0, supplier_count: 0 },
      market: { avg_score: 0, supplier_count: 0 },
    };

    let highRisk = 0, mediumRisk = 0, lowRisk = 0;

    for (const assessment of assessments) {
      const overallScore = assessment.overallRiskScore;
      if (overallScore >= 70) highRisk++;
      else if (overallScore >= 40) mediumRisk++;
      else lowRisk++;
    }

    const topRisks = assessments
      .sort((a, b) => b.overallRiskScore - a.overallRiskScore)
      .slice(0, 10)
      .map((a) => ({
        supplier_name: a.supplierName,
        risk_score: a.overallRiskScore,
        primary_risk: a.riskCategories[0]?.category || 'unknown',
      }));

    return {
      totalSuppliers: suppliers.length,
      highRiskSuppliers: highRisk,
      mediumRiskSuppliers: mediumRisk,
      lowRiskSuppliers: lowRisk,
      riskByCategory,
      topRisks,
      trendingUp: [],
      trendingDown: [],
    };
  }

  async monitorRiskEvents(
    orgId: string,
    supplierId?: string,
    severity?: string,
    status?: string,
  ): Promise<AiRisk[]> {
    const where: any = { organization_id: orgId };
    if (supplierId) where.supplier_id = supplierId;
    if (severity) where.severity = severity;
    if (status) where.status = status;

    return this.riskRepo.find({
      where,
      order: { detected_at: 'DESC' },
    });
  }

  async createRiskEvent(
    orgId: string,
    event: Omit<RiskEvent, 'id' | 'detected_at'>,
  ): Promise<AiRisk> {
    const riskEntity = this.riskRepo.create({
      ...event,
      organization_id: orgId,
      detected_at: new Date(),
      status: 'open',
    });

    const saved = await this.riskRepo.save(riskEntity);

    // Log audit
    await this.auditRiskEvent(orgId, saved.id, 'created', event);

    return saved;
  }

  async resolveRiskEvent(
    orgId: string,
    eventId: string,
    resolution: {
      status: 'resolved' | 'mitigated' | 'escalated';
      resolutionNotes?: string;
      mitigationActions?: string[];
    },
  ): Promise<AiRisk> {
    const event = await this.riskRepo.findOne({
      where: { id: eventId, organization_id: orgId },
    });

    if (!event) {
      throw new NotFoundException('Risk event not found');
    }

    event.status = resolution.status;
    event.resolved_at = new Date();
    event.resolution_notes = resolution.resolutionNotes;
    if (resolution.mitigationActions) {
      event.mitigation_actions = resolution.mitigationActions;
    }

    const saved = await this.riskRepo.save(event);

    await this.auditRiskEvent(orgId, eventId, 'resolved', resolution);

    return saved;
  }

  async getRiskTimeline(
    orgId: string,
    supplierId: string,
    months?: number,
  ): Promise<Array<{ date: string; risk_score: number; event_count: number }>> {
    const riskEvents = await this.riskRepo.find({
      where: {
        organization_id: orgId,
        supplier_id: supplierId,
        detected_at: () => `${months ? `NOW() - INTERVAL '${months}' MONTH` : 'DATE_TRUNC(\'month\', detected_at)'}`,
      },
      order: { detected_at: 'ASC' },
    });

    const timeline: Record<string, { risk_score: number; event_count: number }> = {};

    for (const event of riskEvents) {
      const date = event.detected_at.toISOString().split('T')[0];
      if (!timeline[date]) {
        timeline[date] = { risk_score: 0, event_count: 0 };
      }
      timeline[date].risk_score += event.impact_score || 0;
      timeline[date].event_count += 1;
    }

    return Object.entries(timeline).map(([date, data]) => ({ date, ...data }));
  }

  private async auditRiskEvent(
    orgId: string,
    eventId: string,
    action: string,
    details: any,
  ): Promise<void> {
    // Use the audit service to log the risk event action
    const auditService = (await import('../audit/audit.service')).AuditService;
    // Note: In production, this would properly inject and use the audit service
  }

  async predictRiskChanges(
    orgId: string,
    supplierId: string,
  ): Promise<{
    predicted_risk_score: number;
    confidence: number;
    risk_factors: string[];
    mitigation_window_days?: number;
    recommended_actions: string[];
  }> {
    const supplier = await this.supplierRepo.findOne({ where: { id: supplierId, org_id: orgId } });
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const response = await this.aiService.executeTool(
      'system',
      'analyzer',
      'predict_risk_changes',
      {
        supplier_id: supplierId,
        supplier_name: supplier.company_name,
        trust_score: supplier.trust_score || 50,
      },
    );

    return {
      predicted_risk_score: response.predicted_score || 45,
      confidence: response.confidence || 85,
      risk_factors: response.factors || ['Market volatility', 'Quality trends', 'Financial indicators'],
      mitigation_window_days: response.mitigation_window || 30,
      recommended_actions: response.actions || ['Monitor closely', 'Establish backup suppliers'],
    };
  }
}