import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';

import { AiAgentExecution, ExecutionStatus } from '../entities/ai-agent-execution.entity';

export enum TemplateCategory {
  PROCUREMENT = 'procurement',
  ANALYTICS = 'analytics',
  INTEGRATION = 'integration',
  DATA_PROCESSING = 'data_processing',
  MACHINE_LEARNING = 'machine_learning',
  CUSTOM = 'custom',
}

export enum TemplateStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export interface AgentTemplate {
  id: string;
  name: string;
  description?: string;
  category: TemplateCategory;
  runtime: 'nodejs' | 'python' | 'wasm' | 'custom';
  code_template?: string;
  input_schema?: Record<string, any>;
  output_schema?: Record<string, any>;
  default_configuration?: Record<string, any>;
  tags?: Record<string, string>;
  version: string;
  status: TemplateStatus;
  created_by?: string;
  created_at?: Date;
  updated_at?: Date;
}

@Injectable()
export class AgentTemplateService {
  private readonly logger = new Logger(AgentTemplateService.name);
  private readonly templates = new Map<string, AgentTemplate>();

  constructor(
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Create a new agent template
   */
  async createTemplate(
    organizationId: string,
    input: {
      name: string;
      description?: string;
      category: TemplateCategory;
      runtime: 'nodejs' | 'python' | 'wasm' | 'custom';
      code_template?: string;
      input_schema?: Record<string, any>;
      output_schema?: Record<string, any>;
      default_configuration?: Record<string, any>;
      tags?: Record<string, string>;
      created_by: string;
    },
  ): Promise<AgentTemplate> {
    if (!input.name || !input.category || !input.runtime) {
      throw new BadRequestException('Name, category, and runtime are required');
    }

    const template: AgentTemplate = {
      id: uuidv4(),
      name: input.name,
      description: input.description,
      category: input.category,
      runtime: input.runtime,
      code_template: input.code_template,
      input_schema: input.input_schema || {},
      output_schema: input.output_schema || {},
      default_configuration: input.default_configuration || {},
      tags: input.tags,
      version: '1.0.0',
      status: TemplateStatus.DRAFT,
      created_by: input.created_by,
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.templates.set(template.id, template);

    return template;
  }

  /**
   * List all templates with filters
   */
  async listTemplates(
    filters?: {
      category?: TemplateCategory;
      status?: TemplateStatus;
      search?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: AgentTemplate[]; total: number }> {
    let templates = Array.from(this.templates.values());

    if (filters?.category) {
      templates = templates.filter(t => t.category === filters.category);
    }

    if (filters?.status) {
      templates = templates.filter(t => t.status === filters.status);
    }

    if (filters?.search) {
      const searchLower = filters.search.toLowerCase();
      templates = templates.filter(t => 
        t.name.toLowerCase().includes(searchLower) ||
        (t.description?.toLowerCase().includes(searchLower) || false)
      );
    }

    const total = templates.length;
    const page = filters?.page || 1;
    const limit = filters?.limit || 50;
    const start = (page - 1) * limit;
    const data = templates.slice(start, start + limit);

    return { data, total };
  }

  /**
   * Get template by ID
   */
  async getTemplate(templateId: string): Promise<AgentTemplate> {
    const template = this.templates.get(templateId);
    if (!template) {
      throw new NotFoundException('Template not found');
    }
    return template;
  }

  /**
   * Update template
   */
  async updateTemplate(
    templateId: string,
    updates: Partial<AgentTemplate>,
  ): Promise<AgentTemplate> {
    const template = this.templates.get(templateId);
    if (!template) {
      throw new NotFoundException('Template not found');
    }

    Object.assign(template, updates, { updated_at: new Date() });
    this.templates.set(templateId, template);

    return template;
  }

  /**
   * Delete (archive) template
   */
  async deleteTemplate(templateId: string): Promise<void> {
    const template = this.templates.get(templateId);
    if (!template) {
      throw new NotFoundException('Template not found');
    }

    template.status = TemplateStatus.ARCHIVED;
    template.updated_at = new Date();
    this.templates.set(templateId, template);
  }

  /**
   * Activate template
   */
  async activateTemplate(templateId: string): Promise<AgentTemplate> {
    const template = this.templates.get(templateId);
    if (!template) {
      throw new NotFoundException('Template not found');
    }

    template.status = TemplateStatus.ACTIVE;
    template.updated_at = new Date();
    this.templates.set(templateId, template);

    return template;
  }

  /**
   * Deprecate template
   */
  async deprecateTemplate(templateId: string): Promise<AgentTemplate> {
    const template = this.templates.get(templateId);
    if (!template) {
      throw new NotFoundException('Template not found');
    }

    template.status = TemplateStatus.DEPRECATED;
    template.updated_at = new Date();
    this.templates.set(templateId, template);

    return template;
  }

  /**
   * Instantiate template with configuration
   */
  async instantiateTemplate(
    templateId: string,
    organizationId: string,
    config: Record<string, any>,
    input: Record<string, any>,
    name?: string,
    version?: string,
  ): Promise<{
    configuration: Record<string, any>;
    validation?: { valid: boolean; errors: string[] };
    estimated_cost_usd?: number;
  }> {
    const template = this.templates.get(templateId);
    if (!template) {
      throw new NotFoundException('Template not found');
    }

    if (template.status !== TemplateStatus.ACTIVE) {
      throw new BadRequestException('Template is not active');
    }

    // Merge default configuration with provided config
    const configuration = {
      ...template.default_configuration,
      ...config,
    };

    // Validate input against schema
    const validation = this.validateInput(input, template.input_schema || {});

    // Estimate cost
    const estimatedCost = this.estimateCost(input, configuration);

    return {
      configuration,
      validation,
      estimated_cost_usd: estimatedCost,
    };
  }

  /**
   * Validate input against schema
   */
  validateInput(input: Record<string, any>, schema: Record<string, any>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Simple schema validation
    for (const [field, rules] of Object.entries(schema)) {
      if (rules && (rules as any).required && !(field in input)) {
        errors.push(`Missing required field: ${field}`);
      }

      if (rules && (rules as any).type) {
        const value = input[field];
        const expectedType = (rules as any).type;

        if (value !== undefined && value !== null) {
          const actualType = typeof value;
          const validTypes = Array.isArray(expectedType) ? expectedType : [expectedType];

          if (!validTypes.includes(actualType)) {
            errors.push(`Field ${field} should be ${expectedType}, got ${actualType}`);
          }
        }
      }
    }

    return { valid: errors.length === 0, errors };
  }

  /**
   * Estimate execution cost
   */
  estimateCost(
    input: Record<string, any>,
    config: Record<string, any>,
  ): number {
    // Simple cost estimation based on input size
    const inputSize = JSON.stringify(input).length;
    const configSize = JSON.stringify(config).length;

    // Base cost: $0.001 per KB of input
    const baseCost = (inputSize + configSize) / 1024 * 0.001;

    // Add estimated execution time cost
    const timeout = config.timeout_seconds || 300;
    const timeCost = timeout * 0.0001;

    return baseCost + timeCost;
  }

  /**
   * Generate code from template
   */
  generateCode(
    templateId: string,
    variables: Record<string, any>,
  ): string {
    const template = this.templates.get(templateId);
    if (!template || !template.code_template) {
      throw new NotFoundException('Template not found or has no code template');
    }

    // Replace variables in template
    let code = template.code_template;
    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`\\{\\{${key}}\\}\\}`, 'g');
      code = code.replace(regex, String(value));
    }

    return code;
  }

  /**
   * Get templates by category
   */
  getByCategory(category: TemplateCategory): AgentTemplate[] {
    return Array.from(this.templates.values())
      .filter(t => t.category === category && t.status === TemplateStatus.ACTIVE);
  }

  /**
   * Get template suggestions based on use case
   */
  getSuggestions(useCase: string): AgentTemplate[] {
    const useCaseMap: Record<string, TemplateCategory[]> = {
      'procurement': [TemplateCategory.PROCUREMENT],
      'analytics': [TemplateCategory.ANALYTICS],
      'integration': [TemplateCategory.INTEGRATION],
      'data': [TemplateCategory.DATA_PROCESSING],
      'ml': [TemplateCategory.MACHINE_LEARNING],
    };

    const categories = useCaseMap[useCase.toLowerCase()] || Object.values(TemplateCategory);
    
    return Array.from(this.templates.values())
      .filter(t => categories.includes(t.category) && t.status === TemplateStatus.ACTIVE);
  }
}