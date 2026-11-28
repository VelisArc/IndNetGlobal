import {
  Injectable,
  Logger,
  BadRequestException,
  ServiceUnavailableException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import {
  LLMConversation,
  LLMMessage,
  LLMProvider,
  LLMModel,
  MessageRole,
  ConversationStatus,
  ChatCompletionRequest,
  ChatCompletionResponse,
} from '../entities/llm-conversation.entity';
import { AIAgent } from '../entities/ai-agent.entity';
import { PromptTemplate } from '../entities/prompt-template.entity';
import * as crypto from 'crypto';
import { User } from '../../iam/entities/user.entity';

interface DefaultModelConfig {
  organization_id: string;
  user_id: string;
  provider: LLMProvider;
  model_id: LLMModel;
}

interface CompatibleChatRequest extends Partial<ChatCompletionRequest> {
  organizationId?: string;
  userId?: string;
  maxTokens?: number;
  messages: ChatCompletionRequest['messages'];
}

interface LLMProviderClient {
  name: string;
  chatCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse>;
  streamChatCompletion(request: ChatCompletionRequest): AsyncGenerator<ChatCompletionResponse>;
  estimateCost(promptTokens: number, completionTokens: number, model: LLMModel): number;
  getMaxTokens(model: LLMModel): number;
}

@Injectable()
export class LLMService {
  private readonly logger = new Logger(LLMService.name);
  private providers: Map<string, LLMProviderClient> = new Map();
  private defaultProvider = LLMProvider.OPENAI;
  private defaultModel = LLMModel.GPT_4O_MINI;

  constructor(
    @InjectRepository(LLMConversation)
    private readonly conversationRepo: Repository<LLMConversation>,
    @InjectRepository(LLMMessage)
    private readonly messageRepo: Repository<LLMMessage>,
    @InjectRepository(AIAgent)
    private readonly agentRepo: Repository<AIAgent>,
    @InjectRepository(PromptTemplate)
    private readonly promptTemplateRepo: Repository<PromptTemplate>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
  ) {
    this.initializeProviders();
  }

  async getDefaultModel(
    organizationId: string,
    _purpose: 'chat' | 'embedding' = 'chat',
  ): Promise<DefaultModelConfig | null> {
    const user = await this.userRepo.findOne({
      where: { organization_id: organizationId },
      select: ['id'],
      order: { created_at: 'ASC' },
    });
    if (!user) return null;
    return {
      organization_id: organizationId,
      user_id: user.id,
      provider: this.defaultProvider,
      model_id: this.defaultModel,
    };
  }

  private initializeProviders() {
    // OpenAI Provider
    this.providers.set('openai', {
      name: 'openai',
      async chatCompletion(request: ChatCompletionRequest) {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) throw new Error('OPENAI_API_KEY not configured');

        const messages = request.messages.map(m => ({
          role: m.role,
          content: m.content,
          ...(m.name && { name: m.name }),
          ...(m.tool_calls && { tool_calls: m.tool_calls }),
          ...(m.tool_call_id && { tool_call_id: m.tool_call_id }),
        }));

        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: request.model,
            messages,
            temperature: request.temperature ?? 0.7,
            max_tokens: request.max_tokens,
            top_p: request.top_p ?? 1,
            tools: request.tools,
            tool_choice: request.tool_choice,
            stream: false,
            response_format: request.response_format,
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(`OpenAI API error: ${error.error?.message || response.statusText}`);
        }

        const data = await response.json();
        const choice = data.choices[0];
        const usage = data.usage;

        return {
          id: data.id,
          conversation_id: request.conversation_id || '',
          message: {
            id: crypto.randomUUID(),
            conversation_id: request.conversation_id || '',
            role: MessageRole.ASSISTANT,
            content: choice.message.content || '',
            tool_calls: choice.message.tool_calls,
            prompt_tokens: usage.prompt_tokens,
            completion_tokens: usage.completion_tokens,
            total_tokens: usage.total_tokens,
            estimated_cost_usd: this.estimateCost(usage.prompt_tokens, usage.completion_tokens, request.model as LLMModel),
          } as LLMMessage,
          usage: {
            prompt_tokens: usage.prompt_tokens,
            completion_tokens: usage.completion_tokens,
            total_tokens: usage.total_tokens,
            estimated_cost_usd: this.estimateCost(usage.prompt_tokens, usage.completion_tokens, request.model as LLMModel),
          },
          finish_reason: choice.finish_reason,
        };
      },
      async *streamChatCompletion(request: ChatCompletionRequest) {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) throw new Error('OPENAI_API_KEY not configured');

        const messages = request.messages.map(m => ({
          role: m.role,
          content: m.content,
          ...(m.name && { name: m.name }),
        }));

        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: request.model,
            messages,
            temperature: request.temperature ?? 0.7,
            max_tokens: request.max_tokens,
            top_p: request.top_p ?? 1,
            tools: request.tools,
            tool_choice: request.tool_choice,
            stream: true,
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(`OpenAI API error: ${error.error?.message || response.statusText}`);
        }

        const reader = response.body?.getReader();
        if (!reader) throw new Error('No response body');

        let accumulatedContent = '';
        let toolCalls: any[] = [];
        let finishReason = '';
        let usage: any = null;

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = new TextDecoder().decode(value);
            const lines = chunk.split('\n').filter(line => line.trim());

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                const data = line.slice(6);
                if (data === '[DONE]') continue;

                try {
                  const parsed = JSON.parse(data);
                  const choice = parsed.choices[0];

                  if (choice.delta?.content) {
                    accumulatedContent += choice.delta.content;
                  }
                  if (choice.delta?.tool_calls) {
                    toolCalls = choice.delta.tool_calls;
                  }
                  if (choice.finish_reason) {
                    finishReason = choice.finish_reason;
                  }
                  if (parsed.usage) {
                    usage = parsed.usage;
                  }

                  yield {
                    id: parsed.id,
                    conversation_id: request.conversation_id || '',
                    message: {
                      id: crypto.randomUUID(),
                      conversation_id: request.conversation_id || '',
                      role: MessageRole.ASSISTANT,
                      content: accumulatedContent,
                      tool_calls: toolCalls.length > 0 ? toolCalls : undefined,
                      prompt_tokens: usage?.prompt_tokens || 0,
                      completion_tokens: usage?.completion_tokens || 0,
                      total_tokens: usage?.total_tokens || 0,
                      estimated_cost_usd: usage ? this.estimateCost(usage.prompt_tokens, usage.completion_tokens, request.model as LLMModel) : 0,
                    } as LLMMessage,
                    usage: usage ? {
                      prompt_tokens: usage.prompt_tokens,
                      completion_tokens: usage.completion_tokens,
                      total_tokens: usage.total_tokens,
                      estimated_cost_usd: this.estimateCost(usage.prompt_tokens, usage.completion_tokens, request.model as LLMModel),
                    } : { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, estimated_cost_usd: 0 },
                    finish_reason: finishReason || 'in_progress',
                  };
                } catch (e) {
                  // Ignore parse errors for incomplete chunks
                }
              }
            }
          }
        } finally {
          reader.releaseLock();
        }
      },
      estimateCost(promptTokens: number, completionTokens: number, model: LLMModel) {
        const rates: Partial<Record<LLMModel, { input: number; output: number }>> = {
          [LLMModel.GPT_4O]: { input: 2.50 / 1e6, output: 10.00 / 1e6 },
          [LLMModel.GPT_4O_MINI]: { input: 0.15 / 1e6, output: 0.60 / 1e6 },
          [LLMModel.GPT_4_TURBO]: { input: 10.00 / 1e6, output: 30.00 / 1e6 },
          [LLMModel.GPT_3_5_TURBO]: { input: 0.50 / 1e6, output: 1.50 / 1e6 },
          [LLMModel.CLAUDE_3_5_SONNET]: { input: 3.00 / 1e6, output: 15.00 / 1e6 },
          [LLMModel.CLAUDE_3_OPUS]: { input: 15.00 / 1e6, output: 75.00 / 1e6 },
          [LLMModel.CLAUDE_3_HAIKU]: { input: 0.25 / 1e6, output: 1.25 / 1e6 },
          [LLMModel.GEMINI_1_5_PRO]: { input: 1.25 / 1e6, output: 5.00 / 1e6 },
          [LLMModel.GEMINI_1_5_FLASH]: { input: 0.075 / 1e6, output: 0.30 / 1e6 },
          [LLMModel.COMMAND_R_PLUS]: { input: 2.50 / 1e6, output: 10.00 / 1e6 },
          [LLMModel.COMMAND_R]: { input: 0.50 / 1e6, output: 1.50 / 1e6 },
          [LLMModel.MISTRAL_LARGE]: { input: 4.00 / 1e6, output: 12.00 / 1e6 },
          [LLMModel.MISTRAL_MEDIUM]: { input: 2.70 / 1e6, output: 8.10 / 1e6 },
          [LLMModel.LLAMA_3_1_405B]: { input: 5.00 / 1e6, output: 15.00 / 1e6 },
          [LLMModel.LLAMA_3_1_70B]: { input: 0.90 / 1e6, output: 0.90 / 1e6 },
          [LLMModel.LLAMA_3_1_8B]: { input: 0.10 / 1e6, output: 0.10 / 1e6 },
          [LLMModel.CUSTOM]: { input: 0, output: 0 },
        };
        const rate = rates[model] || rates[LLMModel.GPT_4O_MINI];
        return promptTokens * rate.input + completionTokens * rate.output;
      },
      getMaxTokens(model: LLMModel) {
        const limits: Record<LLMModel, number> = {
          [LLMModel.GPT_4O]: 128000,
          [LLMModel.GPT_4O_MINI]: 128000,
          [LLMModel.GPT_4_TURBO]: 128000,
          [LLMModel.GPT_3_5_TURBO]: 16385,
          [LLMModel.CLAUDE_3_5_SONNET]: 200000,
          [LLMModel.CLAUDE_3_OPUS]: 200000,
          [LLMModel.CLAUDE_3_HAIKU]: 200000,
          [LLMModel.GEMINI_1_5_PRO]: 1000000,
          [LLMModel.GEMINI_1_5_FLASH]: 1000000,
          [LLMModel.COMMAND_R_PLUS]: 128000,
          [LLMModel.COMMAND_R]: 128000,
          [LLMModel.MISTRAL_LARGE]: 128000,
          [LLMModel.MISTRAL_MEDIUM]: 32000,
          [LLMModel.LLAMA_3_1_405B]: 128000,
          [LLMModel.LLAMA_3_1_70B]: 128000,
          [LLMModel.LLAMA_3_1_8B]: 128000,
          [LLMModel.CUSTOM]: 4096,
        };
        return limits[model] || 4096;
      },
    });

    // Anthropic Provider
    this.providers.set('anthropic', {
      name: 'anthropic',
      async chatCompletion(request: ChatCompletionRequest) {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (!apiKey) throw new Error('ANTHROPIC_API_KEY not configured');

        const systemMessage = request.messages.find(m => m.role === MessageRole.SYSTEM);
        const messages = request.messages
          .filter(m => m.role !== MessageRole.SYSTEM)
          .map(m => ({
            role: m.role === MessageRole.ASSISTANT ? 'assistant' : 'user',
            content: m.content,
          }));

        const response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'x-api-key': apiKey,
            'Content-Type': 'application/json',
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: request.model,
            messages,
            system: systemMessage?.content,
            temperature: request.temperature ?? 0.7,
            max_tokens: request.max_tokens || 4096,
            top_p: request.top_p ?? 1,
            tools: request.tools,
            tool_choice: request.tool_choice,
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(`Anthropic API error: ${error.error?.message || response.statusText}`);
        }

        const data = await response.json();
        const usage = data.usage;

        return {
          id: data.id,
          conversation_id: request.conversation_id || '',
          message: {
            id: crypto.randomUUID(),
            conversation_id: request.conversation_id || '',
            role: MessageRole.ASSISTANT,
            content: data.content.map((c: any) => c.text).join(''),
            tool_calls: data.content.filter((c: any) => c.type === 'tool_use').map((c: any) => ({
              id: c.id,
              type: 'function',
              function: { name: c.name, arguments: JSON.stringify(c.input) },
            })),
            prompt_tokens: usage.input_tokens,
            completion_tokens: usage.output_tokens,
            total_tokens: usage.input_tokens + usage.output_tokens,
            estimated_cost_usd: this.estimateCost(usage.input_tokens, usage.output_tokens, request.model as LLMModel),
          } as LLMMessage,
          usage: {
            prompt_tokens: usage.input_tokens,
            completion_tokens: usage.output_tokens,
            total_tokens: usage.input_tokens + usage.output_tokens,
            estimated_cost_usd: this.estimateCost(usage.input_tokens, usage.output_tokens, request.model as LLMModel),
          },
          finish_reason: data.stop_reason,
        };
      },
      async *streamChatCompletion(request: ChatCompletionRequest) {
        // Simplified streaming for Anthropic
        const result = await this.chatCompletion(request);
        yield result;
      },
      estimateCost(promptTokens: number, completionTokens: number, model: LLMModel) {
        const rates: Partial<Record<LLMModel, { input: number; output: number }>> = {
          [LLMModel.CLAUDE_3_5_SONNET]: { input: 3.00 / 1e6, output: 15.00 / 1e6 },
          [LLMModel.CLAUDE_3_OPUS]: { input: 15.00 / 1e6, output: 75.00 / 1e6 },
          [LLMModel.CLAUDE_3_HAIKU]: { input: 0.25 / 1e6, output: 1.25 / 1e6 },
          [LLMModel.GPT_4O]: { input: 2.50 / 1e6, output: 10.00 / 1e6 },
          [LLMModel.GPT_4O_MINI]: { input: 0.15 / 1e6, output: 0.60 / 1e6 },
          [LLMModel.CUSTOM]: { input: 0, output: 0 },
        };
        const rate = rates[model] || { input: 3.00 / 1e6, output: 15.00 / 1e6 };
        return promptTokens * rate.input + completionTokens * rate.output;
      },
      getMaxTokens(model: LLMModel) {
        return 200000;
      },
    });

    // Google/Gemini Provider
    this.providers.set('google', {
      name: 'google',
      async chatCompletion(request: ChatCompletionRequest) {
        const apiKey = process.env.GOOGLE_API_KEY;
        if (!apiKey) throw new Error('GOOGLE_API_KEY not configured');

        const messages = request.messages.map(m => ({
          role: m.role === MessageRole.ASSISTANT ? 'model' : 'user',
          parts: [{ text: m.content }],
        }));

        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${request.model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: messages,
              generationConfig: {
                temperature: request.temperature ?? 0.7,
                maxOutputTokens: request.max_tokens,
                topP: request.top_p ?? 1,
              },
              tools: request.tools ? [{ functionDeclarations: request.tools }] : undefined,
            }),
          }
        );

        if (!response.ok) {
          const error = await response.json();
          throw new Error(`Google API error: ${error.error?.message || response.statusText}`);
        }

        const data = await response.json();
        const candidate = data.candidates[0];
        const usage = data.usageMetadata;

        return {
          id: data.responseId || crypto.randomUUID(),
          conversation_id: request.conversation_id || '',
          message: {
            id: crypto.randomUUID(),
            conversation_id: request.conversation_id || '',
            role: MessageRole.ASSISTANT,
            content: candidate.content.parts.map((p: any) => p.text).join(''),
            tool_calls: candidate.content.parts
              .filter((p: any) => p.functionCall)
              .map((p: any) => ({
                id: crypto.randomUUID(),
                type: 'function',
                function: { name: p.functionCall.name, arguments: JSON.stringify(p.functionCall.args) },
              })),
            prompt_tokens: usage?.promptTokenCount || 0,
            completion_tokens: usage?.candidatesTokenCount || 0,
            total_tokens: usage?.totalTokenCount || 0,
            estimated_cost_usd: this.estimateCost(usage?.promptTokenCount || 0, usage?.candidatesTokenCount || 0, request.model as LLMModel),
          } as LLMMessage,
          usage: {
            prompt_tokens: usage?.promptTokenCount || 0,
            completion_tokens: usage?.candidatesTokenCount || 0,
            total_tokens: usage?.totalTokenCount || 0,
            estimated_cost_usd: this.estimateCost(usage?.promptTokenCount || 0, usage?.candidatesTokenCount || 0, request.model as LLMModel),
          },
          finish_reason: candidate.finishReason || 'stop',
        };
      },
      async *streamChatCompletion(request: ChatCompletionRequest) {
        const result = await this.chatCompletion(request);
        yield result;
      },
      estimateCost(promptTokens: number, completionTokens: number, model: LLMModel) {
        const rates: Partial<Record<LLMModel, { input: number; output: number }>> = {
          [LLMModel.GEMINI_1_5_PRO]: { input: 1.25 / 1e6, output: 5.00 / 1e6 },
          [LLMModel.GEMINI_1_5_FLASH]: { input: 0.075 / 1e6, output: 0.30 / 1e6 },
          [LLMModel.CUSTOM]: { input: 0, output: 0 },
        };
        const rate = rates[model] || { input: 0.075 / 1e6, output: 0.30 / 1e6 };
        return promptTokens * rate.input + completionTokens * rate.output;
      },
      getMaxTokens(model: LLMModel) {
        return 1000000;
      },
    });
  }

  private getProvider(name: string): LLMProviderClient {
    const provider = this.providers.get(name);
    if (!provider) {
      throw new ServiceUnavailableException(`LLM provider '${name}' not available`);
    }
    return provider;
  }

  async createConversation(
    organizationId: string,
    userId: string,
    options: {
      title?: string;
      provider?: LLMProvider;
      model?: LLMModel;
      system_prompt?: string;
      tools?: any[];
      tool_choice?: any;
      temperature?: number;
      max_tokens?: number;
      top_p?: number;
    } = {},
  ): Promise<LLMConversation> {
    const conversation = this.conversationRepo.create({
      organization_id: organizationId,
      user_id: userId,
      title: options.title || 'New Conversation',
      provider: options.provider || this.defaultProvider,
      model: options.model || this.defaultModel,
      system_prompt: options.system_prompt ? { template: options.system_prompt, variables: {} } : null,
      tools: options.tools,
      tool_choice: options.tool_choice,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.max_tokens,
      top_p: options.top_p ?? 1,
      status: ConversationStatus.ACTIVE,
    });

    return this.conversationRepo.save(conversation);
  }

  async addMessage(
    conversationId: string,
    message: {
      role: MessageRole;
      content: string;
      name?: string;
      tool_calls?: any[];
      tool_call_id?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<LLMMessage> {
    const conversation = await this.conversationRepo.findOne({ where: { id: conversationId } });
    if (!conversation) throw new NotFoundException('Conversation not found');

    const msg = this.messageRepo.create({
      conversation_id: conversationId,
      role: message.role,
      content: message.content,
      name: message.name,
      tool_calls: message.tool_calls,
      tool_call_id: message.tool_call_id,
      metadata: message.metadata,
    });

    const saved = await this.messageRepo.save(msg);

    // Update conversation last_message_at
    conversation.last_message_at = new Date();
    await this.conversationRepo.save(conversation);

    return saved;
  }

  async chatCompletion(request: ChatCompletionRequest | CompatibleChatRequest): Promise<ChatCompletionResponse>;
  async chatCompletion(modelConfig: DefaultModelConfig, request: CompatibleChatRequest): Promise<ChatCompletionResponse>;
  async chatCompletion(
    requestOrConfig: ChatCompletionRequest | CompatibleChatRequest | DefaultModelConfig,
    legacyRequest?: CompatibleChatRequest,
  ): Promise<ChatCompletionResponse> {
    const input: CompatibleChatRequest = legacyRequest
      ? { ...requestOrConfig, ...legacyRequest }
      : (requestOrConfig as CompatibleChatRequest);
    const organizationId = input.organization_id ?? input.organizationId;
    const userId = input.user_id ?? input.userId;
    if (!organizationId || !userId) {
      throw new BadRequestException('organization_id and user_id are required for chat completion');
    }
    const request: ChatCompletionRequest = {
      ...input,
      organization_id: organizationId,
      user_id: userId,
      provider: input.provider ?? (requestOrConfig as DefaultModelConfig).provider ?? this.defaultProvider,
      model: input.model ?? (requestOrConfig as DefaultModelConfig).model_id ?? this.defaultModel,
      max_tokens: input.max_tokens ?? input.maxTokens,
      messages: input.messages.map((message) => ({
        ...message,
        role: message.role as MessageRole,
      })),
    };
    // Get or create conversation
    let conversation: LLMConversation;
    if (request.conversation_id) {
      conversation = await this.conversationRepo.findOne({ where: { id: request.conversation_id } });
      if (!conversation) throw new NotFoundException('Conversation not found');
    } else {
      conversation = await this.createConversation(request.organization_id, request.user_id, {
        provider: request.provider,
        model: request.model,
        temperature: request.temperature,
        max_tokens: request.max_tokens,
        top_p: request.top_p,
        tools: request.tools,
        tool_choice: request.tool_choice,
        system_prompt: request.system_prompt,
      });
    }

    // Get conversation history
    const messages = await this.messageRepo.find({
      where: { conversation_id: conversation.id },
      order: { created_at: 'ASC' },
      take: (conversation as any).memory_window || 20,
    });

    // Build message array with history
    const allMessages = [
      ...(conversation.system_prompt?.template ? [{ role: MessageRole.SYSTEM, content: conversation.system_prompt.template }] : []),
      ...messages.map(m => ({
        role: m.role,
        content: m.content,
        ...(m.name && { name: m.name }),
        ...(m.tool_calls && { tool_calls: m.tool_calls }),
        ...(m.tool_call_id && { tool_call_id: m.tool_call_id }),
      })),
      ...request.messages,
    ];

    // Call provider
    const provider = this.getProvider(conversation.provider);
    const completionRequest: ChatCompletionRequest = {
      ...request,
      conversation_id: conversation.id,
      messages: allMessages,
      model: conversation.model,
      temperature: request.temperature ?? conversation.temperature,
      max_tokens: request.max_tokens ?? conversation.max_tokens,
      top_p: request.top_p ?? conversation.top_p,
      tools: request.tools ?? conversation.tools,
      tool_choice: request.tool_choice ?? conversation.tool_choice,
    };

    const response = await provider.chatCompletion(completionRequest);

    // Save assistant message
    const assistantMessage = this.messageRepo.create({
      conversation_id: conversation.id,
      role: MessageRole.ASSISTANT,
      content: response.message.content,
      tool_calls: response.message.tool_calls,
      prompt_tokens: response.message.prompt_tokens,
      completion_tokens: response.message.completion_tokens,
      total_tokens: response.message.total_tokens,
      estimated_cost_usd: response.message.estimated_cost_usd,
    });
    await this.messageRepo.save(assistantMessage);

    // Update conversation stats
    conversation.total_prompt_tokens += response.usage.prompt_tokens;
    conversation.total_completion_tokens += response.usage.completion_tokens;
    conversation.total_tokens += response.usage.total_tokens;
    conversation.estimated_cost_usd = Number(conversation.estimated_cost_usd) + response.usage.estimated_cost_usd;
    conversation.last_message_at = new Date();
    await this.conversationRepo.save(conversation);

    return {
      ...response,
      conversation_id: conversation.id,
      content: response.message.content,
    };
  }

  /** Run one model completion without creating a persistent user conversation. */
  async completeStateless(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    if (!request.organization_id || !request.user_id) {
      throw new BadRequestException('organization_id and user_id are required for chat completion');
    }
    if (!Array.isArray(request.messages) || request.messages.length === 0) {
      throw new BadRequestException('At least one message is required for chat completion');
    }

    const user = await this.userRepo.findOne({
      where: {
        id: request.user_id,
        organization_id: request.organization_id,
        status: 'active',
      },
      select: ['id'],
    });
    if (!user) throw new NotFoundException('Active user not found in this organization');

    const providerName = request.provider || this.defaultProvider;
    const model = request.model || this.defaultModel;
    const normalized: ChatCompletionRequest = {
      ...request,
      provider: providerName,
      model,
      stream: false,
    };
    return this.getProvider(providerName).chatCompletion(normalized);
  }

  async *streamChatCompletion(request: ChatCompletionRequest): AsyncGenerator<ChatCompletionResponse> {
    let conversation: LLMConversation;
    if (request.conversation_id) {
      conversation = await this.conversationRepo.findOne({ where: { id: request.conversation_id } });
      if (!conversation) throw new NotFoundException('Conversation not found');
    } else {
      conversation = await this.createConversation(request.organization_id, request.user_id, {
        provider: request.provider,
        model: request.model,
        temperature: request.temperature,
        max_tokens: request.max_tokens,
        top_p: request.top_p,
        tools: request.tools,
        tool_choice: request.tool_choice,
        system_prompt: request.system_prompt,
      });
    }

    const messages = await this.messageRepo.find({
      where: { conversation_id: conversation.id },
      order: { created_at: 'ASC' },
      take: (conversation as any).memory_window || 20,
    });

    const allMessages = [
      ...(conversation.system_prompt?.template ? [{ role: MessageRole.SYSTEM, content: conversation.system_prompt.template }] : []),
      ...messages.map(m => ({
        role: m.role,
        content: m.content,
        ...(m.name && { name: m.name }),
        ...(m.tool_calls && { tool_calls: m.tool_calls }),
        ...(m.tool_call_id && { tool_call_id: m.tool_call_id }),
      })),
      ...request.messages,
    ];

    const provider = this.getProvider(conversation.provider);
    const completionRequest: ChatCompletionRequest = {
      ...request,
      conversation_id: conversation.id,
      messages: allMessages,
      model: conversation.model,
      temperature: request.temperature ?? conversation.temperature,
      max_tokens: request.max_tokens ?? conversation.max_tokens,
      top_p: request.top_p ?? conversation.top_p,
      tools: request.tools ?? conversation.tools,
      tool_choice: request.tool_choice ?? conversation.tool_choice,
    };

    for await (const chunk of provider.streamChatCompletion(completionRequest)) {
      // Save final message when done
      if (chunk.finish_reason !== 'in_progress') {
        const assistantMessage = this.messageRepo.create({
          conversation_id: conversation.id,
          role: MessageRole.ASSISTANT,
          content: chunk.message.content,
          tool_calls: chunk.message.tool_calls,
          prompt_tokens: chunk.message.prompt_tokens,
          completion_tokens: chunk.message.completion_tokens,
          total_tokens: chunk.message.total_tokens,
          estimated_cost_usd: chunk.message.estimated_cost_usd,
        });
        await this.messageRepo.save(assistantMessage);

        conversation.total_prompt_tokens += chunk.usage.prompt_tokens;
        conversation.total_completion_tokens += chunk.usage.completion_tokens;
        conversation.total_tokens += chunk.usage.total_tokens;
        conversation.estimated_cost_usd = Number(conversation.estimated_cost_usd) + chunk.usage.estimated_cost_usd;
        conversation.last_message_at = new Date();
        await this.conversationRepo.save(conversation);
      }

      yield { ...chunk, conversation_id: conversation.id };
    }
  }

  async getConversation(organizationId: string, conversationId: string): Promise<LLMConversation> {
    const conversation = await this.conversationRepo.findOne({
      where: { id: conversationId, organization_id: organizationId },
      relations: ['messages'],
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }

  async listConversations(organizationId: string, userId?: string, page = 1, limit = 20): Promise<{ items: LLMConversation[]; total: number }> {
    const qb = this.conversationRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId: organizationId });

    if (userId) {
      qb.andWhere('c.user_id = :userId', { userId });
    }

    qb.orderBy('c.last_message_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async deleteConversation(organizationId: string, conversationId: string): Promise<void> {
    const conversation = await this.conversationRepo.findOne({
      where: { id: conversationId, organization_id: organizationId },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');

    await this.conversationRepo.remove(conversation);
  }

  async getUsageStats(organizationId: string, from?: Date, to?: Date): Promise<{
    total_conversations: number;
    total_messages: number;
    total_prompt_tokens: number;
    total_completion_tokens: number;
    total_tokens: number;
    total_cost_usd: number;
    by_model: Record<string, { conversations: number; tokens: number; cost: number }>;
    by_provider: Record<string, { conversations: number; tokens: number; cost: number }>;
  }> {
    const qb = this.conversationRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId: organizationId });

    if (from) qb.andWhere('c.created_at >= :from', { from });
    if (to) qb.andWhere('c.created_at <= :to', { to });

    const conversations = await qb.getMany();

    const byModel: Record<string, { conversations: number; tokens: number; cost: number }> = {};
    const byProvider: Record<string, { conversations: number; tokens: number; cost: number }> = {};

    let totalConversations = 0;
    let totalMessages = 0;
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let totalTokens = 0;
    let totalCost = 0;

    for (const c of conversations) {
      totalConversations++;
      totalPromptTokens += c.total_prompt_tokens;
      totalCompletionTokens += c.total_completion_tokens;
      totalTokens += c.total_tokens;
      totalCost += Number(c.estimated_cost_usd);

      const modelKey = `${c.provider}:${c.model}`;
      if (!byModel[modelKey]) byModel[modelKey] = { conversations: 0, tokens: 0, cost: 0 };
      byModel[modelKey].conversations++;
      byModel[modelKey].tokens += c.total_tokens;
      byModel[modelKey].cost += Number(c.estimated_cost_usd);

      if (!byProvider[c.provider]) byProvider[c.provider] = { conversations: 0, tokens: 0, cost: 0 };
      byProvider[c.provider].conversations++;
      byProvider[c.provider].tokens += c.total_tokens;
      byProvider[c.provider].cost += Number(c.estimated_cost_usd);
    }

    // Get message count
    const messageCount = await this.messageRepo
      .createQueryBuilder('m')
      .innerJoin('m.conversation', 'c')
      .where('c.organization_id = :orgId', { orgId: organizationId })
      .getCount();
    totalMessages = messageCount;

    return {
      total_conversations: totalConversations,
      total_messages: totalMessages,
      total_prompt_tokens: totalPromptTokens,
      total_completion_tokens: totalCompletionTokens,
      total_tokens: totalTokens,
      total_cost_usd: Math.round(totalCost * 10000) / 10000,
      by_model: byModel,
      by_provider: byProvider,
    };
  }
}
