import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, Like, ILike, DeepPartial } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  Project,
  ProjectType,
  ProjectStatus,
  ProjectPriority,
  ProjectMethodology,
} from '../entities/project.entity';
import {
  ProjectTask,
  TaskType,
  TaskStatus,
  TaskPriority,
} from '../entities/project-task.entity';
import {
  ProjectMilestone,
  MilestoneType,
  MilestoneStatus,
} from '../entities/project-milestone.entity';
import {
  ProjectResource,
  ResourceType,
  ResourceStatus,
  AllocationType,
} from '../entities/project-resource.entity';
import {
  ProjectRisk,
  RiskCategory,
  RiskStatus,
  RiskProbability,
  RiskImpact,
  RiskResponseStrategy,
} from '../entities/project-risk.entity';

import {
  CreateProjectDto,
  UpdateProjectDto,
  ProjectQueryDto,
  UpdateProjectStatusDto,
  ProjectStatsDto,
} from '../dto/project.dto';
import {
  CreateProjectTaskDto,
  UpdateProjectTaskDto,
  UpdateTaskStatusDto,
  AddWorklogDto,
  ProjectTaskQueryDto,
} from '../dto/project-task.dto';
import {
  CreateProjectMilestoneDto,
  UpdateProjectMilestoneDto,
  ProjectMilestoneQueryDto,
} from '../dto/project-milestone.dto';
import {
  CreateProjectResourceDto,
  UpdateProjectResourceDto,
  ProjectResourceQueryDto,
} from '../dto/project-resource.dto';
import {
  CreateProjectRiskDto,
  UpdateProjectRiskDto,
  AssessRiskDto,
  UpdateRiskStatusDto,
  ProjectRiskQueryDto,
} from '../dto/project-risk.dto';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { CacheService } from '../../cache/cache.service';

interface ProjectStats {
  totalProjects: number;
  activeProjects: number;
  completedProjects: number;
  onHoldProjects: number;
  overdueProjects: number;
  totalBudget: number;
  totalSpent: number;
  avgCompletionRate: number;
  byType: Record<string, number>;
  byStatus: Record<string, number>;
  byMethodology: Record<string, number>;
}

@Injectable()
export class ProjectManagementService {
  private readonly logger = new Logger(ProjectManagementService.name);

  constructor(
    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>,
    @InjectRepository(ProjectTask)
    private readonly taskRepository: Repository<ProjectTask>,
    @InjectRepository(ProjectMilestone)
    private readonly milestoneRepository: Repository<ProjectMilestone>,
    @InjectRepository(ProjectResource)
    private readonly resourceRepository: Repository<ProjectResource>,
    @InjectRepository(ProjectRisk)
    private readonly riskRepository: Repository<ProjectRisk>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cacheService: CacheService,
  ) {}

  // ==================== PROJECT METHODS ====================

  async createProject(
    organizationId: string,
    userId: string,
    dto: CreateProjectDto,
  ): Promise<Project> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate project manager
    const projectManager = await this.userRepository.findOne({
      where: { id: dto.projectManagerId, organization_id: organizationId },
    });
    if (!projectManager) {
      throw new NotFoundException('Project manager not found');
    }

    // Validate sponsor if provided
    if (dto.sponsorId) {
      const sponsor = await this.userRepository.findOne({
        where: { id: dto.sponsorId, organization_id: organizationId },
      });
      if (!sponsor) {
        throw new NotFoundException('Sponsor not found');
      }
    }

    // Validate team members
    if (dto.team?.members) {
      for (const member of dto.team.members) {
        const memberUser = await this.userRepository.findOne({
          where: { id: member.userId, organization_id: organizationId },
        });
        if (!memberUser) {
          throw new NotFoundException(`Team member ${member.userId} not found`);
        }
      }
    }

    // Validate stakeholders
    if (dto.team?.stakeholders) {
      for (const stakeholder of dto.team.stakeholders) {
        const stakeholderUser = await this.userRepository.findOne({
          where: { id: stakeholder.userId, organization_id: organizationId },
        });
        if (!stakeholderUser) {
          throw new NotFoundException(`Stakeholder ${stakeholder.userId} not found`);
        }
      }
    }

    const projectNumber = await this.generateProjectNumber(organizationId);

    const project = this.projectRepository.create({
      ...dto,
      projectNumber,
      organization,
      createdBy: user,
      projectManager,
      sponsor: dto.sponsorId ? { id: dto.sponsorId } as User : null,
      status: dto.status || ProjectStatus.INITIATION,
      priority: dto.priority || ProjectPriority.MEDIUM,
      methodology: dto.methodology || ProjectMethodology.AGILE,
      budget: dto.budget || { total: 0, currency: 'USD', spent: 0, remaining: 0, breakdown: [] },
      timeline: dto.timeline || { phases: [], criticalPath: [], bufferDays: 0 },
      team: dto.team || { projectManagerId: dto.projectManagerId, stakeholders: [], members: [] },
      settings: dto.settings || {
        workingDays: [1, 2, 3, 4, 5],
        workingHoursStart: '09:00',
        workingHoursEnd: '17:00',
        timezone: 'UTC',
        holidays: [],
        autoCalculateProgress: true,
        progressMethod: 'task_based',
      },
      kpis: dto.kpis || {
        scheduleVariance: 0,
        costVariance: 0,
        schedulePerformanceIndex: 1,
        costPerformanceIndex: 1,
        estimateAtCompletion: 0,
        estimateToComplete: 0,
        varianceAtCompletion: 0,
      },
      health: dto.health || {
        overall: 'green',
        schedule: 'green',
        budget: 'green',
        scope: 'green',
        quality: 'green',
        risks: 'green',
        lastAssessedAt: new Date(),
      },
      metadata: dto.metadata || {},
    } as DeepPartial<Project>);

    const savedProject = await this.projectRepository.save(project);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_CREATED',
      resourceType: 'project',
      resourceId: savedProject.id,
      metadata: { projectNumber, type: savedProject.type, projectManagerId: dto.projectManagerId },
    });

    this.eventEmitter.emit('project.created', { project: savedProject, userId });

    return savedProject;
  }

  async getProjects(organizationId: string, query: ProjectQueryDto): Promise<{ data: Project[]; total: number }> {
    const qb = this.projectRepository
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.organization', 'organization')
      .leftJoinAndSelect('project.projectManager', 'projectManager')
      .leftJoinAndSelect('project.sponsor', 'sponsor')
      .leftJoinAndSelect('project.createdBy', 'createdBy')
      .where('project.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(project.name ILIKE :search OR project.projectNumber ILIKE :search OR project.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('project.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('project.status = :status', { status: query.status });
    }

    if (query.priority) {
      qb.andWhere('project.priority = :priority', { priority: query.priority });
    }

    if (query.methodology) {
      qb.andWhere('project.methodology = :methodology', { methodology: query.methodology });
    }

    if (query.projectManagerId) {
      qb.andWhere('project.projectManagerId = :projectManagerId', { projectManagerId: query.projectManagerId });
    }

    if (query.sponsorId) {
      qb.andWhere('project.sponsorId = :sponsorId', { sponsorId: query.sponsorId });
    }

    if (query.startDateFrom) {
      qb.andWhere('project.startDate >= :startDateFrom', { startDateFrom: query.startDateFrom });
    }

    if (query.startDateTo) {
      qb.andWhere('project.startDate <= :startDateTo', { startDateTo: query.startDateTo });
    }

    if (query.endDateFrom) {
      qb.andWhere('project.endDate >= :endDateFrom', { endDateFrom: query.endDateFrom });
    }

    if (query.endDateTo) {
      qb.andWhere('project.endDate <= :endDateTo', { endDateTo: query.endDateTo });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('project.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`project.${query.sortBy || 'createdAt'}`, (query.sortOrder || 'DESC').toUpperCase() as 'ASC' | 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getProject(organizationId: string, projectId: string): Promise<Project> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId, organizationId },
      relations: [
        'organization',
        'projectManager',
        'sponsor',
        'createdBy',
        'updatedBy',
        'tasks',
        'milestones',
        'resources',
        'risks',
      ],
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    return project;
  }

  async updateProject(
    organizationId: string,
    userId: string,
    projectId: string,
    dto: UpdateProjectDto,
  ): Promise<Project> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId, organizationId },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    await this.checkProjectPermission(project, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate project manager if changed
    if (dto.projectManagerId && dto.projectManagerId !== project.projectManagerId) {
      const projectManager = await this.userRepository.findOne({
        where: { id: dto.projectManagerId, organization_id: organizationId },
      });
      if (!projectManager) {
        throw new NotFoundException('Project manager not found');
      }
    }

    // Validate sponsor if changed
    if (dto.sponsorId && dto.sponsorId !== project.sponsorId) {
      const sponsor = await this.userRepository.findOne({
        where: { id: dto.sponsorId, organization_id: organizationId },
      });
      if (!sponsor) {
        throw new NotFoundException('Sponsor not found');
      }
    }

    Object.assign(project, dto, { updatedBy: user });

    const savedProject = await this.projectRepository.save(project);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_UPDATED',
      resourceType: 'project',
      resourceId: projectId,
      metadata: { changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('project.updated', { project: savedProject, userId });

    return savedProject;
  }

  async deleteProject(organizationId: string, userId: string, projectId: string): Promise<void> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId, organizationId },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    await this.checkProjectPermission(project, userId, 'owner');

    // Check if project can be deleted (only initiation or planning)
    if (![ProjectStatus.INITIATION, ProjectStatus.PLANNING].includes(project.status)) {
      throw new BadRequestException('Only projects in initiation or planning can be deleted');
    }

    await this.projectRepository.remove(project);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_DELETED',
      resourceType: 'project',
      resourceId: projectId,
    });

    this.eventEmitter.emit('project.deleted', { projectId, organizationId });
  }

  async updateProjectStatus(
    organizationId: string,
    userId: string,
    projectId: string,
    dto: UpdateProjectStatusDto,
  ): Promise<Project> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId, organizationId },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    await this.checkProjectPermission(project, userId, 'edit');

    const previousStatus = project.status;
    project.status = dto.status;

    // Set actual dates based on status
    if (dto.status === ProjectStatus.ACTIVE && !project.actualStartDate) {
      project.actualStartDate = new Date();
    }
    if ([ProjectStatus.COMPLETED, ProjectStatus.CANCELLED].includes(dto.status) && !project.actualEndDate) {
      project.actualEndDate = new Date();
    }

    const savedProject = await this.projectRepository.save(project);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_STATUS_CHANGED',
      resourceType: 'project',
      resourceId: projectId,
      metadata: { previousStatus, newStatus: dto.status, reason: dto.reason },
    });

    this.eventEmitter.emit('project.status_changed', { project: savedProject, previousStatus, newStatus: dto.status, userId });

    return savedProject;
  }

  async getProjectStats(organizationId: string): Promise<ProjectStats> {
    const projects = await this.projectRepository.find({
      where: { organizationId },
      select: ['id', 'status', 'type', 'methodology', 'budget', 'startDate', 'endDate'],
    });

    const stats: ProjectStats = {
      totalProjects: projects.length,
      activeProjects: 0,
      completedProjects: 0,
      onHoldProjects: 0,
      overdueProjects: 0,
      totalBudget: 0,
      totalSpent: 0,
      avgCompletionRate: 0,
      byType: {},
      byStatus: {},
      byMethodology: {},
    };

    let totalCompletionRate = 0;
    let completionCount = 0;

    const now = new Date();

    for (const project of projects) {
      stats.byStatus[project.status] = (stats.byStatus[project.status] || 0) + 1;
      stats.byType[project.type] = (stats.byType[project.type] || 0) + 1;
      stats.byMethodology[project.methodology] = (stats.byMethodology[project.methodology] || 0) + 1;

      if (project.budget) {
        stats.totalBudget += Number(project.budget.total || 0);
        stats.totalSpent += Number(project.budget.spent || 0);
      }

      switch (project.status) {
        case ProjectStatus.ACTIVE:
          stats.activeProjects++;
          break;
        case ProjectStatus.COMPLETED:
          stats.completedProjects++;
          break;
        case ProjectStatus.ON_HOLD:
          stats.onHoldProjects++;
          break;
      }

      // Check if overdue
      if (project.endDate && new Date(project.endDate) < now && project.status !== ProjectStatus.COMPLETED) {
        stats.overdueProjects++;
      }

      // Calculate completion rate (simplified)
      if (project.status === ProjectStatus.COMPLETED) {
        totalCompletionRate += 100;
        completionCount++;
      } else if (project.status === ProjectStatus.ACTIVE) {
        // Would calculate based on actual progress
        totalCompletionRate += 50; // placeholder
        completionCount++;
      }
    }

    stats.avgCompletionRate = completionCount > 0 ? Math.round(totalCompletionRate / completionCount) : 0;

    return stats;
  }

  // ==================== TASK METHODS ====================

  async createTask(
    organizationId: string,
    userId: string,
    projectId: string,
    dto: CreateProjectTaskDto,
  ): Promise<ProjectTask> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId, organizationId },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate assignee if provided
    if (dto.assigneeId) {
      const assignee = await this.userRepository.findOne({
        where: { id: dto.assigneeId, organization_id: organizationId },
      });
      if (!assignee) {
        throw new NotFoundException('Assignee not found');
      }
    }

    // Validate parent task if provided
    if (dto.parentTaskId) {
      const parentTask = await this.taskRepository.findOne({
        where: { id: dto.parentTaskId, projectId },
      });
      if (!parentTask) {
        throw new NotFoundException('Parent task not found');
      }
    }

    // Validate dependencies
    if (dto.dependencies) {
      for (const dep of dto.dependencies) {
        const depTask = await this.taskRepository.findOne({
          where: { id: dep.taskId, projectId },
        });
        if (!depTask) {
          throw new NotFoundException(`Dependency task ${dep.taskId} not found`);
        }
      }
    }

    const taskNumber = await this.generateTaskNumber(organizationId);

    const task = this.taskRepository.create({
      ...dto,
      taskNumber,
      projectId,
      project,
      organizationId,
      organization: project.organization,
      reporter: user,
      reporterId: userId,
      assignee: dto.assigneeId ? { id: dto.assigneeId } as User : null,
      status: dto.status || TaskStatus.BACKLOG,
      priority: dto.priority || TaskPriority.MEDIUM,
      type: dto.type || TaskType.TASK,
      acceptanceCriteria: dto.acceptanceCriteria || [],
      definitionOfDone: dto.definitionOfDone || [],
      dependencies: dto.dependencies || [],
      labels: dto.labels || [],
      components: dto.components || [],
      fixVersions: dto.fixVersions || [],
      affectsVersions: dto.affectsVersions || [],
      progress: { percentage: 0, method: 'manual', lastUpdatedAt: new Date(), updatedById: userId },
      timeTracking: { originalEstimate: dto.estimatedHours || 0, remainingEstimate: dto.estimatedHours || 0, timeSpent: 0, worklogs: [] },
      metadata: dto.metadata || {},
    } as DeepPartial<ProjectTask>);

    const savedTask = await this.taskRepository.save(task);

    // Update project progress
    await this.updateProjectProgress(projectId);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_TASK_CREATED',
      resourceType: 'project_task',
      resourceId: savedTask.id,
      metadata: { projectId, taskNumber, type: savedTask.type },
    });

    this.eventEmitter.emit('project.task.created', { task: savedTask, userId });

    return savedTask;
  }

  async getTasks(organizationId: string, query: ProjectTaskQueryDto): Promise<{ data: ProjectTask[]; total: number }> {
    const qb = this.taskRepository
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.project', 'project')
      .leftJoinAndSelect('task.assignee', 'assignee')
      .leftJoinAndSelect('task.reporter', 'reporter')
      .leftJoinAndSelect('task.createdBy', 'createdBy')
      .where('task.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(task.title ILIKE :search OR task.description ILIKE :search OR task.taskNumber ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('task.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('task.status = :status', { status: query.status });
    }

    if (query.priority) {
      qb.andWhere('task.priority = :priority', { priority: query.priority });
    }

    if (query.projectId) {
      qb.andWhere('task.projectId = :projectId', { projectId: query.projectId });
    }

    if (query.assigneeId) {
      qb.andWhere('task.assigneeId = :assigneeId', { assigneeId: query.assigneeId });
    }

    if (query.reporterId) {
      qb.andWhere('task.reporterId = :reporterId', { reporterId: query.reporterId });
    }

    if (query.parentTaskId) {
      qb.andWhere('task.parentTaskId = :parentTaskId', { parentTaskId: query.parentTaskId });
    }

    if (query.sprintId) {
      qb.andWhere('task.sprintId = :sprintId', { sprintId: query.sprintId });
    }

    if (query.startDateFrom) {
      qb.andWhere('task.startDate >= :startDateFrom', { startDateFrom: query.startDateFrom });
    }

    if (query.startDateTo) {
      qb.andWhere('task.startDate <= :startDateTo', { startDateTo: query.startDateTo });
    }

    if (query.dueDateFrom) {
      qb.andWhere('task.dueDate >= :dueDateFrom', { dueDateFrom: query.dueDateFrom });
    }

    if (query.dueDateTo) {
      qb.andWhere('task.dueDate <= :dueDateTo', { dueDateTo: query.dueDateTo });
    }

    if (query.labels && query.labels.length > 0) {
      qb.andWhere('task.labels && :labels', { labels: query.labels });
    }

    if (query.components && query.components.length > 0) {
      qb.andWhere('task.components && :components', { components: query.components });
    }

    const total = await qb.getCount();

    qb.orderBy(`task.${query.sortBy || 'createdAt'}`, (query.sortOrder || 'DESC').toUpperCase() as 'ASC' | 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getTask(organizationId: string, taskId: string): Promise<ProjectTask> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId, organizationId },
      relations: ['project', 'assignee', 'reporter', 'parentTask', 'subtasks'],
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    return task;
  }

  async updateTask(
    organizationId: string,
    userId: string,
    taskId: string,
    dto: UpdateProjectTaskDto,
  ): Promise<ProjectTask> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId, organizationId },
      relations: ['project'],
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    await this.checkTaskPermission(task, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate assignee if changed
    if (dto.assigneeId && dto.assigneeId !== task.assigneeId) {
      const assignee = await this.userRepository.findOne({
      where: { id: dto.assigneeId, organization_id: organizationId },
      });
      if (!assignee) {
        throw new NotFoundException('Assignee not found');
      }
    }

    // Validate parent task if changed
    if (dto.parentTaskId && dto.parentTaskId !== task.parentTaskId) {
      if (dto.parentTaskId === taskId) {
        throw new BadRequestException('Task cannot be its own parent');
      }
      const parentTask = await this.taskRepository.findOne({
        where: { id: dto.parentTaskId, projectId: task.projectId },
      });
      if (!parentTask) {
        throw new NotFoundException('Parent task not found');
      }
    }

    Object.assign(task, dto, { updatedBy: user });

    const savedTask = await this.taskRepository.save(task);

    // Update project progress
    await this.updateProjectProgress(task.projectId);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_TASK_UPDATED',
      resourceType: 'project_task',
      resourceId: taskId,
      metadata: { changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('project.task.updated', { task: savedTask, userId });

    return savedTask;
  }

  async updateTaskStatus(
    organizationId: string,
    userId: string,
    taskId: string,
    dto: UpdateTaskStatusDto,
  ): Promise<ProjectTask> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId, organizationId },
      relations: ['project'],
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    await this.checkTaskPermission(task, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const previousStatus = task.status;
    task.status = dto.status;

    // Update dates based on status
    if (dto.status === TaskStatus.IN_PROGRESS && !task.actualStartDate) {
      task.actualStartDate = new Date();
    }
    if (dto.status === TaskStatus.DONE && !task.actualEndDate) {
      task.actualEndDate = new Date();
      task.progress = { ...task.progress, percentage: 100, lastUpdatedAt: new Date(), updatedById: userId };
    }

    if (dto.comment) {
      task.metadata = task.metadata || {};
      task.metadata.comments = task.metadata.comments || [];
      task.metadata.comments.push({
        userId,
        userName: `${user.first_name} ${user.last_name}`,
        comment: dto.comment,
        createdAt: new Date(),
      });
    }

    const savedTask = await this.taskRepository.save(task);

    // Update project progress
    await this.updateProjectProgress(task.projectId);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_TASK_STATUS_CHANGED',
      resourceType: 'project_task',
      resourceId: taskId,
      metadata: { previousStatus, newStatus: dto.status },
    });

    this.eventEmitter.emit('project.task.status_changed', { task: savedTask, previousStatus, newStatus: dto.status, userId });

    return savedTask;
  }

  async addWorklog(
    organizationId: string,
    userId: string,
    taskId: string,
    dto: AddWorklogDto,
  ): Promise<ProjectTask> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId, organizationId },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    await this.checkTaskPermission(task, userId, 'edit');

    const worklog = {
      userId,
      startedAt: dto.startedAt,
      durationMinutes: dto.durationMinutes,
      description: dto.description,
    };

    task.timeTracking = task.timeTracking || { originalEstimate: 0, remainingEstimate: 0, timeSpent: 0, worklogs: [] };
    task.timeTracking.worklogs.push(worklog);
    task.timeTracking.timeSpent += dto.durationMinutes;
    task.timeTracking.remainingEstimate = Math.max(0, (task.timeTracking.originalEstimate || 0) - task.timeTracking.timeSpent);

    // Update progress if time-based
    if (task.progress?.method === 'time_based' && task.timeTracking.originalEstimate > 0) {
      task.progress.percentage = Math.min(100, Math.round((task.timeTracking.timeSpent / task.timeTracking.originalEstimate) * 100));
      task.progress.lastUpdatedAt = new Date();
      task.progress.updatedById = userId;
    }

    const savedTask = await this.taskRepository.save(task);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_TASK_WORKLOG_ADDED',
      resourceType: 'project_task',
      resourceId: taskId,
      metadata: { durationMinutes: dto.durationMinutes },
    });

    this.eventEmitter.emit('project.task.worklog_added', { task: savedTask, worklog, userId });

    return savedTask;
  }

  // ==================== MILESTONE METHODS ====================

  async createMilestone(
    organizationId: string,
    userId: string,
    projectId: string,
    dto: CreateProjectMilestoneDto,
  ): Promise<ProjectMilestone> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId, organizationId },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate owner
    const owner = await this.userRepository.findOne({
      where: { id: dto.ownerId, organization_id: organizationId },
    });
    if (!owner) {
      throw new NotFoundException('Owner not found');
    }

    // Validate dependencies
    if (dto.dependencies) {
      for (const dep of dto.dependencies) {
        const depMilestone = await this.milestoneRepository.findOne({
          where: { id: dep.milestoneId, projectId },
        });
        if (!depMilestone) {
          throw new NotFoundException(`Dependency milestone ${dep.milestoneId} not found`);
        }
      }
    }

    // Validate approvals
    if (dto.approvals) {
      for (const approval of dto.approvals) {
        const approver = await this.userRepository.findOne({
          where: { id: approval.approverId, organization_id: organizationId },
        });
        if (!approver) {
          throw new NotFoundException(`Approver ${approval.approverId} not found`);
        }
      }
    }

    const milestoneNumber = await this.generateMilestoneNumber(organizationId);

    const milestone = this.milestoneRepository.create({
      ...dto,
      milestoneNumber,
      projectId,
      project,
      organizationId,
      organization: project.organization,
      owner,
      status: dto.status || MilestoneStatus.PENDING,
      criteria: dto.criteria || [],
      deliverables: dto.deliverables || [],
      approvals: dto.approvals || [],
      dependencies: dto.dependencies || [],
      riskAssessment: dto.riskAssessment || {},
      metadata: dto.metadata || {},
    } as DeepPartial<ProjectMilestone>);

    const savedMilestone = await this.milestoneRepository.save(milestone);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_MILESTONE_CREATED',
      resourceType: 'project_milestone',
      resourceId: savedMilestone.id,
      metadata: { projectId, milestoneNumber, type: savedMilestone.type },
    });

    this.eventEmitter.emit('project.milestone.created', { milestone: savedMilestone, userId });

    return savedMilestone;
  }

  async getMilestones(organizationId: string, query: ProjectMilestoneQueryDto): Promise<{ data: ProjectMilestone[]; total: number }> {
    const qb = this.milestoneRepository
      .createQueryBuilder('milestone')
      .leftJoinAndSelect('milestone.project', 'project')
      .leftJoinAndSelect('milestone.owner', 'owner')
      .leftJoinAndSelect('milestone.createdBy', 'createdBy')
      .where('milestone.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(milestone.name ILIKE :search OR milestone.milestoneNumber ILIKE :search OR milestone.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('milestone.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('milestone.status = :status', { status: query.status });
    }

    if (query.projectId) {
      qb.andWhere('milestone.projectId = :projectId', { projectId: query.projectId });
    }

    if (query.ownerId) {
      qb.andWhere('milestone.ownerId = :ownerId', { ownerId: query.ownerId });
    }

    if (query.dueDateFrom) {
      qb.andWhere('milestone.dueDate >= :dueDateFrom', { dueDateFrom: query.dueDateFrom });
    }

    if (query.dueDateTo) {
      qb.andWhere('milestone.dueDate <= :dueDateTo', { dueDateTo: query.dueDateTo });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('milestone.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`milestone.${query.sortBy || 'dueDate'}`, (query.sortOrder || 'ASC').toUpperCase() as 'ASC' | 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async updateMilestone(
    organizationId: string,
    userId: string,
    milestoneId: string,
    dto: UpdateProjectMilestoneDto,
  ): Promise<ProjectMilestone> {
    const milestone = await this.milestoneRepository.findOne({
      where: { id: milestoneId, organizationId },
      relations: ['project'],
    });

    if (!milestone) {
      throw new NotFoundException('Milestone not found');
    }

    await this.checkMilestonePermission(milestone, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate owner if changed
    if (dto.ownerId && dto.ownerId !== milestone.ownerId) {
      const owner = await this.userRepository.findOne({
        where: { id: dto.ownerId, organization_id: organizationId },
      });
      if (!owner) {
        throw new NotFoundException('Owner not found');
      }
    }

    // Validate dependencies if changed
    if (dto.dependencies) {
      for (const dep of dto.dependencies) {
        const depMilestone = await this.milestoneRepository.findOne({
          where: { id: dep.milestoneId, projectId: milestone.projectId },
        });
        if (!depMilestone) {
          throw new NotFoundException(`Dependency milestone ${dep.milestoneId} not found`);
        }
      }
    }

    // Update actual date if status changes to completed
    if (dto.status === MilestoneStatus.COMPLETED && milestone.status !== MilestoneStatus.COMPLETED) {
      milestone.actualDate = new Date();
    }

    Object.assign(milestone, dto, { updatedBy: user });

    const savedMilestone = await this.milestoneRepository.save(milestone);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_MILESTONE_UPDATED',
      resourceType: 'project_milestone',
      resourceId: milestoneId,
      metadata: { changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('project.milestone.updated', { milestone: savedMilestone, userId });

    return savedMilestone;
  }

  // ==================== RESOURCE METHODS ====================

  async createResource(
    organizationId: string,
    userId: string,
    projectId: string,
    dto: CreateProjectResourceDto,
  ): Promise<ProjectResource> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId, organizationId },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate user if provided
    if (dto.userId) {
      const resourceUser = await this.userRepository.findOne({
        where: { id: dto.userId, organization_id: organizationId },
      });
      if (!resourceUser) {
        throw new NotFoundException('Resource user not found');
      }
    }

    const resource = this.resourceRepository.create({
      ...dto,
      projectId,
      project,
      organizationId,
      organization: project.organization,
      user: dto.userId ? { id: dto.userId } as User : null,
      status: dto.status || ResourceStatus.PLANNED,
      allocationType: dto.allocationType || AllocationType.PERCENTAGE,
      allocationPercentage: dto.allocationPercentage || 100,
      costCurrency: dto.costCurrency || 'USD',
      schedule: dto.schedule || [],
      skills: dto.skills || [],
      roles: dto.roles || [],
      availability: dto.availability || {
        timezone: 'UTC',
        workingDays: [1, 2, 3, 4, 5],
        workingHoursStart: '09:00',
        workingHoursEnd: '17:00',
        exceptions: [],
      },
      metadata: dto.metadata || {},
    });

    const savedResource = await this.resourceRepository.save(resource);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_RESOURCE_CREATED',
      resourceType: 'project_resource',
      resourceId: savedResource.id,
      metadata: { projectId, type: savedResource.type, userId: dto.userId },
    });

    this.eventEmitter.emit('project.resource.created', { resource: savedResource, userId });

    return savedResource;
  }

  async getResources(organizationId: string, query: ProjectResourceQueryDto): Promise<{ data: ProjectResource[]; total: number }> {
    const qb = this.resourceRepository
      .createQueryBuilder('resource')
      .leftJoinAndSelect('resource.project', 'project')
      .leftJoinAndSelect('resource.user', 'user')
      .leftJoinAndSelect('resource.createdBy', 'createdBy')
      .where('resource.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(resource.name ILIKE :search OR resource.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('resource.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('resource.status = :status', { status: query.status });
    }

    if (query.projectId) {
      qb.andWhere('resource.projectId = :projectId', { projectId: query.projectId });
    }

    if (query.userId) {
      qb.andWhere('resource.userId = :userId', { userId: query.userId });
    }

    if (query.startDateFrom) {
      qb.andWhere('resource.startDate >= :startDateFrom', { startDateFrom: query.startDateFrom });
    }

    if (query.startDateTo) {
      qb.andWhere('resource.startDate <= :startDateTo', { startDateTo: query.startDateTo });
    }

    if (query.endDateFrom) {
      qb.andWhere('resource.endDate >= :endDateFrom', { endDateFrom: query.endDateFrom });
    }

    if (query.endDateTo) {
      qb.andWhere('resource.endDate <= :endDateTo', { endDateTo: query.endDateTo });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('resource.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`resource.${query.sortBy || 'createdAt'}`, (query.sortOrder || 'DESC').toUpperCase() as 'ASC' | 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async updateResource(
    organizationId: string,
    userId: string,
    resourceId: string,
    dto: UpdateProjectResourceDto,
  ): Promise<ProjectResource> {
    const resource = await this.resourceRepository.findOne({
      where: { id: resourceId, organizationId },
    });

    if (!resource) {
      throw new NotFoundException('Resource not found');
    }

    await this.checkResourcePermission(resource, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate user if changed
    if (dto.userId && dto.userId !== resource.userId) {
      const resourceUser = await this.userRepository.findOne({
        where: { id: dto.userId, organization_id: organizationId },
      });
      if (!resourceUser) {
        throw new NotFoundException('Resource user not found');
      }
    }

    Object.assign(resource, dto, { updatedBy: user });

    const savedResource = await this.resourceRepository.save(resource);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_RESOURCE_UPDATED',
      resourceType: 'project_resource',
      resourceId,
      metadata: { changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('project.resource.updated', { resource: savedResource, userId });

    return savedResource;
  }

  // ==================== RISK METHODS ====================

  async createRisk(
    organizationId: string,
    userId: string,
    projectId: string,
    dto: CreateProjectRiskDto,
  ): Promise<ProjectRisk> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId, organizationId },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate owner
    const owner = await this.userRepository.findOne({
      where: { id: dto.ownerId, organization_id: organizationId },
    });
    if (!owner) {
      throw new NotFoundException('Owner not found');
    }

    // Validate mitigation plan actions
    if (dto.mitigationPlan?.actions) {
      for (const action of dto.mitigationPlan.actions) {
        const actionOwner = await this.userRepository.findOne({
          where: { id: action.ownerId, organization_id: organizationId },
        });
        if (!actionOwner) {
          throw new NotFoundException(`Action owner ${action.ownerId} not found`);
        }
      }
    }

    // Calculate risk score
    const probabilityValue = this.getProbabilityValue(dto.probability);
    const impactValue = this.getImpactValue(dto.impact);
    const riskScore = probabilityValue * impactValue * 4; // Scale to 0-100

    const riskNumber = await this.generateRiskNumber(organizationId);

    const risk = this.riskRepository.create({
      ...dto,
      riskNumber,
      projectId,
      project,
      organizationId,
      organization: project.organization,
      owner,
      createdBy: user,
      status: dto.status || RiskStatus.IDENTIFIED,
      probability: dto.probability,
      impact: dto.impact,
      riskScore,
      responseStrategy: dto.responseStrategy,
      triggers: dto.triggers || [],
      mitigationPlan: dto.mitigationPlan || { actions: [] },
      monitoring: dto.monitoring || { frequency: 'weekly', indicators: [] },
      quantitativeAnalysis: dto.quantitativeAnalysis || {},
      metadata: dto.metadata || {},
    } as DeepPartial<ProjectRisk>);

    const savedRisk = await this.riskRepository.save(risk);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_RISK_CREATED',
      resourceType: 'project_risk',
      resourceId: savedRisk.id,
      metadata: { projectId, riskNumber, category: savedRisk.category, riskScore },
    });

    this.eventEmitter.emit('project.risk.created', { risk: savedRisk, userId });

    return savedRisk;
  }

  async getRisks(organizationId: string, query: ProjectRiskQueryDto): Promise<{ data: ProjectRisk[]; total: number }> {
    const qb = this.riskRepository
      .createQueryBuilder('risk')
      .leftJoinAndSelect('risk.project', 'project')
      .leftJoinAndSelect('risk.owner', 'owner')
      .leftJoinAndSelect('risk.createdBy', 'createdBy')
      .where('risk.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(risk.title ILIKE :search OR risk.riskNumber ILIKE :search OR risk.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.category) {
      qb.andWhere('risk.category = :category', { category: query.category });
    }

    if (query.status) {
      qb.andWhere('risk.status = :status', { status: query.status });
    }

    if (query.probability) {
      qb.andWhere('risk.probability = :probability', { probability: query.probability });
    }

    if (query.impact) {
      qb.andWhere('risk.impact = :impact', { impact: query.impact });
    }

    if (query.projectId) {
      qb.andWhere('risk.projectId = :projectId', { projectId: query.projectId });
    }

    if (query.ownerId) {
      qb.andWhere('risk.ownerId = :ownerId', { ownerId: query.ownerId });
    }

    if (query.createdAtFrom) {
      qb.andWhere('risk.createdAt >= :createdAtFrom', { createdAtFrom: query.createdAtFrom });
    }

    if (query.createdAtTo) {
      qb.andWhere('risk.createdAt <= :createdAtTo', { createdAtTo: query.createdAtTo });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('risk.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`risk.${query.sortBy || 'createdAt'}`, (query.sortOrder || 'DESC').toUpperCase() as 'ASC' | 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async assessRisk(
    organizationId: string,
    userId: string,
    riskId: string,
    dto: AssessRiskDto,
  ): Promise<ProjectRisk> {
    const risk = await this.riskRepository.findOne({
      where: { id: riskId, organizationId },
    });

    if (!risk) {
      throw new NotFoundException('Risk not found');
    }

    await this.checkRiskPermission(risk, userId, 'edit');

    const probabilityValue = this.getProbabilityValue(dto.probability);
    const impactValue = this.getImpactValue(dto.impact);
    const riskScore = probabilityValue * impactValue * 4;

    risk.probability = dto.probability;
    risk.impact = dto.impact;
    risk.riskScore = riskScore;
    risk.status = RiskStatus.ASSESSED;

    if (dto.assessmentNotes) {
      risk.metadata = risk.metadata || {};
      risk.metadata.assessmentNotes = dto.assessmentNotes;
    }

    const savedRisk = await this.riskRepository.save(risk);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_RISK_ASSESSED',
      resourceType: 'project_risk',
      resourceId: riskId,
      metadata: { probability: dto.probability, impact: dto.impact, riskScore },
    });

    this.eventEmitter.emit('project.risk.assessed', { risk: savedRisk, userId });

    return savedRisk;
  }

  async updateRiskStatus(
    organizationId: string,
    userId: string,
    riskId: string,
    dto: UpdateRiskStatusDto,
  ): Promise<ProjectRisk> {
    const risk = await this.riskRepository.findOne({
      where: { id: riskId, organizationId },
    });

    if (!risk) {
      throw new NotFoundException('Risk not found');
    }

    await this.checkRiskPermission(risk, userId, 'edit');

    const previousStatus = risk.status;
    risk.status = dto.status;

    if (dto.reason) {
      risk.metadata = risk.metadata || {};
      risk.metadata.statusChangeReason = dto.reason;
    }

    const savedRisk = await this.riskRepository.save(risk);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PROJECT_RISK_STATUS_CHANGED',
      resourceType: 'project_risk',
      resourceId: riskId,
      metadata: { previousStatus, newStatus: dto.status, reason: dto.reason },
    });

    this.eventEmitter.emit('project.risk.status_changed', { risk: savedRisk, previousStatus, newStatus: dto.status, userId });

    return savedRisk;
  }

  // ==================== PERMISSION HELPERS ====================

  private async checkProjectPermission(project: Project, userId: string, required: 'view' | 'edit' | 'owner'): Promise<void> {
    if (required === 'owner' && project.projectManagerId !== userId && project.sponsorId !== userId) {
      throw new ForbiddenException('Only project manager or sponsor can perform this action');
    }
    if (required === 'edit' && project.projectManagerId !== userId && project.sponsorId !== userId) {
      // Check team membership
      const isTeamMember = project.team?.members?.some((m: any) => m.userId === userId) ||
        project.team?.stakeholders?.some((s: any) => s.userId === userId);
      if (!isTeamMember) {
        throw new ForbiddenException('Insufficient permissions to edit');
      }
    }
  }

  private async checkTaskPermission(task: ProjectTask, userId: string, required: 'view' | 'edit'): Promise<void> {
    if (required === 'edit') {
      const isAssignee = task.assigneeId === userId;
      const isReporter = task.reporterId === userId;
      const isProjectManager = task.project?.projectManagerId === userId;
      if (!isAssignee && !isReporter && !isProjectManager) {
        throw new ForbiddenException('Insufficient permissions to edit task');
      }
    }
  }

  private async checkMilestonePermission(milestone: ProjectMilestone, userId: string, required: 'view' | 'edit'): Promise<void> {
    if (required === 'edit') {
      const isOwner = milestone.ownerId === userId;
      const isProjectManager = milestone.project?.projectManagerId === userId;
      if (!isOwner && !isProjectManager) {
        throw new ForbiddenException('Insufficient permissions to edit milestone');
      }
    }
  }

  private async checkResourcePermission(resource: ProjectResource, userId: string, required: 'view' | 'edit'): Promise<void> {
    if (required === 'edit') {
      const isUser = resource.userId === userId;
      const isProjectManager = resource.project?.projectManagerId === userId;
      if (!isUser && !isProjectManager) {
        throw new ForbiddenException('Insufficient permissions to edit resource');
      }
    }
  }

  private async checkRiskPermission(risk: ProjectRisk, userId: string, required: 'view' | 'edit'): Promise<void> {
    if (required === 'edit') {
      const isOwner = risk.ownerId === userId;
      const isProjectManager = risk.project?.projectManagerId === userId;
      if (!isOwner && !isProjectManager) {
        throw new ForbiddenException('Insufficient permissions to edit risk');
      }
    }
  }

  // ==================== HELPER METHODS ====================

  private async generateProjectNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.projectRepository.count({ where: { organizationId } });
    return `PRJ-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private async generateTaskNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.taskRepository.count({ where: { organizationId } });
    return `TSK-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private async generateMilestoneNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.milestoneRepository.count({ where: { organizationId } });
    return `MS-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private async generateRiskNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.riskRepository.count({ where: { organizationId } });
    return `RSK-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private getProbabilityValue(probability: RiskProbability): number {
    const values: Record<RiskProbability, number> = {
      [RiskProbability.VERY_LOW]: 0.1,
      [RiskProbability.LOW]: 0.3,
      [RiskProbability.MEDIUM]: 0.5,
      [RiskProbability.HIGH]: 0.7,
      [RiskProbability.VERY_HIGH]: 0.9,
    };
    return values[probability] || 0.5;
  }

  private getImpactValue(impact: RiskImpact): number {
    const values: Record<RiskImpact, number> = {
      [RiskImpact.NEGLIGIBLE]: 0.1,
      [RiskImpact.MINOR]: 0.3,
      [RiskImpact.MODERATE]: 0.5,
      [RiskImpact.MAJOR]: 0.7,
      [RiskImpact.CRITICAL]: 0.9,
    };
    return values[impact] || 0.5;
  }

  private async updateProjectProgress(projectId: string): Promise<void> {
    const project = await this.projectRepository.findOne({ where: { id: projectId } });
    if (!project) return;

    const tasks = await this.taskRepository.find({ where: { projectId } });
    if (tasks.length === 0) return;

    let totalProgress = 0;
    let completedCount = 0;

    for (const task of tasks) {
      if (task.status === TaskStatus.DONE) {
        completedCount++;
        totalProgress += 100;
      } else if (task.progress?.percentage !== undefined) {
        totalProgress += task.progress.percentage;
      }
    }

    const avgProgress = Math.round(totalProgress / tasks.length);

    // Update project health based on progress
    if (avgProgress >= 90) {
      project.health = { ...project.health, overall: 'green', schedule: 'green' };
    } else if (avgProgress >= 50) {
      project.health = { ...project.health, overall: 'yellow', schedule: 'yellow' };
    } else {
      project.health = { ...project.health, overall: 'red', schedule: 'red' };
    }

    await this.projectRepository.save(project);
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkOverdueTasks(): Promise<void> {
    const overdueTasks = await this.taskRepository.find({
      where: {
        status: In([TaskStatus.TODO, TaskStatus.IN_PROGRESS, TaskStatus.IN_REVIEW]),
        dueDate: Between(new Date('2000-01-01'), new Date()),
      },
      relations: ['assignee', 'project'],
    });

    for (const task of overdueTasks) {
      if (task.assignee) {
        await this.notificationsService.send({
          channel: 'email',
          config: { to: task.assignee.email },
          template: 'task-overdue',
          data: {
            taskTitle: task.title,
            taskNumber: task.taskNumber,
            projectName: task.project.name,
            dueDate: task.dueDate,
            daysOverdue: Math.ceil((Date.now() - task.dueDate!.getTime()) / (1000 * 60 * 60 * 24)),
          },
        });
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkUpcomingMilestones(): Promise<void> {
    const upcomingMilestones = await this.milestoneRepository.find({
      where: {
        status: In([MilestoneStatus.PENDING, MilestoneStatus.IN_PROGRESS]),
        dueDate: Between(new Date(), new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
      },
      relations: ['owner', 'project'],
    });

    for (const milestone of upcomingMilestones) {
      await this.notificationsService.send({
        channel: 'email',
        config: { to: milestone.owner.email },
        template: 'milestone-due-soon',
        data: {
          milestoneName: milestone.name,
          milestoneNumber: milestone.milestoneNumber,
          projectName: milestone.project.name,
          dueDate: milestone.dueDate,
          daysRemaining: Math.ceil((milestone.dueDate!.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
        },
      });
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async checkRiskReviews(): Promise<void> {
    const risksDueForReview = await this.riskRepository.find({
      where: {
        monitoring: {
          nextReviewAt: Between(new Date(), new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
        } as any,
        status: In([RiskStatus.ASSESSED, RiskStatus.MITIGATING, RiskStatus.MONITORING]),
      },
      relations: ['owner', 'project'],
    });

    for (const risk of risksDueForReview) {
      await this.notificationsService.send({
        channel: 'email',
        config: { to: risk.owner.email },
        template: 'risk-review-due',
        data: {
          riskTitle: risk.title,
          riskNumber: risk.riskNumber,
          projectName: risk.project.name,
          category: risk.category,
          riskScore: risk.riskScore,
          nextReviewAt: risk.monitoring?.nextReviewAt,
          daysUntilReview: Math.ceil((risk.monitoring?.nextReviewAt!.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
        },
      });
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async updateProjectHealth(): Promise<void> {
    const activeProjects = await this.projectRepository.find({
      where: { status: ProjectStatus.ACTIVE },
    });

    for (const project of activeProjects) {
      // Recalculate health based on current metrics
      await this.updateProjectProgress(project.id);
    }
  }
}
