import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  DataSource,
  In,
} from 'typeorm';

import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import {
  ModelEvaluation,
  EvaluationType,
  EvaluationStatus,
  EvaluationMetric,
  EvaluationRequest,
  EvaluationResult,
} from '../entities/model-evaluation.entity';
import { DocumentService } from '../../document/document.service';
import { LLMService } from './llm.service';
import { EmbeddingService } from './embedding.service';
import { MessageRole } from '../entities/llm-conversation.entity';

interface EvaluationDataset {
  samples: Array<{
    id: string;
    input: string;
    expected: string;
    metadata?: Record<string, any>;
  }>;
}

interface EvaluatorClient {
  evaluate(sample: EvaluationDataset['samples'][0], config: any): Promise<{
    predicted: string;
    scores: Record<string, number>;
    latency_ms: number;
    tokens: { prompt: number; completion: number };
    cost_usd: number;
  }>;
}

interface ModelPrediction {
  text: string;
  cost_usd: number;
}

@Injectable()
export class ModelEvaluationService {
  private readonly logger = new Logger(ModelEvaluationService.name);
  private evaluators: Map<string, EvaluatorClient> = new Map();
  private metricCalculators: Map<EvaluationMetric, (expected: string, predicted: string) => number> = new Map();

  constructor(
    @InjectRepository(ModelEvaluation)
    private readonly evaluationRepo: Repository<ModelEvaluation>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
    private readonly documentService: DocumentService,
    private readonly llmService: LLMService,
    private readonly embeddingService: EmbeddingService,
  ) {
    this.initializeMetricCalculators();
    this.initializeEvaluators();
  }

  private initializeMetricCalculators() {
    // Exact match
    this.metricCalculators.set(EvaluationMetric.ACCURACY, (expected, predicted) => {
      return expected.trim().toLowerCase() === predicted.trim().toLowerCase() ? 1 : 0;
    });

    // F1 Score (token-level)
    this.metricCalculators.set(EvaluationMetric.F1_SCORE, (expected, predicted) => {
      const expectedTokens = expected.toLowerCase().split(/\s+/);
      const predictedTokens = predicted.toLowerCase().split(/\s+/);
      const expectedSet = new Set(expectedTokens);
      const predictedSet = new Set(predictedTokens);

      let tp = 0;
      for (const token of predictedSet) {
        if (expectedSet.has(token)) tp++;
      }

      const precision = predictedSet.size > 0 ? tp / predictedSet.size : 0;
      const recall = expectedSet.size > 0 ? tp / expectedSet.size : 0;

      if (precision + recall === 0) return 0;
      return 2 * (precision * recall) / (precision + recall);
    });

    // BLEU Score (simplified)
    this.metricCalculators.set(EvaluationMetric.BLEU, (expected, predicted) => {
      return this.calculateBLEU(expected, predicted);
    });

    // ROUGE Score (simplified)
    this.metricCalculators.set(EvaluationMetric.ROUGE, (expected, predicted) => {
      return this.calculateROUGE(expected, predicted);
    });

    // Semantic and judge-based metrics require a configured evaluator and are not
    // represented by a fixed placeholder score.
  }

  private calculateBLEU(expected: string, predicted: string): number {
    // Simplified BLEU-1 (unigram precision)
    const expectedTokens = expected.toLowerCase().split(/\s+/);
    const predictedTokens = predicted.toLowerCase().split(/\s+/);

    const expectedCounts = new Map<string, number>();
    for (const token of expectedTokens) {
      expectedCounts.set(token, (expectedCounts.get(token) || 0) + 1);
    }

    let matches = 0;
    for (const token of predictedTokens) {
      const count = expectedCounts.get(token) || 0;
      if (count > 0) {
        matches++;
        expectedCounts.set(token, count - 1);
      }
    }

    return predictedTokens.length > 0 ? matches / predictedTokens.length : 0;
  }

  private calculateROUGE(expected: string, predicted: string): number {
    // Simplified ROUGE-L (LCS-based)
    const expectedTokens = expected.toLowerCase().split(/\s+/);
    const predictedTokens = predicted.toLowerCase().split(/\s+/);

    // LCS length
    const dp = Array(expectedTokens.length + 1).fill(null).map(() => Array(predictedTokens.length + 1).fill(0));
    for (let i = 1; i <= expectedTokens.length; i++) {
      for (let j = 1; j <= predictedTokens.length; j++) {
        if (expectedTokens[i - 1] === predictedTokens[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
      }
    }
    const lcsLength = dp[expectedTokens.length][predictedTokens.length];

    const precision = predictedTokens.length > 0 ? lcsLength / predictedTokens.length : 0;
    const recall = expectedTokens.length > 0 ? lcsLength / expectedTokens.length : 0;

    if (precision + recall === 0) return 0;
    return 2 * (precision * recall) / (precision + recall);
  }

  private initializeEvaluators() {
    const llmService = this.llmService;
    const metricCalculators = this.metricCalculators;

    // LLM-as-a-Judge Evaluator
    this.evaluators.set('llm_judge', {
      async evaluate(sample, config) {
        const prompt = `Evaluate the following response:

**Question/Input:** ${sample.input}
**Expected Answer:** ${sample.expected}
**Model Response:** ${sample.metadata?.predicted || ''}

**Evaluation Criteria:**
${config.criteria?.map((c: string) => `- ${c}`).join('\n') || '- Accuracy\n- Relevance\n- Completeness'}

Rate each requested metric from 0 to 1. Return one JSON object whose keys exactly match these metric names: ${(config.metrics || []).join(', ')}. Do not include prose.`;

        const startedAt = Date.now();
        const response = await llmService.completeStateless({
          organization_id: config.organization_id,
          user_id: config.user_id,
          messages: [
            { role: MessageRole.SYSTEM, content: 'You are an expert evaluator. Rate the model response against the expected answer.' },
            { role: MessageRole.USER, content: prompt },
          ],
          provider: config.judge_provider || config.provider || 'openai',
          model: config.model || 'gpt-4o-mini',
          temperature: 0,
          max_tokens: 500,
        });

        const parsedScores = JSON.parse(response.message.content || '{}');
        const scores: Record<string, number> = {};
        for (const metric of config.metrics || []) {
          const rawScore = Number(parsedScores[metric]);
          if (!Number.isFinite(rawScore) || rawScore < 0 || rawScore > 1) {
            throw new ServiceUnavailableException(`LLM judge returned an invalid score for ${metric}`);
          }
          scores[metric] = rawScore;
        }
        return {
          predicted: sample.metadata?.predicted || '',
          scores,
          latency_ms: Date.now() - startedAt,
          tokens: { prompt: response.usage?.prompt_tokens || 0, completion: response.usage?.completion_tokens || 0 },
          cost_usd: response.usage?.estimated_cost_usd || 0,
        };
      },
    });

    // Code-based Evaluator (for exact match, F1, etc.)
    this.evaluators.set('code', {
      async evaluate(sample, config) {
        const scores: Record<string, number> = {};

        for (const metric of config.metrics || []) {
          const calculator = metricCalculators.get(metric as EvaluationMetric);
          if (!calculator) throw new ServiceUnavailableException(`Metric '${metric}' requires a configured evaluator`);
          scores[metric] = await calculator(sample.expected, sample.metadata?.predicted || '');
        }

        return {
          predicted: sample.metadata?.predicted || '',
          scores,
          latency_ms: 0,
          tokens: { prompt: 0, completion: 0 },
          cost_usd: 0,
        };
      },
    });
  }

  private getEvaluator(name: string): EvaluatorClient {
    const evaluator = this.evaluators.get(name);
    if (!evaluator) {
      throw new ServiceUnavailableException(`Evaluator '${name}' not available`);
    }
    return evaluator;
  }

  async createEvaluation(
    organizationId: string,
    createdBy: string,
    request: EvaluationRequest,
  ): Promise<ModelEvaluation> {
    if (!request || typeof request.name !== 'string' || !request.name.trim() ||
        typeof request.model_id !== 'string' || !request.model_id.trim() ||
        !request.dataset?.file_id || !Array.isArray(request.metrics) || request.metrics.length === 0) {
      throw new BadRequestException('Evaluation name, model, dataset file, and at least one metric are required');
    }
    if (request.metrics.some(metric => !metric.name ||
        (metric.threshold !== undefined && (!Number.isFinite(metric.threshold) || metric.threshold < 0 || metric.threshold > 1)) ||
        (metric.weight !== undefined && (!Number.isFinite(metric.weight) || metric.weight < 0))) ||
        request.metrics.every(metric => metric.weight === 0)) {
      throw new BadRequestException('Metrics must have valid names, thresholds from 0 to 1, and non-negative weights');
    }
    const evaluatorName = request.evaluator_config?.evaluator || 'code';
    this.getEvaluator(evaluatorName);
    if (evaluatorName === 'code') {
      const unsupportedMetrics = request.metrics
        .map(metric => metric.name)
        .filter(metric => !this.metricCalculators.has(metric as EvaluationMetric));
      if (unsupportedMetrics.length) {
        throw new ServiceUnavailableException(`No code evaluator is configured for metrics: ${unsupportedMetrics.join(', ')}`);
      }
    }

    // Validate dataset
    const datasetDoc = await this.documentService.getDocumentById(organizationId, request.dataset.file_id);
    if (!datasetDoc) {
      throw new NotFoundException('Dataset file not found');
    }

    const dataset = await this.parseDataset(organizationId, datasetDoc.id, request.dataset.format, request.dataset.metadata);

    const evaluation = this.evaluationRepo.create({
      organization_id: organizationId,
      created_by: createdBy,
      name: request.name,
      description: request.description,
      type: request.type,
      status: EvaluationStatus.PENDING,
      model_id: request.model_id,
      fine_tune_id: request.fine_tune_id,
      agent_id: request.agent_id,
      baseline_model_id: request.baseline_model_id,
      comparison_model_id: request.comparison_model_id,
      dataset: {
        ...request.dataset,
        num_samples: dataset.samples.length,
      },
      metrics: request.metrics,
      evaluator_config: request.evaluator_config || {},
    });

    const saved = await this.evaluationRepo.save(evaluation);

    // Start evaluation asynchronously
    this.runEvaluation(saved.id, dataset, request.evaluator_config || {}).catch(err => {
      this.logger.error(`Evaluation ${saved.id} failed: ${err.message}`);
    });

    return saved;
  }

  private async parseDataset(
    organizationId: string,
    documentId: string,
    format: string,
    metadata?: Record<string, any>,
  ): Promise<EvaluationDataset> {
    if (!['csv', 'jsonl'].includes(String(format).toLowerCase())) {
      throw new ServiceUnavailableException(`Dataset format '${format}' is not supported; use CSV or JSONL`);
    }
    const content = await this.documentService.getDocumentContent(organizationId, documentId);
    if (content.byteLength > 50 * 1024 * 1024) {
      throw new BadRequestException('Evaluation datasets must be 50 MB or smaller');
    }
    const text = content.toString('utf8').replace(/^\uFEFF/, '');
    let rows: Record<string, any>[];
    if (String(format).toLowerCase() === 'jsonl') {
      const trimmed = text.trim();
      let parsed: any;
      try {
        parsed = trimmed.startsWith('[')
          ? JSON.parse(trimmed)
          : trimmed.split(/\r?\n/).filter(line => line.trim()).map((line, index) => {
            try { return JSON.parse(line); }
            catch { throw new BadRequestException(`Invalid JSONL at line ${index + 1}`); }
          });
      } catch (error) {
        if (error instanceof BadRequestException) throw error;
        throw new BadRequestException('Dataset is not valid JSONL');
      }
      if (!Array.isArray(parsed)) throw new BadRequestException('JSONL dataset must contain JSON objects');
      rows = parsed;
    } else {
      const parsedRows = this.parseCsvRows(text);
      if (parsedRows.length < 2) throw new BadRequestException('CSV dataset must contain a header and at least one sample');
      const headers = parsedRows[0].map(header => header.trim());
      if (headers.some(header => !header)) throw new BadRequestException('CSV dataset contains an empty column name');
      rows = parsedRows.slice(1).filter(row => row.some(value => value.trim())).map(values =>
        Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])),
      );
    }

    const inputColumn = metadata?.input_column;
    const expectedColumn = metadata?.expected_column;
    const samples = rows.map((row, index) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new BadRequestException(`Dataset sample ${index + 1} must be an object`);
      }
      const input = row[inputColumn] ?? row.input ?? row.prompt ?? row.question ?? row.instruction;
      const expected = row[expectedColumn] ?? row.expected ?? row.expected_output ?? row.output ?? row.answer ?? row.response;
      if ((typeof input !== 'string' && typeof input !== 'number') || String(input).trim() === '' ||
          (typeof expected !== 'string' && typeof expected !== 'number') || String(expected).trim() === '') {
        throw new BadRequestException(`Dataset sample ${index + 1} must provide input/prompt and expected/answer values`);
      }
      const { id, sample_id, ...sampleMetadata } = row;
      return {
        id: String(id ?? sample_id ?? index + 1),
        input: String(input),
        expected: String(expected),
        metadata: sampleMetadata,
      };
    });
    if (!samples.length) throw new BadRequestException('Evaluation dataset contains no samples');
    if (samples.length > 10000) throw new BadRequestException('Evaluation datasets may contain at most 10,000 samples');
    return { samples };
  }

  private parseCsvRows(content: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let quoted = false;
    for (let index = 0; index < content.length; index++) {
      const character = content[index];
      if (quoted) {
        if (character === '"' && content[index + 1] === '"') {
          field += '"';
          index++;
        } else if (character === '"') {
          quoted = false;
        } else {
          field += character;
        }
      } else if (character === '"' && field.length === 0) {
        quoted = true;
      } else if (character === ',') {
        row.push(field);
        field = '';
      } else if (character === '\n' || character === '\r') {
        if (character === '\r' && content[index + 1] === '\n') index++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += character;
      }
    }
    if (quoted) throw new BadRequestException('CSV dataset contains an unterminated quoted field');
    if (field.length || row.length) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  private async runEvaluation(
    evaluationId: string,
    dataset: EvaluationDataset,
    evaluatorConfig: any,
  ): Promise<void> {
    const evaluation = await this.evaluationRepo.findOne({ where: { id: evaluationId } });
    if (!evaluation) return;

    try {
      const startedAt = new Date();
      const started = await this.evaluationRepo.update(
        { id: evaluationId, status: EvaluationStatus.PENDING },
        { status: EvaluationStatus.RUNNING, started_at: startedAt },
      );
      if (!started.affected) return;

      const config = evaluatorConfig || {};
      const evaluatorName = config.evaluator || 'code';
      const evaluator = this.getEvaluator(evaluatorName);

      const metricScores: Record<string, number[]> = {};
      const perSampleScores: any[] = [];
      let processed = 0;
      let failed = 0;
      let totalCost = 0;

      for (const sample of dataset.samples) {
        try {
          const prediction = await this.getModelPrediction(
            evaluation.model_id,
            sample.input,
            {
              ...config,
              organization_id: evaluation.organization_id,
              user_id: evaluation.created_by,
            },
          );

          sample.metadata = { ...sample.metadata, predicted: prediction.text };

          // Evaluate
          const result = await evaluator.evaluate(sample, {
            ...config,
            organization_id: evaluation.organization_id,
            user_id: evaluation.created_by,
            metrics: evaluation.metrics.map(m => m.name),
            criteria: config.criteria,
          });

          // Collect scores
          const requestedMetrics = evaluation.metrics.map(metric => metric.name);
          if (requestedMetrics.some(metric => !Object.prototype.hasOwnProperty.call(result.scores, metric))) {
            throw new ServiceUnavailableException('Evaluator did not return scores for all requested metrics');
          }
          if (Object.keys(result.scores).some(metric => !requestedMetrics.includes(metric))) {
            throw new ServiceUnavailableException('Evaluator returned scores for unrequested metrics');
          }
          for (const [metric, score] of Object.entries(result.scores)) {
            if (!Number.isFinite(score) || score < 0 || score > 1) {
              throw new ServiceUnavailableException(`Evaluator returned an invalid score for ${metric}`);
            }
          }
          for (const [metric, score] of Object.entries(result.scores)) {
            if (!metricScores[metric]) metricScores[metric] = [];
            metricScores[metric].push(score);
          }

          const passed = Object.entries(result.scores).every(([name, score]) => {
            const metric = evaluation.metrics.find(candidate => candidate.name === name);
            if (!metric) return false;
            const threshold = metric.threshold ?? 0.7;
            return metric.higher_is_better === false ? score <= threshold : score >= threshold;
          });

          perSampleScores.push({
            sample_id: sample.id,
            input: sample.input,
            expected: sample.expected,
            predicted: result.predicted,
            scores: result.scores,
            passed,
          });

          totalCost +=
            (Number.isFinite(prediction.cost_usd) && prediction.cost_usd >= 0 ? prediction.cost_usd : 0) +
            (Number.isFinite(result.cost_usd) && result.cost_usd >= 0 ? result.cost_usd : 0);
          processed++;
        } catch (error) {
          this.logger.error(`Failed to evaluate sample ${sample.id}: ${error.message}`);
          failed++;
        }

        const progress = await this.evaluationRepo.update(
          { id: evaluationId, status: EvaluationStatus.RUNNING },
          { processed_samples: processed, failed_samples: failed },
        );
        if (!progress.affected) return;
      }

      // Compute final results
      const metricScoresFinal: Record<string, number> = {};
      for (const [metric, scores] of Object.entries(metricScores)) {
        const validScores = scores.filter(s => !isNaN(s));
        metricScoresFinal[metric] = validScores.length > 0
          ? validScores.reduce((a, b) => a + b, 0) / validScores.length
          : 0;
      }

      if (processed === 0 || Object.keys(metricScoresFinal).length === 0) {
        throw new ServiceUnavailableException('Evaluation produced no valid predictions or metric scores');
      }

      const weightedScores = Object.entries(metricScoresFinal).map(([name, score]) => ({
        score,
        weight: evaluation.metrics.find(metric => metric.name === name)?.weight ?? 1,
      }));
      const weightTotal = weightedScores.reduce((sum, metric) => sum + metric.weight, 0);
      const overallScore = weightedScores.reduce((sum, metric) => sum + metric.score * metric.weight, 0) / weightTotal;

      // Statistics
      const allScores = Object.values(metricScoresFinal);
      const sortedScores = allScores.sort((a, b) => a - b);

      const results = {
        overall_score: overallScore,
        metric_scores: metricScoresFinal,
        per_sample_scores: perSampleScores,
        statistics: {
          mean: overallScore,
          median: sortedScores[Math.floor(sortedScores.length / 2)] || 0,
          std: Math.sqrt(sortedScores.reduce((sum, s) => sum + Math.pow(s - overallScore, 2), 0) / sortedScores.length) || 0,
          min: sortedScores[0] || 0,
          max: sortedScores[sortedScores.length - 1] || 0,
          percentile_25: sortedScores[Math.floor(sortedScores.length * 0.25)] || 0,
          percentile_75: sortedScores[Math.floor(sortedScores.length * 0.75)] || 0,
          percentile_90: sortedScores[Math.floor(sortedScores.length * 0.9)] || 0,
          percentile_95: sortedScores[Math.floor(sortedScores.length * 0.95)] || 0,
        },
      };

      await this.evaluationRepo.update(
        { id: evaluationId, status: EvaluationStatus.RUNNING },
        {
          results,
          total_samples: dataset.samples.length,
          processed_samples: processed,
          failed_samples: failed,
          status: EvaluationStatus.COMPLETED,
          completed_at: new Date(),
          actual_cost_usd: totalCost,
        },
      );
    } catch (error) {
      await this.evaluationRepo.update(
        { id: evaluationId, status: EvaluationStatus.RUNNING },
        {
          status: EvaluationStatus.FAILED,
          error_message: error instanceof Error ? error.message : String(error),
          completed_at: new Date(),
        },
      );
    }
  }

  private async getModelPrediction(
    modelId: string,
    input: string,
    config: any,
  ): Promise<ModelPrediction> {
    if (!modelId) throw new ServiceUnavailableException('A model ID is required to run an evaluation');
    const response = await this.llmService.completeStateless({
      organization_id: config.organization_id,
      user_id: config.user_id,
      messages: [{ role: MessageRole.USER, content: input }],
      provider: config.provider || 'openai',
      model: modelId as any,
      temperature: Number.isFinite(config.temperature)
        ? Math.min(2, Math.max(0, config.temperature))
        : 0,
      max_tokens: Number.isFinite(config.max_tokens)
        ? Math.min(4096, Math.max(1, Math.floor(config.max_tokens)))
        : 1000,
    });
    const prediction = response.message?.content;
    if (typeof prediction !== 'string') throw new ServiceUnavailableException('Model provider returned no text prediction');
    return {
      text: prediction,
      cost_usd: Number(response.usage?.estimated_cost_usd) || 0,
    };
  }

  async getEvaluation(organizationId: string, evaluationId: string): Promise<ModelEvaluation> {
    const evaluation = await this.evaluationRepo.findOne({
      where: { id: evaluationId, organization_id: organizationId },
    });
    if (!evaluation) throw new NotFoundException('Evaluation not found');
    return evaluation;
  }

  async listEvaluations(
    organizationId: string,
    options: { type?: EvaluationType; status?: EvaluationStatus; page?: number; limit?: number } = {},
  ): Promise<{ items: ModelEvaluation[]; total: number }> {
    const page = options.page ?? 1;
    const limit = options.limit ?? 20;
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 500) {
      throw new BadRequestException('page must be >= 1 and limit must be between 1 and 500');
    }
    const qb = this.evaluationRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId: organizationId });

    if (options.type) qb.andWhere('e.type = :type', { type: options.type });
    if (options.status) qb.andWhere('e.status = :status', { status: options.status });

    qb.orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async cancelEvaluation(organizationId: string, evaluationId: string): Promise<ModelEvaluation> {
    const evaluation = await this.getEvaluation(organizationId, evaluationId);

    if (![EvaluationStatus.PENDING, EvaluationStatus.RUNNING].includes(evaluation.status)) {
      throw new BadRequestException(`Cannot cancel evaluation in status: ${evaluation.status}`);
    }

    const cancelled = await this.evaluationRepo.update(
      { id: evaluationId, organization_id: organizationId, status: In([EvaluationStatus.PENDING, EvaluationStatus.RUNNING]) },
      { status: EvaluationStatus.CANCELLED, completed_at: new Date() },
    );
    if (!cancelled.affected) throw new BadRequestException('Evaluation status changed before cancellation completed');
    return this.getEvaluation(organizationId, evaluationId);
  }

  async getEvaluationResult(organizationId: string, evaluationId: string): Promise<EvaluationResult> {
    const evaluation = await this.getEvaluation(organizationId, evaluationId);

    if (evaluation.status !== EvaluationStatus.COMPLETED) {
      throw new BadRequestException(`Evaluation not completed (status: ${evaluation.status})`);
    }

    const metricScores = evaluation.results?.metric_scores || {};
    const passed = evaluation.metrics.length > 0 && evaluation.metrics.every((metric) => {
      const score = metricScores[metric.name];
      if (!Number.isFinite(score)) return false;
      const threshold = metric.threshold ?? 0.7;
      return metric.higher_is_better === false ? score <= threshold : score >= threshold;
    });

    return {
      evaluation,
      summary: {
        status: evaluation.status,
        overall_score: evaluation.results?.overall_score || 0,
        metric_scores: metricScores,
        passed,
        recommendations: this.generateRecommendations(evaluation),
      },
    };
  }

  private generateRecommendations(evaluation: ModelEvaluation): string[] {
    const recommendations: string[] = [];
    const metrics = evaluation.results?.metric_scores || {};

    for (const [metric, score] of Object.entries(metrics)) {
      const metricConfig = evaluation.metrics.find(m => m.name === metric);
      const threshold = metricConfig?.threshold ?? 0.7;
      const missed = metricConfig?.higher_is_better === false ? score > threshold : score < threshold;

      if (missed) {
        const comparison = metricConfig?.higher_is_better === false ? '>' : '<';
        recommendations.push(`Improve ${metric}: current ${(score * 100).toFixed(1)}% ${comparison} threshold ${(threshold * 100).toFixed(1)}%`);
      }
    }

    if (recommendations.length === 0) {
      recommendations.push('All metrics meet thresholds. Consider evaluating on more challenging datasets.');
    }

    return recommendations;
  }

  async compareEvaluations(
    organizationId: string,
    evaluationIds: string[],
  ): Promise<{
    evaluations: ModelEvaluation[];
    comparison: Record<string, { overall_score: number; metric_scores: Record<string, number> }>;
    winner: string;
  }> {
    const evaluations = await this.evaluationRepo.find({
      where: { id: In(evaluationIds), organization_id: organizationId },
    });

    const comparison: Record<string, { overall_score: number; metric_scores: Record<string, number> }> = {};
    let bestScore = -1;
    let winner = '';

    for (const evaluation of evaluations) {
      if (evaluation.results) {
        comparison[evaluation.id] = {
          overall_score: evaluation.results.overall_score,
          metric_scores: evaluation.results.metric_scores,
        };
        if (evaluation.results.overall_score > bestScore) {
          bestScore = evaluation.results.overall_score;
          winner = evaluation.id;
        }
      }
    }

    return { evaluations, comparison, winner };
  }

  async getEvaluationStats(organizationId: string): Promise<{
    total: number;
    by_type: Record<string, number>;
    by_status: Record<string, number>;
    avg_score: number;
    total_cost_usd: number;
  }> {
    const evaluations = await this.evaluationRepo.find({
      where: { organization_id: organizationId },
    });

    const stats = {
      total: evaluations.length,
      by_type: {} as Record<string, number>,
      by_status: {} as Record<string, number>,
      avg_score: 0,
      total_cost_usd: 0,
    };

    let scoreSum = 0;
    let scoreCount = 0;

    for (const e of evaluations) {
      stats.by_type[e.type] = (stats.by_type[e.type] || 0) + 1;
      stats.by_status[e.status] = (stats.by_status[e.status] || 0) + 1;
      stats.total_cost_usd += Number(e.actual_cost_usd || e.estimated_cost_usd);

      if (e.results?.overall_score) {
        scoreSum += e.results.overall_score;
        scoreCount++;
      }
    }

    stats.avg_score = scoreCount > 0 ? Math.round((scoreSum / scoreCount) * 10000) / 10000 : 0;
    stats.total_cost_usd = Math.round(stats.total_cost_usd * 10000) / 10000;

    return stats;
  }
}
