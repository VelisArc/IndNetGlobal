import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Schedule } from '../entities/schedule.entity';
import { WorkOrder } from '../entities/work-order.entity';
import { Technician } from '../entities/technician.entity';
import { Dispatch } from '../entities/dispatch.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { ScheduleStatus, ScheduleType } from '../entities/schedule.entity';
import { WorkOrderStatus } from '../entities/work-order.entity';
import { TechnicianStatus } from '../entities/technician.entity';
import { DispatchStatus } from '../entities/dispatch.entity';

export interface SchedulingOptions {
  date: Date;
  technicianId?: string;
  workOrderIds?: string[];
  optimizeFor?: 'travel' | 'utilization' | 'priority' | 'balanced';
  constraints?: {
    maxTravelTimeMinutes?: number;
    maxJobsPerDay?: number;
    respectWorkingHours?: boolean;
    respectSkills?: boolean;
    respectServiceArea?: boolean;
  };
}

export interface SchedulingResult {
  scheduled: Array<{
    workOrderId: string;
    technicianId: string;
    scheduledStart: Date;
    scheduledEnd: Date;
    travelTimeMinutes: number;
  }>;
  unscheduled: Array<{
    workOrderId: string;
    reason: string;
  }>;
  conflicts: Array<{
    workOrderId: string;
    technicianId: string;
    conflictType: 'time_overlap' | 'skill_mismatch' | 'location_out_of_range' | 'hours_exceeded';
    details: string;
  }>;
  metrics: {
    totalJobs: number;
    scheduledJobs: number;
    utilizationPercentage: number;
    totalTravelTimeMinutes: number;
    avgJobsPerTechnician: number;
  };
}

export interface RecurringScheduleOptions {
  workOrderTemplate: Partial<WorkOrder>;
  recurrence: Schedule['recurrence'];
  technicianId?: string;
  startDate: Date;
  endDate?: Date;
  occurrences?: number;
}

@Injectable()
export class SchedulingService {
  private readonly logger = new Logger(SchedulingService.name);

  constructor(
    @InjectRepository(Schedule)
    private readonly scheduleRepo: Repository<Schedule>,
    @InjectRepository(WorkOrder)
    private readonly workOrderRepo: Repository<WorkOrder>,
    @InjectRepository(Technician)
    private readonly technicianRepo: Repository<Technician>,
    @InjectRepository(Dispatch)
    private readonly dispatchRepo: Repository<Dispatch>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async optimizeSchedule(organizationId: string, options: SchedulingOptions): Promise<SchedulingResult> {
    // Get work orders to schedule
    let workOrders = await this.workOrderRepo.find({
      where: {
        organization_id: organizationId,
        id: In(options.workOrderIds || []),
        status: In([WorkOrderStatus.SUBMITTED, WorkOrderStatus.SCHEDULED]),
      },
      order: { priority: 'DESC', scheduled_start: 'ASC' },
    });

    if (workOrders.length === 0) {
      return { scheduled: [], unscheduled: [], conflicts: [], metrics: { totalJobs: 0, scheduledJobs: 0, utilizationPercentage: 0, totalTravelTimeMinutes: 0, avgJobsPerTechnician: 0 } };
    }

    // Get available technicians
    let technicians = await this.technicianRepo.find({
      where: {
        organization_id: organizationId,
        status: TechnicianStatus.ACTIVE,
        ...(options.technicianId ? { id: options.technicianId } : {}),
      },
      relations: ['skills'],
    });

    if (technicians.length === 0) {
      return {
        scheduled: [],
        unscheduled: workOrders.map(wo => ({ workOrderId: wo.id, reason: 'No available technicians' })),
        conflicts: [],
        metrics: { totalJobs: workOrders.length, scheduledJobs: 0, utilizationPercentage: 0, totalTravelTimeMinutes: 0, avgJobsPerTechnician: 0 },
      };
    }

    // Filter technicians by availability on the scheduling date
    const availableTechs = technicians.filter(tech =>
      tech.availability?.status === 'available' || tech.availability?.status === 'busy'
    );

    if (availableTechs.length === 0) {
      return {
        scheduled: [],
        unscheduled: workOrders.map(wo => ({ workOrderId: wo.id, reason: 'No available technicians on this date' })),
        conflicts: [],
        metrics: { totalJobs: workOrders.length, scheduledJobs: 0, utilizationPercentage: 0, totalTravelTimeMinutes: 0, avgJobsPerTechnician: 0 },
      };
    }

    // Build technician schedules for the day
    const techSchedules = new Map<string, Array<{ start: Date; end: Date; workOrderId: string }>>();
    for (const tech of availableTechs) {
      const existingShifts = await this.scheduleRepo.find({
        where: {
          organization_id: organizationId,
          technician_id: tech.id,
          date: options.date,
          status: In([ScheduleStatus.PUBLISHED, ScheduleStatus.IN_PROGRESS]),
        },
      });

      const shifts: Array<{ start: Date; end: Date; workOrderId: string }> = [];
      for (const schedule of existingShifts) {
        for (const shift of schedule.shifts) {
          if (shift.work_order_id) {
            shifts.push({
              start: new Date(`${options.date.toISOString().split('T')[0]}T${shift.start_time}`),
              end: new Date(`${options.date.toISOString().split('T')[0]}T${shift.end_time}`),
              workOrderId: shift.work_order_id,
            });
          }
        }
      }
      techSchedules.set(tech.id, shifts);
    }

    // Score and match work orders to technicians
    const scheduled: SchedulingResult['scheduled'] = [];
    const unscheduled: SchedulingResult['unscheduled'] = [];
    const conflicts: SchedulingResult['conflicts'] = [];
    let totalTravelTime = 0;

    // Sort work orders by priority and constraints
    const sortedWorkOrders = this.sortWorkOrders(workOrders, options.optimizeFor || 'balanced');

    for (const wo of sortedWorkOrders) {
      const bestMatch = this.findBestTechnician(
        wo,
        availableTechs,
        techSchedules,
        options.date,
        options.constraints || {},
        conflicts,
      );

      if (bestMatch) {
        const { technician, startTime, endTime, travelTime } = bestMatch;
        scheduled.push({
          workOrderId: wo.id,
          technicianId: technician.id,
          scheduledStart: startTime,
          scheduledEnd: endTime,
          travelTimeMinutes: travelTime,
        });

        // Update technician schedule
        const shifts = techSchedules.get(technician.id) || [];
        shifts.push({ start: startTime, end: endTime, workOrderId: wo.id });
        techSchedules.set(technician.id, shifts);

        totalTravelTime += travelTime;
      } else {
        unscheduled.push({ workOrderId: wo.id, reason: 'No suitable technician available' });
      }
    }

    // Calculate metrics
    const utilizationPercentage = this.calculateUtilization(techSchedules, availableTechs, options.date);
    const avgJobsPerTechnician = scheduled.length / Math.max(availableTechs.length, 1);

    return {
      scheduled,
      unscheduled,
      conflicts,
      metrics: {
        totalJobs: workOrders.length,
        scheduledJobs: scheduled.length,
        utilizationPercentage,
        totalTravelTimeMinutes: totalTravelTime,
        avgJobsPerTechnician,
      },
    };
  }

  private sortWorkOrders(
    workOrders: WorkOrder[],
    optimizeFor: 'travel' | 'utilization' | 'priority' | 'balanced',
  ): WorkOrder[] {
    const priorityOrder = { emergency: 5, urgent: 4, high: 3, medium: 2, low: 1 };

    return workOrders.sort((a, b) => {
      switch (optimizeFor) {
        case 'priority':
          return priorityOrder[b.priority] - priorityOrder[a.priority];
        case 'travel':
          // Would sort by location clustering
          return 0;
        case 'utilization':
          // Would sort to balance load
          return 0;
        case 'balanced':
        default:
          const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
          if (priorityDiff !== 0) return priorityDiff;
          // Secondary sort by scheduled time
          return (a.scheduled_start?.getTime() || 0) - (b.scheduled_start?.getTime() || 0);
      }
    });
  }

  private findBestTechnician(
    workOrder: WorkOrder,
    technicians: Technician[],
    techSchedules: Map<string, Array<{ start: Date; end: Date; workOrderId: string }>>,
    date: Date,
    constraints: SchedulingOptions['constraints'],
    conflicts: SchedulingResult['conflicts'],
  ): { technician: Technician; startTime: Date; endTime: Date; travelTime: number } | null {
    const candidates: Array<{ technician: Technician; score: number; startTime: Date; endTime: Date; travelTime: number }> = [];

    for (const tech of technicians) {
      // Check skill match
      if (constraints?.respectSkills && workOrder.required_skills?.length) {
        const techSkills = tech.skills?.map(s => s.skill_name.toLowerCase()) || [];
        const hasSkills = workOrder.required_skills.every(reqSkill =>
          techSkills.some(ts => ts.includes(reqSkill.toLowerCase()))
        );
        if (!hasSkills) {
          conflicts.push({
            workOrderId: workOrder.id,
            technicianId: tech.id,
            conflictType: 'skill_mismatch',
            details: `Missing required skills: ${workOrder.required_skills.filter(rs => !techSkills.some(ts => ts.includes(rs.toLowerCase()))).join(', ')}`,
          });
          continue;
        }
      }

      // Check service area
      if (constraints?.respectServiceArea && tech.service_area && workOrder.site_latitude && workOrder.site_longitude) {
        const inRange = this.checkServiceArea(tech.service_area, workOrder.site_latitude, workOrder.site_longitude);
        if (!inRange) {
          conflicts.push({
            workOrderId: workOrder.id,
            technicianId: tech.id,
            conflictType: 'location_out_of_range',
            details: 'Work site outside technician service area',
          });
          continue;
        }
      }

      // Find available time slot
      const existingShifts = techSchedules.get(tech.id) || [];
      const workHours = tech.working_hours?.schedule?.find(s => s.day_of_week === date.getDay());
      if (!workHours) continue; // Technician doesn't work this day

      const dayStart = new Date(`${date.toISOString().split('T')[0]}T${workHours.start_time}`);
      const dayEnd = new Date(`${date.toISOString().split('T')[0]}T${workHours.end_time}`);
      const maxHours = tech.working_hours?.max_hours_per_day || 8;

      // Find available slot
      const estimatedDuration = workOrder.estimated_duration_hours || 2;
      const travelTime = this.estimateTravelTime(tech, workOrder);
      const totalTime = estimatedDuration + travelTime / 60;

      if (constraints?.maxTravelTimeMinutes && travelTime > constraints.maxTravelTimeMinutes) {
        continue;
      }

      // Check if can fit in schedule
      let slotStart = dayStart;
      for (const shift of existingShifts.sort((a, b) => a.start.getTime() - b.start.getTime())) {
        const gap = (shift.start.getTime() - slotStart.getTime()) / (1000 * 60 * 60);
        if (gap >= totalTime) {
          const slotEnd = new Date(slotStart.getTime() + totalTime * 60 * 60 * 1000);
          if (slotEnd <= dayEnd) {
            candidates.push({ technician: tech, score: this.calculateScore(tech, workOrder, travelTime), startTime: slotStart, endTime: slotEnd, travelTime });
            break;
          }
        }
        slotStart = new Date(Math.max(slotStart.getTime(), shift.end.getTime()));
      }

      // Check after last shift
      const lastShift = existingShifts[existingShifts.length - 1];
      if (lastShift) {
        slotStart = lastShift.end;
        const gap = (dayEnd.getTime() - slotStart.getTime()) / (1000 * 60 * 60);
        if (gap >= totalTime) {
          const slotEnd = new Date(slotStart.getTime() + totalTime * 60 * 60 * 1000);
          if (slotEnd <= dayEnd) {
            candidates.push({ technician: tech, score: this.calculateScore(tech, workOrder, travelTime), startTime: slotStart, endTime: slotEnd, travelTime });
          }
        }
      } else if (totalTime <= (dayEnd.getTime() - dayStart.getTime()) / (1000 * 60 * 60)) {
        candidates.push({ technician: tech, score: this.calculateScore(tech, workOrder, travelTime), startTime: dayStart, endTime: new Date(dayStart.getTime() + totalTime * 60 * 60 * 1000), travelTime });
      }
    }

    if (candidates.length === 0) return null;

    // Select best candidate based on optimization goal
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0];
  }

  private calculateScore(technician: Technician, workOrder: WorkOrder, travelTime: number): number {
    let score = 0;

    // Prefer technicians with matching skills
    if (workOrder.required_skills?.length && technician.skills?.length) {
      const techSkills = technician.skills.map(s => s.skill_name.toLowerCase());
      const matchingSkills = workOrder.required_skills.filter(rs => techSkills.some(ts => ts.includes(rs.toLowerCase())));
      score += matchingSkills.length * 10;
    }

    // Prefer lower travel time
    score += Math.max(0, 60 - travelTime) / 10;

    // Prefer technicians with lower current utilization
    const utilization = technician.performance_metrics?.utilization_rate || 0;
    score += (100 - utilization) / 20;

    // Prefer higher rated technicians
    const satisfaction = technician.performance_metrics?.customer_satisfaction_score || 0;
    score += satisfaction / 10;

    return score;
  }

  private estimateTravelTime(technician: Technician, workOrder: WorkOrder): number {
    if (!technician.address?.latitude || !technician.address?.longitude || !workOrder.site_latitude || !workOrder.site_longitude) {
      return 30; // Default 30 minutes
    }

    // Haversine formula for distance
    const R = 6371; // Earth radius in km
    const lat1 = technician.address.latitude * Math.PI / 180;
    const lat2 = workOrder.site_latitude * Math.PI / 180;
    const dLat = (workOrder.site_latitude - technician.address.latitude) * Math.PI / 180;
    const dLon = (workOrder.site_longitude - technician.address.longitude) * Math.PI / 180;

    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;

    // Estimate travel time (assuming 40 km/h average speed + 10 min buffer)
    return Math.round((distance / 40) * 60) + 10;
  }

  private checkServiceArea(serviceArea: any, lat: number, lng: number): boolean {
    if (serviceArea.type === 'radius' && serviceArea.center_latitude && serviceArea.center_longitude && serviceArea.radius_km) {
      const R = 6371;
      const lat1 = serviceArea.center_latitude * Math.PI / 180;
      const lat2 = lat * Math.PI / 180;
      const dLat = (lat - serviceArea.center_latitude) * Math.PI / 180;
      const dLon = (lng - serviceArea.center_longitude) * Math.PI / 180;
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
      const distance = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return distance <= serviceArea.radius_km;
    }
    // Add other service area types as needed
    return true;
  }

  private calculateUtilization(
    techSchedules: Map<string, Array<{ start: Date; end: Date; workOrderId: string }>>,
    technicians: Technician[],
    date: Date,
  ): number {
    let totalScheduledHours = 0;
    let totalAvailableHours = 0;

    for (const tech of technicians) {
      const shifts = techSchedules.get(tech.id) || [];
      const workHours = tech.working_hours?.schedule?.find(s => s.day_of_week === date.getDay());
      if (workHours) {
        const availableHours = tech.working_hours?.max_hours_per_day || 8;
        totalAvailableHours += availableHours;

        const scheduledHours = shifts.reduce((sum, shift) => {
          return sum + (shift.end.getTime() - shift.start.getTime()) / (1000 * 60 * 60);
        }, 0);
        totalScheduledHours += scheduledHours;
      }
    }

    return totalAvailableHours > 0 ? (totalScheduledHours / totalAvailableHours) * 100 : 0;
  }

  // ==================== Recurring Schedules ====================

  async createRecurringSchedule(organizationId: string, options: RecurringScheduleOptions): Promise<Schedule[]> {
    const schedules: Schedule[] = [];
    let currentDate = new Date(options.startDate);
    let occurrence = 0;

    while (
      currentDate <= (options.endDate || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)) &&
      (!options.occurrences || occurrence < options.occurrences)
    ) {
      // Check recurrence pattern
      if (!this.matchesRecurrence(currentDate, options.recurrence)) {
        currentDate = this.getNextDate(currentDate, options.recurrence);
        continue;
      }

      // Create work order from template
      const workOrder = await this.workOrderRepo.save(this.workOrderRepo.create({
        organization_id: organizationId,
        ...options.workOrderTemplate,
        scheduled_start: currentDate,
        status: WorkOrderStatus.SUBMITTED,
      }));

      // Create schedule
      const schedule = await this.scheduleRepo.save(this.scheduleRepo.create({
        organization_id: organizationId,
        technician_id: options.technicianId,
        date: currentDate,
        type: ScheduleType.RECURRING,
        recurrence: options.recurrence,
        shifts: [{
          id: crypto.randomUUID(),
          start_time: options.workOrderTemplate.scheduled_start?.toTimeString().slice(0, 5) || '08:00',
          end_time: options.workOrderTemplate.scheduled_end?.toTimeString().slice(0, 5) || '10:00',
          work_order_id: workOrder.id,
          status: 'scheduled',
        }],
        status: ScheduleStatus.DRAFT,
      }));

      schedules.push(schedule);
      occurrence++;
      currentDate = this.getNextDate(currentDate, options.recurrence);
    }

    return schedules;
  }

  private matchesRecurrence(date: Date, recurrence: Schedule['recurrence']): boolean {
    if (!recurrence) return true;

    switch (recurrence.frequency) {
      case 'daily':
        return true;
      case 'weekly':
        return recurrence.days_of_week?.includes(date.getDay()) ?? true;
      case 'monthly':
        return recurrence.day_of_month === date.getDate();
      case 'yearly':
        return recurrence.month_of_year === date.getMonth() + 1 && recurrence.day_of_month === date.getDate();
      default:
        return true;
    }
  }

  private getNextDate(date: Date, recurrence: Schedule['recurrence']): Date {
    const next = new Date(date);
    switch (recurrence.frequency) {
      case 'daily':
        next.setDate(next.getDate() + (recurrence.interval || 1));
        break;
      case 'weekly':
        next.setDate(next.getDate() + 7 * (recurrence.interval || 1));
        break;
      case 'monthly':
        next.setMonth(next.getMonth() + (recurrence.interval || 1));
        break;
      case 'yearly':
        next.setFullYear(next.getFullYear() + (recurrence.interval || 1));
        break;
    }
    return next;
  }

  // ==================== Schedule Conflicts ====================

  async detectConflicts(organizationId: string, date: Date): Promise<Array<{
    technicianId: string;
    technicianName: string;
    conflicts: Array<{
      shift1: { start: Date; end: Date; workOrderId: string };
      shift2: { start: Date; end: Date; workOrderId: string };
      overlapMinutes: number;
    }>;
  }>> {
    const schedules = await this.scheduleRepo.find({
      where: { organization_id: organizationId, date, status: In([ScheduleStatus.PUBLISHED, ScheduleStatus.IN_PROGRESS]) },
      relations: ['technician', 'technician.user'],
    });

    const conflicts: Array<any> = [];

    for (const schedule of schedules) {
      const techConflicts: Array<any> = [];

      for (let i = 0; i < schedule.shifts.length; i++) {
        for (let j = i + 1; j < schedule.shifts.length; j++) {
          const shift1 = schedule.shifts[i];
          const shift2 = schedule.shifts[j];

          const start1 = new Date(`${date.toISOString().split('T')[0]}T${shift1.start_time}`);
          const end1 = new Date(`${date.toISOString().split('T')[0]}T${shift1.end_time}`);
          const start2 = new Date(`${date.toISOString().split('T')[0]}T${shift2.start_time}`);
          const end2 = new Date(`${date.toISOString().split('T')[0]}T${shift2.end_time}`);

          if (start1 < end2 && start2 < end1) {
            const overlapStart = start1 > start2 ? start1 : start2;
            const overlapEnd = end1 < end2 ? end1 : end2;
            const overlapMinutes = (overlapEnd.getTime() - overlapStart.getTime()) / (1000 * 60);

            techConflicts.push({
              shift1: { start: start1, end: end1, workOrderId: shift1.work_order_id },
              shift2: { start: start2, end: end2, workOrderId: shift2.work_order_id },
              overlapMinutes,
            });
          }
        }
      }

      if (techConflicts.length > 0) {
        conflicts.push({
          technicianId: schedule.technician_id,
          technicianName: schedule.technician?.user
            ? `${schedule.technician.user.first_name} ${schedule.technician.user.last_name}`.trim()
            : 'Unknown',
          conflicts: techConflicts,
        });
      }
    }

    return conflicts;
  }
}
