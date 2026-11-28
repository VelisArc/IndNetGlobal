import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { WorkOrder } from '../entities/work-order.entity';
import { WorkOrderTask } from '../entities/work-order-task.entity';
import { Technician } from '../entities/technician.entity';
import { Schedule } from '../entities/schedule.entity';
import { Dispatch } from '../entities/dispatch.entity';
import { ServiceContract } from '../entities/service-contract.entity';
import { Sla } from '../entities/sla.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { WorkOrderStatus, WorkOrderPriority, WorkOrderType } from '../entities/work-order.entity';
import { WorkOrderTaskStatus, WorkOrderTaskType } from '../entities/work-order-task.entity';
import { TechnicianStatus, TechnicianEmploymentType } from '../entities/technician.entity';
import { ScheduleStatus, ScheduleType } from '../entities/schedule.entity';
import { DispatchStatus, DispatchPriority } from '../entities/dispatch.entity';
import { ServiceContractStatus, ServiceContractType, BillingFrequency } from '../entities/service-contract.entity';
import { SlaStatus, SlaTier } from '../entities/sla.entity';

export interface WorkOrderFilters {
  status?: WorkOrderStatus[];
  priority?: WorkOrderPriority[];
  type?: WorkOrderType[];
  customer_id?: string;
  site_id?: string;
  technician_id?: string;
  scheduled_after?: Date;
  scheduled_before?: Date;
  page?: number;
  limit?: number;
}

export interface TechnicianFilters {
  status?: TechnicianStatus[];
  employment_type?: TechnicianEmploymentType[];
  department?: string;
  team?: string;
  skill_name?: string;
  page?: number;
  limit?: number;
}

export interface DispatchFilters {
  status?: DispatchStatus[];
  priority?: DispatchPriority[];
  technician_id?: string;
  work_order_id?: string;
  scheduled_after?: Date;
  scheduled_before?: Date;
  page?: number;
  limit?: number;
}

@Injectable()
export class FieldServiceService {
  private readonly logger = new Logger(FieldServiceService.name);

  constructor(
    @InjectRepository(WorkOrder)
    private readonly workOrderRepo: Repository<WorkOrder>,
    @InjectRepository(WorkOrderTask)
    private readonly workOrderTaskRepo: Repository<WorkOrderTask>,
    @InjectRepository(Technician)
    private readonly technicianRepo: Repository<Technician>,
    @InjectRepository(Schedule)
    private readonly scheduleRepo: Repository<Schedule>,
    @InjectRepository(Dispatch)
    private readonly dispatchRepo: Repository<Dispatch>,
    @InjectRepository(ServiceContract)
    private readonly contractRepo: Repository<ServiceContract>,
    @InjectRepository(Sla)
    private readonly slaRepo: Repository<Sla>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== Work Order Management ====================

  async createWorkOrder(
    organizationId: string,
    data: {
      work_order_number?: string;
      title: string;
      description?: string;
      type?: WorkOrderType;
      priority?: WorkOrderPriority;
      customer_id?: string;
      customer_name?: string;
      site_id?: string;
      site_name?: string;
      site_address?: string;
      site_latitude?: number;
      site_longitude?: number;
      contact_name?: string;
      contact_phone?: string;
      contact_email?: string;
      requested_by?: string;
      assigned_technician_id?: string;
      assigned_team_id?: string;
      supervisor_id?: string;
      service_contract_id?: string;
      sla_id?: string;
      scheduled_start?: Date;
      scheduled_end?: Date;
      estimated_duration_hours?: number;
      estimated_cost?: number;
      currency?: string;
      required_skills?: string[];
      required_parts?: WorkOrder['required_parts'];
      required_tools?: WorkOrder['required_tools'];
      safety_requirements?: WorkOrder['safety_requirements'];
      checklists?: WorkOrder['checklists'];
      custom_fields?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<WorkOrder> {
    const org = await this.orgRepo.findOneBy({ id: organizationId });
    if (!org) throw new Error('Organization not found');

    // Generate work order number if not provided
    let workOrderNumber = data.work_order_number;
    if (!workOrderNumber) {
      const count = await this.workOrderRepo.count({ where: { organization_id: organizationId } });
      workOrderNumber = `WO-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;
    }

    const existing = await this.workOrderRepo.findOne({
      where: { organization_id: organizationId, work_order_number: workOrderNumber },
    });
    if (existing) throw new Error(`Work order number '${workOrderNumber}' already exists`);

    // Validate references
    if (data.assigned_technician_id) {
      const tech = await this.technicianRepo.findOneBy({ id: data.assigned_technician_id, organization_id: organizationId });
      if (!tech) throw new Error('Assigned technician not found');
    }

    if (data.service_contract_id) {
      const contract = await this.contractRepo.findOneBy({ id: data.service_contract_id, organization_id: organizationId });
      if (!contract) throw new Error('Service contract not found');
    }

    if (data.sla_id) {
      const sla = await this.slaRepo.findOneBy({ id: data.sla_id, organization_id: organizationId });
      if (!sla) throw new Error('SLA not found');
    }

    const workOrder = this.workOrderRepo.create({
      organization_id: organizationId,
      work_order_number: workOrderNumber,
      title: data.title,
      description: data.description,
      type: data.type || WorkOrderType.MAINTENANCE,
      priority: data.priority || WorkOrderPriority.MEDIUM,
      status: WorkOrderStatus.DRAFT,
      customer_id: data.customer_id,
      customer_name: data.customer_name,
      site_id: data.site_id,
      site_name: data.site_name,
      site_address: data.site_address,
      site_latitude: data.site_latitude,
      site_longitude: data.site_longitude,
      contact_name: data.contact_name,
      contact_phone: data.contact_phone,
      contact_email: data.contact_email,
      requested_by: data.requested_by,
      assigned_technician_id: data.assigned_technician_id,
      assigned_team_id: data.assigned_team_id,
      supervisor_id: data.supervisor_id,
      service_contract_id: data.service_contract_id,
      sla_id: data.sla_id,
      scheduled_start: data.scheduled_start,
      scheduled_end: data.scheduled_end,
      estimated_duration_hours: data.estimated_duration_hours,
      estimated_cost: data.estimated_cost,
      currency: data.currency || 'USD',
      required_skills: data.required_skills,
      required_parts: data.required_parts,
      required_tools: data.required_tools,
      safety_requirements: data.safety_requirements,
      checklists: data.checklists,
      custom_fields: data.custom_fields,
      metadata: data.metadata,
    });

    const saved = await this.workOrderRepo.save(workOrder);
    this.eventEmitter.emit('field-service.work-order.created', { workOrder: saved });
    return saved;
  }

  async getWorkOrders(organizationId: string, filters: WorkOrderFilters = {}): Promise<{ items: WorkOrder[]; total: number }> {
    const { status, priority, type, customer_id, site_id, technician_id, scheduled_after, scheduled_before, page = 1, limit = 20 } = filters;
    const qb = this.workOrderRepo.createQueryBuilder('wo')
      .where('wo.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('wo.assigned_technician', 'technician')
      .leftJoinAndSelect('wo.supervisor', 'supervisor');

    if (status?.length) qb.andWhere('wo.status IN (:...status)', { status });
    if (priority?.length) qb.andWhere('wo.priority IN (:...priority)', { priority });
    if (type?.length) qb.andWhere('wo.type IN (:...type)', { type });
    if (customer_id) qb.andWhere('wo.customer_id = :customer_id', { customer_id });
    if (site_id) qb.andWhere('wo.site_id = :site_id', { site_id });
    if (technician_id) qb.andWhere('wo.assigned_technician_id = :technician_id', { technician_id });
    if (scheduled_after) qb.andWhere('wo.scheduled_start >= :scheduled_after', { scheduled_after });
    if (scheduled_before) qb.andWhere('wo.scheduled_start <= :scheduled_before', { scheduled_before });

    qb.orderBy('wo.scheduled_start', 'ASC')
      .addOrderBy('wo.priority', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getWorkOrderById(organizationId: string, workOrderId: string): Promise<WorkOrder | null> {
    return this.workOrderRepo.findOne({
      where: { id: workOrderId, organization_id: organizationId },
      relations: ['assigned_technician', 'supervisor', 'tasks', 'dispatches'],
    });
  }

  async updateWorkOrder(
    organizationId: string,
    workOrderId: string,
    data: Partial<Pick<WorkOrder,
      'title' | 'description' | 'type' | 'priority' | 'status' | 'customer_name' | 'site_name' |
      'site_address' | 'contact_name' | 'contact_phone' | 'contact_email' | 'assigned_technician_id' |
      'assigned_team_id' | 'supervisor_id' | 'scheduled_start' | 'scheduled_end' |
      'estimated_duration_hours' | 'estimated_cost' | 'required_skills' | 'required_parts' |
      'required_tools' | 'safety_requirements' | 'checklists' | 'custom_fields' | 'metadata'
    >>,
  ): Promise<WorkOrder> {
    const workOrder = await this.getWorkOrderById(organizationId, workOrderId);
    if (!workOrder) throw new Error('Work order not found');

    // Handle status transitions
    if (data.status && data.status !== workOrder.status) {
      await this.handleStatusTransition(workOrder, data.status);
    }

    Object.assign(workOrder, data);
    const saved = await this.workOrderRepo.save(workOrder);
    this.eventEmitter.emit('field-service.work-order.updated', { workOrder: saved });
    return saved;
  }

  private async handleStatusTransition(workOrder: WorkOrder, newStatus: WorkOrderStatus): Promise<void> {
    const validTransitions: Record<WorkOrderStatus, WorkOrderStatus[]> = {
      [WorkOrderStatus.DRAFT]: [WorkOrderStatus.SUBMITTED, WorkOrderStatus.CANCELLED],
      [WorkOrderStatus.SUBMITTED]: [WorkOrderStatus.SCHEDULED, WorkOrderStatus.CANCELLED],
      [WorkOrderStatus.SCHEDULED]: [WorkOrderStatus.DISPATCHED, WorkOrderStatus.CANCELLED, WorkOrderStatus.SUBMITTED],
      [WorkOrderStatus.DISPATCHED]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED, WorkOrderStatus.ON_HOLD],
      [WorkOrderStatus.IN_PROGRESS]: [WorkOrderStatus.COMPLETED, WorkOrderStatus.ON_HOLD, WorkOrderStatus.CANCELLED],
      [WorkOrderStatus.ON_HOLD]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED, WorkOrderStatus.COMPLETED],
      [WorkOrderStatus.COMPLETED]: [WorkOrderStatus.CLOSED],
      [WorkOrderStatus.CANCELLED]: [],
      [WorkOrderStatus.CLOSED]: [],
    };

    const allowed = validTransitions[workOrder.status] || [];
    if (!allowed.includes(newStatus)) {
      throw new Error(`Invalid status transition from ${workOrder.status} to ${newStatus}`);
    }

    // Set timestamps based on status
    const now = new Date();
    switch (newStatus) {
      case WorkOrderStatus.DISPATCHED:
        if (!workOrder.actual_start) workOrder.actual_start = now;
        break;
      case WorkOrderStatus.IN_PROGRESS:
        if (!workOrder.actual_start) workOrder.actual_start = now;
        break;
      case WorkOrderStatus.COMPLETED:
        workOrder.actual_end = now;
        if (workOrder.actual_start) {
          workOrder.actual_duration_hours = (now.getTime() - workOrder.actual_start.getTime()) / (1000 * 60 * 60);
        }
        break;
      case WorkOrderStatus.CANCELLED:
        if (!workOrder.cancellation_reason) {
          throw new Error('Cancellation reason required');
        }
        break;
    }
  }

  async deleteWorkOrder(organizationId: string, workOrderId: string): Promise<void> {
    const workOrder = await this.getWorkOrderById(organizationId, workOrderId);
    if (!workOrder) throw new Error('Work order not found');

    if (workOrder.status !== WorkOrderStatus.DRAFT && workOrder.status !== WorkOrderStatus.CANCELLED) {
      throw new Error('Can only delete draft or cancelled work orders');
    }

    await this.workOrderRepo.remove(workOrder);
    this.eventEmitter.emit('field-service.work-order.deleted', { workOrderId });
  }

  // ==================== Work Order Tasks ====================

  async addWorkOrderTask(
    organizationId: string,
    workOrderId: string,
    data: {
      title: string;
      description?: string;
      task_type?: WorkOrderTaskType;
      assigned_technician_id?: string;
      estimated_duration_minutes?: number;
      instructions?: WorkOrderTask['instructions'];
      required_parts?: WorkOrderTask['required_parts'];
    },
  ): Promise<WorkOrderTask> {
    const workOrder = await this.getWorkOrderById(organizationId, workOrderId);
    if (!workOrder) throw new Error('Work order not found');

    const maxSequence = await this.workOrderTaskRepo
      .createQueryBuilder('task')
      .where('task.work_order_id = :workOrderId', { workOrderId })
      .select('MAX(task.sequence)', 'max')
      .getRawOne();

    const task = this.workOrderTaskRepo.create({
      organization_id: organizationId,
      work_order_id: workOrderId,
      sequence: (maxSequence?.max || 0) + 1,
      title: data.title,
      description: data.description,
      task_type: data.task_type || WorkOrderTaskType.CUSTOM,
      assigned_technician_id: data.assigned_technician_id,
      estimated_duration_minutes: data.estimated_duration_minutes,
      instructions: data.instructions,
      required_parts: data.required_parts,
      status: WorkOrderTaskStatus.PENDING,
    });

    const saved = await this.workOrderTaskRepo.save(task);
    this.eventEmitter.emit('field-service.task.created', { task: saved, workOrder });
    return saved;
  }

  async updateWorkOrderTask(
    organizationId: string,
    taskId: string,
    data: Partial<Pick<WorkOrderTask,
      'title' | 'description' | 'task_type' | 'status' | 'assigned_technician_id' |
      'estimated_duration_minutes' | 'instructions' | 'required_parts' | 'readings' |
      'findings' | 'attachments' | 'custom_fields' | 'metadata' | 'notes'
    >>,
  ): Promise<WorkOrderTask> {
    const task = await this.workOrderTaskRepo.findOne({
      where: { id: taskId, organization_id: organizationId },
      relations: ['work_order'],
    });
    if (!task) throw new Error('Task not found');

    const oldStatus = task.status;
    Object.assign(task, data);

    // Handle task status transitions
    if (data.status && data.status !== oldStatus) {
      const now = new Date();
      switch (data.status) {
        case WorkOrderTaskStatus.IN_PROGRESS:
          if (!task.started_at) task.started_at = now;
          break;
        case WorkOrderTaskStatus.COMPLETED:
          task.completed_at = now;
          if (task.started_at) {
            task.actual_duration_minutes = (now.getTime() - task.started_at.getTime()) / (1000 * 60);
          }
          break;
        case WorkOrderTaskStatus.FAILED:
        case WorkOrderTaskStatus.SKIPPED:
          task.completed_at = now;
          break;
      }
    }

    const saved = await this.workOrderTaskRepo.save(task);
    this.eventEmitter.emit('field-service.task.updated', { task: saved });
    return saved;
  }

  async getWorkOrderTasks(organizationId: string, workOrderId: string): Promise<WorkOrderTask[]> {
    return this.workOrderTaskRepo.find({
      where: { work_order_id: workOrderId, organization_id: organizationId },
      order: { sequence: 'ASC' },
      relations: ['assigned_technician'],
    });
  }

  // ==================== Technician Management ====================

  async createTechnician(
    organizationId: string,
    data: {
      employee_id: string;
      user_id: string;
      title?: string;
      department?: string;
      team?: string;
      employment_type?: TechnicianEmploymentType;
      manager_id?: string;
      contact_info?: Technician['contact_info'];
      address?: Technician['address'];
      working_hours?: Technician['working_hours'];
      service_area?: Technician['service_area'];
      vehicle?: Technician['vehicle'];
      certifications?: Technician['certifications'];
      licenses?: Technician['licenses'];
      insurances?: Technician['insurances'];
      hourly_rate?: number;
      overtime_rate?: number;
      currency?: string;
      preferences?: Technician['preferences'];
      metadata?: Record<string, any>;
    },
  ): Promise<Technician> {
    const org = await this.orgRepo.findOneBy({ id: organizationId });
    if (!org) throw new Error('Organization not found');

    const user = await this.userRepo.findOneBy({ id: data.user_id, organization_id: organizationId });
    if (!user) throw new Error('User not found');

    const existing = await this.technicianRepo.findOne({
      where: { organization_id: organizationId, employee_id: data.employee_id },
    });
    if (existing) throw new Error(`Employee ID '${data.employee_id}' already exists`);

    if (data.manager_id) {
      const manager = await this.technicianRepo.findOneBy({ id: data.manager_id, organization_id: organizationId });
      if (!manager) throw new Error('Manager not found');
    }

    const technician = this.technicianRepo.create({
      organization_id: organizationId,
      employee_id: data.employee_id,
      user_id: data.user_id,
      title: data.title,
      department: data.department,
      team: data.team,
      employment_type: data.employment_type || TechnicianEmploymentType.FULL_TIME,
      manager_id: data.manager_id,
      contact_info: data.contact_info,
      address: data.address,
      working_hours: data.working_hours,
      service_area: data.service_area,
      vehicle: data.vehicle,
      certifications: data.certifications,
      licenses: data.licenses,
      insurances: data.insurances,
      hourly_rate: data.hourly_rate,
      overtime_rate: data.overtime_rate,
      currency: data.currency || 'USD',
      performance_metrics: {
        jobs_completed: 0,
        avg_completion_time_minutes: 0,
        first_time_fix_rate: 0,
        customer_satisfaction_score: 0,
        safety_incidents: 0,
        on_time_arrival_rate: 0,
        utilization_rate: 0,
      },
      availability: {
        status: 'available',
        last_updated: new Date(),
      },
      preferences: data.preferences,
      metadata: data.metadata,
    });

    const saved = await this.technicianRepo.save(technician);
    this.eventEmitter.emit('field-service.technician.created', { technician: saved });
    return saved;
  }

  async getTechnicians(organizationId: string, filters: TechnicianFilters = {}): Promise<{ items: Technician[]; total: number }> {
    const { status, employment_type, department, team, skill_name, page = 1, limit = 20 } = filters;
    const qb = this.technicianRepo.createQueryBuilder('tech')
      .where('tech.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('tech.user', 'user')
      .leftJoinAndSelect('tech.skills', 'skills');

    if (status?.length) qb.andWhere('tech.status IN (:...status)', { status });
    if (employment_type?.length) qb.andWhere('tech.employment_type IN (:...employment_type)', { employment_type });
    if (department) qb.andWhere('tech.department = :department', { department });
    if (team) qb.andWhere('tech.team = :team', { team });
    if (skill_name) {
      qb.andWhere('skills.skill_name = :skill_name', { skill_name });
    }

    qb.orderBy('tech.employee_id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getTechnicianById(organizationId: string, technicianId: string): Promise<Technician | null> {
    return this.technicianRepo.findOne({
      where: { id: technicianId, organization_id: organizationId },
      relations: ['user', 'skills', 'manager', 'direct_reports'],
    });
  }

  async updateTechnician(
    organizationId: string,
    technicianId: string,
    data: Partial<Pick<Technician,
      'title' | 'department' | 'team' | 'employment_type' | 'manager_id' |
      'contact_info' | 'address' | 'working_hours' | 'service_area' | 'vehicle' |
      'certifications' | 'licenses' | 'insurances' | 'hourly_rate' | 'overtime_rate' |
      'currency' | 'preferences' | 'metadata' | 'status'
    >>,
  ): Promise<Technician> {
    const technician = await this.getTechnicianById(organizationId, technicianId);
    if (!technician) throw new Error('Technician not found');

    Object.assign(technician, data);
    const saved = await this.technicianRepo.save(technician);
    this.eventEmitter.emit('field-service.technician.updated', { technician: saved });
    return saved;
  }

  async updateTechnicianAvailability(
    organizationId: string,
    technicianId: string,
    availability: Partial<Technician['availability']>,
  ): Promise<Technician> {
    const technician = await this.getTechnicianById(organizationId, technicianId);
    if (!technician) throw new Error('Technician not found');

    technician.availability = {
      ...technician.availability,
      ...availability,
      last_updated: new Date(),
    };

    const saved = await this.technicianRepo.save(technician);
    this.eventEmitter.emit('field-service.technician.availability_updated', { technician: saved });
    return saved;
  }

  async addTechnicianSkill(
    organizationId: string,
    technicianId: string,
    data: {
      skill_name: string;
      skill_description?: string;
      category?: 'electrical' | 'mechanical' | 'hvac' | 'plumbing' | 'networking' | 'software' | 'instrumentation' | 'safety' | 'customer_service' | 'management' | 'custom';
      level?: 'beginner' | 'intermediate' | 'advanced' | 'expert' | 'master';
      years_experience?: number;
      certification_authority?: string;
      certification_number?: string;
      certification_expiry?: Date;
      prerequisites?: string[];
      related_equipment?: string[];
      metadata?: Record<string, any>;
    },
  ): Promise<any> {
    const technician = await this.getTechnicianById(organizationId, technicianId);
    if (!technician) throw new Error('Technician not found');

    // This would use TechnicianSkill repository
    // Simplified for now
    this.eventEmitter.emit('field-service.technician.skill_added', { technicianId, skill: data });
    return { technicianId, skill: data };
  }

  // ==================== Scheduling ====================

  async createSchedule(
    organizationId: string,
    data: {
      technician_id: string;
      date: Date;
      type?: ScheduleType;
      end_date?: Date;
      recurrence?: Schedule['recurrence'];
      shifts: Schedule['shifts'];
    },
  ): Promise<Schedule> {
    const technician = await this.technicianRepo.findOneBy({ id: data.technician_id, organization_id: organizationId });
    if (!technician) throw new Error('Technician not found');

    // Check for conflicts
    const conflicts = await this.scheduleRepo.find({
      where: {
        organization_id: organizationId,
        technician_id: data.technician_id,
        date: data.date,
        status: In([ScheduleStatus.PUBLISHED, ScheduleStatus.IN_PROGRESS]),
      },
    });

    if (conflicts.length > 0) {
      throw new Error('Schedule conflict: technician already has shifts on this date');
    }

    const totalHours = data.shifts.reduce((sum, shift) => {
      const start = new Date(`2000-01-01T${shift.start_time}`);
      const end = new Date(`2000-01-01T${shift.end_time}`);
      const breakMinutes = shift.break_start && shift.break_end
        ? (new Date(`2000-01-01T${shift.break_end}`).getTime() - new Date(`2000-01-01T${shift.break_start}`).getTime()) / (1000 * 60)
        : 0;
      return sum + (end.getTime() - start.getTime()) / (1000 * 60 * 60) - breakMinutes / 60;
    }, 0);

    const schedule = this.scheduleRepo.create({
      organization_id: organizationId,
      technician_id: data.technician_id,
      date: data.date,
      end_date: data.end_date,
      type: data.type || ScheduleType.DAILY,
      recurrence: data.recurrence,
      shifts: data.shifts,
      total_scheduled_hours: totalHours,
      status: ScheduleStatus.DRAFT,
    });

    const saved = await this.scheduleRepo.save(schedule);
    this.eventEmitter.emit('field-service.schedule.created', { schedule: saved });
    return saved;
  }

  async getSchedules(
    organizationId: string,
    technicianId?: string,
    startDate?: Date,
    endDate?: Date,
    status?: ScheduleStatus[],
  ): Promise<Schedule[]> {
    const qb = this.scheduleRepo.createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });

    if (technicianId) qb.andWhere('s.technician_id = :technicianId', { technicianId });
    if (startDate) qb.andWhere('s.date >= :startDate', { startDate });
    if (endDate) qb.andWhere('s.date <= :endDate', { endDate });
    if (status?.length) qb.andWhere('s.status IN (:...status)', { status });

    qb.orderBy('s.date', 'ASC').addOrderBy('s.shifts[0].start_time', 'ASC');
    return qb.getMany();
  }

  async publishSchedule(organizationId: string, scheduleId: string): Promise<Schedule> {
    const schedule = await this.scheduleRepo.findOneBy({ id: scheduleId, organization_id: organizationId });
    if (!schedule) throw new Error('Schedule not found');

    schedule.status = ScheduleStatus.PUBLISHED;
    const saved = await this.scheduleRepo.save(schedule);
    this.eventEmitter.emit('field-service.schedule.published', { schedule: saved });
    return saved;
  }

  // ==================== Dispatch ====================

  async createDispatch(
    organizationId: string,
    data: {
      work_order_id: string;
      technician_id: string;
      priority?: DispatchPriority;
      scheduled_at?: Date;
      route?: Dispatch['route'];
    },
  ): Promise<Dispatch> {
    const workOrder = await this.getWorkOrderById(organizationId, data.work_order_id);
    if (!workOrder) throw new Error('Work order not found');

    const technician = await this.technicianRepo.findOneBy({ id: data.technician_id, organization_id: organizationId });
    if (!technician) throw new Error('Technician not found');

    if (technician.availability?.status !== 'available') {
      this.logger.warn(`Technician ${technician.employee_id} is not available: ${technician.availability?.status}`);
    }

    const dispatch = this.dispatchRepo.create({
      organization_id: organizationId,
      work_order_id: data.work_order_id,
      technician_id: data.technician_id,
      priority: data.priority || DispatchPriority.NORMAL,
      status: DispatchStatus.PENDING,
      scheduled_at: data.scheduled_at,
      route: data.route,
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
    if (workOrder.status === WorkOrderStatus.SCHEDULED) {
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

  async getDispatches(organizationId: string, filters: DispatchFilters = {}): Promise<{ items: Dispatch[]; total: number }> {
    const { status, priority, technician_id, work_order_id, scheduled_after, scheduled_before, page = 1, limit = 20 } = filters;
    const qb = this.dispatchRepo.createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('d.work_order', 'workOrder')
      .leftJoinAndSelect('d.technician', 'technician');

    if (status?.length) qb.andWhere('d.status IN (:...status)', { status });
    if (priority?.length) qb.andWhere('d.priority IN (:...priority)', { priority });
    if (technician_id) qb.andWhere('d.technician_id = :technician_id', { technician_id });
    if (work_order_id) qb.andWhere('d.work_order_id = :work_order_id', { work_order_id });
    if (scheduled_after) qb.andWhere('d.scheduled_at >= :scheduled_after', { scheduled_after });
    if (scheduled_before) qb.andWhere('d.scheduled_at <= :scheduled_before', { scheduled_before });

    qb.orderBy('d.scheduled_at', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateDispatchStatus(
    organizationId: string,
    dispatchId: string,
    status: DispatchStatus,
    data?: {
      location?: { latitude: number; longitude: number; accuracy: number };
      notes?: string;
    },
  ): Promise<Dispatch> {
    const dispatch = await this.dispatchRepo.findOne({
      where: { id: dispatchId, organization_id: organizationId },
      relations: ['work_order', 'technician'],
    });
    if (!dispatch) throw new Error('Dispatch not found');

    const oldStatus = dispatch.status;
    dispatch.status = status;
    const now = new Date();

    // Handle status transitions
    switch (status) {
      case DispatchStatus.ACKNOWLEDGED:
        dispatch.acknowledged_at = now;
        break;
      case DispatchStatus.EN_ROUTE:
        dispatch.en_route_at = now;
        if (data?.location) {
          dispatch.tracking = {
            ...dispatch.tracking,
            current_location: {
              ...data.location,
              timestamp: now,
            },
          };
        }
        break;
      case DispatchStatus.ON_SITE:
        dispatch.on_site_at = now;
        break;
      case DispatchStatus.IN_PROGRESS:
        if (!dispatch.started_at) dispatch.started_at = now;
        break;
      case DispatchStatus.COMPLETED:
        dispatch.completed_at = now;
        // Update work order
        const workOrder = dispatch.work_order;
        workOrder.status = WorkOrderStatus.COMPLETED;
        workOrder.actual_end = now;
        if (workOrder.actual_start) {
          workOrder.actual_duration_hours = (now.getTime() - workOrder.actual_start.getTime()) / (1000 * 60 * 60);
        }
        workOrder.completion_notes = data?.notes;
        await this.workOrderRepo.save(workOrder);
        break;
      case DispatchStatus.CANCELLED:
        dispatch.cancelled_at = now;
        dispatch.cancellation_reason = data?.notes;
        break;
      case DispatchStatus.REASSIGNED:
        // Would handle reassignment
        break;
    }

    // Update technician availability
    const technician = dispatch.technician;
    if (status === DispatchStatus.COMPLETED || status === DispatchStatus.CANCELLED) {
      technician.availability = {
        ...technician.availability,
        status: 'available',
        last_updated: now,
      };
      await this.technicianRepo.save(technician);
    }

    const saved = await this.dispatchRepo.save(dispatch);
    this.eventEmitter.emit('field-service.dispatch.status_updated', { dispatch: saved, oldStatus });
    return saved;
  }

  // ==================== Service Contracts ====================

  async createServiceContract(
    organizationId: string,
    data: {
      contract_number: string;
      name: string;
      description?: string;
      type?: ServiceContractType;
      customer_id: string;
      customer_name: string;
      customer_address?: string;
      start_date: Date;
      end_date: Date;
      auto_renew?: boolean;
      billing_frequency?: BillingFrequency;
      contract_value: number;
      currency?: string;
      covered_assets?: ServiceContract['covered_assets'];
      covered_services?: ServiceContract['covered_services'];
      sla_id?: string;
      terms_and_conditions?: ServiceContract['terms_and_conditions'];
      metadata?: Record<string, any>;
    },
  ): Promise<ServiceContract> {
    const org = await this.orgRepo.findOneBy({ id: organizationId });
    if (!org) throw new Error('Organization not found');

    const existing = await this.contractRepo.findOne({
      where: { organization_id: organizationId, contract_number: data.contract_number },
    });
    if (existing) throw new Error(`Contract number '${data.contract_number}' already exists`);

    if (data.sla_id) {
      const sla = await this.slaRepo.findOneBy({ id: data.sla_id, organization_id: organizationId });
      if (!sla) throw new Error('SLA not found');
    }

    const contract = this.contractRepo.create({
      organization_id: organizationId,
      contract_number: data.contract_number,
      name: data.name,
      description: data.description,
      type: data.type || ServiceContractType.FULL_SERVICE,
      customer_id: data.customer_id,
      customer_name: data.customer_name,
      customer_address: data.customer_address,
      start_date: data.start_date,
      end_date: data.end_date,
      auto_renew: data.auto_renew || false,
      billing_frequency: data.billing_frequency || BillingFrequency.MONTHLY,
      contract_value: data.contract_value,
      currency: data.currency || 'USD',
      covered_assets: data.covered_assets,
      covered_services: data.covered_services,
      sla_id: data.sla_id,
      terms_and_conditions: data.terms_and_conditions,
      metadata: data.metadata,
      status: ServiceContractStatus.DRAFT,
    });

    const saved = await this.contractRepo.save(contract);
    this.eventEmitter.emit('field-service.contract.created', { contract: saved });
    return saved;
  }

  async getServiceContracts(organizationId: string, status?: ServiceContractStatus[]): Promise<ServiceContract[]> {
    const qb = this.contractRepo.createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });

    if (status?.length) qb.andWhere('c.status IN (:...status)', { status });

    qb.orderBy('c.start_date', 'DESC');
    return qb.getMany();
  }

  // ==================== SLA Management ====================

  async createSla(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      tier?: SlaTier;
      metrics: Sla['metrics'];
      penalties?: Sla['penalties'];
      credits?: Sla['credits'];
      reporting?: Sla['reporting'];
      review_schedule?: Sla['review_schedule'];
      metadata?: Record<string, any>;
    },
  ): Promise<Sla> {
    const org = await this.orgRepo.findOneBy({ id: organizationId });
    if (!org) throw new Error('Organization not found');

    const existing = await this.slaRepo.findOne({
      where: { organization_id: organizationId, name: data.name },
    });
    if (existing) throw new Error(`SLA with name '${data.name}' already exists`);

    const sla = this.slaRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      tier: data.tier || SlaTier.SILVER,
      metrics: data.metrics,
      penalties: data.penalties,
      credits: data.credits,
      reporting: data.reporting,
      review_schedule: data.review_schedule,
      metadata: data.metadata,
      status: SlaStatus.DRAFT,
    });

    const saved = await this.slaRepo.save(sla);
    this.eventEmitter.emit('field-service.sla.created', { sla: saved });
    return saved;
  }

  async getSlas(organizationId: string, status?: SlaStatus[]): Promise<Sla[]> {
    const qb = this.slaRepo.createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });

    if (status?.length) qb.andWhere('s.status IN (:...status)', { status });

    qb.orderBy('s.tier', 'DESC').addOrderBy('s.name', 'ASC');
    return qb.getMany();
  }

  // ==================== Dashboard ====================

  async getFieldServiceDashboard(organizationId: string): Promise<{
    work_orders: {
      total: number;
      by_status: Record<WorkOrderStatus, number>;
      by_priority: Record<WorkOrderPriority, number>;
      overdue: number;
      scheduled_today: number;
      in_progress: number;
    };
    technicians: {
      total: number;
      available: number;
      busy: number;
      on_leave: number;
      utilization: number;
    };
    dispatches: {
      total_today: number;
      pending: number;
      in_progress: number;
      completed: number;
      avg_response_time_minutes: number;
    };
    contracts: {
      active: number;
      expiring_soon: number;
      renewal_needed: number;
    };
    sla_compliance: {
      overall: number;
      by_metric: Record<string, number>;
    };
  }> {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

    // Work orders
    const workOrders = await this.workOrderRepo.find({
      where: { organization_id: organizationId },
    });

    const woByStatus: Record<WorkOrderStatus, number> = {} as any;
    const woByPriority: Record<WorkOrderPriority, number> = {} as any;
    let overdue = 0;
    let scheduledToday = 0;
    let inProgress = 0;

    for (const wo of workOrders) {
      woByStatus[wo.status] = (woByStatus[wo.status] || 0) + 1;
      woByPriority[wo.priority] = (woByPriority[wo.priority] || 0) + 1;

      if (wo.scheduled_start && wo.scheduled_start < now && wo.status !== WorkOrderStatus.COMPLETED && wo.status !== WorkOrderStatus.CANCELLED) {
        overdue++;
      }
      if (wo.scheduled_start && wo.scheduled_start >= todayStart && wo.scheduled_start < todayEnd) {
        scheduledToday++;
      }
      if (wo.status === WorkOrderStatus.IN_PROGRESS) {
        inProgress++;
      }
    }

    // Technicians
    const technicians = await this.technicianRepo.find({
      where: { organization_id: organizationId },
    });

    let available = 0;
    let busy = 0;
    let onLeave = 0;
    let totalUtilization = 0;

    for (const tech of technicians) {
      switch (tech.availability?.status) {
        case 'available': available++; break;
        case 'busy': busy++; break;
        case 'offline': onLeave++; break;
      }
      totalUtilization += tech.performance_metrics?.utilization_rate || 0;
    }

    // Dispatches today
    const dispatchesToday = await this.dispatchRepo.find({
      where: {
        organization_id: organizationId,
        scheduled_at: Between(todayStart, todayEnd),
      },
    });

    const dispatchesPending = dispatchesToday.filter(d => d.status === DispatchStatus.PENDING || d.status === DispatchStatus.ASSIGNED).length;
    const dispatchesInProgress = dispatchesToday.filter(d => d.status === DispatchStatus.EN_ROUTE || d.status === DispatchStatus.ON_SITE || d.status === DispatchStatus.IN_PROGRESS).length;
    const dispatchesCompleted = dispatchesToday.filter(d => d.status === DispatchStatus.COMPLETED).length;

    const completedWithTime = dispatchesToday.filter(d => d.completed_at && d.on_site_at);
    const avgResponseTime = completedWithTime.length > 0
      ? completedWithTime.reduce((sum, d) => sum + (d.on_site_at!.getTime() - d.acknowledged_at!.getTime()) / (1000 * 60), 0) / completedWithTime.length
      : 0;

    // Contracts
    const contracts = await this.contractRepo.find({
      where: { organization_id: organizationId },
    });

    const activeContracts = contracts.filter(c => c.status === ServiceContractStatus.ACTIVE).length;
    const expiringSoon = contracts.filter(c => c.end_date && c.end_date < new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) && c.status === ServiceContractStatus.ACTIVE).length;
    const renewalNeeded = contracts.filter(c => c.auto_renew && c.end_date && c.end_date < new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000)).length;

    return {
      work_orders: {
        total: workOrders.length,
        by_status: woByStatus,
        by_priority: woByPriority,
        overdue,
        scheduled_today: scheduledToday,
        in_progress: inProgress,
      },
      technicians: {
        total: technicians.length,
        available,
        busy,
        on_leave: onLeave,
        utilization: technicians.length > 0 ? totalUtilization / technicians.length : 0,
      },
      dispatches: {
        total_today: dispatchesToday.length,
        pending: dispatchesPending,
        in_progress: dispatchesInProgress,
        completed: dispatchesCompleted,
        avg_response_time_minutes: Math.round(avgResponseTime),
      },
      contracts: {
        active: activeContracts,
        expiring_soon: expiringSoon,
        renewal_needed: renewalNeeded,
      },
      sla_compliance: {
        overall: 95, // Would calculate from actual metrics
        by_metric: {},
      },
    };
  }
}
