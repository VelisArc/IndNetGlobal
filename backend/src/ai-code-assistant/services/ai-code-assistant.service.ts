import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AiCodeAssistantSession,
  AiCodeAssistantSnippet,
  CodeAssistantTask,
  CodeAssistantLanguage,
  CodeAssistantStatus,
} from '../entities';
import {
  CreateSessionDto,
  UpdateSessionDto,
  ListSessionsDto,
  SessionResponseDto,
} from '../dto';

const AVG_TOKENS_PER_CHAR = 0.25;
const COST_PER_1K_TOKENS = 0.002; // USD

@Injectable()
export class AiCodeAssistantService {
  private readonly logger = new Logger(AiCodeAssistantService.name);

  constructor(
    @InjectRepository(AiCodeAssistantSession)
    private readonly sessionRepository: Repository<AiCodeAssistantSession>,
    @InjectRepository(AiCodeAssistantSnippet)
    private readonly snippetRepository: Repository<AiCodeAssistantSnippet>,
  ) {}

  async createSession(
    dto: CreateSessionDto,
    organizationId: string,
    userId: string,
  ): Promise<SessionResponseDto> {
    const estimatedTokens = Math.ceil(dto.prompt.length * AVG_TOKENS_PER_CHAR);
    const costCents = Math.round(
      (estimatedTokens / 1000) * COST_PER_1K_TOKENS * 100,
    );

    const session = this.sessionRepository.create({
      ...dto,
      organization_id: organizationId,
      user_id: userId,
      status: CodeAssistantStatus.PENDING,
      token_count: estimatedTokens,
      cost_cents: costCents,
      suggestions: [],
      metadata: dto.metadata ?? {},
    });
    const saved = await this.sessionRepository.save(session);
    return this.toResponse(saved);
  }

  async listSessions(
    dto: ListSessionsDto,
    organizationId: string,
  ): Promise<{ data: SessionResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.sessionRepository
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(s.title ILIKE :search OR s.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.task_type) {
      qb.andWhere('s.task_type = :task', { task: dto.task_type });
    }
    if (dto.status) {
      qb.andWhere('s.status = :status', { status: dto.status });
    }

    qb.orderBy('s.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getSession(
    id: string,
    organizationId: string,
  ): Promise<SessionResponseDto> {
    const session = await this.sessionRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!session) {
      throw new NotFoundException('Code assistant session not found');
    }
    return this.toResponse(session);
  }

  async updateSession(
    id: string,
    dto: UpdateSessionDto,
    organizationId: string,
  ): Promise<SessionResponseDto> {
    const session = await this.sessionRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!session) {
      throw new NotFoundException('Code assistant session not found');
    }
    Object.assign(session, dto);
    if (dto.status === CodeAssistantStatus.COMPLETED && !session.completed_at) {
      const now = new Date();
      (session as any).completed_at = now;
    }
    const saved = await this.sessionRepository.save(session);
    return this.toResponse(saved);
  }

  async deleteSession(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const session = await this.sessionRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!session) {
      throw new NotFoundException('Code assistant session not found');
    }
    await this.sessionRepository.remove(session);
  }

  async saveSnippet(
    sessionId: string,
    organizationId: string,
    code: string,
    language: CodeAssistantLanguage,
    description?: string,
    tags?: string[],
  ): Promise<any> {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, organization_id: organizationId },
    });
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const snippet = this.snippetRepository.create({
      organization_id: organizationId,
      session_id: sessionId,
      language,
      code,
      description,
      tags: tags ?? [],
      usage_count: 0,
      is_favorite: false,
    });
    const saved = await this.snippetRepository.save(snippet);
    return saved;
  }

  async getStats(organizationId: string): Promise<any> {
    const sessions = await this.sessionRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_sessions: sessions.length,
      by_status: sessions.reduce((acc, s) => {
        acc[s.status] = (acc[s.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_task: sessions.reduce((acc, s) => {
        acc[s.task_type] = (acc[s.task_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_tokens: sessions.reduce((s, x) => s + x.token_count, 0),
      total_cost_cents: sessions.reduce((s, x) => s + x.cost_cents, 0),
      completed_sessions: sessions.filter(
        (s) => s.status === CodeAssistantStatus.COMPLETED,
      ).length,
    };
  }

  private toResponse(session: AiCodeAssistantSession): SessionResponseDto {
    return {
      id: session.id,
      organization_id: session.organization_id,
      user_id: session.user_id,
      title: session.title,
      description: session.description,
      task_type: session.task_type,
      language: session.language,
      status: session.status,
      prompt: session.prompt,
      context_code: session.context_code,
      generated_code: session.generated_code,
      explanation: session.explanation,
      suggestions: session.suggestions,
      metadata: session.metadata,
      token_count: session.token_count,
      cost_cents: session.cost_cents,
      completed_at: session.completed_at,
      created_at: session.created_at,
      updated_at: session.updated_at,
    };
  }
}
