import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import {
  FineTune,
  FineTuneStatus,
  FineTuneProvider,
  BaseModel,
  FineTuneRequest,
  FineTuneEvent,
  FineTuneJobStatus,
} from '../entities/fine-tune.entity';
import { DocumentService } from '../../document/document.service';
import { EntitlementsService } from '../../entitlements/entitlements.service';

interface FineTuneProviderClient {
  name: string;
  createFineTune(request: FineTuneRequest): Promise<{ job_id: string; status: FineTuneStatus }>;
  getFineTuneStatus(jobId: string): Promise<FineTuneJobStatus>;
  cancelFineTune(jobId: string): Promise<void>;
  listFineTunes(): Promise<FineTune[]>;
}

@Injectable()
export class FineTuneService {
  private readonly logger = new Logger(FineTuneService.name);
  private providers: Map<string, FineTuneProviderClient> = new Map();
  private statusPollInterval = 30000; // 30 seconds

  constructor(
    @InjectRepository(FineTune)
    private readonly fineTuneRepo: Repository<FineTune>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
    private readonly documentService: DocumentService,
    private readonly entitlements: EntitlementsService,
  ) {
    this.initializeProviders();
  }

  private initializeProviders() {
    // OpenAI Fine-tuning Provider
    this.providers.set('openai', {
      name: 'openai',
      async createFineTune(request: FineTuneRequest) {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) throw new Error('OPENAI_API_KEY not configured');

        const response = await fetch('https://api.openai.com/v1/fine_tuning/jobs', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            training_file: request.training_data.provider_file_id,
            validation_file: request.validation_data?.provider_file_id,
            model: request.base_model,
            suffix: request.suffix,
            hyperparameters: request.hyperparameters,
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(`OpenAI API error: ${error.error?.message || response.statusText}`);
        }

        const data = await response.json();
        return { job_id: data.id, status: this.mapOpenAIStatus(data.status) };
      },
      async getFineTuneStatus(jobId: string) {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) throw new Error('OPENAI_API_KEY not configured');
        const response = await fetch(`https://api.openai.com/v1/fine_tuning/jobs/${jobId}`, {
          headers: { 'Authorization': `Bearer ${apiKey}` },
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(`OpenAI API error: ${error.error?.message || response.statusText}`);
        }

        const data = await response.json();
        return this.mapOpenAIStatusToJobStatus(data);
      },
      async cancelFineTune(jobId: string) {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) throw new Error('OPENAI_API_KEY not configured');
        const response = await fetch(`https://api.openai.com/v1/fine_tuning/jobs/${jobId}/cancel`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${apiKey}` },
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(`OpenAI API error: ${body.error?.message || response.statusText}`);
        }
      },
      async listFineTunes() {
        return [];
      },
    });

    // Azure OpenAI Provider
    this.providers.set('azure_openai', {
      name: 'azure_openai',
      async createFineTune(request: FineTuneRequest) {
        throw new ServiceUnavailableException('Azure OpenAI fine-tuning adapter is not configured');
      },
      async getFineTuneStatus(jobId: string) {
        throw new ServiceUnavailableException('Azure OpenAI fine-tuning status adapter is not configured');
      },
      async cancelFineTune(jobId: string) {
        throw new ServiceUnavailableException('Azure OpenAI fine-tuning cancellation adapter is not configured');
      },
      async listFineTunes() {
        return [];
      },
    });

    // Together AI Provider
    this.providers.set('together', {
      name: 'together',
      async createFineTune(request: FineTuneRequest) {
        throw new ServiceUnavailableException('Together AI fine-tuning adapter is not configured');
      },
      async getFineTuneStatus(jobId: string) {
        throw new ServiceUnavailableException('Together AI fine-tuning status adapter is not configured');
      },
      async cancelFineTune(jobId: string) {
        throw new ServiceUnavailableException('Together AI fine-tuning cancellation adapter is not configured');
      },
      async listFineTunes() {
        return [];
      },
    });
  }

  private mapOpenAIStatus(status: string): FineTuneStatus {
    const mapping: Record<string, FineTuneStatus> = {
      'validating_files': FineTuneStatus.VALIDATING,
      'queued': FineTuneStatus.QUEUED,
      'running': FineTuneStatus.RUNNING,
      'succeeded': FineTuneStatus.SUCCEEDED,
      'failed': FineTuneStatus.FAILED,
      'cancelled': FineTuneStatus.CANCELLED,
    };
    return mapping[status] || FineTuneStatus.PENDING;
  }

  private mapOpenAIStatusToJobStatus(data: any): FineTuneJobStatus {
    return {
      fine_tune: {
        status: data.status,
        trained_tokens: data.trained_tokens,
        results: data.results,
        fine_tuned_model: data.fine_tuned_model,
        fine_tuned_model_id: data.id,
        error_message: data.error?.message,
      },
      progress: data.trained_tokens ? Math.min(100, (data.trained_tokens / (data.hyperparameters?.n_epochs || 1) / 1000) * 100) : 0,
      current_step: data.trained_tokens,
      total_steps: data.hyperparameters?.n_epochs ? data.hyperparameters.n_epochs * 1000 : undefined,
      estimated_time_remaining: data.estimated_finish ? new Date(data.estimated_finish * 1000).getTime() - Date.now() : undefined,
      recent_events: data.events?.map((e: any) => ({
        id: e.id,
        fine_tune_id: data.id,
        event_type: e.type,
        message: e.message,
        data: e.data,
        created_at: new Date(e.created_at * 1000),
      })) || [],
    };
  }

  private getProvider(name: string): FineTuneProviderClient {
    const provider = this.providers.get(name);
    if (!provider) {
      throw new ServiceUnavailableException(`Fine-tune provider '${name}' not available`);
    }
    return provider;
  }

  async createFineTune(
    organizationId: string,
    createdBy: string,
    request: FineTuneRequest,
  ): Promise<FineTune> {
    if (request.provider !== FineTuneProvider.OPENAI) {
      throw new ServiceUnavailableException(`Fine-tuning provider '${request.provider}' is not configured`);
    }
    if (!process.env.OPENAI_API_KEY) {
      throw new ServiceUnavailableException('OPENAI_API_KEY is not configured');
    }
    if (request.training_data?.format !== 'jsonl' || !/^file-[A-Za-z0-9_-]+$/.test(request.training_data?.provider_file_id || '')) {
      throw new BadRequestException('OpenAI fine-tuning requires JSONL and a provider_file_id uploaded to OpenAI');
    }
    const trainingDataCheck = await this.validateTrainingData(
      organizationId,
      request.training_data.file_id,
      request.training_data.format,
    );
    if (!trainingDataCheck.valid) {
      throw new BadRequestException(`Invalid training data: ${trainingDataCheck.format_errors.slice(0, 5).join('; ')}`);
    }

    if (request.validation_data) {
      if (!request.validation_data.file_id || !/^file-[A-Za-z0-9_-]+$/.test(request.validation_data.provider_file_id || '')) {
        throw new BadRequestException('Validation data requires an internal file_id and an OpenAI provider_file_id');
      }
      const validationDataCheck = await this.validateTrainingData(
        organizationId,
        request.validation_data.file_id,
        'jsonl',
      );
      if (!validationDataCheck.valid) {
        throw new BadRequestException(`Invalid validation data: ${validationDataCheck.format_errors.slice(0, 5).join('; ')}`);
      }
      request.validation_data.num_examples = validationDataCheck.num_examples;
    }

    // Check entitlements
    await this.entitlements.assertStorageAvailable(organizationId, 100); // Estimate 100MB for fine-tune

    const fineTune = this.fineTuneRepo.create({
      organization_id: organizationId,
      created_by: createdBy,
      name: request.name,
      description: request.description,
      provider: request.provider,
      base_model: request.base_model,
      custom_base_model: request.custom_base_model,
      training_data: {
        ...request.training_data,
        num_examples: trainingDataCheck.num_examples,
        num_tokens: trainingDataCheck.num_tokens,
      },
      validation_data: request.validation_data,
      hyperparameters: request.hyperparameters || {},
      suffix: request.suffix,
      status: FineTuneStatus.PENDING,
    });

    const saved = await this.fineTuneRepo.save(fineTune);

    // Start fine-tuning asynchronously
    this.startFineTune(saved.id).catch(err => {
      this.logger.error(`Fine-tune ${saved.id} failed to start: ${err.message}`);
    });

    return saved;
  }

  private async startFineTune(fineTuneId: string): Promise<void> {
    const fineTune = await this.fineTuneRepo.findOne({ where: { id: fineTuneId } });
    if (!fineTune) return;

    try {
      const provider = this.getProvider(fineTune.provider);
      const validating = await this.fineTuneRepo.update(
        { id: fineTuneId, status: FineTuneStatus.PENDING },
        { status: FineTuneStatus.VALIDATING },
      );
      if (!validating.affected) return;

      const result = await provider.createFineTune({
        organization_id: fineTune.organization_id,
        created_by: fineTune.created_by,
        name: fineTune.name,
        description: fineTune.description,
        provider: fineTune.provider,
        base_model: fineTune.base_model,
        custom_base_model: fineTune.custom_base_model,
        training_data: fineTune.training_data,
        validation_data: fineTune.validation_data,
        hyperparameters: fineTune.hyperparameters,
        suffix: fineTune.suffix,
      });

      const started = await this.fineTuneRepo.update(
        { id: fineTuneId, status: FineTuneStatus.VALIDATING },
        { status: result.status, provider_job_id: result.job_id },
      );
      if (!started.affected) {
        await provider.cancelFineTune(result.job_id);
        return;
      }

      // Start polling for status updates
      void this.pollFineTuneStatus(fineTuneId, result.job_id);
    } catch (error) {
      await this.fineTuneRepo.update(
        { id: fineTuneId, status: FineTuneStatus.VALIDATING },
        {
          status: FineTuneStatus.FAILED,
          error_message: error instanceof Error ? error.message : String(error),
          completed_at: new Date(),
        },
      );
    }
  }

  private async pollFineTuneStatus(fineTuneId: string, jobId: string): Promise<void> {
    const poll = async () => {
      try {
        const fineTune = await this.fineTuneRepo.findOne({ where: { id: fineTuneId } });
        if (!fineTune) return;

        const provider = this.getProvider(fineTune.provider);
        const status = await provider.getFineTuneStatus(jobId);

        const nextStatus = this.mapOpenAIStatus(status.fine_tune?.status || 'running');
        const terminal = [FineTuneStatus.SUCCEEDED, FineTuneStatus.FAILED, FineTuneStatus.CANCELLED].includes(nextStatus);
        const updateResult = await this.fineTuneRepo.update(
          { id: fineTuneId, status: In([FineTuneStatus.VALIDATING, FineTuneStatus.QUEUED, FineTuneStatus.RUNNING]) },
          {
            status: nextStatus,
            trained_tokens: status.fine_tune?.trained_tokens || 0,
            training_steps: status.current_step,
            final_loss: status.fine_tune?.results?.final_loss,
            validation_loss: status.fine_tune?.results?.validation_loss,
            metrics: status.fine_tune?.results?.metrics,
            fine_tuned_model: status.fine_tune?.fine_tuned_model,
            fine_tuned_model_id: status.fine_tune?.fine_tuned_model_id,
            ...(nextStatus === FineTuneStatus.RUNNING && !fineTune.started_at ? { started_at: new Date() } : {}),
            ...(terminal ? {
              completed_at: new Date(),
              error_message: status.fine_tune?.error_message || null,
            } : {}),
          },
        );
        if (!updateResult.affected || terminal) return;

        // Schedule next poll
        setTimeout(poll, this.statusPollInterval);
      } catch (error) {
        this.logger.error(`Polling failed for fine-tune ${fineTuneId}: ${error.message}`);
        setTimeout(poll, this.statusPollInterval * 2);
      }
    };

    await poll();
  }

  async getFineTune(organizationId: string, fineTuneId: string): Promise<FineTune> {
    const fineTune = await this.fineTuneRepo.findOne({
      where: { id: fineTuneId, organization_id: organizationId },
    });
    if (!fineTune) throw new NotFoundException('Fine-tune job not found');
    return fineTune;
  }

  async listFineTunes(
    organizationId: string,
    options: { status?: FineTuneStatus; page?: number; limit?: number } = {},
  ): Promise<{ items: FineTune[]; total: number }> {
    const qb = this.fineTuneRepo
      .createQueryBuilder('ft')
      .where('ft.organization_id = :orgId', { orgId: organizationId });

    if (options.status) {
      qb.andWhere('ft.status = :status', { status: options.status });
    }

    qb.orderBy('ft.created_at', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async cancelFineTune(organizationId: string, fineTuneId: string): Promise<FineTune> {
    const fineTune = await this.getFineTune(organizationId, fineTuneId);

    if (![FineTuneStatus.PENDING, FineTuneStatus.VALIDATING, FineTuneStatus.QUEUED, FineTuneStatus.RUNNING].includes(fineTune.status)) {
      throw new BadRequestException(`Cannot cancel fine-tune in status: ${fineTune.status}`);
    }

    if (fineTune.status === FineTuneStatus.VALIDATING && !fineTune.provider_job_id) {
      throw new BadRequestException('Fine-tune provider job is being created; retry cancellation after it is queued');
    }

    if (fineTune.provider_job_id) {
      const provider = this.getProvider(fineTune.provider);
      try {
        await provider.cancelFineTune(fineTune.provider_job_id);
      } catch (error) {
        throw new ServiceUnavailableException(
          `Provider cancellation failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    const cancelled = await this.fineTuneRepo.update(
      { id: fineTuneId, organization_id: organizationId, status: In([
        FineTuneStatus.PENDING,
        FineTuneStatus.VALIDATING,
        FineTuneStatus.QUEUED,
        FineTuneStatus.RUNNING,
      ]) },
      { status: FineTuneStatus.CANCELLED, completed_at: new Date() },
    );
    if (!cancelled.affected) throw new BadRequestException('Fine-tune status changed before cancellation completed');
    return this.getFineTune(organizationId, fineTuneId);
  }

  async getFineTuneEvents(
    organizationId: string,
    fineTuneId: string,
    page = 1,
    limit = 50,
  ): Promise<FineTuneEvent[]> {
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 200) {
      throw new BadRequestException('page must be positive and limit must be between 1 and 200');
    }
    const fineTune = await this.getFineTune(organizationId, fineTuneId);
    if (!fineTune.provider_job_id) return [];
    const provider = this.getProvider(fineTune.provider);
    const status = await provider.getFineTuneStatus(fineTune.provider_job_id);
    return (status.recent_events || []).slice((page - 1) * limit, page * limit);
  }

  async getFineTuneMetrics(organizationId: string, fineTuneId: string): Promise<{
    training_loss: number[];
    validation_loss: number[];
    learning_rate: number[];
    tokens_per_second: number[];
  }> {
    const fineTune = await this.getFineTune(organizationId, fineTuneId);
    if (!fineTune.provider_job_id) {
      throw new ServiceUnavailableException('Provider metrics are not available until the job starts');
    }
    const status = await this.getProvider(fineTune.provider).getFineTuneStatus(fineTune.provider_job_id);
    const metrics = status.fine_tune?.results?.metrics || {};
    const numericSeries = (value: unknown): number[] =>
      Array.isArray(value) ? value.map(Number).filter(Number.isFinite) : [];
    return {
      training_loss: numericSeries(metrics.training_loss),
      validation_loss: numericSeries(metrics.validation_loss),
      learning_rate: numericSeries(metrics.learning_rate),
      tokens_per_second: numericSeries(metrics.tokens_per_second),
    };
  }

  async estimateCost(
    baseModel: BaseModel,
    trainingTokens: number,
    epochs: number = 1,
  ): Promise<{ estimated_cost_usd: number; breakdown: Record<string, number | BaseModel> }> {
    const rates: Record<BaseModel, { training_per_1k: number }> = {
      [BaseModel.GPT_3_5_TURBO]: { training_per_1k: 0.008 },
      [BaseModel.GPT_4O_MINI]: { training_per_1k: 0.003 },
      [BaseModel.GPT_4O]: { training_per_1k: 0.025 },
      [BaseModel.BABBAGE_002]: { training_per_1k: 0.0004 },
      [BaseModel.DAVINCI_002]: { training_per_1k: 0.003 },
      [BaseModel.COMMAND_R]: { training_per_1k: 0.001 },
      [BaseModel.LLAMA_3_1_8B]: { training_per_1k: 0.0008 },
      [BaseModel.LLAMA_3_1_70B]: { training_per_1k: 0.008 },
      [BaseModel.MISTRAL_7B]: { training_per_1k: 0.0005 },
      [BaseModel.MIXTRAL_8X7B]: { training_per_1k: 0.002 },
      [BaseModel.CUSTOM]: { training_per_1k: 0 },
    };

    const rate = rates[baseModel] || rates[BaseModel.GPT_4O_MINI];
    const totalTokens = trainingTokens * epochs;
    const cost = (totalTokens / 1000) * rate.training_per_1k;

    return {
      estimated_cost_usd: Math.round(cost * 10000) / 10000,
      breakdown: {
        base_model: baseModel,
        training_tokens: trainingTokens,
        epochs,
        total_tokens: totalTokens,
        rate_per_1k: rate.training_per_1k,
      },
    };
  }

  async validateTrainingData(
    organizationId: string,
    fileId: string,
    format: string = 'jsonl',
  ): Promise<{
    valid: boolean;
    num_examples: number;
    num_tokens: number;
    format_errors: string[];
    warnings: string[];
  }> {
    if (format !== 'jsonl') {
      return {
        valid: false,
        num_examples: 0,
        num_tokens: 0,
        format_errors: ['Only JSONL chat training data is supported by the configured provider'],
        warnings: [],
      };
    }
    let bytes: Buffer;
    try {
      bytes = await this.documentService.getDocumentContent(organizationId, fileId);
    } catch (error) {
      if (error instanceof NotFoundException) {
        return { valid: false, num_examples: 0, num_tokens: 0, format_errors: ['File not found'], warnings: [] };
      }
      throw error;
    }
    if (bytes.byteLength > 50 * 1024 * 1024) {
      return { valid: false, num_examples: 0, num_tokens: 0, format_errors: ['Training data exceeds 50 MB'], warnings: [] };
    }
    const lines = bytes.toString('utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim());
    const errors: string[] = [];
    let tokenCharacters = 0;
    lines.forEach((line, index) => {
      let record: any;
      try {
        record = JSON.parse(line);
      } catch {
        if (errors.length < 20) errors.push(`Line ${index + 1} is not valid JSON`);
        return;
      }
      const messages = record?.messages;
      const validRoles = new Set(['system', 'developer', 'user', 'assistant', 'tool']);
      if (!Array.isArray(messages) || messages.length < 2 ||
          !messages.some((message: any) => message?.role === 'user') ||
          !messages.some((message: any) => message?.role === 'assistant') ||
          messages.some((message: any) => !validRoles.has(message?.role) || typeof message?.content !== 'string')) {
        if (errors.length < 20) errors.push(`Line ${index + 1} must contain valid user and assistant messages`);
        return;
      }
      tokenCharacters += messages.reduce((sum: number, message: any) => sum + message.content.length, 0);
    });
    if (!lines.length) errors.push('Training file is empty');
    return {
      valid: errors.length === 0,
      num_examples: errors.length === 0 ? lines.length : 0,
      num_tokens: errors.length === 0 ? Math.ceil(tokenCharacters / 4) : 0,
      format_errors: errors,
      warnings: [],
    };
  }
}
