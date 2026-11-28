import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Dispatch } from '../entities/dispatch.entity';
import { WorkOrder } from '../entities/work-order.entity';
import { WorkOrderTask, WorkOrderTaskStatus } from '../entities/work-order-task.entity';
import { Technician } from '../entities/technician.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { WorkOrderStatus } from '../entities/work-order.entity';
import { DispatchStatus, DispatchPriority } from '../entities/dispatch.entity';
import { TechnicianStatus } from '../entities/technician.entity';

export interface DispatchOptions {
  workOrderId: string;
  technicianId?: string;
  priority?: DispatchPriority;
  scheduledAt?: Date;
  autoAssign?: boolean;
  route?: Dispatch['route'];
  assignmentCriteria?: {
    preferSkills?: boolean;
    preferLocation?: boolean;
    preferAvailability?: boolean;
    maxTravelTimeMinutes?: number;
  };
}

export interface ReassignOptions {
  dispatchId: string;
  newTechnicianId: string;
  reason: string;
  notifyOldTechnician?: boolean;
  notifyNewTechnician?: boolean;
}

export interface RouteOptimizationOptions {
  dispatchIds: string[];
  optimizeFor?: 'distance' | 'time' | 'balanced';
  constraints?: {
    maxRouteTimeMinutes?: number;
    maxStops?: number;
    vehicleCapacity?: number;
    timeWindows?: boolean;
  };
}

export interface RouteOptimizationResult {
  routes: Array<{
    technicianId: string;
    stops: Array<{
      dispatchId: string;
      workOrderId: string;
      sequence: number;
      estimatedArrival: Date;
      estimatedDeparture: Date;
      travelTimeFromPrevious: number;
      distanceFromPreviousKm: number;
    }>;
    totalDistanceKm: number;
    totalTimeMinutes: number;
    startLocation: { latitude: number; longitude: number };
    endLocation: { latitude: number; longitude: number };
  }>;
  unassigned: Array<{ dispatchId: string; reason: string }>;
}

@Injectable()
export class DispatchService {
  private readonly logger = new Logger(DispatchService.name);

  constructor(
    @InjectRepository(Dispatch)
    private readonly dispatchRepo: Repository<Dispatch>,
    @InjectRepository(WorkOrder)
    private readonly workOrderRepo: Repository<WorkOrder>,
    @InjectRepository(WorkOrderTask)
    private readonly workOrderTaskRepo: Repository<WorkOrderTask>,
    @InjectRepository(Technician)
    private readonly technicianRepo: Repository<Technician>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getDispatches(
    organizationId: string,
    filters: {
      status?: DispatchStatus[];
      priority?: DispatchPriority[];
      technician_id?: string;
      work_order_id?: string;
      scheduled_after?: Date;
      scheduled_before?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: Dispatch[]; total: number }> {
    const page = Math.max(1, Math.floor(Number(filters.page) || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(filters.limit) || 20)));
    const query = this.dispatchRepo
      .createQueryBuilder('dispatch')
      .leftJoinAndSelect('dispatch.work_order', 'workOrder')
      .leftJoinAndSelect('dispatch.technician', 'technician')
      .where('dispatch.organization_id = :organizationId', { organizationId });

    if (filters.status?.length) query.andWhere('dispatch.status IN (:...status)', { status: filters.status });
    if (filters.priority?.length) query.andWhere('dispatch.priority IN (:...priority)', { priority: filters.priority });
    if (filters.technician_id) query.andWhere('dispatch.technician_id = :technicianId', { technicianId: filters.technician_id });
    if (filters.work_order_id) query.andWhere('dispatch.work_order_id = :workOrderId', { workOrderId: filters.work_order_id });
    if (filters.scheduled_after) query.andWhere('dispatch.scheduled_at >= :scheduledAfter', { scheduledAfter: filters.scheduled_after });
    if (filters.scheduled_before) query.andWhere('dispatch.scheduled_at <= :scheduledBefore', { scheduledBefore: filters.scheduled_before });

    const [items, total] = await query
      .orderBy('dispatch.scheduled_at', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total };
  }

  async updateDispatchStatus(
    organizationId: string,
    dispatchId: string,
    status: DispatchStatus,
    data?: { location?: { latitude: number; longitude: number; accuracy: number }; notes?: string },
  ): Promise<Dispatch> {
    const dispatch = await this.dispatchRepo.findOne({
      where: { id: dispatchId, organization_id: organizationId },
      relations: ['work_order', 'technician'],
    });
    if (!dispatch) throw new NotFoundException('Dispatch not found');
    if (dispatch.status === status) return dispatch;
    const oldStatus = dispatch.status;

    const allowedTransitions: Partial<Record<DispatchStatus, DispatchStatus[]>> = {
      [DispatchStatus.PENDING]: [DispatchStatus.ASSIGNED, DispatchStatus.CANCELLED, DispatchStatus.FAILED],
      [DispatchStatus.ASSIGNED]: [DispatchStatus.ACKNOWLEDGED, DispatchStatus.EN_ROUTE, DispatchStatus.CANCELLED, DispatchStatus.FAILED, DispatchStatus.REASSIGNED],
      [DispatchStatus.ACKNOWLEDGED]: [DispatchStatus.EN_ROUTE, DispatchStatus.CANCELLED, DispatchStatus.FAILED, DispatchStatus.REASSIGNED],
      [DispatchStatus.EN_ROUTE]: [DispatchStatus.ON_SITE, DispatchStatus.CANCELLED, DispatchStatus.FAILED, DispatchStatus.REASSIGNED],
      [DispatchStatus.ON_SITE]: [DispatchStatus.IN_PROGRESS, DispatchStatus.COMPLETED, DispatchStatus.CANCELLED, DispatchStatus.FAILED],
      [DispatchStatus.IN_PROGRESS]: [DispatchStatus.COMPLETED, DispatchStatus.CANCELLED, DispatchStatus.FAILED],
      [DispatchStatus.REASSIGNED]: [DispatchStatus.ASSIGNED, DispatchStatus.ACKNOWLEDGED, DispatchStatus.CANCELLED],
    };
    if (!allowedTransitions[dispatch.status]?.includes(status)) {
      throw new BadRequestException(`Cannot change dispatch from ${dispatch.status} to ${status}`);
    }

    const now = new Date();
    dispatch.status = status;
    if (status === DispatchStatus.ACKNOWLEDGED) dispatch.acknowledged_at = now;
    if (status === DispatchStatus.EN_ROUTE) dispatch.en_route_at = now;
    if (status === DispatchStatus.ON_SITE) dispatch.on_site_at = now;
    if (status === DispatchStatus.IN_PROGRESS) dispatch.started_at = now;
    if (status === DispatchStatus.COMPLETED) dispatch.completed_at = now;
    if (status === DispatchStatus.CANCELLED) {
      dispatch.cancelled_at = now;
      dispatch.cancellation_reason = data?.notes || dispatch.cancellation_reason;
    }
    if (data?.location) {
      dispatch.tracking = {
        ...dispatch.tracking,
        current_location: { ...data.location, timestamp: now },
        history: [
          ...(dispatch.tracking?.history || []),
          { latitude: data.location.latitude, longitude: data.location.longitude, timestamp: now },
        ].slice(-100),
      };
    }
    dispatch.metadata = {
      ...dispatch.metadata,
      lastStatusNote: data?.notes,
      lastStatusAt: now.toISOString(),
    };

    if (dispatch.work_order) {
      if ([DispatchStatus.EN_ROUTE, DispatchStatus.ON_SITE, DispatchStatus.IN_PROGRESS].includes(status)) {
        dispatch.work_order.status = WorkOrderStatus.IN_PROGRESS;
        dispatch.work_order.actual_start ||= now;
      } else if (status === DispatchStatus.COMPLETED) {
        dispatch.work_order.status = WorkOrderStatus.COMPLETED;
        dispatch.work_order.actual_end = now;
        if (data?.notes) dispatch.work_order.completion_notes = data.notes;
      } else if (status === DispatchStatus.CANCELLED) {
        dispatch.work_order.status = WorkOrderStatus.CANCELLED;
      } else if (status === DispatchStatus.FAILED) {
        dispatch.work_order.status = WorkOrderStatus.ON_HOLD;
      } else if (status === DispatchStatus.ASSIGNED) {
        dispatch.work_order.status = WorkOrderStatus.DISPATCHED;
      }
      await this.workOrderRepo.save(dispatch.work_order);
    }

    const saved = await this.dispatchRepo.save(dispatch);
    this.eventEmitter.emit('field-service.dispatch.status-updated', { dispatch: saved, oldStatus, status });
    return saved;
  }

  async createDispatch(organizationId: string, options: DispatchOptions): Promise<Dispatch> {
    const workOrder = await this.workOrderRepo.findOne({
      where: { id: options.workOrderId, organization_id: organizationId },
    });
    if (!workOrder) throw new Error('Work order not found');

    let technicianId = options.technicianId;

    // Auto-assign if requested and no technician specified
    if (options.autoAssign && !technicianId) {
      technicianId = await this.findBestTechnician(organizationId, workOrder, options.assignmentCriteria);
      if (!technicianId) {
        throw new Error('No suitable technician found for auto-assignment');
      }
    }

    if (!technicianId) {
      throw new Error('Technician ID required for dispatch');
    }

    const technician = await this.technicianRepo.findOneBy({ id: technicianId, organization_id: organizationId });
    if (!technician) throw new Error('Technician not found');

    if (technician.status !== TechnicianStatus.ACTIVE) {
      throw new Error(`Technician ${technician.employee_id} is not active`);
    }

    // Check for existing dispatch for this work order
    const existingDispatch = await this.dispatchRepo.findOne({
      where: { work_order_id: workOrder.id, status: In([DispatchStatus.PENDING, DispatchStatus.ASSIGNED, DispatchStatus.ACKNOWLEDGED, DispatchStatus.EN_ROUTE, DispatchStatus.ON_SITE, DispatchStatus.IN_PROGRESS]) },
    });
    if (existingDispatch) {
      throw new Error('Work order already has an active dispatch');
    }

    const dispatch = this.dispatchRepo.create({
      organization_id: organizationId,
      work_order_id: workOrder.id,
      technician_id: technicianId,
      priority: options.priority || DispatchPriority.NORMAL,
      status: DispatchStatus.PENDING,
      scheduled_at: options.scheduledAt,
      route: options.route,
      tracking: {
        enabled: true,
        interval_seconds: 30,
        history: [],
      },
      checklist: workOrder.checklists?.flatMap(c => c.items.map(item => ({
        id: item.id,
        description: item.description,
        required: true,
        completed: false,
      }))) || [],
    });

    const saved = await this.dispatchRepo.save(dispatch);

    // Update work order status
    if (workOrder.status === WorkOrderStatus.SCHEDULED || workOrder.status === WorkOrderStatus.SUBMITTED) {
      workOrder.status = WorkOrderStatus.DISPATCHED;
      await this.workOrderRepo.save(workOrder);
    }

    // Update technician availability
    technician.availability = {
      ...technician.availability,
      status: 'busy',
      last_updated: new Date(),
    };
    await this.technicianRepo.save(technician);

    this.eventEmitter.emit('field-service.dispatch.created', { dispatch: saved, workOrder, technician });
    return saved;
  }

  private async findBestTechnician(
    organizationId: string,
    workOrder: WorkOrder,
    criteria?: DispatchOptions['assignmentCriteria'],
  ): Promise<string | null> {
    const technicians = await this.technicianRepo.find({
      where: { organization_id: organizationId, status: TechnicianStatus.ACTIVE },
      relations: ['skills'],
    });

    if (technicians.length === 0) return null;

    let bestTechnician: Technician | null = null;
    let bestScore = -1;

    for (const tech of technicians) {
      if (tech.availability?.status === 'offline') continue;

      let score = 0;

      // Skill match
      if (criteria?.preferSkills && workOrder.required_skills?.length) {
        const techSkills = tech.skills?.map(s => s.skill_name.toLowerCase()) || [];
        const hasSkills = workOrder.required_skills.every(reqSkill =>
          techSkills.some(ts => ts.includes(reqSkill.toLowerCase()))
        );
        if (!hasSkills) continue;
        score += 50;
      }

      // Location proximity
      if (criteria?.preferLocation && tech.address?.latitude && tech.address?.longitude && workOrder.site_latitude && workOrder.site_longitude) {
        const travelTime = this.estimateTravelTime(tech, workOrder);
        if (criteria.maxTravelTimeMinutes && travelTime > criteria.maxTravelTimeMinutes) continue;
        score += Math.max(0, 60 - travelTime);
      }

      // Availability
      if (criteria?.preferAvailability) {
        if (tech.availability?.status === 'available') score += 30;
        else if (tech.availability?.status === 'busy') score += 10;
        else continue; // offline or on_leave
      }

      // Current workload
      const activeDispatches = await this.dispatchRepo.count({
        where: {
          technician_id: tech.id,
          status: In([DispatchStatus.ASSIGNED, DispatchStatus.ACKNOWLEDGED, DispatchStatus.EN_ROUTE, DispatchStatus.ON_SITE, DispatchStatus.IN_PROGRESS]),
        }});
        if (activeDispatches >= 3) score -= 20; // Penalize overloaded technicians

      // Performance metrics
      const utilization = tech.performance_metrics?.utilization_rate || 0;
      score += (100 - utilization) / 5;

      if (score > bestScore) {
        bestScore = score;
        bestTechnician = tech;
      }
    }

    return bestTechnician?.id || null;
  }

  private estimateTravelTime(technician: Technician, workOrder: WorkOrder): number {
    if (!technician.address?.latitude || !technician.address?.longitude || !workOrder.site_latitude || !workOrder.site_longitude) {
      return 30;
    }

    const R = 6371;
    const lat1 = technician.address.latitude * Math.PI / 180;
    const lat2 = workOrder.site_latitude * Math.PI / 180;
    const dLat = (workOrder.site_latitude - technician.address.latitude) * Math.PI / 180;
    const dLon = (workOrder.site_longitude - technician.address.longitude) * Math.PI / 180;

    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    const distance = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return Math.round((distance / 40) * 60) + 10;
  }

  async reassignDispatch(organizationId: string, options: ReassignOptions): Promise<Dispatch> {
    const dispatch = await this.dispatchRepo.findOne({
      where: { id: options.dispatchId, organization_id: organizationId },
      relations: ['work_order', 'technician'],
    });
    if (!dispatch) throw new Error('Dispatch not found');

    if (![DispatchStatus.PENDING, DispatchStatus.ASSIGNED, DispatchStatus.ACKNOWLEDGED].includes(dispatch.status)) {
      throw new Error('Cannot reassign dispatch in current status');
    }

    const newTechnician = await this.technicianRepo.findOneBy({ id: options.newTechnicianId, organization_id: organizationId });
    if (!newTechnician) throw new Error('New technician not found');

    const oldTechnician = dispatch.technician;

    // Update dispatch
    dispatch.technician_id = options.newTechnicianId;
    dispatch.status = DispatchStatus.REASSIGNED;
    dispatch.metadata = {
      ...dispatch.metadata,
      reassignment_history: [
        ...(dispatch.metadata?.reassignment_history || []),
        {
          from_technician_id: oldTechnician.id,
          to_technician_id: newTechnician.id,
          reason: options.reason,
          timestamp: new Date(),
        },
      ],
    };

    const saved = await this.dispatchRepo.save(dispatch);

    // Update old technician availability
    oldTechnician.availability = {
      ...oldTechnician.availability,
      status: 'available',
      last_updated: new Date(),
    };
    await this.technicianRepo.save(oldTechnician);

    // Update new technician availability
    newTechnician.availability = {
      ...newTechnician.availability,
      status: 'busy',
      last_updated: new Date(),
    };
    await this.technicianRepo.save(newTechnician);

    // Notify technicians
    if (options.notifyOldTechnician) {
      this.eventEmitter.emit('field-service.dispatch.reassigned.notify', {
        technician: oldTechnician,
        dispatch,
        reason: options.reason,
        type: 'removed',
      });
    }

    if (options.notifyNewTechnician) {
      this.eventEmitter.emit('field-service.dispatch.reassigned.notify', {
        technician: newTechnician,
        dispatch,
        reason: options.reason,
        type: 'assigned',
      });
    }

    this.eventEmitter.emit('field-service.dispatch.reassigned', { dispatch: saved, oldTechnician, newTechnician, reason: options.reason });
    return saved;
  }

  async optimizeRoutes(organizationId: string, options: RouteOptimizationOptions): Promise<RouteOptimizationResult> {
    const dispatches = await this.dispatchRepo.find({
      where: { id: In(options.dispatchIds), organization_id: organizationId },
      relations: ['work_order', 'technician'],
    });

    if (dispatches.length === 0) {
      return { routes: [], unassigned: [] };
    }

    // Group by technician
    const byTechnician = new Map<string, typeof dispatches>();
    for (const d of dispatches) {
      if (!byTechnician.has(d.technician_id)) {
        byTechnician.set(d.technician_id, []);
      }
      byTechnician.get(d.technician_id)!.push(d);
    }

    const routes: RouteOptimizationResult['routes'] = [];
    const unassigned: RouteOptimizationResult['unassigned'] = [];

    for (const [technicianId, techDispatches] of byTechnician) {
      const technician = techDispatches[0].technician;
      if (!technician || !technician.address?.latitude) {
        for (const d of techDispatches) {
          unassigned.push({ dispatchId: d.id, reason: 'Technician location not available' });
        }
        continue;
      }

      // Sort by priority and scheduled time
      techDispatches.sort((a, b) => {
        const priorityOrder = { emergency: 5, urgent: 4, high: 3, normal: 2, low: 1 };
        const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
        if (priorityDiff !== 0) return priorityDiff;
        return (a.scheduled_at?.getTime() || 0) - (b.scheduled_at?.getTime() || 0);
      });

      // Simple route optimization - nearest neighbor
      const stops: RouteOptimizationResult['routes'][0]['stops'] = [];
      let currentLocation = {
        latitude: technician.address.latitude,
        longitude: technician.address.longitude,
      };
      let totalDistance = 0;
      let totalTime = 0;

      for (let i = 0; i < techDispatches.length; i++) {
        const dispatch = techDispatches[i];
        const workOrder = dispatch.work_order;

        if (!workOrder.site_latitude || !workOrder.site_longitude) {
          unassigned.push({ dispatchId: dispatch.id, reason: 'Work order location not available' });
          continue;
        }

        const distance = this.calculateDistance(currentLocation, {
          latitude: workOrder.site_latitude,
          longitude: workOrder.site_longitude,
        });
        const travelTime = Math.round((distance / 40) * 60) + 5; // 5 min buffer

        const estimatedArrival = new Date(Date.now() + totalTime * 60 * 1000 + travelTime * 60 * 1000);
        const estimatedDeparture = new Date(estimatedArrival.getTime() + (dispatch.work_order.estimated_duration_hours || 1) * 60 * 60 * 1000);

        stops.push({
          dispatchId: dispatch.id,
          workOrderId: workOrder.id,
          sequence: i + 1,
          estimatedArrival,
          estimatedDeparture,
          travelTimeFromPrevious: travelTime,
          distanceFromPreviousKm: distance,
        });

        currentLocation = { latitude: workOrder.site_latitude, longitude: workOrder.site_longitude };
        totalDistance += distance;
        totalTime += travelTime + (dispatch.work_order.estimated_duration_hours || 1) * 60;

        // Check constraints
        if (options.constraints?.maxRouteTimeMinutes && totalTime > options.constraints.maxRouteTimeMinutes) {
          // Move remaining to unassigned
          for (let j = i + 1; j < techDispatches.length; j++) {
            unassigned.push({ dispatchId: techDispatches[j].id, reason: 'Exceeds max route time' });
          }
          break;
        }
        if (options.constraints?.maxStops && stops.length >= options.constraints.maxStops) {
          for (let j = i + 1; j < techDispatches.length; j++) {
            unassigned.push({ dispatchId: techDispatches[j].id, reason: 'Exceeds max stops' });
          }
          break;
        }
      }

      routes.push({
        technicianId,
        stops,
        totalDistanceKm: Math.round(totalDistance * 100) / 100,
        totalTimeMinutes: totalTime,
        startLocation: { latitude: technician.address.latitude, longitude: technician.address.longitude },
        endLocation: stops.length > 0 ? currentLocation : { latitude: technician.address.latitude, longitude: technician.address.longitude },
      });
    }

    return { routes, unassigned };
  }

  private calculateDistance(
    loc1: { latitude: number; longitude: number },
    loc2: { latitude: number; longitude: number },
  ): number {
    const R = 6371;
    const lat1 = loc1.latitude * Math.PI / 180;
    const lat2 = loc2.latitude * Math.PI / 180;
    const dLat = (loc2.latitude - loc1.latitude) * Math.PI / 180;
    const dLon = (loc2.longitude - loc1.longitude) * Math.PI / 180;

    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  async updateDispatchLocation(
    organizationId: string,
    dispatchId: string,
    location: { latitude: number; longitude: number; accuracy: number; speed_kmh?: number; heading?: number },
  ): Promise<Dispatch> {
    const dispatch = await this.dispatchRepo.findOneBy({ id: dispatchId, organization_id: organizationId });
    if (!dispatch) throw new Error('Dispatch not found');

    const now = new Date();
    dispatch.tracking = {
      ...dispatch.tracking,
      current_location: {
        ...location,
        timestamp: now,
      },
      history: [
        ...(dispatch.tracking?.history || []),
        { latitude: location.latitude, longitude: location.longitude, timestamp: now, speed_kmh: location.speed_kmh },
      ].slice(-100), // Keep last 100 locations
    };

    // Update status based on location
    if (dispatch.work_order?.site_latitude && dispatch.work_order?.site_longitude) {
      const distance = this.calculateDistance(location, {
        latitude: dispatch.work_order.site_latitude,
        longitude: dispatch.work_order.site_longitude,
      });

      if (distance < 0.1 && dispatch.status === DispatchStatus.EN_ROUTE) { // Within 100m
        dispatch.status = DispatchStatus.ON_SITE;
        dispatch.on_site_at = now;
      }
    }

    return this.dispatchRepo.save(dispatch);
  }

  async completeDispatch(organizationId: string, dispatchId: string, data: {
    completion_notes?: string;
    parts_used?: Dispatch['parts_used'];
    time_entries?: Dispatch['time_entries'];
    forms?: Dispatch['forms'];
  }): Promise<Dispatch> {
    const dispatch = await this.dispatchRepo.findOne({
      where: { id: dispatchId, organization_id: organizationId },
      relations: ['work_order', 'technician'],
    });
    if (!dispatch) throw new Error('Dispatch not found');

    if (dispatch.status !== DispatchStatus.IN_PROGRESS && dispatch.status !== DispatchStatus.ON_SITE) {
      throw new Error('Dispatch must be in progress or on site to complete');
    }

    const now = new Date();
    dispatch.status = DispatchStatus.COMPLETED;
    dispatch.completed_at = now;

    if (data.completion_notes) {
      dispatch.work_order.completion_notes = data.completion_notes;
    }
    if (data.parts_used) dispatch.parts_used = data.parts_used;
    if (data.time_entries) dispatch.time_entries = data.time_entries;
    if (data.forms) dispatch.forms = data.forms;

    // Calculate totals
    dispatch.total_travel_time_minutes = dispatch.time_entries?.filter(t => t.type === 'travel').reduce((sum, t) => sum + t.duration_minutes, 0) || 0;
    dispatch.total_work_time_minutes = dispatch.time_entries?.filter(t => t.type === 'work').reduce((sum, t) => sum + t.duration_minutes, 0) || 0;
    dispatch.total_break_time_minutes = dispatch.time_entries?.filter(t => t.type === 'break').reduce((sum, t) => sum + t.duration_minutes, 0) || 0;
    dispatch.total_cost = dispatch.parts_used?.reduce((sum, p) => sum + p.total_cost, 0) || 0;

    // Update work order
    const workOrder = dispatch.work_order;
    workOrder.status = WorkOrderStatus.COMPLETED;
    workOrder.actual_end = now;
    workOrder.completion_notes = data.completion_notes;
    if (workOrder.actual_start) {
      workOrder.actual_duration_hours = (now.getTime() - workOrder.actual_start.getTime()) / (1000 * 60 * 60);
    }
    await this.workOrderRepo.save(workOrder);

    // Update technician availability
    const technician = dispatch.technician;
    technician.availability = {
      ...technician.availability,
      status: 'available',
      last_updated: now,
    };
    await this.technicianRepo.save(technician);

    const saved = await this.dispatchRepo.save(dispatch);
    this.eventEmitter.emit('field-service.dispatch.completed', { dispatch: saved });
    return saved;
  }

  async getDispatchAnalytics(organizationId: string, dateRange?: { start: Date; end: Date }): Promise<{
    total_dispatches: number;
    by_status: Record<DispatchStatus, number>;
    by_priority: Record<DispatchPriority, number>;
    avg_response_time_minutes: number;
    avg_completion_time_minutes: number;
    first_time_fix_rate: number;
    on_time_arrival_rate: number;
    technician_utilization: Record<string, { dispatches: number; hours: number; utilization: number }>;
  }> {
    const query = this.dispatchRepo.createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId });

    if (dateRange) {
      query.andWhere('d.scheduled_at BETWEEN :start AND :end', dateRange);
    }

    const dispatches = await query.getMany();

    const byStatus: Record<DispatchStatus, number> = {} as any;
    const byPriority: Record<DispatchPriority, number> = {} as any;
    let totalResponseTime = 0;
    let responseCount = 0;
    let totalCompletionTime = 0;
    let completionCount = 0;
    let firstTimeFix = 0;
    let completedCount = 0;
    let onTimeArrival = 0;
    let onTimeTotal = 0;

    const techUtilization: Record<string, { dispatches: number; hours: number; utilization: number }> = {};

    for (const d of dispatches) {
      byStatus[d.status] = (byStatus[d.status] || 0) + 1;
      byPriority[d.priority] = (byPriority[d.priority] || 0) + 1;

      if (d.acknowledged_at && d.on_site_at) {
        totalResponseTime += (d.on_site_at.getTime() - d.acknowledged_at.getTime()) / (1000 * 60);
        responseCount++;
      }

      if (d.started_at && d.completed_at) {
        totalCompletionTime += (d.completed_at.getTime() - d.started_at.getTime()) / (1000 * 60);
        completionCount++;
      }

      if (d.status === DispatchStatus.COMPLETED) {
        completedCount++;
        // Check first time fix (no rework tasks)
        const workOrder = await this.workOrderRepo.findOneBy({ id: d.work_order_id });
        if (workOrder) {
          const tasks = await this.workOrderTaskRepo.findBy({ work_order_id: workOrder.id });
          const failedTasks = tasks.filter(t => t.status === WorkOrderTaskStatus.FAILED).length;
          if (failedTasks === 0) firstTimeFix++;
        }

        // On-time arrival
        if (d.scheduled_at && d.on_site_at && d.on_site_at <= d.scheduled_at) {
          onTimeArrival++;
        }
        onTimeTotal++;
      }

      // Technician utilization
      const techId = d.technician_id;
      if (!techUtilization[techId]) {
        techUtilization[techId] = { dispatches: 0, hours: 0, utilization: 0 };
      }
      techUtilization[techId].dispatches++;
      if (d.started_at && d.completed_at) {
        techUtilization[techId].hours += (d.completed_at.getTime() - d.started_at.getTime()) / (1000 * 60 * 60);
      }
    }

    // Calculate utilization percentages
    for (const techId of Object.keys(techUtilization)) {
      const tech = await this.technicianRepo.findOneBy({ id: techId });
      if (tech && tech.working_hours?.max_hours_per_day) {
        const daysInPeriod = dateRange ? Math.ceil((dateRange.end.getTime() - dateRange.start.getTime()) / (1000 * 60 * 60 * 24)) : 30;
        const availableHours = tech.working_hours.max_hours_per_day * daysInPeriod * 0.8; // 80% efficiency
        techUtilization[techId].utilization = availableHours > 0 ? (techUtilization[techId].hours / availableHours) * 100 : 0;
      }
    }

    return {
      total_dispatches: dispatches.length,
      by_status: byStatus,
      by_priority: byPriority,
      avg_response_time_minutes: responseCount > 0 ? Math.round(totalResponseTime / responseCount) : 0,
      avg_completion_time_minutes: completionCount > 0 ? Math.round(totalCompletionTime / completionCount) : 0,
      first_time_fix_rate: completedCount > 0 ? Math.round((firstTimeFix / completedCount) * 100) : 0,
      on_time_arrival_rate: onTimeTotal > 0 ? Math.round((onTimeArrival / onTimeTotal) * 100) : 0,
      technician_utilization: techUtilization,
    };
  }
}
