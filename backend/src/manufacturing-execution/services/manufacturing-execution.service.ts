import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, ILike } from 'typeorm';
import { MESWorkOrder, WorkOrderStatus, WorkOrderType } from '../entities/manufacturing.entity';
import { MESWorkOrderOperation, OperationStatus } from '../entities/manufacturing.entity';
import { MESResource, ResourceType } from '../entities/manufacturing.entity';
import { MESMaterialTransaction, MaterialTransactionType } from '../entities/manufacturing.entity';
import { MESQualityCheck, QualityCheckType } from '../entities/manufacturing.entity';
import { MESProductionSchedule } from '../entities/manufacturing.entity';
import { MESDowntimeEvent } from '../entities/manufacturing.entity';
import { MESOEEMetrics } from '../entities/manufacturing.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { CreateWorkOrderDto, CreateOperationDto, CreateResourceDto, CreateMaterialTransactionDto, CreateQualityCheckDto, CreateProductionScheduleDto, CreateDowntimeEventDto } from '../dto/create-manufacturing.dto';

@Injectable()
export class ManufacturingExecutionService {
  constructor(
    @InjectRepository(MESWorkOrder)
    private readonly workOrderRepository: Repository<MESWorkOrder>,
    @InjectRepository(MESWorkOrderOperation)
    private readonly operationRepository: Repository<MESWorkOrderOperation>,
    @InjectRepository(MESResource)
    private readonly resourceRepository: Repository<MESResource>,
    @InjectRepository(MESMaterialTransaction)
    private readonly materialTransactionRepository: Repository<MESMaterialTransaction>,
    @InjectRepository(MESQualityCheck)
    private readonly qualityCheckRepository: Repository<MESQualityCheck>,
    @InjectRepository(MESProductionSchedule)
    private readonly productionScheduleRepository: Repository<MESProductionSchedule>,
    @InjectRepository(MESDowntimeEvent)
    private readonly downtimeEventRepository: Repository<MESDowntimeEvent>,
    @InjectRepository(MESOEEMetrics)
    private readonly oeeMetricsRepository: Repository<MESOEEMetrics>,
  ) {}

  // ==================== Work Orders ====================

  async createWorkOrder(
    organizationId: string,
    userId: string,
    createWorkOrderDto: CreateWorkOrderDto,
  ): Promise<MESWorkOrder> {
    // Generate work order number
    const count = await this.workOrderRepository.count({ where: { organizationId } });
    const workOrderNumber = `WO-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;

    const workOrder = this.workOrderRepository.create({
      ...createWorkOrderDto,
      organizationId,
      workOrderNumber,
      createdById: userId,
      status: WorkOrderStatus.PLANNED,
    });
    return this.workOrderRepository.save(workOrder);
  }

  async findWorkOrders(
    organizationId: string,
    filters: {
      status?: WorkOrderStatus;
      workOrderType?: WorkOrderType;
      productId?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: MESWorkOrder[]; total: number }> {
    const query = this.workOrderRepository
      .createQueryBuilder('wo')
      .where('wo.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('wo.product', 'product');

    if (filters.status) {
      query.andWhere('wo.status = :status', { status: filters.status });
    }
    if (filters.workOrderType) {
      query.andWhere('wo.workOrderType = :workOrderType', { workOrderType: filters.workOrderType });
    }
    if (filters.productId) {
      query.andWhere('wo.productId = :productId', { productId: filters.productId });
    }
    if (filters.search) {
      query.andWhere(
        '(wo.workOrderNumber ILIKE :search OR wo.product.name ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    query.orderBy('wo.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findWorkOrderById(organizationId: string, workOrderId: string): Promise<MESWorkOrder> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id: workOrderId, organizationId },
      relations: ['product', 'createdBy', 'releasedBy', 'operations', 'operations.resource', 'operations.operator', 'materialTransactions', 'qualityChecks'],
    });
    if (!workOrder) throw new NotFoundException('Work order not found');
    return workOrder;
  }

  async releaseWorkOrder(organizationId: string, workOrderId: string, userId: string): Promise<MESWorkOrder> {
    const workOrder = await this.findWorkOrderById(organizationId, workOrderId);
    
    if (workOrder.status !== WorkOrderStatus.PLANNED) {
      throw new BadRequestException('Only planned work orders can be released');
    }

    workOrder.status = WorkOrderStatus.RELEASED;
    workOrder.releasedById = userId;
    workOrder.releasedAt = new Date();
    workOrder.actualStartDate = new Date();
    
    return this.workOrderRepository.save(workOrder);
  }

  async startWorkOrder(organizationId: string, workOrderId: string): Promise<MESWorkOrder> {
    const workOrder = await this.findWorkOrderById(organizationId, workOrderId);
    
    if (workOrder.status !== WorkOrderStatus.RELEASED) {
      throw new BadRequestException('Only released work orders can be started');
    }

    workOrder.status = WorkOrderStatus.IN_PROGRESS;
    if (!workOrder.actualStartDate) workOrder.actualStartDate = new Date();
    
    return this.workOrderRepository.save(workOrder);
  }

  async completeWorkOrder(organizationId: string, workOrderId: string): Promise<MESWorkOrder> {
    const workOrder = await this.findWorkOrderById(organizationId, workOrderId);
    
    if (workOrder.status !== WorkOrderStatus.IN_PROGRESS) {
      throw new BadRequestException('Only in-progress work orders can be completed');
    }

    // Check if all operations are completed
    const incompleteOps = await this.operationRepository.count({
      where: { workOrderId, status: In([OperationStatus.PENDING, OperationStatus.IN_PROGRESS]) },
    });
    
    if (incompleteOps > 0) {
      throw new BadRequestException('All operations must be completed before completing the work order');
    }

    workOrder.status = WorkOrderStatus.COMPLETED;
    workOrder.actualEndDate = new Date();
    
    return this.workOrderRepository.save(workOrder);
  }

  async closeWorkOrder(organizationId: string, workOrderId: string, userId: string): Promise<MESWorkOrder> {
    const workOrder = await this.findWorkOrderById(organizationId, workOrderId);
    
    if (workOrder.status !== WorkOrderStatus.COMPLETED) {
      throw new BadRequestException('Only completed work orders can be closed');
    }

    workOrder.status = WorkOrderStatus.CLOSED;
    workOrder.closedById = userId;
    workOrder.closedAt = new Date();
    
    return this.workOrderRepository.save(workOrder);
  }

  // ==================== Operations ====================

  async createOperation(
    organizationId: string,
    workOrderId: string,
    createOperationDto: CreateOperationDto,
  ): Promise<MESWorkOrderOperation> {
    const workOrder = await this.findWorkOrderById(organizationId, workOrderId);
    
    const maxSequence = await this.operationRepository
      .createQueryBuilder('op')
      .where('op.workOrderId = :workOrderId', { workOrderId })
      .select('MAX(op.sequence)', 'maxSeq')
      .getRawOne();

    const sequence = (maxSequence?.maxSeq || 0) + 10;

    const operation = this.operationRepository.create({
      ...createOperationDto,
      workOrderId,
      sequence,
      status: OperationStatus.PENDING,
    });
    return this.operationRepository.save(operation);
  }

  async findOperations(
    workOrderId: string,
    filters: { status?: OperationStatus; page?: number; limit?: number } = {},
  ): Promise<{ data: MESWorkOrderOperation[]; total: number }> {
    const query = this.operationRepository
      .createQueryBuilder('op')
      .where('op.workOrderId = :workOrderId', { workOrderId })
      .leftJoinAndSelect('op.resource', 'resource')
      .leftJoinAndSelect('op.operator', 'operator');

    if (filters.status) {
      query.andWhere('op.status = :status', { status: filters.status });
    }

    query.orderBy('op.sequence', 'ASC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async startOperation(operationId: string, operatorId?: string): Promise<MESWorkOrderOperation> {
    const operation = await this.operationRepository.findOne({ where: { id: operationId } });
    if (!operation) throw new NotFoundException('Operation not found');

    if (operation.status !== OperationStatus.PENDING) {
      throw new BadRequestException('Only pending operations can be started');
    }

    operation.status = OperationStatus.IN_PROGRESS;
    operation.actualStartDate = new Date();
    if (operatorId) operation.operatorId = operatorId;
    
    return this.operationRepository.save(operation);
  }

  async completeOperation(
    operationId: string,
    completedQuantity: number,
    actualParameters?: Record<string, any>,
  ): Promise<MESWorkOrderOperation> {
    const operation = await this.operationRepository.findOne({ where: { id: operationId } });
    if (!operation) throw new NotFoundException('Operation not found');

    if (operation.status !== OperationStatus.IN_PROGRESS) {
      throw new BadRequestException('Only in-progress operations can be completed');
    }

    operation.status = OperationStatus.COMPLETED;
    operation.completedQuantity = completedQuantity;
    operation.actualEndDate = new Date();
    if (actualParameters) operation.actualParameters = actualParameters;
    
    // Calculate actual times
    if (operation.actualStartDate) {
      const durationMs = operation.actualEndDate.getTime() - operation.actualStartDate.getTime();
      operation.actualRunTimeMinutes = durationMs / (1000 * 60);
    }
    
    return this.operationRepository.save(operation);
  }

  // ==================== Resources ====================

  async createResource(
    organizationId: string,
    createResourceDto: CreateResourceDto,
  ): Promise<MESResource> {
    const resource = this.resourceRepository.create({
      ...createResourceDto,
      organizationId,
    });
    return this.resourceRepository.save(resource);
  }

  async findResources(
    organizationId: string,
    filters: { resourceType?: ResourceType; status?: string; search?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: MESResource[]; total: number }> {
    const query = this.resourceRepository
      .createQueryBuilder('resource')
      .where('resource.organizationId = :organizationId', { organizationId });

    if (filters.resourceType) {
      query.andWhere('resource.resourceType = :resourceType', { resourceType: filters.resourceType });
    }
    if (filters.status) {
      query.andWhere('resource.status = :status', { status: filters.status });
    }
    if (filters.search) {
      query.andWhere('(resource.resourceCode ILIKE :search OR resource.name ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    query.orderBy('resource.resourceCode', 'ASC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findResourceById(organizationId: string, resourceId: string): Promise<MESResource> {
    const resource = await this.resourceRepository.findOne({
      where: { id: resourceId, organizationId },
    });
    if (!resource) throw new NotFoundException('Resource not found');
    return resource;
  }

  async updateResourceStatus(
    organizationId: string,
    resourceId: string,
    status: string,
  ): Promise<MESResource> {
    const resource = await this.findResourceById(organizationId, resourceId);
    resource.status = status;
    return this.resourceRepository.save(resource);
  }

  // ==================== Material Transactions ====================

  async createMaterialTransaction(
    organizationId: string,
    createMaterialTransactionDto: CreateMaterialTransactionDto,
  ): Promise<MESMaterialTransaction> {
    const transaction = this.materialTransactionRepository.create({
      ...createMaterialTransactionDto,
      organizationId,
      transactionDate: new Date(),
    });
    return this.materialTransactionRepository.save(transaction);
  }

  async findMaterialTransactions(
    organizationId: string,
    filters: { workOrderId?: string; productId?: string; transactionType?: MaterialTransactionType; startDate?: Date; endDate?: Date; page?: number; limit?: number } = {},
  ): Promise<{ data: MESMaterialTransaction[]; total: number }> {
    const query = this.materialTransactionRepository
      .createQueryBuilder('txn')
      .where('txn.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('txn.workOrder', 'workOrder')
      .leftJoinAndSelect('txn.product', 'product')
      .leftJoinAndSelect('txn.performedBy', 'performedBy');

    if (filters.workOrderId) {
      query.andWhere('txn.workOrderId = :workOrderId', { workOrderId: filters.workOrderId });
    }
    if (filters.productId) {
      query.andWhere('txn.productId = :productId', { productId: filters.productId });
    }
    if (filters.transactionType) {
      query.andWhere('txn.transactionType = :transactionType', { transactionType: filters.transactionType });
    }
    if (filters.startDate) {
      query.andWhere('txn.transactionDate >= :startDate', { startDate: filters.startDate });
    }
    if (filters.endDate) {
      query.andWhere('txn.transactionDate <= :endDate', { endDate: filters.endDate });
    }

    query.orderBy('txn.transactionDate', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ==================== Quality Checks ====================

  async createQualityCheck(
    organizationId: string,
    createQualityCheckDto: CreateQualityCheckDto,
  ): Promise<MESQualityCheck> {
    const qualityCheck = this.qualityCheckRepository.create({
      ...createQualityCheckDto,
      organizationId,
      status: 'pending',
    });
    return this.qualityCheckRepository.save(qualityCheck);
  }

  async findQualityChecks(
    organizationId: string,
    filters: { workOrderId?: string; operationId?: string; checkType?: QualityCheckType; status?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: MESQualityCheck[]; total: number }> {
    const query = this.qualityCheckRepository
      .createQueryBuilder('qc')
      .where('qc.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('qc.workOrder', 'workOrder')
      .leftJoinAndSelect('qc.operation', 'operation')
      .leftJoinAndSelect('qc.inspectedBy', 'inspectedBy');

    if (filters.workOrderId) {
      query.andWhere('qc.workOrderId = :workOrderId', { workOrderId: filters.workOrderId });
    }
    if (filters.operationId) {
      query.andWhere('qc.operationId = :operationId', { operationId: filters.operationId });
    }
    if (filters.checkType) {
      query.andWhere('qc.checkType = :checkType', { checkType: filters.checkType });
    }
    if (filters.status) {
      query.andWhere('qc.status = :status', { status: filters.status });
    }

    query.orderBy('qc.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async recordQualityCheckResult(
    qualityCheckId: string,
    inspectorId: string,
    actualResults: Record<string, any>,
    measuredValues: Record<string, any>,
    status: 'passed' | 'failed' | 'waived',
    nonconformances?: Record<string, any>,
  ): Promise<MESQualityCheck> {
    const qualityCheck = await this.qualityCheckRepository.findOne({ where: { id: qualityCheckId } });
    if (!qualityCheck) throw new NotFoundException('Quality check not found');

    qualityCheck.status = status;
    qualityCheck.actualResults = actualResults;
    qualityCheck.measuredValues = measuredValues;
    qualityCheck.inspectedById = inspectorId;
    qualityCheck.inspectedAt = new Date();
    if (nonconformances) qualityCheck.nonconformances = nonconformances;
    
    return this.qualityCheckRepository.save(qualityCheck);
  }

  // ==================== Production Schedules ====================

  async createProductionSchedule(
    organizationId: string,
    userId: string,
    createProductionScheduleDto: CreateProductionScheduleDto,
  ): Promise<MESProductionSchedule> {
    const schedule = this.productionScheduleRepository.create({
      ...createProductionScheduleDto,
      organizationId,
      createdById: userId,
      status: 'draft',
    });
    return this.productionScheduleRepository.save(schedule);
  }

  async findProductionSchedules(
    organizationId: string,
    filters: { status?: string; startDate?: Date; endDate?: Date; page?: number; limit?: number } = {},
  ): Promise<{ data: MESProductionSchedule[]; total: number }> {
    const query = this.productionScheduleRepository
      .createQueryBuilder('schedule')
      .where('schedule.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('schedule.status = :status', { status: filters.status });
    }
    if (filters.startDate) {
      query.andWhere('schedule.scheduledDate >= :startDate', { startDate: filters.startDate });
    }
    if (filters.endDate) {
      query.andWhere('schedule.scheduledDate <= :endDate', { endDate: filters.endDate });
    }

    query.orderBy('schedule.scheduledDate', 'ASC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async publishProductionSchedule(organizationId: string, scheduleId: string, userId: string): Promise<MESProductionSchedule> {
    const schedule = await this.productionScheduleRepository.findOne({ where: { id: scheduleId, organizationId } });
    if (!schedule) throw new NotFoundException('Production schedule not found');

    schedule.status = 'published';
    schedule.publishedAt = new Date();
    schedule.publishedById = userId;
    
    return this.productionScheduleRepository.save(schedule);
  }

  // ==================== Downtime Events ====================

  async createDowntimeEvent(
    organizationId: string,
    createDowntimeEventDto: CreateDowntimeEventDto,
  ): Promise<MESDowntimeEvent> {
    const event = this.downtimeEventRepository.create({
      ...createDowntimeEventDto,
      organizationId,
    });
    return this.downtimeEventRepository.save(event);
  }

  async endDowntimeEvent(eventId: string, endTime: Date, comments?: string): Promise<MESDowntimeEvent> {
    const event = await this.downtimeEventRepository.findOne({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Downtime event not found');

    event.endTime = endTime;
    event.durationMinutes = Math.round((endTime.getTime() - event.startTime.getTime()) / (1000 * 60));
    if (comments) event.comments = comments;
    
    return this.downtimeEventRepository.save(event);
  }

  async findDowntimeEvents(
    organizationId: string,
    filters: { resourceId?: string; workOrderId?: string; category?: string; startDate?: Date; endDate?: Date; page?: number; limit?: number } = {},
  ): Promise<{ data: MESDowntimeEvent[]; total: number }> {
    const query = this.downtimeEventRepository
      .createQueryBuilder('event')
      .where('event.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('event.resource', 'resource')
      .leftJoinAndSelect('event.workOrder', 'workOrder')
      .leftJoinAndSelect('event.reportedBy', 'reportedBy');

    if (filters.resourceId) {
      query.andWhere('event.resourceId = :resourceId', { resourceId: filters.resourceId });
    }
    if (filters.workOrderId) {
      query.andWhere('event.workOrderId = :workOrderId', { workOrderId: filters.workOrderId });
    }
    if (filters.category) {
      query.andWhere('event.category = :category', { category: filters.category });
    }
    if (filters.startDate) {
      query.andWhere('event.startTime >= :startDate', { startDate: filters.startDate });
    }
    if (filters.endDate) {
      query.andWhere('event.startTime <= :endDate', { endDate: filters.endDate });
    }

    query.orderBy('event.startTime', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ==================== OEE Metrics ====================

  async calculateOEE(
    organizationId: string,
    resourceId: string,
    date: Date,
  ): Promise<MESOEEMetrics> {
    const resource = await this.resourceRepository.findOne({ where: { id: resourceId, organizationId } });
    if (!resource) throw new NotFoundException('Resource not found');

    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    // Get downtime events for the day
    const downtimeEvents = await this.downtimeEventRepository.find({
      where: {
        resourceId,
        startTime: Between(startOfDay, endOfDay),
      },
    });

    const unplannedDowntime = downtimeEvents
      .filter(e => e.category === 'unplanned' || e.category === 'breakdown')
      .reduce((sum, e) => sum + (e.durationMinutes || 0), 0);

    const plannedDowntime = downtimeEvents
      .filter(e => e.category === 'planned' || e.category === 'maintenance' || e.category === 'changeover')
      .reduce((sum, e) => sum + (e.durationMinutes || 0), 0);

    const plannedProductionTime = 24 * 60; // 24 hours in minutes
    const actualProductionTime = plannedProductionTime - unplannedDowntime;

    // Get completed work order operations for this resource
    const completedOps = await this.operationRepository
      .createQueryBuilder('op')
      .innerJoin('op.workOrder', 'wo')
      .where('op.resourceId = :resourceId', { resourceId })
      .andWhere('wo.organizationId = :organizationId', { organizationId })
      .andWhere('op.status = :status', { status: OperationStatus.COMPLETED })
      .andWhere('op.actualEndDate >= :startOfDay', { startOfDay })
      .andWhere('op.actualEndDate <= :endOfDay', { endOfDay })
      .getMany();

    const totalCount = completedOps.reduce((sum, op) => sum + Number(op.completedQuantity), 0);
    const goodCount = completedOps.reduce((sum, op) => sum + Number(op.completedQuantity) - Number(op.scrappedQuantity), 0);
    const rejectCount = totalCount - goodCount;

    // Get ideal run rate from resource capabilities
    const idealRunRate = resource.capabilities?.idealRunRate || 100; // units per hour

    const availability = plannedProductionTime > 0 ? (actualProductionTime / plannedProductionTime) * 100 : 0;
    const performance = actualProductionTime > 0 && idealRunRate > 0 ? (totalCount / (actualProductionTime / 60 * idealRunRate)) * 100 : 0;
    const quality = totalCount > 0 ? (goodCount / totalCount) * 100 : 0;
    const oee = (availability / 100) * (performance / 100) * (quality / 100) * 100;

    const oeeMetrics = this.oeeMetricsRepository.create({
      organizationId,
      resourceId,
      date,
      availability: Math.round(availability * 100) / 100,
      performance: Math.round(performance * 100) / 100,
      quality: Math.round(quality * 100) / 100,
      oee: Math.round(oee * 100) / 100,
      plannedProductionTime,
      actualProductionTime,
      idealRunRate,
      totalCount,
      goodCount,
      rejectCount,
      downtimeBreakdown: {
        unplanned: unplannedDowntime,
        planned: plannedDowntime,
        byCategory: downtimeEvents.reduce((acc, e) => {
          acc[e.category] = (acc[e.category] || 0) + (e.durationMinutes || 0);
          return acc;
        }, {} as Record<string, number>),
      },
    });

    return this.oeeMetricsRepository.save(oeeMetrics);
  }

  async findOEEMetrics(
    organizationId: string,
    filters: { resourceId?: string; startDate?: Date; endDate?: Date; page?: number; limit?: number } = {},
  ): Promise<{ data: MESOEEMetrics[]; total: number }> {
    const query = this.oeeMetricsRepository
      .createQueryBuilder('oee')
      .where('oee.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('oee.resource', 'resource');

    if (filters.resourceId) {
      query.andWhere('oee.resourceId = :resourceId', { resourceId: filters.resourceId });
    }
    if (filters.startDate) {
      query.andWhere('oee.date >= :startDate', { startDate: filters.startDate });
    }
    if (filters.endDate) {
      query.andWhere('oee.date <= :endDate', { endDate: filters.endDate });
    }

    query.orderBy('oee.date', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }
}