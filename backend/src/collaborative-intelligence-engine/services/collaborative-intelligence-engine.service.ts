import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CollaborationSession,
  CollaborationContribution,
  CollaborationSessionStatus,
  CollaborationSessionType,
  ContributionType,
} from '../entities';
import {
  CreateSessionDto,
  UpdateSessionDto,
  ListSessionsDto,
  SessionResponseDto,
} from '../dto';

@Injectable()
export class CollaborativeIntelligenceEngineService {
  private readonly logger = new Logger(
    CollaborativeIntelligenceEngineService.name,
  );

  constructor(
    @InjectRepository(CollaborationSession)
    private readonly sessionRepository: Repository<CollaborationSession>,
    @InjectRepository(CollaborationContribution)
    private readonly contributionRepository: Repository<CollaborationContribution>,
  ) {}

  async createSession(
    dto: CreateSessionDto,
    organizationId: string,
    userId: string,
  ): Promise<SessionResponseDto> {
    const session = this.sessionRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? CollaborationSessionStatus.SCHEDULED,
      participants: dto.participants ?? [],
      moderators: dto.moderators ?? [],
      observers: dto.observers ?? [],
      agenda: dto.agenda ?? {},
      collaboration_rules: dto.collaboration_rules ?? {},
      ai_assistance_config: dto.ai_assistance_config ?? {},
      total_contributions: 0,
      total_ideas: 0,
      total_decisions: 0,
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
    if (dto.session_type) {
      qb.andWhere('s.session_type = :type', { type: dto.session_type });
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
      throw new NotFoundException('Collaboration session not found');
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
      throw new NotFoundException('Collaboration session not found');
    }
    Object.assign(session, dto);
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
      throw new NotFoundException('Collaboration session not found');
    }
    await this.sessionRepository.remove(session);
  }

  async addContribution(
    sessionId: string,
    organizationId: string,
    userId: string,
    contributionType: ContributionType,
    content: string,
    metadata?: any,
    tags?: string[],
  ): Promise<any> {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, organization_id: organizationId },
    });
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const contribution = this.contributionRepository.create({
      organization_id: organizationId,
      session_id: sessionId,
      user_id: userId,
      contribution_type: contributionType,
      content,
      metadata: metadata ?? {},
      tags: tags ?? [],
      upvotes: 0,
      downvotes: 0,
      score: 0,
      is_accepted: false,
      is_flagged: false,
    });
    const saved = await this.contributionRepository.save(contribution);

    await this.sessionRepository.increment({ id: sessionId }, 'total_contributions', 1);
    if (contributionType === ContributionType.IDEA) {
      await this.sessionRepository.increment({ id: sessionId }, 'total_ideas', 1);
    }

    return saved;
  }

  async voteContribution(
    contributionId: string,
    organizationId: string,
    userId: string,
    isUpvote: boolean,
  ): Promise<any> {
    const contribution = await this.contributionRepository.findOne({
      where: { id: contributionId, organization_id: organizationId },
    });
    if (!contribution) {
      throw new NotFoundException('Contribution not found');
    }

    if (isUpvote) {
      contribution.upvotes += 1;
    } else {
      contribution.downvotes += 1;
    }
    contribution.score = contribution.upvotes - contribution.downvotes;
    const saved = await this.contributionRepository.save(contribution);
    return saved;
  }

  async getStats(organizationId: string): Promise<any> {
    const sessions = await this.sessionRepository.find({
      where: { organization_id: organizationId },
    });
    const contributions = await this.contributionRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_sessions: sessions.length,
      by_status: sessions.reduce((acc, s) => {
        acc[s.status] = (acc[s.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: sessions.reduce((acc, s) => {
        acc[s.session_type] = (acc[s.session_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_contributions: contributions.length,
      total_ideas: sessions.reduce((s, x) => s + x.total_ideas, 0),
      total_decisions: sessions.reduce((s, x) => s + x.total_decisions, 0),
      avg_contributions_per_session:
        sessions.length > 0
          ? Math.round(
              (contributions.length / sessions.length) * 100,
            ) / 100
          : 0,
      total_upvotes: contributions.reduce((s, c) => s + c.upvotes, 0),
      total_accepted: contributions.filter((c) => c.is_accepted).length,
    };
  }

  private toResponse(session: CollaborationSession): SessionResponseDto {
    return {
      id: session.id,
      organization_id: session.organization_id,
      created_by_id: session.created_by_id,
      title: session.title,
      description: session.description,
      session_type: session.session_type,
      status: session.status,
      participants: session.participants,
      moderators: session.moderators,
      observers: session.observers,
      agenda: session.agenda,
      collaboration_rules: session.collaboration_rules,
      ai_assistance_config: session.ai_assistance_config,
      total_contributions: session.total_contributions,
      total_ideas: session.total_ideas,
      total_decisions: session.total_decisions,
      outcome_summary: session.outcome_summary,
      outcome_status: session.outcome_status,
      started_at: session.started_at,
      completed_at: session.completed_at,
      created_at: session.created_at,
      updated_at: session.updated_at,
    };
  }
}
