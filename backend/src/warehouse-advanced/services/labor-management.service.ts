import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  LaborManagementEntity,
  EmployeeType,
  ShiftType,
  TaskType,
  TaskStatus,
  PerformanceMetric,
  EmployeeProfile,
  ShiftSchedule,
  TaskAssignment,
  LaborStandard,
  PerformanceSnapshot,
} from '../entities/labor-management.entity';
import { WarehouseEntity } from '../../wms/entities/warehouse.entity';
import { WarehouseZoneEntity } from '../../wms/entities/warehouse-zone.entity';

interface CreateShiftScheduleDto {
  warehouseId: string;
  zoneId?: string;
  schedule: ShiftSchedule;
  effectiveFrom: Date;
  effectiveTo?: Date;
  createdBy: string;
}

interface AssignTaskDto {
  warehouseId: string;
  employeeId: string;
  taskType: TaskType;
  zoneId?: string;
  locationId?: string;
  priority: number;
  estimatedDurationMinutes: number;
  dependencies?: string[];
  assignedBy: string;
}

interface ClockInDto {
  warehouseId: string;
  employeeId: string;
  shiftId: string;
  zoneId?: string;
}

@Injectable()
export class LaborManagementService {
  private readonly logger = new Logger(LaborManagementService.name);

  constructor(
    @InjectRepository(LaborManagementEntity)
    private readonly laborRepo: Repository<LaborManagementEntity>,
    @InjectRepository(WarehouseEntity)
    private readonly warehouseRepo: Repository<WarehouseEntity>,
    @InjectRepository(WarehouseZoneEntity)
    private readonly zoneRepo: Repository<WarehouseZoneEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ============================================================
  // Shift Scheduling
  // ============================================================

  async createShiftSchedule(dto: CreateShiftScheduleDto): Promise<LaborManagementEntity[]> {
    const warehouse = await this.warehouseRepo.findOne({ where: { id: dto.warehouseId } });
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    if (dto.zoneId) {
      const zone = await this.zoneRepo.findOne({ where: { id: dto.zoneId, warehouse_id: dto.warehouseId } });
      if (!zone) throw new NotFoundException('Zone not found');
    }

    // Generate daily records for the schedule period
    const records: LaborManagementEntity[] = [];
    const currentDate = new Date(dto.effectiveFrom);
    const endDate = dto.effectiveTo || new Date(currentDate.getTime() + 90 * 86400000); // Default 90 days

    while (currentDate <= endDate) {
      const dayOfWeek = currentDate.getDay();

      if (dto.schedule.daysOfWeek.includes(dayOfWeek)) {
      const record = this.laborRepo.create({
          warehouseId: dto.warehouseId,
          zoneId: dto.zoneId,
          employeeId: '', // Will be filled when employee assigned
          employeeProfile: {} as EmployeeProfile,
          shiftSchedule: dto.schedule,
          date: currentDate,
          tasks: [],
          createdBy: dto.createdBy,
        });
        records.push(record);
      }

      currentDate.setDate(currentDate.getDate() + 1);
    }

    // Save in batches
    const saved = await this.laborRepo.save(records);
    this.eventEmitter.emit('warehouse.shift_schedule.created', { count: saved.length });
    return saved;
  }

  async getShiftSchedule(
    warehouseId: string,
    date: Date,
    zoneId?: string,
  ): Promise<LaborManagementEntity[]> {
    const qb = this.laborRepo
      .createQueryBuilder('lm')
      .where('lm.warehouse_id = :warehouseId', { warehouseId })
      .andWhere('lm.date = :date', { date });

    if (zoneId) qb.andWhere('lm.zone_id = :zoneId', { zoneId });

    return qb.getMany();
  }

  async assignEmployeeToShift(
    warehouseId: string,
    date: Date,
    shiftId: string,
    employeeId: string,
    employeeProfile: EmployeeProfile,
  ): Promise<LaborManagementEntity> {
    const shiftRecords = await this.laborRepo.find({ where: { warehouseId, date } });
    const record = shiftRecords.find((candidate) => candidate.shiftSchedule?.shiftId === shiftId);

    if (!record) throw new NotFoundException('Shift not found');

    record.employeeId = employeeId;
    record.employeeProfile = employeeProfile;
    record.updatedBy = 'system';

    const saved = await this.laborRepo.save(record);
    this.eventEmitter.emit('warehouse.shift.employee_assigned', { record: saved });
    return saved;
  }

  // ============================================================
  // Task Assignment
  // ============================================================

  async assignTask(dto: AssignTaskDto): Promise<TaskAssignment> {
    const warehouse = await this.warehouseRepo.findOne({ where: { id: dto.warehouseId } });
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    // Find employee's record for today
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const record = await this.laborRepo.findOne({
      where: {
        warehouseId: dto.warehouseId,
        employeeId: dto.employeeId,
        date: today,
      },
    });

    if (!record) {
      throw new BadRequestException('Employee not scheduled for today');
    }

    const task: TaskAssignment = {
      taskId: `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      employeeId: dto.employeeId,
      taskType: dto.taskType,
      zoneId: dto.zoneId,
      locationId: dto.locationId,
      priority: dto.priority,
      estimatedDurationMinutes: dto.estimatedDurationMinutes,
      status: TaskStatus.ASSIGNED,
      dependencies: dto.dependencies || [],
      metrics: {} as Record<PerformanceMetric, number>,
    };

    record.tasks = [...(record.tasks || []), task];
    record.updatedBy = dto.assignedBy;
    await this.laborRepo.save(record);

    this.eventEmitter.emit('warehouse.task.assigned', { task, employeeId: dto.employeeId });
    return task;
  }

  async updateTaskStatus(
    warehouseId: string,
    employeeId: string,
    taskId: string,
    status: TaskStatus,
    actualDurationMinutes?: number,
  ): Promise<LaborManagementEntity> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const record = await this.laborRepo.findOne({
      where: { warehouseId, employeeId, date: today },
    });

    if (!record) throw new NotFoundException('Employee record not found for today');

    const taskIndex = record.tasks.findIndex(t => t.taskId === taskId);
    if (taskIndex === -1) throw new NotFoundException('Task not found');

    const task = record.tasks[taskIndex];
    task.status = status;

    if (status === TaskStatus.IN_PROGRESS && !task.startTime) {
      task.startTime = new Date();
    }

    if (status === TaskStatus.COMPLETED) {
      task.endTime = new Date();
      if (actualDurationMinutes) {
        task.actualDurationMinutes = actualDurationMinutes;
      } else if (task.startTime) {
        task.actualDurationMinutes = Math.round((task.endTime.getTime() - task.startTime.getTime()) / 60000);
      }

      // Calculate performance metrics
      task.metrics = this.calculateTaskMetrics(task);
    }

    record.updatedBy = employeeId;
    const saved = await this.laborRepo.save(record);

    this.eventEmitter.emit('warehouse.task.status_updated', { task, status, employeeId });
    return saved;
  }

  async getEmployeeTasks(
    warehouseId: string,
    employeeId: string,
    date?: Date,
  ): Promise<TaskAssignment[]> {
    const targetDate = date || new Date();
    targetDate.setHours(0, 0, 0, 0);

    const record = await this.laborRepo.findOne({
      where: { warehouseId, employeeId, date: targetDate },
    });

    return record?.tasks || [];
  }

  // ============================================================
  // Time & Attendance
  // ============================================================

  async clockIn(dto: ClockInDto): Promise<LaborManagementEntity> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let record = await this.laborRepo.findOne({
      where: { warehouseId: dto.warehouseId, employeeId: dto.employeeId, date: today },
    });

    if (!record) {
      // Create ad-hoc record
      record = this.laborRepo.create({
        warehouseId: dto.warehouseId,
        zoneId: dto.zoneId,
        employeeId: dto.employeeId,
        employeeProfile: {} as EmployeeProfile,
        date: today,
        tasks: [],
        createdBy: 'clock_in',
      });
    }

    if (record.clockInTime) {
      throw new BadRequestException('Already clocked in');
    }

    record.clockInTime = new Date();
    record.attendanceStatus = 'present';
    record.updatedBy = dto.employeeId;

    const saved = await this.laborRepo.save(record);
    this.eventEmitter.emit('warehouse.employee.clocked_in', { record: saved });
    return saved;
  }

  async clockOut(
    warehouseId: string,
    employeeId: string,
    breakMinutes?: number,
  ): Promise<LaborManagementEntity> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const record = await this.laborRepo.findOne({
      where: { warehouseId, employeeId, date: today },
    });

    if (!record) throw new NotFoundException('Employee record not found for today');
    if (!record.clockInTime) throw new BadRequestException('Not clocked in');
    if (record.clockOutTime) throw new BadRequestException('Already clocked out');

    record.clockOutTime = new Date();
    record.breakMinutes = breakMinutes || 0;
    record.updatedBy = employeeId;

    // Calculate hours worked
    const workedMs = record.clockOutTime.getTime() - record.clockInTime.getTime();
    const workedMinutes = Math.round(workedMs / 60000) - record.breakMinutes;
    record.performance = record.performance || {} as PerformanceSnapshot;
    record.performance.hoursWorked = workedMinutes / 60;

    // Check for overtime
    const shiftSchedule = record.shiftSchedule as ShiftSchedule;
    if (shiftSchedule) {
      const shiftStart = this.parseTime(shiftSchedule.startTime);
      const shiftEnd = this.parseTime(shiftSchedule.endTime);
      const scheduledMinutes = shiftEnd - shiftStart - (shiftSchedule.breakSchedule?.reduce((sum, b) => sum + b.durationMinutes, 0) || 0);

      if (workedMinutes > scheduledMinutes) {
        record.overtimeMinutes = workedMinutes - scheduledMinutes;
        record.performance.overtimeHours = record.overtimeMinutes / 60;
      }
    }

    const saved = await this.laborRepo.save(record);
    this.eventEmitter.emit('warehouse.employee.clocked_out', { record: saved });
    return saved;
  }

  // ============================================================
  // Performance Analytics
  // ============================================================

  async getEmployeePerformance(
    warehouseId: string,
    employeeId: string,
    from: Date,
    to: Date,
  ): Promise<PerformanceSnapshot[]> {
    const records = await this.laborRepo.find({
      where: {
        warehouseId,
        employeeId,
        date: In(this.getDateRange(from, to)),
      },
      order: { date: 'ASC' },
    });

    return records
      .filter(r => r.performance)
      .map(r => r.performance!);
  }

  async getWarehousePerformance(
    warehouseId: string,
    from: Date,
    to: Date,
    zoneId?: string,
  ): Promise<{
    totalEmployees: number;
    totalHoursWorked: number;
    totalOvertimeHours: number;
    averageUtilization: number;
    averageAccuracy: number;
    tasksCompleted: number;
    unitsProcessed: number;
    byZone: Record<string, any>;
    byTaskType: Record<TaskType, { count: number; avgDuration: number }>;
  }> {
    const qb = this.laborRepo
      .createQueryBuilder('lm')
      .where('lm.warehouse_id = :warehouseId', { warehouseId })
      .andWhere('lm.date BETWEEN :from AND :to', { from, to });

    if (zoneId) qb.andWhere('lm.zone_id = :zoneId', { zoneId });

    const records = await qb.getMany();

    const byZone: Record<string, any> = {};
    const byTaskType: Record<TaskType, { count: number; totalDuration: number }> = {
      [TaskType.RECEIVING]: { count: 0, totalDuration: 0 },
      [TaskType.PUTAWAY]: { count: 0, totalDuration: 0 },
      [TaskType.PICKING]: { count: 0, totalDuration: 0 },
      [TaskType.PACKING]: { count: 0, totalDuration: 0 },
      [TaskType.SHIPPING]: { count: 0, totalDuration: 0 },
      [TaskType.REPLENISHMENT]: { count: 0, totalDuration: 0 },
      [TaskType.CYCLE_COUNT]: { count: 0, totalDuration: 0 },
      [TaskType.SLOTTING]: { count: 0, totalDuration: 0 },
      [TaskType.MAINTENANCE]: { count: 0, totalDuration: 0 },
      [TaskType.CLEANING]: { count: 0, totalDuration: 0 },
      [TaskType.SUPERVISION]: { count: 0, totalDuration: 0 },
      [TaskType.TRAINING]: { count: 0, totalDuration: 0 },
      [TaskType.BREAK]: { count: 0, totalDuration: 0 },
      [TaskType.MEETING]: { count: 0, totalDuration: 0 },
      [TaskType.ADMIN]: { count: 0, totalDuration: 0 },
    };

    let totalHoursWorked = 0;
    let totalOvertimeHours = 0;
    let totalUtilization = 0;
    let totalAccuracy = 0;
    let tasksCompleted = 0;
    let unitsProcessed = 0;
    let employeesWithPerformance = 0;
    const employeeIds = new Set<string>();

    for (const record of records) {
      employeeIds.add(record.employeeId);

      if (record.performance) {
        employeesWithPerformance++;
        totalHoursWorked += record.performance.hoursWorked || 0;
        totalOvertimeHours += record.performance.overtimeHours || 0;
        totalUtilization += record.performance.utilizationRate || 0;
        totalAccuracy += record.performance.accuracyRate || 0;
        unitsProcessed += record.performance.unitsProcessed || 0;
      }

      if (record.tasks) {
        for (const task of record.tasks) {
          if (task.status === TaskStatus.COMPLETED) {
            tasksCompleted++;
            const taskStats = byTaskType[task.taskType];
            if (taskStats) {
              taskStats.count++;
              taskStats.totalDuration += task.actualDurationMinutes || task.estimatedDurationMinutes;
            }
          }
        }
      }

      // Zone aggregation
      const zoneKey = record.zoneId || 'unassigned';
      if (!byZone[zoneKey]) {
        byZone[zoneKey] = { employees: new Set(), hours: 0, tasks: 0 };
      }
      byZone[zoneKey].employees.add(record.employeeId);
      if (record.performance) byZone[zoneKey].hours += record.performance.hoursWorked || 0;
      byZone[zoneKey].tasks += record.tasks?.filter(t => t.status === TaskStatus.COMPLETED).length || 0;
    }

    // Convert zone sets to counts
    for (const zone of Object.values(byZone)) {
      (zone as any).employeeCount = (zone as any).employees.size;
      delete (zone as any).employees;
    }

    // Calculate averages for task types
    const taskTypeAverages: Record<TaskType, { count: number; avgDuration: number }> = {} as any;
    for (const [type, stats] of Object.entries(byTaskType)) {
      taskTypeAverages[type as TaskType] = {
        count: stats.count,
        avgDuration: stats.count > 0 ? stats.totalDuration / stats.count : 0,
      };
    }

    return {
      totalEmployees: employeeIds.size,
      totalHoursWorked,
      totalOvertimeHours,
      averageUtilization: employeesWithPerformance > 0 ? totalUtilization / employeesWithPerformance : 0,
      averageAccuracy: employeesWithPerformance > 0 ? totalAccuracy / employeesWithPerformance : 0,
      tasksCompleted,
      unitsProcessed,
      byZone,
      byTaskType: taskTypeAverages,
    };
  }

  async getLaborStandards(warehouseId: string): Promise<LaborStandard[]> {
    // In production, these would be stored in database
    // Return default standards
    return [
      { taskType: TaskType.RECEIVING, standardTimePerUnit: 2, standardUnitsPerHour: 30, complexityFactors: {}, equipmentRequired: ['pallet_jack'], skillLevelRequired: 1 },
      { taskType: TaskType.PUTAWAY, standardTimePerUnit: 3, standardUnitsPerHour: 20, complexityFactors: {}, equipmentRequired: ['forklift'], skillLevelRequired: 2 },
      { taskType: TaskType.PICKING, standardTimePerUnit: 1.5, standardUnitsPerHour: 40, complexityFactors: {}, equipmentRequired: ['rf_scanner'], skillLevelRequired: 1 },
      { taskType: TaskType.PACKING, standardTimePerUnit: 2, standardUnitsPerHour: 30, complexityFactors: {}, equipmentRequired: ['pack_station'], skillLevelRequired: 1 },
      { taskType: TaskType.SHIPPING, standardTimePerUnit: 2.5, standardUnitsPerHour: 24, complexityFactors: {}, equipmentRequired: ['rf_scanner'], skillLevelRequired: 1 },
      { taskType: TaskType.REPLENISHMENT, standardTimePerUnit: 2, standardUnitsPerHour: 30, complexityFactors: {}, equipmentRequired: ['pallet_jack'], skillLevelRequired: 1 },
      { taskType: TaskType.CYCLE_COUNT, standardTimePerUnit: 5, standardUnitsPerHour: 12, complexityFactors: {}, equipmentRequired: ['rf_scanner'], skillLevelRequired: 2 },
    ];
  }

  // ============================================================
  // Scheduled Tasks
  // ============================================================

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async generateDailyPerformanceSnapshots(): Promise<void> {
    const yesterday = new Date(Date.now() - 86400000);
    yesterday.setHours(0, 0, 0, 0);

    // Get all warehouses
    const warehouses = await this.warehouseRepo.find();

    for (const warehouse of warehouses) {
      const records = await this.laborRepo.find({
        where: { warehouseId: warehouse.id, date: yesterday },
      });

      for (const record of records) {
        if (record.clockInTime && record.clockOutTime) {
          const snapshot = this.generatePerformanceSnapshot(record);
          record.performance = snapshot;
          await this.laborRepo.save(record);
        }
      }
    }

    this.logger.log(`Generated performance snapshots for ${new Date().toISOString().split('T')[0]}`);
  }

  // ============================================================
  // Helpers
  // ============================================================

  private calculateTaskMetrics(task: TaskAssignment): Record<PerformanceMetric, number> {
    const metrics: Record<PerformanceMetric, number> = {
      [PerformanceMetric.UNITS_PER_HOUR]: 0,
      [PerformanceMetric.LINES_PER_HOUR]: 0,
      [PerformanceMetric.ORDERS_PER_HOUR]: 0,
      [PerformanceMetric.ACCURACY_RATE]: 100,
      [PerformanceMetric.UTILIZATION_RATE]: 0,
      [PerformanceMetric.OVERTIME_HOURS]: 0,
      [PerformanceMetric.IDLE_TIME]: 0,
      [PerformanceMetric.TRAVEL_DISTANCE]: 0,
    };

    if (task.actualDurationMinutes && task.actualDurationMinutes > 0) {
      const hours = task.actualDurationMinutes / 60;
      metrics[PerformanceMetric.UNITS_PER_HOUR] = 1 / hours; // Simplified
      metrics[PerformanceMetric.LINES_PER_HOUR] = 1 / hours;
      metrics[PerformanceMetric.UTILIZATION_RATE] = Math.min(100, (task.estimatedDurationMinutes / task.actualDurationMinutes) * 100);
    }

    return metrics;
  }

  private generatePerformanceSnapshot(record: LaborManagementEntity): PerformanceSnapshot {
    const completedTasks = record.tasks.filter(t => t.status === TaskStatus.COMPLETED);
    const totalActualMinutes = completedTasks.reduce((sum, t) => sum + (t.actualDurationMinutes || 0), 0);
    const totalEstimatedMinutes = completedTasks.reduce((sum, t) => sum + t.estimatedDurationMinutes, 0);

    const metrics: Record<PerformanceMetric, number> = {
      [PerformanceMetric.UNITS_PER_HOUR]: 0,
      [PerformanceMetric.LINES_PER_HOUR]: 0,
      [PerformanceMetric.ORDERS_PER_HOUR]: 0,
      [PerformanceMetric.ACCURACY_RATE]: 100,
      [PerformanceMetric.UTILIZATION_RATE]: totalEstimatedMinutes > 0 ? (totalActualMinutes / totalEstimatedMinutes) * 100 : 0,
      [PerformanceMetric.OVERTIME_HOURS]: record.overtimeMinutes / 60,
      [PerformanceMetric.IDLE_TIME]: 0,
      [PerformanceMetric.TRAVEL_DISTANCE]: 0,
    };

    const hoursWorked = record.performance?.hoursWorked ||
      (record.clockOutTime && record.clockInTime
        ? (record.clockOutTime.getTime() - record.clockInTime.getTime() - record.breakMinutes * 60000) / 3600000
        : 0);

    return {
      employeeId: record.employeeId,
      date: record.date,
      shiftId: record.shiftSchedule?.shiftId || '',
      hoursWorked,
      overtimeHours: record.overtimeMinutes / 60,
      tasksCompleted: completedTasks.length,
      unitsProcessed: completedTasks.length,
      accuracyRate: metrics[PerformanceMetric.ACCURACY_RATE],
      utilizationRate: metrics[PerformanceMetric.UTILIZATION_RATE],
      metrics,
    };
  }

  private parseTime(timeStr: string): number {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  }

  private getDateRange(from: Date, to: Date): Date[] {
    const dates: Date[] = [];
    const current = new Date(from);
    current.setHours(0, 0, 0, 0);
    const end = new Date(to);
    end.setHours(0, 0, 0, 0);

    while (current <= end) {
      dates.push(new Date(current));
      current.setDate(current.getDate() + 1);
    }

    return dates;
  }
}
