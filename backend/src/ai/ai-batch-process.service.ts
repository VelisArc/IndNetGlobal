import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { AiService } from './ai.service';
import { AiDocumentService } from './services/ai-document.service';
import { AiClassificationService } from './services/ai-classification.service';
import { AiConversationService } from './services/ai-conversation.service';
import { AuditService } from '../audit/audit.service';
import { ProcurementModule } from '../procurement/procurement.module';

/**
 * Batch Processing Service for AI Operations
 * Enables high-throughput processing of procurement data, document analysis,
 * and supplier intelligence across multiple organizations.
 */
@Injectable()
export class AiBatchProcessService {
  private readonly logger = new Logger(AiBatchProcessService.name);

  constructor(
    private readonly aiService: AiService,
    private readonly documentService: AiDocumentService,
    private readonly classificationService: AiClassificationService,
    private readonly conversationService: AiConversationService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Batch process supplier documents for intelligence extraction
   * Processes multiple documents concurrently and extracts structured insights
   */
  async batchProcessSupplierDocuments(
    orgId: string,
    userId: string,
    documentIds: string[],
    options?: {
      extract_entities?: boolean;
      extract_sentiment?: boolean;
      extract_risks?: boolean;
      extract_opportunities?: boolean;
      batch_size?: number;
    }
  ): Promise<{
    processed: number;
    results: Array<{
      document_id: string;
      status: 'success' | 'failed' | 'skipped';
      insights?: Record<string, any>;
      error?: string;
    }>;
    summary: {
      total_entities_found: number;
      avg_sentiment_score: number;
      risk_flags_identified: number;
      opportunities_found: number;
    };
  }> {
    const batchSize = options?.batch_size || 10;
    const results: Array<{
      document_id: string;
      status: 'success' | 'failed' | 'skipped';
      insights?: Record<string, any>;
      error?: string;
    }> = [];

    let totalEntities = 0;
    let totalSentiment = 0;
    let totalRisks = 0;
    let totalOpportunities = 0;
    let processedCount = 0;

    for (let i = 0; i < documentIds.length; i += batchSize) {
      const batch = documentIds.slice(i, i + batchSize);
      const batchPromises = batch.map(async (docId) => {
        try {
          const doc = await this.documentService.getDocument(orgId, docId);
          if (!doc) {
            return { document_id: docId, status: 'skipped' as const, error: 'Document not found' };
          }

          const insights: Record<string, any> = {};

          if (options?.extract_entities) {
            const entities = await this.aiService.extractEntities(
              orgId,
              docId,
              doc.chunks.map((chunk) => chunk.content).join("\n") || ''
            );
            insights.entities = entities;
            totalEntities += entities.items?.length || 0;
          }

          if (options?.extract_sentiment) {
            const sentiment = await this.aiService.analyzeSentiment(orgId, doc.chunks.map((chunk) => chunk.content).join("\n") || '');
            insights.sentiment = sentiment;
            totalSentiment += sentiment.score || 0;
          }

          if (options?.extract_risks) {
            const risks = await this.aiService.identifyRisks(orgId, doc.chunks.map((chunk) => chunk.content).join("\n") || '');
            insights.risks = risks;
            totalRisks += risks.risks?.length || 0;
          }

          if (options?.extract_opportunities) {
            const opportunities = await this.aiService.identifyOpportunities(
              orgId,
              doc.chunks.map((chunk) => chunk.content).join("\n") || ''
            );
            insights.opportunities = opportunities;
            totalOpportunities += opportunities.opportunities?.length || 0;
          }

          await this.auditService.log({
            organization_id: orgId,
            actor_user_id: userId,
            action: 'ai.batch_process_document',
            resource_type: 'ai_document',
            resource_id: docId,
            metadata: { insights_count: Object.keys(insights).length },
          });

          processedCount++;
          return { document_id: docId, status: 'success' as const, insights };
        } catch (error) {
          this.logger.error(`Batch processing failed for document ${docId}: ${error}`);
          return {
            document_id: docId,
            status: 'failed' as const,
            error: (error as Error).message,
          };
        }
      });

      const batchResults = await Promise.allSettled(batchPromises);
      for (const result of batchResults) {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          results.push({
            document_id: 'unknown',
            status: 'failed' as const,
            error: result.reason instanceof Error ? result.reason.message : String(result.reason),
          });
        }
      }
    }

    return {
      processed: processedCount,
      results,
      summary: {
        total_entities_found: totalEntities,
        avg_sentiment_score: processedCount > 0 ? totalSentiment / processedCount : 0,
        risk_flags_identified: totalRisks,
        opportunities_found: totalOpportunities,
      },
    };
  }

  /**
   * Batch process procurement RFQs for automated pricing analysis
   */
  async batchProcessRFQs(
    orgId: string,
    userId: string,
    rfqIds: string[],
    options?: {
      compare_suppliers?: boolean;
      forecast_pricing?: boolean;
      identify_optimal_solutions?: boolean;
    }
  ): Promise<{
    processed: number;
    comparisons: Array<{
      rfq_id: string;
      status: 'success' | 'failed';
      comparison?: Record<string, any>;
      error?: string;
    }>;
    pricing_forecasts?: Array<{
      rfq_id: string;
      predicted_price_range: [number, number];
      confidence: number;
    }>;
  }> {
    const comparisons: Array<{
      rfq_id: string;
      status: 'success' | 'failed';
      comparison?: Record<string, any>;
      error?: string;
    }> = [];

    const pricingForecasts: Array<{
      rfq_id: string;
      predicted_price_range: [number, number];
      confidence: number;
    }> = [];

    for (const rfqId of rfqIds) {
      try {
        const comparison = await this.aiService.analyzeRFQComparison(orgId, rfqId);
        comparisons.push({ rfq_id: rfqId, status: 'success', comparison });

        if (options?.forecast_pricing) {
          const forecast = await this.aiService.forecastPricing(orgId, rfqId);
          pricingForecasts.push({
            rfq_id: rfqId,
            predicted_price_range: forecast.range,
            confidence: forecast.confidence,
          });
        }
      } catch (error) {
        comparisons.push({
          rfq_id: rfqId,
          status: 'failed',
          error: (error as Error).message,
        });
      }
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'ai.batch_process_rfqs',
      resource_type: 'rfq_batch',
      metadata: { total: rfqIds.length, processed: comparisons.filter(c => c.status === 'success').length },
    });

    return {
      processed: comparisons.filter(c => c.status === 'success').length,
      comparisons,
      ...(options?.forecast_pricing && { pricing_forecasts: pricingForecasts }),
    };
  }

  /**
   * Batch analyze supplier portfolios for risk and opportunity assessment
   */
  async batchAnalyzeSupplierPortfolio(
    orgId: string,
    userId: string,
    supplierIds: string[],
    options?: {
      risk_weight?: number;
      performance_weight?: number;
      financial_health_weight?: number;
    }
  ): Promise<{
    analyzed: number;
    results: Array<{
      supplier_id: string;
      supplier_name: string;
      overall_score: number;
      risk_score: number;
      performance_score: number;
      health_score: number;
      recommendations: string[];
    }>;
    portfolio_insights: {
      avg_risk_score: number;
      avg_performance_score: number;
      concentration_risks: Array<{ supplier_id: string; level: string }>;
      diversification_opportunities: string[];
    };
  }> {
    const results: Array<{
      supplier_id: string;
      supplier_name: string;
      overall_score: number;
      risk_score: number;
      performance_score: number;
      health_score: number;
      recommendations: string[];
    }> = [];

    const weights = {
      risk: options?.risk_weight ?? 0.4,
      performance: options?.performance_weight ?? 0.35,
      financial_health: options?.financial_health_weight ?? 0.25,
    };

    let totalRisk = 0;
    let totalPerformance = 0;
    const concentrationRisks: Array<{ supplier_id: string; level: string }> = [];

    for (const supplierId of supplierIds) {
      try {
        const assessment = await this.aiService.analyzeSupplierHealth(orgId, supplierId);

        const riskScore = assessment.risk_score || 50;
        const perfScore = assessment.performance_score || 50;
        const healthScore = assessment.financial_health_score || 50;

        const overallScore =
          (riskScore * weights.risk) +
          (perfScore * weights.performance) +
          (healthScore * weights.financial_health);

        totalRisk += riskScore;
        totalPerformance += perfScore;

        if (riskScore > 75) {
          concentrationRisks.push({ supplier_id: supplierId, level: 'high' });
        } else if (riskScore > 60) {
          concentrationRisks.push({ supplier_id: supplierId, level: 'medium' });
        }

        results.push({
          supplier_id: supplierId,
          supplier_name: assessment.supplier_name || 'Unknown',
          overall_score: Math.round(overallScore),
          risk_score: riskScore,
          performance_score: perfScore,
          health_score: healthScore,
          recommendations: assessment.recommendations || [],
        });
      } catch (error) {
        this.logger.error(`Batch supplier analysis failed for ${supplierId}: ${error}`);
        results.push({
          supplier_id: supplierId,
          supplier_name: 'Unknown',
          overall_score: 0,
          risk_score: 0,
          performance_score: 0,
          health_score: 0,
          recommendations: [`Error processing supplier: ${(error as Error).message}`],
        });
      }
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'ai.batch_analyze_suppliers',
      resource_type: 'supplier_batch',
      metadata: {
        total: supplierIds.length,
        analyzed: results.filter(r => r.overall_score > 0).length,
      },
    });

    return {
      analyzed: results.length,
      results,
      portfolio_insights: {
        avg_risk_score: results.length > 0 ? totalRisk / results.length : 0,
        avg_performance_score: results.length > 0 ? totalPerformance / results.length : 0,
        concentration_risks: concentrationRisks,
        diversification_opportunities: this.identifyDiversificationOpportunities(results),
      },
    };
  }

  private identifyDiversificationOpportunities(
    results: Array<{ risk_score: number; performance_score: number }>
  ): string[] {
    const opportunities: string[] = [];

    const lowRiskSuppliers = results.filter(r => r.risk_score < 30).length;
    const highPerfSuppliers = results.filter(r => r.performance_score > 70).length;

    if (lowRiskSuppliers < results.length * 0.3) {
      opportunities.push('Increase supplier base in low-risk categories');
    }

    if (highPerfSuppliers < results.length * 0.2) {
      opportunities.push('Develop high-performing suppliers through partnership programs');
    }

    return opportunities;
  }

  /**
   * Batch generate procurement recommendations across multiple categories
   */
  async batchGenerateProcurementRecommendations(
    orgId: string,
    userId: string,
    categoryIds: string[],
    options?: {
      time_horizon?: '30_days' | '90_days' | '1_year';
      include_alternative_sourcing?: boolean;
    }
  ): Promise<{
    generated: number;
    recommendations: Array<{
      category_id: string;
      category_name?: string;
      recommendations: Array<{
        type: 'sourcing_optimization' | 'cost_reduction' | 'risk_mitigation' | 'sustainability';
        priority: 'high' | 'medium' | 'low';
        description: string;
        estimated_savings?: number;
        implementer?: string;
      }>;
      confidence_score: number;
    }>;
  }> {
    const recommendations: Array<{
      category_id: string;
      category_name?: string;
      recommendations: Array<{
        type: 'sourcing_optimization' | 'cost_reduction' | 'risk_mitigation' | 'sustainability';
        priority: 'high' | 'medium' | 'low';
        description: string;
        estimated_savings?: number;
        implementer?: string;
      }>;
      confidence_score: number;
    }> = [];

    for (const categoryId of categoryIds) {
      try {
        const insight = await this.aiService.analyzeCategory(categoryId);

        const recs = this.extractRecommendationsFromInsight(insight);

        recommendations.push({
          category_id: categoryId,
          category_name: insight.category_name,
          recommendations: recs,
          confidence_score: insight.confidence_score || 0.85,
        });
      } catch (error) {
        this.logger.error(`Batch recommendation generation failed for ${categoryId}: ${error}`);
        recommendations.push({
          category_id: categoryId,
          recommendations: [],
          confidence_score: 0,
        });
      }
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'ai.batch_generate_recommendations',
      resource_type: 'procurement_category',
      metadata: { generated: recommendations.length },
    });

    return {
      generated: recommendations.filter(r => r.recommendations.length > 0).length,
      recommendations,
    };
  }

  private extractRecommendationsFromInsight(
    insight: Record<string, any>
  ): Array<{
    type: 'sourcing_optimization' | 'cost_reduction' | 'risk_mitigation' | 'sustainability';
    priority: 'high' | 'medium' | 'low';
    description: string;
    estimated_savings?: number;
    implementer?: string;
  }> {
    const recs: Array<{
      type: 'sourcing_optimization' | 'cost_reduction' | 'risk_mitigation' | 'sustainability';
      priority: 'high' | 'medium' | 'low';
      description: string;
      estimated_savings?: number;
      implementer?: string;
    }> = [];

    if (insight.savings_opportunities) {
      for (const opp of insight.savings_opportunities) {
        recs.push({
          type: 'cost_reduction',
          priority: opp.priority || 'medium',
          description: opp.description || 'Savings opportunity identified',
          estimated_savings: opp.estimated_savings,
        });
      }
    }

    if (insight.risk_mitigation_recommendations) {
      for (const rec of insight.risk_mitigation_recommendations) {
        recs.push({
          type: 'risk_mitigation',
          priority: rec.priority || 'medium',
          description: rec.description || 'Risk mitigation needed',
        });
      }
    }

    return recs;
  }
}
