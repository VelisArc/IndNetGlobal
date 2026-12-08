import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AiAgentSession,
  AgentMessage,
  AgentSessionStatus,
  AgentModality,
  MessageType,
} from '../entities';
import {
  CreateSessionDto,
  UpdateSessionDto,
  ListSessionsDto,
  SessionResponseDto,
} from '../dto';

@Injectable()
export class MultimodalAiAgentsService {
  private readonly logger = new Logger(MultimodalAiAgentsService.name);

  constructor(
    @InjectRepository(AiAgentSession)
    private readonly sessionRepository: Repository<AiAgentSession>,
    @InjectRepository(AgentMessage)
    private readonly messageRepository: Repository<AgentMessage>,
  ) {}

  async createSession(
    dto: CreateSessionDto,
    organizationId: string,
    userId: string,
  ): Promise<SessionResponseDto> {
    const session = this.sessionRepository.create({
      ...dto,
      organization_id: organizationId,
      user_id: userId,
      status: dto.status ?? AgentSessionStatus.ACTIVE,
      supported_modalities: dto.supported_modalities ?? [dto.agent_modality],
      capabilities: dto.capabilities ?? [],
      model_config: dto.model_config ?? {},
      system_prompts: dto.system_prompts ?? [],
      tools: dto.tools ?? [],
      total_messages: 0,
      total_tool_calls: 0,
      token_count: 0,
      cost_cents: 0,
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
      qb.andWhere('(s.session_name ILIKE :search OR s.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.agent_modality) {
      qb.andWhere('s.agent_modality = :modality', { modality: dto.agent_modality });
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
      throw new NotFoundException('AI agent session not found');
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
      throw new NotFoundException('AI agent session not found');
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
      throw new NotFoundException('AI agent session not found');
    }
    await this.sessionRepository.remove(session);
  }

  async sendMessage(
    sessionId: string,
    organizationId: string,
    userId: string,
    messageType: MessageType,
    content: string,
    attachments?: any[],
    modalityData?: any,
    toolCalls?: any,
  ): Promise<any> {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, organization_id: organizationId },
    });
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const message = this.messageRepository.create({
      organization_id: organizationId,
      session_id: sessionId,
      user_id: userId,
      message_type: messageType,
      content,
      attachments: attachments ?? [],
      modality_data: modalityData ?? {},
      tool_calls: toolCalls ?? {},
      tool_results: {},
      metadata: {},
      token_count: Math.ceil(content.length * 0.25),
      cost_cents: 0,
    });
    const savedMessage = await this.messageRepository.save(message);

    const estimatedTokens = Math.ceil(content.length * 0.25);
    const costCents = Math.round((estimatedTokens / 1000) * 0.002 * 100);

    await this.sessionRepository.increment({ id: sessionId }, 'total_messages', 1);
    await this.sessionRepository.increment({ id: sessionId }, 'token_count', estimatedTokens);
    await this.sessionRepository.increment({ id: sessionId }, 'cost_cents', costCents);
    await this.sessionRepository.update(sessionId, { last_message_at: new Date() });

    return savedMessage;
  }

  async getStats(organizationId: string): Promise<any> {
    const sessions = await this.sessionRepository.find({
      where: { organization_id: organizationId },
    });
    const messages = await this.messageRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_sessions: sessions.length,
      active_sessions: sessions.filter(
        (s) => s.status === AgentSessionStatus.ACTIVE,
      ).length,
      by_modality: sessions.reduce((acc, s) => {
        acc[s.agent_modality] = (acc[s.agent_modality] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: sessions.reduce((acc, s) => {
        acc[s.status] = (acc[s.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_messages: messages.length,
      total_messages_count: sessions.reduce((s, x) => s + x.total_messages, 0),
      total_tool_calls: sessions.reduce((s, x) => s + x.total_tool_calls, 0),
      total_tokens: sessions.reduce((s, x) => s + x.token_count, 0),
      total_cost_cents: sessions.reduce((s, x) => s + x.cost_cents, 0),
      messages_by_type: messages.reduce((acc, m) => {
        acc[m.message_type] = (acc[m.message_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }

  private toResponse(session: AiAgentSession): SessionResponseDto {
    return {
      id: session.id,
      organization_id: session.organization_id,
      user_id: session.user_id,
      session_name: session.session_name,
      description: session.description,
      agent_modality: session.agent_modality,
      status: session.status,
      supported_modalities: session.supported_modalities,
      capabilities: session.capabilities,
      model_config: session.model_config,
      system_prompts: session.system_prompts,
      tools: session.tools,
      total_messages: session.total_messages,
      total_tool_calls: session.total_tool_calls,
      token_count: session.token_count,
      cost_cents: session.cost_cents,
      last_message_at: session.last_message_at,
      created_at: session.created_at,
      updated_at: session.updated_at,
    };
  }
}
