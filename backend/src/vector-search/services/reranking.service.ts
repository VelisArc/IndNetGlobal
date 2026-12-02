import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SearchAnalyticsEntity } from '../entities/search-analytics.entity';
import { VectorSearchEntity } from '../entities/vector-search.entity';
import { SemanticSearchService, SearchResult } from './semantic-search.service';

export interface RerankRequest {
  query: string;
  results: SearchResult[];
  context?: Record<string, any>;
  topK?: number;
  model?: string;
}

export interface RerankResponse {
  results: SearchResult[];
  rerankTimeMs: number;
  modelUsed: string;
}

export interface RerankConfig {
  model: string;
  batchSize: number;
  maxLength: number;
  threshold: number;
}

@Injectable()
export class RerankingService {
  private readonly logger = new Logger(RerankingService.name);
  private rerankModels: Map<string, RerankConfig> = new Map();
  private defaultModel = 'cross-encoder/ms-marco-MiniLM-L-6-v2';

  constructor(
    @InjectRepository(SearchAnalyticsEntity)
    private readonly analyticsRepo: Repository<SearchAnalyticsEntity>,
    @InjectRepository(VectorSearchEntity)
    private readonly vectorSearchRepo: Repository<VectorSearchEntity>,
  ) {
    this.initializeModels();
  }

  private initializeModels() {
    this.rerankModels.set('cross-encoder/ms-marco-MiniLM-L-6-v2', {
      model: 'cross-encoder/ms-marco-MiniLM-L-6-v2',
      batchSize: 32,
      maxLength: 512,
      threshold: 0.5,
    });

    this.rerankModels.set('cross-encoder/ms-marco-MiniLM-L-12-v2', {
      model: 'cross-encoder/ms-marco-MiniLM-L-12-v2',
      batchSize: 16,
      maxLength: 512,
      threshold: 0.5,
    });

    this.rerankModels.set('BAAI/bge-reranker-base', {
      model: 'BAAI/bge-reranker-base',
      batchSize: 16,
      maxLength: 512,
      threshold: 0.5,
    });

    this.rerankModels.set('BAAI/bge-reranker-large', {
      model: 'BAAI/bge-reranker-large',
      batchSize: 8,
      maxLength: 512,
      threshold: 0.5,
    });

    this.rerankModels.set('cohere-rerank-v3', {
      model: 'cohere-rerank-v3',
      batchSize: 100,
      maxLength: 4096,
      threshold: 0.5,
    });
  }

  async rerank(
    query: string,
    results: SearchResult[],
    context?: Record<string, any>,
    topK?: number,
    model?: string,
  ): Promise<SearchResult[]> {
    if (results.length === 0) return results;

    const startTime = Date.now();
    const modelName = model || this.defaultModel;
    const config = this.rerankModels.get(modelName);

    if (!config) {
      this.logger.warn(`Rerank model ${modelName} not found, using default`);
      return this.defaultRerank(query, results, topK);
    }

    try {
      let rerankedResults: SearchResult[];

      if (modelName.startsWith('cohere')) {
        rerankedResults = await this.rerankWithCohere(query, results, config, topK);
      } else if (modelName.startsWith('cross-encoder') || modelName.startsWith('BAAI')) {
        rerankedResults = await this.rerankWithHuggingFace(query, results, config, topK);
      } else {
        rerankedResults = await this.defaultRerank(query, results, topK);
      }

      const rerankTimeMs = Date.now() - startTime;
      this.logger.debug(`Reranked ${results.length} results in ${rerankTimeMs}ms using ${modelName}`);

      return rerankedResults;
    } catch (error) {
      this.logger.error('Reranking failed, falling back to default:', error);
      return this.defaultRerank(query, results, topK);
    }
  }

  private async rerankWithCohere(
    query: string,
    results: SearchResult[],
    config: RerankConfig,
    topK?: number,
  ): Promise<SearchResult[]> {
    const apiKey = process.env.COHERE_API_KEY;
    if (!apiKey) {
      throw new Error('Cohere API key not configured');
    }

    const documents = results.map(r => r.content);
    const response = await fetch('https://api.cohere.ai/v1/rerank', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'rerank-english-v3.0',
        query,
        documents,
        top_n: topK || results.length,
        return_documents: false,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Cohere rerank error: ${JSON.stringify(error)}`);
    }

    const data = await response.json();
    const rerankedResults = data.results.map((item: any) => ({
      ...results[item.index],
      score: item.relevance_score,
      explanation: `Cohere rerank score: ${item.relevance_score.toFixed(4)}`,
    }));

    return rerankedResults;
  }

  private async rerankWithHuggingFace(
    query: string,
    results: SearchResult[],
    config: RerankConfig,
    topK?: number,
  ): Promise<SearchResult[]> {
    const apiKey = process.env.HUGGINGFACE_API_KEY;
    if (!apiKey) {
      throw new Error('HuggingFace API key not configured');
    }

    const pairs = results.map(r => [query, r.content]);

    const response = await fetch(
      `https://api-inference.huggingface.co/models/${config.model}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          inputs: pairs,
          options: { wait_for_model: true },
        }),
      },
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`HuggingFace rerank error: ${JSON.stringify(error)}`);
    }

    const scores = await response.json();
    const rerankedResults = results
      .map((result, index) => ({
        ...result,
        score: Array.isArray(scores[index]) ? scores[index][0] : scores[index],
        explanation: `${config.model} rerank score: ${(Array.isArray(scores[index]) ? scores[index][0] : scores[index]).toFixed(4)}`,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK || results.length);

    return rerankedResults;
  }

  private async defaultRerank(
    query: string,
    results: SearchResult[],
    topK?: number,
  ): Promise<SearchResult[]> {
    const queryTerms = this.extractQueryTerms(query);

    const scoredResults = results.map(result => {
      let rerankScore = result.score;
      let explanationParts: string[] = [`Original score: ${result.score.toFixed(4)}`];

      const contentTerms = this.extractTerms(result.content);
      const overlap = this.calculateTermOverlap(queryTerms, contentTerms);
      rerankScore = rerankScore * 0.7 + overlap * 0.3;
      explanationParts.push(`Term overlap: ${overlap.toFixed(4)}`);

      if (result.metadata) {
        const metadataBoost = this.calculateMetadataBoost(query, result.metadata);
        rerankScore += metadataBoost * 0.1;
        if (metadataBoost > 0) {
          explanationParts.push(`Metadata boost: ${metadataBoost.toFixed(4)}`);
        }
      }

      const freshnessBoost = this.calculateFreshnessBoost(result.metadata);
      rerankScore += freshnessBoost * 0.05;
      if (freshnessBoost > 0) {
        explanationParts.push(`Freshness boost: ${freshnessBoost.toFixed(4)}`);
      }

      const popularityBoost = this.calculatePopularityBoost(result.metadata);
      rerankScore += popularityBoost * 0.05;
      if (popularityBoost > 0) {
        explanationParts.push(`Popularity boost: ${popularityBoost.toFixed(4)}`);
      }

      return {
        ...result,
        score: Math.min(rerankScore, 1.0),
        explanation: explanationParts.join('; '),
      };
    });

    return scoredResults
      .sort((a, b) => b.score - a.score)
      .slice(0, topK || results.length);
  }

  private extractQueryTerms(query: string): Set<string> {
    return new Set(
      query
        .toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2)
    );
  }

  private extractTerms(text: string): Set<string> {
    return new Set(
      text
        .toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2)
    );
  }

  private calculateTermOverlap(queryTerms: Set<string>, contentTerms: Set<string>): number {
    if (queryTerms.size === 0) return 0;
    let overlap = 0;
    for (const term of queryTerms) {
      if (contentTerms.has(term)) overlap++;
    }
    return overlap / queryTerms.size;
  }

  private calculateMetadataBoost(query: string, metadata: Record<string, any>, context?: Record<string, any>): number {
    let boost = 0;
    const queryLower = query.toLowerCase();

    if (metadata.category && queryLower.includes(metadata.category.toLowerCase())) {
      boost += 0.1;
    }

    if (metadata.brand && queryLower.includes(metadata.brand.toLowerCase())) {
      boost += 0.1;
    }

    if (metadata.tags && Array.isArray(metadata.tags)) {
      for (const tag of metadata.tags) {
        if (queryLower.includes(tag.toLowerCase())) {
          boost += 0.05;
        }
      }
    }

    if (context?.preferredCategories && metadata.category) {
      if (context.preferredCategories.includes(metadata.category)) {
        boost += 0.15;
      }
    }

    if (context?.preferredBrands && metadata.brand) {
      if (context.preferredBrands.includes(metadata.brand)) {
        boost += 0.15;
      }
    }

    return Math.min(boost, 0.5);
  }

  private calculateFreshnessBoost(metadata: Record<string, any>): number {
    if (!metadata.createdAt && !metadata.updatedAt) return 0;

    const date = metadata.updatedAt || metadata.createdAt;
    const ageDays = (Date.now() - new Date(date).getTime()) / (1000 * 60 * 60 * 24);

    if (ageDays < 7) return 0.3;
    if (ageDays < 30) return 0.2;
    if (ageDays < 90) return 0.1;
    if (ageDays < 365) return 0.05;
    return 0;
  }

  private calculatePopularityBoost(metadata: Record<string, any>): number {
    let boost = 0;

    if (metadata.viewCount) {
      boost += Math.min(Math.log10(metadata.viewCount + 1) * 0.05, 0.2);
    }

    if (metadata.purchaseCount) {
      boost += Math.min(Math.log10(metadata.purchaseCount + 1) * 0.1, 0.3);
    }

    if (metadata.rating) {
      boost += (metadata.rating - 3) * 0.05;
    }

    if (metadata.reviewCount) {
      boost += Math.min(Math.log10(metadata.reviewCount + 1) * 0.03, 0.1);
    }

    return Math.min(boost, 0.5);
  }

  async learnFromClick(
    query: string,
    results: SearchResult[],
    clickedIndex: number,
    clickedResultId: string,
  ): Promise<void> {
    const clickedResult = results[clickedIndex];
    if (!clickedResult) return;

    this.logger.debug(`Learning from click: query="${query}", clicked=${clickedResultId} at index ${clickedIndex}`);
  }

  async getRerankStats(model?: string): Promise<{
    model: string;
    totalReranks: number;
    avgLatencyMs: number;
    avgScoreImprovement: number;
  }> {
    return {
      model: model || this.defaultModel,
      totalReranks: 0,
      avgLatencyMs: 0,
      avgScoreImprovement: 0,
    };
  }

  addCustomModel(name: string, config: RerankConfig): void {
    this.rerankModels.set(name, config);
    this.logger.log(`Added custom rerank model: ${name}`);
  }

  removeModel(name: string): boolean {
    if (name === this.defaultModel) {
      this.logger.warn('Cannot remove default model');
      return false;
    }
    return this.rerankModels.delete(name);
  }

  setDefaultModel(name: string): boolean {
    if (!this.rerankModels.has(name)) {
      this.logger.warn(`Model ${name} not found`);
      return false;
    }
    this.defaultModel = name;
    this.logger.log(`Set default rerank model to: ${name}`);
    return true;
  }

  getAvailableModels(): string[] {
    return Array.from(this.rerankModels.keys());
  }
}