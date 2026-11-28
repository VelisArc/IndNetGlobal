import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { NetworkAnalysisService } from './services/network-analysis.service';
import { RiskPropagationService } from './services/risk-propagation.service';
import { SupplierMappingService } from './services/supplier-mapping.service';
import { ScenarioModelingService } from './services/scenario-modeling.service';

@Injectable()
export class MultiTierVisibilityService {
  private readonly logger = new Logger(MultiTierVisibilityService.name);

  constructor(
    private readonly networkAnalysis: NetworkAnalysisService,
    private readonly riskPropagation: RiskPropagationService,
    private readonly supplierMapping: SupplierMappingService,
    private readonly scenarioModeling: ScenarioModelingService,
  ) {}

  // ============================================================
  // Network Analysis Delegation
  // ============================================================

  async analyzeNetwork(organizationId: string) {
    return this.networkAnalysis.analyzeNetwork(organizationId);
  }

  async calculateNodeCentrality(organizationId: string) {
    return this.networkAnalysis.calculateNodeCentrality(organizationId);
  }

  async findCriticalPaths(organizationId: string, sourceNodeId: string, targetNodeId: string, maxPaths?: number) {
    return this.networkAnalysis.findCriticalPaths(organizationId, sourceNodeId, targetNodeId, maxPaths);
  }

  async detectCommunities(organizationId: string) {
    return this.networkAnalysis.detectCommunities(organizationId);
  }

  async identifySinglePointsOfFailure(organizationId: string) {
    return this.networkAnalysis.identifySinglePointsOfFailure(organizationId);
  }

  // ============================================================
  // Risk Propagation Delegation
  // ============================================================

  async simulateRiskPropagation(input: any) {
    return this.riskPropagation.simulateRiskPropagation(input);
  }

  async getPropagation(organizationId: string, propagationId: string) {
    return this.riskPropagation.getPropagation(organizationId, propagationId);
  }

  async listPropagations(organizationId: string, filters: any) {
    return this.riskPropagation.listPropagations(organizationId, filters);
  }

  async getPropagationResult(propagationId: string) {
    return this.riskPropagation.getPropagationResult(propagationId);
  }

  // ============================================================
  // Supplier Mapping Delegation
  // ============================================================

  async createMapping(request: any) {
    return this.supplierMapping.createMapping(request);
  }

  async getSupplierProfile(nodeId: string) {
    return this.supplierMapping.getSupplierProfile(nodeId);
  }

  async enrichSupplierData(nodeId: string, dataSources: string[]) {
    return this.supplierMapping.enrichSupplierData(nodeId, dataSources);
  }

  // ============================================================
  // Scenario Modeling Delegation
  // ============================================================

  async createScenario(organizationId: string, definition: any, createdBy: string) {
    return this.scenarioModeling.createScenario(organizationId, definition, createdBy);
  }

  async runScenario(organizationId: string, scenarioId: string, definition: any) {
    return this.scenarioModeling.runScenario(organizationId, scenarioId, definition);
  }

  async compareScenarios(organizationId: string, scenarioIds: string[], definitions: any[]) {
    return this.scenarioModeling.compareScenarios(organizationId, scenarioIds, definitions);
  }

  async optimizeScenario(organizationId: string, definition: any, objective: any, constraints: any) {
    return this.scenarioModeling.optimizeScenario(organizationId, definition, objective, constraints);
  }

  // ============================================================
  // Health Check
  // ============================================================

  async healthCheck() {
    return {
      status: 'ok',
      module: 'multi-tier-visibility',
      timestamp: new Date().toISOString(),
      services: {
        network_analysis: 'available',
        risk_propagation: 'available',
        supplier_mapping: 'available',
        scenario_modeling: 'available',
      },
    };
  }
}