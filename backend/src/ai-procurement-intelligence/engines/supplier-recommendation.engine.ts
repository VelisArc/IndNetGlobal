import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { SpendCategory } from '../entities/spend-category.entity';

import {
  SupplierRecommendation,
  SupplierRecommendationType,
  SupplierRecommendationStatus,
  SupplierRecommendationPriority,
} from '../entities';

interface SupplierScore {
  supplier: SupplierProfile;
  capabilityMatch: number;
  costCompetitiveness: number;
  qualityScore: number;
  reliabilityScore: number;
  innovationScore: number;
  sustainabilityScore: number;
  riskScore: number;
  financialHealthScore: number;
  overallScore: number;
}

@Injectable()
export class SupplierRecommendationEngine {
  private readonly logger = new Logger(SupplierRecommendationEngine.name);

  constructor(
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(SpendCategory)
    private readonly categoryRepo: Repository<SpendCategory>,
  ) {}

  async generate(
    organizationId: string,
    userId: string,
    data: { categoryId?: string; type?: string; count?: number },
  ): Promise<SupplierRecommendation[]> {
    const { categoryId, type, count = 10 } = data;

    // Get current suppliers for the category
    const currentSuppliers = await this.getCurrentSuppliers(organizationId, categoryId);
    
    // Get potential suppliers from the network
    const potentialSuppliers = await this.getPotentialSuppliers(organizationId, categoryId, currentSuppliers);
    
    // Score and rank suppliers
    const scoredSuppliers = await this.scoreSuppliers(
      potentialSuppliers,
      currentSuppliers,
      categoryId,
      organizationId,
    );
    
    // Generate recommendations
    const recommendations = this.createRecommendations(
      scoredSuppliers,
      currentSuppliers,
      categoryId,
      type,
      count,
      userId,
    );

    return recommendations;
  }

  private async getCurrentSuppliers(
    organizationId: string,
    categoryId?: string,
  ): Promise<SupplierProfile[]> {
    const qb = this.poRepo
      .createQueryBuilder('po')
      .leftJoinAndSelect('po.supplier', 'supplier')
      .leftJoin('po.order_items', 'item')
      .leftJoin('item.product', 'product')
      .where('po.organization_id = :orgId', { orgId: organizationId })
      .andWhere('po.created_at >= :date', { date: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) });

    if (categoryId) {
      qb.andWhere('product.category_id = :categoryId', { categoryId });
    }

    const pos = await qb.getMany();
    const supplierIds = [...new Set(pos.map(po => po.supplier_id).filter(Boolean))];
    if (supplierIds.length === 0) return [];
    
    return this.supplierRepo.findBy({ id: In(supplierIds) });
  }

  private async getPotentialSuppliers(
    organizationId: string,
    categoryId?: string,
    currentSuppliers: SupplierProfile[] = [],
  ): Promise<SupplierProfile[]> {
    const currentIds = currentSuppliers.map(s => s.id);
    
    let qb = this.supplierRepo
      .createQueryBuilder('supplier')
      .where('supplier.organization_id != :orgId', { org_id: organizationId })
      .andWhere('supplier.is_active = :active', { active: true })
      .andWhere('supplier.verification_status = :status', { status: 'verified' });

    if (currentIds.length > 0) {
      qb.andWhere('supplier.id NOT IN (:...ids)', { ids: currentIds });
    }

    if (categoryId) {
      qb.leftJoin('supplier.categories', 'cat')
        .andWhere('cat.id = :categoryId', { categoryId });
    }

    return qb.limit(100).getMany();
  }

  private async scoreSuppliers(
    potentialSuppliers: SupplierProfile[],
    currentSuppliers: SupplierProfile[],
    categoryId?: string,
    organizationId?: string,
  ): Promise<SupplierScore[]> {
    const scores: SupplierScore[] = [];

    for (const supplier of potentialSuppliers) {
      const score = await this.calculateSupplierScore(
        supplier,
        currentSuppliers,
        categoryId,
        organizationId,
      );
      scores.push(score);
    }

    return scores.sort((a, b) => b.overallScore - a.overallScore);
  }

  private async calculateSupplierScore(
    supplier: SupplierProfile,
    currentSuppliers: SupplierProfile[],
    categoryId?: string,
    organizationId?: string,
  ): Promise<SupplierScore> {
    // Capability match - based on categories, certifications, capacity
    const capabilityMatch = this.calculateCapabilityMatch(supplier, categoryId);
    
    // Cost competitiveness - based on historical pricing, market position
    const costCompetitiveness = this.calculateCostCompetitiveness(supplier, categoryId);
    
    // Quality score - based on certifications, quality metrics, defect rates
    const qualityScore = this.calculateQualityScore(supplier);
    
    // Reliability score - based on on-time delivery, financial stability
    const reliabilityScore = this.calculateReliabilityScore(supplier);
    
    // Innovation score - based on R&D investment, patents, new products
    const innovationScore = this.calculateInnovationScore(supplier);
    
    // Sustainability score - based on ESG certifications, carbon footprint
    const sustainabilityScore = this.calculateSustainabilityScore(supplier);
    
    // Risk score - based on financial health, geographic concentration, single points of failure
    const riskScore = this.calculateRiskScore(supplier);
    
    // Financial health score
    const financialHealthScore = this.calculateFinancialHealthScore(supplier);

    // Weighted overall score
    const weights = {
      capabilityMatch: 0.20,
      costCompetitiveness: 0.20,
      quality_score: 0.15,
      reliability_score: 0.15,
      innovationScore: 0.10,
      sustainabilityScore: 0.10,
      risk_score: 0.05,
      financialHealthScore: 0.05,
    };

    const overallScore = 
      capabilityMatch * weights.capabilityMatch +
      costCompetitiveness * weights.costCompetitiveness +
      qualityScore * weights.quality_score +
      reliabilityScore * weights.reliability_score +
      innovationScore * weights.innovationScore +
      sustainabilityScore * weights.sustainabilityScore +
      (100 - riskScore) * weights.risk_score +
      financialHealthScore * weights.financialHealthScore;

    return {
      supplier,
      capabilityMatch,
      costCompetitiveness,
      qualityScore,
      reliabilityScore,
      innovationScore,
      sustainabilityScore,
      riskScore,
      financialHealthScore,
      overallScore: Math.round(overallScore * 100) / 100,
    };
  }

  private calculateCapabilityMatch(supplier: SupplierProfile, categoryId?: string): number {
    let score = 50; // Base score
    
    // Category match
    if (categoryId && supplier.categories) {
      const hasCategory = (supplier.categories as any[]).some((c) =>
        typeof c === 'string' ? c === categoryId : c?.id === categoryId,
      );
      if (hasCategory) score += 30;
    }
    
    // Certifications
    if (supplier.certifications && supplier.certifications.length > 0) {
      score += Math.min(20, supplier.certifications.length * 5);
    }
    
    // Capacity indicators
    if (supplier.employee_count && supplier.employee_count > 100) score += 10;
    if (supplier.annual_revenue && supplier.annual_revenue > 10000000) score += 10;
    
    return Math.min(100, score);
  }

  private calculateCostCompetitiveness(supplier: SupplierProfile, categoryId?: string): number {
    // Placeholder - would analyze historical pricing data
    // For now, use proxy indicators
    let score = 50;
    
    if (supplier.annual_revenue && supplier.annual_revenue > 50000000) score += 15; // Economies of scale
    if (supplier.employee_count && supplier.employee_count > 500) score += 10;
    
    // Geographic advantage
    if (supplier.country === 'India' || supplier.country === 'China') score += 15; // Cost advantage
    
    return Math.min(100, score);
  }

  private calculateQualityScore(supplier: SupplierProfile): number {
    let score = 50;
    
    // ISO certifications
    if (supplier.certifications) {
      const isoCerts = supplier.certifications.filter(c => c.name.includes('ISO'));
      score += isoCerts.length * 10;
      
      // Industry-specific certifications
      const qualityCerts = supplier.certifications.filter(c => 
        c.name.toLowerCase().includes('quality') || 
        c.name.toLowerCase().includes('six sigma') ||
        c.name.toLowerCase().includes('cmmi')
      );
      score += qualityCerts.length * 15;
    }
    
    return Math.min(100, score);
  }

  private calculateReliabilityScore(supplier: SupplierProfile): number {
    let score = 50;
    
    // Years in business
    if (supplier.founded_year) {
      const years = new Date().getFullYear() - supplier.founded_year;
      if (years > 20) score += 20;
      else if (years > 10) score += 15;
      else if (years > 5) score += 10;
    }
    
    // Financial indicators
    if (supplier.annual_revenue && supplier.annual_revenue > 10000000) score += 15;
    if (supplier.credit_rating) score += 10;
    
    return Math.min(100, score);
  }

  private calculateInnovationScore(supplier: SupplierProfile): number {
    let score = 30; // Base lower
    
    // R&D indicators
    if (supplier.r_and_d_spend && supplier.r_and_d_spend > 0) score += 20;
    if (supplier.patent_count && supplier.patent_count > 0) score += Math.min(30, supplier.patent_count * 5);
    if (supplier.new_product_count && supplier.new_product_count > 0) score += Math.min(20, supplier.new_product_count * 3);
    
    return Math.min(100, score);
  }

  private calculateSustainabilityScore(supplier: SupplierProfile): number {
    let score = 30;
    
    if (supplier.esg_certifications && supplier.esg_certifications.length > 0) {
      score += supplier.esg_certifications.length * 15;
    }
    
    if (supplier.carbon_neutral) score += 20;
    if (supplier.renewable_energy_pct && supplier.renewable_energy_pct > 50) score += 15;
    
    return Math.min(100, score);
  }

  private calculateRiskScore(supplier: SupplierProfile): number {
    let score = 20; // Lower is better
    
    // Geographic concentration
    if (supplier.single_site) score += 15;
    if (supplier.high_risk_country) score += 20;
    
    // Financial risk
    if (supplier.annual_revenue && supplier.annual_revenue < 1000000) score += 15;
    if (supplier.credit_rating && ['C', 'D'].includes(supplier.credit_rating)) score += 25;
    
    // Dependency risk
    if (supplier.key_person_dependency) score += 15;
    
    return Math.min(100, score);
  }

  private calculateFinancialHealthScore(supplier: SupplierProfile): number {
    let score = 50;
    
    if (supplier.annual_revenue && supplier.annual_revenue > 100000000) score += 20;
    else if (supplier.annual_revenue && supplier.annual_revenue > 10000000) score += 15;
    else if (supplier.annual_revenue && supplier.annual_revenue > 1000000) score += 10;
    
    if (supplier.profit_margin && supplier.profit_margin > 15) score += 15;
    else if (supplier.profit_margin && supplier.profit_margin > 10) score += 10;
    else if (supplier.profit_margin && supplier.profit_margin > 5) score += 5;
    
    if (supplier.debt_to_equity && supplier.debt_to_equity < 0.5) score += 10;
    else if (supplier.debt_to_equity && supplier.debt_to_equity < 1) score += 5;
    
    return Math.min(100, score);
  }

  private createRecommendations(
    scoredSuppliers: SupplierScore[],
    currentSuppliers: SupplierProfile[],
    categoryId?: string,
    type?: string,
    count: number = 10,
    userId?: string,
  ): SupplierRecommendation[] {
    const recommendations: SupplierRecommendation[] = [];
    
    for (let i = 0; i < Math.min(count, scoredSuppliers.length); i++) {
      const scored = scoredSuppliers[i];
      const supplier = scored.supplier;
      
      // Determine recommendation type
      let recType = SupplierRecommendationType.NEW_SUPPLIER;
      if (type) {
        recType = type as SupplierRecommendationType;
      } else if (currentSuppliers.length === 0) {
        recType = SupplierRecommendationType.NEW_SUPPLIER;
      } else if (scored.riskScore < 30 && scored.sustainabilityScore > 70) {
        recType = SupplierRecommendationType.STRATEGIC_PARTNER;
      } else if (scored.costCompetitiveness > 80) {
        recType = SupplierRecommendationType.COST_REDUCTION;
      } else if (scored.riskScore > 70) {
        recType = SupplierRecommendationType.RISK_MITIGATION;
      }
      
      // Find best current supplier to compare against
      const currentSupplier = currentSuppliers[0]; // Simplified
      
      const rec = new SupplierRecommendation();
      rec.organization_id = currentSupplier?.organization_id || '';
      rec.recommended_supplier_id = supplier.id;
      rec.current_supplier_id = currentSupplier?.id;
      rec.category_id = categoryId;
      rec.type = recType;
      rec.status = SupplierRecommendationStatus.GENERATED;
      rec.priority = this.determinePriority(scored);
      rec.title = this.generateTitle(supplier, recType);
      rec.rationale = this.generateRationale(scored, recType);
      rec.match_score = scored.overallScore;
      rec.capability_match = scored.capabilityMatch;
      rec.cost_competitiveness = scored.costCompetitiveness;
      rec.quality_score = scored.qualityScore;
      rec.reliability_score = scored.reliabilityScore;
      rec.innovation_score = scored.innovationScore;
      rec.sustainability_score = scored.sustainabilityScore;
      rec.risk_score = scored.riskScore;
      rec.financial_health_score = scored.financialHealthScore;
      rec.estimated_annual_savings = this.estimateSavings(scored, currentSupplier);
      rec.switching_cost = this.estimateSwitchingCost(scored, currentSupplier);
      rec.transition_timeline_weeks = this.estimateTransitionTime(scored);
      rec.key_strengths = this.getKeyStrengths(scored);
      rec.key_concerns = this.getKeyConcerns(scored);
      rec.evaluation_criteria = this.getEvaluationCriteria(scored);
      rec.required_certifications = this.getRequiredCertifications(categoryId);
      rec.supplier_certifications = supplier.certifications?.map(c => c.name) || [];
      rec.gap_analysis = this.generateGapAnalysis(scored, currentSupplier);
      rec.next_steps = this.generateNextSteps(recType);
      rec.created_by = userId || '';
      
      recommendations.push(rec);
    }
    
    return recommendations;
  }

  private determinePriority(scored: SupplierScore): SupplierRecommendationPriority {
    if (scored.overallScore > 85) return SupplierRecommendationPriority.CRITICAL;
    if (scored.overallScore > 75) return SupplierRecommendationPriority.HIGH;
    if (scored.overallScore > 65) return SupplierRecommendationPriority.MEDIUM;
    return SupplierRecommendationPriority.LOW;
  }

  private generateTitle(supplier: SupplierProfile, type: SupplierRecommendationType): string {
    const typeLabels: Record<string, string> = {
      [SupplierRecommendationType.NEW_SUPPLIER]: 'New Supplier Opportunity',
      [SupplierRecommendationType.ALTERNATIVE_SUPPLIER]: 'Alternative Supplier',
      [SupplierRecommendationType.STRATEGIC_PARTNER]: 'Strategic Partner Candidate',
      [SupplierRecommendationType.DIVERSIFICATION]: 'Supply Base Diversification',
      [SupplierRecommendationType.COST_REDUCTION]: 'Cost Reduction Opportunity',
      [SupplierRecommendationType.RISK_MITIGATION]: 'Risk Mitigation Supplier',
      [SupplierRecommendationType.INNOVATION_PARTNER]: 'Innovation Partner',
      [SupplierRecommendationType.SUSTAINABILITY]: 'Sustainability-Focused Supplier',
      [SupplierRecommendationType.LOCAL_SOURCING]: 'Local Sourcing Option',
      [SupplierRecommendationType.CAPACITY_EXPANSION]: 'Capacity Expansion Partner',
    };
    
    return `${typeLabels[type] || 'Supplier Recommendation'}: ${supplier.company_name}`;
  }

  private generateRationale(scored: SupplierScore, type: SupplierRecommendationType): string {
    const reasons = [];
    
    if (scored.capabilityMatch > 70) reasons.push(`Strong capability match (${scored.capabilityMatch}/100)`);
    if (scored.costCompetitiveness > 70) reasons.push(`Competitive cost structure (${scored.costCompetitiveness}/100)`);
    if (scored.qualityScore > 70) reasons.push(`High quality standards (${scored.qualityScore}/100)`);
    if (scored.reliabilityScore > 70) reasons.push(`Proven reliability (${scored.reliabilityScore}/100)`);
    if (scored.innovationScore > 60) reasons.push(`Innovation capabilities (${scored.innovationScore}/100)`);
    if (scored.sustainabilityScore > 60) reasons.push(`Strong sustainability profile (${scored.sustainabilityScore}/100)`);
    if (scored.riskScore < 30) reasons.push(`Low risk profile (${scored.riskScore}/100 risk score)`);
    if (scored.financialHealthScore > 70) reasons.push(`Strong financial health (${scored.financialHealthScore}/100)`);
    
    return `Overall match score: ${scored.overallScore}/100. ${reasons.join('. ')}.`;
  }

  private estimateSavings(scored: SupplierScore, currentSupplier?: SupplierProfile): number {
    if (!currentSupplier) return 0;
    // Simplified - would compare actual pricing
    return scored.costCompetitiveness > 70 ? 50000 : 20000;
  }

  private estimateSwitchingCost(scored: SupplierScore, currentSupplier?: SupplierProfile): number {
    if (!currentSupplier) return 10000; // New supplier onboarding
    return scored.capabilityMatch > 80 ? 25000 : 50000; // Higher capability = easier transition
  }

  private estimateTransitionTime(scored: SupplierScore): number {
    if (scored.capabilityMatch > 80 && scored.riskScore < 30) return 8;
    if (scored.capabilityMatch > 60) return 12;
    return 16;
  }

  private getKeyStrengths(scored: SupplierScore): string[] {
    const strengths = [];
    if (scored.capabilityMatch > 75) strengths.push('Excellent capability alignment');
    if (scored.costCompetitiveness > 75) strengths.push('Highly competitive pricing');
    if (scored.qualityScore > 75) strengths.push('Superior quality certifications');
    if (scored.reliabilityScore > 75) strengths.push('Proven delivery reliability');
    if (scored.innovationScore > 70) strengths.push('Strong innovation track record');
    if (scored.sustainabilityScore > 70) strengths.push('Industry-leading sustainability');
    if (scored.riskScore < 25) strengths.push('Low supply chain risk');
    if (scored.financialHealthScore > 75) strengths.push('Strong financial stability');
    return strengths;
  }

  private getKeyConcerns(scored: SupplierScore): string[] {
    const concerns = [];
    if (scored.capabilityMatch < 50) concerns.push('Capability gaps identified');
    if (scored.costCompetitiveness < 50) concerns.push('Higher cost structure');
    if (scored.qualityScore < 50) concerns.push('Limited quality certifications');
    if (scored.reliabilityScore < 50) concerns.push('Unproven delivery track record');
    if (scored.riskScore > 50) concerns.push('Elevated supply chain risk');
    if (scored.financialHealthScore < 50) concerns.push('Financial stability concerns');
    return concerns;
  }

  private getEvaluationCriteria(scored: SupplierScore): Record<string, any> {
    return {
      capability_match: { weight: 0.20, score: scored.capabilityMatch },
      cost_competitiveness: { weight: 0.20, score: scored.costCompetitiveness },
      quality: { weight: 0.15, score: scored.qualityScore },
      reliability: { weight: 0.15, score: scored.reliabilityScore },
      innovation: { weight: 0.10, score: scored.innovationScore },
      sustainability: { weight: 0.10, score: scored.sustainabilityScore },
      risk: { weight: 0.05, score: 100 - scored.riskScore },
      financial_health: { weight: 0.05, score: scored.financialHealthScore },
    };
  }

  private getRequiredCertifications(categoryId?: string): string[] {
    // Category-specific required certifications
    const certMap: Record<string, string[]> = {
      'medical': ['ISO 13485', 'FDA Registration'],
      'automotive': ['IATF 16949', 'ISO 9001'],
      'aerospace': ['AS9100', 'NADCAP'],
      'food': ['ISO 22000', 'HACCP', 'BRC'],
      'electronics': ['ISO 9001', 'IPC Standards'],
      'chemical': ['ISO 14001', 'Responsible Care'],
    };
    return certMap[categoryId || ''] || ['ISO 9001'];
  }

  private generateGapAnalysis(scored: SupplierScore, currentSupplier?: SupplierProfile): Record<string, any> {
    if (!currentSupplier) {
      return { status: 'new_supplier', gaps: [] };
    }
    
    return {
      status: 'comparison',
      gaps: [
        { criterion: 'Cost', current: 60, recommended: scored.costCompetitiveness, gap: scored.costCompetitiveness - 60 },
        { criterion: 'Quality', current: 65, recommended: scored.qualityScore, gap: scored.qualityScore - 65 },
        { criterion: 'Reliability', current: 70, recommended: scored.reliabilityScore, gap: scored.reliabilityScore - 70 },
        { criterion: 'Innovation', current: 40, recommended: scored.innovationScore, gap: scored.innovationScore - 40 },
        { criterion: 'Sustainability', current: 35, recommended: scored.sustainabilityScore, gap: scored.sustainabilityScore - 35 },
      ],
    };
  }

  private generateNextSteps(type: SupplierRecommendationType): any[] {
    const baseSteps = [
      { step: 1, action: 'Request supplier capability questionnaire', owner: 'Procurement', timeline: 'Week 1-2' },
      { step: 2, action: 'Conduct initial qualification assessment', owner: 'Quality', timeline: 'Week 2-4' },
      { step: 3, action: 'Request samples/trial run', owner: 'Procurement/Engineering', timeline: 'Week 4-8' },
      { step: 4, action: 'Negotiate commercial terms', owner: 'Procurement/Legal', timeline: 'Week 8-12' },
      { step: 5, action: 'Execute pilot order', owner: 'Procurement/Operations', timeline: 'Week 12-16' },
      { step: 6, action: 'Evaluate pilot performance', owner: 'Quality/Procurement', timeline: 'Week 16-20' },
      { step: 7, action: 'Finalize contract and onboard', owner: 'Legal/Procurement', timeline: 'Week 20-24' },
    ];
    
    return baseSteps;
  }
}