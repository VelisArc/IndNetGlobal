import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EmbeddingModelEntity, EmbeddingProvider, EmbeddingStatus } from '../entities/embedding-model.entity';
import { VectorSearchEntity } from '../entities/vector-search.entity';

export interface EmbeddingRequest {
  texts: string[];
  modelId?: string;
  organizationId: string;
  userId?: string;
}

export interface EmbeddingResponse {
  embeddings: number[][];
  model: string;
  usage: {
    promptTokens: number;
    totalTokens: number;
  };
  latencyMs: number;
}

export interface EmbeddingConfig {
  provider: EmbeddingProvider;
  modelId: string;
  apiKey?: string;
  apiBase?: string;
  organization?: string;
  dimensions?: number;
  batchSize?: number;
  maxRetries?: number;
  timeoutMs?: number;
  credentials?: Record<string, any>;
}

@Injectable()
export class EmbeddingService implements OnModuleInit {
  private readonly logger = new Logger(EmbeddingService.name);
  private modelClients: Map<string, any> = new Map();
  private defaultModel: EmbeddingModelEntity | null = null;

  constructor(
    @InjectRepository(EmbeddingModelEntity)
    private readonly embeddingModelRepo: Repository<EmbeddingModelEntity>,
    @InjectRepository(VectorSearchEntity)
    private readonly vectorSearchRepo: Repository<VectorSearchEntity>,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    try {
      await this.initializeDefaultModels();
      this.logger.log('EmbeddingService initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async initializeDefaultModels() {
    const models = await this.embeddingModelRepo.find({
      where: { status: EmbeddingStatus.ACTIVE },
      order: { isDefault: 'DESC', createdAt: 'ASC' },
    });

    for (const model of models) {
      await this.initializeModelClient(model);
      if (model.isDefault && !this.defaultModel) {
        this.defaultModel = model;
      }
    }

    if (!this.defaultModel && models.length > 0) {
      this.defaultModel = models[0];
    }
  }

  private async initializeModelClient(model: EmbeddingModelEntity) {
    const config: EmbeddingConfig = {
      provider: model.provider as EmbeddingProvider,
      modelId: model.modelId,
      apiKey: model.credentials?.apiKey || this.getDefaultApiKey(model.provider),
      apiBase: model.credentials?.apiBase,
      organization: model.credentials?.organization,
      dimensions: model.dimension,
      batchSize: model.config?.batchSize || 100,
      maxRetries: model.config?.maxRetries || 3,
      timeoutMs: model.config?.timeoutMs || 30000,
    };

    this.modelClients.set(model.id, config);
    this.logger.debug(`Initialized embedding client for model: ${model.name} (${model.id})`);
  }

  private getDefaultApiKey(provider: EmbeddingProvider): string | undefined {
    const keyMap: Record<EmbeddingProvider, string> = {
      [EmbeddingProvider.OPENAI]: this.configService.get('OPENAI_API_KEY'),
      [EmbeddingProvider.COHERE]: this.configService.get('COHERE_API_KEY'),
      [EmbeddingProvider.VOYAGE]: this.configService.get('VOYAGE_API_KEY'),
      [EmbeddingProvider.HUGGINGFACE]: this.configService.get('HUGGINGFACE_API_KEY'),
      [EmbeddingProvider.VERTEX_AI]: this.configService.get('VERTEX_AI_API_KEY'),
      [EmbeddingProvider.AZURE_OPENAI]: this.configService.get('AZURE_OPENAI_API_KEY'),
      [EmbeddingProvider.CUSTOM]: undefined,
    };
    return keyMap[provider];
  }

  async generateEmbeddings(request: EmbeddingRequest): Promise<EmbeddingResponse> {
    const startTime = Date.now();
    const model = request.modelId
      ? await this.embeddingModelRepo.findOne({ where: { id: request.modelId } })
      : this.defaultModel;

    if (!model) {
      throw new Error('No embedding model available');
    }

    const clientConfig = this.modelClients.get(model.id);
    if (!clientConfig) {
      throw new Error(`Model client not initialized: ${model.id}`);
    }

    try {
      let embeddings: number[][];
      let usage = { promptTokens: 0, totalTokens: 0 };

      switch (model.provider) {
        case EmbeddingProvider.OPENAI:
        case EmbeddingProvider.AZURE_OPENAI:
          ({ embeddings, usage } = await this.callOpenAIEmbeddings(request.texts, clientConfig, model));
          break;
        case EmbeddingProvider.COHERE:
          ({ embeddings, usage } = await this.callCohereEmbeddings(request.texts, clientConfig, model));
          break;
        case EmbeddingProvider.VOYAGE:
          ({ embeddings, usage } = await this.callVoyageEmbeddings(request.texts, clientConfig, model));
          break;
        case EmbeddingProvider.HUGGINGFACE:
          ({ embeddings, usage } = await this.callHuggingFaceEmbeddings(request.texts, clientConfig, model));
          break;
        case EmbeddingProvider.VERTEX_AI:
          ({ embeddings, usage } = await this.callVertexAIEmbeddings(request.texts, clientConfig, model));
          break;
        case EmbeddingProvider.CUSTOM:
          ({ embeddings, usage } = await this.callCustomEmbeddings(request.texts, clientConfig, model));
          break;
        default:
          throw new Error(`Unsupported provider: ${model.provider}`);
      }

      const latencyMs = Date.now() - startTime;

      await this.embeddingModelRepo.increment({ id: model.id }, 'totalEmbeddingsGenerated', request.texts.length);
      await this.embeddingModelRepo.update(model.id, { lastUsedAt: new Date() });

      return {
        embeddings,
        model: model.modelId,
        usage,
        latencyMs,
      };
    } catch (error) {
      this.logger.error(`Embedding generation failed for model ${model.id}:`, error);
      throw error;
    }
  }

  private async callOpenAIEmbeddings(
    texts: string[],
    config: EmbeddingConfig,
    model: EmbeddingModelEntity,
  ): Promise<{ embeddings: number[][]; usage: { promptTokens: number; totalTokens: number } }> {
    const batchSize = config.batchSize || 100;
    const allEmbeddings: number[][] = [];
    let totalPromptTokens = 0;

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const response = await fetch(`${config.apiBase || 'https://api.openai.com/v1'}/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey}`,
          ...(config.organization ? { 'OpenAI-Organization': config.organization } : {}),
        },
        body: JSON.stringify({
          model: config.modelId,
          input: batch,
          encoding_format: 'float',
          dimensions: config.dimensions,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`OpenAI API error: ${JSON.stringify(error)}`);
      }

      const data = await response.json();
      allEmbeddings.push(...data.data.map((d: any) => d.embedding));
      totalPromptTokens += data.usage?.prompt_tokens || 0;
    }

    return {
      embeddings: allEmbeddings,
      usage: { promptTokens: totalPromptTokens, totalTokens: totalPromptTokens },
    };
  }

  private async callCohereEmbeddings(
    texts: string[],
    config: EmbeddingConfig,
    model: EmbeddingModelEntity,
  ): Promise<{ embeddings: number[][]; usage: { promptTokens: number; totalTokens: number } }> {
    const batchSize = config.batchSize || 96;
    const allEmbeddings: number[][] = [];
    let totalTokens = 0;

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const response = await fetch(`${config.apiBase || 'https://api.cohere.ai/v1'}/embed`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.modelId,
          texts: batch,
          input_type: 'search_document',
          embedding_types: ['float'],
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`Cohere API error: ${JSON.stringify(error)}`);
      }

      const data = await response.json();
      allEmbeddings.push(...data.embeddings.float);
      totalTokens += data.meta?.billed_units?.input_tokens || 0;
    }

    return {
      embeddings: allEmbeddings,
      usage: { promptTokens: totalTokens, totalTokens },
    };
  }

  private async callVoyageEmbeddings(
    texts: string[],
    config: EmbeddingConfig,
    model: EmbeddingModelEntity,
  ): Promise<{ embeddings: number[][]; usage: { promptTokens: number; totalTokens: number } }> {
    const batchSize = config.batchSize || 128;
    const allEmbeddings: number[][] = [];
    let totalTokens = 0;

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const response = await fetch(`${config.apiBase || 'https://api.voyageai.com/v1'}/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.modelId,
          input: batch,
          input_type: 'document',
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`Voyage API error: ${JSON.stringify(error)}`);
      }

      const data = await response.json();
      allEmbeddings.push(...data.data.map((d: any) => d.embedding));
      totalTokens += data.usage?.total_tokens || 0;
    }

    return {
      embeddings: allEmbeddings,
      usage: { promptTokens: totalTokens, totalTokens },
    };
  }

  private async callHuggingFaceEmbeddings(
    texts: string[],
    config: EmbeddingConfig,
    model: EmbeddingModelEntity,
  ): Promise<{ embeddings: number[][]; usage: { promptTokens: number; totalTokens: number } }> {
    const response = await fetch(
      `${config.apiBase || 'https://api-inference.huggingface.co'}/pipeline/feature-extraction/${config.modelId}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          inputs: texts,
          options: { wait_for_model: true },
        }),
      },
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`HuggingFace API error: ${JSON.stringify(error)}`);
    }

    const embeddings = await response.json();
    return {
      embeddings: Array.isArray(embeddings[0]) ? embeddings : [embeddings],
      usage: { promptTokens: texts.join(' ').length / 4, totalTokens: texts.join(' ').length / 4 },
    };
  }

  private async callVertexAIEmbeddings(
    texts: string[],
    config: EmbeddingConfig,
    model: EmbeddingModelEntity,
  ): Promise<{ embeddings: number[][]; usage: { promptTokens: number; totalTokens: number } }> {
    const projectId = config.credentials?.projectId;
    const location = config.credentials?.location || 'us-central1';
    const accessToken = await this.getVertexAccessToken();

    const response = await fetch(
      `https://${location}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${location}/publishers/google/models/${config.modelId}:predict`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          instances: texts.map(text => ({ content: text })),
          parameters: { outputDimensionality: config.dimensions },
        }),
      },
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Vertex AI API error: ${JSON.stringify(error)}`);
    }

    const data = await response.json();
    return {
      embeddings: data.predictions.map((p: any) => p.embeddings.values),
      usage: { promptTokens: 0, totalTokens: 0 },
    };
  }

  private async getVertexAccessToken(): Promise<string> {
    // Implementation would use Google Auth Library
    return this.configService.get('VERTEX_AI_ACCESS_TOKEN') || '';
  }

  private async callCustomEmbeddings(
    texts: string[],
    config: EmbeddingConfig,
    model: EmbeddingModelEntity,
  ): Promise<{ embeddings: number[][]; usage: { promptTokens: number; totalTokens: number } }> {
    const response = await fetch(config.apiBase!, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { 'Authorization': `Bearer ${config.apiKey}` } : {}),
        ...(config.credentials?.headers || {}),
      },
      body: JSON.stringify({
        texts,
        model: config.modelId,
        ...config.credentials?.extraParams,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Custom embedding API error: ${JSON.stringify(error)}`);
    }

    const data = await response.json();
    return {
      embeddings: data.embeddings,
      usage: { promptTokens: data.usage?.prompt_tokens || 0, totalTokens: data.usage?.total_tokens || 0 },
    };
  }

  async getAvailableModels(organizationId: string): Promise<EmbeddingModelEntity[]> {
    return this.embeddingModelRepo.find({
      where: { organizationId, status: EmbeddingStatus.ACTIVE },
      order: { isDefault: 'DESC', name: 'ASC' },
    });
  }

  async createModel(
    organizationId: string,
    data: Partial<EmbeddingModelEntity> & { name: string; provider: EmbeddingProvider; modelId: string; dimension: number },
  ): Promise<EmbeddingModelEntity> {
    const model = this.embeddingModelRepo.create({
      ...data,
      organizationId,
      status: EmbeddingStatus.ACTIVE,
    });
    const saved = await this.embeddingModelRepo.save(model);
    await this.initializeModelClient(saved);
    return saved;
  }

  async updateModel(id: string, data: Partial<EmbeddingModelEntity>): Promise<EmbeddingModelEntity> {
    await this.embeddingModelRepo.update(id, data);
    const model = await this.embeddingModelRepo.findOne({ where: { id } });
    if (model) {
      await this.initializeModelClient(model);
    }
    return model!;
  }

  async deleteModel(id: string): Promise<void> {
    this.modelClients.delete(id);
    await this.embeddingModelRepo.update(id, { status: EmbeddingStatus.DEPRECATED });
  }

  async setDefaultModel(organizationId: string, modelId: string): Promise<void> {
    await this.embeddingModelRepo.update({ organizationId }, { isDefault: false });
    await this.embeddingModelRepo.update({ id: modelId, organizationId }, { isDefault: true });
    const model = await this.embeddingModelRepo.findOne({ where: { id: modelId } });
    if (model) {
      this.defaultModel = model;
    }
  }

  async estimateTokens(texts: string[], modelId?: string): Promise<number> {
    const model = modelId
      ? await this.embeddingModelRepo.findOne({ where: { id: modelId } })
      : this.defaultModel;

    if (!model) return texts.join(' ').length / 4;

    const avgCharsPerToken = 4;
    return texts.reduce((sum, t) => sum + t.length, 0) / avgCharsPerToken;
  }

  async healthCheck(modelId?: string): Promise<{ healthy: boolean; latencyMs?: number; error?: string }> {
    const model = modelId
      ? await this.embeddingModelRepo.findOne({ where: { id: modelId } })
      : this.defaultModel;

    if (!model) return { healthy: false, error: 'No model available' };

    const startTime = Date.now();
    try {
      await this.generateEmbeddings({ texts: ['health check'], modelId: model.id, organizationId: model.organizationId });
      return { healthy: true, latencyMs: Date.now() - startTime };
    } catch (error) {
      return { healthy: false, error: error.message, latencyMs: Date.now() - startTime };
    }
  }
}