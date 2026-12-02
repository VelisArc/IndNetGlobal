import { Injectable, Logger } from '@nestjs/common';

export interface AiToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, any>;
  handler: (args: Record<string, any>, context: any) => Promise<any>;
}

@Injectable()
export class AiToolService {
  private readonly logger = new Logger(AiToolService.name);
  private readonly tools = new Map<string, AiToolDefinition>();

  register(tool: AiToolDefinition) {
    this.tools.set(tool.name, tool);
    this.logger.log(`Registered AI tool: ${tool.name}`);
  }

  unregister(name: string) {
    this.tools.delete(name);
  }

  list(): AiToolDefinition[] {
    return Array.from(this.tools.values());
  }

  get(name: string): AiToolDefinition | undefined {
    return this.tools.get(name);
  }

  async execute(name: string, args: Record<string, any>, context: any): Promise<any> {
    const tool = this.tools.get(name);
    if (!tool) throw new Error(`Unknown AI tool: ${name}`);
    const start = Date.now();
    try {
      const result = await tool.handler(args, context);
      this.logger.log(`AI tool ${name} executed in ${Date.now() - start}ms`);
      return result;
    } catch (error: any) {
      this.logger.error(`AI tool ${name} failed: ${error?.message || error}`);
      throw error;
    }
  }
}
