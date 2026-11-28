import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { DiscoveryService } from './services/discovery.service';
import { ConformanceService } from './services/conformance.service';
import { EnhancementService } from './services/enhancement.service';
import { VariantAnalysisService } from './services/variant-analysis.service';
import { PerformanceAnalysisService } from './services/performance-analysis.service';
import { RootCauseAnalysisService } from './services/root-cause-analysis.service';
import { AutomationDiscoveryService } from './services/automation-discovery.service';

@Injectable()
export class ProcessMiningService {
  private readonly logger = new Logger(ProcessMiningService.name);

  constructor(
    private readonly discoveryService: DiscoveryService,
    private readonly conformanceService: ConformanceService,
    private readonly enhancementService: EnhancementService,
    private readonly variantAnalysisService: VariantAnalysisService,
    private readonly performanceAnalysisService: PerformanceAnalysisService,
    private readonly rootCauseAnalysisService: RootCauseAnalysisService,
    private readonly automationDiscoveryService: AutomationDiscoveryService,
  ) {}

  // ============================================================
  // Discovery Delegation
  // ============================================================

  async discoverProcess(input: any) {
    return this.discoveryService.discoverProcess(input);
  }

  async listEventLogSources() {
    return this.discoveryService.listEventLogSources();
  }

  async getModel(organizationId: string, modelId: string) {
    return this.discoveryService.getModel(organizationId, modelId);
  }

  async listModels(organizationId: string, filters: any) {
    return this.discoveryService.listModels(organizationId, filters);
  }

  async getVariants(modelId: string) {
    return this.discoveryService.getVariants(modelId);
  }

  async getInstances(modelId: string, filters: any) {
    return this.discoveryService.getInstances(modelId, filters);
  }

  async reDiscover(organizationId: string, modelId: string) {
    return this.discoveryService.reDiscover(organizationId, modelId);
  }

  async publishModel(organizationId: string, modelId: string, userId: string) {
    return this.discoveryService.publishModel(organizationId, modelId, userId);
  }

  async archiveModel(organizationId: string, modelId: string, userId: string) {
    return this.discoveryService.archiveModel(organizationId, modelId, userId);
  }

  // ============================================================
  // Conformance Delegation
  // ============================================================

  async checkConformance(modelId: string, instanceId: string) {
    return this.conformanceService.checkConformance(modelId, instanceId);
  }

  async checkConformanceBatch(modelId: string, instanceIds: string[]) {
    return this.conformanceService.checkConformanceBatch(modelId, instanceIds);
  }

  async checkAllActiveInstances(modelId: string) {
    return this.conformanceService.checkAllActiveInstances(modelId);
  }

  async updateConformanceConfig(modelId: string, config: any) {
    return this.conformanceService.updateConformanceConfig(modelId, config);
  }

  async getConformanceConfig(modelId: string) {
    return this.conformanceService.getConformanceConfig(modelId);
  }

  async getConformanceReport(modelId: string, timeRange?: any) {
    return this.conformanceService.getConformanceReport(modelId, timeRange);
  }

  // ============================================================
  // Enhancement Delegation
  // ============================================================

  async generateImprovementPlan(modelId: string) {
    return this.enhancementService.generateImprovementPlan(modelId);
  }

  async runAnalytics(modelId: string, type: any, configuration: any, createdBy: string) {
    return this.enhancementService.runAnalytics(modelId, type, configuration, createdBy);
  }

  async getAnalytics(modelId: string, analyticsId: string) {
    return this.enhancementService.getAnalytics(modelId, analyticsId);
  }

  async listAnalytics(modelId: string, filters: any) {
    return this.enhancementService.listAnalytics(modelId, filters);
  }

  // ============================================================
  // Variant Analysis Delegation
  // ============================================================

  async compareVariants(modelId: string, variantIds: string[]) {
    return this.variantAnalysisService.compareVariants(modelId, variantIds);
  }

  async analyzeVariantEvolution(modelId: string, variantId: string, period: any) {
    return this.variantAnalysisService.analyzeVariantEvolution(modelId, variantId, period);
  }

  async getHappyPath(modelId: string) {
    return this.variantAnalysisService.getHappyPath(modelId);
  }

  async getVariantStatistics(modelId: string) {
    return this.variantAnalysisService.getVariantStatistics(modelId);
  }

  // ============================================================
  // Performance Analysis Delegation
  // ============================================================

  async analyzePerformance(modelId: string, timeRange?: any) {
    return this.performanceAnalysisService.analyzePerformance(modelId, timeRange);
  }

  async analyzeBottlenecks(modelId: string, timeRange?: any) {
    return this.performanceAnalysisService.analyzeBottlenecks(modelId, timeRange);
  }

  // ============================================================
  // Root Cause Analysis Delegation
  // ============================================================

  async analyzeRootCause(modelId: string, issue: any) {
    return this.rootCauseAnalysisService.analyzeRootCause(modelId, issue);
  }

  async performFiveWhys(problem: string, answers: string[]) {
    return this.rootCauseAnalysisService.performFiveWhys(problem, answers);
  }

  // ============================================================
  // Automation Discovery Delegation
  // ============================================================

  async discoverAutomationOpportunities(modelId: string) {
    return this.automationDiscoveryService.discoverAutomationOpportunities(modelId);
  }

  // ============================================================
  // Health Check
  // ============================================================

  async healthCheck() {
    return {
      status: 'ok',
      module: 'process-mining',
      timestamp: new Date().toISOString(),
      services: {
        discovery: 'available',
        conformance: 'available',
        enhancement: 'available',
        variant_analysis: 'available',
        performance_analysis: 'available',
        root_cause_analysis: 'available',
        automation_discovery: 'available',
      },
    };
  }
}
