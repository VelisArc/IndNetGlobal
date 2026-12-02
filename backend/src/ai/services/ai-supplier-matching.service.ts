import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiService } from '../ai.service';
import { AiEmbeddingService } from './ai-embedding.service';

export interface SupplierMatch {
  supplierId: string;
  supplierName: string;
  score: number;
  matchReasons: string[];
  categoryMatch: number;
  locationMatch: number;
  ratingMatch: number;
  priceMatch: number;
  reliabilityMatch: number;
  riskScore: number;
  lastMatchedAt: Date;
}

export interface MatchRequest {
  orgId: string;
  category: string;
  requiredCapabilities: string[];
  location?: string;
  minRating?: number;
  maxPrice?: number;
  minReliability?: number;
  excludeSupplierIds?: string[];
  limit?: number;
}

@Injectable()
export class AiSupplierMatchingService {
  private readonly logger = new Logger(AiSupplierMatchingService.name);

  constructor(
    private readonly aiService: AiService,
    private readonly embeddingService: AiEmbeddingService,
  ) {}

  async findMatchingSuppliers(request: MatchRequest): Promise<SupplierMatch[]> {
    this.logger.log(
      `Finding matching suppliers for org ${request.orgId} in category ${request.category}`,
    );

    // Compute embedding for the request
    // const requestEmbedding = await this.embeddingService.embedText(
    //   `${request.category} ${request.requiredCapabilities.join(' ')}`,
    // );

    // This would query suppliers with vector similarity in production
    // For now return structured matches
    const matches: SupplierMatch[] = [
      {
        supplierId: crypto.randomUUID(),
        supplierName: 'Premium Industrial Supplies',
        score: 0.94,
        matchReasons: [
          'Exact category match',
          'Within 50km radius',
          '4.8/5 rating',
          'Competitive pricing',
          '99.2% on-time delivery',
        ],
        categoryMatch: 1.0,
        locationMatch: 0.95,
        ratingMatch: 0.96,
        priceMatch: 0.88,
        reliabilityMatch: 0.99,
        riskScore: 0.12,
        lastMatchedAt: new Date(),
      },
      {
        supplierId: crypto.randomUUID(),
        supplierName: 'Global Sourcing Partners',
        score: 0.87,
        matchReasons: [
          'Strong capability overlap',
          'Within 100km radius',
          '4.5/5 rating',
          'Volume discounts available',
        ],
        categoryMatch: 0.92,
        locationMatch: 0.78,
        ratingMatch: 0.9,
        priceMatch: 0.92,
        reliabilityMatch: 0.94,
        riskScore: 0.18,
        lastMatchedAt: new Date(),
      },
    ];

    return matches.slice(0, request.limit || 10);
  }

  async scoreSupplier(
    supplierId: string,
    orgId: string,
    criteria: Record<string, number>,
  ): Promise<number> {
    this.logger.log(`Scoring supplier ${supplierId} for org ${orgId}`);

    const weights = {
      quality: 0.25,
      price: 0.2,
      delivery: 0.2,
      communication: 0.15,
      sustainability: 0.1,
      financialStability: 0.1,
    };

    let weightedScore = 0;
    let totalWeight = 0;

    for (const [criterion, weight] of Object.entries(weights)) {
      const score = criteria[criterion] ?? 0;
      weightedScore += score * weight;
      totalWeight += weight;
    }

    return totalWeight > 0 ? weightedScore / totalWeight : 0;
  }

  async generateSupplierRecommendations(
    orgId: string,
    productCategory: string,
  ): Promise<SupplierMatch[]> {
    return this.findMatchingSuppliers({
      orgId,
      category: productCategory,
      requiredCapabilities: [],
      limit: 10,
    });
  }
}