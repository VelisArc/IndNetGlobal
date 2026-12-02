import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { PmProject, PmTask, PmSprint } from '../entities/pm-entities';
import { AuditService } from '../../audit/audit.service';

export interface CreateProjectDto {
  name: string;
  description?: string;
  owner_id?: string;
  members?: string[];
  start_date?: Date;
  end_date?: Date;
}

export interface CreateTaskDto {
  project_id: string;
  title: string;
  description?: string;
  status?: 'todo' | 'in_progress' | 'review' | 'done' | 'blocked';
  priority?: 'low' | 'medium' | 'high' | 'critical';
  board_column?: string;
  board_order?: number;
  assignee_id?: string;
  due_date?: Date;
  tags?: string[];
}

@Injectable()
export class PmService {
  private readonly logger = new Logger(PmService.name);

  constructor(
    @InjectRepository(PmProject)
    private readonly projectRepo: Repository<PmProject>,
    @InjectRepository(PmTask)
    private readonly taskRepo: Repository<PmTask>,
    @InjectRepository(PmSprint)
    private readonly sprintRepo: Repository<PmSprint>,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  async listProjects(organizationId: string, { page, limit }: { page?: number; limit?: number }) {
    const p = Math.max(page ?? 1, 1);
    const l = Math.min(limit ?? 20, 100);
    const [items, total] = await this.projectRepo.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      skip: (p - 1) * l,
      take: l,
    });
    return { items, total, page: p, limit: l };
  }

  async createProject(organizationId: string, actorId: string, dto: CreateProjectDto): Promise<PmProject> {
    const project = this.projectRepo.create({
      organization_id: organizationId,
      name: dto.name,
      description: dto.description ?? null,
      status: 'planning',
      owner_id: dto.owner_id ?? null,
      members: dto.members || [],
      start_date: dto.start_date ?? null,
      end_date: dto.end_date ?? null,
      metadata: {},
    });
    const saved = await this.projectRepo.save(project);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'pm.project.create',
      resource_type: 'pm_project',
      resource_id: saved.id,
      metadata: { name: dto.name },
    });

    return saved;
  }

  async getProject(organizationId: string, id: string): Promise<PmProject> {
    const project = await this.projectRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  async updateProject(
    organizationId: string,
    id: string,
    actorId: string,
    dto: Partial<CreateProjectDto>,
  ): Promise<PmProject> {
    const project = await this.getProject(organizationId, id);
    Object.assign(project, dto);
    const saved = await this.projectRepo.save(project);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'pm.project.update',
      resource_type: 'pm_project',
      resource_id: saved.id,
      metadata: { updated_fields: Object.keys(dto) },
    });

    return saved;
  }

  async deleteProject(organizationId: string, actorId: string, id: string): Promise<void> {
    const project = await this.getProject(organizationId, id);
    await this.taskRepo.delete({ project_id: id });
    await this.sprintRepo.delete({ project_id: id });
    await this.projectRepo.remove(project);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'pm.project.delete',
      resource_type: 'pm_project',
      resource_id: id,
    });
  }

  async listTasks(
    organizationId: string,
    { projectId, status, assigneeId, boardColumn, page, limit }: {
      projectId?: string; status?: string; assigneeId?: string; boardColumn?: string; page?: number; limit?: number;
    },
  ) {
    const where: any = { organization_id: organizationId };
    if (projectId) where.project_id = projectId;
    if (status) where.status = status;
    if (assigneeId) where.assignee_id = assigneeId;
    if (boardColumn) where.board_column = boardColumn;
    const p = Math.max(page ?? 1, 1);
    const l = Math.min(limit ?? 20, 100);
    const [items, total] = await this.taskRepo.findAndCount({
      where, order: { board_order: 'ASC', created_at: 'DESC' }, skip: (p - 1) * l, take: l,
    });
    return { items, total, page: p, limit: l };
  }

  async createTask(organizationId: string, actorId: string, dto: CreateTaskDto): Promise<PmTask> {
    const task = this.taskRepo.create({
      organization_id: organizationId,
      project_id: dto.project_id,
      title: dto.title,
      description: dto.description ?? null,
      status: dto.status || 'todo',
      priority: dto.priority || 'medium',
      board_column: dto.board_column ?? null,
      board_order: dto.board_order ?? 0,
      assignee_id: dto.assignee_id ?? null,
      reporter_id: actorId,
      due_date: dto.due_date ?? null,
      tags: dto.tags || [],
      attachments: [],
      metadata: {},
    });
    const saved = await this.taskRepo.save(task);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'pm.task.create',
      resource_type: 'pm_task',
      resource_id: saved.id,
      metadata: { project_id: dto.project_id, title: dto.title },
    });

    return saved;
  }

  async getTask(organizationId: string, id: string): Promise<PmTask> {
    const task = await this.taskRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  async updateTask(
    organizationId: string,
    id: string,
    actorId: string,
    dto: Partial<CreateTaskDto>,
  ): Promise<PmTask> {
    const task = await this.getTask(organizationId, id);
    Object.assign(task, dto);
    const saved = await this.taskRepo.save(task);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'pm.task.update',
      resource_type: 'pm_task',
      resource_id: saved.id,
      metadata: { updated_fields: Object.keys(dto) },
    });

    return saved;
  }

  async deleteTask(organizationId: string, actorId: string, id: string): Promise<void> {
    const task = await this.getTask(organizationId, id);
    await this.taskRepo.remove(task);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'pm.task.delete',
      resource_type: 'pm_task',
      resource_id: id,
    });
  }

  async moveTaskColumn(
    organizationId: string,
    id: string,
    boardColumn: string,
    boardOrder: number,
    actorId: string,
  ): Promise<PmTask> {
    const task = await this.getTask(organizationId, id);
    task.board_column = boardColumn;
    task.board_order = boardOrder;
    const saved = await this.taskRepo.save(task);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'pm.task.move_column',
      resource_type: 'pm_task',
      resource_id: saved.id,
      metadata: { board_column: boardColumn, board_order: boardOrder },
    });

    return saved;
  }

  async listSprints(organizationId: string, projectId?: string) {
    const where: any = { organization_id: organizationId };
    if (projectId) where.project_id = projectId;
    return this.sprintRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async createSprint(organizationId: string, projectId: string, actorId: string, name: string, goal?: string): Promise<PmSprint> {
    const sprint = this.sprintRepo.create({
      organization_id: organizationId,
      project_id: projectId,
      name,
      goal: goal ?? null,
      status: 'planning',
    });
    const saved = await this.sprintRepo.save(sprint);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'pm.sprint.create',
      resource_type: 'pm_sprint',
      resource_id: saved.id,
      metadata: { project_id: projectId, name },
    });

    return saved;
  }

  async getProjectStats(organizationId: string) {
    const totalProjects = await this.projectRepo.count({ where: { organization_id: organizationId } });
    const activeProjects = await this.projectRepo.count({ where: { organization_id: organizationId, status: 'active' } });
    const totalTasks = await this.taskRepo.count({ where: { organization_id: organizationId } });
    const completedTasks = await this.taskRepo.count({ where: { organization_id: organizationId, status: 'done' } });
    return {
      total_projects: totalProjects,
      active_projects: activeProjects,
      total_tasks: totalTasks,
      completed_tasks: completedTasks,
    };
  }
}
