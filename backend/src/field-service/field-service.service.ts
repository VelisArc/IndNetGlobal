import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThan, MoreThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  ServiceRequest,
  ServiceRequestStatus,
  ServiceRequestPriority,
  ServiceRequestType,
  ServiceAppointment,
  AppointmentStatus,
  ServiceTask,
  ServicePart,
  ServiceTimeEntry,
  ServiceNote,
  Technician,
  TechnicianStatus,
  TechnicianSkill,
  SkillLevel,
  TechnicianSchedule,
  ServiceContract,
  ContractType,
  ServiceContractSla,
  ServiceContractAsset,
  ServiceSla,
  SlaStatus,
  DispatchBoard,
} from './entities/field-service.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { Warehouse } from '../inventory/entities';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';
import { InventoryService } from '../inventory/inventory.service';

export interface CreateServiceRequestDto {
  title: string;
  description?: string;
  type: ServiceRequestType;
  customerId: string;
  customerContactName?: string;
  customerContactPhone?: string;
  customerContactEmail?: string;
  serviceAddress: Record<string, any>;
  productId?: string;
  productSerialNumber?: string;
  productModel?: string;
  problemDescription?: string;
  symptoms?: Record<string, any>;
  requestedDate?: Date;
  preferredDate?: Date;
  priority?: ServiceRequestPriority;
  metadata?: Record<string, any>;
  customFields?: Record<string, any>;
}

export interface CreateAppointmentDto {
  service_request_id: string;
  technicianId: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  location?: Record<string, any>;
  notes?: string;
}

export interface CreateTechnicianDto {
  userId: string;
  employeeId: string;
  employeeNumber?: string;
  skills?: Record<string, any>;
  certifications?: Record<string, any>;
  specializations?: string[];
  territories?: Record<string, any>;
  workingHours?: Record<string, any>;
  maxDailyHours?: number;
  maxWeeklyHours?: number;
  hourlyCost?: number;
  hourlyRate?: number;
}

@Injectable()
export class FieldServiceService {
  private readonly logger = new Logger(FieldServiceService.name);

  constructor(
    @InjectRepository(ServiceRequest)
    private readonly serviceRequestRepo: Repository<ServiceRequest>,
    @InjectRepository(ServiceAppointment)
    readonly appointmentRepo: Repository<ServiceAppointment>,
    @InjectRepository(ServiceTask)
    private readonly taskRepo: Repository<ServiceTask>,
    @InjectRepository(ServicePart)
    private readonly partRepo: Repository<ServicePart>,
    @InjectRepository(ServiceTimeEntry)
    private readonly timeEntryRepo: Repository<ServiceTimeEntry>,
    @InjectRepository(ServiceNote)
    private readonly noteRepo: Repository<ServiceNote>,
    @InjectRepository(Technician)
    private readonly technicianRepo: Repository<Technician>,
    @InjectRepository(TechnicianSkill)
    private readonly technicianSkillRepo: Repository<TechnicianSkill>,
    @InjectRepository(TechnicianSchedule)
    private readonly scheduleRepo: Repository<TechnicianSchedule>,
    @InjectRepository(ServiceContract)
    readonly contractRepo: Repository<ServiceContract>,
    @InjectRepository(ServiceContractSla)
    private readonly contractSlaRepo: Repository<ServiceContractSla>,
    @InjectRepository(ServiceContractAsset)
    private readonly contractAssetRepo: Repository<ServiceContractAsset>,
    @InjectRepository(ServiceSla)
    readonly slaRepo: Repository<ServiceSla>,
    @InjectRepository(DispatchBoard)
    private readonly dispatchBoardRepo: Repository<DispatchBoard>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly inventoryService: InventoryService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  // ==================== SERVICE REQUEST MANAGEMENT ====================

  async createServiceRequest(
    organizationId: string,
    userId: string,
    data: CreateServiceRequestDto,
  ): Promise<ServiceRequest> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const customer = await this.orgRepo.findOneByOrFail({ id: data.customerId });

    const count = await this.serviceRequestRepo.count({ where: { organization_id: organizationId } });
    const srNumber = `SR-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;

    const serviceRequest = this.serviceRequestRepo.create({
      service_request_number: srNumber,
      organization_id: organizationId,
      created_by_id: userId,
      status: ServiceRequestStatus.SUBMITTED,
      title: data.title,
      description: data.description,
      type: data.type,
      customer_id: data.customerId,
      customer_contact_name: data.customerContactName,
      customer_contact_phone: data.customerContactPhone,
      customer_contact_email: data.customerContactEmail,
      service_address: data.serviceAddress,
      product_id: data.productId,
      product_serial_number: data.productSerialNumber,
      product_model: data.productModel,
      problem_description: data.problemDescription,
      symptoms: data.symptoms,
      requested_date: data.requestedDate,
      preferred_date: data.preferredDate,
      priority: data.priority,
      metadata: data.metadata,
      custom_fields: data.customFields,
    });

    const saved = await this.serviceRequestRepo.save(serviceRequest);

    // Create SLA based on contract or default
    await this.createSlaForRequest(saved, userId);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'service_request.create',
      entityType: 'service_request',
      entityId: saved.id,
      metadata: { service_request_number: srNumber, type: data.type, priority: data.priority },
    });

    this.eventEmitter.emit('fsm.service_request.created', { serviceRequest: saved });
    return saved;
  }

  async getServiceRequest(organizationId: string, service_request_id: string): Promise<ServiceRequest> {
    const serviceRequest = await this.serviceRequestRepo.findOne({
      where: { id: service_request_id, organization_id: organizationId },
      relations: [
        'customer',
        'product',
        'createdBy',
        'assignedTo',
        'triagedBy',
        'appointments',
        'appointments.technician',
        'tasks',
        'parts',
        'parts.part',
        'timeEntries',
        'timeEntries.technician',
        'notes',
        'notes.author',
        'slas',
      ],
    });
    if (!serviceRequest) throw new NotFoundException('Service request not found');
    return serviceRequest;
  }

  async listServiceRequests(
    organizationId: string,
    filters?: {
      status?: ServiceRequestStatus;
      type?: ServiceRequestType;
      priority?: ServiceRequestPriority;
      customerId?: string;
      assignedToId?: string;
      dateFrom?: Date;
      dateTo?: Date;
    },
  ): Promise<ServiceRequest[]> {
    const qb = this.serviceRequestRepo
      .createQueryBuilder('sr')
      .where('sr.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('sr.customer', 'customer')
      .leftJoinAndSelect('sr.product', 'product')
      .leftJoinAndSelect('sr.assignedTo', 'assignedTo');

    if (filters?.status) qb.andWhere('sr.status = :status', { status: filters.status });
    if (filters?.type) qb.andWhere('sr.type = :type', { type: filters.type });
    if (filters?.priority) qb.andWhere('sr.priority = :priority', { priority: filters.priority });
    if (filters?.customerId) qb.andWhere('sr.customer_id = :customerId', { customerId: filters.customerId });
    if (filters?.assignedToId) qb.andWhere('sr.assigned_to_id = :assignedToId', { assignedToId: filters.assignedToId });
    if (filters?.dateFrom) qb.andWhere('sr.requested_date >= :dateFrom', { dateFrom: filters.dateFrom });
    if (filters?.dateTo) qb.andWhere('sr.requested_date <= :dateTo', { dateTo: filters.dateTo });

    return qb.orderBy('sr.created_at', 'DESC').getMany();
  }

  async triageServiceRequest(
    organizationId: string,
    userId: string,
    service_request_id: string,
    data: {
      assignedToId?: string;
      priority?: ServiceRequestPriority;
      notes?: string;
    },
  ): Promise<ServiceRequest> {
    const serviceRequest = await this.getServiceRequest(organizationId, service_request_id);
    
    if (serviceRequest.status !== ServiceRequestStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted requests can be triaged');
    }

    serviceRequest.status = ServiceRequestStatus.TRIAGED;
    serviceRequest.triaged_by_id = userId;
    serviceRequest.triaged_at = new Date();
    
    if (data.assignedToId) {
      serviceRequest.assigned_to_id = data.assignedToId;
    }
    if (data.priority) {
      serviceRequest.priority = data.priority;
    }

    const saved = await this.serviceRequestRepo.save(serviceRequest);

    if (data.notes) {
      await this.addNote(organizationId, userId, service_request_id, null, data.notes, 'internal');
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'service_request.triage',
      entityType: 'service_request',
      entityId: service_request_id,
      metadata: { assigned_to_id: data.assignedToId, priority: data.priority },
    });

    this.eventEmitter.emit('fsm.service_request.triaged', { serviceRequest: saved });
    return saved;
  }

  async updateServiceRequest(
    organizationId: string,
    userId: string,
    serviceRequestId: string,
    updates: Partial<CreateServiceRequestDto> & { status?: ServiceRequestStatus },
  ): Promise<ServiceRequest> {
    const request = await this.getServiceRequest(organizationId, serviceRequestId);
    const entityFields: Partial<Record<keyof CreateServiceRequestDto, keyof ServiceRequest>> = {
      title: 'title',
      description: 'description',
      type: 'type',
      customerId: 'customer_id',
      customerContactName: 'customer_contact_name',
      customerContactPhone: 'customer_contact_phone',
      customerContactEmail: 'customer_contact_email',
      serviceAddress: 'service_address',
      productId: 'product_id',
      productSerialNumber: 'product_serial_number',
      productModel: 'product_model',
      problemDescription: 'problem_description',
      symptoms: 'symptoms',
      requestedDate: 'requested_date',
      preferredDate: 'preferred_date',
      priority: 'priority',
      metadata: 'metadata',
      customFields: 'custom_fields',
    };
    for (const [dtoField, entityField] of Object.entries(entityFields)) {
      if (updates[dtoField as keyof CreateServiceRequestDto] !== undefined) {
        (request as any)[entityField] = updates[dtoField as keyof CreateServiceRequestDto];
      }
    }

    if (updates.status !== undefined) {
      const allowedTransitions: Record<ServiceRequestStatus, ServiceRequestStatus[]> = {
        [ServiceRequestStatus.DRAFT]: [ServiceRequestStatus.SUBMITTED, ServiceRequestStatus.CANCELLED],
        [ServiceRequestStatus.SUBMITTED]: [ServiceRequestStatus.TRIAGED, ServiceRequestStatus.DISPATCHED, ServiceRequestStatus.CANCELLED],
        [ServiceRequestStatus.TRIAGED]: [ServiceRequestStatus.SCHEDULED, ServiceRequestStatus.DISPATCHED, ServiceRequestStatus.CANCELLED],
        [ServiceRequestStatus.SCHEDULED]: [ServiceRequestStatus.DISPATCHED, ServiceRequestStatus.CANCELLED],
        [ServiceRequestStatus.DISPATCHED]: [ServiceRequestStatus.IN_PROGRESS, ServiceRequestStatus.ON_HOLD, ServiceRequestStatus.CANCELLED],
        [ServiceRequestStatus.IN_PROGRESS]: [ServiceRequestStatus.ON_HOLD, ServiceRequestStatus.COMPLETED, ServiceRequestStatus.CANCELLED],
        [ServiceRequestStatus.ON_HOLD]: [ServiceRequestStatus.IN_PROGRESS, ServiceRequestStatus.CANCELLED],
        [ServiceRequestStatus.COMPLETED]: [ServiceRequestStatus.CLOSED],
        [ServiceRequestStatus.CANCELLED]: [],
        [ServiceRequestStatus.CLOSED]: [],
      };
      if (!allowedTransitions[request.status]?.includes(updates.status)) {
        throw new BadRequestException(`Invalid status transition from ${request.status} to ${updates.status}`);
      }
      request.status = updates.status;
    }

    const saved = await this.serviceRequestRepo.save(request);
    await this.auditService.log({
      organizationId,
      userId,
      action: 'service_request.update',
      entityType: 'service_request',
      entityId: request.id,
      metadata: { changedFields: Object.keys(updates) },
    });
    this.eventEmitter.emit('fsm.service_request.updated', { serviceRequest: saved });
    return saved;
  }

  private async createSlaForRequest(serviceRequest: ServiceRequest, user_id: string): Promise<void> {
    // Find applicable contract SLA
    const contract = await this.contractRepo.findOne({
      where: {
        customer_id: serviceRequest.customer_id,
        organization_id: serviceRequest.organization_id,
        status: 'active',
        start_date: LessThan(new Date()),
        end_date: MoreThan(new Date()),
      },
      relations: ['slas'],
    });

    let responseTimeHours = 4;
    let resolutionTimeHours = 24;

    if (contract && contract.slas.length > 0) {
      const matchingSla = contract.slas.find(sla => sla.priority === serviceRequest.priority);
      if (matchingSla) {
        responseTimeHours = matchingSla.response_time_hours;
        resolutionTimeHours = matchingSla.resolution_time_hours;
      }
    }

    // Adjust based on priority
    switch (serviceRequest.priority) {
      case ServiceRequestPriority.EMERGENCY:
        responseTimeHours = 1;
        resolutionTimeHours = 4;
        break;
      case ServiceRequestPriority.URGENT:
        responseTimeHours = 2;
        resolutionTimeHours = 8;
        break;
      case ServiceRequestPriority.HIGH:
        responseTimeHours = 4;
        resolutionTimeHours = 16;
        break;
    }

    const now = new Date();
    const sla = this.slaRepo.create({
      service_request_id: serviceRequest.id,
      contract_sla_id: contract?.slas[0]?.id,
      sla_name: `SLA - ${serviceRequest.priority}`,
      response_time_hours: responseTimeHours,
      resolution_time_hours: resolutionTimeHours,
      status: SlaStatus.PENDING,
      response_deadline: new Date(now.getTime() + responseTimeHours * 60 * 60 * 1000),
      resolution_deadline: new Date(now.getTime() + resolutionTimeHours * 60 * 60 * 1000),
    });

    await this.slaRepo.save(sla);
  }

  // ==================== APPOINTMENT MANAGEMENT ====================

  async createAppointment(
    organizationId: string,
    userId: string,
    data: CreateAppointmentDto,
  ): Promise<ServiceAppointment> {
    const serviceRequest = await this.getServiceRequest(organizationId, data.service_request_id);
    const technician = await this.getTechnician(organizationId, data.technicianId);

    if (technician.status !== TechnicianStatus.AVAILABLE) {
      throw new BadRequestException('Technician is not available');
    }

    // Check for conflicts
    const conflicts = await this.appointmentRepo.find({
      where: {
        technician_id: data.technicianId,
        organization_id: organizationId,
        status: In([AppointmentStatus.CONFIRMED, AppointmentStatus.EN_ROUTE, AppointmentStatus.ON_SITE]),
      },
    });

    for (const conflict of conflicts) {
      if (
        (data.scheduledStart >= conflict.scheduled_start && data.scheduledStart < conflict.scheduled_end) ||
        (data.scheduledEnd > conflict.scheduled_start && data.scheduledEnd <= conflict.scheduled_end) ||
        (data.scheduledStart <= conflict.scheduled_start && data.scheduledEnd >= conflict.scheduled_end)
      ) {
        throw new BadRequestException('Technician has a conflicting appointment');
      }
    }

    const appointment = this.appointmentRepo.create({
      service_request_id: data.service_request_id,
      technician_id: data.technicianId,
      scheduled_start: data.scheduledStart,
      scheduled_end: data.scheduledEnd,
      location: data.location,
      notes: data.notes,
      organization_id: organizationId,
      status: AppointmentStatus.CONFIRMED,
    });

    const saved = await this.appointmentRepo.save(appointment);

    // Update service request status
    if (serviceRequest.status === ServiceRequestStatus.TRIAGED) {
      serviceRequest.status = ServiceRequestStatus.SCHEDULED;
      await this.serviceRequestRepo.save(serviceRequest);
    }

    // Update technician status
    await this.updateTechnicianStatus(organizationId, data.technicianId, TechnicianStatus.BUSY);

    // Create dispatch board entry
    await this.updateDispatchBoard(organizationId, data.technicianId, data.scheduledStart);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'appointment.create',
      entityType: 'service_appointment',
      entityId: saved.id,
      metadata: { service_request_id: data.service_request_id, technician_id: data.technicianId },
    });

    this.eventEmitter.emit('fsm.appointment.created', { appointment: saved });
    return saved;
  }

  async getAppointment(organizationId: string, appointment_id: string): Promise<ServiceAppointment> {
    const appointment = await this.appointmentRepo.findOne({
      where: { id: appointment_id, organization_id: organizationId },
      relations: ['serviceRequest', 'technician', 'tasks', 'tasks.assignedTo'],
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    return appointment;
  }

  async updateAppointmentStatus(
    organizationId: string,
    userId: string,
    appointment_id: string,
    status: AppointmentStatus,
    data?: { location?: Record<string, any>; notes?: string },
  ): Promise<ServiceAppointment> {
    const appointment = await this.getAppointment(organizationId, appointment_id);

    const validTransitions: Record<AppointmentStatus, AppointmentStatus[]> = {
      [AppointmentStatus.PENDING]: [AppointmentStatus.CONFIRMED, AppointmentStatus.CANCELLED],
      [AppointmentStatus.CONFIRMED]: [AppointmentStatus.EN_ROUTE, AppointmentStatus.CANCELLED, AppointmentStatus.RESCHEDULED],
      [AppointmentStatus.EN_ROUTE]: [AppointmentStatus.ON_SITE, AppointmentStatus.CANCELLED],
      [AppointmentStatus.ON_SITE]: [AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED],
      [AppointmentStatus.COMPLETED]: [],
      [AppointmentStatus.CANCELLED]: [],
      [AppointmentStatus.NO_SHOW]: [AppointmentStatus.RESCHEDULED],
      [AppointmentStatus.RESCHEDULED]: [AppointmentStatus.CONFIRMED, AppointmentStatus.CANCELLED],
    };

    if (!validTransitions[appointment.status]?.includes(status)) {
      throw new BadRequestException(`Invalid status transition from ${appointment.status} to ${status}`);
    }

    appointment.status = status;
    
    if (status === AppointmentStatus.EN_ROUTE) {
      appointment.actual_start = new Date();
    } else if (status === AppointmentStatus.ON_SITE) {
      appointment.actual_start = appointment.actual_start || new Date();
    } else if (status === AppointmentStatus.COMPLETED) {
      appointment.actual_end = new Date();
      if (appointment.actual_start) {
        appointment.duration_minutes = Math.round(
          (appointment.actual_end.getTime() - appointment.actual_start.getTime()) / 60000,
        );
      }
      
      // Update technician status
      await this.updateTechnicianStatus(organizationId, appointment.technician_id, TechnicianStatus.AVAILABLE);
      
      // Check if all appointments for service request are complete
      await this.checkServiceRequestCompletion(appointment.service_request_id);
    }

    if (data?.location) {
      if (status === AppointmentStatus.EN_ROUTE) {
        appointment.check_in_data = data.location;
      } else if (status === AppointmentStatus.COMPLETED) {
        appointment.check_out_data = data.location;
      }
    }

    if (data?.notes) {
      appointment.notes = data.notes;
    }

    const saved = await this.appointmentRepo.save(appointment);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'appointment.status_update',
      entityType: 'service_appointment',
      entityId: appointment_id,
      metadata: { fromStatus: appointment.status, toStatus: status },
    });

    this.eventEmitter.emit('fsm.appointment.status_changed', { appointment: saved, previousStatus: appointment.status });
    return saved;
  }

  async rescheduleAppointment(
    organizationId: string,
    userId: string,
    appointment_id: string,
    newStart: Date,
    newEnd: Date,
  ): Promise<ServiceAppointment> {
    const appointment = await this.getAppointment(organizationId, appointment_id);
    
    appointment.status = AppointmentStatus.RESCHEDULED;
    appointment.scheduled_start = newStart;
    appointment.scheduled_end = newEnd;

    const saved = await this.appointmentRepo.save(appointment);

    // Create new appointment
    const newAppointment = await this.createAppointment(organizationId, userId, {
      service_request_id: appointment.service_request_id,
      technicianId: appointment.technician_id,
      scheduledStart: newStart,
      scheduledEnd: newEnd,
    });

    // Link them
    newAppointment.parent_appointment_id = appointment_id;
    await this.appointmentRepo.save(newAppointment);

    await this.updateDispatchBoard(organizationId, appointment.technician_id, newStart);

    return saved;
  }

  private async checkServiceRequestCompletion(serviceRequestId: string): Promise<void> {
    const appointments = await this.appointmentRepo.find({
      where: { service_request_id: serviceRequestId },
    });

    const allCompleted = appointments.every(a => a.status === AppointmentStatus.COMPLETED || a.status === AppointmentStatus.CANCELLED);
    
    if (allCompleted && appointments.length > 0) {
      const serviceRequest = await this.serviceRequestRepo.findOneByOrFail({ id: serviceRequestId });
      serviceRequest.status = ServiceRequestStatus.COMPLETED;
      await this.serviceRequestRepo.save(serviceRequest);
    }
  }

  // ==================== TECHNICIAN MANAGEMENT ====================

  async createTechnician(
    organizationId: string,
    userId: string,
    data: CreateTechnicianDto,
  ): Promise<Technician> {
    const user = await this.userRepo.findOneByOrFail({ id: data.userId });
    
    if (user.organization_id !== organizationId) {
      throw new ForbiddenException('User does not belong to this organization');
    }

    const existing = await this.technicianRepo.findOne({
      where: { user_id: data.userId, organization_id: organizationId },
    });
    if (existing) {
      throw new BadRequestException('User is already a technician');
    }

    const technician = this.technicianRepo.create({
      employee_id: data.employeeId,
      employee_number: data.employeeNumber,
      organization_id: organizationId,
      user_id: data.userId,
      skills: data.skills,
      certifications: data.certifications,
      specializations: data.specializations,
      territories: data.territories,
      working_hours: data.workingHours,
      max_daily_hours: data.maxDailyHours,
      max_weekly_hours: data.maxWeeklyHours,
      hourly_cost: data.hourlyCost,
      hourly_rate: data.hourlyRate,
    });

    const saved = await this.technicianRepo.save(technician);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'technician.create',
      entityType: 'technician',
      entityId: saved.id,
      metadata: { employee_id: saved.employee_id },
    });

    return saved;
  }

  async getTechnician(organizationId: string, technician_id: string): Promise<Technician> {
    const technician = await this.technicianRepo.findOne({
      where: { id: technician_id, organization_id: organizationId },
      relations: ['user', 'technicianSkills', 'schedules'],
    });
    if (!technician) throw new NotFoundException('Technician not found');
    return technician;
  }

  async listTechnicians(
    organizationId: string,
    filters?: { status?: TechnicianStatus; isActive?: boolean },
  ): Promise<Technician[]> {
    const qb = this.technicianRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('t.user', 'user');

    if (filters?.status) qb.andWhere('t.status = :status', { status: filters.status });
    if (filters?.isActive !== undefined) qb.andWhere('t.is_active = :isActive', { is_active: filters.isActive });

    return qb.orderBy('t.employee_id').getMany();
  }

  async updateTechnicianStatus(
    organizationId: string,
    technicianId: string,
    status: TechnicianStatus,
  ): Promise<Technician> {
    const technician = await this.getTechnician(organizationId, technicianId);
    technician.status = status;
    return this.technicianRepo.save(technician);
  }

  async addTechnicianSkill(
    organizationId: string,
    technicianId: string,
    data: {
      skill_category: string;
      skillName: string;
      level: SkillLevel;
      isCertified?: boolean;
      certifiedAt?: Date;
      expiresAt?: Date;
    },
  ): Promise<TechnicianSkill> {
    const technician = await this.getTechnician(organizationId, technicianId);

    const skill = this.technicianSkillRepo.create({
      technician_id: technicianId,
      skill_category: data.skill_category,
      skill_name: data.skillName,
      level: data.level,
      is_certified: data.isCertified,
      certified_at: data.certifiedAt,
      expires_at: data.expiresAt,
    });

    return this.technicianSkillRepo.save(skill);
  }

  async getTechnicianAvailability(
    organizationId: string,
    technicianId: string,
    date: Date,
  ): Promise<TechnicianSchedule | null> {
    return this.scheduleRepo.findOne({
      where: { technician_id: technicianId, date },
    });
  }

  async setTechnicianSchedule(
    organizationId: string,
    technicianId: string,
    data: {
      date: Date;
      shiftStart?: Date;
      shiftEnd?: Date;
      scheduledHours?: number;
      appointments?: string[];
    },
  ): Promise<TechnicianSchedule> {
    let schedule = await this.scheduleRepo.findOne({
      where: { technician_id: technicianId, date: data.date },
    });

    if (!schedule) {
      schedule = this.scheduleRepo.create({
        technician_id: technicianId,
        date: data.date,
      });
    }

    if (data.shiftStart) schedule.shift_start = data.shiftStart;
    if (data.shiftEnd) schedule.shift_end = data.shiftEnd;
    if (data.scheduledHours !== undefined) schedule.scheduled_hours = data.scheduledHours;
    if (data.appointments) schedule.appointments = data.appointments;

    return this.scheduleRepo.save(schedule);
  }

  // ==================== DISPATCH BOARD ====================

  private async updateDispatchBoard(
    organizationId: string,
    technicianId: string,
    date: Date,
  ): Promise<void> {
    const dayStart = new Date(date);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(date);
    dayEnd.setHours(23, 59, 59, 999);

    const appointments = await this.appointmentRepo.find({
      where: {
        technician_id: technicianId,
        organization_id: organizationId,
        scheduled_start: Between(dayStart, dayEnd),
        status: In([AppointmentStatus.CONFIRMED, AppointmentStatus.EN_ROUTE, AppointmentStatus.ON_SITE]),
      },
    });

    const totalHours = appointments.reduce((sum, appt) => {
      const duration = (appt.scheduled_end.getTime() - appt.scheduled_start.getTime()) / 3600000;
      return sum + duration;
    }, 0);

    let dispatchBoard = await this.dispatchBoardRepo.findOne({
      where: { organization_id: organizationId, technician_id: technicianId, date: dayStart },
    });

    if (!dispatchBoard) {
      dispatchBoard = this.dispatchBoardRepo.create({
        organization_id: organizationId,
        technician_id: technicianId,
        date: dayStart,
      });
    }

    dispatchBoard.appointments = appointments.map(a => ({
      id: a.id,
      service_request_id: a.service_request_id,
      start: a.scheduled_start,
      end: a.scheduled_end,
      status: a.status,
    }));
    dispatchBoard.total_scheduled_hours = totalHours;
    dispatchBoard.utilization_percentage = dispatchBoard.total_scheduled_hours > 0 
      ? (dispatchBoard.total_scheduled_hours / 8) * 100 
      : 0;

    await this.dispatchBoardRepo.save(dispatchBoard);
  }

  async getDispatchBoard(
    organizationId: string,
    date: Date,
  ): Promise<DispatchBoard[]> {
    const dayStart = new Date(date);
    dayStart.setHours(0, 0, 0, 0);

    return this.dispatchBoardRepo.find({
      where: { organization_id: organizationId, date: dayStart },
      relations: ['technician', 'technician.user'],
    });
  }

  // ==================== SLA MANAGEMENT ====================

  async checkSlaCompliance(): Promise<void> {
    const now = new Date();
    
    const pendingSlas = await this.slaRepo.find({
      where: { status: In([SlaStatus.PENDING, SlaStatus.AT_RISK]) },
      relations: ['serviceRequest'],
    });

    for (const sla of pendingSlas) {
      if (sla.response_deadline && now > sla.response_deadline && !sla.responded_at) {
        sla.status = SlaStatus.BREACHED;
        sla.breaches = {
          ...sla.breaches,
          response: { deadline: sla.response_deadline, breached_at: now },
        };
        await this.slaRepo.save(sla);
        this.eventEmitter.emit('fsm.sla.response_breached', { sla });
      }

      if (sla.resolution_deadline && now > sla.resolution_deadline && !sla.resolved_at) {
        sla.status = SlaStatus.BREACHED;
        sla.breaches = {
          ...sla.breaches,
          resolution: { deadline: sla.resolution_deadline, breached_at: now },
        };
        await this.slaRepo.save(sla);
        this.eventEmitter.emit('fsm.sla.resolution_breached', { sla });
      }

      // Check at risk (within 25% of deadline)
      if (sla.response_deadline && !sla.responded_at) {
        const timeToDeadline = sla.response_deadline.getTime() - now.getTime();
        const totalTime = sla.response_deadline.getTime() - sla.created_at.getTime();
        if (timeToDeadline < totalTime * 0.25 && sla.status === SlaStatus.PENDING) {
          sla.status = SlaStatus.AT_RISK;
          await this.slaRepo.save(sla);
        }
      }
    }
  }

  async markSlaResponse(organizationId: string, service_request_id: string): Promise<void> {
    const sla = await this.slaRepo.findOne({
      where: {
        service_request_id: service_request_id,
        serviceRequest: { organization_id: organizationId },
      },
    });
    if (sla && !sla.responded_at) {
      sla.responded_at = new Date();
      sla.response_time_actual_hours = (sla.responded_at.getTime() - sla.created_at.getTime()) / 3600000;
      if (sla.status === SlaStatus.PENDING || sla.status === SlaStatus.AT_RISK) {
        sla.status = SlaStatus.MET;
      }
      await this.slaRepo.save(sla);
    }
  }

  async markSlaResolution(organizationId: string, service_request_id: string): Promise<void> {
    const sla = await this.slaRepo.findOne({
      where: {
        service_request_id: service_request_id,
        serviceRequest: { organization_id: organizationId },
      },
    });
    if (sla && !sla.resolved_at) {
      sla.resolved_at = new Date();
      sla.resolution_time_actual_hours = (sla.resolved_at.getTime() - sla.created_at.getTime()) / 3600000;
      if (sla.status === SlaStatus.PENDING || sla.status === SlaStatus.AT_RISK) {
        sla.status = SlaStatus.MET;
      }
      await this.slaRepo.save(sla);
    }
  }

  // ==================== PARTS MANAGEMENT ====================

  async addPartToRequest(
    organizationId: string,
    userId: string,
    data: {
      service_request_id: string;
      appointmentId?: string;
      partId: string;
      quantityRequested: number;
      warehouseId?: string;
      unitPrice?: number;
      isWarranty?: boolean;
      isBillable?: boolean;
    },
  ): Promise<ServicePart> {
    const part = this.partRepo.create({
      service_request_id: data.service_request_id,
      appointment_id: data.appointmentId,
      part_id: data.partId,
      quantity_requested: data.quantityRequested,
      warehouse_id: data.warehouseId,
      unit_price: data.unitPrice,
      is_warranty: data.isWarranty,
      is_billable: data.isBillable,
    });

    const saved = await this.partRepo.save(part);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'service_part.add',
      entityType: 'service_part',
      entityId: saved.id,
    });

    return saved;
  }

  async usePart(
    organizationId: string,
    userId: string,
    part_id: string,
    quantity_used: number,
  ): Promise<ServicePart> {
    const part = await this.partRepo.findOne({
      where: { id: part_id, serviceRequest: { organization_id: organizationId } },
      relations: ['serviceRequest'],
    });
    if (!part) throw new NotFoundException('Part not found');

    part.quantity_used += quantity_used;
    part.status = 'used';

    if (part.unit_price) {
      part.total_price = part.quantity_used * part.unit_price;
    }

    const saved = await this.partRepo.save(part);

    // Create inventory transaction
    if (part.warehouse_id) {
      await this.inventoryService.recordStockMovement(
        {
          itemId: part.part_id,
          warehouseId: part.warehouse_id,
          movement_type: 'out',
          quantity: quantity_used,
          notes: `FSM: Part used for service request ${part.serviceRequest.service_request_number}`,
        },
        userId,
        organizationId,
      );
    }

    return saved;
  }

  // ==================== TIME ENTRIES ====================

  async recordTimeEntry(
    organizationId: string,
    userId: string,
    data: {
      service_request_id: string;
      appointmentId?: string;
      technicianId: string;
      date: Date;
      hoursWorked: number;
      travelHours?: number;
      overtimeHours?: number;
      hourlyRate?: number;
      entryType?: 'regular' | 'overtime' | 'travel' | 'standby' | 'emergency';
      description?: string;
      isBillable?: boolean;
    },
  ): Promise<ServiceTimeEntry> {
    const timeEntry = this.timeEntryRepo.create({
      service_request_id: data.service_request_id,
      appointment_id: data.appointmentId,
      technician_id: data.technicianId,
      date: data.date,
      hours_worked: data.hoursWorked,
      travel_hours: data.travelHours,
      overtime_hours: data.overtimeHours,
      hourly_rate: data.hourlyRate,
      entry_type: data.entryType,
      description: data.description,
      is_billable: data.isBillable,
    });

    return this.timeEntryRepo.save(timeEntry);
  }

  // ==================== NOTES ====================

  async addNote(
    organizationId: string,
    userId: string,
    service_request_id: string,
    appointment_id: string | null,
    content: string,
    note_type: 'internal' | 'customer' | 'technician' | 'system' = 'internal',
  ): Promise<ServiceNote> {
    const note = this.noteRepo.create({
      service_request_id: service_request_id,
      appointment_id: appointment_id,
      author_id: userId,
      content,
      note_type: note_type,
    });

    return this.noteRepo.save(note);
  }

  // ==================== SERVICE CONTRACTS ====================

  async createServiceContract(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: ContractType;
      customerId: string;
      startDate: Date;
      endDate: Date;
      autoRenew?: boolean;
      renewalNoticeDays?: number;
      coverage?: Record<string, any>;
      exclusions?: Record<string, any>;
      terms?: Record<string, any>;
      pricing?: Record<string, any>;
      annualValue?: number;
    },
  ): Promise<ServiceContract> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const customer = await this.orgRepo.findOneByOrFail({ id: data.customerId });

    const count = await this.contractRepo.count({ where: { organization_id: organizationId } });
    const contractNumber = `SC-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;

    const contract = this.contractRepo.create({
      contract_number: contractNumber,
      organization_id: organizationId,
      customer_id: data.customerId,
      start_date: data.startDate,
      end_date: data.endDate,
      created_by_id: userId,
      name: data.name,
      description: data.description,
      type: data.type,
      auto_renew: data.autoRenew,
      renewal_notice_days: data.renewalNoticeDays,
      coverage: data.coverage,
      exclusions: data.exclusions,
      terms: data.terms,
      pricing: data.pricing,
      annual_value: data.annualValue,
    });

    const saved = await this.contractRepo.save(contract);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'service_contract.create',
      entityType: 'service_contract',
      entityId: saved.id,
      metadata: { contractNumber, type: data.type, customer_id: data.customerId },
    });

    return saved;
  }

  async addContractSla(
    contractId: string,
    data: {
      name: string;
      description?: string;
      priority: string;
      responseTimeHours: number;
      resolutionTimeHours: number;
      businessHours?: Record<string, any>;
      exclusions?: Record<string, any>;
      escalationRules?: Record<string, any>;
    },
  ): Promise<ServiceContractSla> {
    const sla = this.contractSlaRepo.create({
      contract_id: contractId,
      name: data.name,
      description: data.description,
      priority: data.priority,
      response_time_hours: data.responseTimeHours,
      resolution_time_hours: data.resolutionTimeHours,
      business_hours: data.businessHours,
      exclusions: data.exclusions,
      escalation_rules: data.escalationRules,
    });

    return this.contractSlaRepo.save(sla);
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron('0 */15 * * * *')
  async checkSlaComplianceJob(): Promise<void> {
    await this.checkSlaCompliance();
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async generateDailyDispatchBoards(): Promise<void> {
    this.logger.log('Generating daily dispatch boards...');
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const technicians = await this.technicianRepo.find({
      where: { is_active: true },
    });

    for (const technician of technicians) {
      await this.updateDispatchBoard(technician.organization_id, technician.id, today);
    }
  }
}
