import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import {
  Attribution,
  AttributionType,
  AttributionModel,
  AttributionStatus,
  AttributionRequest,
  AttributionResult,
} from '../entities/attribution.entity';

interface AttributionCalculator {
  calculate(touchpoints: Attribution['touchpoints'], config: Record<string, any>): Promise<Array<{
    touchpoint_id: string;
    weight: number;
    attributed_value: number;
    confidence: number;
  }>>;
}

@Injectable()
export class AttributionService {
  private readonly logger = new Logger(AttributionService.name);
  private calculators: Map<string, AttributionCalculator> = new Map();

  constructor(
    @InjectRepository(Attribution)
    private readonly attributionRepo: Repository<Attribution>,
    @InjectDataSource() private readonly ds: DataSource,
  ) {
    this.initializeCalculators();
  }

  private initializeCalculators() {
    const calculators = this.calculators;
    // First Touch
    this.calculators.set('first_touch', {
      async calculate(touchpoints) {
        if (touchpoints.length === 0) return [];
        const sorted = [...touchpoints].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        const first = sorted[0];
        return [{
          touchpoint_id: first.id,
          weight: 1.0,
          attributed_value: 1.0,
          confidence: 0.8,
        }];
      },
    });

    // Last Touch
    this.calculators.set('last_touch', {
      async calculate(touchpoints) {
        if (touchpoints.length === 0) return [];
        const sorted = [...touchpoints].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        const last = sorted[sorted.length - 1];
        return [{
          touchpoint_id: last.id,
          weight: 1.0,
          attributed_value: 1.0,
          confidence: 0.8,
        }];
      },
    });

    // Linear
    this.calculators.set('linear', {
      async calculate(touchpoints) {
        if (touchpoints.length === 0) return [];
        const weight = 1.0 / touchpoints.length;
        return touchpoints.map(tp => ({
          touchpoint_id: tp.id,
          weight,
          attributed_value: weight,
          confidence: 0.7,
        }));
      },
    });

    // Time Decay
    this.calculators.set('time_decay', {
      async calculate(touchpoints, config) {
        if (touchpoints.length === 0) return [];
        const configuredHalfLife = Number(config.half_life_days);
        const halfLife = Number.isFinite(configuredHalfLife) && configuredHalfLife > 0 ? configuredHalfLife : 7;
        const now = new Date();

        const weights = touchpoints.map(tp => {
          const daysAgo = Math.max(0, (now.getTime() - new Date(tp.timestamp).getTime()) / (1000 * 60 * 60 * 24));
          return Math.pow(0.5, daysAgo / halfLife);
        });

        const totalWeight = weights.reduce((a, b) => a + b, 0);

        return touchpoints.map((tp, i) => ({
          touchpoint_id: tp.id,
          weight: totalWeight > 0 ? weights[i] / totalWeight : 0,
          attributed_value: totalWeight > 0 ? weights[i] / totalWeight : 0,
          confidence: 0.75,
        }));
      },
    });

    // Position Based (U-shaped: 40-20-40)
    this.calculators.set('position_based', {
      async calculate(touchpoints, config) {
        if (touchpoints.length === 0) return [];
        const sorted = [...touchpoints].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        const firstWeight = config.first_weight || 0.4;
        const lastWeight = config.last_weight || 0.4;
        const middleWeight = config.middle_weight || 0.2;

        if (sorted.length === 1) {
          return [{ touchpoint_id: sorted[0].id, weight: 1.0, attributed_value: 1.0, confidence: 0.8 }];
        }

        if (sorted.length === 2) {
          return [
            { touchpoint_id: sorted[0].id, weight: 0.5, attributed_value: 0.5, confidence: 0.75 },
            { touchpoint_id: sorted[1].id, weight: 0.5, attributed_value: 0.5, confidence: 0.75 },
          ];
        }

        const middleCount = sorted.length - 2;
        const middleEach = middleCount > 0 ? middleWeight / middleCount : 0;

        return sorted.map((tp, i) => {
          let weight: number;
          if (i === 0) weight = firstWeight;
          else if (i === sorted.length - 1) weight = lastWeight;
          else weight = middleEach;

          return {
            touchpoint_id: tp.id,
            weight,
            attributed_value: weight,
            confidence: 0.75,
          };
        });
      },
    });

    // W-Shaped (30-30-30-10 for first, lead creation, opportunity, last)
    this.calculators.set('w_shaped', {
      async calculate(touchpoints, config) {
        if (touchpoints.length === 0) return [];
        const sorted = [...touchpoints].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

        // Identify key milestones
        const first = sorted[0];
        const last = sorted[sorted.length - 1];
        const leadCreation = sorted.find(tp => tp.type === 'lead_created' || tp.type === 'form_submit') || sorted[1];
        const opportunity = sorted.find(tp => tp.type === 'opportunity_created' || tp.type === 'demo') || sorted[Math.floor(sorted.length / 2)];

        const weights = {
          first: config.first_weight || 0.3,
          lead: config.lead_weight || 0.3,
          opportunity: config.opportunity_weight || 0.3,
          last: config.last_weight || 0.1,
        };

        const results: Array<{ touchpoint_id: string; weight: number; attributed_value: number; confidence: number }> = [];

        const addWeight = (tp: any, weight: number) => {
          results.push({
            touchpoint_id: tp.id,
            weight,
            attributed_value: weight,
            confidence: 0.8,
          });
        };

        addWeight(first, weights.first);
        if (leadCreation.id !== first.id) addWeight(leadCreation, weights.lead);
        if (opportunity.id !== leadCreation.id && opportunity.id !== last.id) addWeight(opportunity, weights.opportunity);
        if (last.id !== first.id && last.id !== leadCreation.id && last.id !== opportunity.id) addWeight(last, weights.last);

        // Distribute remaining to other touchpoints
        const usedIds = new Set(results.map(r => r.touchpoint_id));
        const remaining = sorted.filter(tp => !usedIds.has(tp.id));
        const remainingWeight = 1 - results.reduce((sum, r) => sum + r.weight, 0);
        const eachRemaining = remaining.length > 0 ? remainingWeight / remaining.length : 0;

        for (const tp of remaining) {
          results.push({
            touchpoint_id: tp.id,
            weight: eachRemaining,
            attributed_value: eachRemaining,
            confidence: 0.6,
          });
        }

        return results;
      },
    });

    // Markov Chain (simplified)
    this.calculators.set('markov_chain', {
      async calculate(touchpoints) {
        // Build transition matrix
        const channels = [...new Set(touchpoints.map(tp => tp.channel))];
        const channelIndex = new Map(channels.map((c, i) => [c, i]));
        const n = channels.length + 1; // +1 for conversion
        const conversionIdx = n - 1;

        const transitions = Array.from({ length: n }, () => new Array(n).fill(0));

        // Sort by timestamp
        const sorted = [...touchpoints].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

        for (let i = 0; i < sorted.length; i++) {
          const from = channelIndex.get(sorted[i].channel)!;
          if (i === sorted.length - 1) {
            transitions[from][conversionIdx]++;
          } else {
            const to = channelIndex.get(sorted[i + 1].channel)!;
            transitions[from][to]++;
          }
        }

        // Normalize rows
        for (let i = 0; i < n; i++) {
          const rowSum = transitions[i].reduce((a, b) => a + b, 0);
          if (rowSum > 0) {
            for (let j = 0; j < n; j++) {
              transitions[i][j] /= rowSum;
            }
          }
        }

        // Removal effect for each channel
        const removalEffects: Record<string, number> = {};

        // Base conversion probability (simplified)
        const baseConversion = 0.1; // Would compute from actual chains

        for (const channel of channels) {
          const idx = channelIndex.get(channel)!;
          // Remove channel and compute new conversion prob
          // Simplified: assume proportional reduction
          const channelFreq = touchpoints.filter(tp => tp.channel === channel).length / touchpoints.length;
          removalEffects[channel] = channelFreq * baseConversion;
        }

        const totalRemoval = Object.values(removalEffects).reduce((a, b) => a + b, 0);

        return touchpoints.map(tp => ({
          touchpoint_id: tp.id,
          weight: totalRemoval > 0 ? removalEffects[tp.channel] / totalRemoval : 0,
          attributed_value: totalRemoval > 0 ? removalEffects[tp.channel] / totalRemoval : 0,
          confidence: 0.7,
        }));
      },
    });

    // Shapley Value (simplified - using sampling)
    this.calculators.set('shapley', {
      async calculate(touchpoints) {
        if (touchpoints.length === 0) return [];
        const channels = [...new Set(touchpoints.map(tp => tp.channel))];
        const n = channels.length;

        // For each channel, compute marginal contribution
        const shapleyValues: Record<string, number> = {};

        for (const channel of channels) {
          let marginalSum = 0;
          let count = 0;

          // Sample subsets
          const numSamples = Math.min(100, Math.pow(2, n - 1));
          for (let s = 0; s < numSamples; s++) {
            const subset = channels.filter(c => c !== channel && Math.random() > 0.5);
            const withChannel = [...subset, channel];

            // Simplified conversion function
            const value = (set: string[]) => set.length / n; // Proxy: more channels = higher conversion

            const marginal = value(withChannel) - value(subset);
            marginalSum += marginal;
            count++;
          }

          shapleyValues[channel] = count > 0 ? marginalSum / count : 0;
        }

        const totalShapley = Object.values(shapleyValues).reduce((a, b) => a + b, 0);

        return touchpoints.map(tp => ({
          touchpoint_id: tp.id,
          weight: totalShapley > 0 ? shapleyValues[tp.channel] / totalShapley : 0,
          attributed_value: totalShapley > 0 ? shapleyValues[tp.channel] / totalShapley : 0,
          confidence: 0.85,
        }));
      },
    });

    // Data Driven (ML-based - simplified)
    this.calculators.set('data_driven', {
      async calculate(touchpoints, config) {
        // In production, use trained ML model
        // For now, use a weighted combination of models
        const models = ['linear', 'time_decay', 'position_based', 'markov_chain'];
        const weights = config.model_weights || { linear: 0.25, time_decay: 0.25, position_based: 0.25, markov_chain: 0.25 };

        const allResults: Map<string, number> = new Map();

        for (const model of models) {
          const calculator = calculators.get(model);
          if (calculator) {
            const results = await calculator.calculate(touchpoints, config);
            const modelWeight = weights[model] || 0;
            for (const r of results) {
              allResults.set(r.touchpoint_id, (allResults.get(r.touchpoint_id) || 0) + r.weight * modelWeight);
            }
          }
        }

        return touchpoints.map(tp => ({
          touchpoint_id: tp.id,
          weight: allResults.get(tp.id) || 0,
          attributed_value: allResults.get(tp.id) || 0,
          confidence: 0.9,
        }));
      },
    });

    const positionBased = this.calculators.get(AttributionModel.POSITION_BASED);
    if (positionBased) this.calculators.set(AttributionModel.U_SHAPED, positionBased);

    this.calculators.set(AttributionModel.CUSTOM, {
      async calculate(touchpoints, config) {
        const configured = config.touchpoint_weights as Record<string, number> | undefined;
        if (!configured || touchpoints.length === 0) return [];
        const rawWeights = touchpoints.map(tp => {
          const value = configured[tp.id] ?? configured[tp.channel] ?? 0;
          return Number.isFinite(value) && value > 0 ? value : 0;
        });
        const total = rawWeights.reduce((sum, value) => sum + value, 0);
        return touchpoints.map((tp, index) => {
          const weight = total > 0 ? rawWeights[index] / total : 0;
          return { touchpoint_id: tp.id, weight, attributed_value: weight, confidence: total > 0 ? 0.5 : 0 };
        });
      },
    });
  }

  private getCalculator(model: AttributionModel): AttributionCalculator {
    const calculator = this.calculators.get(model);
    if (!calculator) {
      throw new BadRequestException(`Attribution model '${model}' not supported`);
    }
    return calculator;
  }

  async createAttribution(request: AttributionRequest): Promise<Attribution> {
    const attribution = this.attributionRepo.create({
      id: randomUUID(),
      organizationId: request.organization_id,
      createdBy: request.created_by,
      name: request.name,
      description: request.description,
      type: request.type,
      model: request.model,
      modelConfig: request.model_config || {},
      entityType: request.entity_type,
      entityId: request.entity_id,
      startDate: new Date(request.start_date),
      endDate: new Date(request.end_date),
      lookbackWindow: request.lookback_window,
      conversionWindow: request.conversion_window,
      customWeights: request.custom_weights,
      touchpoints: request.touchpoints,
      status: AttributionStatus.PENDING,
    });

    const saved = await this.attributionRepo.save(attribution);

    // Compute attribution asynchronously
    this.computeAttribution(saved.id).catch(err => {
      this.logger.error(`Attribution ${saved.id} computation failed: ${err.message}`);
    });

    return saved;
  }

  private async computeAttribution(attributionId: string): Promise<void> {
    const attribution = await this.attributionRepo.findOne({ where: { id: attributionId } });
    if (!attribution) return;

    try {
      const startTime = Date.now();
      attribution.status = AttributionStatus.COMPUTING;
      await this.attributionRepo.save(attribution);

      const calculator = this.getCalculator(attribution.model);
      const results = await calculator.calculate(attribution.touchpoints, attribution.modelConfig || {});

      // Calculate attributed values (assuming entity has a total value)
      const totalValue = attribution.touchpoints
        .filter(tp => tp.type === 'conversion' || tp.touchpoint_type === 'conversion')
        .reduce((total, tp) => total + (typeof tp.value === 'number' && Number.isFinite(tp.value) ? tp.value : 0), 0);

      const enrichedResults = results.map(r => ({
        ...r,
        attributed_value: r.attributed_value * totalValue,
      }));

      // Channel summary
      const channelSummary = this.computeChannelSummary(enrichedResults, attribution.touchpoints);

      // Campaign summary
      const campaignSummary = this.computeCampaignSummary(enrichedResults, attribution.touchpoints);

      // Model comparison
      const modelComparison = await this.computeModelComparison(attribution.touchpoints, attribution.modelConfig || {});

      // Path analysis
      const pathAnalysis = this.analyzePaths(attribution.touchpoints);

      attribution.results = enrichedResults;
      attribution.channelSummary = channelSummary;
      attribution.campaignSummary = campaignSummary;
      attribution.modelComparison = modelComparison;
      attribution.pathAnalysis = pathAnalysis;
      attribution.status = AttributionStatus.COMPLETED;
      attribution.computedAt = new Date();
      attribution.computationTimeMs = Date.now() - startTime;

      await this.attributionRepo.save(attribution);
    } catch (error) {
      attribution.status = AttributionStatus.FAILED;
      attribution.errorMessage = error instanceof Error ? error.message : String(error);
      await this.attributionRepo.save(attribution);
    }
  }

  private computeChannelSummary(
    results: Array<{ touchpoint_id: string; weight: number; attributed_value: number }>,
    touchpoints: Attribution['touchpoints'],
  ): Attribution['channelSummary'] {
    const channelMap = new Map<string, { count: number; weight: number; value: number }>();

    for (const tp of touchpoints) {
      const result = results.find(r => r.touchpoint_id === tp.id);
      if (result) {
        const existing = channelMap.get(tp.channel) || { count: 0, weight: 0, value: 0 };
        existing.count++;
        existing.weight += result.weight;
        existing.value += result.attributed_value;
        channelMap.set(tp.channel, existing);
      }
    }

    return Array.from(channelMap.entries()).map(([channel, data]) => ({
      channel,
      touchpoint_count: data.count,
      total_weight: data.weight,
      total_attributed_value: data.value,
      avg_weight: data.count > 0 ? data.weight / data.count : 0,
    }));
  }

  private computeCampaignSummary(
    results: Array<{ touchpoint_id: string; weight: number; attributed_value: number }>,
    touchpoints: Attribution['touchpoints'],
  ): Attribution['campaignSummary'] {
    const campaignMap = new Map<string, { count: number; weight: number; value: number; cost: number; name: string }>();

    for (const tp of touchpoints) {
      if (!tp.campaign_id) continue;
      const result = results.find(r => r.touchpoint_id === tp.id);
      if (result) {
        const existing = campaignMap.get(tp.campaign_id) || { count: 0, weight: 0, value: 0, cost: 0, name: tp.campaign_name || '' };
        existing.count++;
        existing.weight += result.weight;
        existing.value += result.attributed_value;
        existing.cost += typeof tp.campaign_cost === 'number' && Number.isFinite(tp.campaign_cost) ? tp.campaign_cost : 0;
        existing.name = tp.campaign_name || existing.name;
        campaignMap.set(tp.campaign_id, existing);
      }
    }

    return Array.from(campaignMap.entries()).map(([campaign_id, data]) => ({
      campaign_id,
      campaign_name: data.name,
      touchpoint_count: data.count,
      total_weight: data.weight,
      total_attributed_value: data.value,
      roi: data.cost > 0 ? (data.value - data.cost) / data.cost : 0,
    }));
  }

  private async computeModelComparison(
    touchpoints: Attribution['touchpoints'],
    config: Record<string, any>,
  ): Promise<Attribution['modelComparison']> {
    const models = [
      AttributionModel.FIRST_TOUCH,
      AttributionModel.LAST_TOUCH,
      AttributionModel.LINEAR,
      AttributionModel.TIME_DECAY,
      AttributionModel.POSITION_BASED,
      AttributionModel.MARKOV_CHAIN,
    ];

    const comparison: Attribution['modelComparison'] = {};

    for (const model of models) {
      try {
        const calculator = this.getCalculator(model);
        const results = await calculator.calculate(touchpoints, config);

        const channelWeights: Record<string, number> = {};
        for (const r of results) {
          const tp = touchpoints.find(t => t.id === r.touchpoint_id);
          if (tp) {
            channelWeights[tp.channel] = (channelWeights[tp.channel] || 0) + r.weight;
          }
        }

        comparison[model] = {
          overall_attribution: results.reduce((sum, r) => sum + r.weight, 0),
          channel_weights: channelWeights,
        };
      } catch (error) {
        this.logger.warn(`Model ${model} comparison failed: ${error.message}`);
      }
    }

    return comparison;
  }

  private analyzePaths(touchpoints: Attribution['touchpoints']): Attribution['pathAnalysis'] {
    const sorted = [...touchpoints].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    const paths: Record<string, number> = {};
    const pathSequence = sorted.map(tp => tp.type || tp.touchpoint_type);
    const pathKey = pathSequence.join(' > ');
    paths[pathKey] = 1;

    const dropoutPoints: NonNullable<Attribution['pathAnalysis']>['dropout_points'] = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      dropoutPoints.push({
        step: i + 1,
        touchpoint_type: sorted[i].type || sorted[i].touchpoint_type,
        dropout_rate: 1 / (sorted.length - i), // Simplified
      });
    }

    return {
      avg_path_length: sorted.length,
      most_common_paths: Object.entries(paths).map(([path, frequency]) => ({
        path: path.split(' > '),
        frequency,
        conversion_rate: 1.0, // Mock
      })),
      dropout_points: dropoutPoints,
    };
  }

  async listAttributions(
    organizationId: string,
    options: { type?: AttributionType; model?: AttributionModel; status?: AttributionStatus; page?: number; limit?: number } = {},
  ): Promise<{ items: Attribution[]; total: number }> {
    const qb = this.attributionRepo
      .createQueryBuilder('a')
      .where('a.organizationId = :orgId', { orgId: organizationId });

    if (options.type) qb.andWhere('a.type = :type', { type: options.type });
    if (options.model) qb.andWhere('a.model = :model', { model: options.model });
    if (options.status) qb.andWhere('a.status = :status', { status: options.status });

    qb.orderBy('a.createdAt', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getAttribution(organizationId: string, attributionId: string): Promise<Attribution> {
    const attribution = await this.attributionRepo.findOne({
      where: { id: attributionId, organizationId },
    });
    if (!attribution) throw new NotFoundException('Attribution not found');
    return attribution;
  }

  async getAttributionResult(organizationId: string, attributionId: string): Promise<AttributionResult> {
    const attribution = await this.getAttribution(organizationId, attributionId);

    if (attribution.status !== AttributionStatus.COMPLETED) {
      throw new BadRequestException(`Attribution not completed (status: ${attribution.status})`);
    }

    return {
      attribution,
      insights: this.generateInsights(attribution),
      recommendations: this.generateRecommendations(attribution),
    };
  }

  async compareModels(
    organizationId: string,
    body: {
      entity_type: string;
      entity_id: string;
      start_date: string;
      end_date: string;
      touchpoints: Attribution['touchpoints'];
      models: AttributionModel[];
    },
  ): Promise<{ comparison: Attribution['modelComparison']; winner: string }> {
    const comparison: Attribution['modelComparison'] = {};
    let bestScore = -1;
    let winner = '';

    for (const model of body.models) {
      const calculator = this.getCalculator(model);
      const results = await calculator.calculate(body.touchpoints, {});

      const channelWeights: Record<string, number> = {};
      for (const r of results) {
        const tp = body.touchpoints.find(t => t.id === r.touchpoint_id);
        if (tp) {
          channelWeights[tp.channel] = (channelWeights[tp.channel] || 0) + r.weight;
        }
      }

      const overallAttribution = results.reduce((sum, r) => sum + r.weight, 0);

      comparison[model] = {
        overall_attribution: overallAttribution,
        channel_weights: channelWeights,
      };

      if (overallAttribution > bestScore) {
        bestScore = overallAttribution;
        winner = model;
      }
    }

    return { comparison, winner };
  }

  private generateInsights(attribution: Attribution): string[] {
    const insights: string[] = [];
    if (!attribution.results) return insights;

    insights.push(`Used ${attribution.model} attribution model`);
    insights.push(`${attribution.results.length} touchpoints attributed`);

    if (attribution.channelSummary?.length) {
      const topChannel = attribution.channelSummary.reduce((a, b) => a.total_weight > b.total_weight ? a : b);
      insights.push(`Top channel: ${topChannel.channel} (${(topChannel.total_weight * 100).toFixed(1)}% of attribution)`);
    }

    if (attribution.pathAnalysis) {
      insights.push(`Average path length: ${attribution.pathAnalysis.avg_path_length} touchpoints`);
    }

    return insights;
  }

  private generateRecommendations(attribution: Attribution): string[] {
    const recs: string[] = [];

    if (attribution.channelSummary) {
      const lowPerforming = attribution.channelSummary.filter(c => c.total_weight < 0.05);
      for (const c of lowPerforming) {
        recs.push(`Consider reducing investment in ${c.channel} (only ${(c.total_weight * 100).toFixed(1)}% attribution)`);
      }
    }

    if (attribution.modelComparison) {
      const models = Object.entries(attribution.modelComparison);
      if (models.length > 1) {
        recs.push(`Test alternative models: ${models.map(([m]) => m).join(', ')} for comparison`);
      }
    }

    return recs;
  }
}
