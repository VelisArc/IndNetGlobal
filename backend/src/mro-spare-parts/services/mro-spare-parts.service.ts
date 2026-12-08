import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import {
  MROWorkOrder,
  MROWorkOrderStatus,
  MROWorkOrderType,
  MaintenancePriority,
} from '../entities/mro-work-order.entity';
import { SparePart, SparePartStatus, SparePartCondition } from '../entities/spare-part.entity';
import { MROWorkOrderPart } from '../entities/mro-work-order-part.entity';
import { SparePartTransaction, SparePartTransactionType, SparePartTransactionStatus } from '../entities/spare-part-transaction.entity';
import {
  CreateMROWorkOrderDto,
  UpdateMROWorkOrderDto,
  ListMROWorkOrdersDto,
  AddWorkOrderPartDto,
  CreateSparePartDto,
  UpdateSparePartDto,
  ListSparePartsDto,
  CreateSparePartTransactionDto,
  ListSparePartTransactionsDto,
  ReorderSparePartDto,
  UpdateTransactionStatusDto,
} from '../dto';
import { MROPartUsageType } from '../entities/mro-work-order-part.entity';

@Injectable()
export class MROSparePartsService {
  private readonly logger = new Logger(MROSparePartsService.name);

  constructor(
    @InjectRepository(MROWorkOrder)
    private readonly workOrderRepository: Repository<MROWorkOrder>,
    @InjectRepository(SparePart)
    private readonly sparePartRepository: Repository<SparePart>,
    @InjectRepository(MROWorkOrderPart)
    private readonly workOrderPartRepository: Repository<MROWorkOrderPart>,
    @InjectRepository(SparePartTransaction)
    private readonly transactionRepository: Repository<SparePartTransaction>,
    private readonly dataSource: DataSource,
  ) {}

  // ---------- MRO Work Orders ----------

  async createWorkOrder(
    organizationId: string,
    dto: CreateMROWorkOrderDto,
    userId: string,
  ): Promise<MROWorkOrder> {
    const count = await this.workOrderRepository.count({ where: { organizationId } });
    const workOrderNumber = `WO-${Date.now().toString(36).toUpperCase()}-${String(count + 1).padStart(4, '0')}`;

    const workOrder = this.workOrderRepository.create({
      ...dto,
      organizationId,
      workOrderNumber,
      status: MROWorkOrderStatus.DRAFT,
      priority: dto.priority ?? MaintenancePriority.MEDIUM,
      requestedById: userId,
      estimatedHours: dto.estimatedHours ?? 0,
      estimatedCost: dto.estimatedCost ?? 0,
      actualHours: 0,
      actualCost: 0,
    });

    return await this.workOrderRepository.save(workOrder);
  }

  async listWorkOrders(
    organizationId: string,
    filters: ListMROWorkOrdersDto,
  ): Promise<{ data: MROWorkOrder[]; total: number }> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const skip = (page - 1) * limit;

    const query = this.workOrderRepository
      .createQueryBuilder('wo')
      .where('wo.organizationId = :organizationId', { organizationId });

    if (filters.status) query.andWhere('wo.status = :status', { status: filters.status });
    if (filters.workOrderType) query.andWhere('wo.workOrderType = :type', { type: filters.workOrderType });
    if (filters.priority) query.andWhere('wo.priority = :priority', { priority: filters.priority });
    if (filters.assetId) query.andWhere('wo.assetId = :assetId', { assetId: filters.assetId });
    if (filters.assignedToId) query.andWhere('wo.assignedToId = :assignedToId', { assignedToId: filters.assignedToId });
    if (filters.search) {
      query.andWhere('(wo.title ILIKE :search OR wo.workOrderNumber ILIKE :search OR wo.assetName ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    const [data, total] = await query.orderBy('wo.createdAt', 'DESC').skip(skip).take(limit).getManyAndCount();
    return { data, total };
  }

  async findWorkOrderById(organizationId: string, id: string): Promise<MROWorkOrder> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id, organizationId },
      relations: ['parts', 'parts.sparePart'],
    });
    if (!workOrder) throw new NotFoundException(`MRO work order not found: ${id}`);
    return workOrder;
  }

  async updateWorkOrder(organizationId: string, id: string, dto: UpdateMROWorkOrderDto): Promise<MROWorkOrder> {
    const workOrder = await this.findWorkOrderById(organizationId, id);
    Object.assign(workOrder, dto);
    return await this.workOrderRepository.save(workOrder);
  }

  async deleteWorkOrder(organizationId: string, id: string): Promise<void> {
    const workOrder = await this.findWorkOrderById(organizationId, id);
    await this.workOrderRepository.remove(workOrder);
  }

  async startWorkOrder(organizationId: string, id: string): Promise<MROWorkOrder> {
    const workOrder = await this.findWorkOrderById(organizationId, id);
    if (workOrder.status !== MROWorkOrderStatus.OPEN && workOrder.status !== MROWorkOrderStatus.DRAFT) {
      throw new BadRequestException('Only open or draft work orders can be started');
    }
    workOrder.status = MROWorkOrderStatus.IN_PROGRESS;
    workOrder.startedAt = new Date();
    return await this.workOrderRepository.save(workOrder);
  }

  async completeWorkOrder(organizationId: string, id: string): Promise<MROWorkOrder> {
    const workOrder = await this.findWorkOrderById(organizationId, id);
    if (workOrder.status !== MROWorkOrderStatus.IN_PROGRESS) {
      throw new BadRequestException('Only in-progress work orders can be completed');
    }
    workOrder.status = MROWorkOrderStatus.COMPLETED;
    workOrder.completedAt = new Date();
    return await this.workOrderRepository.save(workOrder);
  }

  async addPartToWorkOrder(
    organizationId: string,
    workOrderId: string,
    dto: AddWorkOrderPartDto,
  ): Promise<MROWorkOrderPart> {
    const workOrder = await this.findWorkOrderById(organizationId, workOrderId);
    const sparePart = await this.sparePartRepository.findOne({
      where: { id: dto.sparePartId, organizationId },
    });
    if (!sparePart) throw new NotFoundException(`Spare part not found: ${dto.sparePartId}`);

    const totalCost = dto.quantity * dto.unitCost;
    const part = this.workOrderPartRepository.create({
      ...dto,
      organizationId,
      workOrderId,
      sparePartId: dto.sparePartId,
      partNumber: sparePart.partNumber,
      partName: sparePart.name,
      totalCost,
      usageType: dto.usageType ?? MROPartUsageType.INSTALLED,
    });
    const savedPart = await this.workOrderPartRepository.save(part);

    if (dto.usageType !== MROPartUsageType.RETURNED) {
      if (sparePart.quantityOnHand < dto.quantity) {
        throw new BadRequestException(`Insufficient stock for part ${sparePart.partNumber}`);
      }
      sparePart.quantityOnHand -= dto.quantity;
      sparePart.quantityAllocated += dto.quantity;
      await this.sparePartRepository.save(sparePart);

      workOrder.actualCost = (workOrder.actualCost ?? 0) + totalCost;
      await this.workOrderRepository.save(workOrder);
    }

    return savedPart;
  }

  // ---------- Spare Parts ----------

  async createSparePart(
    organizationId: string,
    dto: CreateSparePartDto,
    userId: string,
  ): Promise<SparePart> {
    const existing = await this.sparePartRepository.findOne({
      where: { organizationId, partNumber: dto.partNumber },
    });
    if (existing) throw new BadRequestException(`Part number ${dto.partNumber} already exists`);

    const sparePart = this.sparePartRepository.create({
      ...dto,
      organizationId,
      quantityOnHand: dto.quantityOnHand ?? 0,
      quantityAllocated: 0,
      reorderPoint: dto.reorderPoint ?? 0,
      reorderQuantity: dto.reorderQuantity ?? 0,
      maxStockLevel: dto.maxStockLevel ?? 0,
      leadTimeDays: dto.leadTimeDays ?? 0,
      unitCost: dto.unitCost ?? 0,
      unitPrice: dto.unitPrice ?? 0,
      currency: dto.currency ?? 'INR',
      status: dto.status ?? SparePartStatus.ACTIVE,
      condition: dto.condition ?? SparePartCondition.NEW,
      isCritical: dto.isCritical ?? false,
      isSerialized: dto.isSerialized ?? false,
    });

    return await this.sparePartRepository.save(sparePart);
  }

  async listSpareParts(
    organizationId: string,
    filters: ListSparePartsDto,
  ): Promise<{ data: SparePart[]; total: number }> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const skip = (page - 1) * limit;

    const query = this.sparePartRepository
      .createQueryBuilder('sp')
      .where('sp.organizationId = :organizationId', { organizationId });

    if (filters.category) query.andWhere('sp.category = :category', { category: filters.category });
    if (filters.status) query.andWhere('sp.status = :status', { status: filters.status });
    if (filters.condition) query.andWhere('sp.condition = :condition', { condition: filters.condition });
    if (filters.supplierId) query.andWhere('sp.supplierId = :supplierId', { supplierId: filters.supplierId });
    if (filters.isCritical !== undefined) query.andWhere('sp.isCritical = :isCritical', { isCritical: filters.isCritical });
    if (filters.search) {
      query.andWhere('(sp.partNumber ILIKE :search OR sp.name ILIKE :search OR sp.sku ILIKE :search OR sp.supplierName ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    const [data, total] = await query.orderBy('sp.createdAt', 'DESC').skip(skip).take(limit).getManyAndCount();
    return { data, total };
  }

  async findSparePartById(organizationId: string, id: string): Promise<SparePart> {
    const sparePart = await this.sparePartRepository.findOne({ where: { id, organizationId } });
    if (!sparePart) throw new NotFoundException(`Spare part not found: ${id}`);
    return sparePart;
  }

  async updateSparePart(organizationId: string, id: string, dto: UpdateSparePartDto): Promise<SparePart> {
    const sparePart = await this.findSparePartById(organizationId, id);
    Object.assign(sparePart, dto);
    return await this.sparePartRepository.save(sparePart);
  }

  async deleteSparePart(organizationId: string, id: string): Promise<void> {
    const sparePart = await this.findSparePartById(organizationId, id);
    await this.sparePartRepository.remove(sparePart);
  }

  async reorderSparePart(
    organizationId: string,
    id: string,
    dto: ReorderSparePartDto,
    userId: string,
  ): Promise<SparePart> {
    const sparePart = await this.findSparePartById(organizationId, id);
    sparePart.quantityOnHand += dto.quantity;
    await this.sparePartRepository.save(sparePart);

    const count = await this.transactionRepository.count({ where: { organizationId } });
    const transactionNumber = `SPT-${Date.now().toString(36).toUpperCase()}-${String(count + 1).padStart(4, '0')}`;

    const transaction = this.transactionRepository.create({
      ...dto,
      transactionNumber,
      organizationId,
      sparePartId: id,
      transactionType: SparePartTransactionType.RECEIPT,
      status: SparePartTransactionStatus.COMPLETED,
      totalCost: dto.quantity * dto.unitCost,
      performedById: userId,
      transactionDate: new Date(),
    });
    await this.transactionRepository.save(transaction);

    return sparePart;
  }

  // ---------- Spare Part Transactions ----------

  async createTransaction(
    organizationId: string,
    dto: CreateSparePartTransactionDto,
    userId: string,
  ): Promise<SparePartTransaction> {
    const count = await this.transactionRepository.count({ where: { organizationId } });
    const transactionNumber = `SPT-${Date.now().toString(36).toUpperCase()}-${String(count + 1).padStart(4, '0')}`;

    const sparePart = await this.findSparePartById(organizationId, dto.sparePartId);

    const totalCost = dto.quantity * dto.unitCost;
    const transaction = this.transactionRepository.create({
      ...dto,
      transactionNumber,
      organizationId,
      totalCost,
      performedById: userId,
      status: SparePartTransactionStatus.PENDING,
      transactionDate: dto.transactionDate ? new Date(dto.transactionDate) : new Date(),
    });
    const savedTransaction = await this.transactionRepository.save(transaction);

    if (dto.transactionType === SparePartTransactionType.RECEIPT) {
      sparePart.quantityOnHand += dto.quantity;
      await this.sparePartRepository.save(sparePart);
      transaction.status = SparePartTransactionStatus.COMPLETED;
    } else if (dto.transactionType === SparePartTransactionType.ISSUE) {
      if (sparePart.quantityOnHand < dto.quantity) {
        throw new BadRequestException(`Insufficient stock for part ${sparePart.partNumber}`);
      }
      sparePart.quantityOnHand -= dto.quantity;
      sparePart.quantityAllocated += dto.quantity;
      await this.sparePartRepository.save(sparePart);
      transaction.status = SparePartTransactionStatus.COMPLETED;
    }

    await this.transactionRepository.save(transaction);
    return transaction;
  }

  async listTransactions(
    organizationId: string,
    filters: ListSparePartTransactionsDto,
  ): Promise<{ data: SparePartTransaction[]; total: number }> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const skip = (page - 1) * limit;

    const query = this.transactionRepository
      .createQueryBuilder('tx')
      .where('tx.organizationId = :organizationId', { organizationId });

    if (filters.transactionType) query.andWhere('tx.transactionType = :type', { type: filters.transactionType });
    if (filters.status) query.andWhere('tx.status = :status', { status: filters.status });
    if (filters.sparePartId) query.andWhere('tx.sparePartId = :sparePartId', { sparePartId: filters.sparePartId });
    if (filters.workOrderId) query.andWhere('tx.workOrderId = :workOrderId', { workOrderId: filters.workOrderId });
    if (filters.search) {
      query.andWhere('(tx.transactionNumber ILIKE :search OR tx.referenceDocument ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    const [data, total] = await query.orderBy('tx.transactionDate', 'DESC').skip(skip).take(limit).getManyAndCount();
    return { data, total };
  }

  async updateTransactionStatus(
    organizationId: string,
    id: string,
    dto: UpdateTransactionStatusDto,
  ): Promise<SparePartTransaction> {
    const transaction = await this.transactionRepository.findOne({ where: { id, organizationId } });
    if (!transaction) throw new NotFoundException(`Transaction not found: ${id}`);
    transaction.status = dto.status;
    return await this.transactionRepository.save(transaction);
  }

  async getLowStockAlerts(organizationId: string): Promise<SparePart[]> {
    return await this.sparePartRepository.find({
      where: { organizationId, status: SparePartStatus.ACTIVE },
    });
  }

  async getStats(organizationId: string): Promise<{
    totalWorkOrders: number;
    openWorkOrders: number;
    inProgressWorkOrders: number;
    completedWorkOrders: number;
    totalSpareParts: number;
    lowStockParts: number;
    criticalSpareParts: number;
    totalTransactionValue: number;
  }> {
    const [workOrders, woTotal] = await this.workOrderRepository.findAndCount({ where: { organizationId } });
    const [spareParts, spTotal] = await this.sparePartRepository.findAndCount({ where: { organizationId } });
    const [transactions, txTotal] = await this.transactionRepository.findAndCount({ where: { organizationId } });

    const openWorkOrders = workOrders.filter((w) => w.status === MROWorkOrderStatus.OPEN).length;
    const inProgressWorkOrders = workOrders.filter((w) => w.status === MROWorkOrderStatus.IN_PROGRESS).length;
    const completedWorkOrders = workOrders.filter((w) => w.status === MROWorkOrderStatus.COMPLETED).length;
    const lowStockParts = spareParts.filter((s) => s.quantityOnHand <= s.reorderPoint).length;
    const criticalSpareParts = spareParts.filter((s) => s.isCritical).length;
    const totalTransactionValue = transactions.reduce((s, t) => s + (t.totalCost ?? 0), 0);

    return {
      totalWorkOrders: woTotal,
      openWorkOrders,
      inProgressWorkOrders,
      completedWorkOrders,
      totalSpareParts: spTotal,
      lowStockParts,
      criticalSpareParts,
      totalTransactionValue,
    };
  }
}
