import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Logger,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import {
  AiContentGeneration,
  ContentType,
  ContentGenerationStatus,
} from './entities/ai-content-generation.entity';
import { ContentTemplate, TemplateCategory } from './entities/content-template.entity';
import { ContentAsset } from './entities/content-asset.entity';
import { ContentGenerationJob, JobStatus, JobPriority } from './entities/content-generation-job.entity';
import { ContentReview } from './entities/content-review.entity';

import { CreateContentGenerationDto, CreateGuardrailsDto, CreateSeoDto } from './dto/create-content-generation.dto';
import { ExecuteGenerationDto, GenerationPriority } from './dto/execute-generation.dto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

@Injectable()
export class AiContentGenerationService {
  private readonly logger = new Logger(AiContentGenerationService.name);

  constructor(
    @InjectRepository(AiContentGeneration)
    private readonly generatorRepository: Repository<AiContentGeneration>,
    @InjectRepository(ContentTemplate)
    private readonly templateRepository: Repository<ContentTemplate>,
    @InjectRepository(ContentAsset)
    private readonly assetRepository: Repository<ContentAsset>,
    @InjectRepository(ContentGenerationJob)
    private readonly jobRepository: Repository<ContentGenerationJob>,
    @InjectRepository(ContentReview)
    private readonly reviewRepository: Repository<ContentReview>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {}

  async createGenerator(
    createDto: CreateContentGenerationDto,
    userId: string,
    organizationId: string,
  ): Promise<AiContentGeneration> {
    const existingName = await this.generatorRepository.findOne({
      where: { name: createDto.name, organizationId },
    });
    if (existingName) {
      throw new ConflictException('A generator with this name already exists in your organization');
    }

    const generator = this.generatorRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
      configuration: {
        model: createDto.configuration?.model || 'gpt-4',
        temperature: createDto.configuration?.temperature ?? 0.7,
        maxTokens: createDto.configuration?.maxTokens ?? 4096,
        topP: createDto.configuration?.topP ?? 1.0,
        frequencyPenalty: createDto.configuration?.frequencyPenalty ?? 0,
        presencePenalty: createDto.configuration?.presencePenalty ?? 0,
        systemPrompt: createDto.configuration?.systemPrompt,
        responseFormat: createDto.configuration?.responseFormat || 'text',
      },
      performance: {
        totalGenerations: 0,
        successfulGenerations: 0,
        failedGenerations: 0,
        averageGenerationTimeMs: 0,
        averageQualityScore: 0,
        totalTokensUsed: 0,
        totalCost: 0,
        lastGeneratedAt: null,
      },
      usage: {
        currentMonthGenerations: 0,
        currentMonthTokens: 0,
        currentMonthCost: 0,
        quotaGenerations: 0,
        quotaTokens: 0,
        quotaCost: 0,
      },
    });

    const saved = await this.generatorRepository.save(generator);

    this.eventEmitter.emit('content-generation.generator.created', {
      generatorId: saved.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async findAllGenerators(
    organizationId: string,
    filters: {
      type?: ContentType;
      status?: ContentGenerationStatus;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: AiContentGeneration[]; total: number; page: number; limit: number }> {
    const { type, status, search, page = 1, limit = 20 } = filters;

    const queryBuilder = this.generatorRepository
      .createQueryBuilder('generator')
      .where('generator.organizationId = :organizationId', { organizationId });

    if (type) {
      queryBuilder.andWhere('generator.type = :type', { type });
    }

    if (status) {
      queryBuilder.andWhere('generator.status = :status', { status });
    }

    if (search) {
      queryBuilder.andWhere(
        '(generator.name ILIKE :search OR generator.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    queryBuilder.orderBy('generator.createdAt', 'DESC');
    queryBuilder.skip((page - 1) * limit);
    queryBuilder.take(limit);

    const [data, total] = await queryBuilder.getManyAndCount();

    return { data, total, page, limit };
  }

  async findGeneratorById(id: string, organizationId: string): Promise<AiContentGeneration> {
    const generator = await this.generatorRepository.findOne({
      where: { id, organizationId },
      relations: ['jobs', 'templates', 'assets', 'reviews'],
    });

    if (!generator) {
      throw new NotFoundException('Content generator not found');
    }

    return generator;
  }

  async updateGenerator(
    id: string,
    updateDto: Partial<CreateContentGenerationDto>,
    organizationId: string,
  ): Promise<AiContentGeneration> {
    const generator = await this.findGeneratorById(id, organizationId);

    Object.assign(generator, updateDto);
    await this.generatorRepository.save(generator);

    this.eventEmitter.emit('content-generation.generator.updated', {
      generatorId: id,
      organizationId,
    });

    return generator;
  }

  async deleteGenerator(id: string, organizationId: string): Promise<void> {
    const generator = await this.findGeneratorById(id, organizationId);

    await this.generatorRepository.remove(generator);

    this.eventEmitter.emit('content-generation.generator.deleted', {
      generatorId: id,
      organizationId,
    });
  }

  async createTemplate(
    generatorId: string,
    createDto: {
      key: string;
      name: string;
      description?: string;
      category: TemplateCategory;
      promptTemplate: string;
      variables?: any[];
      systemPrompt?: string;
      configuration?: any;
    },
    organizationId: string,
    userId: string,
  ): Promise<ContentTemplate> {
    const generator = await this.findGeneratorById(generatorId, organizationId);

    const existingKey = await this.templateRepository.findOne({
      where: { key: createDto.key, organizationId },
    });
    if (existingKey) {
      throw new ConflictException('A template with this key already exists');
    }

    const template = this.templateRepository.create({
      ...createDto,
      organizationId,
      generatorId,
    });

    const saved = await this.templateRepository.save(template);

    this.eventEmitter.emit('content-generation.template.created', {
      templateId: saved.id,
      generatorId,
      organizationId,
      userId,
    });

    return saved;
  }

  async executeGeneration(
    executeDto: ExecuteGenerationDto,
    organizationId: string,
    userId: string,
  ): Promise<{ jobId: string; status: string; output?: string; tokenUsage?: number }> {
    let generator: AiContentGeneration | null = null;

    if (executeDto.generatorId) {
      generator = await this.findGeneratorById(executeDto.generatorId, organizationId);
    }

    if (!generator) {
      generator = await this.generatorRepository.findOne({
        where: { organizationId, status: ContentGenerationStatus.ACTIVE },
        order: { createdAt: 'DESC' },
      });

      if (!generator) {
        throw new NotFoundException('No active content generator found for your organization');
      }
    }

    const job = this.jobRepository.create({
      generatorId: generator.id,
      organizationId,
      triggeredById: userId,
      prompt: executeDto.prompt,
      status: JobStatus.PENDING,
      context: {
        ...(executeDto.context || {}),
        execution: {
          model: executeDto.modelOverride || generator.configuration.model,
          temperature: executeDto.temperatureOverride ?? generator.configuration.temperature,
          maxTokens: executeDto.maxTokensOverride ?? generator.configuration.maxTokens,
          topP: generator.configuration.topP,
          frequencyPenalty: generator.configuration.frequencyPenalty,
          presencePenalty: generator.configuration.presencePenalty,
        },
      },
      priority: (executeDto.priority as unknown as JobPriority) || JobPriority.NORMAL,
      tags: executeDto.tags || [],
      referenceId: executeDto.referenceId,
      startTime: new Date(),
      endTime: null,
      duration: null,
      tokenUsage: null,
      cost: null,
      output: null,
      error: null,
    });

    const savedJob = await this.jobRepository.save(job);

    this.eventEmitter.emit('content-generation.job.queued', {
      jobId: savedJob.id,
      generatorId: generator.id,
      organizationId,
      userId,
    });

    // Async execution
    setImmediate(async () => {
      await this.processGenerationJob(savedJob.id, userId);
    });

    return {
      jobId: savedJob.id,
      status: 'pending',
    };
  }

  private async processGenerationJob(jobId: string, userId: string): Promise<void> {
    const job = await this.jobRepository.findOne({
      where: { id: jobId },
      relations: ['generator'],
    });

    if (!job) {
      this.logger.error(`Job not found: ${jobId}`);
      return;
    }

    try {
      job.status = JobStatus.PROCESSING;
      job.startTime = new Date();
      await this.jobRepository.save(job);

      this.eventEmitter.emit('content-generation.job.processing', {
        jobId,
      });

      // Call AI service (simplified - in production would use actual AI SDK)
      const content = await this.callAIService(job);
      const output = this.buildGenerationOutput(content);

      job.output = output;
      job.status = JobStatus.COMPLETED;
      job.endTime = new Date();
      job.duration = job.endTime.getTime() - job.startTime.getTime();
      job.tokenUsage = { promptTokens: 100, completionTokens: 200, totalTokens: 300 };
      job.cost = 0.01;
      job.success = true;
      job.retryCount = 0;

      await this.jobRepository.save(job);

      this.eventEmitter.emit('content-generation.job.completed', {
        jobId,
        output,
        tokenUsage: job.tokenUsage,
        organizationId: job.organizationId,
        userId,
      });

      // Update generator performance
      const generator = job.generator;
      generator.performance.totalGenerations += 1;
      generator.performance.successfulGenerations += 1;
      generator.performance.totalCost += job.cost || 0;
      generator.performance.totalTokensUsed += job.tokenUsage?.totalTokens || 0;
      generator.performance.lastGeneratedAt = new Date();
      await this.generatorRepository.save(generator);
    } catch (error) {
      this.logger.error(`Job processing failed: ${error.message}`, error.stack);

      job.status = JobStatus.FAILED;
      job.endTime = new Date();
      job.duration = job.endTime.getTime() - job.startTime.getTime();
      job.error = error?.message || String(error);
      job.errorDetails = {
        code: 'GENERATION_FAILED',
        message: error?.message || String(error),
        stage: 'generation',
        recoverable: true,
        retryCount: job.retryCount ?? 0,
      };

      await this.jobRepository.save(job);

      this.eventEmitter.emit('content-generation.job.failed', {
        jobId,
        error: error.message,
        organizationId: job.organizationId,
        userId,
      });
    }
  }

  /**
   * Builds the structured `output` payload stored on a generation job from the
   * raw content string returned by the AI provider call.
   */
  private buildGenerationOutput(content: string): ContentGenerationJob['output'] {
    const words = content.trim().split(/\s+/).filter(Boolean);
    const wordCount = words.length;

    return {
      content,
      format: 'text',
      wordCount,
      characterCount: content.length,
      readingTimeMinutes: Math.max(1, Math.ceil(wordCount / 200)),
      qualityScore: 0,
      seoScore: null,
      readabilityScore: null,
      metadata: {
        generatedAt: new Date(),
      },
    };
  }

  private async callAIService(job: ContentGenerationJob): Promise<string> {
    // In production, this would call actual AI provider APIs
    // This is a placeholder that returns generated content based on prompt
    const systemPrompt = job.generator?.configuration?.systemPrompt || '';
    const fullPrompt = `${systemPrompt}\n\nGenerate content for: ${job.prompt}`;

    // Simulate AI response based on content type
    const contentType = job.generator?.type || ContentType.TEXT;

    switch (contentType) {
      case ContentType.EMAIL:
        return `Subject: Re: ${job.prompt}\n\nDear Valued Customer,\n\nThank you for reaching out about ${job.prompt}.\n\nWe appreciate your inquiry and will get back to you shortly.\n\nBest regards,\nThe Team`;
      case ContentType.BLOG_POST:
        return `## ${job.prompt}\n\nThis is an engaging blog post about ${job.prompt}.\n\n### Introduction\n\n${job.prompt} is a popular topic in our industry.\n\n### Key Points\n\n- Point 1: Understanding the fundamentals\n- Point 2: Best practices and trends\n- Point 3: Future outlook\n\n### Conclusion\n\n${job.prompt} continues to evolve, and staying informed is key to success.`;
      case ContentType.PRODUCT_DESCRIPTION:
        return `${job.prompt}\n\nElevate your experience with our premium ${job.prompt}. Designed for professionals who demand excellence, this product combines cutting-edge technology with exceptional quality. Perfect for your needs.`;
      default:
        return `Generated content for: ${job.prompt}\n\nThis is AI-generated content based on your prompt.\n\nAdditional details and refined content will be provided after further processing.`;
    }
  }

  async getJob(jobId: string, organizationId: string): Promise<ContentGenerationJob> {
    const job = await this.jobRepository.findOne({
      where: { id: jobId, organizationId },
      relations: ['generator', 'template'],
    });

    if (!job) {
      throw new NotFoundException('Generation job not found');
    }

    return job;
  }

  async getJobHistory(
    organizationId: string,
    filters: {
      status?: any;
      tags?: string[];
      dateFrom?: Date;
      dateTo?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: ContentGenerationJob[]; total: number; page: number; limit: number }> {
    const queryBuilder = this.jobRepository
      .createQueryBuilder('job')
      .where('job.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      queryBuilder.andWhere('job.status = :status', { status: filters.status });
    }

    if (filters.tags && filters.tags.length > 0) {
      queryBuilder.andWhere('job.tags && :tags', { tags: filters.tags });
    }

    if (filters.dateFrom) {
      queryBuilder.andWhere('job.createdAt >= :dateFrom', { dateFrom: filters.dateFrom });
    }

    if (filters.dateTo) {
      queryBuilder.andWhere('job.createdAt <= :dateTo', { dateTo: filters.dateTo });
    }

    queryBuilder.orderBy('job.createdAt', 'DESC');
    queryBuilder.skip(((filters.page || 1) - 1) * (filters.limit || 20));
    queryBuilder.take(filters.limit || 20);

    const [data, total] = await queryBuilder.getManyAndCount();

    return { data, total, page: filters.page || 1, limit: filters.limit || 20 };
  }

  async getAnalytics(organizationId: string): Promise<any> {
    const jobs = await this.jobRepository.find({ where: { organizationId } });
    const generators = await this.generatorRepository.find({ where: { organizationId } });

    const totalGenerations = jobs.length;
    const successfulGenerations = jobs.filter((j: any) => j.status === 'completed').length;
    const failedGenerations = jobs.filter((j: any) => j.status === 'failed').length;
    const totalCost = jobs.reduce((sum: number, j: any) => sum + (j.cost || 0), 0);
    const totalTokens = jobs.reduce((sum: number, j: any) => sum + (j.tokenUsage?.totalTokens || 0), 0);

    const avgDuration = totalGenerations > 0
      ? jobs.reduce((sum: number, j: any) => sum + (j.duration || 0), 0) / totalGenerations
      : 0;

    const successRate = totalGenerations > 0 ? (successfulGenerations / totalGenerations) * 100 : 0;

    return {
      summary: {
        totalGenerations,
        successfulGenerations,
        failedGenerations,
        successRate: Math.round(successRate * 100) / 100,
        totalCost: Math.round(totalCost * 100) / 100,
        totalTokens,
        avgDurationMs: Math.round(avgDuration),
      },
      byType: generators.reduce((acc: any, g: any) => {
        acc[g.type] = (acc[g.type] || 0) + (g.performance?.totalGenerations || 0);
        return acc;
      }, {}),
      byContentType: generators.reduce((acc: any, g: any) => {
        acc[g.type] = (acc[g.type] || 0) + (g.performance?.totalGenerations || 0);
        return acc;
      }, {}),
      trends: {
        daily: jobs.slice(-30).map((j: any) => ({
          date: j.createdAt.toISOString().split('T')[0],
          count: 1,
        })),
        weekly: jobs.slice(-90).map((j: any) => ({
          week: j.createdAt.toISOString().split('T')[0],
          count: 1,
        })),
      },
    };
  }

  @Cron('0 0 * * *')
  async cleanupOldJobs(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90);

    await this.jobRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .andWhere('organizationId = :organizationId', { organizationId: this.configService.get('DEFAULT_ORG_ID') })
      .execute();
  }
}