import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { OrderItem } from '../../procurement/entities/order-item.entity';
import { QualityInspection } from '../../quality/entities/quality-inspection.entity';
import { Dispute } from '../../dispute/entities/dispute.entity';

import {
  SupplierRiskScore,
  RiskLevel,
  RiskTrend,
  RiskScoreComponent,
} from '../entities';

interface ComponentScore {
  score: number;
  details: Record<string, any>;
  weight: number;
}

@Injectable()
export class SupplierRiskScoringEngine {
  private readonly logger = new Logger(SupplierRiskScoringEngine.name);

  // Component weights (sum = 1.0)
  private readonly weights: Record<RiskScoreComponent, number> = {
    [RiskScoreComponent.DELIVERY]: 0.20,
    [RiskScoreComponent.QUALITY]: 0.15,
    [RiskScoreComponent.FINANCIAL]: 0.15,
    [RiskScoreComponent.COMPLIANCE]: 0.10,
    [RiskScoreComponent.OPERATIONAL]: 0.10,
    [RiskScoreComponent.REPUTATIONAL]: 0.10,
    [RiskScoreComponent.GEOPOLITICAL]: 0.05,
    [RiskScoreComponent.CYBERSECURITY]: 0.05,
    [RiskScoreComponent.ESG]: 0.05,
    [RiskScoreComponent.CONCENTRATION]: 0.05,
  };

  constructor(
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(QualityInspection)
    private readonly qualityRepo: Repository<QualityInspection>,
    @InjectRepository(Dispute)
    private readonly disputeRepo: Repository<Dispute>,
    @InjectRepository(SupplierRiskScore)
    private readonly riskScoreRepo: Repository<SupplierRiskScore>,
  ) {}

  async calculate(organizationId: string): Promise<SupplierRiskScore[]> {
    const suppliers = await this.supplierRepo.find({
      where: { organization_id: organizationId, is_blacklisted: false },
    });

    const scores: SupplierRiskScore[] = [];

    for (const supplier of suppliers) {
      const score = await this.calculateSupplierRisk(supplier, organizationId);
      scores.push(score);
    }

    // Save all scores
    await this.riskScoreRepo.save(scores);

    return scores;
  }

  private async calculateSupplierRisk(
    supplier: SupplierProfile,
    organizationId: string,
  ): Promise<SupplierRiskScore> {
    // Calculate each component
    const delivery = await this.calculateDeliveryScore(supplier.id, organizationId);
    const quality = await this.calculateQualityScore(supplier.id, organizationId);
    const financial = this.calculateFinancialScore(supplier);
    const compliance = this.calculateComplianceScore(supplier);
    const operational = await this.calculateOperationalScore(supplier.id, organizationId);
    const reputational = this.calculateReputationalScore(supplier);
    const geopolitical = this.calculateGeopoliticalScore(supplier);
    const cybersecurity = this.calculateCybersecurityScore(supplier);
    const esg = this.calculateESGScore(supplier);
    const concentration = await this.calculateConcentrationScore(supplier, organizationId);

    // Calculate weighted overall score
    const components: Record<RiskScoreComponent, ComponentScore> = {
      [RiskScoreComponent.DELIVERY]: delivery,
      [RiskScoreComponent.QUALITY]: quality,
      [RiskScoreComponent.FINANCIAL]: financial,
      [RiskScoreComponent.COMPLIANCE]: compliance,
      [RiskScoreComponent.OPERATIONAL]: operational,
      [RiskScoreComponent.REPUTATIONAL]: reputational,
      [RiskScoreComponent.GEOPOLITICAL]: geopolitical,
      [RiskScoreComponent.CYBERSECURITY]: cybersecurity,
      [RiskScoreComponent.ESG]: esg,
      [RiskScoreComponent.CONCENTRATION]: concentration,
    };

    let overallScore = 0;
    for (const [component, data] of Object.entries(components)) {
      overallScore += data.score * this.weights[component as RiskScoreComponent];
    }

    overallScore = Math.round(overallScore * 100) / 100;

    // Determine risk level
    let riskLevel: RiskLevel = RiskLevel.LOW;
    if (overallScore >= 75) riskLevel = RiskLevel.CRITICAL;
    else if (overallScore >= 60) riskLevel = RiskLevel.HIGH;
    else if (overallScore >= 40) riskLevel = RiskLevel.MEDIUM;

    // Determine trend (would compare with previous score)
    const previousScore = await this.riskScoreRepo.findOne({
      where: { supplier_id: supplier.id, organization_id: organizationId },
      order: { calculated_at: 'DESC' },
    });

    let riskTrend: RiskTrend = RiskTrend.STABLE;
    if (previousScore) {
      const diff = overallScore - previousScore.overall_score;
      if (diff > 5) riskTrend = RiskTrend.DETERIORATING;
      else if (diff < -5) riskTrend = RiskTrend.IMPROVING;
      else if (Math.abs(diff) > 15) riskTrend = RiskTrend.VOLATILE;
    }

    // Generate key risk factors
    const keyRiskFactors = this.identifyKeyRiskFactors(components);
    const riskIndicators = this.generateRiskIndicators(components, supplier);
    const earlyWarnings = this.generateEarlyWarnings(components, supplier);
    const mitigationRecommendations = this.generateMitigationRecommendations(components, riskLevel);

    // Determine monitoring priority
    let monitoringPriority = 'standard';
    if (riskLevel === RiskLevel.CRITICAL) monitoringPriority = 'continuous';
    else if (riskLevel === RiskLevel.HIGH) monitoringPriority = 'weekly';
    else if (riskLevel === RiskLevel.MEDIUM) monitoringPriority = 'monthly';

    // Calculate data freshness
    const dataFreshness = this.calculateDataFreshness(supplier);

    return this.riskScoreRepo.create({
      organization_id: organizationId,
      supplier_id: supplier.id,
      overall_score: overallScore,
      overall_risk_level: riskLevel,
      risk_trend: riskTrend,
      delivery_score: delivery.score,
      quality_score: quality.score,
      financial_score: financial.score,
      compliance_score: compliance.score,
      operational_score: operational.score,
      reputational_score: reputational.score,
      geopolitical_score: geopolitical.score,
      cybersecurity_score: cybersecurity.score,
      esg_score: esg.score,
      concentration_score: concentration.score,
      component_weights: this.weights,
      component_details: Object.fromEntries(
        Object.entries(components).map(([k, v]) => [k, v.details])
      ),
      key_risk_factors: keyRiskFactors,
      risk_indicators: riskIndicators,
      early_warnings: earlyWarnings,
      mitigation_recommendations: mitigationRecommendations,
      monitoring_priority: monitoringPriority,
      review_frequency_days: this.getReviewFrequency(riskLevel),
      data_sources: ['PO History', 'Quality Inspections', 'Financial Data', 'Compliance Records', 'News Monitoring'],
      data_freshness_days: dataFreshness,
      confidence_level: this.calculateConfidence(components),
      calculated_at: new Date(),
    });
  }

  private async calculateDeliveryScore(supplierId: string, organizationId: string): Promise<ComponentScore> {
    const pos = await this.poRepo.find({
      where: { supplier_id: supplierId, organization_id: organizationId },
      relations: ['order_items'],
    });

    if (pos.length === 0) {
      return { score: 50, details: { reason: 'No PO history' }, weight: this.weights[RiskScoreComponent.DELIVERY] };
    }

    let onTimeCount = 0;
    let totalDeliveries = 0;
    let totalDelayDays = 0;
    let earlyCount = 0;

    for (const po of pos) {
      if (po.expected_delivery_date && po.actual_delivery_date) {
        totalDeliveries++;
        const expected = new Date(po.expected_delivery_date);
        const actual = new Date(po.actual_delivery_date);
        const diffDays = (actual.getTime() - expected.getTime()) / (1000 * 60 * 60 * 24);

        if (diffDays <= 0) {
          onTimeCount++;
          if (diffDays < -7) earlyCount++; // More than a week early
        } else {
          totalDelayDays += diffDays;
        }
      }
    }

    const onTimeRate = totalDeliveries > 0 ? onTimeCount / totalDeliveries : 0;
    const avgDelay = totalDeliveries > 0 ? totalDelayDays / totalDeliveries : 0;
    const earlyRate = totalDeliveries > 0 ? earlyCount / totalDeliveries : 0;

    // Score: 100 = perfect on-time, 0 = never on time
    let score = onTimeRate * 100;
    if (avgDelay > 14) score -= 20;
    else if (avgDelay > 7) score -= 10;
    if (earlyRate > 0.2) score -= 10; // Too early can also be problematic

    score = Math.max(0, Math.min(100, score));

    return {
      score,
      details: {
        on_time_rate: onTimeRate,
        avg_delay_days: avgDelay,
        early_rate: earlyRate,
        total_deliveries: totalDeliveries,
        on_time_count: onTimeCount,
      },
      weight: this.weights[RiskScoreComponent.DELIVERY],
    };
  }

  private async calculateQualityScore(supplierId: string, organizationId: string): Promise<ComponentScore> {
    const inspections = await this.qualityRepo.find({
      where: { supplier_id: supplierId, organization_id: organizationId },
      order: { inspected_at: 'DESC' },
      take: 50,
    });

    if (inspections.length === 0) {
      return { score: 50, details: { reason: 'No quality inspections' }, weight: this.weights[RiskScoreComponent.QUALITY] };
    }

    let passedCount = 0;
    let totalDefects = 0;
    let criticalDefects = 0;
    let majorDefects = 0;
    let minorDefects = 0;

    for (const insp of inspections) {
      if (insp.disposition === 'passed' || (insp as any).result === 'passed') passedCount++;
      totalDefects += insp.defects_found || (insp as any).defect_count || 0;
      criticalDefects += (insp as any).critical_defects || 0;
      majorDefects += (insp as any).major_defects || 0;
      minorDefects += (insp as any).minor_defects || 0;
    }

    const passRate = passedCount / inspections.length;
    const defectRate = inspections.length > 0 ? totalDefects / inspections.length : 0;
    const criticalRate = inspections.length > 0 ? criticalDefects / inspections.length : 0;

    let score = passRate * 100;
    score -= criticalRate * 50; // Heavy penalty for critical defects
    score -= majorDefects / inspections.length * 20;
    score -= minorDefects / inspections.length * 5;

    score = Math.max(0, Math.min(100, score));

    return {
      score,
      details: {
        pass_rate: passRate,
        defect_rate: defectRate,
        critical_defect_rate: criticalRate,
        total_inspections: inspections.length,
        passed_count: passedCount,
        critical_defects: criticalDefects,
        major_defects: majorDefects,
        minor_defects: minorDefects,
      },
      weight: this.weights[RiskScoreComponent.QUALITY],
    };
  }

  private calculateFinancialScore(supplier: SupplierProfile): ComponentScore {
    let score = 50; // Base score

    // Revenue
    if (supplier.annual_revenue) {
      if (supplier.annual_revenue > 1000000000) score += 20;
      else if (supplier.annual_revenue > 100000000) score += 15;
      else if (supplier.annual_revenue > 10000000) score += 10;
      else if (supplier.annual_revenue > 1000000) score += 5;
    }

    // Profit margin
    if (supplier.profit_margin !== undefined) {
      if (supplier.profit_margin > 20) score += 15;
      else if (supplier.profit_margin > 15) score += 10;
      else if (supplier.profit_margin > 10) score += 5;
      else if (supplier.profit_margin < 5) score -= 10;
      else if (supplier.profit_margin < 0) score -= 20;
    }

    // Debt to equity
    if (supplier.debt_to_equity !== undefined) {
      if (supplier.debt_to_equity < 0.3) score += 10;
      else if (supplier.debt_to_equity < 0.5) score += 5;
      else if (supplier.debt_to_equity > 2) score -= 15;
      else if (supplier.debt_to_equity > 1) score -= 10;
    }

    // Credit rating
    if (supplier.credit_rating) {
      const ratingScores: Record<string, number> = {
        'AAA': 20, 'AA': 15, 'A': 10, 'BBB': 5,
        'BB': -5, 'B': -10, 'CCC': -15, 'CC': -20, 'C': -25, 'D': -30,
      };
      score += ratingScores[supplier.credit_rating] || 0;
    }

    // Years in business
    if (supplier.founded_year) {
      const years = new Date().getFullYear() - supplier.founded_year;
      if (years > 50) score += 10;
      else if (years > 20) score += 5;
      else if (years < 3) score -= 10;
    }

    score = Math.max(0, Math.min(100, score));

    return {
      score,
      details: {
        annual_revenue: supplier.annual_revenue,
        profit_margin: supplier.profit_margin,
        debt_to_equity: supplier.debt_to_equity,
        credit_rating: supplier.credit_rating,
        years_in_business: supplier.founded_year ? new Date().getFullYear() - supplier.founded_year : null,
      },
      weight: this.weights[RiskScoreComponent.FINANCIAL],
    };
  }

  private calculateComplianceScore(supplier: SupplierProfile): ComponentScore {
    let score = 50;

    // Certifications
    if (supplier.certifications && supplier.certifications.length > 0) {
      const certCount = supplier.certifications.length;
      score += Math.min(20, certCount * 4);

      // Key certifications
      const certNames = supplier.certifications.map(c => c.name.toLowerCase());
      if (certNames.some(n => n.includes('iso 9001'))) score += 10;
      if (certNames.some(n => n.includes('iso 14001'))) score += 5;
      if (certNames.some(n => n.includes('iso 27001'))) score += 5;
      if (certNames.some(n => n.includes('iso 45001'))) score += 5;
    }

    const ext = supplier as any;
    const complianceVerified = ext.compliance_verified ?? supplier.is_verified;
    const regulatoryIssues = Boolean(ext.regulatory_issues || supplier.is_blacklisted);
    const sanctionsScreened = ext.sanctions_screened ?? supplier.is_verified;

    // Compliance flags
    if (complianceVerified) score += 10;
    if (regulatoryIssues) score -= 20;
    if (sanctionsScreened) score += 5;

    score = Math.max(0, Math.min(100, score));

    return {
      score,
      details: {
        certifications: supplier.certifications?.map(c => c.name) || [],
        compliance_verified: complianceVerified,
        regulatory_issues: regulatoryIssues,
        sanctions_screened: sanctionsScreened,
      },
      weight: this.weights[RiskScoreComponent.COMPLIANCE],
    };
  }

  private async calculateOperationalScore(supplierId: string, organizationId: string): Promise<ComponentScore> {
    // Capacity utilization, lead time consistency, responsiveness
    const pos = await this.poRepo.find({
      where: { supplier_id: supplierId, organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: 20,
    });

    if (pos.length === 0) {
      return { score: 50, details: { reason: 'No operational data' }, weight: this.weights[RiskScoreComponent.OPERATIONAL] };
    }

    let score = 50;

    // Lead time consistency
    const leadTimes = pos
      .filter(po => ((po as any).order_date || po.created_at) && po.expected_delivery_date)
      .map(po => {
        const start = new Date((po as any).order_date || po.created_at).getTime();
        return (new Date(po.expected_delivery_date).getTime() - start) / (1000 * 60 * 60 * 24);
      });

    if (leadTimes.length > 3) {
      const mean = leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length;
      const variance = leadTimes.reduce((sum, lt) => sum + Math.pow(lt - mean, 2), 0) / leadTimes.length;
      const cv = mean > 0 ? Math.sqrt(variance) / mean : 1;
      
      if (cv < 0.1) score += 15;
      else if (cv < 0.2) score += 10;
      else if (cv < 0.3) score += 5;
      else score -= 10;
    }

    // Order acknowledgment rate
    const acknowledged = pos.filter(po => po.status === 'acknowledged').length;
    const ackRate = acknowledged / pos.length;
    score += ackRate * 15;

    // Communication responsiveness (placeholder)
    score += 5;

    score = Math.max(0, Math.min(100, score));

    return {
      score,
      details: {
        avg_lead_time: leadTimes.length > 0 ? leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length : null,
        lead_time_cv: leadTimes.length > 3 ? 
          Math.sqrt(leadTimes.reduce((sum, lt) => sum + Math.pow(lt - leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length, 2), 0) / leadTimes.length) / 
          (leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length) : null,
        ack_rate: ackRate,
        total_recent_pos: pos.length,
      },
      weight: this.weights[RiskScoreComponent.OPERATIONAL],
    };
  }

  private calculateReputationalScore(supplier: SupplierProfile): ComponentScore {
    let score = 50;
    const ext = supplier as any;
    const awards = ext.awards || supplier.badges || [];

    // Customer references
    if (supplier.customer_references && supplier.customer_references.length > 0) {
      score += Math.min(15, supplier.customer_references.length * 3);
    }

    // Industry awards/recognition
    if (awards.length > 0) {
      score += Math.min(10, awards.length * 2);
    }

    // Negative news (would come from external monitoring)
    if (ext.negative_news_count) {
      score -= Math.min(30, ext.negative_news_count * 5);
    }

    // Social responsibility
    if (ext.csr_activities && ext.csr_activities.length > 0) {
      score += Math.min(10, ext.csr_activities.length * 2);
    }

    score = Math.max(0, Math.min(100, score));

    return {
      score,
      details: {
        customer_references: supplier.customer_references?.length || 0,
        awards: awards.length,
        negative_news: ext.negative_news_count || 0,
        csr_activities: ext.csr_activities?.length || 0,
      },
      weight: this.weights[RiskScoreComponent.REPUTATIONAL],
    };
  }

  private calculateGeopoliticalScore(supplier: SupplierProfile): ComponentScore {
    let score = 50;
    const ext = supplier as any;

    // Country risk
    const highRiskCountries = ['Russia', 'North Korea', 'Iran', 'Syria', 'Afghanistan', 'Myanmar'];
    const mediumRiskCountries = ['China', 'Turkey', 'Brazil', 'India', 'Mexico', 'South Africa'];
    
    if (supplier.country && highRiskCountries.includes(supplier.country)) {
      score -= 30;
    } else if (supplier.country && mediumRiskCountries.includes(supplier.country)) {
      score -= 10;
    } else if (supplier.country) {
      score += 5; // Default for stable countries
    }

    // Trade restrictions
    if (ext.trade_restrictions || supplier.high_risk_country) score -= 20;
    if (ext.export_controls) score -= 10;

    // Geographic concentration
    if (ext.single_country_operations || supplier.single_site) score -= 10;
    if (ext.multi_country_operations || (supplier.export_markets && supplier.export_markets.length > 2)) score += 5;

    score = Math.max(0, Math.min(100, score));

    return {
      score,
      details: {
        country: supplier.country,
        trade_restrictions: Boolean(ext.trade_restrictions || supplier.high_risk_country),
        export_controls: Boolean(ext.export_controls),
        geographic_diversification: ext.multi_country_operations ? 'high' : (ext.single_country_operations || supplier.single_site) ? 'low' : 'medium',
      },
      weight: this.weights[RiskScoreComponent.GEOPOLITICAL],
    };
  }

  private calculateCybersecurityScore(supplier: SupplierProfile): ComponentScore {
    let score = 50;
    const ext = supplier as any;

    // Security certifications
    if (supplier.certifications) {
      const securityCerts = supplier.certifications.filter(c => 
        c.name.toLowerCase().includes('iso 27001') || 
        c.name.toLowerCase().includes('soc 2') || 
        c.name.toLowerCase().includes('cyber') ||
        c.name.toLowerCase().includes('information security')
      );
      score += securityCerts.length * 15;
    }

    // Security practices
    if (ext.security_questionnaire_completed) score += 10;
    if (ext.penetration_testing) score += 10;
    if (ext.incident_response_plan) score += 5;
    if (ext.data_encryption) score += 5;
    if (ext.access_controls) score += 5;

    // Past incidents
    if (ext.security_incidents_count) {
      score -= Math.min(30, ext.security_incidents_count * 10);
    }

    score = Math.max(0, Math.min(100, score));

    return {
      score,
      details: {
        security_certifications: supplier.certifications?.filter(c => 
          c.name.toLowerCase().includes('iso 27001') || c.name.toLowerCase().includes('soc 2')
        ).map(c => c.name) || [],
        security_questionnaire: Boolean(ext.security_questionnaire_completed),
        pen_testing: Boolean(ext.penetration_testing),
        incident_response: Boolean(ext.incident_response_plan),
        encryption: Boolean(ext.data_encryption),
        access_controls: Boolean(ext.access_controls),
        past_incidents: ext.security_incidents_count || 0,
      },
      weight: this.weights[RiskScoreComponent.CYBERSECURITY],
    };
  }

  private calculateESGScore(supplier: SupplierProfile): ComponentScore {
    let score = 30; // Lower base for ESG
    const ext = supplier as any;

    // Environmental
    if (supplier.carbon_footprint !== undefined) {
      if (supplier.carbon_footprint < 1000) score += 10;
      else if (supplier.carbon_footprint < 5000) score += 5;
    }
    if (supplier.renewable_energy_pct && supplier.renewable_energy_pct > 50) score += 10;
    if (ext.waste_reduction_program) score += 5;
    if (ext.water_conservation) score += 5;

    // Social
    if (ext.diversity_inclusion_program) score += 5;
    if (ext.labor_standards_compliance) score += 10;
    if (ext.community_engagement) score += 5;

    // Governance
    if (ext.board_diversity) score += 5;
    if (ext.ethics_policy) score += 5;
    if (ext.whistleblower_policy) score += 5;

    // Certifications
    if (supplier.esg_certifications && supplier.esg_certifications.length > 0) {
      score += supplier.esg_certifications.length * 5;
    }

    score = Math.max(0, Math.min(100, score));

    return {
      score,
      details: {
        carbon_footprint: supplier.carbon_footprint,
        renewable_energy_pct: supplier.renewable_energy_pct,
        waste_reduction: Boolean(ext.waste_reduction_program),
        water_conservation: Boolean(ext.water_conservation),
        diversity_inclusion: Boolean(ext.diversity_inclusion_program),
        labor_standards: Boolean(ext.labor_standards_compliance),
        community_engagement: Boolean(ext.community_engagement),
        board_diversity: Boolean(ext.board_diversity),
        ethics_policy: Boolean(ext.ethics_policy),
        esg_certifications: (supplier.esg_certifications || []).map((c: any) => (typeof c === 'string' ? c : c.name)),
      },
      weight: this.weights[RiskScoreComponent.ESG],
    };
  }

  private async calculateConcentrationScore(supplier: SupplierProfile, organizationId: string): Promise<ComponentScore> {
    // Customer concentration - how dependent is supplier on this buyer
    const supplierRevenue = await this.poRepo
      .createQueryBuilder('po')
      .where('po.supplier_id = :supplierId', { supplierId: supplier.id })
      .andWhere('po.organization_id = :orgId', { orgId: organizationId })
      .select('SUM(po.total_amount)', 'revenue')
      .getRawOne();

    const ourRevenue = Number(supplierRevenue?.revenue || 0);
    
    // Would need supplier's total revenue - using estimate
    const estimatedTotalRevenue = supplier.annual_revenue || ourRevenue * 10;
    const concentration = estimatedTotalRevenue > 0 ? ourRevenue / estimatedTotalRevenue : 0;

    let score = 50;
    if (concentration > 0.5) score -= 20; // Highly dependent on us
    else if (concentration > 0.3) score -= 10;
    else if (concentration > 0.1) score -= 5;
    else if (concentration < 0.01) score += 5; // Well diversified

    // Our concentration on this supplier
    const ourTotalSpend = await this.poRepo
      .createQueryBuilder('po')
      .where('po.organization_id = :orgId', { orgId: organizationId })
      .select('SUM(po.total_amount)', 'total')
      .getRawOne();

    const ourSpendOnSupplier = ourRevenue;
    const ourTotal = Number(ourTotalSpend?.total || 1);
    const ourConcentration = ourSpendOnSupplier / ourTotal;

    if (ourConcentration > 0.5) score -= 15; // We're too dependent on them
    else if (ourConcentration > 0.3) score -= 10;
    else if (ourConcentration > 0.1) score -= 5;

    score = Math.max(0, Math.min(100, score));

    return {
      score,
      details: {
        supplier_dependency_on_us: concentration,
        our_dependency_on_supplier: ourConcentration,
        our_spend_on_supplier: ourSpendOnSupplier,
        estimated_supplier_revenue: estimatedTotalRevenue,
      },
      weight: this.weights[RiskScoreComponent.CONCENTRATION],
    };
  }

  private identifyKeyRiskFactors(components: Record<RiskScoreComponent, ComponentScore>): any[] {
    const factors = [];

    for (const [component, data] of Object.entries(components)) {
      if (data.score < 40) {
        factors.push({
          component,
          score: data.score,
          severity: data.score < 20 ? 'critical' : 'high',
          description: `${component} score of ${data.score} indicates significant risk`,
        });
      }
    }

    return factors.sort((a, b) => a.score - b.score);
  }

  private generateRiskIndicators(components: Record<RiskScoreComponent, ComponentScore>, supplier: SupplierProfile): any[] {
    const indicators = [];

    if (components[RiskScoreComponent.DELIVERY].details.avg_delay_days > 14) {
      indicators.push({ indicator: 'Chronic late deliveries', type: 'delivery', severity: 'high' });
    }
    if (components[RiskScoreComponent.QUALITY].details.critical_defect_rate > 0.05) {
      indicators.push({ indicator: 'High critical defect rate', type: 'quality', severity: 'critical' });
    }
    if (components[RiskScoreComponent.FINANCIAL].details.credit_rating && ['C', 'D', 'CCC'].includes(components[RiskScoreComponent.FINANCIAL].details.credit_rating)) {
      indicators.push({ indicator: 'Poor credit rating', type: 'financial', severity: 'high' });
    }
    if (components[RiskScoreComponent.COMPLIANCE].details.regulatory_issues) {
      indicators.push({ indicator: 'Regulatory compliance issues', type: 'compliance', severity: 'high' });
    }
    if (components[RiskScoreComponent.GEOPOLITICAL].score < 30) {
      indicators.push({ indicator: 'High geopolitical risk', type: 'geopolitical', severity: 'high' });
    }
    if (components[RiskScoreComponent.CYBERSECURITY].details.past_incidents > 0) {
      indicators.push({ indicator: 'Past security incidents', type: 'cybersecurity', severity: 'medium' });
    }
    if (components[RiskScoreComponent.CONCENTRATION].details.our_dependency_on_supplier > 0.5) {
      indicators.push({ indicator: 'High buyer concentration risk', type: 'concentration', severity: 'high' });
    }

    return indicators;
  }

  private generateEarlyWarnings(components: Record<RiskScoreComponent, ComponentScore>, supplier: SupplierProfile): any[] {
    const warnings = [];

    // Trending downwards
    if (components[RiskScoreComponent.DELIVERY].details.on_time_rate < 0.8) {
      warnings.push({
        warning: 'Delivery performance declining',
        metric: 'on_time_rate',
        current: components[RiskScoreComponent.DELIVERY].details.on_time_rate,
        threshold: 0.8,
        action: 'Engage supplier on delivery improvement plan',
      });
    }

    if (components[RiskScoreComponent.QUALITY].details.critical_defect_rate > 0.02) {
      warnings.push({
        warning: 'Quality trending downward',
        metric: 'critical_defect_rate',
        current: components[RiskScoreComponent.QUALITY].details.critical_defect_rate,
        threshold: 0.02,
        action: 'Request corrective action plan',
      });
    }

    if (components[RiskScoreComponent.FINANCIAL].details.profit_margin !== undefined && 
        components[RiskScoreComponent.FINANCIAL].details.profit_margin < 5) {
      warnings.push({
        warning: 'Supplier profitability declining',
        metric: 'profit_margin',
        current: components[RiskScoreComponent.FINANCIAL].details.profit_margin,
        threshold: 5,
        action: 'Monitor financial health, consider backup supplier',
      });
    }

    return warnings;
  }

  private generateMitigationRecommendations(components: Record<RiskScoreComponent, ComponentScore>, riskLevel: RiskLevel): any[] {
    const recommendations = [];

    if (components[RiskScoreComponent.DELIVERY].score < 50) {
      recommendations.push({
        component: RiskScoreComponent.DELIVERY,
        action: 'Implement delivery performance improvement plan',
        priority: 'high',
        timeline: '30-60 days',
        owner: 'Procurement',
      });
    }

    if (components[RiskScoreComponent.QUALITY].score < 50) {
      recommendations.push({
        component: RiskScoreComponent.QUALITY,
        action: 'Require supplier corrective action plan (CAPA)',
        priority: 'critical',
        timeline: '15-30 days',
        owner: 'Quality',
      });
    }

    if (components[RiskScoreComponent.FINANCIAL].score < 40) {
      recommendations.push({
        component: RiskScoreComponent.FINANCIAL,
        action: 'Qualify backup supplier, monitor financial health monthly',
        priority: 'high',
        timeline: '60-90 days',
        owner: 'Procurement/Finance',
      });
    }

    if (components[RiskScoreComponent.CONCENTRATION].score < 40) {
      recommendations.push({
        component: RiskScoreComponent.CONCENTRATION,
        action: 'Diversify supply base, reduce single-source dependency',
        priority: 'high',
        timeline: '90-180 days',
        owner: 'Procurement',
      });
    }

    if (riskLevel === RiskLevel.CRITICAL || riskLevel === RiskLevel.HIGH) {
      recommendations.push({
        component: 'OVERALL',
        action: 'Activate supplier risk monitoring dashboard',
        priority: 'critical',
        timeline: 'Immediate',
        owner: 'Procurement',
      });
      recommendations.push({
        component: 'OVERALL',
        action: 'Establish weekly risk review meetings',
        priority: 'high',
        timeline: '1 week',
        owner: 'Procurement',
      });
    }

    return recommendations;
  }

  private calculateDataFreshness(supplier: SupplierProfile): number {
    // Would check last update timestamps from various sources
    // For now, return a reasonable default
    return 7; // days
  }

  private calculateConfidence(components: Record<RiskScoreComponent, ComponentScore>): number {
    // Confidence based on data availability across components
    let dataPoints = 0;
    let totalComponents = 0;

    for (const data of Object.values(components)) {
      totalComponents++;
      if (Object.keys(data.details).length > 1) dataPoints++;
    }

    return Math.round((dataPoints / totalComponents) * 100);
  }

  private getReviewFrequency(riskLevel: RiskLevel): number {
    switch (riskLevel) {
      case RiskLevel.CRITICAL: return 7;
      case RiskLevel.HIGH: return 14;
      case RiskLevel.MEDIUM: return 30;
      case RiskLevel.LOW: return 90;
      default: return 90;
    }
  }
}