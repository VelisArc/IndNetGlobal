import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Query,
  Body,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { FieldServiceService } from '../services/field-service.service';
import type { WorkOrderFilters, TechnicianFilters, DispatchFilters } from '../services/field-service.service';
import * as __decoratedTypes0 from '../services/field-service.service';
import { SchedulingService } from '../services/scheduling.service';
import type { SchedulingOptions, RecurringScheduleOptions } from '../services/scheduling.service';
import * as __decoratedTypes2 from '../services/scheduling.service';
import { DispatchService } from '../services/dispatch.service';
import type { DispatchOptions, ReassignOptions, RouteOptimizationOptions } from '../services/dispatch.service';
import * as __decoratedTypes1 from '../services/dispatch.service';
import { TechnicianService } from '../services/technician.service';
import type { TechnicianPerformanceFilters } from '../services/technician.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../auth/dto/login.dto';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { JwtUser as ReqUser } from '../../auth/types/auth.types';
import { WorkOrder, WorkOrderStatus, WorkOrderPriority, WorkOrderType } from '../entities/work-order.entity';
import { WorkOrderTask, WorkOrderTaskStatus, WorkOrderTaskType } from '../entities/work-order-task.entity';
import { Technician, TechnicianStatus, TechnicianEmploymentType } from '../entities/technician.entity';
import { Schedule, ScheduleStatus, ScheduleType } from '../entities/schedule.entity';
import { Dispatch, DispatchStatus, DispatchPriority } from '../entities/dispatch.entity';
import { ServiceContract, ServiceContractStatus, ServiceContractType, BillingFrequency } from '../entities/service-contract.entity';
import { Sla, SlaStatus, SlaTier } from '../entities/sla.entity';

const FIELD_SERVICE_ROLES = [Role.ORG_ADMIN, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER] as const;
const FIELD_SERVICE_READ_ROLES = [
  ...FIELD_SERVICE_ROLES,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
] as const;

@ApiTags('field-service')
@ApiBearerAuth()
@Controller('api/v1/private/field-service')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FieldServiceController {
  constructor(
    private readonly fieldService: FieldServiceService,
    private readonly schedulingService: SchedulingService,
    private readonly dispatchService: DispatchService,
    private readonly technicianService: TechnicianService,
  ) {}

  // ==================== Dashboard ====================

  @Get('dashboard')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'Get field service dashboard' })
  async getDashboard(@CurrentUser() user: ReqUser) {
    return this.fieldService.getFieldServiceDashboard(user.organization_id);
  }

  // ==================== Work Order Endpoints ====================

  @Post('work-orders')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Create a new work order' })
  @ApiResponse({ status: 201, description: 'Work order created', type: WorkOrder })
  async createWorkOrder(
    @CurrentUser() user: ReqUser,
    @Body() body: {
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
    return this.fieldService.createWorkOrder(user.organization_id, body);
  }

  @Get('work-orders')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'List work orders' })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: WorkOrderStatus })
  @ApiQuery({ name: 'priority', required: false, isArray: true, enum: WorkOrderPriority })
  @ApiQuery({ name: 'type', required: false, isArray: true, enum: WorkOrderType })
  @ApiQuery({ name: 'customer_id', required: false })
  @ApiQuery({ name: 'site_id', required: false })
  @ApiQuery({ name: 'technician_id', required: false })
  @ApiQuery({ name: 'scheduled_after', required: false })
  @ApiQuery({ name: 'scheduled_before', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listWorkOrders(
    @CurrentUser() user: ReqUser,
    @Query() query: __decoratedTypes0.WorkOrderFilters,
  ): Promise<{ items: WorkOrder[]; total: number }> {
    return this.fieldService.getWorkOrders(user.organization_id, query);
  }

  @Get('work-orders/:id')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'Get work order by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getWorkOrder(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WorkOrder | null> {
    return this.fieldService.getWorkOrderById(user.organization_id, id);
  }

  @Put('work-orders/:id')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Update work order' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateWorkOrder(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Pick<WorkOrder,
      'title' | 'description' | 'type' | 'priority' | 'status' | 'customer_name' | 'site_name' |
      'site_address' | 'contact_name' | 'contact_phone' | 'contact_email' | 'assigned_technician_id' |
      'assigned_team_id' | 'supervisor_id' | 'scheduled_start' | 'scheduled_end' |
      'estimated_duration_hours' | 'estimated_cost' | 'required_skills' | 'required_parts' |
      'required_tools' | 'safety_requirements' | 'checklists' | 'custom_fields' | 'metadata'
    >>,
  ): Promise<WorkOrder> {
    return this.fieldService.updateWorkOrder(user.organization_id, id, body);
  }

  @Delete('work-orders/:id')
  @Roles(...FIELD_SERVICE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete work order' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async deleteWorkOrder(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.fieldService.deleteWorkOrder(user.organization_id, id);
  }

  // ==================== Work Order Tasks ====================

  @Post('work-orders/:workOrderId/tasks')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Add task to work order' })
  @ApiParam({ name: 'workOrderId', format: 'uuid' })
  @ApiResponse({ status: 201, description: 'Task created', type: WorkOrderTask })
  async addWorkOrderTask(
    @CurrentUser() user: ReqUser,
    @Param('workOrderId', ParseUUIDPipe) workOrderId: string,
    @Body() body: {
      title: string;
      description?: string;
      task_type?: WorkOrderTaskType;
      assigned_technician_id?: string;
      estimated_duration_minutes?: number;
      instructions?: WorkOrderTask['instructions'];
      required_parts?: WorkOrderTask['required_parts'];
    },
  ): Promise<WorkOrderTask> {
    return this.fieldService.addWorkOrderTask(user.organization_id, workOrderId, body);
  }

  @Put('tasks/:id')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Update work order task' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateWorkOrderTask(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Pick<WorkOrderTask,
      'title' | 'description' | 'task_type' | 'status' | 'assigned_technician_id' |
      'estimated_duration_minutes' | 'instructions' | 'required_parts' | 'readings' |
      'findings' | 'attachments' | 'custom_fields' | 'metadata' | 'notes'
    >>,
  ): Promise<WorkOrderTask> {
    return this.fieldService.updateWorkOrderTask(user.organization_id, id, body);
  }

  @Get('work-orders/:workOrderId/tasks')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'Get work order tasks' })
  @ApiParam({ name: 'workOrderId', format: 'uuid' })
  async getWorkOrderTasks(
    @CurrentUser() user: ReqUser,
    @Param('workOrderId', ParseUUIDPipe) workOrderId: string,
  ): Promise<WorkOrderTask[]> {
    return this.fieldService.getWorkOrderTasks(user.organization_id, workOrderId);
  }

  // ==================== Technician Endpoints ====================

  @Post('technicians')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Create technician' })
  @ApiResponse({ status: 201, description: 'Technician created', type: Technician })
  async createTechnician(
    @CurrentUser() user: ReqUser,
    @Body() body: {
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
    return this.fieldService.createTechnician(user.organization_id, body);
  }

  @Get('technicians')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'List technicians' })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: TechnicianStatus })
  @ApiQuery({ name: 'employment_type', required: false, isArray: true, enum: TechnicianEmploymentType })
  @ApiQuery({ name: 'department', required: false })
  @ApiQuery({ name: 'team', required: false })
  @ApiQuery({ name: 'skill_name', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTechnicians(
    @CurrentUser() user: ReqUser,
    @Query() query: __decoratedTypes0.TechnicianFilters,
  ): Promise<{ items: Technician[]; total: number }> {
    return this.fieldService.getTechnicians(user.organization_id, query);
  }

  @Get('technicians/:id')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'Get technician by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getTechnician(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Technician | null> {
    return this.fieldService.getTechnicianById(user.organization_id, id);
  }

  @Put('technicians/:id')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Update technician' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateTechnician(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Pick<Technician,
      'title' | 'department' | 'team' | 'employment_type' | 'manager_id' |
      'contact_info' | 'address' | 'working_hours' | 'service_area' | 'vehicle' |
      'certifications' | 'licenses' | 'insurances' | 'hourly_rate' | 'overtime_rate' |
      'currency' | 'preferences' | 'metadata' | 'status'
    >>,
  ): Promise<Technician> {
    return this.fieldService.updateTechnician(user.organization_id, id, body);
  }

  @Put('technicians/:id/availability')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Update technician availability' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateTechnicianAvailability(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Technician['availability']>,
  ): Promise<Technician> {
    return this.fieldService.updateTechnicianAvailability(user.organization_id, id, body);
  }

  // ==================== Schedule Endpoints ====================

  @Post('schedules')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Create schedule' })
  @ApiResponse({ status: 201, description: 'Schedule created', type: Schedule })
  async createSchedule(
    @CurrentUser() user: ReqUser,
    @Body() body: {
      technician_id: string;
      date: Date;
      type?: ScheduleType;
      end_date?: Date;
      recurrence?: Schedule['recurrence'];
      shifts: Schedule['shifts'];
    },
  ): Promise<Schedule> {
    return this.fieldService.createSchedule(user.organization_id, body);
  }

  @Get('schedules')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'List schedules' })
  @ApiQuery({ name: 'technician_id', required: false })
  @ApiQuery({ name: 'start_date', required: false })
  @ApiQuery({ name: 'end_date', required: false })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: ScheduleStatus })
  async listSchedules(
    @CurrentUser() user: ReqUser,
    @Query('technician_id') technicianId?: string,
    @Query('start_date') startDate?: Date,
    @Query('end_date') endDate?: Date,
    @Query('status') status?: ScheduleStatus[],
  ): Promise<Schedule[]> {
    return this.fieldService.getSchedules(user.organization_id, technicianId, startDate, endDate, status);
  }

  @Post('schedules/:id/publish')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Publish schedule' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async publishSchedule(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Schedule> {
    return this.fieldService.publishSchedule(user.organization_id, id);
  }

  // ==================== Dispatch Endpoints ====================

  @Post('dispatches')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Create dispatch' })
  @ApiResponse({ status: 201, description: 'Dispatch created', type: Dispatch })
  async createDispatch(
    @CurrentUser() user: ReqUser,
    @Body() body: __decoratedTypes1.DispatchOptions,
  ): Promise<Dispatch> {
    return this.dispatchService.createDispatch(user.organization_id, body);
  }

  @Get('dispatches')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'List dispatches' })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: DispatchStatus })
  @ApiQuery({ name: 'priority', required: false, isArray: true, enum: DispatchPriority })
  @ApiQuery({ name: 'technician_id', required: false })
  @ApiQuery({ name: 'work_order_id', required: false })
  @ApiQuery({ name: 'scheduled_after', required: false })
  @ApiQuery({ name: 'scheduled_before', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listDispatches(
    @CurrentUser() user: ReqUser,
    @Query() query: __decoratedTypes0.DispatchFilters,
  ): Promise<{ items: Dispatch[]; total: number }> {
    return this.dispatchService.getDispatches(user.organization_id, query);
  }

  @Put('dispatches/:id/status')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Update dispatch status' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateDispatchStatus(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      status: DispatchStatus;
      location?: { latitude: number; longitude: number; accuracy: number };
      notes?: string;
    },
  ): Promise<Dispatch> {
    return this.dispatchService.updateDispatchStatus(user.organization_id, id, body.status, body);
  }

  @Post('dispatches/:id/location')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Update dispatch location' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateDispatchLocation(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { latitude: number; longitude: number; accuracy: number; speed_kmh?: number; heading?: number },
  ): Promise<Dispatch> {
    return this.dispatchService.updateDispatchLocation(user.organization_id, id, body);
  }

  @Post('dispatches/:id/complete')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Complete dispatch' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async completeDispatch(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      completion_notes?: string;
      parts_used?: Dispatch['parts_used'];
      time_entries?: Dispatch['time_entries'];
      forms?: Dispatch['forms'];
    },
  ): Promise<Dispatch> {
    return this.dispatchService.completeDispatch(user.organization_id, id, body);
  }

  @Post('dispatches/:id/reassign')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Reassign dispatch' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async reassignDispatch(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: __decoratedTypes1.ReassignOptions,
  ): Promise<Dispatch> {
    return this.dispatchService.reassignDispatch(user.organization_id, { ...body, dispatchId: id });
  }

  @Post('dispatches/optimize-routes')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Optimize routes for multiple dispatches' })
  async optimizeRoutes(
    @CurrentUser() user: ReqUser,
    @Body() body: __decoratedTypes1.RouteOptimizationOptions,
  ) {
    return this.dispatchService.optimizeRoutes(user.organization_id, body);
  }

  @Get('dispatches/analytics')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'Get dispatch analytics' })
  @ApiQuery({ name: 'start', required: false })
  @ApiQuery({ name: 'end', required: false })
  async getDispatchAnalytics(
    @CurrentUser() user: ReqUser,
    @Query('start') start?: Date,
    @Query('end') end?: Date,
  ) {
    return this.dispatchService.getDispatchAnalytics(user.organization_id, start && end ? { start, end } : undefined);
  }

  // ==================== Service Contract Endpoints ====================

  @Post('contracts')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Create service contract' })
  @ApiResponse({ status: 201, description: 'Contract created', type: ServiceContract })
  async createServiceContract(
    @CurrentUser() user: ReqUser,
    @Body() body: {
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
    return this.fieldService.createServiceContract(user.organization_id, body);
  }

  @Get('contracts')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'List service contracts' })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: ServiceContractStatus })
  async listServiceContracts(
    @CurrentUser() user: ReqUser,
    @Query('status') status?: ServiceContractStatus[],
  ): Promise<ServiceContract[]> {
    return this.fieldService.getServiceContracts(user.organization_id, status);
  }

  // ==================== SLA Endpoints ====================

  @Post('slas')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Create SLA' })
  @ApiResponse({ status: 201, description: 'SLA created', type: Sla })
  async createSla(
    @CurrentUser() user: ReqUser,
    @Body() body: {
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
    return this.fieldService.createSla(user.organization_id, body);
  }

  @Get('slas')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'List SLAs' })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: SlaStatus })
  async listSlas(
    @CurrentUser() user: ReqUser,
    @Query('status') status?: SlaStatus[],
  ): Promise<Sla[]> {
    return this.fieldService.getSlas(user.organization_id, status);
  }

  // ==================== Scheduling Optimization ====================

  @Post('scheduling/optimize')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Optimize schedule for date' })
  async optimizeSchedule(
    @CurrentUser() user: ReqUser,
    @Body() body: __decoratedTypes2.SchedulingOptions,
  ) {
    return this.schedulingService.optimizeSchedule(user.organization_id, body);
  }

  @Post('scheduling/recurring')
  @Roles(...FIELD_SERVICE_ROLES)
  @ApiOperation({ summary: 'Create recurring schedule' })
  async createRecurringSchedule(
    @CurrentUser() user: ReqUser,
    @Body() body: __decoratedTypes2.RecurringScheduleOptions,
  ): Promise<Schedule[]> {
    return this.schedulingService.createRecurringSchedule(user.organization_id, body);
  }

  @Get('scheduling/conflicts')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'Detect schedule conflicts' })
  @ApiQuery({ name: 'date', required: true })
  async detectConflicts(
    @CurrentUser() user: ReqUser,
    @Query('date') date: Date,
  ) {
    return this.schedulingService.detectConflicts(user.organization_id, date);
  }

  // ==================== Technician Analytics ====================

  @Get('technicians/performance')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'Get technician performance' })
  @ApiQuery({ name: 'technicianId', required: false })
  @ApiQuery({ name: 'start', required: false })
  @ApiQuery({ name: 'end', required: false })
  async getTechnicianPerformance(
    @CurrentUser() user: ReqUser,
    @Query('technicianId') technicianId?: string,
    @Query('start') start?: Date,
    @Query('end') end?: Date,
  ) {
    return this.technicianService.getTechnicianPerformance(user.organization_id, {
      technicianId,
      dateRange: start && end ? { start, end } : undefined,
    });
  }

  @Get('technicians/skill-gaps')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'Analyze skill gaps' })
  @ApiQuery({ name: 'technicianId', required: false })
  async getSkillGaps(
    @CurrentUser() user: ReqUser,
    @Query('technicianId') technicianId?: string,
  ) {
    return this.technicianService.analyzeSkillGaps(user.organization_id, technicianId);
  }

  @Get('technicians/workload-forecast')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'Get workload forecast' })
  @ApiQuery({ name: 'start', required: true })
  @ApiQuery({ name: 'end', required: true })
  async getWorkloadForecast(
    @CurrentUser() user: ReqUser,
    @Query('start') start: Date,
    @Query('end') end: Date,
  ) {
    return this.technicianService.forecastWorkload(user.organization_id, { start, end });
  }

  @Get('technicians/certifications')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'Get certification tracker' })
  async getCertificationTracker(
    @CurrentUser() user: ReqUser,
  ) {
    return this.technicianService.getCertificationTracker(user.organization_id);
  }

  @Get('technicians/available')
  @Roles(...FIELD_SERVICE_READ_ROLES)
  @ApiOperation({ summary: 'Get available technicians' })
  @ApiQuery({ name: 'date', required: true })
  @ApiQuery({ name: 'skills', required: false, isArray: true })
  @ApiQuery({ name: 'latitude', required: false, type: Number })
  @ApiQuery({ name: 'longitude', required: false, type: Number })
  @ApiQuery({ name: 'radiusKm', required: false, type: Number })
  async getAvailableTechnicians(
    @CurrentUser() user: ReqUser,
    @Query('date') date: Date,
    @Query('skills') skills?: string[],
    @Query('latitude') latitude?: number,
    @Query('longitude') longitude?: number,
    @Query('radiusKm') radiusKm?: number,
  ) {
    return this.technicianService.getAvailableTechnicians(
      user.organization_id,
      date,
      skills,
      latitude && longitude ? { latitude, longitude, radiusKm } : undefined,
    );
  }
}
