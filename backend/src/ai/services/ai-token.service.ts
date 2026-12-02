import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiUsage } from '../entities/ai-usage.entity';

export type AiUsageOperation = 'chat' | 'embedding' | 'classification' | 'rag_query' | 'tool_execution';

@Injectable()
export class AiTokenService {
  constructor(
    @InjectRepository(AiUsage)
    private readonly usageRepo: Repository<AiUsage>,
  ) {}

  async recordUsage(
    organizationId: string,
    user_id: string | null,
    operation: AiUsageOperation,
    model: string | undefined,
    promptTokens: number,
    completionTokens: number,
    latencyMs: number,
    cached: boolean,
  ) {
    const totalTokens = promptTokens + completionTokens;
    const estimatedCostUsd = this.estimateCost(model, promptTokens, completionTokens);

    const usage = this.usageRepo.create({
      organization_id: organizationId,
      user_id: user_id || undefined,
      operation,
      model: model || 'local',
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      total_tokens: totalTokens,
      estimated_cost_usd: estimatedCostUsd,
      latency_ms: latencyMs,
      cached,
    });
    return this.usageRepo.save(usage);
  }

  private estimateCost(model: string | undefined, promptTokens: number, completionTokens: number): number {
    const rates: Record<string, { input: number; output: number }> = {
      'gpt-4o-mini': { input: 0.15, output: 0.60 },
      'gpt-4o': { input: 2.50, output: 10.00 },
      'gpt-3.5-turbo': { input: 0.50, output: 1.50 },
      local: { input: 0, output: 0 },
    };
    const rate = rates[model || 'local'] || rates['gpt-4o-mini'];
    return ((promptTokens / 1_000_000) * rate.input + (completionTokens / 1_000_000) * rate.output);
  }
}
