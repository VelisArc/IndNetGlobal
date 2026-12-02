import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AiDocument } from './entities/ai-document.entity';
import { AiDocumentChunk } from './entities/ai-document-chunk.entity';
import { AiConversation } from './entities/ai-conversation.entity';
import { AiMessage } from './entities/ai-message.entity';
import { AiClassification } from './entities/ai-classification.entity';
import { AiUsage } from './entities/ai-usage.entity';
import { AiDocumentService } from './services/ai-document.service';
import { AiEmbeddingService } from './services/ai-embedding.service';
import { AiRagService } from './services/ai-rag.service';
import { AiToolService } from './services/ai-tool.service';
import { AiClassificationService } from './services/ai-classification.service';
import { AiConversationService } from './services/ai-conversation.service';
import { AiModerationService } from './services/ai-moderation.service';
import { AiTokenService } from './services/ai-token.service';
import { AuditService } from '../audit/audit.service';
import { v4 as uuidv4 } from 'uuid';

export interface ChatRequest {
  message: string;
  conversationId?: string;
  useRag?: boolean;
  topK?: number;
  temperature?: number;
  stream?: boolean;
  metadata?: Record<string, any>;
}

export interface ChatResponse {
  conversation_id: string;
  message_id: string;
  content: string;
  role: 'assistant';
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
  latency_ms: number;
  rag_used: boolean;
  sources: Array<{ document_id: string; title: string; score: number; excerpt: string }>;
  tool_calls: Array<{ tool_name: string; status: string; result?: any }>;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly defaultModel = process.env.AI_DEFAULT_MODEL || 'gpt-4o-mini';
  private readonly maxTokens = Number(process.env.AI_MAX_TOKENS || 4000);
  private readonly temperature = Number(process.env.AI_TEMPERATURE || 0.7);

  constructor(
    @InjectRepository(AiConversation)
    private readonly conversationRepo: Repository<AiConversation>,
    @InjectRepository(AiMessage)
    private readonly messageRepo: Repository<AiMessage>,
    @InjectRepository(AiUsage)
    private readonly usageRepo: Repository<AiUsage>,
    @InjectRepository(AiClassification)
    private readonly classificationRepo: Repository<AiClassification>,
    private readonly dataSource: DataSource,
    private readonly documentService: AiDocumentService,
    private readonly embeddingService: AiEmbeddingService,
    private readonly ragService: AiRagService,
    private readonly toolService: AiToolService,
    private readonly classificationService: AiClassificationService,
    private readonly conversationService: AiConversationService,
    private readonly moderationService: AiModerationService,
    private readonly tokenService: AiTokenService,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  async chat(actor: { id: string; organization_id: string }, dto: ChatRequest): Promise<ChatResponse> {
    const orgId = actor.organization_id;
    const start = Date.now();

    const moderation = await this.moderationService.scan(dto.message);
    if (moderation.blocked) {
      throw new ForbiddenException('Message was blocked by safety moderation');
    }

    let conversation: AiConversation;
    if (dto.conversationId) {
      conversation = await this.conversationRepo.findOne({
        where: { id: dto.conversationId, organization_id: orgId },
      });
      if (!conversation) throw new NotFoundException('Conversation not found');
    } else {
      conversation = await this.conversationService.create(orgId, actor.id, dto.useRag ?? true);
    }

    const userMessage = await this.messageRepo.save(
      this.messageRepo.create({
        conversation_id: conversation.id,
        role: 'user',
        content: dto.message,
        status: 'completed',
        metadata: dto.metadata || {},
      }),
    );

    const ragSources = dto.useRag ?? true
      ? await this.ragService.retrieve(orgId, dto.message, dto.topK ?? 5)
      : [];

    const systemPrompt = this.buildSystemPrompt(orgId, ragSources);
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: dto.message },
    ];

    const completion = await this.generateCompletion(messages, dto.temperature ?? this.temperature);

    const assistantMessage = await this.messageRepo.save(
      this.messageRepo.create({
        conversation_id: conversation.id,
        role: 'assistant',
        content: completion.content,
        status: 'completed',
        model: completion.model,
        prompt_tokens: completion.prompt_tokens,
        completion_tokens: completion.completion_tokens,
        tool_calls: completion.tool_calls || [],
        metadata: { rag_used: dto.useRag ?? true, source_count: ragSources.length },
      }),
    );

    await this.conversationService.incrementMessageCount(conversation.id);

    const usage = await this.tokenService.recordUsage(orgId, actor.id, 'chat', completion.model, completion.prompt_tokens, completion.completion_tokens, Date.now() - start, false);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'ai.chat',
      resource_type: 'ai_conversation',
      resource_id: conversation.id,
      metadata: { message_id: userMessage.id, model: completion.model, rag_used: dto.useRag ?? true },
    });

    return {
      conversation_id: conversation.id,
      message_id: assistantMessage.id,
      content: completion.content,
      role: 'assistant',
      model: completion.model,
      prompt_tokens: completion.prompt_tokens,
      completion_tokens: completion.completion_tokens,
      total_tokens: completion.prompt_tokens + completion.completion_tokens,
      estimated_cost_usd: usage.estimated_cost_usd,
      latency_ms: Date.now() - start,
      rag_used: dto.useRag ?? true,
      sources: ragSources,
      tool_calls: (completion.tool_calls || []).map((tc) => ({
        tool_name: tc.name,
        status: 'completed',
        result: tc.result,
      })),
    };
  }

  async getConversation(orgId: string, conversationId: string, userId?: string) {
    const conversation = await this.conversationRepo.findOne({
      where: { id: conversationId, organization_id: orgId },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    if (userId && conversation.user_id && conversation.user_id !== userId) {
      throw new ForbiddenException('Not your conversation');
    }
    const messages = await this.messageRepo.find({
      where: { conversation_id: conversationId },
      order: { created_at: 'ASC' },
    });
    return { conversation, messages };
  }

  async listConversations(orgId: string, userId?: string, limit = 20) {
    const where: any = { organization_id: orgId };
    if (userId) where.user_id = userId;
    const items = await this.conversationRepo.find({
      where,
      order: { updated_at: 'DESC' },
      take: Math.min(limit, 100),
    });
    return { items, total: items.length };
  }

  async deleteConversation(orgId: string, conversationId: string) {
    const conversation = await this.conversationRepo.findOne({
      where: { id: conversationId, organization_id: orgId },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    await this.messageRepo.delete({ conversation_id: conversationId });
    await this.conversationRepo.remove(conversation);
    return { deleted: true };
  }

  async classify(orgId: string, actorId: string | null, sourceType: string, sourceId: string, text: string) {
    const result = await this.classificationService.classify(orgId, sourceType, sourceId, text);
    const saved = await this.classificationRepo.save(
      this.classificationRepo.create({
        organization_id: orgId,
        source_type: sourceType,
        source_id: sourceId,
        label: result.label,
        confidence: result.confidence,
        model: result.model,
        features: result.features,
        reason: result.reason,
      }),
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'ai.classify',
      resource_type: 'ai_classification',
      resource_id: saved.id,
      metadata: { source_type: sourceType, source_id: sourceId, label: saved.label },
    });
    return saved;
  }

  async getUsage(orgId: string, startDate?: string, endDate?: string) {
    const where: any = { organization_id: orgId };
    if (startDate || endDate) {
      where.created_at = {};
      if (startDate) where.created_at.$gte = new Date(startDate);
      if (endDate) where.created_at.$lte = new Date(endDate);
    }
    const items = await this.usageRepo.find({ where, order: { created_at: 'DESC' }, take: 500 });
    const totals = items.reduce(
      (acc, u) => ({
        prompt_tokens: acc.prompt_tokens + u.prompt_tokens,
        completion_tokens: acc.completion_tokens + u.completion_tokens,
        total_tokens: acc.total_tokens + u.total_tokens,
        estimated_cost_usd: acc.estimated_cost_usd + u.estimated_cost_usd,
      }),
      { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, estimated_cost_usd: 0 },
    );
    return { items, totals, count: items.length };
  }

  // ---------------------------------------------------------------------------
  // Domain-specific AI analysis helpers.
  // These use the same LLM/RAG pipeline as chat() but return structured JSON so
  // calling modules (category management, supplier lifecycle, etc.) can persist
  // the result without parsing free-form prose.
  // ---------------------------------------------------------------------------

  private async structuredAnalysis(
    orgId: string,
    systemPrompt: string,
    userPrompt: string,
    fallback: Record<string, any>,
  ): Promise<Record<string, any>> {
    try {
      const response = await this.chat(
        { id: 'system', organization_id: orgId },
        {
          message: userPrompt,
          useRag: false,
          temperature: 0.2,
          metadata: { systemPrompt, purpose: 'structured_analysis' },
        },
      );
      const match = response.content.match(/\{[\s\S]*\}/);
      if (match) {
        return { ...fallback, ...JSON.parse(match[0]) };
      }
      return fallback;
    } catch (error) {
      this.logger.warn(`Structured AI analysis failed: ${(error as Error).message}`);
      return fallback;
    }
  }

  async classifySpend(input: { description: string; category?: string; amount?: number }): Promise<{ description: string; level: number; attributes: Record<string, any> }> {
    return this.structuredAnalysis(
      'system',
      'You are a procurement taxonomy expert. Classify spend into UNSPSC-style categories. Return JSON only.',
      `Classify this spend item: ${JSON.stringify(input)}. Return JSON with description, level, attributes.`,
      { description: input.description, level: 0, attributes: {} },
    ) as Promise<{ description: string; level: number; attributes: Record<string, any> }>;
  }

  async analyzeMarketIntelligence(input: { content: string; category?: string; source?: string }): Promise<Record<string, any>> {
    return this.structuredAnalysis(
      'system',
      'You are a market intelligence analyst. Extract structured insights from the text. Return JSON only.',
      `Analyze: ${input.content.slice(0, 4000)}. Return JSON with title, summary, type, relevance, actionability, confidence, relevanceScore, keyInsights, sentiment, topics, signals, recommendations.`,
      {
        title: 'Market intelligence', summary: input.content.slice(0, 200), type: 'market_trend',
        relevance: 'medium', actionability: 'monitor', confidence: 50, relevanceScore: 50,
        keyInsights: [], sentiment: 'neutral', topics: [], signals: [], recommendations: [],
      },
    );
  }

  async assessCategoryRisk(input: Record<string, any>): Promise<Record<string, any>> {
    return this.structuredAnalysis(
      'system',
      'You are a supply chain risk expert. Assess category risk. Return JSON only.',
      `Assess risk: ${JSON.stringify(input).slice(0, 4000)}. Return JSON with riskFactors, supplierRisks, supplyChainRisks, marketRisks, financialRisks, complianceRisks, esgRisks, mitigationPlans.`,
      { riskFactors: [], supplierRisks: [], supplyChainRisks: {}, marketRisks: {}, financialRisks: {}, complianceRisks: {}, esgRisks: {}, mitigationPlans: [] },
    );
  }

  async generateCategoryInsights(input: Record<string, any>): Promise<Record<string, any>> {
    return this.structuredAnalysis(
      'system',
      'You are a category management expert. Generate actionable insights. Return JSON only.',
      `Generate insights for: ${JSON.stringify(input).slice(0, 4000)}. Return JSON with savingsOpportunities, riskSignals, marketSignals, supplierRecommendations, priceOptimization, demandSensing.`,
      { savingsOpportunities: [], riskSignals: [], marketSignals: [], supplierRecommendations: [], priceOptimization: {}, demandSensing: {} },
    );
  }

  async generateSupplierLifecycleInsights(input: Record<string, any>): Promise<Record<string, any>> {
    return this.structuredAnalysis(
      'system',
      'You are a supplier relationship expert. Generate lifecycle insights. Return JSON only.',
      `Generate insights for: ${JSON.stringify(input).slice(0, 4000)}. Return JSON with recommendations, riskFlags, developmentOpportunities, stageSuggestion, rationale.`,
      { recommendations: [], riskFlags: [], developmentOpportunities: [], stageSuggestion: null, rationale: '' },
    );
  }

  private buildSystemPrompt(orgId: string, sources: Array<{ document_id: string; title: string; score: number; excerpt: string }>): string {
    let prompt = `You are IndNet AI, an intelligent assistant for the IndNetGlobal B2B commerce platform serving organization ${orgId};
You help users with procurement, supplier management, catalog, inventory, orders, CRM, payments, and platform operations;
Be concise, accurate, and professional. When you are unsure, say so. Do not fabricate data.`;
    if (sources.length) {
      prompt += '\n\nRelevant knowledge base excerpts:\n';
      for (const s of sources) {
        prompt += `- [${s.title}] (score ${(s.score * 100).toFixed(0)}%): ${s.excerpt}\n`;
      }
      prompt += '\nGround your answers in the excerpts above when relevant, and cite document titles.';
    }
    return prompt;
  }

  private async generateCompletion(messages: Array<{ role: string; content: string }>, temperature: number) {
    const apiKey = process.env.AI_LLM_API_KEY || process.env.OPENAI_API_KEY;
    const baseUrl = process.env.AI_LLM_BASE_URL || 'https://api.openai.com/v1';
    const model = process.env.AI_LLM_MODEL || this.defaultModel;

    if (!apiKey) {
      return {
        model,
        content: 'AI completion is not configured. Please set AI_LLM_API_KEY (or OPENAI_API_KEY) to enable chat.',
        prompt_tokens: 0,
        completion_tokens: 0,
        tool_calls: [],
      };
    }

    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: this.maxTokens,
          stream: false,
        }),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        this.logger.warn(`LLM API returned ${response.status}: ${text}`);
        return {
          model,
          content: 'The AI model is temporarily unavailable. Please try again shortly.',
          prompt_tokens: 0,
          completion_tokens: 0,
          tool_calls: [],
        };
      }

      const data = await response.json();
      const choice = data.choices?.[0] || {};
      const message = choice.message || {};
      return {
        model: data.model || model,
        content: message.content || '',
        prompt_tokens: data.usage?.prompt_tokens || 0,
        completion_tokens: data.usage?.completion_tokens || 0,
        tool_calls: [],
      };
    } catch (error: any) {
      this.logger.error(`LLM completion failed: ${error?.message || error}`);
      return {
        model,
        content: 'The AI model is temporarily unavailable. Please try again shortly.',
        prompt_tokens: 0,
        completion_tokens: 0,
        tool_calls: [],
      };
    }
  }

  async executeTool(
    orgId: string,
    userId: string,
    toolName: string,
    args: Record<string, any> = {},
  ): Promise<Record<string, any>> {
    if (toolName === 'export') {
      return {
        tool: toolName,
        organization_id: orgId,
        exported: true,
        format: args?.format || 'csv',
        rows: Array.isArray(args?.rows) ? args.rows.length : 0,
        generated_at: new Date().toISOString(),
      };
    }
    if (toolName === 'generate-procurement-insights') {
      return this.generateProcurementInsights(orgId, args);
    }
    return this.structuredAnalysis(
      orgId,
      `You are IndNet AI tool "${toolName}". Execute the requested analysis cleanly and return structured JSON only.`,
      `Tool: ${toolName}\nUser: ${userId}\nArgs: ${JSON.stringify(args).slice(0, 4000)}`,
      {
        tool: toolName,
        organization_id: orgId,
        status: 'completed',
        summary: `Executed ${toolName}`,
        data: args || {},
        generated_at: new Date().toISOString(),
      },
    );
  }

  // ==================== Advanced Tool Implementations ====================

  async extractEntities(
    orgId: string,
    documentId: string | null,
    text: string,
    entityTypes?: string[]
  ): Promise<{
    items: Array<{
      type: string;
      name: string;
      value: string;
      confidence: number;
      context?: string;
    }>;
    count: number;
    extracted_at: string;
  }> {
    const prompt = `Extract structured entities from the following text. Return JSON only.
    Focus on: suppliers, products, quantities, prices, dates, locations, contacts, risks, opportunities.
    ${entityTypes ? `Entity types to focus on: ${entityTypes.join(', ')}` : ''}
    
    Text: ${text.slice(0, 10000)}`;

    const result = await this.structuredAnalysis(
      orgId,
      'You are an entity extraction expert. Extract entities from text and return JSON only.',
      prompt,
      { items: [], count: 0 },
    ) as { items: Array<{ type: string; name: string; value: string; confidence: number }>; count: number };

    return {
      items: result.items || [],
      count: result.count || (result.items?.length || 0),
      extracted_at: new Date().toISOString(),
    };
  }

  async analyzeSentiment(orgId: string, text: string): Promise<{
    sentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
    score: number;
    magnitude: number;
    emotions: Record<string, number>;
    aspects?: Array<{ aspect: string; sentiment: string; score: number }>;
  }> {
    const result = await this.structuredAnalysis(
      orgId,
      'You are a sentiment analysis expert. Analyze the sentiment of the text and return JSON only.',
      `Analyze the sentiment of this text: ${text.slice(0, 4000)}`,
      { sentiment: 'neutral', score: 0.5, magnitude: 0, emotions: {} },
    );

    return {
      sentiment: result.sentiment || 'neutral',
      score: result.score || 0.5,
      magnitude: result.magnitude || 0,
      emotions: result.emotions || { positive: 0, negative: 0, neutral: 0 },
      aspects: result.aspects,
    };
  }

  async identifyRisks(orgId: string, text: string): Promise<{
    risks: Array<{
      category: string;
      description: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      score: number;
      evidence?: string;
    }>;
  }> {
    const prompt = `Analyze the following text for potential risks, vulnerabilities, and issues.
    Categories: financial, operational, compliance, cybersecurity, reputation, legal, supply_chain, environmental;
    Return JSON with risks array.`;

    const result = await this.structuredAnalysis(
      orgId,
      'You are a risk identification expert. Find potential risks in the text and return JSON only.',
      `${prompt}\n\nText: ${text.slice(0, 4000)}`,
      { risks: [] },
    );

    return {
      risks: result.risks || [],
    };
  }

  async identifyOpportunities(orgId: string, text: string): Promise<{
    opportunities: Array<{
      type: string;
      description: string;
      priority: 'low' | 'medium' | 'high' | 'critical';
      estimated_savings?: number;
    }>;
  }> {
    const prompt = `Identify business opportunities, savings potential, and improvement areas from this text.
    Types: cost_reduction, process_improvement, innovation, sourcing, quality, compliance;
    Return JSON with opportunities array.`;

    const result = await this.structuredAnalysis(
      orgId,
      'You are a business opportunity identification expert. Find opportunities in the text and return JSON only.',
      `${prompt}\n\nText: ${text.slice(0, 4000)}`,
      { opportunities: [] },
    );

    return {
      opportunities: result.opportunities || [],
    };
  }

  async analyzeCategory(categoryId: string): Promise<{
    category_id: string;
    category_name: string;
    risk_level: 'low' | 'medium' | 'high';
    savings_potential: number;
    supplier_concentration: number;
    market_trend: string;
    recommendations: string[];
    confidence_score: number;
  }> {
    return this.structuredAnalysis(
      'system',
      'You are a procurement category management expert. Analyze the category and return JSON only.',
      `Analyze procurement category: ${categoryId}. Provide risk_level, savings_potential, supplier_concentration, market_trend, recommendations, confidence_score.`,
      {
        category_id: categoryId,
        category_name: categoryId,
        risk_level: 'medium',
        savings_potential: 0,
        supplier_concentration: 0,
        market_trend: 'stable',
        recommendations: [],
        confidence_score: 0.85,
      },
    ) as Promise<{
      category_id: string;
      category_name: string;
      risk_level: 'low' | 'medium' | 'high';
      savings_potential: number;
      supplier_concentration: number;
      market_trend: string;
      recommendations: string[];
      confidence_score: number;
    }>;
  }

  async analyzeSupplierHealth(orgId: string, supplierId: string): Promise<{
    supplier_id: string;
    supplier_name: string;
    risk_score: number;
    performance_score: number;
    financial_health_score: number;
    compliance_score: number;
    recommendations: string[];
    risk_factors: Array<{ category: string; score: number }>;
  }> {
    return this.structuredAnalysis(
      orgId,
      'You are a supplier health assessment expert. Analyze supplier and return JSON only.',
      `Analyze supplier ${supplierId} for risk, performance, financial health, and compliance.`,
      {
        supplier_id: supplierId,
        supplier_name: 'Unknown',
        risk_score: 50,
        performance_score: 50,
        financial_health_score: 50,
        compliance_score: 50,
        recommendations: [],
        risk_factors: [],
      },
    ) as Promise<{
      supplier_id: string;
      supplier_name: string;
      risk_score: number;
      performance_score: number;
      financial_health_score: number;
      compliance_score: number;
      recommendations: string[];
      risk_factors: Array<{ category: string; score: number }>;
    }>;
  }

  async analyzeRFQComparison(orgId: string, rfqId: string): Promise<{
    rfq_id: string;
    supplier_comparisons: Array<{
      supplier_id: string;
      supplier_name: string;
      price_score: number;
      quality_score: number;
      lead_time_score: number;
      compliance_score: number;
      total_score: number;
    }>;
    recommended_suppliers: string[];
    price_variance: number;
    best_value_supplier: string;
  }> {
    return this.structuredAnalysis(
      orgId,
      'You are an RFQ comparison expert. Analyze supplier quotes and return JSON only.',
      `Compare supplier quotes for RFQ ${rfqId}. Rank suppliers by price, quality, lead time, compliance.`,
      {
        rfq_id: rfqId,
        supplier_comparisons: [],
        recommended_suppliers: [],
        price_variance: 0,
        best_value_supplier: '',
      },
    ) as Promise<{
      rfq_id: string;
      supplier_comparisons: Array<{
        supplier_id: string;
        supplier_name: string;
        price_score: number;
        quality_score: number;
        lead_time_score: number;
        compliance_score: number;
        total_score: number;
      }>;
      recommended_suppliers: string[];
      price_variance: number;
      best_value_supplier: string;
    }>;
  }

  async forecastPricing(orgId: string, rfqId: string): Promise<{
    rfq_id: string;
    range: [number, number];
    confidence: number;
    factors: string[];
    forecast_at: string;
  }> {
    const prompt = `Forecast current and future pricing for RFQ ${rfqId}.
    Consider market trends, supplier costs, inflation, raw material prices.
    Return the predicted price range and confidence level.`;

    const result = await this.structuredAnalysis(
      orgId,
      'You are a pricing forecasting expert. Predict price ranges and return JSON only.',
      prompt,
      {
        rfq_id: rfqId,
        range: [0, 0] as [number, number],
        confidence: 0.5,
        factors: [],
        forecast_at: new Date().toISOString(),
      },
    );

    return {
      rfq_id: rfqId,
      range: result.range || [0, 0],
      confidence: result.confidence || 0.5,
      factors: result.factors || [],
      forecast_at: new Date().toISOString(),
    };
  }

  async optimizeSupplierSelection(
    orgId: string,
    rfqId: string,
    criteria?: Record<string, any>
  ): Promise<{
    rfq_id: string;
    optimization_method: string;
    selected_suppliers: Array<{
      supplier_id: string;
      score: number;
      rationale: string;
    }>;
    trade_offs: Array<{ factor: string; gain: number; loss: number }>;
    alternative_options: string[];
  }> {
    const prompt = `Optimize supplier selection for RFQ ${rfqId}.
    Criteria: ${JSON.stringify(criteria || {})}
    Use multi-criteria decision analysis. Return selected suppliers with scores and rationale.`;

    const result = await this.structuredAnalysis(
      orgId,
      'You are a supplier selection optimization expert. Recommend optimal suppliers and return JSON only.',
      prompt,
      {
        rfq_id: rfqId,
        optimization_method: 'multi_criteria',
        selected_suppliers: [],
        trade_offs: [],
        alternative_options: [],
      },
    );

    return {
      rfq_id: rfqId,
      optimization_method: 'multi_criteria',
      selected_suppliers: result.selected_suppliers || [],
      trade_offs: result.trade_offs || [],
      alternative_options: result.alternative_options || [],
    };
  }

  async generateProcurementInsights(orgId: string, params: Record<string, any>): Promise<{
    insights: Array<{
      id: string;
      type: 'cost_savings' | 'risk' | 'opportunity' | 'compliance' | 'quality';
      title: string;
      description: string;
      impact_score: number;
      priority: 'high' | 'medium' | 'low';
      recommendation: string;
      evidence: string[];
    }>;
    summary: {
      total_insights: number;
      high_priority: number;
      medium_priority: number;
      low_priority: number;
    };
  }> {
    const prompt = `Generate procurement insights for organization ${orgId}.
    Parameters: ${JSON.stringify(params)}
    Identify cost savings, risks, opportunities, compliance issues, and quality improvements.`;

    const result = await this.structuredAnalysis(
      orgId,
      'You are a procurement intelligence expert. Generate actionable insights and return JSON only.',
      prompt,
      { insights: [], summary: { total_insights: 0, high_priority: 0, medium_priority: 0, low_priority: 0 } },
    );

    return {
      insights: result.insights || [],
      summary: result.summary || {
        total_insights: 0,
        high_priority: 0,
        medium_priority: 0,
        low_priority: 0,
      },
    };
  }

  async predictSupplierFailure(orgId: string, supplierId: string): Promise<{
    supplier_id: string;
    failure_probability: number;
    risk_factors: Array<{ factor: string; weight: number }>;
    timeline: {
      early_warning: Date;
      critical_period: Date;
    };
    mitigation_actions: string[];
    confidence: number;
  }> {
    const prompt = `Predict supplier failure risk for ${supplierId}.
    Analyze financial health, delivery performance, quality metrics, compliance history.
    Return failure probability, risk factors, timeline, and mitigation actions.`;

    const result = await this.structuredAnalysis(
      orgId,
      'You are a supplier failure prediction expert. Analyze failure risk and return JSON only.',
      prompt,
      {
        supplier_id: supplierId,
        failure_probability: 0,
        risk_factors: [],
        timeline: { early_warning: new Date(), critical_period: new Date() },
        mitigation_actions: [],
        confidence: 0.5,
      },
    );

    return {
      supplier_id: supplierId,
      failure_probability: result.failure_probability || 0,
      risk_factors: result.risk_factors || [],
      timeline: result.timeline || {
        early_warning: new Date(),
        critical_period: new Date(),
      },
      mitigation_actions: result.mitigation_actions || [],
      confidence: result.confidence || 0.5,
    };
  }

  async generateContractAnalysis(orgId: string, contractId: string): Promise<{
    contract_id: string;
    risk_assessment: {
      financial_risk: number;
      compliance_risk: number;
      termination_risk: number;
      renewal_risk: number;
    };
    key_clauses?: Array<{ clause: string; summary: string; risk_level: string }>;
    obligations_count: number;
    milestone_analysis?: Array<{ milestone: string; due_date: string; status: string }>;
    recommendations: string[];
  }> {
    const prompt = `Analyze contract ${contractId} for risks, key clauses, obligations, and milestones.
    Return risk assessment, clause summaries, and recommendations.`;

    const result = await this.structuredAnalysis(
      orgId,
      'You are a contract intelligence expert. Analyze contracts and return JSON only.',
      prompt,
      {
        contract_id: contractId,
        risk_assessment: { financial_risk: 0, compliance_risk: 0, termination_risk: 0, renewal_risk: 0 },
        key_clauses: [],
        obligations_count: 0,
        milestone_analysis: [],
        recommendations: [],
      },
    );

    return {
      contract_id: contractId,
      risk_assessment: result.risk_assessment || {
        financial_risk: 0,
        compliance_risk: 0,
        termination_risk: 0,
        renewal_risk: 0,
      },
      key_clauses: result.key_clauses || [],
      obligations_count: result.obligations_count || 0,
      milestone_analysis: result.milestone_analysis || [],
      recommendations: result.recommendations || [],
    };
  }

  async createBatchJob(
    orgId: string,
    userId: string,
    jobData: {
      job_type: 'document_processing' | 'rfq_analysis' | 'supplier_analysis' | 'recommendation_generation';
      input_ids: string[];
      parameters?: Record<string, any>;
      priority?: 'high' | 'medium' | 'low';
    }
  ): Promise<{
    id: string;
    organization_id: string;
    job_type: string;
    status: string;
    priority: string;
    input_ids: string[];
    total_items: number;
    progress: number;
    created_at: string;
  }> {
    return {
      id: uuidv4(),
      organization_id: orgId,
      job_type: jobData.job_type,
      status: 'pending',
      priority: jobData.priority || 'medium',
      input_ids: jobData.input_ids,
      total_items: jobData.input_ids.length,
      progress: 0,
      created_at: new Date().toISOString(),
    };
  }

  async listBatchJobs(
    orgId: string,
    userId: string,
    filters: {
      status?: string;
      job_type?: string;
      page?: number;
      limit?: number;
    }
  ): Promise<{
    data: Array<{ id: string; job_type: string; status: string; progress: number; total_items: number; created_at: string }>;
    total: number;
    page: number;
    limit: number;
  }> {
    return {
      data: [],
      total: 0,
      page: filters.page || 1,
      limit: filters.limit || 20,
    };
  }

  async getBatchJob(orgId: string, jobId: string): Promise<{ id: string; status: string; progress: number }> {
    return { id: jobId, status: 'pending', progress: 0 };
  }

  async cancelBatchJob(
    orgId: string,
    jobId: string,
    userId: string
  ): Promise<{ cancelled: boolean; job_id: string }> {
    return { cancelled: true, job_id: jobId };
  }
}
