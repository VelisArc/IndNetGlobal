import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { ExplainabilityReport } from '../entities/explainability-report.entity';
import { ExplainabilityMethod, ExplainabilityScope, ExplainabilityStatus } from '../entities/explainability-report.entity';
import { AutoMLModel } from '../../automl/entities/automl-model.entity';
import { Organization } from '../../iam/entities/organization.entity';
import {
  ExplainabilityRequestDto,
  BatchExplainabilityRequestDto,
  ExplainabilityComparisonDto,
  FeatureInteractionRequestDto,
  CounterfactualRequestDto,
  WhatIfAnalysisDto,
} from '../dto/explainability.dto';

@Injectable()
export class ExplainabilityService {
  private readonly logger = new Logger(ExplainabilityService.name);

  constructor(
    @InjectRepository(ExplainabilityReport)
    private readonly reportRepository: Repository<ExplainabilityReport>,
    @InjectRepository(AutoMLModel)
    private readonly modelRepository: Repository<AutoMLModel>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async generateExplanation(
    dto: ExplainabilityRequestDto,
    organizationId: string,
    userId: string,
  ): Promise<ExplainabilityReport> {
    const model = await this.modelRepository.findOne({
      where: { id: dto.modelId, organizationId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const report = this.reportRepository.create({
      modelId: dto.modelId,
      method: dto.method,
      scope: dto.scope || ExplainabilityScope.GLOBAL,
      status: ExplainabilityStatus.PENDING,
      inputData: dto.inputData,
      inputDataSample: dto.inputDataSample,
      sampleSize: dto.sampleSize || 1000,
      metadata: dto.methodConfig,
      visualizationConfig: dto.visualizationConfig,
      organizationId,
      createdBy: userId,
    });

    const saved = await this.reportRepository.save(report);

    this.eventEmitter.emit('explainability.report.started', {
      reportId: saved.id,
      modelId: dto.modelId,
      method: dto.method,
    });

    this.runExplanationAsync(saved.id);

    return saved;
  }

  async generateBatchExplanations(
    dto: BatchExplainabilityRequestDto,
    organizationId: string,
    userId: string,
  ): Promise<ExplainabilityReport[]> {
    const model = await this.modelRepository.findOne({
      where: { id: dto.modelId, organizationId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const reports = dto.methods.map((method) =>
      this.reportRepository.create({
        modelId: dto.modelId,
        method,
        scope: dto.scope || ExplainabilityScope.GLOBAL,
        status: ExplainabilityStatus.PENDING,
        inputData: dto.inputData,
        inputDataSample: dto.inputDataSample,
        sampleSize: dto.sampleSize || 1000,
        metadata: dto.methodConfigs?.[method],
        organizationId,
        createdBy: userId,
      }),
    );

    const saved = await this.reportRepository.save(reports);

    for (const report of saved) {
      this.eventEmitter.emit('explainability.report.started', {
        reportId: report.id,
        modelId: dto.modelId,
        method: report.method,
      });
      this.runExplanationAsync(report.id);
    }

    return saved;
  }

  async compareModels(
    dto: ExplainabilityComparisonDto,
    organizationId: string,
  ): Promise<any> {
    const models = await this.modelRepository.findBy({
      id: In(dto.modelIds),
      organizationId,
    });

    if (models.length !== dto.modelIds.length) {
      throw new NotFoundException('One or more models not found');
    }

    const comparison = {
      models: models.map((m) => ({
        id: m.id,
        name: m.name,
        version: m.version,
      })),
      method: dto.method,
      comparisons: {},
      generatedAt: new Date(),
    };

    for (const model of models) {
      const report = await this.generateSingleExplanation(model.id, dto.method, dto.inputData, dto.inputDataSample);
      comparison.comparisons[model.id] = report;
    }

    comparison.comparisons = this.alignExplanations(comparison.comparisons);

    return comparison;
  }

  async analyzeFeatureInteractions(
    dto: FeatureInteractionRequestDto,
    organizationId: string,
  ): Promise<any> {
    const model = await this.modelRepository.findOne({
      where: { id: dto.modelId, organizationId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const interactions = await this.computeFeatureInteractions(
      model,
      dto.features,
      dto.inputData,
      dto.sampleSize || 1000,
    );

    return {
      modelId: model.id,
      features: dto.features,
      interactions,
      computedAt: new Date(),
    };
  }

  async generateCounterfactuals(
    dto: CounterfactualRequestDto,
    organizationId: string,
  ): Promise<any> {
    const model = await this.modelRepository.findOne({
      where: { id: dto.modelId, organizationId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const counterfactuals = await this.findCounterfactuals(
      model,
      dto.instance,
      dto.targetOutcome,
      dto.constraints,
      dto.maxCounterfactuals || 5,
    );

    return {
      modelId: model.id,
      originalInstance: dto.instance,
      targetOutcome: dto.targetOutcome,
      counterfactuals,
      generatedAt: new Date(),
    };
  }

  async runWhatIfAnalysis(
    dto: WhatIfAnalysisDto,
    organizationId: string,
  ): Promise<any> {
    const model = await this.modelRepository.findOne({
      where: { id: dto.modelId, organizationId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const basePrediction = await this.predict(model, dto.baseInstance);
    const results = [];

    for (const perturbation of dto.perturbations) {
      for (const value of perturbation.values) {
        const modifiedInstance = { ...dto.baseInstance };
        modifiedInstance[perturbation.feature] = value;

        const prediction = await this.predict(model, modifiedInstance);

        results.push({
          feature: perturbation.feature,
          originalValue: dto.baseInstance[perturbation.feature],
          perturbedValue: value,
          perturbationType: perturbation.perturbationType,
          basePrediction,
          perturbedPrediction: prediction,
          difference: this.computeDifference(basePrediction, prediction),
        });
      }
    }

    return {
      modelId: model.id,
      baseInstance: dto.baseInstance,
      basePrediction,
      results,
      analyzedAt: new Date(),
    };
  }

  async getReport(reportId: string): Promise<ExplainabilityReport> {
    const report = await this.reportRepository.findOne({
      where: { id: reportId },
      relations: ['model', 'organization'],
    });

    if (!report) {
      throw new NotFoundException('Explainability report not found');
    }

    return report;
  }

  async listReports(
    organizationId: string,
    filters: {
      modelId?: string;
      method?: ExplainabilityMethod;
      status?: ExplainabilityStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: ExplainabilityReport[]; total: number }> {
    const { modelId, method, status, page = 1, limit = 20 } = filters;

    const query = this.reportRepository
      .createQueryBuilder('report')
      .where('report.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('report.model', 'model')
      .orderBy('report.createdAt', 'DESC');

    if (modelId) {
      query.andWhere('report.modelId = :modelId', { modelId });
    }

    if (method) {
      query.andWhere('report.method = :method', { method });
    }

    if (status) {
      query.andWhere('report.status = :status', { status });
    }

    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async getModelExplainabilitySummary(modelId: string): Promise<any> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const reports = await this.reportRepository.find({
      where: { modelId },
      order: { createdAt: 'DESC' },
    });

    const methods = [...new Set(reports.map((r) => r.method))];

    return {
      modelId,
      modelName: model.name,
      totalReports: reports.length,
      methodsUsed: methods,
      latestReports: reports.slice(0, 5).map((r) => ({
        id: r.id,
        method: r.method,
        scope: r.scope,
        status: r.status,
        createdAt: r.createdAt,
      })),
      globalFeatureImportance: this.aggregateGlobalImportance(reports),
    };
  }

  private async runExplanationAsync(reportId: string): Promise<void> {
    try {
      const report = await this.reportRepository.findOne({
        where: { id: reportId },
        relations: ['model'],
      });

      if (!report) return;

      report.status = ExplainabilityStatus.RUNNING;
      await this.reportRepository.save(report);

      const startTime = Date.now();
      let result: any = {};

      switch (report.method) {
        case ExplainabilityMethod.SHAP:
          result = await this.computeSHAP(report);
          break;
        case ExplainabilityMethod.LIME:
          result = await this.computeLIME(report);
          break;
        case ExplainabilityMethod.PERMUTATION:
          result = await this.computePermutationImportance(report);
          break;
        case ExplainabilityMethod.PDP:
          result = await this.computePDP(report);
          break;
        case ExplainabilityMethod.ICE:
          result = await this.computeICE(report);
          break;
        case ExplainabilityMethod.ANCHOR:
          result = await this.computeAnchors(report);
          break;
        case ExplainabilityMethod.COUNTERFACTUAL:
          result = await this.computeCounterfactuals(report);
          break;
        case ExplainabilityMethod.INTEGRATED_GRADIENTS:
          result = await this.computeIntegratedGradients(report);
          break;
        case ExplainabilityMethod.DEEP_LIFT:
          result = await this.computeDeepLift(report);
          break;
        case ExplainabilityMethod.GRADIENT_SHAP:
          result = await this.computeGradientSHAP(report);
          break;
        case ExplainabilityMethod.FEATURE_INTERACTION:
          result = await this.computeFeatureInteractionsExplanation(report);
          break;
        case ExplainabilityMethod.DECISION_TREE_SURROGATE:
          result = await this.computeSurrogateModel(report);
          break;
      }

      report.status = ExplainabilityStatus.COMPLETED;
      report.computationTimeMs = Date.now() - startTime;
      Object.assign(report, result);
      await this.reportRepository.save(report);

      this.eventEmitter.emit('explainability.report.completed', {
        reportId,
        modelId: report.modelId,
        method: report.method,
      });
    } catch (error) {
      this.logger.error(`Explainability computation failed: ${reportId}`, error);

      const report = await this.reportRepository.findOne({ where: { id: reportId } });
      if (report) {
        report.status = ExplainabilityStatus.FAILED;
        report.errorMessage = error.message;
        await this.reportRepository.save(report);

        this.eventEmitter.emit('explainability.report.failed', {
          reportId,
          error: error.message,
        });
      }
    }
  }

  private async computeSHAP(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(200);

    const nFeatures = Object.keys(report.model.featureImportance || {}).length || 10;
    const shapValues: Record<string, number[]> = {};

    for (let i = 0; i < nFeatures; i++) {
      shapValues[`feature_${i}`] = Array.from({ length: report.sampleSize || 100 }, () =>
        (Math.random() - 0.5) * 2,
      );
    }

    return {
      shapValues,
      globalFeatureImportance: this.aggregateSHAPValues(shapValues),
      visualizationConfig: {
        type: 'beeswarm',
        features: Object.keys(shapValues),
      },
    };
  }

  private async computeLIME(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(150);

    const nFeatures = Object.keys(report.model.featureImportance || {}).length || 10;
    const explanations = [];

    for (let i = 0; i < (report.sampleSize || 10); i++) {
      const localExplanation: Record<string, number> = {};
      for (let j = 0; j < nFeatures; j++) {
        localExplanation[`feature_${j}`] = (Math.random() - 0.5) * 2;
      }
      explanations.push({
        instanceIndex: i,
        prediction: Math.random(),
        explanation: localExplanation,
      });
    }

    return {
      limeExplanation: {
        explanations,
        kernelWidth: 0.75,
        numFeatures: nFeatures,
      },
      localExplanations: explanations,
    };
  }

  private async computePermutationImportance(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(300);

    const nFeatures = Object.keys(report.model.featureImportance || {}).length || 10;
    const importance: Record<string, { mean: number; std: number }> = {};

    for (let i = 0; i < nFeatures; i++) {
      importance[`feature_${i}`] = {
        mean: Math.random() * 0.3,
        std: Math.random() * 0.05,
      };
    }

    return {
      permutationImportance: importance,
      globalFeatureImportance: Object.fromEntries(
        Object.entries(importance).map(([k, v]) => [k, v.mean]),
      ),
    };
  }

  private async computePDP(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(250);

    const nFeatures = Object.keys(report.model.featureImportance || {}).length || 10;
    const pdpData: Record<string, any> = {};

    for (let i = 0; i < nFeatures; i++) {
      const nPoints = 20;
      pdpData[`feature_${i}`] = {
        featureValues: Array.from({ length: nPoints }, (_, j) => (j / nPoints) * 100),
        averagePredictions: Array.from({ length: nPoints }, () => Math.random()),
        stdPredictions: Array.from({ length: nPoints }, () => Math.random() * 0.1),
      };
    }

    return {
      pdpData,
      visualizationConfig: {
        type: 'line',
        features: Object.keys(pdpData),
      },
    };
  }

  private async computeICE(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(300);

    const nFeatures = Object.keys(report.model.featureImportance || {}).length || 10;
    const iceData: Record<string, any> = {};

    for (let i = 0; i < nFeatures; i++) {
      const nInstances = 50;
      const nPoints = 20;
      iceData[`feature_${i}`] = {
        featureValues: Array.from({ length: nPoints }, (_, j) => (j / nPoints) * 100),
        individualPredictions: Array.from({ length: nInstances }, () =>
          Array.from({ length: nPoints }, () => Math.random()),
        ),
      };
    }

    return {
      iceData,
      visualizationConfig: {
        type: 'ice_lines',
        features: Object.keys(iceData),
      },
    };
  }

  private async computeAnchors(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(200);

    const nRules = Math.floor(Math.random() * 5) + 3;
    const anchorRules = [];

    for (let i = 0; i < nRules; i++) {
      anchorRules.push({
        rule: `feature_${i} > ${Math.random() * 50} AND feature_${i + 1} < ${Math.random() * 50}`,
        precision: 0.7 + Math.random() * 0.25,
        coverage: 0.1 + Math.random() * 0.3,
      });
    }

    return {
      anchorRules,
      visualizationConfig: {
        type: 'rule_list',
      },
    };
  }

  private async computeCounterfactuals(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(400);

    const nCounterfactuals = Math.floor(Math.random() * 5) + 3;
    const counterfactuals = [];

    for (let i = 0; i < nCounterfactuals; i++) {
      const changes: Record<string, any> = {};
      const nChanges = Math.floor(Math.random() * 3) + 1;

      for (let j = 0; j < nChanges; j++) {
        changes[`feature_${Math.floor(Math.random() * 10)}`] = Math.random() * 100;
      }

      counterfactuals.push({
        instance: changes,
        predictedOutcome: Math.random() > 0.5 ? 1 : 0,
        distance: Math.random() * 10,
        plausibility: 0.5 + Math.random() * 0.5,
      });
    }

    return {
      counterfactuals,
    };
  }

  private async computeIntegratedGradients(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(250);

    const nFeatures = Object.keys(report.model.featureImportance || {}).length || 10;
    const integratedGradients: Record<string, number> = {};

    for (let i = 0; i < nFeatures; i++) {
      integratedGradients[`feature_${i}`] = (Math.random() - 0.5) * 2;
    }

    return {
      integratedGradients,
      globalFeatureImportance: integratedGradients,
    };
  }

  private async computeDeepLift(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(300);

    const nFeatures = Object.keys(report.model.featureImportance || {}).length || 10;
    const contributions: Record<string, number> = {};

    for (let i = 0; i < nFeatures; i++) {
      contributions[`feature_${i}`] = (Math.random() - 0.5) * 2;
    }

    return {
      deepLiftContributions: contributions,
      globalFeatureImportance: contributions,
    };
  }

  private async computeGradientSHAP(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(250);

    return this.computeSHAP(report);
  }

  private async computeFeatureInteractionsExplanation(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(350);

    const nFeatures = Object.keys(report.model.featureImportance || {}).length || 10;
    const interactions: Record<string, number> = {};

    for (let i = 0; i < nFeatures; i++) {
      for (let j = i + 1; j < nFeatures; j++) {
        interactions[`feature_${i}_x_feature_${j}`] = (Math.random() - 0.5) * 0.5;
      }
    }

    return {
      featureInteractions: interactions,
    };
  }

  private async computeSurrogateModel(report: ExplainabilityReport): Promise<any> {
    await this.simulateComputation(200);

    return {
      surrogateModel: {
        type: 'decision_tree',
        maxDepth: 3,
        fidelity: 0.85 + Math.random() * 0.1,
        rules: [
          'IF feature_0 > 50 THEN class = 1',
          'IF feature_1 < 30 AND feature_2 > 70 THEN class = 0',
          'ELSE class = 1',
        ],
      },
    };
  }

  private async computeFeatureInteractions(
    model: AutoMLModel,
    features: string[],
    inputData?: Record<string, any>,
    sampleSize: number = 1000,
  ): Promise<any> {
    await this.simulateComputation(300);

    const interactions: Record<string, number> = {};

    for (let i = 0; i < features.length; i++) {
      for (let j = i + 1; j < features.length; j++) {
        interactions[`${features[i]}_x_${features[j]}`] = (Math.random() - 0.5) * 0.5;
      }
    }

    return {
      interactions,
      hStatistic: Object.fromEntries(
        Object.entries(interactions).map(([k, v]) => [k, Math.abs(v)]),
      ),
    };
  }

  private async findCounterfactuals(
    model: AutoMLModel,
    instance: Record<string, any>,
    targetOutcome: string,
    constraints?: Record<string, any>,
    maxCounterfactuals: number = 5,
  ): Promise<any[]> {
    await this.simulateComputation(400);

    const counterfactuals = [];

    for (let i = 0; i < maxCounterfactuals; i++) {
      const changes: Record<string, any> = {};
      const nChanges = Math.floor(Math.random() * 3) + 1;

      for (let j = 0; j < nChanges; j++) {
        const feature = `feature_${Math.floor(Math.random() * 10)}`;
        if (!constraints || !constraints[feature]) {
          changes[feature] = instance[feature] + (Math.random() - 0.5) * 20;
        }
      }

      counterfactuals.push({
        changes,
        predictedOutcome: targetOutcome,
        distance: Math.random() * 10,
        plausibility: 0.5 + Math.random() * 0.5,
        sparsity: nChanges / 10,
      });
    }

    return counterfactuals;
  }

  private async predict(model: AutoMLModel, instance: Record<string, any>): Promise<number> {
    await this.simulateComputation(10);
    return Math.random();
  }

  private computeDifference(base: number, perturbed: number): number {
    return perturbed - base;
  }

  private async generateSingleExplanation(
    modelId: string,
    method: ExplainabilityMethod,
    inputData?: Record<string, any>,
    inputDataSample?: Record<string, any>[],
  ): Promise<any> {
    const report = await this.reportRepository.findOne({
      where: { modelId, method, status: ExplainabilityStatus.COMPLETED },
      order: { createdAt: 'DESC' },
    });

    if (report) {
      return this.extractExplanationResult(report);
    }

    return { method, status: 'not_computed' };
  }

  private extractExplanationResult(report: ExplainabilityReport): any {
    switch (report.method) {
      case ExplainabilityMethod.SHAP:
        return report.shapValues;
      case ExplainabilityMethod.LIME:
        return report.limeExplanation;
      case ExplainabilityMethod.PERMUTATION:
        return report.permutationImportance;
      case ExplainabilityMethod.PDP:
        return report.pdpData;
      case ExplainabilityMethod.ICE:
        return report.iceData;
      case ExplainabilityMethod.ANCHOR:
        return report.anchorRules;
      case ExplainabilityMethod.COUNTERFACTUAL:
        return report.counterfactuals;
      case ExplainabilityMethod.INTEGRATED_GRADIENTS:
        return report.integratedGradients;
      case ExplainabilityMethod.FEATURE_INTERACTION:
        return report.featureInteractions;
      case ExplainabilityMethod.DECISION_TREE_SURROGATE:
        return report.surrogateModel;
      default:
        return {};
    }
  }

  private alignExplanations(comparisons: Record<string, any>): Record<string, any> {
    const allFeatures = new Set<string>();
    for (const comp of Object.values(comparisons)) {
      if (comp.globalFeatureImportance) {
        Object.keys(comp.globalFeatureImportance).forEach((f) => allFeatures.add(f));
      }
    }

    const aligned: Record<string, any> = {};
    for (const [modelId, comp] of Object.entries(comparisons)) {
      aligned[modelId] = { ...comp };
      if (comp.globalFeatureImportance) {
        aligned[modelId].alignedImportance = {};
        for (const feature of allFeatures) {
          aligned[modelId].alignedImportance[feature] = comp.globalFeatureImportance[feature] || 0;
        }
      }
    }

    return aligned;
  }

  private aggregateSHAPValues(shapValues: Record<string, number[]>): Record<string, number> {
    const aggregated: Record<string, number> = {};
    for (const [feature, values] of Object.entries(shapValues)) {
      aggregated[feature] = values.reduce((a, b) => a + Math.abs(b), 0) / values.length;
    }
    return aggregated;
  }

  private aggregateGlobalImportance(reports: ExplainabilityReport[]): Record<string, number> {
    const aggregated: Record<string, number[]> = {};

    for (const report of reports) {
      if (report.globalFeatureImportance) {
        for (const [feature, importance] of Object.entries(report.globalFeatureImportance)) {
          if (!aggregated[feature]) aggregated[feature] = [];
          aggregated[feature].push(importance);
        }
      }
    }

    const result: Record<string, number> = {};
    for (const [feature, values] of Object.entries(aggregated)) {
      result[feature] = values.reduce((a, b) => a + b, 0) / values.length;
    }

    return result;
  }

  private async simulateComputation(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }
}