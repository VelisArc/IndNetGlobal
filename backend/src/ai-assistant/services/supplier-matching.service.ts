import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { SupplierProductMatch } from '../../procurement/entities/supplier-product-match.entity';
import { BlueprintItem } from '../../procurement/entities/blueprint-item.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Category } from '../../catalog/entities/category.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { LlmIntegrationService } from './llm-integration.service';

export interface SupplierMatchCriteria {
  component_name: string;
  specifications?: Record<string, any>;
  quantity?: number;
  target_price?: number;
  required_certifications?: string[];
  geography?: string;
  preferred_regions?: string[];
  excluded_supplier_ids?: string[];
  must_have_capabilities?: string[];
  min_reliability_score?: number;
  min_delivery_rating?: number;
}

export interface MatchedSupplier {
  supplier: SupplierProfile;
  match_score: number;
  score_breakdown: ScoreBreakdown;
  capability_match: CapabilityMatch;
  pricing_indication: PricingIndication;
  risk_assessment: SupplierRiskAssessment;
  recommendation: 'highly_recommended' | 'recommended' | 'consider' | 'not_recommended';
  reasoning: string[];
}

export interface ScoreBreakdown {
  capability: number;
  certification: number;
  pricing: number;
  delivery: number;
  reliability: number;
  geography: number;
  capacity: number;
  quality: number;
  total: number;
}

export interface CapabilityMatch {
  matched_capabilities: string[];
  missing_capabilities: string[];
  capability_score: number;
  details: Record<string, any>;
}

export interface PricingIndication {
  estimated_unit_price: number;
  price_confidence: 'high' | 'medium' | 'low';
  price_range: { min: number; max: number };
  volume_discount_tiers: Array<{ min_qty: number; discount_pct: number }>;
  compared_to_target: 'below' | 'at' | 'above' | 'unknown';
}

export interface SupplierRiskAssessment {
  overall_risk: 'low' | 'medium' | 'high';
  financial_risk: 'low' | 'medium' | 'high';
  operational_risk: 'low' | 'medium' | 'high';
  compliance_risk: 'low' | 'medium' | 'high';
  concentration_risk: 'low' | 'medium' | 'high';
  risk_factors: string[];
  mitigation: string[];
}

export interface SupplierMatchResult {
  matches: MatchedSupplier[];
  total_candidates: number;
  search_criteria: SupplierMatchCriteria;
  market_analysis: MarketAnalysis;
}

export interface MarketAnalysis {
  supplier_count: number;
  avg_reliability: number;
  avg_delivery_rating: number;
  price_range: { min: number; max: number; avg: number };
  lead_time_range: { min: number; max: number; avg: number };
  certification_coverage: Record<string, number>;
  geographic_distribution: Record<string, number>;
}

@Injectable()
export class SupplierMatchingService {
  private readonly logger = new Logger(SupplierMatchingService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(SupplierProductMatch)
    private readonly matchRepo: Repository<SupplierProductMatch>,
    @InjectRepository(BlueprintItem)
    private readonly bomItemRepo: Repository<BlueprintItem>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly llmService: LlmIntegrationService,
  ) {}

  async findSuppliers(criteria: SupplierMatchCriteria): Promise<SupplierMatchResult> {
    // Build base query
    let query = this.supplierRepo
      .createQueryBuilder('sp')
      .where('sp.verification_status IN (:...verified)', { verified: ['verified', 'pending'] })
      .andWhere('sp.is_blacklisted = :blacklisted', { blacklisted: false });

    // Apply exclusions
    if (criteria.excluded_supplier_ids?.length) {
      query = query.andWhere('sp.id NOT IN (:...excluded)', {
        excluded: criteria.excluded_supplier_ids,
      });
    }

    // Apply geography filter
    if (criteria.geography) {
      query = query.andWhere(
        '(sp.country ILIKE :geo OR sp.state ILIKE :geo OR sp.city ILIKE :geo)',
        { geo: `%${criteria.geography}%` },
      );
    }

    // Apply preferred regions
    if (criteria.preferred_regions?.length) {
      query = query.andWhere('sp.country IN (:...regions)', {
        regions: criteria.preferred_regions,
      });
    }

    // Apply minimum reliability
    if (criteria.min_reliability_score) {
      query = query.andWhere('sp.reliability_score >= :minRel', {
        minRel: criteria.min_reliability_score,
      });
    }

    // Apply minimum delivery rating
    if (criteria.min_delivery_rating) {
      query = query.andWhere('sp.on_time_delivery_rate >= :minDel', {
        minDel: criteria.min_delivery_rating,
      });
    }

    // Get candidates
    const candidates = await query
      .orderBy('sp.reliability_score', 'DESC')
      .addOrderBy('sp.on_time_delivery_rate', 'DESC')
      .limit(200)
      .getMany();

    // Score and rank each candidate
    const matches: MatchedSupplier[] = [];
    for (const supplier of candidates) {
      const match = await this.scoreSupplier(supplier, criteria);
      if (match.match_score >= 30) {
        // Only include suppliers with reasonable match
        matches.push(match);
      }
    }

    // Sort by match score descending
    matches.sort((a, b) => b.match_score - a.match_score);

    // Generate market analysis
    const marketAnalysis = await this.generateMarketAnalysis(candidates, criteria);

    return {
      matches: matches.slice(0, 20), // Top 20 matches
      total_candidates: candidates.length,
      search_criteria: criteria,
      market_analysis: marketAnalysis,
    };
  }

  private async scoreSupplier(
    supplier: SupplierProfile,
    criteria: SupplierMatchCriteria,
  ): Promise<MatchedSupplier> {
    // Capability matching
    const capabilityMatch = this.matchCapabilities(supplier, criteria);

    // Certification matching
    const certScore = this.matchCertifications(supplier, criteria);

    // Pricing indication
    const pricing = await this.estimatePricing(supplier, criteria);

    // Delivery scoring
    const deliveryScore = this.scoreDelivery(supplier, criteria);

    // Reliability scoring
    const reliabilityScore = this.scoreReliability(supplier);

    // Geography scoring
    const geographyScore = this.scoreGeography(supplier, criteria);

    // Capacity scoring
    const capacityScore = this.scoreCapacity(supplier, criteria);

    // Quality scoring
    const qualityScore = this.scoreQuality(supplier);

    // Calculate weighted total
    const weights = {
      capability: 0.25,
      certification: 0.15,
      pricing: 0.15,
      delivery: 0.15,
      reliability: 0.15,
      geography: 0.05,
      capacity: 0.05,
      quality: 0.05,
    };

    const totalScore = Math.round(
      capabilityMatch.capability_score * weights.capability +
        certScore * weights.certification +
        pricing.price_confidence === 'high' ? 80 : pricing.price_confidence === 'medium' ? 60 : 40 * weights.pricing +
        deliveryScore * weights.delivery +
        reliabilityScore * weights.reliability +
        geographyScore * weights.geography +
        capacityScore * weights.capacity +
        qualityScore * weights.quality,
    );

    // Determine recommendation
    let recommendation: MatchedSupplier['recommendation'] = 'not_recommended';
    if (totalScore >= 80) recommendation = 'highly_recommended';
    else if (totalScore >= 60) recommendation = 'recommended';
    else if (totalScore >= 40) recommendation = 'consider';

    // Risk assessment
    const risk = this.assessRisk(supplier, criteria);

    // Generate reasoning
    const reasoning = this.generateReasoning(
      supplier,
      capabilityMatch,
      pricing,
      risk,
      totalScore,
    );

    return {
      supplier,
      match_score: totalScore,
      score_breakdown: {
        capability: Math.round(capabilityMatch.capability_score),
        certification: Math.round(certScore),
        pricing: Math.round(
          pricing.price_confidence === 'high' ? 80 : pricing.price_confidence === 'medium' ? 60 : 40,
        ),
        delivery: Math.round(deliveryScore),
        reliability: Math.round(reliabilityScore),
        geography: Math.round(geographyScore),
        capacity: Math.round(capacityScore),
        quality: Math.round(qualityScore),
        total: totalScore,
      },
      capability_match: capabilityMatch,
      pricing_indication: pricing,
      risk_assessment: risk,
      recommendation,
      reasoning,
    };
  }

  private matchCapabilities(
    supplier: SupplierProfile,
    criteria: SupplierMatchCriteria,
  ): CapabilityMatch {
    const supplierCaps = [
      ...Object.entries(supplier.capabilities || {})
        .filter(([, enabled]) => enabled)
        .map(([capability]) => capability),
      ...(supplier.main_products || []),
    ];
    const requiredCaps = criteria.must_have_capabilities || [];
    const componentCaps = this.inferCapabilitiesFromComponent(criteria.component_name, criteria.specifications);

    const allRequired = [...new Set([...requiredCaps, ...componentCaps])];
    const matched = allRequired.filter((cap) => supplierCaps.includes(cap));
    const missing = allRequired.filter((cap) => !supplierCaps.includes(cap));

    return {
      matched_capabilities: matched,
      missing_capabilities: missing,
      capability_score: allRequired.length > 0 ? (matched.length / allRequired.length) * 100 : 50,
      details: {
        supplier_capabilities: supplierCaps,
        required_capabilities: allRequired,
        inferred_from_component: componentCaps,
      },
    };
  }

  private inferCapabilitiesFromComponent(
    componentName: string,
    specifications?: Record<string, any>,
  ): string[] {
    const capabilities: string[] = [];
    const lower = componentName.toLowerCase();

    // Map component types to capabilities
    const capabilityMap: Record<string, string[]> = {
      'pcb': ['pcb_fabrication', 'pcb_assembly', 'smt', 'through_hole'],
      'enclosure': ['sheet_metal', 'cnc_machining', 'injection_molding', 'powder_coating'],
      'cable': ['cable_assembly', 'wire_harness', 'connector_crimping'],
      'motor': ['motor_winding', 'precision_machining', 'balancing'],
      'sensor': ['sensor_calibration', 'cleanroom_assembly', 'testing'],
      'display': ['lcd_assembly', 'touch_panel', 'optical_bonding'],
      'battery': ['battery_pack_assembly', 'bms_programming', 'safety_testing'],
      'plastic': ['injection_molding', 'mold_design', 'overmolding'],
      'metal': ['cnc_machining', 'turning', 'milling', 'grinding', 'heat_treatment'],
      'rubber': ['rubber_molding', 'compression_molding', 'extrusion'],
      'spring': ['spring_winding', 'heat_treatment', 'shot_peening'],
      'fastener': ['cold_heading', 'thread_rolling', 'heat_treatment', 'plating'],
    };

    for (const [keyword, caps] of Object.entries(capabilityMap)) {
      if (lower.includes(keyword)) {
        capabilities.push(...caps);
      }
    }

    // Add from specifications
    if (specifications) {
      if (specifications.material) {
        const mat = String(specifications.material).toLowerCase();
        if (mat.includes('aluminum')) capabilities.push('aluminum_machining', 'anodizing');
        if (mat.includes('steel')) capabilities.push('steel_machining', 'heat_treatment', 'plating');
        if (mat.includes('plastic') || mat.includes('polymer')) capabilities.push('injection_molding');
        if (mat.includes('copper')) capabilities.push('copper_machining', 'plating');
      }
      if (specifications.tolerance) {
        const tol = String(specifications.tolerance).toLowerCase();
        if (tol.includes('micron') || tol.includes('µm') || tol.includes('precision')) {
          capabilities.push('precision_machining', 'cmm_inspection');
        }
      }
      if (specifications.certification) {
        const cert = String(specifications.certification).toLowerCase();
        if (cert.includes('iso')) capabilities.push('iso_9001');
        if (cert.includes('iatf')) capabilities.push('iatf_16949');
        if (cert.includes('as9100')) capabilities.push('as9100');
        if (cert.includes('iso 13485')) capabilities.push('iso_13485');
        if (cert.includes('iso 14001')) capabilities.push('iso_14001');
      }
    }

    return [...new Set(capabilities)];
  }

  private matchCertifications(supplier: SupplierProfile, criteria: SupplierMatchCriteria): number {
    const required = criteria.required_certifications || [];
    if (required.length === 0) return 50; // Neutral if no requirements

    const supplierCerts = (supplier.certifications || []).map((certification) => certification.name.toLowerCase());
    const matched = required.filter((c) => supplierCerts.includes(c.toLowerCase()));

    return (matched.length / required.length) * 100;
  }

  private async estimatePricing(
    supplier: SupplierProfile,
    criteria: SupplierMatchCriteria,
  ): Promise<PricingIndication> {
    // Query historical matches for pricing indication
    const matches = await this.matchRepo.find({
      where: {
        supplier_profile_id: supplier.id,
        status: 'accepted',
      },
      order: { created_at: 'DESC' },
      take: 20,
    });

    if (matches.length === 0) {
      // Use supplier's general pricing tier if available
      const basePrice = criteria.target_price || 1000;
      return {
        estimated_unit_price: basePrice,
        price_confidence: 'low',
        price_range: { min: basePrice * 0.7, max: basePrice * 1.3 },
        volume_discount_tiers: [
          { min_qty: 100, discount_pct: 5 },
          { min_qty: 500, discount_pct: 10 },
          { min_qty: 1000, discount_pct: 15 },
        ],
        compared_to_target: 'unknown',
      };
    }

    // Calculate average from historical matches
    const prices = matches.map((m) => Number(m.unit_cost || 0)).filter((p) => p > 0);
    const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);

    // Check for volume discounts in historical data
    const volumeTiers = this.extractVolumeTiers(matches);

    let comparedToTarget: 'below' | 'at' | 'above' | 'unknown' = 'unknown';
    if (criteria.target_price) {
      if (avgPrice < criteria.target_price * 0.95) comparedToTarget = 'below';
      else if (avgPrice > criteria.target_price * 1.05) comparedToTarget = 'above';
      else comparedToTarget = 'at';
    }

    return {
      estimated_unit_price: Math.round(avgPrice * 100) / 100,
      price_confidence: prices.length >= 5 ? 'high' : prices.length >= 2 ? 'medium' : 'low',
      price_range: {
        min: Math.round(minPrice * 100) / 100,
        max: Math.round(maxPrice * 100) / 100,
      },
      volume_discount_tiers: volumeTiers,
      compared_to_target: comparedToTarget,
    };
  }

  private extractVolumeTiers(matches: SupplierProductMatch[]): Array<{ min_qty: number; discount_pct: number }> {
    // Group by quantity ranges and calculate average discount
    const tiers: Record<number, number[]> = {};

    for (const m of matches) {
      const qty = Number(m.moq || 0);
      if (qty > 0) {
        const tierKey = Math.floor(qty / 100) * 100;
        if (!tiers[tierKey]) tiers[tierKey] = [];
        const basePrice = Number(m.last_price || m.unit_cost || 0);
        if (basePrice > 0) {
          // Simplified - would need more data to calculate actual discount
          tiers[tierKey].push(basePrice);
        }
      }
    }

    // Standard tiers if no data
    return [
      { min_qty: 100, discount_pct: 5 },
      { min_qty: 500, discount_pct: 10 },
      { min_qty: 1000, discount_pct: 15 },
      { min_qty: 5000, discount_pct: 20 },
    ];
  }

  private scoreDelivery(supplier: SupplierProfile, criteria: SupplierMatchCriteria): number {
    const deliveryRating = Number(supplier.on_time_delivery_rate || 0);
    const leadTime = Number(supplier.average_lead_time_days || 30);
    const monthlyCapacity = this.getMonthlyCapacity(supplier);

    let score = deliveryRating; // 0-100 scale

    // Adjust for lead time requirements
    if (criteria.quantity && monthlyCapacity > 0) {
      const monthsNeeded = criteria.quantity / monthlyCapacity;
      if (monthsNeeded > 1) score -= 10; // Capacity constraint
      if (monthsNeeded > 3) score -= 20;
    }

    // Adjust for lead time
    if (leadTime > 60) score -= 15;
    else if (leadTime > 30) score -= 5;

    return Math.max(0, Math.min(100, score));
  }

  private scoreReliability(supplier: SupplierProfile): number {
    return Number(supplier.reliability_score || 50);
  }

  private scoreGeography(supplier: SupplierProfile, criteria: SupplierMatchCriteria): number {
    if (!criteria.geography && !criteria.preferred_regions?.length) return 50;

    let score = 50;

    if (criteria.geography) {
      const geo = criteria.geography.toLowerCase();
      const supplierGeo = [
        supplier.country,
        supplier.state,
        supplier.city,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (supplierGeo.includes(geo)) score += 30;
    }

    if (criteria.preferred_regions?.length) {
      const country = supplier.country?.toLowerCase();
      if (country && criteria.preferred_regions.map((r) => r.toLowerCase()).includes(country)) {
        score += 20;
      }
    }

    return Math.min(100, score);
  }

  private scoreCapacity(supplier: SupplierProfile, criteria: SupplierMatchCriteria): number {
    if (!criteria.quantity) return 50;

    const capacity = this.getMonthlyCapacity(supplier);
    if (capacity === 0) return 30; // Unknown capacity

    const monthsNeeded = criteria.quantity / capacity;
    if (monthsNeeded <= 0.5) return 100;
    if (monthsNeeded <= 1) return 80;
    if (monthsNeeded <= 2) return 60;
    if (monthsNeeded <= 3) return 40;
    return 20;
  }

  private scoreQuality(supplier: SupplierProfile): number {
    const qualityRating = Number(supplier.quality_score || 0);
    const certifications = supplier.certifications?.length || 0;

    let score = qualityRating;
    score += Math.min(certifications * 5, 20); // Up to 20 points for certifications

    return Math.min(100, score);
  }

  private assessRisk(supplier: SupplierProfile, criteria: SupplierMatchCriteria): SupplierRiskAssessment {
    const riskFactors: string[] = [];
    const mitigation: string[] = [];

    // Financial risk
    let financialRisk: 'low' | 'medium' | 'high' = 'low';
    if (supplier.financial_health_score && supplier.financial_health_score < 60) {
      financialRisk = 'high';
      riskFactors.push('Low financial health score');
      mitigation.push('Request financial statements or payment guarantees');
    } else if (supplier.financial_health_score && supplier.financial_health_score < 80) {
      financialRisk = 'medium';
      riskFactors.push('Moderate financial health');
    }

    // Operational risk
    let operationalRisk: 'low' | 'medium' | 'high' = 'low';
    const reliability = Number(supplier.reliability_score || 50);
    if (reliability < 60) {
      operationalRisk = 'high';
      riskFactors.push('Low operational reliability');
      mitigation.push('Implement strict SLAs and penalties');
    } else if (reliability < 80) {
      operationalRisk = 'medium';
    }

    // Compliance risk
    let complianceRisk: 'low' | 'medium' | 'high' = 'low';
    const requiredCerts = criteria.required_certifications || [];
    const supplierCerts = (supplier.certifications || []).map((certification) => certification.name.toLowerCase());
    const missingCerts = requiredCerts.filter((c) => !supplierCerts.includes(c.toLowerCase()));
    if (missingCerts.length > 0) {
      complianceRisk = missingCerts.length > 2 ? 'high' : 'medium';
      riskFactors.push(`Missing certifications: ${missingCerts.join(', ')}`);
      mitigation.push('Require certification before order placement');
    }

    // Concentration risk
    let concentrationRisk: 'low' | 'medium' | 'high' = 'low';
    // Would need to check if this supplier is already a major supplier for the org
    // Simplified for now

    // Overall risk
    const risks = [financialRisk, operationalRisk, complianceRisk, concentrationRisk];
    const highCount = risks.filter((r) => r === 'high').length;
    const mediumCount = risks.filter((r) => r === 'medium').length;
    let overallRisk: 'low' | 'medium' | 'high' = 'low';
    if (highCount > 0) overallRisk = 'high';
    else if (mediumCount > 1) overallRisk = 'medium';

    return {
      overall_risk: overallRisk,
      financial_risk: financialRisk,
      operational_risk: operationalRisk,
      compliance_risk: complianceRisk,
      concentration_risk: concentrationRisk,
      risk_factors: riskFactors,
      mitigation,
    };
  }

  private generateReasoning(
    supplier: SupplierProfile,
    capabilityMatch: CapabilityMatch,
    pricing: PricingIndication,
    risk: SupplierRiskAssessment,
    totalScore: number,
  ): string[] {
    const reasoning: string[] = [];

    if (capabilityMatch.matched_capabilities.length > 0) {
      reasoning.push(
        `✅ Matches ${capabilityMatch.matched_capabilities.length} required capabilities: ${capabilityMatch.matched_capabilities.slice(0, 3).join(', ')}${capabilityMatch.matched_capabilities.length > 3 ? '...' : ''}`,
      );
    }

    if (capabilityMatch.missing_capabilities.length > 0) {
      reasoning.push(
        `⚠️ Missing ${capabilityMatch.missing_capabilities.length} capabilities: ${capabilityMatch.missing_capabilities.slice(0, 3).join(', ')}${capabilityMatch.missing_capabilities.length > 3 ? '...' : ''}`,
      );
    }

    if (pricing.compared_to_target === 'below') {
      reasoning.push(`💰 Estimated pricing below target (${pricing.price_confidence} confidence)`);
    } else if (pricing.compared_to_target === 'above') {
      reasoning.push(`💰 Estimated pricing above target (${pricing.price_confidence} confidence)`);
    }

    if (risk.overall_risk === 'low') {
      reasoning.push('🛡️ Low overall risk profile');
    } else if (risk.overall_risk === 'high') {
      reasoning.push(`⚠️ High risk: ${risk.risk_factors.join('; ')}`);
    }

    if (Number(supplier.reliability_score || 0) >= 80) {
      reasoning.push(`⭐ High reliability score: ${supplier.reliability_score}/100`);
    }

    if (supplier.certifications?.length) {
      const certificationNames = supplier.certifications.slice(0, 3).map((certification) => certification.name);
      reasoning.push(`📜 Certifications: ${certificationNames.join(', ')}${supplier.certifications.length > 3 ? '...' : ''}`);
    }

    return reasoning;
  }

  private async generateMarketAnalysis(
    candidates: SupplierProfile[],
    criteria: SupplierMatchCriteria,
  ): Promise<MarketAnalysis> {
    if (candidates.length === 0) {
      return {
        supplier_count: 0,
        avg_reliability: 0,
        avg_delivery_rating: 0,
        price_range: { min: 0, max: 0, avg: 0 },
        lead_time_range: { min: 0, max: 0, avg: 0 },
        certification_coverage: {},
        geographic_distribution: {},
      };
    }

    const reliabilities = candidates.map((s) => Number(s.reliability_score || 0)).filter((r) => r > 0);
    const deliveryRatings = candidates.map((s) => Number(s.on_time_delivery_rate || 0)).filter((r) => r > 0);
    const leadTimes = candidates.map((s) => Number(s.average_lead_time_days || 0)).filter((l) => l > 0);

    // Certification coverage
    const certCoverage: Record<string, number> = {};
    for (const s of candidates) {
      for (const cert of s.certifications || []) {
        certCoverage[cert.name] = (certCoverage[cert.name] || 0) + 1;
      }
    }

    // Geographic distribution
    const geoDist: Record<string, number> = {};
    for (const s of candidates) {
      const country = s.country || 'Unknown';
      geoDist[country] = (geoDist[country] || 0) + 1;
    }

    // Price range from historical matches
    const supplierIds = candidates.map((s) => s.id);
    const matches = await this.matchRepo.find({
      where: {
        supplier_profile_id: In(supplierIds),
        status: 'accepted',
      },
    });
    const prices = matches.map((m) => Number(m.unit_cost || 0)).filter((p) => p > 0);

    return {
      supplier_count: candidates.length,
      avg_reliability: reliabilities.length > 0 ? Math.round(reliabilities.reduce((a, b) => a + b, 0) / reliabilities.length) : 0,
      avg_delivery_rating: deliveryRatings.length > 0 ? Math.round(deliveryRatings.reduce((a, b) => a + b, 0) / deliveryRatings.length) : 0,
      price_range: {
        min: prices.length > 0 ? Math.min(...prices) : 0,
        max: prices.length > 0 ? Math.max(...prices) : 0,
        avg: prices.length > 0 ? Math.round((prices.reduce((a, b) => a + b, 0) / prices.length) * 100) / 100 : 0,
      },
      lead_time_range: {
        min: leadTimes.length > 0 ? Math.min(...leadTimes) : 0,
        max: leadTimes.length > 0 ? Math.max(...leadTimes) : 0,
        avg: leadTimes.length > 0 ? Math.round(leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length) : 0,
      },
      certification_coverage: certCoverage,
      geographic_distribution: geoDist,
    };
  }

  async autoMatchBomItems(
    blueprintId: string,
    organizationId: string,
  ): Promise<{ matched: number; unmatched: number; details: any[] }> {
    const bomItems = await this.bomItemRepo.find({
      where: { blueprint_id: blueprintId },
      relations: ['supplier_matches', 'product', 'product.specifications'],
    });

    let matched = 0;
    let unmatched = 0;
    const details: any[] = [];

    for (const item of bomItems) {
      if (item.supplier_matches && item.supplier_matches.length > 0) {
        matched++;
        details.push({ item_id: item.id, component: item.component_name, status: 'already_matched' });
        continue;
      }

      const criteria: SupplierMatchCriteria = {
        component_name: item.component_name,
        specifications: this.getItemSpecifications(item),
        quantity: Number(item.quantity || 0),
        target_price: item.target_cost,
        required_certifications: this.getRequiredCertifications(item),
      };

      const result = await this.findSuppliers(criteria);

      if (result.matches.length > 0) {
        // Auto-create top match
        const topMatch = result.matches[0];
        const newMatch = this.matchRepo.create({
          bom_item_id: item.id,
          supplier_profile_id: topMatch.supplier.id,
          role: 'primary',
          unit_cost: topMatch.pricing_indication.estimated_unit_price,
          lead_time_days: Number(topMatch.supplier.average_lead_time_days || 30),
          moq: Number(item.product?.moq || 1),
          reliability_score: Number(topMatch.supplier.reliability_score || 0),
          delivery_rating: Number(topMatch.supplier.on_time_delivery_rate || 0),
          quality_rating: Number(topMatch.supplier.quality_score || 0),
          status: 'suggested',
          notes: `Auto-matched by AI: ${topMatch.reasoning.join('; ')}`,
        });
        await this.matchRepo.save(newMatch);
        matched++;
        details.push({
          item_id: item.id,
          component: item.component_name,
          status: 'matched',
          supplier: topMatch.supplier.company_name,
          score: topMatch.match_score,
        });
      } else {
        unmatched++;
        details.push({
          item_id: item.id,
          component: item.component_name,
          status: 'unmatched',
          reason: 'No suitable suppliers found',
        });
      }
    }

    return { matched, unmatched, details };
  }

  private getMonthlyCapacity(supplier: SupplierProfile): number {
    const rawCapacity = supplier.factory_info?.monthly_capacity;
    const match = String(rawCapacity || '').replace(/,/g, '').match(/\d+(?:\.\d+)?/);
    return match ? Number(match[0]) : 0;
  }

  private getItemSpecifications(item: BlueprintItem): Record<string, any> {
    return (item.product?.specifications || []).reduce<Record<string, any>>((specs, specification) => {
      specs[specification.attribute_name] = specification.attribute_value;
      return specs;
    }, {});
  }

  private getRequiredCertifications(item: BlueprintItem): string[] {
    return (item.product?.certifications || []).map((certification) => certification.name);
  }
}
