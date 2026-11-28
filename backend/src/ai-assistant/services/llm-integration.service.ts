import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiModelConfigEntity, LlmProvider, ModelType } from '../entities/ai-model-config.entity';
import { ConfigService } from '@nestjs/config';

export interface LlmRequest {
  model: string;
  messages: Array<{ role: string; content: string }>;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  tools?: any[];
  tool_choice?: 'auto' | 'none' | { type: 'function'; function: { name: string } };
  response_format?: { type: 'json_object' | 'text' };
  stream?: boolean;
}

export interface LlmResponse {
  content: string;
  tool_calls?: any[];
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  model: string;
  finish_reason: string;
}

export interface EmbeddingRequest {
  model: string;
  input: string | string[];
  encoding_format?: 'float' | 'base64';
}

export interface EmbeddingResponse {
  embeddings: number[][];
  usage: {
    prompt_tokens: number;
    total_tokens: number;
  };
}

@Injectable()
export class LlmIntegrationService {
  private readonly logger = new Logger(LlmIntegrationService.name);
  private readonly httpClient: any;

  constructor(
    @InjectRepository(AiModelConfigEntity)
    private readonly modelConfigRepo: Repository<AiModelConfigEntity>,
    private readonly configService: ConfigService,
  ) {
    // Dynamic import for fetch - using native fetch in Node 18+
    this.httpClient = globalThis.fetch;
  }

  async chatCompletion(
    modelConfig: AiModelConfigEntity,
    request: LlmRequest,
  ): Promise<LlmResponse> {
    const provider = modelConfig.provider;
    const apiConfig = modelConfig.api_config || {};

    switch (provider) {
      case LlmProvider.OPENAI:
        return this.callOpenAI(modelConfig, request);
      case LlmProvider.ANTHROPIC:
        return this.callAnthropic(modelConfig, request);
      case LlmProvider.GOOGLE:
        return this.callGoogle(modelConfig, request);
      case LlmProvider.AZURE:
        return this.callAzure(modelConfig, request);
      case LlmProvider.LOCAL:
        return this.callLocal(modelConfig, request);
      default:
        throw new Error(`Unsupported provider: ${provider}`);
    }
  }

  async createEmbedding(
    modelConfig: AiModelConfigEntity,
    request: EmbeddingRequest,
  ): Promise<EmbeddingResponse> {
    const provider = modelConfig.provider;

    switch (provider) {
      case LlmProvider.OPENAI:
        return this.createOpenAIEmbedding(modelConfig, request);
      case LlmProvider.LOCAL:
        return this.createLocalEmbedding(modelConfig, request);
      default:
        throw new Error(`Embeddings not supported for provider: ${provider}`);
    }
  }

  private async callOpenAI(modelConfig: AiModelConfigEntity, request: LlmRequest): Promise<LlmResponse> {
    const apiKey = modelConfig.api_config?.api_key || this.configService.get('OPENAI_API_KEY');
    const baseUrl = modelConfig.api_config?.base_url || 'https://api.openai.com/v1';

    if (!apiKey) {
      throw new Error('OpenAI API key not configured');
    }

    const response = await this.httpClient(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelConfig.model_id,
        messages: request.messages,
        temperature: request.temperature ?? modelConfig.parameters?.temperature ?? 0.7,
        max_tokens: request.max_tokens ?? modelConfig.parameters?.max_tokens ?? 4096,
        top_p: request.top_p ?? modelConfig.parameters?.top_p ?? 1,
        frequency_penalty: request.frequency_penalty ?? 0,
        presence_penalty: request.presence_penalty ?? 0,
        tools: request.tools,
        tool_choice: request.tool_choice,
        response_format: request.response_format,
        stream: request.stream ?? false,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`OpenAI API error: ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return {
      content: data.choices[0]?.message?.content || '',
      tool_calls: data.choices[0]?.message?.tool_calls,
      usage: data.usage,
      model: data.model,
      finish_reason: data.choices[0]?.finish_reason,
    };
  }

  private async callAnthropic(modelConfig: AiModelConfigEntity, request: LlmRequest): Promise<LlmResponse> {
    const apiKey = modelConfig.api_config?.api_key || this.configService.get('ANTHROPIC_API_KEY');
    const baseUrl = modelConfig.api_config?.base_url || 'https://api.anthropic.com/v1';

    if (!apiKey) {
      throw new Error('Anthropic API key not configured');
    }

    // Convert messages to Anthropic format
    const systemMessage = request.messages.find((m) => m.role === 'system');
    const messages = request.messages.filter((m) => m.role !== 'system');

    const response = await this.httpClient(`${baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: modelConfig.model_id,
        system: systemMessage?.content,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        temperature: request.temperature ?? modelConfig.parameters?.temperature ?? 0.7,
        max_tokens: request.max_tokens ?? modelConfig.parameters?.max_tokens ?? 4096,
        top_p: request.top_p ?? modelConfig.parameters?.top_p ?? 1,
        tools: request.tools,
        tool_choice: request.tool_choice,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Anthropic API error: ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return {
      content: data.content[0]?.text || '',
      tool_calls: data.content.filter((c: any) => c.type === 'tool_use'),
      usage: {
        prompt_tokens: data.usage?.input_tokens || 0,
        completion_tokens: data.usage?.output_tokens || 0,
        total_tokens: (data.usage?.input_tokens || 0) + (data.usage?.output_tokens || 0),
      },
      model: data.model,
      finish_reason: data.stop_reason,
    };
  }

  private async callGoogle(modelConfig: AiModelConfigEntity, request: LlmRequest): Promise<LlmResponse> {
    const apiKey = modelConfig.api_config?.api_key || this.configService.get('GOOGLE_API_KEY');
    const baseUrl = modelConfig.api_config?.base_url || 'https://generativelanguage.googleapis.com/v1beta';

    if (!apiKey) {
      throw new Error('Google API key not configured');
    }

    const response = await this.httpClient(`${baseUrl}/models/${modelConfig.model_id}:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: request.messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: {
          temperature: request.temperature ?? modelConfig.parameters?.temperature ?? 0.7,
          maxOutputTokens: request.max_tokens ?? modelConfig.parameters?.max_tokens ?? 4096,
          topP: request.top_p ?? modelConfig.parameters?.top_p ?? 1,
        },
        tools: request.tools,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Google API error: ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return {
      content: data.candidates[0]?.content?.parts[0]?.text || '',
      usage: {
        prompt_tokens: data.usageMetadata?.promptTokenCount || 0,
        completion_tokens: data.usageMetadata?.candidatesTokenCount || 0,
        total_tokens: data.usageMetadata?.totalTokenCount || 0,
      },
      model: modelConfig.model_id,
      finish_reason: data.candidates[0]?.finishReason || 'STOP',
    };
  }

  private async callAzure(modelConfig: AiModelConfigEntity, request: LlmRequest): Promise<LlmResponse> {
    const apiKey = modelConfig.api_config?.api_key || this.configService.get('AZURE_OPENAI_API_KEY');
    const endpoint = modelConfig.api_config?.endpoint || this.configService.get('AZURE_OPENAI_ENDPOINT');
    const deployment = modelConfig.api_config?.deployment || modelConfig.model_id;
    const apiVersion = modelConfig.api_config?.api_version || '2024-02-15-preview';

    if (!apiKey || !endpoint) {
      throw new Error('Azure OpenAI configuration incomplete');
    }

    const response = await this.httpClient(
      `${endpoint}/openai/deployments/${deployment}/chat/completions?api-version=${apiVersion}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-key': apiKey,
        },
        body: JSON.stringify({
          messages: request.messages,
          temperature: request.temperature ?? modelConfig.parameters?.temperature ?? 0.7,
          max_tokens: request.max_tokens ?? modelConfig.parameters?.max_tokens ?? 4096,
          top_p: request.top_p ?? modelConfig.parameters?.top_p ?? 1,
          tools: request.tools,
          tool_choice: request.tool_choice,
        }),
      },
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Azure OpenAI API error: ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return {
      content: data.choices[0]?.message?.content || '',
      tool_calls: data.choices[0]?.message?.tool_calls,
      usage: data.usage,
      model: deployment,
      finish_reason: data.choices[0]?.finish_reason,
    };
  }

  private async callLocal(modelConfig: AiModelConfigEntity, request: LlmRequest): Promise<LlmResponse> {
    const baseUrl = modelConfig.api_config?.base_url || 'http://localhost:11434';

    const response = await this.httpClient(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelConfig.model_id,
        messages: request.messages,
        temperature: request.temperature ?? modelConfig.parameters?.temperature ?? 0.7,
        max_tokens: request.max_tokens ?? modelConfig.parameters?.max_tokens ?? 4096,
        stream: false,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Local LLM API error: ${error.error || response.statusText}`);
    }

    const data = await response.json();
    return {
      content: data.message?.content || '',
      usage: {
        prompt_tokens: data.prompt_eval_count || 0,
        completion_tokens: data.eval_count || 0,
        total_tokens: (data.prompt_eval_count || 0) + (data.eval_count || 0),
      },
      model: modelConfig.model_id,
      finish_reason: data.done_reason || 'stop',
    };
  }

  private async createOpenAIEmbedding(
    modelConfig: AiModelConfigEntity,
    request: EmbeddingRequest,
  ): Promise<EmbeddingResponse> {
    const apiKey = modelConfig.api_config?.api_key || this.configService.get('OPENAI_API_KEY');
    const baseUrl = modelConfig.api_config?.base_url || 'https://api.openai.com/v1';

    if (!apiKey) {
      throw new Error('OpenAI API key not configured');
    }

    const response = await this.httpClient(`${baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelConfig.model_id,
        input: request.input,
        encoding_format: request.encoding_format,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`OpenAI Embeddings API error: ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return {
      embeddings: data.data.map((d: any) => d.embedding),
      usage: data.usage,
    };
  }

  private async createLocalEmbedding(
    modelConfig: AiModelConfigEntity,
    request: EmbeddingRequest,
  ): Promise<EmbeddingResponse> {
    const baseUrl = modelConfig.api_config?.base_url || 'http://localhost:11434';

    const inputs = Array.isArray(request.input) ? request.input : [request.input];
    const embeddings: number[][] = [];

    for (const input of inputs) {
      const response = await this.httpClient(`${baseUrl}/api/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: modelConfig.model_id,
          prompt: input,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`Local Embeddings API error: ${error.error || response.statusText}`);
      }

      const data = await response.json();
      embeddings.push(data.embedding);
    }

    return {
      embeddings,
      usage: { prompt_tokens: 0, total_tokens: 0 },
    };
  }

  async getAvailableModels(organizationId?: string): Promise<AiModelConfigEntity[]> {
    const where: any = { status: 'active' };
    if (organizationId) {
      where.organization_id = organizationId;
    } else {
      where.organization_id = null;
    }
    return this.modelConfigRepo.find({
      where,
      order: { priority: 'DESC', is_default: 'DESC' },
    });
  }

  estimateTokens(text: string): number {
    // Rough estimation: ~4 characters per token for English
    return Math.ceil(text.length / 4);
  }

  estimateMessageTokens(messages: Array<{ role: string; content: string }>): number {
    let total = 0;
    for (const msg of messages) {
      total += msg.content.length;
      total += 4; // Role overhead
    }
    return Math.ceil(total / 4);
  }
}