import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CurrentUser, CurrentOrg } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { FieldServiceService } from './field-service.service';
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
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';

@ApiTags('Field Service Management (FSM)')
@ApiBearerAuth()
@Controller('api/v1/private/field-service')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FieldServiceController {
  constructor(private readonly fsmService: FieldServiceService) {}

  // ==================== SERVICE REQUESTS ====================

  @Post('service-requests')
  @Roles('admin', 'service_manager', 'dispatcher', 'customer_support')
  @ApiOperation({ summary: 'Create a new service request' })
  @ApiResponse({ status: 201, type: ServiceRequest })
  async createServiceRequest(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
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
    },
  ): Promise<ServiceRequest> {
    return this.fsmService.createServiceRequest(org.id, user.id, data);
  }

  @Get('service-requests')
  @Roles('admin', 'service_manager', 'dispatcher', 'technician', 'customer_support', 'viewer')
  @ApiOperation({ summary: 'List service requests' })
  @ApiResponse({ status: 200, type: [ServiceRequest] })
  async listServiceRequests(
    @CurrentOrg() org: Organization,
    @Query('status') status?: ServiceRequestStatus,
    @Query('type') type?: ServiceRequestType,
    @Query('priority') priority?: ServiceRequestPriority,
    @Query('customerId') customerId?: string,
    @Query('assignedToId') assignedToId?: string,
    @Query('dateFrom') dateFrom?: Date,
    @Query('dateTo') dateTo?: Date,
  ): Promise<ServiceRequest[]> {
    return this.fsmService.listServiceRequests(org.id, { status, type, priority, customerId, assignedToId, dateFrom, dateTo });
  }

  @Get('service-requests/:id')
  @Roles('admin', 'service_manager', 'dispatcher', 'technician', 'customer_support', 'viewer')
  @ApiOperation({ summary: 'Get service request by ID' })
  @ApiResponse({ status: 200, type: ServiceRequest })
  async getServiceRequest(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<ServiceRequest> {
    return this.fsmService.getServiceRequest(org.id, id);
  }

  @Patch('service-requests/:id')
  @Roles('admin', 'service_manager', 'dispatcher')
  @ApiOperation({ summary: 'Update a service request' })
  @ApiResponse({ status: 200, type: ServiceRequest })
  async updateServiceRequest(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() updates: any,
  ): Promise<ServiceRequest> {
    return this.fsmService.updateServiceRequest(org.id, user.id, id, updates);
  }

  @Post('service-requests/:id/triage')
  @Roles('admin', 'service_manager', 'dispatcher')
  @ApiOperation({ summary: 'Triage service request' })
  @ApiResponse({ status: 200, type: ServiceRequest })
  async triageServiceRequest(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      assignedToId?: string;
      priority?: ServiceRequestPriority;
      notes?: string;
    },
  ): Promise<ServiceRequest> {
    return this.fsmService.triageServiceRequest(org.id, user.id, id, data);
  }

  @Post('service-requests/:id/notes')
  @Roles('admin', 'service_manager', 'dispatcher', 'technician', 'customer_support')
  @ApiOperation({ summary: 'Add note to service request' })
  @ApiResponse({ status: 201, type: ServiceNote })
  async addNote(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      appointmentId?: string;
      content: string;
      noteType?: 'internal' | 'customer' | 'technician' | 'system';
    },
  ): Promise<ServiceNote> {
    return this.fsmService.addNote(org.id, user.id, id, data.appointmentId || null, data.content, data.noteType || 'internal');
  }

  // ==================== APPOINTMENTS ====================

  @Post('appointments')
  @Roles('admin', 'service_manager', 'dispatcher')
  @ApiOperation({ summary: 'Create service appointment' })
  @ApiResponse({ status: 201, type: ServiceAppointment })
  async createAppointment(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      service_request_id: string;
      technicianId: string;
      scheduledStart: Date;
      scheduledEnd: Date;
      location?: Record<string, any>;
      notes?: string;
    },
  ): Promise<ServiceAppointment> {
    return this.fsmService.createAppointment(org.id, user.id, data);
  }

  @Get('appointments/:id')
  @Roles('admin', 'service_manager', 'dispatcher', 'technician', 'viewer')
  @ApiOperation({ summary: 'Get appointment by ID' })
  @ApiResponse({ status: 200, type: ServiceAppointment })
  async getAppointment(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<ServiceAppointment> {
    return this.fsmService.getAppointment(org.id, id);
  }

  @Put('appointments/:id/status')
  @Roles('admin', 'service_manager', 'dispatcher', 'technician')
  @ApiOperation({ summary: 'Update appointment status' })
  @ApiResponse({ status: 200, type: ServiceAppointment })
  async updateAppointmentStatus(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      status: AppointmentStatus;
      location?: Record<string, any>;
      notes?: string;
    },
  ): Promise<ServiceAppointment> {
    return this.fsmService.updateAppointmentStatus(org.id, user.id, id, data.status, { location: data.location, notes: data.notes });
  }

  @Post('appointments/:id/reschedule')
  @Roles('admin', 'service_manager', 'dispatcher')
  @ApiOperation({ summary: 'Reschedule appointment' })
  @ApiResponse({ status: 200, type: ServiceAppointment })
  async rescheduleAppointment(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      newStart: Date;
      newEnd: Date;
    },
  ): Promise<ServiceAppointment> {
    return this.fsmService.rescheduleAppointment(org.id, user.id, id, data.newStart, data.newEnd);
  }

  @Get('technicians/:technicianId/appointments')
  @Roles('admin', 'service_manager', 'dispatcher', 'technician', 'viewer')
  @ApiOperation({ summary: 'Get appointments for technician' })
  @ApiResponse({ status: 200, type: [ServiceAppointment] })
  async getTechnicianAppointments(
    @CurrentOrg() org: Organization,
    @Param('technicianId') technicianId: string,
    @Query('dateFrom') dateFrom?: Date,
    @Query('dateTo') dateTo?: Date,
  ): Promise<ServiceAppointment[]> {
    const qb = this.fsmService.appointmentRepo
      .createQueryBuilder('appt')
      .where('appt.organization_id = :organizationId', { organization_id: org.id })
      .andWhere('appt.technician_id = :technicianId', { technicianId });

    if (dateFrom) qb.andWhere('appt.scheduled_start >= :dateFrom', { dateFrom });
    if (dateTo) qb.andWhere('appt.scheduled_start <= :dateTo', { dateTo });

    return qb.orderBy('appt.scheduled_start').getMany();
  }

  // ==================== TECHNICIANS ====================

  @Post('technicians')
  @Roles('admin', 'service_manager')
  @ApiOperation({ summary: 'Create technician' })
  @ApiResponse({ status: 201, type: Technician })
  async createTechnician(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      user_id: string;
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
    },
  ): Promise<Technician> {
    return this.fsmService.createTechnician(org.id, user.id, {
      userId: data.user_id,
      employeeId: data.employeeId,
      employeeNumber: data.employeeNumber,
      skills: data.skills,
      certifications: data.certifications,
      specializations: data.specializations,
      territories: data.territories,
      workingHours: data.workingHours,
      maxDailyHours: data.maxDailyHours,
      maxWeeklyHours: data.maxWeeklyHours,
      hourlyCost: data.hourlyCost,
      hourlyRate: data.hourlyRate,
    });
  }

  @Get('technicians')
  @Roles('admin', 'service_manager', 'dispatcher', 'viewer')
  @ApiOperation({ summary: 'List technicians' })
  @ApiResponse({ status: 200, type: [Technician] })
  async listTechnicians(
    @CurrentOrg() org: Organization,
    @Query('status') status?: TechnicianStatus,
    @Query('isActive') isActive?: boolean,
  ): Promise<Technician[]> {
    return this.fsmService.listTechnicians(org.id, { status, isActive });
  }

  @Get('technicians/:id')
  @Roles('admin', 'service_manager', 'dispatcher', 'viewer')
  @ApiOperation({ summary: 'Get technician by ID' })
  @ApiResponse({ status: 200, type: Technician })
  async getTechnician(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<Technician> {
    return this.fsmService.getTechnician(org.id, id);
  }

  @Put('technicians/:id/status')
  @Roles('admin', 'service_manager', 'dispatcher')
  @ApiOperation({ summary: 'Update technician status' })
  @ApiResponse({ status: 200, type: Technician })
  async updateTechnicianStatus(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
    @Body() data: { status: TechnicianStatus },
  ): Promise<Technician> {
    return this.fsmService.updateTechnicianStatus(org.id, id, data.status);
  }

  @Post('technicians/:id/skills')
  @Roles('admin', 'service_manager')
  @ApiOperation({ summary: 'Add technician skill' })
  @ApiResponse({ status: 201, type: TechnicianSkill })
  async addTechnicianSkill(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
    @Body()
    data: {
      skill_category: string;
      skillName: string;
      level: SkillLevel;
      isCertified?: boolean;
      certifiedAt?: Date;
      expiresAt?: Date;
    },
  ): Promise<TechnicianSkill> {
    return this.fsmService.addTechnicianSkill(org.id, id, data);
  }

  @Get('technicians/:id/availability')
  @Roles('admin', 'service_manager', 'dispatcher')
  @ApiOperation({ summary: 'Get technician availability for date' })
  @ApiResponse({ status: 200, type: TechnicianSchedule })
  async getTechnicianAvailability(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
    @Query('date') date: Date,
  ): Promise<TechnicianSchedule | null> {
    return this.fsmService.getTechnicianAvailability(org.id, id, date);
  }

  @Put('technicians/:id/schedule')
  @Roles('admin', 'service_manager', 'dispatcher')
  @ApiOperation({ summary: 'Set technician schedule' })
  @ApiResponse({ status: 200, type: TechnicianSchedule })
  async setTechnicianSchedule(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
    @Body()
    data: {
      date: Date;
      shiftStart?: Date;
      shiftEnd?: Date;
      scheduledHours?: number;
      appointments?: string[];
    },
  ): Promise<TechnicianSchedule> {
    return this.fsmService.setTechnicianSchedule(org.id, id, data);
  }

  // ==================== DISPATCH BOARD ====================

  @Get('dispatch-board')
  @Roles('admin', 'service_manager', 'dispatcher')
  @ApiOperation({ summary: 'Get dispatch board for date' })
  @ApiResponse({ status: 200, type: [DispatchBoard] })
  async getDispatchBoard(
    @CurrentOrg() org: Organization,
    @Query('date') date: Date,
  ): Promise<DispatchBoard[]> {
    return this.fsmService.getDispatchBoard(org.id, date);
  }

  // ==================== PARTS ====================

  @Post('parts')
  @Roles('admin', 'service_manager', 'dispatcher', 'technician')
  @ApiOperation({ summary: 'Add part to service request' })
  @ApiResponse({ status: 201, type: ServicePart })
  async addPart(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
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
    return this.fsmService.addPartToRequest(org.id, user.id, data);
  }

  @Post('parts/:id/use')
  @Roles('admin', 'service_manager', 'technician')
  @ApiOperation({ summary: 'Mark part as used' })
  @ApiResponse({ status: 200, type: ServicePart })
  async usePart(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: { quantity_used: number },
  ): Promise<ServicePart> {
    return this.fsmService.usePart(org.id, user.id, id, data.quantity_used);
  }

  // ==================== TIME ENTRIES ====================

  @Post('time-entries')
  @Roles('admin', 'service_manager', 'technician')
  @ApiOperation({ summary: 'Record time entry' })
  @ApiResponse({ status: 201, type: ServiceTimeEntry })
  async recordTimeEntry(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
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
    return this.fsmService.recordTimeEntry(org.id, user.id, data);
  }

  // ==================== SERVICE CONTRACTS ====================

  @Post('contracts')
  @Roles('admin', 'service_manager', 'sales')
  @ApiOperation({ summary: 'Create service contract' })
  @ApiResponse({ status: 201, type: ServiceContract })
  async createServiceContract(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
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
    return this.fsmService.createServiceContract(org.id, user.id, data);
  }

  @Get('contracts')
  @Roles('admin', 'service_manager', 'sales', 'viewer')
  @ApiOperation({ summary: 'List service contracts' })
  @ApiResponse({ status: 200, type: [ServiceContract] })
  async listServiceContracts(
    @CurrentOrg() org: Organization,
    @Query('customerId') customerId?: string,
    @Query('status') status?: string,
  ): Promise<ServiceContract[]> {
    const qb = this.fsmService.contractRepo
      .createQueryBuilder('sc')
      .where('sc.organization_id = :organizationId', { organization_id: org.id })
      .leftJoinAndSelect('sc.customer', 'customer')
      .leftJoinAndSelect('sc.slas', 'slas');

    if (customerId) qb.andWhere('sc.customer_id = :customerId', { customerId });
    if (status) qb.andWhere('sc.status = :status', { status });

    return qb.orderBy('sc.created_at', 'DESC').getMany();
  }

  @Post('contracts/:id/slas')
  @Roles('admin', 'service_manager')
  @ApiOperation({ summary: 'Add SLA to service contract' })
  @ApiResponse({ status: 201, type: ServiceContractSla })
  async addContractSla(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
    @Body()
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
    return this.fsmService.addContractSla(id, data);
  }

  // ==================== SLA ====================

  @Get('service-requests/:id/slas')
  @Roles('admin', 'service_manager', 'dispatcher', 'viewer')
  @ApiOperation({ summary: 'Get SLAs for service request' })
  @ApiResponse({ status: 200, type: [ServiceSla] })
  async getServiceRequestSlas(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
  ): Promise<ServiceSla[]> {
    return this.fsmService.slaRepo.find({
      where: { service_request_id: id, serviceRequest: { organization_id: org.id } },
      order: { created_at: 'DESC' },
    });
  }
}
