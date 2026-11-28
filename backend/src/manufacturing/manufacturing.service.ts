import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  WorkOrder,
  WorkOrderStatus,
  WorkOrderType,
  WorkOrderPriority,
} from './entities/work-order.entity';
import {
  WorkOrderOperation,
  OperationStatus,
  OperationType,
  WorkOrderOperationLabor,
  WorkOrderOperationMaterial,
} from './entities/work-order-operation.entity';
import {
  WorkCenter,
  WorkCenterCapacity,
  WorkCenterMaintenance,
  WorkCenterStatus,
  WorkCenterType,
} from './entities/work-center.entity';
import {
  Routing,
  RoutingStatus,
  RoutingType,
  RoutingOperation,
  RoutingOperationResource,
} from './entities/routing.entity';
import {
  ProductionSchedule,
  ScheduleStatus,
  ScheduleType,
  ProductionScheduleEntry,
  CapacityRequirement,
} from './entities/production-schedule.entity';
import { Organization } from '../iam/entities/organization.entity';
import { Product } from '../catalog/entities/product.entity';
import { Warehouse } from '../wms/entities/warehouse.entity';
import { User } from '../iam/entities/user.entity';
import { BomItem } from '../procurement/entities/bom-item.entity';
import { InventoryItem } from '../inventory/entities';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

export interface CreateWorkOrderDto {
  work_order_number?: string;
  type: WorkOrderType;
  priority: WorkOrderPriority;
  product_id: string;
  product_variant_id?: string;
  planned_quantity: number;
  warehouse_id: string;
  bom_id?: string;
  bom_version?: number;
  planned_start_date?: Date;
  planned_end_date?: Date;
  assigned_to_id?: string;
  description?: string;
  notes?: string;
  specifications?: Record<string, any>;
  is_make_to_order?: boolean;
  sales_order_id?: string;
  sales_order_number?: string;
  parent_work_order_id?: string;
}

export interface CreateWorkOrderOperationDto {
  work_order_id: string;
  sequence: number;
  name: string;
  description?: string;
  type: OperationType;
  work_center_id?: string;
  assigned_to_id?: string;
  planned_setup_time_minutes?: number;
  planned_run_time_per_unit_minutes?: number;
  planned_queue_time_minutes?: number;
  planned_move_time_minutes?: number;
  planned_wait_time_minutes?: number;
  planned_quantity?: number;
  planned_start_date?: Date;
  planned_end_date?: Date;
  setup_instructions?: Record<string, any>;
  process_instructions?: Record<string, any>;
  quality_checkpoints?: Record<string, any>;
  tooling_requirements?: Record<string, any>;
  dependencies?: string[];
  is_critical_path?: boolean;
  is_milestone?: boolean;
}

export interface CreateWorkCenterDto {
  code: string;
  name: string;
  description?: string;
  work_center_type: WorkCenterType;
  warehouse_id?: string;
  parent_work_center_id?: string;
  capacity_units?: number;
  capacity_uom?: string;
  efficiency_factor?: number;
  utilization_target?: number;
  setup_time_factor?: number;
  hourly_rate?: number;
  currency?: string;
  overhead_rate_per_hour?: number;
  is_schedulable?: boolean;
  is_bottleneck?: boolean;
  requires_operator?: boolean;
  min_operators?: number;
  max_operators?: number;
  capabilities?: Record<string, any>;
  specifications?: Record<string, any>;
  maintenance_schedule?: Record<string, any>;
  calendar?: Record<string, any>;
  shifts?: Record<string, any>;
  supervisor_id?: string;
}

export interface CreateRoutingDto {
  code: string;
  name: string;
  description?: string;
  routing_type: RoutingType;
  product_id: string;
  product_variant_id?: string;
  base_quantity?: number;
  base_uom?: string;
  operations: CreateRoutingOperationDto[];
  effective_from?: Date;
  effective_to?: Date;
}

export interface CreateRoutingOperationDto {
  sequence: number;
  name: string;
  description?: string;
  operation_type: string;
  work_center_id?: string;
  alternate_work_center_id?: string;
  setup_time_minutes?: number;
  run_time_per_unit_minutes?: number;
  queue_time_minutes?: number;
  move_time_minutes?: number;
  wait_time_minutes?: number;
  labor_hours_per_unit?: number;
  crew_size?: number;
  overhead_rate_per_hour?: number;
  yield_percentage?: number;
  scrap_percentage?: number;
  is_critical?: boolean;
  is_milestone?: boolean;
  is_optional?: boolean;
  is_outsourced?: boolean;
  supplier_id?: string;
  setup_instructions?: Record<string, any>;
  process_instructions?: Record<string, any>;
  quality_requirements?: Record<string, any>;
  tooling_requirements?: Record<string, any>;
  dependencies?: string[];
}

export interface CreateProductionScheduleDto {
  schedule_number?: string;
  name: string;
  schedule_type: ScheduleType;
  work_center_id?: string;
  start_date: Date;
  end_date: Date;
  scheduling_parameters?: Record<string, any>;
  work_order_ids?: string[];
}

export interface ScheduleWorkOrdersDto {
  schedule_id: string;
  work_order_ids: string[];
  scheduling_method?: 'FINITE' | 'INFINITE' | 'BACKWARD' | 'FORWARD';
  optimization_objective?: 'MINIMIZE_MAKESPAN' | 'MAXIMIZE_UTILIZATION' | 'MINIMIZE_LATENESS' | 'BALANCE_LOAD';
}

@Injectable()
export class ManufacturingService {
  private readonly logger = new Logger(ManufacturingService.name);

  constructor(
    @InjectRepository(WorkOrder)
    private readonly workOrderRepo: Repository<WorkOrder>,
    @InjectRepository(WorkOrderOperation)
    private readonly workOrderOperationRepo: Repository<WorkOrderOperation>,
    @InjectRepository(WorkOrderOperationLabor)
    private readonly workOrderOperationLaborRepo: Repository<WorkOrderOperationLabor>,
    @InjectRepository(WorkOrderOperationMaterial)
    private readonly workOrderOperationMaterialRepo: Repository<WorkOrderOperationMaterial>,
    @InjectRepository(WorkCenter)
    private readonly workCenterRepo: Repository<WorkCenter>,
    @InjectRepository(WorkCenterCapacity)
    private readonly workCenterCapacityRepo: Repository<WorkCenterCapacity>,
    @InjectRepository(WorkCenterMaintenance)
    private readonly workCenterMaintenanceRepo: Repository<WorkCenterMaintenance>,
    @InjectRepository(Routing)
    private readonly routingRepo: Repository<Routing>,
    @InjectRepository(RoutingOperation)
    private readonly routingOperationRepo: Repository<RoutingOperation>,
    @InjectRepository(RoutingOperationResource)
    private readonly routingOperationResourceRepo: Repository<RoutingOperationResource>,
    @InjectRepository(ProductionSchedule)
    private readonly productionScheduleRepo: Repository<ProductionSchedule>,
    @InjectRepository(ProductionScheduleEntry)
    private readonly productionScheduleEntryRepo: Repository<ProductionScheduleEntry>,
    @InjectRepository(CapacityRequirement)
    private readonly capacityRequirementRepo: Repository<CapacityRequirement>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(BomItem)
    private readonly bomRepo: Repository<BomItem>,
    @InjectRepository(InventoryItem)
    private readonly inventoryItemRepo: Repository<InventoryItem>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationService,
  ) {}

  // ==================== WORK ORDER MANAGEMENT ====================

  async createWorkOrder(organizationId: string, userId: string, dto: CreateWorkOrderDto): Promise<WorkOrder> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Validate organization
      const organization = await this.organizationRepo.findOne({ where: { id: organizationId } });
      if (!organization) {
        throw new NotFoundException('Organization not found');
      }

      // Validate product
      const product = await this.productRepo.findOne({ where: { id: dto.product_id, organization_id: organizationId } });
      if (!product) {
        throw new NotFoundException('Product not found');
      }

      // Validate warehouse
      const warehouse = await this.warehouseRepo.findOne({ where: { id: dto.warehouse_id, organization_id: organizationId } });
      if (!warehouse) {
        throw new NotFoundException('Warehouse not found');
      }

      // Validate BOM if provided
      let bom: BomItem | null = null;
      if (dto.bom_id) {
        bom = await this.bomRepo.findOne({
          where: { id: dto.bom_id },
          relations: ['blueprint'],
        });
        if (!bom || bom.blueprint?.organization_id !== organizationId) {
          throw new NotFoundException('BOM not found');
        }
      }

      // Validate assignee if provided
      let assignee: User | null = null;
      if (dto.assigned_to_id) {
        assignee = await this.userRepo.findOne({ where: { id: dto.assigned_to_id } });
        if (!assignee) {
          throw new NotFoundException('Assignee not found');
        }
      }

      // Generate work order number if not provided
      const workOrderNumber = dto.work_order_number || await this.generateWorkOrderNumber(organizationId);

      // Create work order
      const workOrder = this.workOrderRepo.create({
        work_order_number: workOrderNumber,
        type: dto.type,
        priority: dto.priority,
        product_id: dto.product_id,
        product_variant_id: dto.product_variant_id,
        planned_quantity: dto.planned_quantity,
        warehouse_id: dto.warehouse_id,
        bom_id: dto.bom_id,
        bom_version: dto.bom_version || (bom ? 1 : undefined),
        planned_start_date: dto.planned_start_date,
        planned_end_date: dto.planned_end_date,
        assigned_to_id: dto.assigned_to_id,
        description: dto.description,
        notes: dto.notes,
        specifications: dto.specifications,
        is_make_to_order: dto.is_make_to_order || false,
        sales_order_id: dto.sales_order_id,
        sales_order_number: dto.sales_order_number,
        parent_work_order_id: dto.parent_work_order_id,
        created_by_id: userId,
        organization_id: organizationId,
      });

      const savedWorkOrder = await queryRunner.manager.save(workOrder);

      // If BOM is provided, create operations from routing
      if (dto.bom_id && bom) {
        await this.createOperationsFromRouting(queryRunner, savedWorkOrder, organizationId, userId);
      }

      await queryRunner.commitTransaction();

      // Emit event
      this.eventEmitter.emit('manufacturing.work_order.created', {
        workOrder: savedWorkOrder,
        userId,
        organizationId,
      });

      // Audit
      await this.auditService.log({
        organization_id: organizationId,
        user_id: userId,
        action: 'CREATE',
        entity_type: 'WorkOrder',
        entity_id: savedWorkOrder.id,
        new_values: savedWorkOrder,
      });

      // Notify assignee
      if (assignee) {
        await this.notificationsService.sendNotification({
          organization_id: organizationId,
          user_ids: [assignee.id],
          title: 'New Work Order Assigned',
          message: `Work Order ${workOrderNumber} has been assigned to you`,
          type: 'INFO',
          metadata: { entity_type: 'WorkOrder', entity_id: savedWorkOrder.id },
        });
      }

      return savedWorkOrder;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async generateWorkOrderNumber(organizationId: string): Promise<string> {
    const prefix = 'WO';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.workOrderRepo.count({
      where: {
        organization_id: organizationId,
        work_order_number: `${prefix}-${dateStr}-%`,
      },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  private async createOperationsFromRouting(
    queryRunner: any,
    workOrder: WorkOrder,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    // Find active routing for the product
    const routing = await this.routingRepo.findOne({
      where: {
        product_id: workOrder.product_id,
        status: RoutingStatus.ACTIVE,
        organization_id: organizationId,
      },
      relations: ['operations'],
      order: { version: 'DESC' },
    });

    if (!routing || !routing.operations?.length) {
      this.logger.warn(`No active routing found for product ${workOrder.product_id}`);
      return;
    }

    // Create operations from routing
    const operations = routing.operations.map((op, index) => {
      const operation = this.workOrderOperationRepo.create({
        work_order_id: workOrder.id,
        sequence: op.sequence,
        name: op.name,
        description: op.description,
        type: op.operation_type as OperationType,
        work_center_id: op.work_center_id,
        planned_setup_time_minutes: op.setup_time_minutes,
        planned_run_time_per_unit_minutes: op.run_time_per_unit_minutes,
        planned_queue_time_minutes: op.queue_time_minutes,
        planned_move_time_minutes: op.move_time_minutes,
        planned_wait_time_minutes: op.wait_time_minutes,
        planned_quantity: workOrder.planned_quantity,
        planned_start_date: workOrder.planned_start_date,
        planned_end_date: workOrder.planned_end_date,
        setup_instructions: op.setup_instructions,
        process_instructions: op.process_instructions,
        quality_checkpoints: op.quality_requirements,
        tooling_requirements: op.tooling_requirements,
        dependencies: op.dependencies,
        is_critical_path: op.is_critical,
        is_milestone: op.is_milestone,
        organization_id: organizationId,
      });
      return operation;
    });

    await queryRunner.manager.save(operations);

    // Update work order with total operations
    workOrder.total_operations = operations.length;
    await queryRunner.manager.save(workOrder);
  }

  async getWorkOrder(organizationId: string, id: string): Promise<WorkOrder> {
    const workOrder = await this.workOrderRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['product', 'warehouse', 'bom', 'assigned_to', 'created_by', 'operations', 'operations.work_center', 'operations.assigned_to'],
    });

    if (!workOrder) {
      throw new NotFoundException('Work Order not found');
    }

    return workOrder;
  }

  async addOperationToWorkOrder(
    organizationId: string,
    workOrderId: string,
    userId: string,
    dto: CreateWorkOrderOperationDto,
  ): Promise<WorkOrderOperation> {
    const workOrder = await this.getWorkOrder(organizationId, workOrderId);
    if (dto.work_center_id) {
      const workCenter = await this.workCenterRepo.findOne({
        where: { id: dto.work_center_id, organization_id: organizationId },
      });
      if (!workCenter) throw new NotFoundException('Work center not found');
    }

    const operation = this.workOrderOperationRepo.create({
      ...dto,
      work_order_id: workOrder.id,
      planned_quantity: workOrder.planned_quantity,
      status: OperationStatus.PENDING,
      organization_id: organizationId,
    });
    const saved = await this.workOrderOperationRepo.save(operation);
    workOrder.total_operations = (workOrder.total_operations || 0) + 1;
    await this.workOrderRepo.save(workOrder);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'manufacturing.operation.created',
      resource_type: 'work_order_operation',
      resource_id: saved.id,
      metadata: { work_order_id: workOrder.id, sequence: saved.sequence },
    });
    this.eventEmitter.emit('manufacturing.work_order.operation.created', {
      operation: saved,
      workOrderId: workOrder.id,
      organizationId,
      userId,
    });
    return saved;
  }

  async getWorkOrders(
    organizationId: string,
    filters: {
      status?: WorkOrderStatus;
      type?: WorkOrderType;
      priority?: WorkOrderPriority;
      product_id?: string;
      warehouse_id?: string;
      assigned_to_id?: string;
      date_from?: Date;
      date_to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: WorkOrder[]; total: number; page: number; limit: number }> {
    const { status, type, priority, product_id, warehouse_id, assigned_to_id, date_from, date_to, page = 1, limit = 20 } = filters;

    const query = this.workOrderRepo.createQueryBuilder('wo')
      .where('wo.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('wo.product', 'product')
      .leftJoinAndSelect('wo.warehouse', 'warehouse')
      .leftJoinAndSelect('wo.assigned_to', 'assigned_to');

    if (status) query.andWhere('wo.status = :status', { status });
    if (type) query.andWhere('wo.type = :type', { type });
    if (priority) query.andWhere('wo.priority = :priority', { priority });
    if (product_id) query.andWhere('wo.product_id = :product_id', { product_id });
    if (warehouse_id) query.andWhere('wo.warehouse_id = :warehouse_id', { warehouse_id });
    if (assigned_to_id) query.andWhere('wo.assigned_to_id = :assigned_to_id', { assigned_to_id });
    if (date_from) query.andWhere('wo.planned_start_date >= :date_from', { date_from });
    if (date_to) query.andWhere('wo.planned_start_date <= :date_to', { date_to });

    query.orderBy('wo.planned_start_date', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();

    return { data, total, page, limit };
  }

  async updateWorkOrderStatus(
    organizationId: string,
    id: string,
    status: WorkOrderStatus,
    userId: string,
    notes?: string,
  ): Promise<WorkOrder> {
    const workOrder = await this.getWorkOrder(organizationId, id);

    const oldStatus = workOrder.status;
    const validTransitions = this.getValidStatusTransitions(oldStatus);

    if (!validTransitions.includes(status)) {
      throw new BadRequestException(`Invalid status transition from ${oldStatus} to ${status}`);
    }

    workOrder.status = status;
    workOrder.notes = notes ? `${workOrder.notes || ''}\n[${new Date().toISOString()}] ${userId}: ${notes}` : workOrder.notes;

    // Set timestamps based on status
    const now = new Date();
    switch (status) {
      case WorkOrderStatus.RELEASED:
        workOrder.released_at = now;
        workOrder.released_by_id = userId;
        break;
      case WorkOrderStatus.IN_PROGRESS:
        if (!workOrder.actual_start_date) {
          workOrder.actual_start_date = now;
        }
        break;
      case WorkOrderStatus.COMPLETED:
        workOrder.completed_at = now;
        workOrder.completed_by_id = userId;
        workOrder.actual_end_date = now;
        break;
      case WorkOrderStatus.CANCELLED:
        workOrder.actual_end_date = now;
        break;
    }

    const updated = await this.workOrderRepo.save(workOrder);

    // Emit event
    this.eventEmitter.emit('manufacturing.work_order.status_changed', {
      workOrder: updated,
      oldStatus,
      newStatus: status,
      userId,
      organizationId,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'UPDATE',
      entity_type: 'WorkOrder',
      entity_id: id,
      old_values: { status: oldStatus },
      new_values: { status },
    });

    // Notify assignee
    if (workOrder.assigned_to_id) {
      await this.notificationsService.sendNotification({
        organization_id: organizationId,
        user_ids: [workOrder.assigned_to_id],
        title: `Work Order ${workOrder.work_order_number} Status Changed`,
        message: `Status changed from ${oldStatus} to ${status}`,
        type: 'INFO',
        metadata: { entity_type: 'WorkOrder', entity_id: id },
      });
    }

    return updated;
  }

  private getValidStatusTransitions(currentStatus: WorkOrderStatus): WorkOrderStatus[] {
    const transitions: Record<WorkOrderStatus, WorkOrderStatus[]> = {
      [WorkOrderStatus.DRAFT]: [WorkOrderStatus.PLANNED, WorkOrderStatus.CANCELLED],
      [WorkOrderStatus.PLANNED]: [WorkOrderStatus.RELEASED, WorkOrderStatus.DRAFT, WorkOrderStatus.CANCELLED],
      [WorkOrderStatus.RELEASED]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.ON_HOLD, WorkOrderStatus.CANCELLED],
      [WorkOrderStatus.IN_PROGRESS]: [WorkOrderStatus.ON_HOLD, WorkOrderStatus.COMPLETED, WorkOrderStatus.CANCELLED],
      [WorkOrderStatus.ON_HOLD]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED],
      [WorkOrderStatus.COMPLETED]: [WorkOrderStatus.CLOSED],
      [WorkOrderStatus.CANCELLED]: [],
      [WorkOrderStatus.CLOSED]: [],
    };
    return transitions[currentStatus] || [];
  }

  async recordProduction(
    organizationId: string,
    workOrderId: string,
    operationId: string,
    userId: string,
    dto: {
      completed_quantity: number;
      scrap_quantity?: number;
      rework_quantity?: number;
      actual_start_date?: Date;
      actual_end_date?: Date;
      labor_hours?: number;
      notes?: string;
    },
  ): Promise<WorkOrderOperation> {
    const operation = await this.workOrderOperationRepo.findOne({
      where: { id: operationId, work_order_id: workOrderId },
      relations: ['work_order'],
    });

    if (!operation) {
      throw new NotFoundException('Operation not found');
    }

    if (operation.work_order.organization_id !== organizationId) {
      throw new ForbiddenException('Access denied');
    }

    const oldCompletedQty = operation.completed_quantity;
    const oldScrapQty = operation.scrap_quantity;

    operation.completed_quantity += dto.completed_quantity;
    operation.scrap_quantity += dto.scrap_quantity || 0;

    if (dto.actual_start_date && !operation.actual_start_date) {
      operation.actual_start_date = dto.actual_start_date;
      operation.started_by_id = userId;
    }

    if (dto.actual_end_date) {
      operation.actual_end_date = dto.actual_end_date;
      operation.completed_by_id = userId;
      operation.status = OperationStatus.COMPLETED;
    } else if (dto.actual_start_date && operation.status === OperationStatus.PENDING) {
      operation.status = OperationStatus.IN_PROGRESS;
    }

    // Record labor if provided
    if (dto.labor_hours && dto.labor_hours > 0) {
      const labor = this.workOrderOperationLaborRepo.create({
        operation_id: operation.id,
        user_id: userId,
        date: new Date(),
        hours: dto.labor_hours,
        hourly_rate: 0, // Would be fetched from user/employee record
        total_cost: 0,
        labor_type: 'DIRECT',
        description: dto.notes,
        organization_id: organizationId,
      });
      await this.workOrderOperationLaborRepo.save(labor);
    }

    const updated = await this.workOrderOperationRepo.save(operation);

    // Update work order progress
    await this.updateWorkOrderProgress(organizationId, workOrderId);

    // Emit event
    this.eventEmitter.emit('manufacturing.production.recorded', {
      operation: updated,
      workOrder: operation.work_order,
      userId,
      organizationId,
      quantities: {
        completed: dto.completed_quantity,
        scrap: dto.scrap_quantity,
        rework: dto.rework_quantity,
      },
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'PRODUCTION_RECORDED',
      entity_type: 'WorkOrderOperation',
      entity_id: operationId,
      old_values: { completed_quantity: oldCompletedQty, scrap_quantity: oldScrapQty },
      new_values: { completed_quantity: operation.completed_quantity, scrap_quantity: operation.scrap_quantity },
    });

    return updated;
  }

  private async updateWorkOrderProgress(organizationId: string, workOrderId: string): Promise<void> {
    const operations = await this.workOrderOperationRepo.find({
      where: { work_order_id: workOrderId },
    });

    const totalPlanned = operations.reduce((sum, op) => sum + op.planned_quantity, 0);
    const totalCompleted = operations.reduce((sum, op) => sum + op.completed_quantity, 0);
    const totalScrap = operations.reduce((sum, op) => sum + op.scrap_quantity, 0);
    const completedOps = operations.filter(op => op.status === OperationStatus.COMPLETED).length;
    const totalOps = operations.length;

    await this.workOrderRepo.update(workOrderId, {
      produced_quantity: totalCompleted,
      scrap_quantity: totalScrap,
      completed_operations: completedOps,
      total_operations: totalOps,
    });
  }

  // ==================== WORK CENTER MANAGEMENT ====================

  async createWorkCenter(organizationId: string, userId: string, dto: CreateWorkCenterDto): Promise<WorkCenter> {
    const workCenter = this.workCenterRepo.create({
      ...dto,
      organization_id: organizationId,
    });

    const saved = await this.workCenterRepo.save(workCenter);

    // Create initial capacity records for next 30 days
    await this.initializeWorkCenterCapacity(saved.id, organizationId);

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'WorkCenter',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  private async initializeWorkCenterCapacity(workCenterId: string, organizationId: string): Promise<void> {
    const workCenter = await this.workCenterRepo.findOne({ where: { id: workCenterId } });
    if (!workCenter) return;

    const capacities = [];
    const startDate = new Date();
    for (let i = 0; i < 30; i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + i);

      // Skip weekends for now (would use calendar)
      if (date.getDay() === 0 || date.getDay() === 6) continue;

      capacities.push(this.workCenterCapacityRepo.create({
        work_center_id: workCenterId,
        date,
        available_hours: workCenter.capacity_units * 8, // 8 hours per shift
        organization_id: organizationId,
      }));
    }

    await this.workCenterCapacityRepo.save(capacities);
  }

  async getWorkCenter(organizationId: string, id: string): Promise<WorkCenter> {
    const workCenter = await this.workCenterRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['warehouse', 'parent_work_center', 'supervisor', 'child_work_centers'],
    });

    if (!workCenter) {
      throw new NotFoundException('Work Center not found');
    }

    return workCenter;
  }

  async getWorkCenters(
    organizationId: string,
    filters: {
      status?: WorkCenterStatus;
      type?: WorkCenterType;
      warehouse_id?: string;
      is_schedulable?: boolean;
    } = {},
  ): Promise<WorkCenter[]> {
    const { status, type, warehouse_id, is_schedulable } = filters;

    const query = this.workCenterRepo.createQueryBuilder('wc')
      .where('wc.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('wc.warehouse', 'warehouse')
      .leftJoinAndSelect('wc.supervisor', 'supervisor');

    if (status) query.andWhere('wc.status = :status', { status });
    if (type) query.andWhere('wc.work_center_type = :type', { type });
    if (warehouse_id) query.andWhere('wc.warehouse_id = :warehouse_id', { warehouse_id });
    if (is_schedulable !== undefined) query.andWhere('wc.is_schedulable = :is_schedulable', { is_schedulable });

    return query.orderBy('wc.code', 'ASC').getMany();
  }

  async updateWorkCenterStatus(
    organizationId: string,
    id: string,
    status: WorkCenterStatus,
    userId: string,
  ): Promise<WorkCenter> {
    const workCenter = await this.getWorkCenter(organizationId, id);
    workCenter.status = status;

    const updated = await this.workCenterRepo.save(workCenter);

    // Emit event
    this.eventEmitter.emit('manufacturing.work_center.status_changed', {
      workCenter: updated,
      oldStatus: status,
      userId,
      organizationId,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'UPDATE',
      entity_type: 'WorkCenter',
      entity_id: id,
      old_values: { status },
      new_values: { status: updated.status },
    });

    return updated;
  }

  // ==================== ROUTING MANAGEMENT ====================

  async createRouting(organizationId: string, userId: string, dto: CreateRoutingDto): Promise<Routing> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Validate product
      const product = await this.productRepo.findOne({
        where: { id: dto.product_id, organization_id: organizationId },
      });
      if (!product) {
        throw new NotFoundException('Product not found');
      }

      // Check for existing routing with same code
      const existing = await this.routingRepo.findOne({
        where: { code: dto.code, organization_id: organizationId },
      });
      if (existing) {
        throw new BadRequestException('Routing with this code already exists');
      }

      // Create routing
      const routing = this.routingRepo.create({
        code: dto.code,
        name: dto.name,
        description: dto.description,
        routing_type: dto.routing_type,
        product_id: dto.product_id,
        product_variant_id: dto.product_variant_id,
        base_quantity: dto.base_quantity || 1,
        base_uom: dto.base_uom || 'EA',
        created_by_id: userId,
        organization_id: organizationId,
        effective_from: dto.effective_from,
        effective_to: dto.effective_to,
      });

      const savedRouting = await queryRunner.manager.save(routing);

      // Create operations
      if (dto.operations?.length) {
        const operations = dto.operations.map((op, index) => {
          const operation = this.routingOperationRepo.create({
            routing_id: savedRouting.id,
            sequence: op.sequence,
            name: op.name,
            description: op.description,
            operation_type: op.operation_type,
            work_center_id: op.work_center_id,
            alternate_work_center_id: op.alternate_work_center_id,
            setup_time_minutes: op.setup_time_minutes || 0,
            run_time_per_unit_minutes: op.run_time_per_unit_minutes || 0,
            queue_time_minutes: op.queue_time_minutes || 0,
            move_time_minutes: op.move_time_minutes || 0,
            wait_time_minutes: op.wait_time_minutes || 0,
            labor_hours_per_unit: op.labor_hours_per_unit || 0,
            crew_size: op.crew_size || 1,
            overhead_rate_per_hour: op.overhead_rate_per_hour || 0,
            yield_percentage: op.yield_percentage || 100,
            scrap_percentage: op.scrap_percentage || 0,
            is_critical: op.is_critical || false,
            is_milestone: op.is_milestone || false,
            is_optional: op.is_optional || false,
            is_outsourced: op.is_outsourced || false,
            supplier_id: op.supplier_id,
            setup_instructions: op.setup_instructions,
            process_instructions: op.process_instructions,
            quality_requirements: op.quality_requirements,
            tooling_requirements: op.tooling_requirements,
            dependencies: op.dependencies,
          });
          return operation;
        });

        await queryRunner.manager.save(operations);

        // Calculate totals
        savedRouting.total_setup_time_minutes = operations.reduce((sum, op) => sum + op.setup_time_minutes, 0);
        savedRouting.total_run_time_per_unit_minutes = operations.reduce((sum, op) => sum + op.run_time_per_unit_minutes, 0);
        savedRouting.total_lead_time_minutes = savedRouting.total_setup_time_minutes + savedRouting.total_run_time_per_unit_minutes * savedRouting.base_quantity;
        await queryRunner.manager.save(savedRouting);
      }

      await queryRunner.commitTransaction();

      // Audit
      await this.auditService.log({
        organization_id: organizationId,
        user_id: userId,
        action: 'CREATE',
        entity_type: 'Routing',
        entity_id: savedRouting.id,
        new_values: savedRouting,
      });

      return savedRouting;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getRouting(organizationId: string, id: string): Promise<Routing> {
    const routing = await this.routingRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['product', 'operations', 'operations.work_center', 'operations.alternate_work_center', 'created_by', 'approved_by'],
    });

    if (!routing) {
      throw new NotFoundException('Routing not found');
    }

    return routing;
  }

  async activateRouting(organizationId: string, id: string, userId: string): Promise<Routing> {
    const routing = await this.getRouting(organizationId, id);

    if (routing.status === RoutingStatus.ACTIVE) {
      throw new BadRequestException('Routing is already active');
    }

    // Deactivate other routings for same product
    await this.routingRepo.update(
      { product_id: routing.product_id, organization_id: organizationId, status: RoutingStatus.ACTIVE },
      { status: RoutingStatus.INACTIVE },
    );

    routing.status = RoutingStatus.ACTIVE;
    routing.approved_by_id = userId;
    routing.approved_at = new Date();

    const updated = await this.routingRepo.save(routing);

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'ACTIVATE',
      entity_type: 'Routing',
      entity_id: id,
      old_values: { status: RoutingStatus.DRAFT },
      new_values: { status: RoutingStatus.ACTIVE },
    });

    return updated;
  }

  // ==================== PRODUCTION SCHEDULING ====================

  async createProductionSchedule(
    organizationId: string,
    userId: string,
    dto: CreateProductionScheduleDto,
  ): Promise<ProductionSchedule> {
    const scheduleNumber = dto.schedule_number || await this.generateScheduleNumber(organizationId);

    const schedule = this.productionScheduleRepo.create({
      schedule_number: scheduleNumber,
      name: dto.name,
      schedule_type: dto.schedule_type,
      work_center_id: dto.work_center_id,
      start_date: dto.start_date,
      end_date: dto.end_date,
      scheduling_parameters: dto.scheduling_parameters,
      created_by_id: userId,
      organization_id: organizationId,
    });

    const saved = await this.productionScheduleRepo.save(schedule);

    // If work orders provided, schedule them
    if (dto.work_order_ids?.length) {
      await this.scheduleWorkOrders(organizationId, userId, {
        schedule_id: saved.id,
        work_order_ids: dto.work_order_ids,
      });
    }

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'ProductionSchedule',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  private async generateScheduleNumber(organizationId: string): Promise<string> {
    const prefix = 'PS';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.productionScheduleRepo.count({
      where: {
        organization_id: organizationId,
        schedule_number: `${prefix}-${dateStr}-%`,
      },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  async scheduleWorkOrders(
    organizationId: string,
    userId: string,
    dto: ScheduleWorkOrdersDto,
  ): Promise<ProductionScheduleEntry[]> {
    const schedule = await this.productionScheduleRepo.findOne({
      where: { id: dto.schedule_id, organization_id: organizationId },
    });

    if (!schedule) {
      throw new NotFoundException('Production Schedule not found');
    }

    if (schedule.status !== ScheduleStatus.DRAFT) {
      throw new BadRequestException('Can only schedule work orders on draft schedules');
    }

    const workOrders = await this.workOrderRepo.find({
      where: {
        id: In(dto.work_order_ids),
        organization_id: organizationId,
        status: In([WorkOrderStatus.PLANNED, WorkOrderStatus.RELEASED]),
      },
      relations: ['operations', 'operations.work_center'],
    });

    if (workOrders.length !== dto.work_order_ids.length) {
      throw new BadRequestException('Some work orders not found or not in schedulable status');
    }

    const entries: ProductionScheduleEntry[] = [];

    // Simple finite scheduling - first come first served
    // In production, this would use a proper scheduling algorithm
    let currentTime = new Date(schedule.start_date);

    for (const wo of workOrders) {
      for (const op of wo.operations) {
        if (op.status !== OperationStatus.PENDING && op.status !== OperationStatus.QUEUED) continue;

        const workCenter = op.work_center_id
          ? await this.workCenterRepo.findOne({ where: { id: op.work_center_id } })
          : null;

        const setupTime = op.planned_setup_time_minutes;
        const runTime = op.planned_run_time_per_unit_minutes * op.planned_quantity;
        const totalTime = setupTime + runTime + op.planned_queue_time_minutes + op.planned_move_time_minutes + op.planned_wait_time_minutes;

        const entry = this.productionScheduleEntryRepo.create({
          schedule_id: schedule.id,
          work_order_id: wo.id,
          operation_id: op.id,
          work_center_id: op.work_center_id,
          sequence: entries.length + 1,
          start_time: new Date(currentTime),
          end_time: new Date(currentTime.getTime() + totalTime * 60 * 1000),
          setup_time_minutes: setupTime,
          run_time_minutes: runTime,
          quantity: op.planned_quantity,
          status: 'SCHEDULED',
          organization_id: organizationId,
        });

        entries.push(entry);
        currentTime = new Date(currentTime.getTime() + totalTime * 60 * 1000);
      }
    }

    const savedEntries = await this.productionScheduleEntryRepo.save(entries);

    // Update schedule totals
    schedule.total_work_orders = workOrders.length;
    schedule.scheduled_work_orders = workOrders.length;
    schedule.total_planned_hours = entries.reduce((sum, e) => sum + e.duration_minutes, 0) / 60;
    await this.productionScheduleRepo.save(schedule);

    return savedEntries;
  }

  async publishSchedule(organizationId: string, id: string, userId: string): Promise<ProductionSchedule> {
    const schedule = await this.productionScheduleRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!schedule) {
      throw new NotFoundException('Production Schedule not found');
    }

    if (schedule.status !== ScheduleStatus.DRAFT) {
      throw new BadRequestException('Only draft schedules can be published');
    }

    schedule.status = ScheduleStatus.PUBLISHED;
    schedule.published_at = new Date();
    schedule.approved_by_id = userId;
    schedule.approved_at = new Date();

    const updated = await this.productionScheduleRepo.save(schedule);

    // Update work order statuses to RELEASED
    const entryWorkOrderIds = await this.productionScheduleEntryRepo
      .createQueryBuilder('entry')
      .select('DISTINCT entry.work_order_id', 'work_order_id')
      .where('entry.schedule_id = :scheduleId', { scheduleId: id })
      .getRawMany();

    if (entryWorkOrderIds.length > 0) {
      await this.workOrderRepo.update(
        { id: In(entryWorkOrderIds.map(e => e.work_order_id)) },
        { status: WorkOrderStatus.RELEASED, released_at: new Date(), released_by_id: userId },
      );
    }

    // Emit event
    this.eventEmitter.emit('manufacturing.schedule.published', {
      schedule: updated,
      userId,
      organizationId,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'PUBLISH',
      entity_type: 'ProductionSchedule',
      entity_id: id,
      old_values: { status: ScheduleStatus.DRAFT },
      new_values: { status: ScheduleStatus.PUBLISHED },
    });

    return updated;
  }

  async getCapacityRequirements(
    organizationId: string,
    workCenterId: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<CapacityRequirement[]> {
    return this.capacityRequirementRepo.find({
      where: {
        organization_id: organizationId,
        work_center_id: workCenterId,
        period_start: MoreThanOrEqual(periodStart),
        period_end: LessThanOrEqual(periodEnd),
      },
      order: { period_start: 'ASC' },
    });
  }

  async calculateCapacityLoad(
    organizationId: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<CapacityRequirement[]> {
    // Get all schedulable work centers
    const workCenters = await this.workCenterRepo.find({
      where: { organization_id: organizationId, is_schedulable: true, status: WorkCenterStatus.ACTIVE },
    });

    const requirements: CapacityRequirement[] = [];

    for (const wc of workCenters) {
      // Get scheduled hours from production schedule entries
      const scheduledHours = await this.productionScheduleEntryRepo
        .createQueryBuilder('entry')
        .select('SUM(entry.setup_time_minutes + entry.run_time_minutes) / 60', 'total_hours')
        .where('entry.work_center_id = :wcId', { wcId: wc.id })
        .andWhere('entry.start_time >= :periodStart', { periodStart })
        .andWhere('entry.start_time <= :periodEnd', { periodEnd })
        .andWhere('entry.status IN (:...statuses)', { statuses: ['SCHEDULED', 'DISPATCHED', 'IN_PROGRESS'] })
        .getRawOne();

      // Get available hours from capacity records
      const availableHours = await this.workCenterCapacityRepo
        .createQueryBuilder('cap')
        .select('SUM(cap.available_hours)', 'total_hours')
        .where('cap.work_center_id = :wcId', { wcId: wc.id })
        .andWhere('cap.date >= :periodStart', { periodStart: periodStart.toISOString().split('T')[0] })
        .andWhere('cap.date <= :periodEnd', { periodEnd: periodEnd.toISOString().split('T')[0] })
        .getRawOne();

      const required = parseFloat(scheduledHours?.total_hours || '0');
      const available = parseFloat(availableHours?.total_hours || '0');
      const loadPercentage = available > 0 ? (required / available) * 100 : 0;

      const req = this.capacityRequirementRepo.create({
        work_center_id: wc.id,
        period_start: periodStart,
        period_end: periodEnd,
        required_hours: required,
        available_hours: available,
        scheduled_hours: required,
        load_percentage: loadPercentage,
        organization_id: organizationId,
      });

      requirements.push(req);
    }

    return this.capacityRequirementRepo.save(requirements);
  }

  // ==================== ANALYTICS & REPORTING ====================

  async getWorkOrderMetrics(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any> {
    const workOrders = await this.workOrderRepo.find({
      where: {
        organization_id: organizationId,
        created_at: Between(dateFrom, dateTo),
      },
    });

    const total = workOrders.length;
    const completed = workOrders.filter(wo => wo.status === WorkOrderStatus.COMPLETED).length;
    const inProgress = workOrders.filter(wo => wo.status === WorkOrderStatus.IN_PROGRESS).length;
    const onHold = workOrders.filter(wo => wo.status === WorkOrderStatus.ON_HOLD).length;
    const cancelled = workOrders.filter(wo => wo.status === WorkOrderStatus.CANCELLED).length;
    const overdue = workOrders.filter(wo => wo.is_overdue).length;

    const avgCycleTime = completed > 0
      ? workOrders
          .filter(wo => wo.status === WorkOrderStatus.COMPLETED && wo.actual_start_date && wo.actual_end_date)
          .reduce((sum, wo) => sum + (wo.actual_end_date!.getTime() - wo.actual_start_date!.getTime()), 0) / completed / (1000 * 60 * 60 * 24)
      : 0;

    const totalPlannedQty = workOrders.reduce((sum, wo) => sum + wo.planned_quantity, 0);
    const totalProducedQty = workOrders.reduce((sum, wo) => sum + wo.produced_quantity, 0);
    const totalScrapQty = workOrders.reduce((sum, wo) => sum + wo.scrap_quantity, 0);

    const totalEstimatedCost = workOrders.reduce((sum, wo) => sum + wo.estimated_cost, 0);
    const totalActualCost = workOrders.reduce((sum, wo) => sum + wo.actual_cost, 0);

    return {
      summary: {
        total,
        completed,
        in_progress: inProgress,
        on_hold: onHold,
        cancelled,
        overdue,
        completion_rate: total > 0 ? (completed / total) * 100 : 0,
      },
      quantities: {
        planned: totalPlannedQty,
        produced: totalProducedQty,
        scrap: totalScrapQty,
        yield: totalPlannedQty > 0 ? (totalProducedQty / (totalProducedQty + totalScrapQty)) * 100 : 0,
      },
      costs: {
        estimated: totalEstimatedCost,
        actual: totalActualCost,
        variance: totalActualCost - totalEstimatedCost,
        variance_percentage: totalEstimatedCost > 0 ? ((totalActualCost - totalEstimatedCost) / totalEstimatedCost) * 100 : 0,
      },
      performance: {
        avg_cycle_time_days: Math.round(avgCycleTime * 100) / 100,
        on_time_delivery: total > 0 ? ((total - overdue) / total) * 100 : 100,
      },
    };
  }

  async getWorkCenterUtilization(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any[]> {
    const workCenters = await this.workCenterRepo.find({
      where: { organization_id: organizationId, is_schedulable: true },
    });

    const results = [];

    for (const wc of workCenters) {
      const capacityRecords = await this.workCenterCapacityRepo.find({
        where: {
          work_center_id: wc.id,
          date: Between(dateFrom, dateTo),
        },
      });

      const totalAvailable = capacityRecords.reduce((sum, c) => sum + c.available_hours, 0);
      const totalActual = capacityRecords.reduce((sum, c) => sum + c.actual_hours, 0);
      const totalPlanned = capacityRecords.reduce((sum, c) => sum + c.planned_hours, 0);
      const totalDowntime = capacityRecords.reduce((sum, c) => sum + c.downtime_hours, 0);

      results.push({
        work_center: {
          id: wc.id,
          code: wc.code,
          name: wc.name,
          type: wc.work_center_type,
        },
        period: { from: dateFrom, to: dateTo },
        metrics: {
          available_hours: totalAvailable,
          planned_hours: totalPlanned,
          actual_hours: totalActual,
          downtime_hours: totalDowntime,
          utilization_percentage: totalAvailable > 0 ? (totalActual / totalAvailable) * 100 : 0,
          schedule_adherence: totalPlanned > 0 ? (totalActual / totalPlanned) * 100 : 0,
          oee: totalAvailable > 0
            ? ((totalAvailable - totalDowntime) / totalAvailable) * (totalPlanned > 0 ? totalActual / totalPlanned : 0) * 100
            : 0,
        },
      });
    }

    return results;
  }
}
