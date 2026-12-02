'use client';

import { apiPost } from '@/lib/api';
import type { AIMessage, AIContext, AIToolCall, AIToolResult, AIInsight, AIAction, AISkill } from './assistant';
import { AVAILABLE_SKILLS } from './assistant';
export type { AIMessage, AIContext, AIToolCall, AIToolResult, AIInsight, AIAction, AISkill };

export interface AIEngineConfig {
  apiEndpoint: string;
  model: string;
  maxTokens: number;
  temperature: number;
  systemPrompt: string;
  enabledSkills: string[];
}

const DEFAULT_CONFIG: AIEngineConfig = {
  apiEndpoint: '/private/ai/chat',
  model: 'gpt-4o',
  maxTokens: 4096,
  temperature: 0.3,
  systemPrompt: `You are IndNetGlobal's AI Procurement Assistant. You help users with procurement, supply chain, inventory, and operations tasks.

You have access to the following skills:
{{SKILLS}}

When users ask questions, you should:
1. Understand their intent and context
2. Determine which skills/tools to use
3. Execute the appropriate API calls
4. Synthesize results into actionable insights
5. Propose next steps with confirmation when needed

Always be concise, data-driven, and actionable. Cite data sources. Never make up numbers.`,
  enabledSkills: AVAILABLE_SKILLS.map((s) => s.name),
};

class AIEngine {
  private config: AIEngineConfig;
  private conversationHistory: AIMessage[] = [];
  private context: AIContext | null = null;
  private abortController: AbortController | null = null;

  constructor(config: Partial<AIEngineConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  setContext(context: AIContext) {
    this.context = context;
  }

  getContext(): AIContext | null {
    return this.context;
  }

  getHistory(): AIMessage[] {
    return [...this.conversationHistory];
  }

  clearHistory() {
    this.conversationHistory = [];
  }

  async sendMessage(content: string, options?: { stream?: boolean; onToken?: (token: string) => void }): Promise<AIMessage> {
    const userMessage: AIMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content,
      timestamp: new Date(),
    };

    this.conversationHistory.push(userMessage);

    const systemPrompt = this.config.systemPrompt.replace(
      '{{SKILLS}}',
      this.config.enabledSkills
        .map((name) => {
          const skill = AVAILABLE_SKILLS.find((s) => s.name === name);
          return skill ? `- ${skill.name}: ${skill.description}` : '';
        })
        .filter(Boolean)
        .join('\n')
    );

    const messages = [
      { role: 'system', content: systemPrompt },
      ...this.conversationHistory.map((m) => ({
        role: m.role,
        content: m.content,
        ...(m.toolCalls && { tool_calls: m.toolCalls }),
        ...(m.toolResults && { tool_results: m.toolResults }),
      })),
    ];

    try {
      this.abortController = new AbortController();

      const response = await apiPost<{
        message: AIMessage;
        insights: AIInsight[];
        actions: AIAction[];
      }>(this.config.apiEndpoint, {
        messages,
        context: this.context,
        config: {
          model: this.config.model,
          maxTokens: this.config.maxTokens,
          temperature: this.config.temperature,
        },
      });

      const assistantMessage: AIMessage = {
        ...response.message,
        id: response.message.id || crypto.randomUUID(),
        timestamp: new Date(response.message.timestamp),
      };

      this.conversationHistory.push(assistantMessage);

      if (response.insights?.length) {
        assistantMessage.metadata = { ...assistantMessage.metadata, insights: response.insights };
      }
      if (response.actions?.length) {
        assistantMessage.metadata = { ...assistantMessage.metadata, actions: response.actions };
      }

      return assistantMessage;
    } catch (error) {
      const errorMessage: AIMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: `I encountered an error: ${error instanceof Error ? error.message : 'Unknown error'}. Please try again.`,
        timestamp: new Date(),
        metadata: { error: true },
      };
      this.conversationHistory.push(errorMessage);
      return errorMessage;
    }
  }

  async executeToolCall(toolCall: AIToolCall): Promise<AIToolResult> {
    try {
      let result: any;

      switch (toolCall.name) {
        case 'query_procurement':
          result = await apiPost('/private/ai/tools/query-procurement', toolCall.arguments);
          break;
        case 'query_suppliers':
          result = await apiPost('/private/ai/tools/query-suppliers', toolCall.arguments);
          break;
        case 'query_inventory':
          result = await apiPost('/private/ai/tools/query-inventory', toolCall.arguments);
          break;
        case 'query_analytics':
          result = await apiPost('/private/ai/tools/query-analytics', toolCall.arguments);
          break;
        case 'generate_forecast':
          result = await apiPost('/private/ai/tools/generate-forecast', toolCall.arguments);
          break;
        case 'optimize_inventory':
          result = await apiPost('/private/ai/tools/optimize-inventory', toolCall.arguments);
          break;
        case 'analyze_contracts':
          result = await apiPost('/private/ai/tools/analyze-contracts', toolCall.arguments);
          break;
        case 'assess_supplier_risk':
          result = await apiPost('/private/ai/tools/assess-supplier-risk', toolCall.arguments);
          break;
        case 'create_workflow':
          result = await apiPost('/private/ai/tools/create-workflow', toolCall.arguments);
          break;
        case 'run_sourcing_optimization':
          result = await apiPost('/private/ai/tools/run-sourcing-optimization', toolCall.arguments);
          break;
        case 'generate_esg_report':
          result = await apiPost('/private/ai/tools/generate-esg-report', toolCall.arguments);
          break;
        case 'navigate':
          result = await this.handleNavigation(toolCall.arguments);
          break;
        case 'export_data':
          result = await this.handleExport(toolCall.arguments);
          break;
        default:
          throw new Error(`Unknown tool: ${toolCall.name}`);
      }

      return {
        toolCallId: toolCall.id,
        name: toolCall.name,
        result,
      };
    } catch (error) {
      return {
        toolCallId: toolCall.id,
        name: toolCall.name,
        result: null,
        error: error instanceof Error ? error.message : 'Tool execution failed',
      };
    }
  }

  private async handleNavigation(args: Record<string, any>): Promise<any> {
    if (typeof window !== 'undefined' && args.path) {
      window.location.href = args.path;
      return { navigated: true, path: args.path };
    }
    return { navigated: false, reason: 'Not in browser environment' };
  }

  private async handleExport(args: Record<string, any>): Promise<any> {
    try {
      const response = await apiPost<Blob>(`/private/ai/tools/export`, args);
      const url = window.URL.createObjectURL(
        response instanceof Blob ? response : new Blob([String(response)]),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = args.filename || `export-${Date.now()}.csv`;
      link.click();
      window.URL.revokeObjectURL(url);
      return { exported: true, filename: link.download };
    } catch (error) {
      throw new Error(`Export failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async executeActions(actions: AIAction[]): Promise<AIToolResult[]> {
    const results: AIToolResult[] = [];
    for (const action of actions) {
      if (action.requiresConfirmation && typeof window !== 'undefined') {
        const confirmed = window.confirm(`Confirm action: ${action.label}\n\n${action.description}\n\nEstimated impact: ${action.estimatedImpact || 'Unknown'}`);
        if (!confirmed) {
          results.push({
            toolCallId: crypto.randomUUID(),
            name: action.type,
            result: { skipped: true, reason: 'User declined' },
          });
          continue;
        }
      }

      const toolCall: AIToolCall = {
        id: crypto.randomUUID(),
        name: action.type,
        arguments: action.payload,
      };

      const result = await this.executeToolCall(toolCall);
      results.push(result);
    }
    return results;
  }

  cancel() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  updateConfig(config: Partial<AIEngineConfig>) {
    this.config = { ...this.config, ...config };
  }

  getConfig(): AIEngineConfig {
    return { ...this.config };
  }
}

export const aiEngine = new AIEngine();

export function createAIEngine(config?: Partial<AIEngineConfig>): AIEngine {
  return new AIEngine(config);
}