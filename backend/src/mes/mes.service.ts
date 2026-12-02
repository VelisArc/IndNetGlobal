import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThan, MoreThan, IsNull } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  WorkOrder,
  WorkOrderStatus,
  WorkOrderType,
  WorkOrderPriority,
  Routing,
  RoutingStep,
  WorkCenter,
  WorkCenterCalendar,
  WorkOrderRouting,
  WorkOrderOperation,
  RoutingStepStatus,
  WorkOrderMaterial,
  OperationMaterial,
  MaterialTransaction,
  MaterialTransactionType,
  WorkOrderLabor,
  OperationLabor,
  QualityInspection,
  QualityGateStatus,
  OeeRecord,
  DowntimeEvent,
  MachineStatus,
} from './entities/mes.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { Warehouse } from '../inventory/entities';
import { InventoryItem } from '../inventory/entities';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';
import { InventoryService } from '../inventory/inventory.service';

export interface CreateWorkOrderDto {
  name: string;
  description?: string;
  type: WorkOrderType;
  productId: string;
  productVariantId?: string;
  plannedQuantity: number;
  plannedStartDate?: Date;
  plannedEndDate?: Date;
  warehouseId?: string;
  priority?: WorkOrderPriority;
  metadata?: Record<string, any>;
  customFields?: Record<string, any>;
}

export interface CreateRoutingDto {
  name: string;
  description?: string;
  productId: string;
  productVariantId?: string;
  baseQuantity?: number;
  steps: Array<{
    sequence: number;
    stepNumber: string;
    name: string;
    description?: string;
    workCenterId: string;
    setupTimeMinutes?: number;
    runTimePerUnitMinutes?: number;
    queueTimeMinutes?: number;
    moveTimeMinutes?: number;
    waitTimeMinutes?: number;
    isParallel?: boolean;
    parallelGroupId?: string;
    instructions?: Record<string, any>;
    qualityRequirements?: Record<string, any>;
    toolingRequirements?: Record<string, any>;
  }>;
}

export interface WorkOrderFilter {
  status?: WorkOrderStatus;
  type?: WorkOrderType;
  productId?: string;
  warehouseId?: string;
  priority?: WorkOrderPriority;
  dateFrom?: Date;
  dateTo?: Date;
}

@Injectable()
export class MesService {
  private readonly logger = new Logger(MesService.name);

  constructor(
    @InjectRepository(WorkOrder)
    private readonly workOrderRepo: Repository<WorkOrder>,
    @InjectRepository(Routing)
    private readonly routingRepo: Repository<Routing>,
    @InjectRepository(RoutingStep)
    private readonly routingStepRepo: Repository<RoutingStep>,
    @InjectRepository(WorkCenter)
    private readonly workCenterRepo: Repository<WorkCenter>,
    @InjectRepository(WorkCenterCalendar)
    private readonly calendarRepo: Repository<WorkCenterCalendar>,
    @InjectRepository(WorkOrderRouting)
    private readonly woRoutingRepo: Repository<WorkOrderRouting>,
    @InjectRepository(WorkOrderOperation)
    private readonly woOperationRepo: Repository<WorkOrderOperation>,
    @InjectRepository(WorkOrderMaterial)
    private readonly woMaterialRepo: Repository<WorkOrderMaterial>,
    @InjectRepository(OperationMaterial)
    private readonly opMaterialRepo: Repository<OperationMaterial>,
    @InjectRepository(MaterialTransaction)
    private readonly materialTxnRepo: Repository<MaterialTransaction>,
    @InjectRepository(WorkOrderLabor)
    private readonly woLaborRepo: Repository<WorkOrderLabor>,
    @InjectRepository(OperationLabor)
    private readonly opLaborRepo: Repository<OperationLabor>,
    @InjectRepository(QualityInspection)
    private readonly qualityRepo: Repository<QualityInspection>,
    @InjectRepository(OeeRecord)
    private readonly oeeRepo: Repository<OeeRecord>,
    @InjectRepository(DowntimeEvent)
    private readonly downtimeRepo: Repository<DowntimeEvent>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(InventoryItem)
    private readonly inventoryItemRepo: Repository<InventoryItem>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly inventoryService: InventoryService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  // ==================== WORK ORDER MANAGEMENT ====================

  async createWorkOrder(
    organizationId: string,
    userId: string,
    data: CreateWorkOrderDto,
  ): Promise<WorkOrder> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const product = await this.productRepo.findOneByOrFail({ id: data.productId });

    // Generate work order number
    const count = await this.workOrderRepo.count({ where: { organization_id: organizationId } });
    const woNumber = `WO-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;

    const workOrder = this.workOrderRepo.create({
      work_order_number: woNumber,
      name: data.name,
      description: data.description,
      type: data.type,
      status: WorkOrderStatus.DRAFT,
      priority: data.priority,
      product_id: data.productId,
      product_variant_id: data.productVariantId,
      planned_quantity: data.plannedQuantity,
      planned_start_date: data.plannedStartDate,
      planned_end_date: data.plannedEndDate,
      warehouse_id: data.warehouseId,
      organization_id: organizationId,
      created_by_id: userId,
      metadata: data.metadata,
      custom_fields: data.customFields,
    });

    const saved = await this.workOrderRepo.save(workOrder);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'work_order.create',
      entityType: 'work_order',
      entityId: saved.id,
      metadata: { work_order_number: woNumber, product_id: data.productId },
    });

    this.eventEmitter.emit('mes.work_order.created', { workOrder: saved });
    return saved;
  }

  async getWorkOrder(organizationId: string, work_order_id: string): Promise<WorkOrder> {
    const workOrder = await this.workOrderRepo.findOne({
      where: { id: work_order_id, organization_id: organizationId },
      relations: [
        'product',
        'warehouse',
        'createdBy',
        'releasedBy',
        'closedBy',
        'routings',
        'materials',
        'operations',
        'labor',
        'qualityInspections',
      ],
    });
    if (!workOrder) throw new NotFoundException('Work order not found');
    return workOrder;
  }

  async listWorkOrders(organizationId: string, filters: WorkOrderFilter = {}): Promise<WorkOrder[]> {
    const qb = this.workOrderRepo
      .createQueryBuilder('wo')
      .where('wo.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('wo.product', 'product')
      .leftJoinAndSelect('wo.warehouse', 'warehouse');

    if (filters.status) qb.andWhere('wo.status = :status', { status: filters.status });
    if (filters.type) qb.andWhere('wo.type = :type', { type: filters.type });
    if (filters.productId) qb.andWhere('wo.product_id = :productId', { product_id: filters.productId });
    if (filters.warehouseId) qb.andWhere('wo.warehouse_id = :warehouseId', { warehouse_id: filters.warehouseId });
    if (filters.priority) qb.andWhere('wo.priority = :priority', { priority: filters.priority });
    if (filters.dateFrom) qb.andWhere('wo.planned_start_date >= :dateFrom', { dateFrom: filters.dateFrom });
    if (filters.dateTo) qb.andWhere('wo.planned_start_date <= :dateTo', { dateTo: filters.dateTo });

    return qb.orderBy('wo.created_at', 'DESC').getMany();
  }

  async updateWorkOrder(
    organizationId: string,
    userId: string,
    workOrderId: string,
    updates: Partial<CreateWorkOrderDto>,
  ): Promise<WorkOrder> {
    const workOrder = await this.getWorkOrder(organizationId, workOrderId);
    if (![WorkOrderStatus.DRAFT, WorkOrderStatus.PLANNED].includes(workOrder.status)) {
      throw new BadRequestException('Only draft or planned work orders can be edited');
    }
    if (updates.plannedQuantity !== undefined && (!Number.isFinite(updates.plannedQuantity) || updates.plannedQuantity <= 0)) {
      throw new BadRequestException('plannedQuantity must be a positive number');
    }

    const fields: Partial<Record<keyof CreateWorkOrderDto, keyof WorkOrder>> = {
      name: 'name',
      description: 'description',
      type: 'type',
      productVariantId: 'product_variant_id',
      plannedQuantity: 'planned_quantity',
      plannedStartDate: 'planned_start_date',
      plannedEndDate: 'planned_end_date',
      warehouseId: 'warehouse_id',
      priority: 'priority',
      metadata: 'metadata',
      customFields: 'custom_fields',
    };
    for (const [dtoField, entityField] of Object.entries(fields)) {
      if (updates[dtoField as keyof CreateWorkOrderDto] !== undefined) {
        (workOrder as any)[entityField] = updates[dtoField as keyof CreateWorkOrderDto];
      }
    }

    const saved = await this.workOrderRepo.save(workOrder);
    await this.auditService.log({
      organizationId,
      userId,
      action: 'work_order.update',
      entityType: 'work_order',
      entityId: saved.id,
      metadata: { changedFields: Object.keys(updates) },
    });
    this.eventEmitter.emit('mes.work_order.updated', { workOrder: saved });
    return saved;
  }

  async releaseWorkOrder(
    organizationId: string,
    userId: string,
    work_order_id: string,
  ): Promise<WorkOrder> {
    const workOrder = await this.getWorkOrder(organizationId, work_order_id);

    if (workOrder.status !== WorkOrderStatus.DRAFT && workOrder.status !== WorkOrderStatus.PLANNED) {
      throw new BadRequestException('Only draft or planned work orders can be released');
    }

    // Find and assign routing
    const routing = await this.routingRepo.findOne({
      where: {
        product_id: workOrder.product_id,
        is_active: true,
      },
      order: { version: 'DESC' },
      relations: ['steps'],
    });

    if (routing) {
      await this.assignRoutingToWorkOrder(workOrder, routing, userId);
    }

    workOrder.status = WorkOrderStatus.RELEASED;
    workOrder.released_by_id = userId;
    workOrder.actual_start_date = new Date();

    const saved = await this.workOrderRepo.save(workOrder);

    // Create work order operations from routing steps
    if (routing) {
      await this.createWorkOrderOperations(saved, routing, userId);
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'work_order.release',
      entityType: 'work_order',
      entityId: work_order_id,
      metadata: { work_order_number: workOrder.work_order_number },
    });

    this.eventEmitter.emit('mes.work_order.released', { workOrder: saved });
    return saved;
  }

  private async assignRoutingToWorkOrder(
    workOrder: WorkOrder,
    routing: Routing,
    userId: string,
  ): Promise<void> {
    const woRouting = this.woRoutingRepo.create({
      work_order_id: workOrder.id,
      routing_id: routing.id,
      routing_version: routing.version,
    });
    await this.woRoutingRepo.save(woRouting);
  }

  private async createWorkOrderOperations(
    workOrder: WorkOrder,
    routing: Routing,
    userId: string,
  ): Promise<void> {
    const woRouting = await this.woRoutingRepo.findOne({
      where: { work_order_id: workOrder.id },
    });

    const operations: Partial<WorkOrderOperation>[] = routing.steps.map((step, index) => ({
      work_order_id: workOrder.id,
      work_order_routing_id: woRouting?.id,
      routing_step_id: step.id,
      sequence: step.sequence,
      operation_number: `OP-${String(index + 1).padStart(3, '0')}`,
      name: step.name,
      work_center_id: step.work_center_id,
      status: RoutingStepStatus.PENDING,
      planned_setup_time: step.setup_time_minutes,
      planned_run_time: step.run_time_per_unit_minutes * workOrder.planned_quantity,
      quantity_completed: 0,
      quantity_scrapped: 0,
      quantity_rework: 0,
    }));

    await this.woOperationRepo.save(operations);
  }

  async startOperation(
    organizationId: string,
    userId: string,
    operation_id: string,
  ): Promise<WorkOrderOperation> {
    const operation = await this.woOperationRepo.findOne({
      where: { id: operation_id },
      relations: ['workOrder', 'workCenter'],
    });
    if (!operation) throw new NotFoundException('Operation not found');
    if (operation.workOrder.organization_id !== organizationId) {
      throw new ForbiddenException('Access denied');
    }

    if (operation.status !== RoutingStepStatus.PENDING && operation.status !== RoutingStepStatus.QUEUED) {
      throw new BadRequestException('Operation cannot be started in current status');
    }

    operation.status = RoutingStepStatus.IN_PROGRESS;
    operation.actual_start_date = new Date();
    operation.assigned_to_id = userId;

    const saved = await this.woOperationRepo.save(operation);

    // Update work order status if needed
    await this.updateWorkOrderStatus(operation.work_order_id);

    // Issue materials for this operation
    await this.issueMaterialsForOperation(organizationId, userId, operation);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'operation.start',
      entityType: 'work_order_operation',
      entityId: operation_id,
    });

    this.eventEmitter.emit('mes.operation.started', { operation: saved });
    return saved;
  }

  async completeOperation(
    organizationId: string,
    userId: string,
    operation_id: string,
    data: {
      quantity_completed: number;
      quantityScrapped?: number;
      quantityRework?: number;
      actualSetupTime?: number;
      actualRunTime?: number;
      notes?: string;
    },
  ): Promise<WorkOrderOperation> {
    const operation = await this.woOperationRepo.findOne({
      where: { id: operation_id },
      relations: ['workOrder'],
    });
    if (!operation) throw new NotFoundException('Operation not found');
    if (operation.workOrder.organization_id !== organizationId) {
      throw new ForbiddenException('Access denied');
    }

    operation.status = RoutingStepStatus.COMPLETED;
    operation.actual_end_date = new Date();
    operation.quantity_completed = data.quantity_completed;
    operation.quantity_scrapped = data.quantityScrapped || 0;
    operation.quantity_rework = data.quantityRework || 0;
    operation.actual_setup_time = data.actualSetupTime || 0;
    operation.actual_run_time = data.actualRunTime || 0;
    operation.notes = data.notes;

    const saved = await this.woOperationRepo.save(operation);

    // Update work order quantities
    await this.updateWorkOrderQuantities(operation.work_order_id);

    // Check if all operations are complete
    await this.updateWorkOrderStatus(operation.work_order_id);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'operation.complete',
      entityType: 'work_order_operation',
      entityId: operation_id,
      metadata: { quantity_completed: data.quantity_completed },
    });

    this.eventEmitter.emit('mes.operation.completed', { operation: saved });
    return saved;
  }

  private async updateWorkOrderQuantities(workOrderId: string): Promise<void> {
    const operations = await this.woOperationRepo.find({ where: { work_order_id: workOrderId } });
    const totalCompleted = operations.reduce((sum, op) => sum + Number(op.quantity_completed), 0);
    const totalScrapped = operations.reduce((sum, op) => sum + Number(op.quantity_scrapped), 0);
    const totalRework = operations.reduce((sum, op) => sum + Number(op.quantity_rework), 0);

    await this.workOrderRepo.update(workOrderId, {
      completed_quantity: totalCompleted,
      scrapped_quantity: totalScrapped,
      rework_quantity: totalRework,
    });
  }

  private async updateWorkOrderStatus(workOrderId: string): Promise<void> {
    const operations = await this.woOperationRepo.find({ where: { work_order_id: workOrderId } });
    const workOrder = await this.workOrderRepo.findOneByOrFail({ id: workOrderId });

    const allCompleted = operations.every((op) => op.status === RoutingStepStatus.COMPLETED);
    const anyInProgress = operations.some((op) => op.status === RoutingStepStatus.IN_PROGRESS);
    const anyFailed = operations.some((op) => op.status === RoutingStepStatus.FAILED);

    let newStatus = workOrder.status;
    if (allCompleted && operations.length > 0) {
      newStatus = WorkOrderStatus.COMPLETED;
      workOrder.actual_end_date = new Date();
    } else if (anyInProgress) {
      newStatus = WorkOrderStatus.IN_PROGRESS;
    } else if (anyFailed) {
      newStatus = WorkOrderStatus.ON_HOLD;
    }

    if (newStatus !== workOrder.status) {
      await this.workOrderRepo.update(workOrderId, { status: newStatus });
    }
  }

  private async issueMaterialsForOperation(
    organizationId: string,
    userId: string,
    operation: WorkOrderOperation,
  ): Promise<void> {
    const materials = await this.woMaterialRepo.find({
      where: { work_order_id: operation.work_order_id },
    });

    for (const material of materials) {
      const opMaterial = this.opMaterialRepo.create({
        operation_id: operation.id,
        work_order_material_id: material.id,
      });
      await this.opMaterialRepo.save(opMaterial);

      // Create material transaction
      await this.createMaterialTransaction(organizationId, userId, {
        workOrderId: operation.work_order_id,
        operationId: operation.id,
        productId: material.product_id,
        warehouseId: operation.workOrder.warehouse_id,
        transactionType: MaterialTransactionType.ISSUE,
        quantity: material.planned_quantity,
      });
    }
  }

  async createMaterialTransaction(
    organizationId: string,
    userId: string,
    data: {
      workOrderId?: string;
      operationId?: string;
      productId: string;
      warehouseId: string;
      toWarehouseId?: string;
      inventoryItemId?: string;
      transactionType: MaterialTransactionType;
      quantity: number;
      unitCost?: number;
      referenceNumber?: string;
      notes?: string;
    },
  ): Promise<MaterialTransaction> {
    const totalCost = data.unitCost ? data.quantity * data.unitCost : null;

    const transaction = this.materialTxnRepo.create({
      organization_id: organizationId,
      work_order_id: data.workOrderId,
      operation_id: data.operationId,
      product_id: data.productId,
      inventory_item_id: data.inventoryItemId,
      warehouse_id: data.warehouseId,
      to_warehouse_id: data.toWarehouseId,
      transaction_type: data.transactionType,
      quantity: data.quantity,
      unit_cost: data.unitCost,
      total_cost: totalCost,
      transaction_date: new Date(),
      created_by_id: userId,
      reference_number: data.referenceNumber,
      notes: data.notes,
    });

    const saved = await this.materialTxnRepo.save(transaction);

    // Update inventory
    if (data.inventoryItemId) {
      await this.inventoryService.createStockAdjustment(
        {
          warehouseId: data.warehouseId,
          adjustment_type: data.transactionType,
          reason: `MES: ${data.transactionType}`,
          adjustments: [
            {
              item_id: data.inventoryItemId,
              quantity_change:
                data.transactionType === MaterialTransactionType.ISSUE
                  ? -Math.abs(data.quantity)
                  : Math.abs(data.quantity),
              reason: `MES: ${data.transactionType}`,
            },
          ],
          performed_by: userId,
        },
        userId,
        organizationId,
      );
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'material_transaction.create',
      entityType: 'material_transaction',
      entityId: saved.id,
      metadata: { transaction_type: data.transactionType, quantity: data.quantity },
    });

    return saved;
  }

  // ==================== ROUTING MANAGEMENT ====================

  async createRouting(
    organizationId: string,
    userId: string,
    data: CreateRoutingDto,
  ): Promise<Routing> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const product = await this.productRepo.findOneByOrFail({ id: data.productId });

    const count = await this.routingRepo.count({ where: { organization_id: organizationId } });
    const routingNumber = `RTG-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;

    const routing = this.routingRepo.create({
      routing_number: routingNumber,
      name: data.name,
      description: data.description,
      product_id: data.productId,
      product_variant_id: data.productVariantId,
      version: 1,
      is_active: false,
      base_quantity: data.baseQuantity,
      organization_id: organizationId,
      created_by_id: userId,
    });

    const saved = await this.routingRepo.save(routing);

    // Create routing steps
    const steps = data.steps.map((step) =>
      this.routingStepRepo.create({
        routing_id: saved.id,
        sequence: step.sequence,
        step_number: step.stepNumber,
        name: step.name,
        description: step.description,
        work_center_id: step.workCenterId,
        setup_time_minutes: step.setupTimeMinutes,
        run_time_per_unit_minutes: step.runTimePerUnitMinutes,
        queue_time_minutes: step.queueTimeMinutes,
        move_time_minutes: step.moveTimeMinutes,
        wait_time_minutes: step.waitTimeMinutes,
        is_parallel: step.isParallel,
        parallel_group_id: step.parallelGroupId,
        instructions: step.instructions,
        quality_requirements: step.qualityRequirements,
        tooling_requirements: step.toolingRequirements,
      }),
    );
    await this.routingStepRepo.save(steps);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'routing.create',
      entityType: 'routing',
      entityId: saved.id,
      metadata: { routingNumber, product_id: data.productId },
    });

    return saved;
  }

  async activateRouting(
    organizationId: string,
    userId: string,
    routing_id: string,
  ): Promise<Routing> {
    const routing = await this.routingRepo.findOne({
      where: { id: routing_id, organization_id: organizationId },
    });
    if (!routing) throw new NotFoundException('Routing not found');

    // Deactivate other routings for same product
    await this.routingRepo.update(
      { product_id: routing.product_id, is_active: true, organization_id: organizationId },
      { is_active: false },
    );

    routing.is_active = true;
    routing.approved_by_id = userId;
    routing.approved_at = new Date();

    const saved = await this.routingRepo.save(routing);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'routing.activate',
      entityType: 'routing',
      entityId: routing_id,
    });

    return saved;
  }

  async getRouting(organizationId: string, routing_id: string): Promise<Routing> {
    const routing = await this.routingRepo.findOne({
      where: { id: routing_id, organization_id: organizationId },
      relations: ['steps', 'steps.workCenter', 'product'],
    });
    if (!routing) throw new NotFoundException('Routing not found');
    return routing;
  }

  async getActiveRoutingForProduct(organizationId: string, productId: string): Promise<Routing | null> {
    return this.routingRepo.findOne({
      where: { product_id: productId, organization_id: organizationId, is_active: true },
      relations: ['steps', 'steps.workCenter'],
    });
  }

  // ==================== WORK CENTER MANAGEMENT ====================

  async createWorkCenter(
    organizationId: string,
    userId: string,
    data: {
      code: string;
      name: string;
      description?: string;
      type?: string;
      capacityPerHour?: number;
      efficiencyFactor?: number;
      utilizationTarget?: number;
      warehouseId?: string;
      capabilities?: Record<string, any>;
      schedule?: Record<string, any>;
    },
  ): Promise<WorkCenter> {
    const workCenter = this.workCenterRepo.create({
      code: data.code,
      name: data.name,
      description: data.description,
      type: data.type,
      status: MachineStatus.IDLE,
      capacity_per_hour: data.capacityPerHour,
      efficiency_factor: data.efficiencyFactor,
      utilization_target: data.utilizationTarget,
      warehouse_id: data.warehouseId,
      capabilities: data.capabilities,
      schedule: data.schedule,
      organization_id: organizationId,
    });

    const saved = await this.workCenterRepo.save(workCenter);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'work_center.create',
      entityType: 'work_center',
      entityId: saved.id,
      metadata: { code: saved.code },
    });

    return saved;
  }

  async updateWorkCenterStatus(
    organizationId: string,
    work_center_id: string,
    status: MachineStatus,
  ): Promise<WorkCenter> {
    const workCenter = await this.workCenterRepo.findOne({
      where: { id: work_center_id, organization_id: organizationId },
    });
    if (!workCenter) throw new NotFoundException('Work center not found');

    workCenter.status = status;
    return this.workCenterRepo.save(workCenter);
  }

  async getWorkCenter(organizationId: string, work_center_id: string): Promise<WorkCenter> {
    const workCenter = await this.workCenterRepo.findOne({
      where: { id: work_center_id, organization_id: organizationId },
      relations: ['warehouse', 'calendars'],
    });
    if (!workCenter) throw new NotFoundException('Work center not found');
    return workCenter;
  }

  async listWorkCenters(organizationId: string, status?: MachineStatus): Promise<WorkCenter[]> {
    const qb = this.workCenterRepo
      .createQueryBuilder('wc')
      .where('wc.organization_id = :organizationId', { organizationId });
    if (status) qb.andWhere('wc.status = :status', { status });
    return qb.orderBy('wc.name').getMany();
  }

  // ==================== OEE & DOWNTIME ====================

  async recordOee(
    organizationId: string,
    data: {
      work_center_id: string;
      date: Date;
      plannedProductionTime: number;
      actualProductionTime: number;
      downtime: number;
      idealRunTime: number;
      totalCount: number;
      goodCount: number;
      qualityCount: number;
      downtimeReasons?: Record<string, any>;
    },
  ): Promise<OeeRecord> {
    const availability = data.plannedProductionTime > 0
      ? (data.actualProductionTime / data.plannedProductionTime) * 100
      : 0;
    const performance = data.actualProductionTime > 0
      ? (data.idealRunTime / data.actualProductionTime) * 100
      : 0;
    const quality = data.totalCount > 0
      ? (data.goodCount / data.totalCount) * 100
      : 0;
    const oee = (availability * performance * quality) / 10000;

    const oeeRecord = this.oeeRepo.create({
      work_center_id: data.work_center_id,
      date: data.date,
      planned_production_time: data.plannedProductionTime,
      actual_production_time: data.actualProductionTime,
      downtime: data.downtime,
      ideal_run_time: data.idealRunTime,
      total_count: data.totalCount,
      good_count: data.goodCount,
      quality_count: data.qualityCount,
      downtime_reasons: data.downtimeReasons,
      organization_id: organizationId,
      availability,
      performance,
      quality,
      oee,
    });

    return this.oeeRepo.save(oeeRecord);
  }

  async recordDowntime(
    organizationId: string,
    data: {
      work_center_id: string;
      operationId?: string;
      reasonCode: string;
      reasonDescription: string;
      notes?: string;
      startTime: Date;
      endTime?: Date;
      isPlanned?: boolean;
    },
  ): Promise<DowntimeEvent> {
    const durationMinutes = data.endTime
      ? (data.endTime.getTime() - data.startTime.getTime()) / 60000
      : null;

    const downtime = this.downtimeRepo.create({
      work_center_id: data.work_center_id,
      operation_id: data.operationId,
      reason_code: data.reasonCode,
      reason_description: data.reasonDescription,
      notes: data.notes,
      start_time: data.startTime,
      end_time: data.endTime,
      is_planned: data.isPlanned,
      organization_id: organizationId,
      duration_minutes: durationMinutes,
    });

    return this.downtimeRepo.save(downtime);
  }

  async getOeeReport(
    organizationId: string,
    work_center_id: string,
    dateFrom: Date,
    dateTo: Date,
  ): Promise<OeeRecord[]> {
    return this.oeeRepo.find({
      where: {
        organization_id: organizationId,
        work_center_id: work_center_id,
        date: Between(dateFrom, dateTo),
      },
      order: { date: 'ASC' },
    });
  }

  // ==================== QUALITY INSPECTIONS ====================

  async createQualityInspection(
    organizationId: string,
    userId: string,
    data: {
      workOrderId?: string;
      operationId?: string;
      inspectionNumber: string;
      name: string;
      description?: string;
      criteria: Record<string, any>;
      sampleSize: number;
      inspectorId?: string;
    },
  ): Promise<QualityInspection> {
    const inspection = this.qualityRepo.create({
      work_order_id: data.workOrderId,
      operation_id: data.operationId,
      inspection_number: data.inspectionNumber,
      name: data.name,
      description: data.description,
      criteria: data.criteria,
      sample_size: data.sampleSize,
      inspector_id: data.inspectorId,
      organization_id: organizationId,
      status: QualityGateStatus.PENDING,
    });

    const saved = await this.qualityRepo.save(inspection);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'quality_inspection.create',
      entityType: 'quality_inspection',
      entityId: saved.id,
    });

    return saved;
  }

  async performQualityInspection(
    organizationId: string,
    userId: string,
    inspectionId: string,
    data: {
      results: Record<string, any>;
      passedQuantity: number;
      failedQuantity: number;
      status: QualityGateStatus;
      notes?: string;
    },
  ): Promise<QualityInspection> {
    const inspection = await this.qualityRepo.findOne({
      where: { id: inspectionId, organization_id: organizationId },
    });
    if (!inspection) throw new NotFoundException('Quality inspection not found');

    inspection.results = data.results;
    inspection.passed_quantity = data.passedQuantity;
    inspection.failed_quantity = data.failedQuantity;
    inspection.status = data.status;
    inspection.notes = data.notes;
    inspection.inspector_id = userId;
    inspection.inspection_date = new Date();

    const saved = await this.qualityRepo.save(inspection);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'quality_inspection.perform',
      entityType: 'quality_inspection',
      entityId: inspectionId,
      metadata: { status: data.status, passed: data.passedQuantity, failed: data.failedQuantity },
    });

    return saved;
  }

  // ==================== QUERY HELPERS ====================

  async getWorkOrderMaterialTransactions(
    organizationId: string,
    work_order_id: string,
  ): Promise<MaterialTransaction[]> {
    return this.materialTxnRepo.find({
      where: { work_order_id: work_order_id, organization_id: organizationId },
      order: { transaction_date: 'DESC' },
    });
  }

  async getWorkOrderQualityInspections(
    organizationId: string,
    work_order_id: string,
  ): Promise<QualityInspection[]> {
    return this.qualityRepo.find({
      where: { work_order_id: work_order_id, organization_id: organizationId },
      order: { inspection_date: 'DESC' },
    });
  }

  async getDowntimeEvents(
    organizationId: string,
    work_center_id: string,
    dateFrom?: Date,
    dateTo?: Date,
  ): Promise<DowntimeEvent[]> {
    const qb = this.downtimeRepo
      .createQueryBuilder('dt')
      .where('dt.organization_id = :organization_id', { organization_id: organizationId })
      .andWhere('dt.work_center_id = :work_center_id', { work_center_id });

    if (dateFrom) qb.andWhere('dt.start_time >= :dateFrom', { dateFrom });
    if (dateTo) qb.andWhere('dt.start_time <= :dateTo', { dateTo });

    return qb.orderBy('dt.start_time', 'DESC').getMany();
  }

  // ==================== LABOR TRACKING ====================

  async recordLabor(
    organizationId: string,
    userId: string,
    data: {
      workOrderId?: string;
      operationId?: string;
      userId: string;
      date: Date;
      hoursWorked: number;
      overtimeHours?: number;
      hourlyRate?: number;
      activity?: string;
    },
  ): Promise<WorkOrderLabor | OperationLabor> {
    if (data.workOrderId) {
      const labor = this.woLaborRepo.create({
        work_order_id: data.workOrderId,
        user_id: data.userId,
        date: data.date,
        hours_worked: data.hoursWorked,
        overtime_hours: data.overtimeHours,
        hourly_rate: data.hourlyRate,
        activity: data.activity,
      });
      return this.woLaborRepo.save(labor);
    } else if (data.operationId) {
      const labor = this.opLaborRepo.create({
        operation_id: data.operationId,
        user_id: data.userId,
        date: data.date,
        hours_worked: data.hoursWorked,
        overtime_hours: data.overtimeHours,
        hourly_rate: data.hourlyRate,
        activity: data.activity,
      });
      return this.opLaborRepo.save(labor);
    }
    throw new BadRequestException('Either workOrderId or operationId is required');
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async generateDailyOee(): Promise<void> {
    this.logger.log('Generating daily OEE records...');
    // Implementation would aggregate downtime events and production data
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkStaleOperations(): Promise<void> {
    const staleOperations = await this.woOperationRepo
      .createQueryBuilder('op')
      .where('op.status = :status', { status: RoutingStepStatus.IN_PROGRESS })
      .andWhere('op.actual_start_date < :threshold', {
        threshold: new Date(Date.now() - 24 * 60 * 60 * 1000),
      })
      .getMany();

    for (const op of staleOperations) {
      this.logger.warn(`Stale operation detected: ${op.id}`);
      this.eventEmitter.emit('mes.operation.stale', { operation: op });
    }
  }
}
