import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, ILike, MoreThanOrEqual, LessThanOrEqual, IsNull, Not } from 'typeorm';
import { AiTemplate, AiTemplateStatus } from './entities/ai-template.entity';
import { AiGeneration, AiGenerationStatus, AiGenerationType } from './entities/ai-generation.entity';
import {
  AiPromptChain,
  AiPromptStep,
  AiChainExecution,
  AiChainExecutionStatus,
} from './entities/ai-prompt-chain.entity';
import { AiModel, AiModelCredentials } from './entities/ai-model.entity';
import { CreateAiTemplateDto } from './dto/create-ai-template.dto';
import { GenerateContentDto, ExecuteChainDto, CreateChainDto } from './dto/generate-content.dto';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { v4 as uuidv4 } from 'uuid';

type ChainStepResult = NonNullable<AiChainExecution['step_results']>[number];

@Injectable()
export class GenerativeAiService {
  private readonly logger = new Logger(GenerativeAiService.name);

  constructor(
    @InjectRepository(AiTemplate)
    private readonly templateRepo: Repository<AiTemplate>,
    @InjectRepository(AiGeneration)
    private readonly generationRepo: Repository<AiGeneration>,
    @InjectRepository(AiPromptChain)
    private readonly chainRepo: Repository<AiPromptChain>,
    @InjectRepository(AiPromptStep)
    private readonly stepRepo: Repository<AiPromptStep>,
    @InjectRepository(AiChainExecution)
    private readonly executionRepo: Repository<AiChainExecution>,
    @InjectRepository(AiModel)
    private readonly modelRepo: Repository<AiModel>,
    @InjectRepository(AiModelCredentials)
    private readonly credentialsRepo: Repository<AiModelCredentials>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  // ==================== TEMPLATE MANAGEMENT ====================

  async createTemplate(dto: CreateAiTemplateDto, userId: string): Promise<AiTemplate> {
    const organization = await this.orgRepo.findOne({ where: { id: dto.organization_id } });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const template = this.templateRepo.create({
      ...dto,
      organization_id: dto.organization_id,
      created_by: userId,
      updated_by: userId,
    });

    const saved = await this.templateRepo.save(template);
    this.logger.log(`Created AI template ${saved.name} (${saved.id})`);
    return saved;
  }

  async getTemplate(id: string, organizationId?: string): Promise<AiTemplate> {
    const qb = this.templateRepo.createQueryBuilder('template')
      .leftJoinAndSelect('template.organization', 'organization')
      .leftJoinAndSelect('template.creator', 'creator')
      .leftJoinAndSelect('template.updater', 'updater')
      .where('template.id = :id', { id });

    if (organizationId) {
      qb.andWhere('(template.organization_id = :organizationId OR template.is_system = true)', { organizationId });
    }

    const template = await qb.getOne();
    if (!template) {
      throw new NotFoundException('Template not found');
    }
    return template;
  }

  async updateTemplate(id: string, dto: Partial<CreateAiTemplateDto>, userId: string, organization_id: string): Promise<AiTemplate> {
    const template = await this.getTemplate(id, organization_id);
    
    if (template.is_system && !organization_id) {
      throw new ForbiddenException('Cannot modify system templates');
    }

    Object.assign(template, dto, { updated_by: userId });
    return this.templateRepo.save(template);
  }

  async deleteTemplate(id: string, organization_id: string): Promise<void> {
    const template = await this.getTemplate(id, organization_id);
    
    if (template.is_system) {
      throw new ForbiddenException('Cannot delete system templates');
    }

    await this.templateRepo.softDelete(id);
    this.logger.log(`Deleted AI template ${template.name} (${id})`);
  }

  async listTemplates(query: any, organization_id: string): Promise<{ data: AiTemplate[]; total: number }> {
    const qb = this.templateRepo.createQueryBuilder('template')
      .leftJoinAndSelect('template.organization', 'organization')
      .where('(template.organization_id = :organization_id OR template.is_system = true)', { organization_id });

    if (query.template_type) qb.andWhere('template.template_type = :template_type', { template_type: query.template_type });
    if (query.status) qb.andWhere('template.status = :status', { status: query.status });
    if (query.is_system !== undefined) qb.andWhere('template.is_system = :is_system', { is_system: query.is_system });
    if (query.is_public !== undefined) qb.andWhere('template.is_public = :is_public', { is_public: query.is_public });
    if (query.search) qb.andWhere('(template.name ILIKE :search OR template.description ILIKE :search)', { search: `%${query.search}%` });
    if (query.tags?.length) qb.andWhere('template.tags @> :tags', { tags: query.tags });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('template.is_system', 'DESC').addOrderBy('template.usage_count', 'DESC').addOrderBy('template.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async getSystemTemplates(): Promise<AiTemplate[]> {
    return this.templateRepo.find({
      where: { is_system: true, status: AiTemplateStatus.ACTIVE },
      order: { template_type: 'ASC', name: 'ASC' },
    });
  }

  // ==================== CONTENT GENERATION ====================

  async generateContent(dto: GenerateContentDto, userId: string, organization_id: string): Promise<AiGeneration> {
    let template: AiTemplate | null = null;
    let prompt = dto.prompt;
    let systemPrompt = dto.system_prompt;
    let modelConfig = dto.model_config;
    let outputFormat = dto.output_format;

    if (dto.template_id) {
      template = await this.getTemplate(dto.template_id, organization_id);
      if (template.status !== 'active') {
        throw new BadRequestException('Template is not active');
      }

      // Validate required variables
      if (template.variables) {
        for (const variable of template.variables) {
          if (variable.required && !(dto.input_variables?.[variable.name] ?? variable.default)) {
            throw new BadRequestException(`Required variable '${variable.name}' is missing`);
          }
        }
      }

      prompt = this.renderTemplate(template.prompt_template, dto.input_variables || {});
      systemPrompt = systemPrompt || template.system_prompt;
      modelConfig = modelConfig || template.model_config;
      outputFormat = outputFormat || template.output_format;

      // Increment usage count
      await this.templateRepo.increment({ id: template.id }, 'usage_count', 1);
    }

    if (!prompt) {
      throw new BadRequestException('Prompt is required');
    }

    const generation = this.generationRepo.create({
      organization_id: organization_id,
      template_id: template?.id,
      status: dto.generation_type === 'async' ? AiGenerationStatus.PENDING : AiGenerationStatus.PROCESSING,
      generation_type: dto.generation_type || AiGenerationType.SYNC,
      input_variables: dto.input_variables || {},
      rendered_prompt: prompt,
      system_prompt_used: systemPrompt,
      model_config_used: modelConfig,
      created_by: userId,
    });

    const saved = await this.generationRepo.save(generation);

    if (dto.generation_type === 'async') {
      // Queue for async processing
      this.processGenerationAsync(saved.id);
    } else {
      // Process synchronously
      await this.processGeneration(saved.id);
    }

    return this.generationRepo.findOne({ where: { id: saved.id } });
  }

  private async processGeneration(generationId: string): Promise<void> {
    const generation = await this.generationRepo.findOne({ where: { id: generationId } });
    if (!generation) return;

    const startTime = Date.now();
    generation.status = AiGenerationStatus.PROCESSING;
    generation.started_at = new Date();
    await this.generationRepo.save(generation);

    try {
      // Call AI model (placeholder - integrate with actual AI provider)
      const result = await this.callAiModel(
        generation.rendered_prompt,
        generation.system_prompt_used,
        generation.model_config_used
      );

      generation.raw_output = result.raw_output;
      generation.processed_output = result.processed_output;
      generation.structured_output = result.structured_output;
      generation.model_config_used = {
        ...generation.model_config_used,
        tokens_used: result.tokens_used,
      };
      generation.metadata = {
        ...generation.metadata,
        processing_time_ms: Date.now() - startTime,
        finish_reason: result.finish_reason,
        model_version: result.model_version,
        request_id: result.request_id,
      };
      generation.status = AiGenerationStatus.COMPLETED;
      generation.completed_at = new Date();

      // Update template success count
      if (generation.template_id) {
        await this.templateRepo.increment({ id: generation.template_id }, 'success_count', 1);
      }
    } catch (error) {
      generation.status = AiGenerationStatus.FAILED;
      generation.error_message = error.message;
      generation.error_details = error.details;
      generation.completed_at = new Date();

      // Update template error count
      if (generation.template_id) {
        await this.templateRepo.increment({ id: generation.template_id }, 'error_count', 1);
      }
    }

    await this.generationRepo.save(generation);
  }

  private async processGenerationAsync(generationId: string): Promise<void> {
    // In a real implementation, this would be queued to a background worker
    // For now, process immediately but in background
    setImmediate(() => this.processGeneration(generationId));
  }

  private async callAiModel(prompt: string, system_prompt: string | undefined, model_config: any): Promise<any> {
    // Placeholder for actual AI model integration
    // This would integrate with OpenAI, Anthropic, etc.
    const model = model_config?.model || 'gpt-4';
    const provider = model_config?.provider || 'openai';

    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 100));

    return {
      raw_output: `Generated content for: ${prompt.substring(0, 100)}...`,
      processed_output: `Generated content for: ${prompt.substring(0, 100)}...`,
      structured_output: null,
      tokens_used: {
        prompt: Math.floor(prompt.length / 4),
        completion: 250,
        total: Math.floor(prompt.length / 4) + 250,
      },
      finish_reason: 'stop',
      model_version: model,
      request_id: uuidv4(),
    };
  }

  async getGeneration(id: string, organizationId?: string): Promise<AiGeneration> {
    const qb = this.generationRepo.createQueryBuilder('generation')
      .leftJoinAndSelect('generation.template', 'template')
      .leftJoinAndSelect('generation.creator', 'creator')
      .where('generation.id = :id', { id });

    if (organizationId) {
      qb.andWhere('generation.organization_id = :organizationId', { organizationId });
    }

    const generation = await qb.getOne();
    if (!generation) throw new NotFoundException('Generation not found');
    return generation;
  }

  async listGenerations(query: any, organization_id: string): Promise<{ data: AiGeneration[]; total: number }> {
    const qb = this.generationRepo.createQueryBuilder('generation')
      .leftJoinAndSelect('generation.template', 'template')
      .where('generation.organization_id = :organization_id', { organization_id });

    if (query.template_id) qb.andWhere('generation.template_id = :template_id', { template_id: query.template_id });
    if (query.status) qb.andWhere('generation.status = :status', { status: query.status });
    if (query.created_after) qb.andWhere('generation.created_at >= :created_after', { created_after: query.created_after });
    if (query.created_before) qb.andWhere('generation.created_at <= :created_before', { created_before: query.created_before });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('generation.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  // ==================== PROMPT CHAINS ====================

  async createChain(dto: CreateChainDto, userId: string): Promise<AiPromptChain> {
    const organization = await this.orgRepo.findOne({ where: { id: dto.organization_id } });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const chain = this.chainRepo.create({
      ...dto,
      organization_id: dto.organization_id,
      created_by: userId,
      updated_by: userId,
    });

    const saved = await this.chainRepo.save(chain);

    // Create steps
    if (dto.steps?.length) {
      const steps = dto.steps.map(stepDto => this.stepRepo.create({
        ...stepDto,
        chain_id: saved.id,
      }));
      await this.stepRepo.save(steps);
    }

    this.logger.log(`Created AI prompt chain ${saved.name} (${saved.id})`);
    return this.getChain(saved.id);
  }

  async getChain(id: string, organizationId?: string): Promise<AiPromptChain> {
    const qb = this.chainRepo.createQueryBuilder('chain')
      .leftJoinAndSelect('chain.organization', 'organization')
      .leftJoinAndSelect('chain.steps', 'steps')
      .leftJoinAndSelect('chain.creator', 'creator')
      .leftJoinAndSelect('chain.updater', 'updater')
      .where('chain.id = :id', { id });

    if (organizationId) {
      qb.andWhere('(chain.organization_id = :organizationId OR chain.is_system = true)', { organizationId });
    }

    qb.orderBy('steps.step_order', 'ASC');

    const chain = await qb.getOne();
    if (!chain) throw new NotFoundException('Chain not found');
    return chain;
  }

  async updateChain(id: string, dto: Partial<CreateChainDto>, userId: string, organization_id: string): Promise<AiPromptChain> {
    const chain = await this.getChain(id, organization_id);
    
    if (chain.is_system && !organization_id) {
      throw new ForbiddenException('Cannot modify system chains');
    }

    Object.assign(chain, dto, { updated_by: userId });
    await this.chainRepo.save(chain);

    // Update steps if provided
    if (dto.steps?.length) {
      // Delete existing steps
      await this.stepRepo.delete({ chain_id: id });
      
      // Create new steps
      const steps = dto.steps.map(stepDto => this.stepRepo.create({
        ...stepDto,
        chain_id: id,
      }));
      await this.stepRepo.save(steps);
    }

    return this.getChain(id);
  }

  async deleteChain(id: string, organization_id: string): Promise<void> {
    const chain = await this.getChain(id, organization_id);
    
    if (chain.is_system) {
      throw new ForbiddenException('Cannot delete system chains');
    }

    await this.chainRepo.softDelete(id);
    this.logger.log(`Deleted AI prompt chain ${chain.name} (${id})`);
  }

  async listChains(query: any, organization_id: string): Promise<{ data: AiPromptChain[]; total: number }> {
    const qb = this.chainRepo.createQueryBuilder('chain')
      .leftJoinAndSelect('chain.organization', 'organization')
      .where('(chain.organization_id = :organization_id OR chain.is_system = true)', { organization_id });

    if (query.status) qb.andWhere('chain.status = :status', { status: query.status });
    if (query.is_system !== undefined) qb.andWhere('chain.is_system = :is_system', { is_system: query.is_system });
    if (query.search) qb.andWhere('(chain.name ILIKE :search OR chain.description ILIKE :search)', { search: `%${query.search}%` });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('chain.is_system', 'DESC').addOrderBy('chain.execution_count', 'DESC').addOrderBy('chain.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async executeChain(dto: ExecuteChainDto, userId: string, organization_id: string): Promise<AiChainExecution> {
    const chain = await this.getChain(dto.chain_id, organization_id);
    
    if (chain.status !== 'active') {
      throw new BadRequestException('Chain is not active');
    }

    const execution = this.executionRepo.create({
      organization_id: organization_id,
      chain_id: chain.id,
      status: dto.async ? AiChainExecutionStatus.PENDING : AiChainExecutionStatus.RUNNING,
      input_variables: dto.input_variables || {},
      global_variables: { ...chain.global_variables, ...dto.global_variables },
      created_by: userId,
    } as Partial<AiChainExecution>);

    const saved = await this.executionRepo.save(execution);

    if (dto.async) {
      setImmediate(() => this.processChainExecution(saved.id));
    } else {
      await this.processChainExecution(saved.id);
    }

    return this.executionRepo.findOne({ where: { id: saved.id } });
  }

  private async processChainExecution(executionId: string): Promise<void> {
    const execution = await this.executionRepo.findOne({ 
      where: { id: executionId },
      relations: ['chain', 'chain.steps'],
    });
    if (!execution) return;

    const chain = execution.chain;
    const steps = chain.steps.sort((a, b) => a.step_order - b.step_order);
    
    execution.status = AiChainExecutionStatus.RUNNING;
    execution.started_at = new Date();
    await this.executionRepo.save(execution);

    const context = { ...chain.global_variables, ...execution.input_variables };
    const stepResults: ChainStepResult[] = [];
    let stepsCompleted = 0;
    let stepsFailed = 0;
    let stepsSkipped = 0;
    let totalTokens = { prompt: 0, completion: 0, total: 0 };
    const startTime = Date.now();

    for (const step of steps) {
      const stepStartTime = Date.now();
      
      // Check condition
      if (step.condition) {
        const fieldValue = context[step.condition.field];
        const shouldExecute = this.evaluateCondition(fieldValue, step.condition.operator, step.condition.value);
        
        if (!shouldExecute) {
          stepResults.push({
            step_id: step.id,
            step_order: step.step_order,
            status: 'skipped',
            input_variables: {},
            output_variables: {},
            processing_time_ms: 0,
            retry_count: 0,
          });
          stepsSkipped++;
          continue;
        }
      }

      const stepResult: ChainStepResult = {
        step_id: step.id,
        step_order: step.step_order,
        status: 'running',
        input_variables: {},
        output_variables: {},
        processing_time_ms: 0,
        retry_count: 0,
        started_at: new Date(),
      };
      stepResults.push(stepResult);
      execution.step_results = stepResults;
      await this.executionRepo.save(execution);

      let success = false;
      let retries = 0;
      const maxRetries = chain.chain_config?.retry_failed_steps ? (chain.chain_config.max_retries || 3) : 0;

      while (!success && retries <= maxRetries) {
        try {
          // Prepare variables
          const stepInputVars = this.prepareStepVariables(step, context);
          stepResult.input_variables = stepInputVars;

          // Render prompt
          const renderedPrompt = this.renderTemplate(step.prompt_template, stepInputVars);

          // Call AI model
          const result = await this.callAiModel(
            renderedPrompt,
            step.system_prompt,
            step.model_config
          );

          stepResult.raw_output = result.raw_output;
          stepResult.processed_output = result.processed_output;
          (stepResult as any).structured_output = result.structured_output;
          stepResult.tokens_used = result.tokens_used;
          
          totalTokens.prompt += result.tokens_used?.prompt || 0;
          totalTokens.completion += result.tokens_used?.completion || 0;
          totalTokens.total += result.tokens_used?.total || 0;

          // Map output variables
          const outputVars = this.mapOutputVariables(step, result.processed_output, result.structured_output);
          stepResult.output_variables = outputVars;
          
          // Add to context for next steps
          Object.assign(context, outputVars);
          
          stepResult.status = 'completed';
          stepResult.completed_at = new Date();
          stepResult.processing_time_ms = Date.now() - stepStartTime;
          success = true;
          stepsCompleted++;
        } catch (error) {
          retries++;
          stepResult.retry_count = retries;
          stepResult.error = error.message;
          
          if (retries > maxRetries) {
            stepResult.status = 'failed';
            stepResult.completed_at = new Date();
            stepResult.processing_time_ms = Date.now() - stepStartTime;
            stepsFailed++;
            
            if (chain.chain_config?.stop_on_error) {
              break;
            }
          }
        }
      }

      execution.step_results = stepResults;
      await this.executionRepo.save(execution);
    }

    // Finalize
    execution.status = stepsFailed > 0 && stepsCompleted === 0 ? AiChainExecutionStatus.FAILED :
                       stepsFailed > 0 ? AiChainExecutionStatus.PARTIAL : AiChainExecutionStatus.COMPLETED;
    execution.completed_at = new Date();
    execution.final_output = context;
    execution.metadata = {
      total_processing_time_ms: Date.now() - startTime,
      total_tokens_used: totalTokens,
      steps_completed: stepsCompleted,
      steps_failed: stepsFailed,
      steps_skipped: stepsSkipped,
    };

    await this.executionRepo.save(execution);

    // Update chain stats
    await this.chainRepo.increment({ id: chain.id }, 'execution_count', 1);
    if (execution.status === 'completed') {
      await this.chainRepo.increment({ id: chain.id }, 'success_count', 1);
    }
  }

  private prepareStepVariables(step: AiPromptStep, context: Record<string, any>): Record<string, any> {
    const vars: Record<string, any> = {};
    
    if (step.variables) {
      for (const varDef of step.variables) {
        let value: any;
        
        switch (varDef.source) {
          case 'input':
            value = context[varDef.name] ?? varDef.default;
            break;
          case 'previous_step':
            // Value should already be in context from previous step output mapping
            value = context[varDef.source_field || varDef.name] ?? varDef.default;
            break;
          case 'global':
            value = context[varDef.name] ?? varDef.default;
            break;
          case 'computed':
            // Evaluate transform expression
            if (varDef.transform) {
              try {
                // Simple eval - in production use a safe expression evaluator
                value = new Function('ctx', `return ${varDef.transform}`)(context);
              } catch {
                value = varDef.default;
              }
            }
            break;
        }
        
        if (value !== undefined) {
          vars[varDef.name] = value;
        }
      }
    }
    
    return vars;
  }

  private mapOutputVariables(step: AiPromptStep, processed_output: string, structured_output: any): Record<string, any> {
    const vars: Record<string, any> = {};
    
    if (step.output_mapping) {
      for (const mapping of step.output_mapping) {
        let value: any;
        
        if (structured_output && mapping.source_field in structured_output) {
          value = structured_output[mapping.source_field];
        } else if (mapping.source_field === 'full_output') {
          value = processed_output;
        } else {
          // Try to extract from processed output
          try {
            const parsed = JSON.parse(processed_output);
            value = parsed[mapping.source_field];
          } catch {
            value = processed_output;
          }
        }
        
        // Apply transform if specified
        if (mapping.transform && value !== undefined) {
          try {
            value = new Function('val', `return ${mapping.transform}`)(value);
          } catch {
            // Keep original value
          }
        }
        
        if (value !== undefined) {
          vars[mapping.target_variable] = value;
        }
      }
    }
    
    return vars;
  }

  private renderTemplate(template: string, variables: Record<string, any>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return variables[key] !== undefined ? String(variables[key]) : match;
    });
  }

  private evaluateCondition(fieldValue: any, operator: string, expectedValue: any): boolean {
    switch (operator) {
      case 'equals': return fieldValue === expectedValue;
      case 'not_equals': return fieldValue !== expectedValue;
      case 'contains': return String(fieldValue).includes(String(expectedValue));
      case 'not_contains': return !String(fieldValue).includes(String(expectedValue));
      case 'gt': return Number(fieldValue) > Number(expectedValue);
      case 'lt': return Number(fieldValue) < Number(expectedValue);
      case 'gte': return Number(fieldValue) >= Number(expectedValue);
      case 'lte': return Number(fieldValue) <= Number(expectedValue);
      case 'exists': return fieldValue !== undefined && fieldValue !== null && fieldValue !== '';
      case 'not_exists': return fieldValue === undefined || fieldValue === null || fieldValue === '';
      default: return false;
    }
  }

  async getExecution(id: string, organizationId?: string): Promise<AiChainExecution> {
    const qb = this.executionRepo.createQueryBuilder('execution')
      .leftJoinAndSelect('execution.chain', 'chain')
      .leftJoinAndSelect('execution.creator', 'creator')
      .where('execution.id = :id', { id });

    if (organizationId) {
      qb.andWhere('execution.organization_id = :organizationId', { organizationId });
    }

    const execution = await qb.getOne();
    if (!execution) throw new NotFoundException('Execution not found');
    return execution;
  }

  async listExecutions(query: any, organization_id: string): Promise<{ data: AiChainExecution[]; total: number }> {
    const qb = this.executionRepo.createQueryBuilder('execution')
      .leftJoinAndSelect('execution.chain', 'chain')
      .where('execution.organization_id = :organization_id', { organization_id });

    if (query.chain_id) qb.andWhere('execution.chain_id = :chain_id', { chain_id: query.chain_id });
    if (query.status) qb.andWhere('execution.status = :status', { status: query.status });
    if (query.created_after) qb.andWhere('execution.created_at >= :created_after', { created_after: query.created_after });
    if (query.created_before) qb.andWhere('execution.created_at <= :created_before', { created_before: query.created_before });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('execution.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  // ==================== MODEL MANAGEMENT ====================

  async registerModel(data: Partial<AiModel>, userId: string): Promise<AiModel> {
    const model = this.modelRepo.create({ ...data, created_by: userId, updated_by: userId });
    return this.modelRepo.save(model);
  }

  async getModels(organizationId?: string): Promise<AiModel[]> {
    const qb = this.modelRepo.createQueryBuilder('model')
      .where('model.status = :status', { status: 'active' });

    if (organizationId) {
      qb.andWhere('(model.organization_id = :organizationId OR model.is_system = true)', { organizationId });
    }

    qb.orderBy('model.is_system', 'DESC').addOrderBy('model.is_default', 'DESC').addOrderBy('model.provider', 'ASC');
    return qb.getMany();
  }

  async getDefaultModel(modelType: string, organizationId?: string): Promise<AiModel | null> {
    const qb = this.modelRepo.createQueryBuilder('model')
      .where('model.model_type = :modelType', { modelType })
      .andWhere('model.status = :status', { status: 'active' })
      .andWhere('model.is_default = true');

    if (organizationId) {
      qb.andWhere('(model.organization_id = :organizationId OR model.is_system = true)', { organizationId });
    }

    return qb.getOne();
  }

  async storeCredentials(data: Partial<AiModelCredentials>, userId: string): Promise<AiModelCredentials> {
    // In production, encrypt credentials before storing
    const credentials = this.credentialsRepo.create({
      ...data,
      encrypted_credentials: this.encryptCredentials(data.encrypted_credentials || ''),
      created_by: userId,
    });
    return this.credentialsRepo.save(credentials);
  }

  async getCredentials(organizationId: string, provider: string): Promise<AiModelCredentials[]> {
    return this.credentialsRepo.find({
      where: { organization_id: organizationId, provider: provider as any, is_active: true },
      order: { is_default: 'DESC', created_at: 'DESC' },
    });
  }

  private encryptCredentials(credentials: string): string {
    // Placeholder - use proper encryption in production
    return Buffer.from(credentials).toString('base64');
  }

  private decryptCredentials(encrypted: string): string {
    return Buffer.from(encrypted, 'base64').toString('utf-8');
  }
}
