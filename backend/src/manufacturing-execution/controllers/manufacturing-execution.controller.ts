import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ManufacturingExecutionService } from '../services/manufacturing-execution.service';
import { CreateWorkOrderDto, CreateOperationDto, CreateResourceDto, CreateMaterialTransactionDto, CreateQualityCheckDto, CreateProductionScheduleDto, CreateDowntimeEventDto, RecordQualityCheckResultDto } from '../dto/create-manufacturing.dto';
import { CurrentUser } from '../../auth/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Manufacturing Execution System (MES)')
@ApiBearerAuth()
@Controller(['api/v1/manufacturing-execution', 'api/v1/private/manufacturing-execution', 'manufacturing-execution'])
@UseGuards(JwtAuthGuard)
export class ManufacturingExecutionController {
  constructor(private readonly mesService: ManufacturingExecutionService) {}

  // ==================== Work Orders ====================

  @Post('work-orders')
  @ApiOperation({ summary: 'Create a new work order' })
  @ApiResponse({ status: 201, description: 'Work order created successfully' })
  async createWorkOrder(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createWorkOrderDto: CreateWorkOrderDto,
  ) {
    return this.mesService.createWorkOrder(organizationId, user.id, createWorkOrderDto);
  }

  @Get('work-orders')
  @ApiOperation({ summary: 'List work orders' })
  @ApiResponse({ status: 200, description: 'List of work orders' })
  async findWorkOrders(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('workOrderType') workOrderType?: string,
    @Query('productId') productId?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mesService.findWorkOrders(organizationId, {
      status: status as any,
      workOrderType: workOrderType as any,
      productId,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('work-orders/:workOrderId')
  @ApiOperation({ summary: 'Get work order by ID' })
  @ApiResponse({ status: 200, description: 'Work order details' })
  async findWorkOrderById(
    @OrganizationContext() organizationId: string,
    @Param('workOrderId') workOrderId: string,
  ) {
    return this.mesService.findWorkOrderById(organizationId, workOrderId);
  }

  @Post('work-orders/:workOrderId/release')
  @ApiOperation({ summary: 'Release work order' })
  @ApiResponse({ status: 200, description: 'Work order released successfully' })
  async releaseWorkOrder(
    @OrganizationContext() organizationId: string,
    @Param('workOrderId') workOrderId: string,
    @CurrentUser() user: User,
  ) {
    return this.mesService.releaseWorkOrder(organizationId, workOrderId, user.id);
  }

  @Post('work-orders/:workOrderId/start')
  @ApiOperation({ summary: 'Start work order' })
  @ApiResponse({ status: 200, description: 'Work order started successfully' })
  async startWorkOrder(
    @OrganizationContext() organizationId: string,
    @Param('workOrderId') workOrderId: string,
  ) {
    return this.mesService.startWorkOrder(organizationId, workOrderId);
  }

  @Post('work-orders/:workOrderId/complete')
  @ApiOperation({ summary: 'Complete work order' })
  @ApiResponse({ status: 200, description: 'Work order completed successfully' })
  async completeWorkOrder(
    @OrganizationContext() organizationId: string,
    @Param('workOrderId') workOrderId: string,
  ) {
    return this.mesService.completeWorkOrder(organizationId, workOrderId);
  }

  @Post('work-orders/:workOrderId/close')
  @ApiOperation({ summary: 'Close work order' })
  @ApiResponse({ status: 200, description: 'Work order closed successfully' })
  async closeWorkOrder(
    @OrganizationContext() organizationId: string,
    @Param('workOrderId') workOrderId: string,
    @CurrentUser() user: User,
  ) {
    return this.mesService.closeWorkOrder(organizationId, workOrderId, user.id);
  }

  // ==================== Operations ====================

  @Post('work-orders/:workOrderId/operations')
  @ApiOperation({ summary: 'Create a new operation' })
  @ApiResponse({ status: 201, description: 'Operation created successfully' })
  async createOperation(
    @OrganizationContext() organizationId: string,
    @Param('workOrderId') workOrderId: string,
    @Body() createOperationDto: CreateOperationDto,
  ) {
    return this.mesService.createOperation(organizationId, workOrderId, createOperationDto);
  }

  @Get('work-orders/:workOrderId/operations')
  @ApiOperation({ summary: 'List operations for a work order' })
  @ApiResponse({ status: 200, description: 'List of operations' })
  async findOperations(
    @Param('workOrderId') workOrderId: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mesService.findOperations(workOrderId, {
      status: status as any,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('operations/:operationId/start')
  @ApiOperation({ summary: 'Start operation' })
  @ApiResponse({ status: 200, description: 'Operation started successfully' })
  async startOperation(
    @Param('operationId') operationId: string,
    @Body('operatorId') operatorId?: string,
  ) {
    return this.mesService.startOperation(operationId, operatorId);
  }

  @Post('operations/:operationId/complete')
  @ApiOperation({ summary: 'Complete operation' })
  @ApiResponse({ status: 200, description: 'Operation completed successfully' })
  async completeOperation(
    @Param('operationId') operationId: string,
    @Body() body: { completedQuantity: number; actualParameters?: Record<string, any> },
  ) {
    return this.mesService.completeOperation(operationId, body.completedQuantity, body.actualParameters);
  }

  // ==================== Resources ====================

  @Post('resources')
  @ApiOperation({ summary: 'Create a new resource' })
  @ApiResponse({ status: 201, description: 'Resource created successfully' })
  async createResource(
    @OrganizationContext() organizationId: string,
    @Body() createResourceDto: CreateResourceDto,
  ) {
    return this.mesService.createResource(organizationId, createResourceDto);
  }

  @Get('resources')
  @ApiOperation({ summary: 'List resources' })
  @ApiResponse({ status: 200, description: 'List of resources' })
  async findResources(
    @OrganizationContext() organizationId: string,
    @Query('resourceType') resourceType?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mesService.findResources(organizationId, {
      resourceType: resourceType as any,
      status,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('resources/:resourceId')
  @ApiOperation({ summary: 'Get resource by ID' })
  @ApiResponse({ status: 200, description: 'Resource details' })
  async findResourceById(
    @OrganizationContext() organizationId: string,
    @Param('resourceId') resourceId: string,
  ) {
    return this.mesService.findResourceById(organizationId, resourceId);
  }

  @Put('resources/:resourceId/status')
  @ApiOperation({ summary: 'Update resource status' })
  @ApiResponse({ status: 200, description: 'Resource status updated successfully' })
  async updateResourceStatus(
    @OrganizationContext() organizationId: string,
    @Param('resourceId') resourceId: string,
    @Body() body: { status: string },
  ) {
    return this.mesService.updateResourceStatus(organizationId, resourceId, body.status);
  }

  // ==================== Material Transactions ====================

  @Post('material-transactions')
  @ApiOperation({ summary: 'Create a material transaction' })
  @ApiResponse({ status: 201, description: 'Material transaction created successfully' })
  async createMaterialTransaction(
    @OrganizationContext() organizationId: string,
    @Body() createMaterialTransactionDto: CreateMaterialTransactionDto,
  ) {
    return this.mesService.createMaterialTransaction(organizationId, createMaterialTransactionDto);
  }

  @Get('material-transactions')
  @ApiOperation({ summary: 'List material transactions' })
  @ApiResponse({ status: 200, description: 'List of material transactions' })
  async findMaterialTransactions(
    @OrganizationContext() organizationId: string,
    @Query('workOrderId') workOrderId?: string,
    @Query('productId') productId?: string,
    @Query('transactionType') transactionType?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mesService.findMaterialTransactions(organizationId, {
      workOrderId,
      productId,
      transactionType: transactionType as any,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  // ==================== Quality Checks ====================

  @Post('quality-checks')
  @ApiOperation({ summary: 'Create a quality check' })
  @ApiResponse({ status: 201, description: 'Quality check created successfully' })
  async createQualityCheck(
    @OrganizationContext() organizationId: string,
    @Body() createQualityCheckDto: CreateQualityCheckDto,
  ) {
    return this.mesService.createQualityCheck(organizationId, createQualityCheckDto);
  }

  @Get('quality-checks')
  @ApiOperation({ summary: 'List quality checks' })
  @ApiResponse({ status: 200, description: 'List of quality checks' })
  async findQualityChecks(
    @OrganizationContext() organizationId: string,
    @Query('workOrderId') workOrderId?: string,
    @Query('operationId') operationId?: string,
    @Query('checkType') checkType?: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mesService.findQualityChecks(organizationId, {
      workOrderId,
      operationId,
      checkType: checkType as any,
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('quality-checks/:qualityCheckId/result')
  @ApiOperation({ summary: 'Record quality check result' })
  @ApiResponse({ status: 200, description: 'Quality check result recorded successfully' })
  async recordQualityCheckResult(
    @Param('qualityCheckId') qualityCheckId: string,
    @CurrentUser() user: User,
    @Body() recordDto: RecordQualityCheckResultDto,
  ) {
    return this.mesService.recordQualityCheckResult(
      qualityCheckId,
      user.id,
      recordDto.actualResults,
      recordDto.measuredValues,
      recordDto.status as any,
      recordDto.nonconformances,
    );
  }

  // ==================== Production Schedules ====================

  @Post('production-schedules')
  @ApiOperation({ summary: 'Create a production schedule' })
  @ApiResponse({ status: 201, description: 'Production schedule created successfully' })
  async createProductionSchedule(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createProductionScheduleDto: CreateProductionScheduleDto,
  ) {
    return this.mesService.createProductionSchedule(organizationId, user.id, createProductionScheduleDto);
  }

  @Get('production-schedules')
  @ApiOperation({ summary: 'List production schedules' })
  @ApiResponse({ status: 200, description: 'List of production schedules' })
  async findProductionSchedules(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mesService.findProductionSchedules(organizationId, {
      status,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('production-schedules/:scheduleId/publish')
  @ApiOperation({ summary: 'Publish production schedule' })
  @ApiResponse({ status: 200, description: 'Production schedule published successfully' })
  async publishProductionSchedule(
    @OrganizationContext() organizationId: string,
    @Param('scheduleId') scheduleId: string,
    @CurrentUser() user: User,
  ) {
    return this.mesService.publishProductionSchedule(organizationId, scheduleId, user.id);
  }

  // ==================== Downtime Events ====================

  @Post('downtime-events')
  @ApiOperation({ summary: 'Create a downtime event' })
  @ApiResponse({ status: 201, description: 'Downtime event created successfully' })
  async createDowntimeEvent(
    @OrganizationContext() organizationId: string,
    @Body() createDowntimeEventDto: CreateDowntimeEventDto,
  ) {
    return this.mesService.createDowntimeEvent(organizationId, createDowntimeEventDto);
  }

  @Post('downtime-events/:eventId/end')
  @ApiOperation({ summary: 'End downtime event' })
  @ApiResponse({ status: 200, description: 'Downtime event ended successfully' })
  async endDowntimeEvent(
    @Param('eventId') eventId: string,
    @Body() body: { endTime: string; comments?: string },
  ) {
    return this.mesService.endDowntimeEvent(eventId, new Date(body.endTime), body.comments);
  }

  @Get('downtime-events')
  @ApiOperation({ summary: 'List downtime events' })
  @ApiResponse({ status: 200, description: 'List of downtime events' })
  async findDowntimeEvents(
    @OrganizationContext() organizationId: string,
    @Query('resourceId') resourceId?: string,
    @Query('workOrderId') workOrderId?: string,
    @Query('category') category?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mesService.findDowntimeEvents(organizationId, {
      resourceId,
      workOrderId,
      category,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  // ==================== OEE Metrics ====================

  @Post('oee/calculate')
  @ApiOperation({ summary: 'Calculate OEE for a resource' })
  @ApiResponse({ status: 201, description: 'OEE calculated successfully' })
  async calculateOEE(
    @OrganizationContext() organizationId: string,
    @Body() body: { resourceId: string; date: string },
  ) {
    return this.mesService.calculateOEE(organizationId, body.resourceId, new Date(body.date));
  }

  @Get('oee/metrics')
  @ApiOperation({ summary: 'List OEE metrics' })
  @ApiResponse({ status: 200, description: 'List of OEE metrics' })
  async findOEEMetrics(
    @OrganizationContext() organizationId: string,
    @Query('resourceId') resourceId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mesService.findOEEMetrics(organizationId, {
      resourceId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }
}