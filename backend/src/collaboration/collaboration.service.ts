import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CollaborationWorkspace } from './entities/collaboration-workspace.entity';
import { CollaborationThread } from './entities/collaboration-thread.entity';
import { CollaborationMessage } from './entities/collaboration-message.entity';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class CollaborationService {
  constructor(
    @InjectRepository(CollaborationWorkspace)
    private readonly workspaceRepo: Repository<CollaborationWorkspace>,
    @InjectRepository(CollaborationThread)
    private readonly threadRepo: Repository<CollaborationThread>,
    @InjectRepository(CollaborationMessage)
    private readonly messageRepo: Repository<CollaborationMessage>,
    private readonly auditService: AuditService,
  ) {}

  // ==================== WORKSPACES ====================

  async createWorkspace(
    orgId: string,
    userId: string,
    dto: {
      name: string;
      description?: string;
      workspace_type: string;
      members?: string[];
      settings?: Record<string, any>;
      tags?: string[];
      is_public?: boolean;
      metadata?: Record<string, any>;
    },
  ) {
    const workspace = this.workspaceRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description,
      workspace_type: dto.workspace_type,
      owner_id: userId,
      members: dto.members ? [...new Set([...dto.members, userId])] : [userId],
      settings: dto.settings || {},
      tags: dto.tags || [],
      is_public: dto.is_public || false,
      metadata: dto.metadata || {},
    });

    const saved = await this.workspaceRepo.save(workspace);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'collaboration.workspace.created',
      resource_type: 'collaboration_workspace',
      resource_id: saved.id,
      metadata: { name: saved.name, type: saved.workspace_type },
    });

    return saved;
  }

  async getWorkspaces(orgId: string, userId: string) {
    return this.workspaceRepo.find({
      where: { organization_id: orgId, is_active: true },
      order: { updated_at: 'DESC' },
    }).then((ws) => ws.filter((w) => w.members.includes(userId) || w.is_public || w.owner_id === userId));
  }

  async getWorkspace(orgId: string, workspace_id: string, userId: string) {
    const workspace = await this.workspaceRepo.findOne({
      where: { id: workspace_id, organization_id: orgId, is_active: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (!workspace.members.includes(userId) && !workspace.is_public && workspace.owner_id !== userId) {
      throw new ForbiddenException('You are not a member of this workspace');
    }
    return workspace;
  }

  async addMember(orgId: string, workspace_id: string, userId: string, newMemberId: string) {
    const workspace = await this.workspaceRepo.findOne({
      where: { id: workspace_id, organization_id: orgId },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (workspace.owner_id !== userId && !workspace.members.includes(userId)) {
      throw new ForbiddenException('Only members can add new members');
    }

    if (workspace.members.includes(newMemberId)) {
      throw new BadRequestException('User is already a member');
    }

    workspace.members = [...workspace.members, newMemberId];
    return this.workspaceRepo.save(workspace);
  }

  // ==================== THREADS ====================

  async createThread(
    orgId: string,
    userId: string,
    workspaceId: string,
    dto: {
      title: string;
      description?: string;
      thread_type: string;
      assigned_to?: string;
      due_date?: Date;
      participants?: string[];
      labels?: string[];
      metadata?: Record<string, any>;
    },
  ) {
    const workspace = await this.workspaceRepo.findOne({
      where: { id: workspaceId, organization_id: orgId, is_active: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');

    const thread = this.threadRepo.create({
      workspace_id: workspaceId,
      title: dto.title,
      description: dto.description,
      thread_type: dto.thread_type,
      created_by: userId,
      assigned_to: dto.assigned_to,
      due_date: dto.due_date,
      participants: dto.participants ? [...new Set([...dto.participants, userId])] : [userId],
      watchers: [userId],
      labels: dto.labels || [],
      metadata: dto.metadata || {},
    });

    const saved = await this.threadRepo.save(thread);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'collaboration.thread.created',
      resource_type: 'collaboration_thread',
      resource_id: saved.id,
      metadata: { title: saved.title, type: saved.thread_type, workspace_id: workspaceId },
    });

    return saved;
  }

  async listThreads(orgId: string, userId: string, limit = 50) {
    const workspaces = await this.getWorkspaces(orgId, userId);
    const workspaceIds = new Set(workspaces.map((w) => w.id));
    if (workspaceIds.size === 0) return [];
    const threads = await this.threadRepo.find({
      relations: ['workspace'],
      order: { updated_at: 'DESC' },
      take: Math.min(limit, 200),
    });
    return threads.filter(
      (t) => t.workspace?.organization_id === orgId && workspaceIds.has(t.workspace_id),
    );
  }

  async getThreads(orgId: string, workspace_id: string, userId: string) {
    const workspace = await this.workspaceRepo.findOne({
      where: { id: workspace_id, organization_id: orgId, is_active: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (!workspace.members.includes(userId) && !workspace.is_public && workspace.owner_id !== userId) {
      throw new ForbiddenException('Access denied');
    }

    return this.threadRepo.find({
      where: { workspace_id: workspace_id },
      order: { updated_at: 'DESC' },
    });
  }

  async getThread(orgId: string, thread_id: string, userId: string) {
    const thread = await this.threadRepo.findOne({
      where: { id: thread_id },
      relations: ['workspace'],
    });
    if (!thread || thread.workspace.organization_id !== orgId) {
      throw new NotFoundException('Thread not found');
    }

    const workspace = thread.workspace;
    if (!workspace.members.includes(userId) && !workspace.is_public && workspace.owner_id !== userId) {
      throw new ForbiddenException('Access denied');
    }

    return thread;
  }

  // ==================== MESSAGES ====================

  async sendMessage(
    orgId: string,
    threadId: string,
    senderId: string,
    dto: {
      content: string;
      message_type?: string;
      attachments?: any[];
      mentions?: string[];
      metadata?: Record<string, any>;
    },
  ) {
    const thread = await this.threadRepo.findOne({
      where: { id: threadId },
      relations: ['workspace'],
    });
    if (!thread || thread.workspace.organization_id !== orgId) {
      throw new NotFoundException('Thread not found');
    }

    const workspace = thread.workspace;
    if (!workspace.members.includes(senderId) && !workspace.is_public && workspace.owner_id !== senderId) {
      throw new ForbiddenException('Access denied');
    }

    const message = this.messageRepo.create({
      thread_id: threadId,
      sender_id: senderId,
      content: dto.content,
      message_type: dto.message_type || 'text',
      attachments: dto.attachments || [],
      mentions: dto.mentions || [],
      metadata: dto.metadata || {},
    });

    const saved = await this.messageRepo.save(message);

    // Update thread's updated_at
    thread.updated_at = new Date();
    await this.threadRepo.save(thread);

    return saved;
  }

  async getMessages(orgId: string, thread_id: string, userId: string) {
    const thread = await this.getThread(orgId, thread_id, userId);

    return this.messageRepo.find({
      where: { thread_id: thread_id, is_deleted: false },
      order: { created_at: 'ASC' },
    });
  }

  // ==================== ANALYTICS ====================

  async getCollaborationAnalytics(orgId: string) {
    const [workspaces, threads, messages] = await Promise.all([
      this.workspaceRepo.find({ where: { organization_id: orgId } }),
      this.threadRepo.find({ relations: ['workspace'] }),
      this.messageRepo.find(),
    ]);

    const orgThreads = threads.filter((t) => t.workspace.organization_id === orgId);
    const orgMessages = messages.filter((m) => orgThreads.some((t) => t.id === m.thread_id));

    return {
      total_workspaces: workspaces.length,
      active_workspaces: workspaces.filter((w) => w.is_active).length,
      total_threads: orgThreads.length,
      open_threads: orgThreads.filter((t) => t.status === 'open').length,
      resolved_threads: orgThreads.filter((t) => t.status === 'resolved').length,
      closed_threads: orgThreads.filter((t) => t.status === 'closed').length,
      total_messages: orgMessages.length,
      messages_by_type: {},
      active_threads_this_week: orgThreads.filter((t) => {
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        return new Date(t.updated_at) > weekAgo;
      }).length,
    };
  }
}
