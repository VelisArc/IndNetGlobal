import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  RMA,
  RMAType,
  RMAStatus,
  ReturnReason,
  DispositionAction,
  RefundType,
  RMALine,
  RMAInspection,
  RMAShipment,
  RMAShipmentType,
  RMAShipmentStatus,
  RMACredit,
  Warranty,
  WarrantyType,
  WarrantyStatus,
  Recall,
  RecallStatus,
  RecallClass,
} from './entities/rma.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Shipment } from '../procurement/entities/shipment.entity';
import { Warehouse } from '../wms/entities/warehouse.entity';
import { Invoice } from '../payment/entities';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

export interface CreateRMADto {
  rma_type: RMAType;
  customer_id?: string;
  customer_name?: string;
  customer_address?: string;
  supplier_id?: string;
  original_order_id?: string;
  original_shipment_id?: string;
  original_invoice_id?: string;
  product_id: string;
  product_variant_id?: string;
  quantity: number;
  unit_of_measure?: string;
  return_reason: ReturnReason;
  reason_description?: string;
  reason_details?: Record<string, any>;
  return_warehouse_id?: string;
  repair_warehouse_id?: string;
  assigned_to_id?: string;
  expected_return_date?: Date;
}

export interface CreateRMALineDto {
  rma_id: string;
  line_number: number;
  product_id: string;
  product_variant_id?: string;
  quantity: number;
  unit_of_measure?: string;
  return_reason: ReturnReason;
}

export interface ProcessRMADto {
  rma_id: string;
  action: 'APPROVE' | 'REJECT' | 'AUTHORIZE' | 'RECEIVE' | 'INSPECT' | 'DISPOSITION' | 'COMPLETE' | 'CLOSE' | 'CANCEL';
  userId: string;
  disposition_action?: DispositionAction;
  disposition_notes?: string;
  refund_type?: RefundType;
  refund_amount?: number;
  inspection_result?: 'PASS' | 'FAIL' | 'CONDITIONAL';
  inspection_findings?: string;
  inspection_measurements?: Record<string, any>;
  inspection_photos?: string[];
}

@Injectable()
export class ReturnsRmaService {
  private readonly logger = new Logger(ReturnsRmaService.name);

  constructor(
    @InjectRepository(RMA)
    private readonly rmaRepo: Repository<RMA>,
    @InjectRepository(RMALine)
    private readonly rmaLineRepo: Repository<RMALine>,
    @InjectRepository(RMAInspection)
    private readonly rmaInspectionRepo: Repository<RMAInspection>,
    @InjectRepository(RMAShipment)
    private readonly rmaShipmentRepo: Repository<RMAShipment>,
    @InjectRepository(RMACredit)
    private readonly rmaCreditRepo: Repository<RMACredit>,
    @InjectRepository(Warranty)
    private readonly warrantyRepo: Repository<Warranty>,
    @InjectRepository(Recall)
    private readonly recallRepo: Repository<Recall>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationService,
  ) {}

  private getValidStatusTransitions(currentStatus: RMAStatus): RMAStatus[] {
    const transitions: Record<RMAStatus, RMAStatus[]> = {
      [RMAStatus.DRAFT]: [RMAStatus.SUBMITTED, RMAStatus.CANCELLED],
      [RMAStatus.SUBMITTED]: [RMAStatus.UNDER_REVIEW, RMAStatus.CANCELLED],
      [RMAStatus.UNDER_REVIEW]: [RMAStatus.APPROVED, RMAStatus.REJECTED, RMAStatus.SUBMITTED],
      [RMAStatus.APPROVED]: [RMAStatus.AUTHORIZED, RMAStatus.REJECTED],
      [RMAStatus.REJECTED]: [],
      [RMAStatus.AUTHORIZED]: [RMAStatus.RECEIVED, RMAStatus.CANCELLED],
      [RMAStatus.RECEIVED]: [RMAStatus.INSPECTION, RMAStatus.DISPOSITIONED],
      [RMAStatus.INSPECTION]: [RMAStatus.DISPOSITIONED, RMAStatus.RECEIVED],
      [RMAStatus.DISPOSITIONED]: [RMAStatus.PROCESSING, RMAStatus.COMPLETED],
      [RMAStatus.PROCESSING]: [RMAStatus.COMPLETED],
      [RMAStatus.COMPLETED]: [RMAStatus.CLOSED],
      [RMAStatus.CLOSED]: [],
      [RMAStatus.CANCELLED]: [],
    };
    return transitions[currentStatus] || [];
  }

  async createRMA(organizationId: string, userId: string, dto: CreateRMADto): Promise<RMA> {
    const organization = await this.organizationRepo.findOne({ where: { id: organizationId } });
    if (!organization) throw new NotFoundException('Organization not found');

    // Validate product
    const product = await this.productRepo.findOne({ where: { id: dto.product_id, organization_id: organizationId } });
    if (!product) throw new NotFoundException('Product not found');

    // Validate customer
    if (dto.customer_id) {
      const customer = await this.supplierRepo.findOne({ where: { id: dto.customer_id, org_id: organizationId } });
      if (!customer) throw new NotFoundException('Customer not found');
    }

    // Validate supplier
    if (dto.supplier_id) {
      const supplier = await this.supplierRepo.findOne({ where: { id: dto.supplier_id, org_id: organizationId } });
      if (!supplier) throw new NotFoundException('Supplier not found');
    }

    // Validate original order
    if (dto.original_order_id) {
      const po = await this.poRepo.findOne({ where: { id: dto.original_order_id, organization_id: organizationId } });
      if (!po) throw new NotFoundException('Original order not found');
    }

    // Validate original shipment
    if (dto.original_shipment_id) {
      const shipment = await this.shipmentRepo.findOne({ where: { id: dto.original_shipment_id, organization_id: organizationId } });
      if (!shipment) throw new NotFoundException('Original shipment not found');
    }

    // Validate warehouses
    if (dto.return_warehouse_id) {
      const wh = await this.warehouseRepo.findOne({ where: { id: dto.return_warehouse_id, organization_id: organizationId } });
      if (!wh) throw new NotFoundException('Return warehouse not found');
    }

    if (dto.repair_warehouse_id) {
      const wh = await this.warehouseRepo.findOne({ where: { id: dto.repair_warehouse_id, organization_id: organizationId } });
      if (!wh) throw new NotFoundException('Repair warehouse not found');
    }

    // Validate assignee
    if (dto.assigned_to_id) {
      const assignee = await this.userRepo.findOne({ where: { id: dto.assigned_to_id } });
      if (!assignee) throw new NotFoundException('Assignee not found');
    }

    const rmaNumber = await this.generateRMANumber(organizationId);

    const rma = this.rmaRepo.create({
      rma_number: rmaNumber,
      rma_type: dto.rma_type,
      status: RMAStatus.DRAFT,
      customer_id: dto.customer_id,
      customer_name: dto.customer_name,
      customer_address: dto.customer_address,
      supplier_id: dto.supplier_id,
      original_order_id: dto.original_order_id,
      original_shipment_id: dto.original_shipment_id,
      original_invoice_id: dto.original_invoice_id,
      product_id: dto.product_id,
      product_variant_id: dto.product_variant_id,
      quantity: dto.quantity,
      unit_of_measure: dto.unit_of_measure || 'EA',
      return_reason: dto.return_reason,
      reason_description: dto.reason_description,
      reason_details: dto.reason_details,
      return_warehouse_id: dto.return_warehouse_id,
      repair_warehouse_id: dto.repair_warehouse_id,
      assigned_to_id: dto.assigned_to_id,
      created_by_id: userId,
      created_date: new Date(),
      expected_return_date: dto.expected_return_date,
      organization_id: organizationId,
    });

    const saved = await this.rmaRepo.save(rma);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'RMA',
      entity_id: saved.id,
      new_values: saved,
    });

    // Notify assignee
    if (dto.assigned_to_id) {
      await this.notificationsService.sendNotification({
        organization_id: organizationId,
        user_ids: [dto.assigned_to_id],
        title: 'New RMA Assigned',
        message: `RMA ${rmaNumber} has been assigned to you`,
        type: 'INFO',
        metadata: { entity_type: 'RMA', entity_id: saved.id },
      });
    }

    this.eventEmitter.emit('rma.created', { rma: saved, userId, organizationId });

    return saved;
  }

  private async generateRMANumber(organizationId: string): Promise<string> {
    const prefix = 'RMA';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.rmaRepo.count({
      where: { organization_id: organizationId, rma_number: `${prefix}-${dateStr}-%` },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  async getRMA(organizationId: string, id: string): Promise<RMA> {
    const rma = await this.rmaRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: [
        'product', 'supplier', 'original_order', 'original_shipment', 'original_invoice',
        'return_warehouse', 'repair_warehouse', 'assigned_to', 'approved_by', 'created_by',
        'lines', 'lines.product', 'inspections', 'inspections.inspector',
        'shipments', 'credits',
      ],
    });
    if (!rma) throw new NotFoundException('RMA not found');
    return rma;
  }

  async getRMAs(
    organizationId: string,
    filters: {
      status?: RMAStatus;
      rma_type?: RMAType;
      customer_id?: string;
      supplier_id?: string;
      product_id?: string;
      assigned_to_id?: string;
      date_from?: Date;
      date_to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: RMA[]; total: number; page: number; limit: number }> {
    const { status, rma_type, customer_id, supplier_id, product_id, assigned_to_id, date_from, date_to, page = 1, limit = 20 } = filters;

    const query = this.rmaRepo.createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('r.product', 'product')
      .leftJoinAndSelect('r.supplier', 'supplier')
      .leftJoinAndSelect('r.assigned_to', 'assigned_to')
      .leftJoinAndSelect('r.return_warehouse', 'return_warehouse');

    if (status) query.andWhere('r.status = :status', { status });
    if (rma_type) query.andWhere('r.rma_type = :rma_type', { rma_type });
    if (customer_id) query.andWhere('r.customer_id = :customer_id', { customer_id });
    if (supplier_id) query.andWhere('r.supplier_id = :supplier_id', { supplier_id });
    if (product_id) query.andWhere('r.product_id = :product_id', { product_id });
    if (assigned_to_id) query.andWhere('r.assigned_to_id = :assigned_to_id', { assigned_to_id });
    if (date_from) query.andWhere('r.created_date >= :date_from', { date_from });
    if (date_to) query.andWhere('r.created_date <= :date_to', { date_to });

    query.orderBy('r.created_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total, page, limit };
  }

  async processRMA(organizationId: string, dto: ProcessRMADto): Promise<RMA> {
    const rma = await this.getRMA(organizationId, dto.rma_id);

    const validTransitions = this.getValidStatusTransitions(rma.status);
    const newStatusMap: Record<string, RMAStatus> = {
      'APPROVE': RMAStatus.APPROVED,
      'REJECT': RMAStatus.REJECTED,
      'AUTHORIZE': RMAStatus.AUTHORIZED,
      'RECEIVE': RMAStatus.RECEIVED,
      'INSPECT': RMAStatus.INSPECTION,
      'DISPOSITION': RMAStatus.DISPOSITIONED,
      'COMPLETE': RMAStatus.COMPLETED,
      'CLOSE': RMAStatus.CLOSED,
      'CANCEL': RMAStatus.CANCELLED,
    };

    const newStatus = newStatusMap[dto.action];
    if (!newStatus || !validTransitions.includes(newStatus)) {
      throw new BadRequestException(`Invalid action ${dto.action} for current status ${rma.status}`);
    }

    const oldStatus = rma.status;
    rma.status = newStatus;

    const now = new Date();
    switch (dto.action) {
      case 'APPROVE':
        rma.approved_by_id = dto.userId;
        rma.approved_at = now;
        break;
      case 'RECEIVE':
        rma.received_at = now;
        break;
      case 'INSPECT':
        rma.inspected_at = now;
        // Create inspection record
        if (dto.inspection_result) {
          const inspection = this.rmaInspectionRepo.create({
            rma_id: rma.id,
            inspection_date: now,
            inspector_id: dto.userId,
            result: dto.inspection_result,
            findings: dto.inspection_findings,
            measurements: dto.inspection_measurements,
            photos: dto.inspection_photos,
          });
          await this.rmaInspectionRepo.save(inspection);
        }
        break;
      case 'DISPOSITION':
        rma.disposition_action = dto.disposition_action;
        rma.disposition_notes = dto.disposition_notes;
        rma.refund_type = dto.refund_type;
        rma.refund_amount = dto.refund_amount || 0;
        break;
      case 'COMPLETE':
        rma.completed_at = now;
        break;
      case 'CLOSE':
        rma.closed_at = now;
        break;
    }

    const saved = await this.rmaRepo.save(rma);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: dto.userId,
      action: dto.action,
      entity_type: 'RMA',
      entity_id: rma.id,
      old_values: { status: oldStatus },
      new_values: { status: newStatus },
    });

    this.eventEmitter.emit('rma.status_changed', { rma: saved, oldStatus, newStatus, userId: dto.userId, organizationId });

    return saved;
  }

  async addRMALine(organizationId: string, userId: string, dto: CreateRMALineDto): Promise<RMALine> {
    const rma = await this.getRMA(organizationId, dto.rma_id);

    const product = await this.productRepo.findOne({ where: { id: dto.product_id, organization_id: organizationId } });
    if (!product) throw new NotFoundException('Product not found');

    const line = this.rmaLineRepo.create({ ...dto });

    const saved = await this.rmaLineRepo.save(line);

    // Update RMA total quantity
    rma.quantity += dto.quantity;
    await this.rmaRepo.save(rma);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'RMALine',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  async createRMAShipment(organizationId: string, userId: string, dto: {
    rma_id: string;
    shipment_type: RMAShipmentType;
    shipment_id?: string;
    tracking_number?: string;
    carrier?: string;
    ship_date?: Date;
    expected_delivery_date?: Date;
    shipping_cost?: number;
  }): Promise<RMAShipment> {
    const rma = await this.getRMA(organizationId, dto.rma_id);

    const shipment = this.rmaShipmentRepo.create({
      rma_id: dto.rma_id,
      shipment_type: dto.shipment_type,
      shipment_id: dto.shipment_id,
      tracking_number: dto.tracking_number,
      carrier: dto.carrier,
      ship_date: dto.ship_date,
      expected_delivery_date: dto.expected_delivery_date,
      shipping_cost: dto.shipping_cost || 0,
      status: RMAShipmentStatus.PENDING,
    });

    const saved = await this.rmaShipmentRepo.save(shipment);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'RMAShipment',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  async updateShipmentStatus(
    organizationId: string,
    shipmentId: string,
    status: RMAShipmentStatus,
    userId: string,
    actualDeliveryDate?: Date,
  ): Promise<RMAShipment> {
    const shipment = await this.rmaShipmentRepo.findOne({
      where: { id: shipmentId },
      relations: ['rma'],
    });

    if (!shipment || shipment.rma.organization_id !== organizationId) {
      throw new NotFoundException('Shipment not found');
    }

    shipment.status = status;
    if (status === RMAShipmentStatus.DELIVERED && actualDeliveryDate) {
      shipment.actual_delivery_date = actualDeliveryDate;
    }

    const saved = await this.rmaShipmentRepo.save(shipment);

    // Update RMA status if all return shipments delivered
    if (status === RMAShipmentStatus.DELIVERED && shipment.shipment_type === RMAShipmentType.RETURN) {
      const rmaShipments = await this.rmaShipmentRepo.find({
        where: { rma_id: shipment.rma_id, shipment_type: RMAShipmentType.RETURN },
      });
      const allDelivered = rmaShipments.every(s => s.status === RMAShipmentStatus.DELIVERED);
      if (allDelivered && shipment.rma.status === RMAStatus.AUTHORIZED) {
        shipment.rma.status = RMAStatus.RECEIVED;
        shipment.rma.received_at = new Date();
        await this.rmaRepo.save(shipment.rma);
      }
    }

    return saved;
  }

  async createCredit(organizationId: string, userId: string, dto: {
    rma_id: string;
    credit_number?: string;
    amount: number;
    currency?: string;
    issue_date?: Date;
    expiry_date?: Date;
    applied_to_invoice_id?: string;
  }): Promise<RMACredit> {
    const rma = await this.getRMA(organizationId, dto.rma_id);

    const creditNumber = dto.credit_number || await this.generateCreditNumber(organizationId);

    const credit = this.rmaCreditRepo.create({
      rma_id: dto.rma_id,
      credit_number: creditNumber,
      status: 'PENDING',
      amount: dto.amount,
      currency: dto.currency || 'USD',
      issue_date: dto.issue_date || new Date(),
      expiry_date: dto.expiry_date,
      applied_to_invoice_id: dto.applied_to_invoice_id,
    });

    const saved = await this.rmaCreditRepo.save(credit);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'RMACredit',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  private async generateCreditNumber(organizationId: string): Promise<string> {
    const prefix = 'CR';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.rmaCreditRepo.createQueryBuilder('credit')
      .innerJoin('credit.rma', 'rma')
      .where('rma.organization_id = :organizationId', { organizationId })
      .andWhere('credit.credit_number LIKE :numberPattern', { numberPattern: `${prefix}-${dateStr}-%` })
      .getCount();
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  // ==================== WARRANTY ====================

  async createWarranty(organizationId: string, userId: string, dto: {
    warranty_type: WarrantyType;
    product_id: string;
    product_variant_id?: string;
    serial_number?: string;
    customer_id?: string;
    customer_name?: string;
    original_order_id?: string;
    start_date: Date;
    end_date: Date;
    duration_months: number;
    coverage_details?: Record<string, any>;
    exclusions?: Record<string, any>;
    terms_conditions?: Record<string, any>;
    price?: number;
    currency?: string;
    is_transferable?: boolean;
  }): Promise<Warranty> {
    const product = await this.productRepo.findOne({ where: { id: dto.product_id, organization_id: organizationId } });
    if (!product) throw new NotFoundException('Product not found');

    const warrantyNumber = await this.generateWarrantyNumber(organizationId);

    const warranty = this.warrantyRepo.create({
      warranty_number: warrantyNumber,
      warranty_type: dto.warranty_type,
      status: WarrantyStatus.ACTIVE,
      product_id: dto.product_id,
      product_variant_id: dto.product_variant_id,
      serial_number: dto.serial_number,
      customer_id: dto.customer_id,
      customer_name: dto.customer_name,
      original_order_id: dto.original_order_id,
      start_date: dto.start_date,
      end_date: dto.end_date,
      duration_months: dto.duration_months,
      coverage_details: dto.coverage_details,
      exclusions: dto.exclusions,
      terms_conditions: dto.terms_conditions,
      price: dto.price || 0,
      currency: dto.currency || 'USD',
      is_transferable: dto.is_transferable || false,
      organization_id: organizationId,
    });

    const saved = await this.warrantyRepo.save(warranty);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'Warranty',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  private async generateWarrantyNumber(organizationId: string): Promise<string> {
    const prefix = 'WAR';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.warrantyRepo.count({
      where: { organization_id: organizationId, warranty_number: `${prefix}-${dateStr}-%` },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  async getWarranty(organizationId: string, id: string): Promise<Warranty> {
    const warranty = await this.warrantyRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['product'],
    });
    if (!warranty) throw new NotFoundException('Warranty not found');
    return warranty;
  }

  async getWarranties(
    organizationId: string,
    filters: {
      status?: WarrantyStatus;
      product_id?: string;
      customer_id?: string;
    } = {},
  ): Promise<Warranty[]> {
    const { status, product_id, customer_id } = filters;

    const query = this.warrantyRepo.createQueryBuilder('w')
      .where('w.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('w.product', 'product');

    if (status) query.andWhere('w.status = :status', { status });
    if (product_id) query.andWhere('w.product_id = :product_id', { product_id });
    if (customer_id) query.andWhere('w.customer_id = :customer_id', { customer_id });

    return query.orderBy('w.start_date', 'DESC').getMany();
  }

  // ==================== RECALL ====================

  async createRecall(organizationId: string, userId: string, dto: {
    title: string;
    description?: string;
    recall_class: RecallClass;
    product_id: string;
    product_variant_id?: string;
    affected_serial_numbers?: string[];
    affected_lot_numbers?: string[];
    total_units_affected: number;
    estimated_cost?: number;
    root_cause?: Record<string, any>;
    corrective_action?: Record<string, any>;
    communication_plan?: Record<string, any>;
    regulatory_notifications?: Record<string, any>;
  }): Promise<Recall> {
    const product = await this.productRepo.findOne({ where: { id: dto.product_id, organization_id: organizationId } });
    if (!product) throw new NotFoundException('Product not found');

    const recallNumber = await this.generateRecallNumber(organizationId);

    const recall = this.recallRepo.create({
      recall_number: recallNumber,
      title: dto.title,
      description: dto.description,
      status: RecallStatus.DRAFT,
      recall_class: dto.recall_class,
      product_id: dto.product_id,
      product_variant_id: dto.product_variant_id,
      affected_serial_numbers: dto.affected_serial_numbers,
      affected_lot_numbers: dto.affected_lot_numbers,
      total_units_affected: dto.total_units_affected,
      announcement_date: new Date(),
      estimated_cost: dto.estimated_cost || 0,
      root_cause: dto.root_cause,
      corrective_action: dto.corrective_action,
      communication_plan: dto.communication_plan,
      regulatory_notifications: dto.regulatory_notifications,
      initiated_by_id: userId,
      organization_id: organizationId,
    });

    const saved = await this.recallRepo.save(recall);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'Recall',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  private async generateRecallNumber(organizationId: string): Promise<string> {
    const prefix = 'REC';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.recallRepo.count({
      where: { organization_id: organizationId, recall_number: `${prefix}-${dateStr}-%` },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  async getRecall(organizationId: string, id: string): Promise<Recall> {
    const recall = await this.recallRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['product'],
    });
    if (!recall) throw new NotFoundException('Recall not found');
    return recall;
  }

  async getRecalls(organizationId: string, status?: RecallStatus): Promise<Recall[]> {
    const query = this.recallRepo.createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('r.product', 'product');
    if (status) query.andWhere('r.status = :status', { status });
    return query.orderBy('r.announcement_date', 'DESC').getMany();
  }

  async updateRecallStatus(organizationId: string, id: string, status: RecallStatus, userId: string): Promise<Recall> {
    const recall = await this.getRecall(organizationId, id);
    recall.status = status;
    if (status === RecallStatus.ANNOUNCED) {
      recall.announcement_date = new Date();
    }
    if (status === RecallStatus.COMPLETED) {
      recall.completion_date = new Date();
    }
    return this.recallRepo.save(recall);
  }

  // ==================== ANALYTICS ====================

  async getRMAMetrics(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any> {
    const rmas = await this.rmaRepo.find({
      where: {
        organization_id: organizationId,
        created_date: Between(dateFrom, dateTo),
      },
    });

    const total = rmas.length;
    const byStatus = rmas.reduce((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byType = rmas.reduce((acc, r) => {
      acc[r.rma_type] = (acc[r.rma_type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byReason = rmas.reduce((acc, r) => {
      acc[r.return_reason] = (acc[r.return_reason] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const completed = rmas.filter(r => [RMAStatus.COMPLETED, RMAStatus.CLOSED].includes(r.status));
    const avgCycleTime = completed.length > 0
      ? completed.reduce((sum, r) => sum + (r.cycle_time_days || 0), 0) / completed.length
      : 0;

    const totalRefunds = rmas.reduce((sum, r) => sum + r.refund_amount, 0);
    const totalCost = rmas.reduce((sum, r) => sum + r.total_cost, 0);

    return {
      period: { from: dateFrom, to: dateTo },
      summary: {
        total_rmas: total,
        avg_cycle_time_days: Math.round(avgCycleTime * 100) / 100,
        total_refunds: totalRefunds,
        total_cost: totalCost,
        completion_rate: total > 0 ? (completed.length / total) * 100 : 0,
      },
      by_status: byStatus,
      by_type: byType,
      by_reason: byReason,
      trend: rmas.reduce((acc, r) => {
        const week = r.created_date.toISOString().slice(0, 10);
        acc[week] = (acc[week] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }

  async getRecallMetrics(organizationId: string): Promise<any> {
    const recalls = await this.recallRepo.find({
      where: { organization_id: organizationId },
    });

    return {
      total_recalls: recalls.length,
      by_status: recalls.reduce((acc, r) => {
        acc[r.status] = (acc[r.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_class: recalls.reduce((acc, r) => {
        acc[r.recall_class] = (acc[r.recall_class] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_units_affected: recalls.reduce((sum, r) => sum + r.total_units_affected, 0),
      total_units_recovered: recalls.reduce((sum, r) => sum + r.units_recovered, 0),
      overall_recovery_rate: recalls.reduce((sum, r) => sum + r.total_units_affected, 0) > 0
        ? recalls.reduce((sum, r) => sum + r.units_recovered, 0) / recalls.reduce((sum, r) => sum + r.total_units_affected, 0) * 100
        : 0,
      total_estimated_cost: recalls.reduce((sum, r) => sum + r.estimated_cost, 0),
      total_actual_cost: recalls.reduce((sum, r) => sum + r.actual_cost, 0),
    };
  }
}
