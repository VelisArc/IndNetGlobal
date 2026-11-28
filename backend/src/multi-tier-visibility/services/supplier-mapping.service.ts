import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  SupplyChainNodeEntity,
  NodeType,
  NodeTier,
  NodeStatus,
} from '../entities/supply-chain-node.entity';
import {
  SupplyChainLinkEntity,
  LinkType,
  LinkStatus,
} from '../entities/supply-chain-link.entity';
import { ProcurementModule } from '../../procurement/procurement.module';
import { InventoryModule } from '../../inventory/inventory.module';
import { AiMlModule } from '../../ai-ml/ai-ml.module';

export interface SupplierMappingRequest {
  organizationId: string;
  focalCompanyId: string;
  targetTiers: string[];
  productCategories?: string[];
  regions?: string[];
  mappingDepth: 'direct' | 'tier_2' | 'tier_3' | 'full';
  dataSources: Array<'erp' | 'edi' | 'portal' | 'survey' | 'public' | 'third_party' | 'blockchain'>;
  createdBy: string;
}

export interface SupplierMappingResult {
  mappingId: string;
  organizationId: string;
  focalCompanyId: string;
  mappedNodes: Array<{
    node: SupplyChainNodeEntity;
    tier: string;
    confidence: number;
    dataSource: string;
    pathFromFocal: string[];
  }>;
  mappedLinks: Array<{
    link: SupplyChainLinkEntity;
    tier: string;
    confidence: number;
  }>;
  coverage: {
    totalSuppliersTargeted: number;
    suppliersMapped: number;
    tierCoverage: Record<string, { targeted: number; mapped: number }>;
    productCoverage: Record<string, number>;
    regionCoverage: Record<string, number>;
  };
  gaps: Array<{
    tier: string;
    productCategory?: string;
    region?: string;
    missingCount: number;
    riskLevel: 'low' | 'medium' | 'high';
  }>;
  recommendations: string[];
}

export interface SupplierProfile {
  nodeId: string;
  basicInfo: {
    name: string;
    legalName: string;
    registrationNumber: string;
    taxId: string;
    website: string;
    headquarters: string;
  };
  operations: {
    facilities: Array<{
      name: string;
      location: string;
      capacity: number;
      certifications: string[];
      products: string[];
    }>;
    workforce: number;
    shifts: number;
    automationLevel: string;
  };
  financials: {
    revenue: number;
    currency: string;
    profitMargin: number;
    creditRating: string;
    paymentTerms: string;
    bankingRelationships: string[];
  };
  capabilities: {
    coreCompetencies: string[];
    technologies: string[];
    certifications: string[];
    standards: string[];
    rAndDInvestment: number;
  };
  quality: {
    defectRate: number;
    onTimeDelivery: number;
    customerComplaints: number;
    auditHistory: Array<{
      date: string;
      auditor: string;
      score: number;
      findings: string[];
    }>;
  };
  risk: {
    overallScore: number;
    factors: Array<{
      factor: string;
      score: number;
      trend: 'improving' | 'stable' | 'worsening';
    }>;
    insuranceCoverage: number;
    businessContinuityPlan: boolean;
  };
  esg: {
    carbonEmissions: number;
    waterUsage: number;
    wasteGeneration: number;
    renewableEnergyPct: number;
    laborPractices: string;
    diversityMetrics: Record<string, number>;
    governanceScore: number;
  };
  relationships: {
    parentCompany?: string;
    subsidiaries: string[];
    keyCustomers: string[];
    keySuppliers: string[];
    partnerships: string[];
  };
  dataQuality: {
    completeness: number;
    freshness: number; // days since last update
    sourceReliability: number;
    verificationStatus: 'verified' | 'partial' | 'unverified';
  };
}

@Injectable()
export class SupplierMappingService {
  private readonly logger = new Logger(SupplierMappingService.name);

  constructor(
    @InjectRepository(SupplyChainNodeEntity)
    private readonly nodeRepo: Repository<SupplyChainNodeEntity>,
    @InjectRepository(SupplyChainLinkEntity)
    private readonly linkRepo: Repository<SupplyChainLinkEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => ProcurementModule)) private readonly procurementModule: ProcurementModule,
    @Inject(forwardRef(() => InventoryModule)) private readonly inventoryModule: InventoryModule,
    @Inject(forwardRef(() => AiMlModule)) private readonly aiMlModule: AiMlModule,
  ) {}

  async createMapping(request: SupplierMappingRequest): Promise<SupplierMappingResult> {
    const focalCompany = await this.nodeRepo.findOne({
      where: { id: request.focalCompanyId, organizationId: request.organizationId }
    });
    if (!focalCompany) throw new NotFoundException('Focal company not found');

    this.logger.log(`Starting supplier mapping for ${focalCompany.name} to tiers: ${request.targetTiers.join(', ')}`);

    // Discover suppliers
    const mappedNodes = await this.discoverSuppliers(focalCompany, request);
    const mappedLinks = await this.discoverLinks(focalCompany, mappedNodes, request);

    // Calculate coverage
    const coverage = this.calculateCoverage(mappedNodes, mappedLinks, request);

    // Identify gaps
    const gaps = this.identifyGaps(mappedNodes, mappedLinks, request, coverage);

    // Generate recommendations
    const recommendations = this.generateRecommendations(gaps, coverage);

    return {
      mappingId: `mapping_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      organizationId: request.organizationId,
      focalCompanyId: request.focalCompanyId,
      mappedNodes,
      mappedLinks,
      coverage,
      gaps,
      recommendations,
    };
  }

  private async discoverSuppliers(
    focalCompany: SupplyChainNodeEntity,
    request: SupplierMappingRequest,
  ): Promise<SupplierMappingResult['mappedNodes']> {
    const nodes: SupplierMappingResult['mappedNodes'] = [];

    // Start with direct suppliers (Tier 1)
    const tier1Links = await this.linkRepo.find({
      where: {
        targetNodeId: focalCompany.id,
        organizationId: request.organizationId,
        status: LinkStatus.ACTIVE,
      },
      relations: ['sourceNode'],
    });

    for (const link of tier1Links) {
      if (this.shouldIncludeNode(link.sourceNode, request)) {
        nodes.push({
          node: link.sourceNode,
          tier: 'tier_1',
          confidence: 0.95,
          dataSource: 'erp',
          pathFromFocal: [focalCompany.id, link.sourceNode.id],
        });
      }
    }

    // Recursively map deeper tiers
    if (request.mappingDepth !== 'direct') {
      await this.mapDeeperTiers(nodes, focalCompany, request, 1);
    }

    return nodes;
  }

  private async mapDeeperTiers(
    nodes: SupplierMappingResult['mappedNodes'],
    focalCompany: SupplyChainNodeEntity,
    request: SupplierMappingRequest,
    currentDepth: number,
  ): Promise<void> {
    const maxDepth = request.mappingDepth === 'tier_2' ? 2 :
                     request.mappingDepth === 'tier_3' ? 3 : 5;

    if (currentDepth >= maxDepth) return;

    const currentTierNodes = nodes.filter(n => n.tier === `tier_${currentDepth}`);
    const nextTier = `tier_${currentDepth + 1}`;

    if (!request.targetTiers.includes(nextTier)) return;

    for (const currentNode of currentTierNodes) {
      const supplierLinks = await this.linkRepo.find({
        where: {
          targetNodeId: currentNode.node.id,
          organizationId: request.organizationId,
          status: LinkStatus.ACTIVE,
        },
        relations: ['sourceNode'],
      });

      for (const link of supplierLinks) {
        if (this.shouldIncludeNode(link.sourceNode, request)) {
          const existing = nodes.find(n => n.node.id === link.sourceNode.id);
          if (!existing) {
            const confidence = 0.95 * Math.pow(0.85, currentDepth); // Confidence decays with tier
            nodes.push({
              node: link.sourceNode,
              tier: nextTier,
              confidence,
              dataSource: 'inferred',
              pathFromFocal: [...currentNode.pathFromFocal, link.sourceNode.id],
            });
          }
        }
      }
    }

    // Recurse
    if (nodes.some(n => n.tier === nextTier)) {
      await this.mapDeeperTiers(nodes, focalCompany, request, currentDepth + 1);
    }
  }

  private shouldIncludeNode(node: SupplyChainNodeEntity, request: SupplierMappingRequest): boolean {
    if (request.productCategories?.length) {
      const nodeProducts = node.productsSupplied?.map(p => p.category) || [];
      if (!nodeProducts.some(p => request.productCategories!.includes(p))) return false;
    }

    if (request.regions?.length) {
      if (!node.location?.region || !request.regions.includes(node.location.region)) return false;
    }

    return true;
  }

  private async discoverLinks(
    focalCompany: SupplyChainNodeEntity,
    mappedNodes: SupplierMappingResult['mappedNodes'],
    request: SupplierMappingRequest,
  ): Promise<SupplierMappingResult['mappedLinks']> {
    const links: SupplierMappingResult['mappedLinks'] = [];
    const nodeIds = new Set(mappedNodes.map(n => n.node.id));
    nodeIds.add(focalCompany.id);

    // Find all links between mapped nodes
    const allLinks = await this.linkRepo.find({
      where: { organizationId: request.organizationId, status: LinkStatus.ACTIVE },
      relations: ['sourceNode', 'targetNode'],
    });

    for (const link of allLinks) {
      if (nodeIds.has(link.sourceNodeId) && nodeIds.has(link.targetNodeId)) {
        // Determine tier
        const sourceNode = mappedNodes.find(n => n.node.id === link.sourceNodeId);
        const targetNode = mappedNodes.find(n => n.node.id === link.targetNodeId);

        const sourceTier = sourceNode?.tier || (link.sourceNodeId === focalCompany.id ? 'tier_0' : 'unknown');
        const targetTier = targetNode?.tier || (link.targetNodeId === focalCompany.id ? 'tier_0' : 'unknown');

        links.push({
          link,
          tier: `${sourceTier} -> ${targetTier}`,
          confidence: (sourceNode?.confidence || 0.5) * (targetNode?.confidence || 0.5),
        });
      }
    }

    return links;
  }

  private calculateCoverage(
    mappedNodes: SupplierMappingResult['mappedNodes'],
    mappedLinks: SupplierMappingResult['mappedLinks'],
    request: SupplierMappingRequest,
  ): SupplierMappingResult['coverage'] {
    const tierCoverage: Record<string, { targeted: number; mapped: number }> = {};

    for (const tier of request.targetTiers) {
      const mapped = mappedNodes.filter(n => n.tier === tier).length;
      // In production, would have target counts from spend data
      tierCoverage[tier] = { targeted: mapped * 2, mapped }; // Estimate
    }

    // Product coverage
    const productCoverage: Record<string, number> = {};
    for (const node of mappedNodes) {
      for (const product of node.node.productsSupplied || []) {
        productCoverage[product.category] = (productCoverage[product.category] || 0) + product.annualVolume;
      }
    }

    // Region coverage
    const regionCoverage: Record<string, number> = {};
    for (const node of mappedNodes) {
      if (node.node.location?.region) {
        regionCoverage[node.node.location.region] = (regionCoverage[node.node.location.region] || 0) + 1;
      }
    }

    return {
      totalSuppliersTargeted: Object.values(tierCoverage).reduce((sum, t) => sum + t.targeted, 0),
      suppliersMapped: mappedNodes.length,
      tierCoverage,
      productCoverage,
      regionCoverage,
    };
  }

  private identifyGaps(
    mappedNodes: SupplierMappingResult['mappedNodes'],
    mappedLinks: SupplierMappingResult['mappedLinks'],
    request: SupplierMappingRequest,
    coverage: SupplierMappingResult['coverage'],
  ): SupplierMappingResult['gaps'] {
    const gaps: SupplierMappingResult['gaps'] = [];

    for (const [tier, cov] of Object.entries(coverage.tierCoverage)) {
      if (cov.mapped < cov.targeted * 0.8) { // Less than 80% coverage
        gaps.push({
          tier,
          missingCount: cov.targeted - cov.mapped,
          riskLevel: tier === 'tier_1' ? 'high' : tier === 'tier_2' ? 'medium' : 'low',
        });
      }
    }

    return gaps;
  }

  private generateRecommendations(
    gaps: SupplierMappingResult['gaps'],
    coverage: SupplierMappingResult['coverage'],
  ): string[] {
    const recommendations: string[] = [];

    const highRiskGaps = gaps.filter(g => g.riskLevel === 'high');
    if (highRiskGaps.length > 0) {
      recommendations.push(`Prioritize mapping ${highRiskGaps.length} high-risk tier gaps`);
    }

    if (coverage.suppliersMapped < coverage.totalSuppliersTargeted * 0.5) {
      recommendations.push('Overall mapping coverage below 50% - increase data collection efforts');
    }

    recommendations.push('Implement supplier portal for self-reported data');
    recommendations.push('Leverage third-party data providers for Tier 2+ visibility');
    recommendations.push('Establish data sharing agreements with strategic suppliers');

    return recommendations;
  }

  async getSupplierProfile(nodeId: string): Promise<SupplierProfile> {
    const node = await this.nodeRepo.findOne({ where: { id: nodeId } });
    if (!node) throw new NotFoundException('Supplier not found');

    // In production, this would aggregate data from multiple sources
    return {
      nodeId: node.id,
      basicInfo: {
        name: node.name,
        legalName: node.name,
        registrationNumber: '',
        taxId: '',
        website: '',
        headquarters: node.location?.address || '',
      },
      operations: {
        facilities: [],
        workforce: 0,
        shifts: 0,
        automationLevel: node.capabilities?.technologyLevel || 'unknown',
      },
      financials: {
        revenue: node.financials?.revenue || 0,
        currency: node.financials?.currency || 'USD',
        profitMargin: 0,
        creditRating: node.financials?.creditRating || 'unknown',
        paymentTerms: node.financials?.paymentTerms || '',
        bankingRelationships: [],
      },
      capabilities: {
        coreCompetencies: [],
        technologies: [],
        certifications: node.capabilities?.certifications || [],
        standards: node.capabilities?.standards || [],
        rAndDInvestment: 0,
      },
      quality: {
        defectRate: node.capabilities?.qualityMetrics?.defectRate || 0,
        onTimeDelivery: node.capabilities?.qualityMetrics?.onTimeDelivery || 0,
        customerComplaints: 0,
        auditHistory: [],
      },
      risk: {
        overallScore: node.riskScore,
        factors: (node.riskFactors || []).map((factor) => ({
          factor: factor.factor,
          score: ({ low: 20, medium: 45, high: 75, critical: 95 } as const)[factor.severity],
          trend: 'stable' as const,
        })),
        insuranceCoverage: 0,
        businessContinuityPlan: false,
      },
      esg: {
        carbonEmissions: node.capabilities?.sustainability?.carbonFootprint || 0,
        waterUsage: node.capabilities?.sustainability?.waterUsage || 0,
        wasteGeneration: 0,
        renewableEnergyPct: node.capabilities?.sustainability?.renewableEnergyPct || 0,
        laborPractices: '',
        diversityMetrics: {},
        governanceScore: 0,
      },
      relationships: {
        parentCompany: node.relationships?.parentCompany,
        subsidiaries: node.relationships?.subsidiaries || [],
        keyCustomers: [],
        keySuppliers: [],
        partnerships: node.relationships?.jointVentures || [],
      },
      dataQuality: {
        completeness: 0.7,
        freshness: 30,
        sourceReliability: 0.8,
        verificationStatus: 'partial',
      },
    };
  }

  async enrichSupplierData(nodeId: string, dataSources: string[]): Promise<SupplyChainNodeEntity> {
    const node = await this.nodeRepo.findOne({ where: { id: nodeId } });
    if (!node) throw new NotFoundException('Supplier not found');

    // In production, would call external APIs
    // For now, update data_sources
    const existingSources = node.dataSources || [];
    const sourceTypes: Record<string, SupplyChainNodeEntity['dataSources'][number]['type']> = {
      erp: 'api',
      edi: 'edi',
      portal: 'portal',
      survey: 'manual',
      public: 'api',
      third_party: 'api',
      blockchain: 'blockchain',
    };
    const updatedSources = new Map(existingSources.map((source) => [source.source, source]));
    for (const source of dataSources) {
      updatedSources.set(source, {
        source,
        type: sourceTypes[source] ?? 'api',
        frequency: 'daily',
        lastUpdate: new Date().toISOString(),
        reliability: 0.8,
      });
    }

    node.dataSources = [...updatedSources.values()];
    node.assessedAt = new Date();

    return this.nodeRepo.save(node);
  }
}
