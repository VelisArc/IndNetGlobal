import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual, MoreThan, In } from 'typeorm';
import { MaintenanceScheduleEntity, ScheduleFrequency, ScheduleStatus } from '../entities/maintenance-schedule.entity';
import { MaintenanceTaskEntity, MaintenanceType, MaintenanceStatus, MaintenancePriority } from '../entities/maintenance-task.entity';
import { EquipmentEntity, EquipmentStatus } from '../entities/equipment.entity';
import { FailurePredictionEntity } from '../entities/failure-prediction.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

interface ScheduleRunResult {
  scheduleId: string;
  taskId: string | null;
  success: boolean;
  error?: string;
}

@Injectable()
export class MaintenanceSchedulingService {
  private readonly logger = new Logger(MaintenanceSchedulingService.name);

  constructor(
    @InjectRepository(MaintenanceScheduleEntity)
    private readonly scheduleRepo: Repository<MaintenanceScheduleEntity>,
    @InjectRepository(MaintenanceTaskEntity)
    private readonly taskRepo: Repository<MaintenanceTaskEntity>,
    @InjectRepository(EquipmentEntity)
    private readonly equipmentRepo: Repository<EquipmentEntity>,
    @InjectRepository(FailurePredictionEntity)
    private readonly predictionRepo: Repository<FailurePredictionEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async processSchedules(): Promise<ScheduleRunResult[]> {
    const now = new Date();
    const schedules = await this.scheduleRepo.find({
      where: {
        status: ScheduleStatus.ACTIVE,
        next_run_at: LessThanOrEqual(now),
      },
      relations: ['equipment'],
    });

    const results: ScheduleRunResult[] = [];

    for (const schedule of schedules) {
      try {
        const result = await this.runSchedule(schedule);
        results.push(result);
      } catch (error) {
        this.logger.error(`Failed to run schedule ${schedule.id}: ${error.message}`);
        results.push({
          scheduleId: schedule.id,
          taskId: null,
          success: false,
          error: error.message,
        });
      }
    }

    return results;
  }

  async runSchedule(schedule: MaintenanceScheduleEntity): Promise<ScheduleRunResult> {
    // Check if equipment is available for maintenance
    const equipment = schedule.equipment;
    if (!equipment) {
      throw new Error(`Equipment not found for schedule ${schedule.id}`);
    }

    // Check blackout periods
    if (this.isInBlackoutPeriod(schedule, new Date())) {
      // Reschedule for next window
      await this.rescheduleForNextWindow(schedule);
      return { scheduleId: schedule.id, taskId: null, success: true };
    }

    // Create maintenance task from template
    const task = await this.createTaskFromSchedule(schedule);

    // Update schedule
    schedule.last_run_at = new Date();
    schedule.next_run_at = this.calculateNextRun(schedule);
    schedule.total_runs++;
    schedule.last_generated_task_id = task.id;
    await this.scheduleRepo.save(schedule);

    this.eventEmitter.emit('pm.schedule.task_created', {
      scheduleId: schedule.id,
      taskId: task.id,
      equipmentId: equipment.id,
      scheduledAt: task.scheduled_at,
    });

    return { scheduleId: schedule.id, taskId: task.id, success: true };
  }

  private async createTaskFromSchedule(schedule: MaintenanceScheduleEntity): Promise<MaintenanceTaskEntity> {
    const template = schedule.task_template;
    const type = Object.values(MaintenanceType).includes(template?.type as MaintenanceType)
      ? (template?.type as MaintenanceType)
      : MaintenanceType.PREVENTIVE;
    const priority = Object.values(MaintenancePriority)
      .filter((value): value is MaintenancePriority => typeof value === 'number')
      .includes(template?.priority as MaintenancePriority)
      ? (template?.priority as MaintenancePriority)
      : MaintenancePriority.MEDIUM;

    const task = this.taskRepo.create({
      equipment_id: schedule.equipment_id,
      schedule_id: schedule.id,
      title: template?.title || schedule.name,
      description: template?.description || schedule.description,
      type,
      status: MaintenanceStatus.SCHEDULED,
      priority,
      scheduled_at: schedule.next_run_at || new Date(),
      due_at: this.calculateDueDate(schedule),
      checklist: (template?.checklist || []).map((item) => ({ ...item, completed: false })),
      parts_required: (template?.parts_required || []).map((part) => ({
        ...part,
        unit: 'unit',
        estimated_cost: 0,
        available: false,
      })),
      estimated_cost: this.estimateTaskCost(template),
      metadata: {
        from_schedule: schedule.id,
        estimated_duration_hours: template?.estimated_duration_hours || 4,
        required_skills: template?.required_skills || [],
      },
    });

    return this.taskRepo.save(task);
  }

  private calculateNextRun(schedule: MaintenanceScheduleEntity): Date {
    const now = new Date();
    let nextRun = new Date(now);

    switch (schedule.frequency) {
      case ScheduleFrequency.HOURLY:
        nextRun.setHours(nextRun.getHours() + (schedule.interval_hours || 1));
        break;
      case ScheduleFrequency.DAILY:
        nextRun.setDate(nextRun.getDate() + (schedule.interval_days || 1));
        break;
      case ScheduleFrequency.WEEKLY:
        nextRun.setDate(nextRun.getDate() + 7);
        break;
      case ScheduleFrequency.BIWEEKLY:
        nextRun.setDate(nextRun.getDate() + 14);
        break;
      case ScheduleFrequency.MONTHLY:
        nextRun.setMonth(nextRun.getMonth() + 1);
        break;
      case ScheduleFrequency.QUARTERLY:
        nextRun.setMonth(nextRun.getMonth() + 3);
        break;
      case ScheduleFrequency.SEMI_ANNUAL:
        nextRun.setMonth(nextRun.getMonth() + 6);
        break;
      case ScheduleFrequency.ANNUAL:
        nextRun.setFullYear(nextRun.getFullYear() + 1);
        break;
      case ScheduleFrequency.CUSTOM:
        // In real implementation, parse cron expression
        nextRun.setDate(nextRun.getDate() + 7); // Default to weekly
        break;
    }

    // Apply time of day from config
    if (schedule.schedule_config?.time_of_day) {
      const [hours, minutes] = schedule.schedule_config.time_of_day.split(':').map(Number);
      nextRun.setHours(hours, minutes, 0, 0);
    }

    // Apply timezone
    if (schedule.schedule_config?.timezone) {
      // In real implementation, use timezone library
    }

    return nextRun;
  }

  private calculateDueDate(schedule: MaintenanceScheduleEntity): Date {
    const due = new Date(schedule.next_run_at || new Date());
    due.setHours(due.getHours() + (schedule.task_template?.estimated_duration_hours || 4) + 4); // Buffer
    return due;
  }

  private isInBlackoutPeriod(schedule: MaintenanceScheduleEntity, date: Date): boolean {
    if (!schedule.schedule_config?.blackout_periods) return false;

    const dateStr = date.toISOString().split('T')[0];

    for (const period of schedule.schedule_config.blackout_periods) {
      if (dateStr >= period.start && dateStr <= period.end) {
        return true;
      }
    }

    return false;
  }

  private async rescheduleForNextWindow(schedule: MaintenanceScheduleEntity): Promise<void> {
    let nextRun = this.calculateNextRun(schedule);

    // Keep advancing until not in blackout
    while (this.isInBlackoutPeriod(schedule, nextRun)) {
      nextRun = this.calculateNextRun({ ...schedule, next_run_at: nextRun });
    }

    schedule.next_run_at = nextRun;
    await this.scheduleRepo.save(schedule);
  }

  private estimateTaskCost(template: any): number {
    let cost = 0;

    // Labor cost
    const laborHours = template.estimated_duration_hours || 4;
    const laborRate = 75; // $/hour
    cost += laborHours * laborRate;

    // Parts cost
    if (template.parts_required) {
      for (const part of template.parts_required) {
        cost += part.estimated_cost * part.quantity;
      }
    }

    return cost;
  }

  async createSchedule(data: {
    equipmentId: string;
    name: string;
    description?: string;
    frequency: ScheduleFrequency;
    customCron?: string;
    intervalDays?: number;
    intervalHours?: number;
    scheduleConfig: MaintenanceScheduleEntity['schedule_config'];
    taskTemplate: MaintenanceScheduleEntity['task_template'];
    createdBy: string;
    expiresAt?: Date;
  }): Promise<MaintenanceScheduleEntity> {
    const equipment = await this.equipmentRepo.findOne({ where: { id: data.equipmentId } });
    if (!equipment) throw new Error(`Equipment ${data.equipmentId} not found`);

    const schedule = this.scheduleRepo.create({
      equipment_id: data.equipmentId,
      name: data.name,
      description: data.description,
      frequency: data.frequency,
      custom_cron: data.customCron,
      interval_days: data.intervalDays,
      interval_hours: data.intervalHours,
      schedule_config: data.scheduleConfig,
      task_template: data.taskTemplate,
      status: ScheduleStatus.ACTIVE,
      next_run_at: this.calculateInitialRun(data),
      created_by: data.createdBy,
      expires_at: data.expiresAt,
    });

    return this.scheduleRepo.save(schedule);
  }

  private calculateInitialRun(data: { frequency: ScheduleFrequency; intervalDays?: number; intervalHours?: number; scheduleConfig: any }): Date {
    const now = new Date();
    const config = data.scheduleConfig;

    // Set to next occurrence of scheduled time
    if (config?.time_of_day) {
      const [hours, minutes] = config.time_of_day.split(':').map(Number);
      now.setHours(hours, minutes, 0, 0);
      if (now <= new Date()) {
        now.setDate(now.getDate() + 1);
      }
    }

    return now;
  }

  async getSchedules(equipmentId?: string, status?: ScheduleStatus): Promise<MaintenanceScheduleEntity[]> {
    const query = this.scheduleRepo.createQueryBuilder('s')
      .leftJoinAndSelect('s.equipment', 'e');

    if (equipmentId) {
      query.where('s.equipment_id = :eqId', { eqId: equipmentId });
    }
    if (status) {
      query.andWhere('s.status = :status', { status });
    }

    return query.orderBy('s.next_run_at', 'ASC').getMany();
  }

  async getSchedule(id: string): Promise<MaintenanceScheduleEntity | null> {
    return this.scheduleRepo.findOne({
      where: { id },
      relations: ['equipment'],
    });
  }

  async updateSchedule(id: string, updates: Partial<MaintenanceScheduleEntity>): Promise<MaintenanceScheduleEntity> {
    const schedule = await this.getSchedule(id);
    if (!schedule) throw new Error(`Schedule ${id} not found`);

    Object.assign(schedule, updates);

    // Recalculate next run if frequency changed
    if (updates.frequency || updates.interval_days || updates.interval_hours || updates.schedule_config) {
      schedule.next_run_at = this.calculateNextRun(schedule);
    }

    return this.scheduleRepo.save(schedule);
  }

  async pauseSchedule(id: string): Promise<MaintenanceScheduleEntity> {
    const schedule = await this.getSchedule(id);
    if (!schedule) throw new Error(`Schedule ${id} not found`);

    schedule.status = ScheduleStatus.PAUSED;
    return this.scheduleRepo.save(schedule);
  }

  async resumeSchedule(id: string): Promise<MaintenanceScheduleEntity> {
    const schedule = await this.getSchedule(id);
    if (!schedule) throw new Error(`Schedule ${id} not found`);

    schedule.status = ScheduleStatus.ACTIVE;
    schedule.next_run_at = this.calculateNextRun(schedule);
    return this.scheduleRepo.save(schedule);
  }

  async cancelSchedule(id: string): Promise<MaintenanceScheduleEntity> {
    const schedule = await this.getSchedule(id);
    if (!schedule) throw new Error(`Schedule ${id} not found`);

    schedule.status = ScheduleStatus.CANCELLED;
    return this.scheduleRepo.save(schedule);
  }

  // Task management
  async getTasks(filters: {
    equipmentId?: string;
    status?: MaintenanceStatus;
    assignedTo?: string;
    type?: MaintenanceType;
    fromDate?: Date;
    toDate?: Date;
  }): Promise<MaintenanceTaskEntity[]> {
    const query = this.taskRepo.createQueryBuilder('t')
      .leftJoinAndSelect('t.equipment', 'e')
      .orderBy('t.scheduled_at', 'ASC');

    if (filters.equipmentId) {
      query.andWhere('t.equipment_id = :eqId', { eqId: filters.equipmentId });
    }
    if (filters.status) {
      query.andWhere('t.status = :status', { status: filters.status });
    }
    if (filters.assignedTo) {
      query.andWhere('t.assigned_to = :assignedTo', { assignedTo: filters.assignedTo });
    }
    if (filters.type) {
      query.andWhere('t.type = :type', { type: filters.type });
    }
    if (filters.fromDate) {
      query.andWhere('t.scheduled_at >= :fromDate', { fromDate: filters.fromDate });
    }
    if (filters.toDate) {
      query.andWhere('t.scheduled_at <= :toDate', { toDate: filters.toDate });
    }

    return query.getMany();
  }

  async getTask(id: string): Promise<MaintenanceTaskEntity | null> {
    return this.taskRepo.findOne({
      where: { id },
      relations: ['equipment'],
    });
  }

  async updateTask(id: string, updates: Partial<MaintenanceTaskEntity>): Promise<MaintenanceTaskEntity> {
    const task = await this.getTask(id);
    if (!task) throw new Error(`Task ${id} not found`);

    Object.assign(task, updates);

    // Auto-update status based on dates
    if (task.status === MaintenanceStatus.SCHEDULED && task.started_at) {
      task.status = MaintenanceStatus.IN_PROGRESS;
    }
    if (task.status === MaintenanceStatus.IN_PROGRESS && task.completed_at) {
      task.status = MaintenanceStatus.COMPLETED;
    }

    return this.taskRepo.save(task);
  }

  async startTask(id: string, userId: string): Promise<MaintenanceTaskEntity> {
    const task = await this.getTask(id);
    if (!task) throw new Error(`Task ${id} not found`);

    task.status = MaintenanceStatus.IN_PROGRESS;
    task.started_at = new Date();
    task.assigned_to = userId;

    // Update equipment status
    await this.equipmentRepo.update(task.equipment_id, { status: EquipmentStatus.MAINTENANCE });

    return this.taskRepo.save(task);
  }

  async completeTask(id: string, userId: string, data: {
    checklist?: MaintenanceTaskEntity['checklist'];
    partsUsed?: MaintenanceTaskEntity['parts_used'];
    labor?: MaintenanceTaskEntity['labor'];
    findings?: MaintenanceTaskEntity['findings'];
    downtime?: MaintenanceTaskEntity['downtime'];
    actualCost?: number;
    nextMaintenanceDue?: Date;
  }): Promise<MaintenanceTaskEntity> {
    const task = await this.getTask(id);
    if (!task) throw new Error(`Task ${id} not found`);

    task.status = MaintenanceStatus.COMPLETED;
    task.completed_at = new Date();
    task.actual_cost = data.actualCost || task.estimated_cost;

    if (data.checklist) task.checklist = data.checklist;
    if (data.partsUsed) task.parts_used = data.partsUsed;
    if (data.labor) task.labor = data.labor;
    if (data.findings) task.findings = data.findings;
    if (data.downtime) task.downtime = data.downtime;
    if (data.nextMaintenanceDue) task.next_maintenance_due = data.nextMaintenanceDue;

    // Update equipment
    const equipment = await this.equipmentRepo.findOne({ where: { id: task.equipment_id } });
    if (equipment) {
      equipment.last_maintenance_at = new Date();
      equipment.hours_since_maintenance = 0;
      equipment.next_maintenance_due = data.nextMaintenanceDue;
      equipment.status = EquipmentStatus.OPERATIONAL;
      await this.equipmentRepo.save(equipment);
    }

    // Update schedule if from schedule
    if (task.schedule_id) {
      const schedule = await this.scheduleRepo.findOne({ where: { id: task.schedule_id } });
      if (schedule) {
        schedule.successful_runs++;
        schedule.last_run_at = new Date();
        await this.scheduleRepo.save(schedule);
      }
    }

    this.eventEmitter.emit('pm.task.completed', {
      taskId: task.id,
      equipmentId: task.equipment_id,
      completedBy: userId,
      actualCost: task.actual_cost,
      downtimeHours: task.downtime?.actual_hours,
    });

    return this.taskRepo.save(task);
  }

  async cancelTask(id: string, reason: string): Promise<MaintenanceTaskEntity> {
    const task = await this.getTask(id);
    if (!task) throw new Error(`Task ${id} not found`);

    task.status = MaintenanceStatus.CANCELLED;
    task.metadata = { ...task.metadata, cancellationReason: reason };

    // Update equipment status
    await this.equipmentRepo.update(task.equipment_id, { status: EquipmentStatus.OPERATIONAL });

    if (task.schedule_id) {
      const schedule = await this.scheduleRepo.findOne({ where: { id: task.schedule_id } });
      if (schedule) {
        schedule.failed_runs++;
        await this.scheduleRepo.save(schedule);
      }
    }

    return this.taskRepo.save(task);
  }

  async getOverdueTasks(): Promise<MaintenanceTaskEntity[]> {
    return this.taskRepo.find({
      where: {
        status: In([MaintenanceStatus.SCHEDULED, MaintenanceStatus.ASSIGNED]),
        due_at: LessThanOrEqual(new Date()),
      },
      relations: ['equipment'],
      order: { due_at: 'ASC' },
    });
  }

  async getUpcomingTasks(days = 7): Promise<MaintenanceTaskEntity[]> {
    const until = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return this.taskRepo.find({
      where: {
        status: In([MaintenanceStatus.SCHEDULED, MaintenanceStatus.ASSIGNED]),
        scheduled_at: MoreThan(new Date()),
      },
      relations: ['equipment'],
      order: { scheduled_at: 'ASC' },
      take: 50,
    });
  }

  async getMaintenanceStats(organizationId: string): Promise<{
    totalTasks: number;
    byStatus: Record<MaintenanceStatus, number>;
    byType: Record<MaintenanceType, number>;
    byPriority: Record<MaintenancePriority, number>;
    overdue: number;
    upcomingWeek: number;
    totalCost: number;
    avgDowntimeHours: number;
    completionRate: number;
  }> {
    const tasks = await this.taskRepo
      .createQueryBuilder('t')
      .innerJoin('t.equipment', 'e')
      .where('e.organization_id = :orgId', { orgId: organizationId })
      .getMany();

    const byStatus: Record<MaintenanceStatus, number> = {} as any;
    const byType: Record<MaintenanceType, number> = {} as any;
    const byPriority: Record<MaintenancePriority, number> = {} as any;

    let totalCost = 0;
    let totalDowntime = 0;
    let completedTasks = 0;
    let overdue = 0;
    let upcomingWeek = 0;

    const weekFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    for (const task of tasks) {
      byStatus[task.status] = (byStatus[task.status] || 0) + 1;
      byType[task.type] = (byType[task.type] || 0) + 1;
      byPriority[task.priority] = (byPriority[task.priority] || 0) + 1;

      totalCost += task.actual_cost || task.estimated_cost;

      if (task.downtime?.actual_hours) {
        totalDowntime += task.downtime.actual_hours;
      }

      if (task.status === MaintenanceStatus.COMPLETED) {
        completedTasks++;
      }

      if (task.due_at && task.due_at < new Date() && task.status !== MaintenanceStatus.COMPLETED) {
        overdue++;
      }

      if (task.scheduled_at && task.scheduled_at <= weekFromNow && task.status !== MaintenanceStatus.COMPLETED) {
        upcomingWeek++;
      }
    }

    return {
      totalTasks: tasks.length,
      byStatus,
      byType,
      byPriority,
      overdue,
      upcomingWeek,
      totalCost,
      avgDowntimeHours: completedTasks > 0 ? totalDowntime / completedTasks : 0,
      completionRate: tasks.length > 0 ? completedTasks / tasks.length : 0,
    };
  }
}
