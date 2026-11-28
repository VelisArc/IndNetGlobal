import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Like, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  QualityInspection,
  InspectionType,
  InspectionStatus,
  InspectionResult,
  SamplingMethod,
  InspectionCheck,
  Checklist,
  ChecklistItem,
  NonConformance,
  NonConformanceStatus,
  NonConformanceSeverity,
  NonConformanceSource,
  NonConformanceAction,
} from './entities/quality-inspection.entity';
import {
  QualityStandard,
  QualityStandardType,
  QualityStandardStatus,
  QualityStandardRevision,
  Gage,
  GageType,
  GageStatus,
  GageCalibration,
  CapabilityStudy,
  CapabilityStudyStatus,
} from './entities/quality-standard.entity';
import { Organization } from '../iam/entities/organization.entity';
import { Product } from '../catalog/entities/product.entity';
import { User } from '../iam/entities/user.entity';
import { WorkOrder } from '../manufacturing/entities/work-order.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { InventoryItem } from '../inventory/entities';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

export interface CreateInspectionDto {
  inspection_type: InspectionType;
  product_id: string;
  product_variant_id?: string;
  lot_id?: string;
  lot_number?: string;
  lot_quantity?: number;
  sample_size?: number;
  sampling_method?: SamplingMethod;
  aql_level?: string;
  work_order_id?: string;
  purchase_order_id?: string;
  inventory_item_id?: string;
  supplier_id?: string;
  customer_id?: string;
  scheduled_date?: Date;
  inspector_id?: string;
  checklist_id?: string;
  notes?: string;
}

export interface CreateNonConformanceDto {
  title: string;
  description?: string;
  severity: NonConformanceSeverity;
  source: NonConformanceSource;
  inspection_id?: string;
  product_id?: string;
  product_variant_id?: string;
  lot_id?: string;
  lot_number?: string;
  affected_quantity?: number;
  detected_quantity?: number;
  supplier_id?: string;
  customer_id?: string;
  work_order_id?: string;
  purchase_order_id?: string;
  assigned_to_id?: string;
  root_cause_analyst_id?: string;
  corrective_action_due_date?: Date;
  preventive_action_due_date?: Date;
  attachments?: string[];
}

export interface CreateChecklistDto {
  code: string;
  name: string;
  description?: string;
  inspection_type: InspectionType;
  product_id?: string;
  product_variant_id?: string;
  version?: number;
  is_mandatory?: boolean;
  items: CreateChecklistItemDto[];
}

export interface CreateChecklistItemDto {
  sequence: number;
  name: string;
  description?: string;
  check_type: string;
  target_value?: number;
  lower_spec_limit?: number;
  upper_spec_limit?: number;
  unit_of_measure?: string;
  tolerance?: number;
  expected_value?: string;
  acceptable_values?: string[];
  reference_images?: string[];
  is_mandatory?: boolean;
  is_critical?: boolean;
  severity?: number;
}

export interface CreateGageDto {
  asset_number: string;
  name: string;
  description?: string;
  gage_type: GageType;
  manufacturer?: string;
  model_number?: string;
  serial_number?: string;
  range_min?: string;
  range_max?: string;
  resolution?: string;
  accuracy?: string;
  unit_of_measure?: string;
  calibration_frequency_months?: number;
  is_traceable?: boolean;
  location_id?: string;
  location_description?: string;
  custodian_id?: string;
  specifications?: Record<string, any>;
}

export interface RecordCalibrationDto {
  gage_id: string;
  calibration_date: Date;
  result: 'PASS' | 'FAIL' | 'ADJUSTED' | 'OUT_OF_TOLERANCE';
  as_found_data?: Record<string, any>;
  as_left_data?: Record<string, any>;
  notes?: string;
  performed_by_id?: string;
  vendor_id?: string;
  certificate_number?: string;
  cost?: number;
}

export interface CreateCapabilityStudyDto {
  study_number?: string;
  name: string;
  description?: string;
  product_id: string;
  product_variant_id?: string;
  characteristic_name: string;
  unit_of_measure?: string;
  target_value?: number;
  lower_spec_limit?: number;
  upper_spec_limit?: number;
  sample_size?: number;
  data_points?: number[];
  performed_by_id?: string;
}

@Injectable()
export class QualityManagementService {
  private readonly logger = new Logger(QualityManagementService.name);

  constructor(
    @InjectRepository(QualityInspection)
    private readonly inspectionRepo: Repository<QualityInspection>,
    @InjectRepository(InspectionCheck)
    private readonly inspectionCheckRepo: Repository<InspectionCheck>,
    @InjectRepository(Checklist)
    private readonly checklistRepo: Repository<Checklist>,
    @InjectRepository(ChecklistItem)
    private readonly checklistItemRepo: Repository<ChecklistItem>,
    @InjectRepository(NonConformance)
    private readonly ncRepo: Repository<NonConformance>,
    @InjectRepository(NonConformanceAction)
    private readonly ncActionRepo: Repository<NonConformanceAction>,
    @InjectRepository(QualityStandard)
    private readonly standardRepo: Repository<QualityStandard>,
    @InjectRepository(QualityStandardRevision)
    private readonly standardRevisionRepo: Repository<QualityStandardRevision>,
    @InjectRepository(Gage)
    private readonly gageRepo: Repository<Gage>,
    @InjectRepository(GageCalibration)
    private readonly gageCalibrationRepo: Repository<GageCalibration>,
    @InjectRepository(CapabilityStudy)
    private readonly capabilityStudyRepo: Repository<CapabilityStudy>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(WorkOrder)
    private readonly workOrderRepo: Repository<WorkOrder>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(InventoryItem)
    private readonly inventoryItemRepo: Repository<InventoryItem>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationService,
  ) {}

  private async requireOrganizationUser(organizationId: string, userId: string, label = 'User'): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id: userId, organization_id: organizationId } });
    if (!user) throw new NotFoundException(`${label} not found in this organization`);
    return user;
  }

  private normalizePagination(page = 1, limit = 20): { page: number; limit: number } {
    const parsedPage = Number(page);
    const parsedLimit = Number(limit);
    if (!Number.isFinite(parsedPage) || !Number.isInteger(parsedPage) || parsedPage < 1 ||
        !Number.isFinite(parsedLimit) || !Number.isInteger(parsedLimit) || parsedLimit < 1) {
      throw new BadRequestException('Page and limit must be positive whole numbers');
    }
    return { page: parsedPage, limit: Math.min(parsedLimit, 100) };
  }

  private validateDateRange(dateFrom: Date, dateTo: Date): void {
    if (!Number.isFinite(dateFrom.getTime()) || !Number.isFinite(dateTo.getTime()) || dateFrom > dateTo) {
      throw new BadRequestException('Date range is invalid');
    }
  }

  // ==================== INSPECTION MANAGEMENT ====================

  async createInspection(organizationId: string, userId: string, dto: CreateInspectionDto): Promise<QualityInspection> {
    if (!Object.values(InspectionType).includes(dto.inspection_type)) {
      throw new BadRequestException('Invalid inspection type');
    }
    for (const [label, value] of [['Lot quantity', dto.lot_quantity], ['Sample size', dto.sample_size]] as const) {
      if (value !== undefined && (!Number.isInteger(value) || value < 0)) {
        throw new BadRequestException(`${label} must be a non-negative whole number`);
      }
    }
    if ((dto.lot_quantity || 0) > 0 && (dto.sample_size || 0) > (dto.lot_quantity || 0)) {
      throw new BadRequestException('Sample size cannot exceed lot quantity');
    }
    if (dto.scheduled_date && !Number.isFinite(new Date(dto.scheduled_date).getTime())) {
      throw new BadRequestException('Scheduled date is invalid');
    }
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

      // Validate inspector if provided
      let inspector: User | null = null;
      if (dto.inspector_id) {
        inspector = await this.userRepo.findOne({ where: { id: dto.inspector_id, organization_id: organizationId } });
        if (!inspector) {
          throw new NotFoundException('Inspector not found');
        }
      }

      // Validate work order if provided
      if (dto.work_order_id) {
        const wo = await this.workOrderRepo.findOne({ where: { id: dto.work_order_id, organization_id: organizationId } });
        if (!wo) {
          throw new NotFoundException('Work Order not found');
        }
      }

      // Validate purchase order if provided
      if (dto.purchase_order_id) {
        const po = await this.poRepo.findOne({ where: { id: dto.purchase_order_id, organization_id: organizationId } });
        if (!po) {
          throw new NotFoundException('Purchase Order not found');
        }
      }

      if (dto.inventory_item_id) {
        const inventoryItem = await this.inventoryItemRepo.findOne({ where: { id: dto.inventory_item_id }, relations: ['warehouse'] });
        if (!inventoryItem || inventoryItem.warehouse?.organization_id !== organizationId) {
          throw new NotFoundException('Inventory item not found');
        }
      }

      // Generate inspection number
      const inspectionNumber = await this.generateInspectionNumber(organizationId, dto.inspection_type);

      // Create inspection
      const inspection = this.inspectionRepo.create({
        organization_id: organizationId,
        inspection_number: inspectionNumber,
        inspection_type: dto.inspection_type,
        status: InspectionStatus.SCHEDULED,
        product_id: dto.product_id,
        product_variant_id: dto.product_variant_id,
        lot_id: dto.lot_id,
        lot_number: dto.lot_number,
        lot_quantity: dto.lot_quantity || 0,
        sample_size: dto.sample_size || 0,
        sampling_method: dto.sampling_method || SamplingMethod.AQL,
        aql_level: dto.aql_level,
        work_order_id: dto.work_order_id,
        purchase_order_id: dto.purchase_order_id,
        inventory_item_id: dto.inventory_item_id,
        supplier_id: dto.supplier_id,
        customer_id: dto.customer_id,
        scheduled_date: dto.scheduled_date,
        inspector_id: dto.inspector_id,
        notes: dto.notes,
      });

      const savedInspection = await queryRunner.manager.save(inspection);

      // If checklist provided, create checks from checklist
      if (dto.checklist_id) {
        await this.createChecksFromChecklist(queryRunner, savedInspection, dto.checklist_id, organizationId);
      }

      await queryRunner.commitTransaction();

      // Emit event
      this.eventEmitter.emit('quality.inspection.created', {
        inspection: savedInspection,
        userId,
        organizationId,
      });

      // Audit
      await this.auditService.log({
        organization_id: organizationId,
        user_id: userId,
        action: 'CREATE',
        entity_type: 'QualityInspection',
        entity_id: savedInspection.id,
        new_values: savedInspection,
      });

      // Notify inspector
      if (inspector) {
        await this.notificationsService.sendNotification({
          organization_id: organizationId,
          user_ids: [inspector.id],
          title: 'New Inspection Assigned',
          message: `Inspection ${inspectionNumber} has been assigned to you`,
          type: 'INFO',
          metadata: { entity_type: 'QualityInspection', entity_id: savedInspection.id },
        });
      }

      return savedInspection;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async generateInspectionNumber(organizationId: string, type: InspectionType): Promise<string> {
    const prefix = 'QI';
    const typeCode = type.substring(0, 3).toUpperCase();
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.inspectionRepo.count({
      where: {
        organization_id: organizationId,
        inspection_number: Like(`${prefix}-${typeCode}-${dateStr}-%`),
      },
    });
    return `${prefix}-${typeCode}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  private async createChecksFromChecklist(
    queryRunner: any,
    inspection: QualityInspection,
    checklistId: string,
    organizationId: string,
  ): Promise<void> {
    const checklist = await this.checklistRepo.findOne({
      where: { id: checklistId, organization_id: organizationId },
      relations: ['items'],
    });

    if (!checklist || !checklist.items?.length) {
      this.logger.warn(`Checklist ${checklistId} not found or empty`);
      return;
    }

    const checks = checklist.items.map((item, index) => {
      const check = this.inspectionCheckRepo.create({
        inspection_id: inspection.id,
        checklist_item_id: item.id,
        sequence: item.sequence,
        name: item.name,
        description: item.description,
        check_type: item.check_type,
        result: InspectionResult.PENDING,
        target_value: item.target_value,
        lower_spec_limit: item.lower_spec_limit,
        upper_spec_limit: item.upper_spec_limit,
        unit_of_measure: item.unit_of_measure,
        tolerance: item.tolerance,
        expected_value: item.expected_value,
        acceptable_values: item.acceptable_values,
        reference_images: item.reference_images,
      });
      return check;
    });

    await queryRunner.manager.save(checks);

    // Update inspection total checks
    inspection.total_checks = checks.length;
    await queryRunner.manager.save(inspection);
  }

  async getInspection(organizationId: string, id: string): Promise<QualityInspection> {
    const inspection = await this.inspectionRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: [
        'product',
        'work_order',
        'purchase_order',
        'inspector',
        'reviewed_by',
        'checks',
        'checks.checklist_item',
        'checks.performed_by',
        'non_conformances',
      ],
    });

    if (!inspection) {
      throw new NotFoundException('Inspection not found');
    }

    return inspection;
  }

  async getInspections(
    organizationId: string,
    filters: {
      status?: InspectionStatus;
      inspection_type?: InspectionType;
      product_id?: string;
      work_order_id?: string;
      purchase_order_id?: string;
      inspector_id?: string;
      date_from?: Date;
      date_to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: QualityInspection[]; total: number; page: number; limit: number }> {
    const { status, inspection_type, product_id, work_order_id, purchase_order_id, inspector_id, date_from, date_to, page = 1, limit = 20 } = filters;
    const pagination = this.normalizePagination(page, limit);
    if ((date_from && !Number.isFinite(date_from.getTime())) || (date_to && !Number.isFinite(date_to.getTime()))) {
      throw new BadRequestException('Date filter is invalid');
    }
    if (date_from && date_to) this.validateDateRange(date_from, date_to);

    const query = this.inspectionRepo.createQueryBuilder('i')
      .where('i.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('i.product', 'product')
      .leftJoinAndSelect('i.inspector', 'inspector')
      .leftJoinAndSelect('i.work_order', 'work_order')
      .leftJoinAndSelect('i.purchase_order', 'purchase_order');

    if (status) query.andWhere('i.status = :status', { status });
    if (inspection_type) query.andWhere('i.inspection_type = :inspection_type', { inspection_type });
    if (product_id) query.andWhere('i.product_id = :product_id', { product_id });
    if (work_order_id) query.andWhere('i.work_order_id = :work_order_id', { work_order_id });
    if (purchase_order_id) query.andWhere('i.purchase_order_id = :purchase_order_id', { purchase_order_id });
    if (inspector_id) query.andWhere('i.inspector_id = :inspector_id', { inspector_id });
    if (date_from) query.andWhere('i.scheduled_date >= :date_from', { date_from });
    if (date_to) query.andWhere('i.scheduled_date <= :date_to', { date_to });

    query.orderBy('i.scheduled_date', 'ASC')
      .skip((pagination.page - 1) * pagination.limit)
      .take(pagination.limit);

    const [data, total] = await query.getManyAndCount();

    return { data, total, ...pagination };
  }

  async startInspection(organizationId: string, id: string, userId: string): Promise<QualityInspection> {
    const inspection = await this.getInspection(organizationId, id);

    if (inspection.status !== InspectionStatus.SCHEDULED && inspection.status !== InspectionStatus.DRAFT) {
      throw new BadRequestException('Inspection must be in scheduled or draft status to start');
    }

    inspection.status = InspectionStatus.IN_PROGRESS;
    inspection.started_at = new Date();
    inspection.inspector_id = userId;

    const updated = await this.inspectionRepo.save(inspection);

    // Emit event
    this.eventEmitter.emit('quality.inspection.started', {
      inspection: updated,
      userId,
      organizationId,
    });

    return updated;
  }

  async recordCheckResult(
    organizationId: string,
    inspectionId: string,
    checkId: string,
    userId: string,
    dto: {
      result: InspectionResult;
      measured_value?: number;
      actual_value?: string;
      captured_images?: string[];
      notes?: string;
    },
  ): Promise<InspectionCheck> {
    if (!Object.values(InspectionResult).includes(dto.result)) {
      throw new BadRequestException('Invalid inspection check result');
    }
    if (dto.measured_value !== undefined && !Number.isFinite(dto.measured_value)) {
      throw new BadRequestException('Measured value must be a finite number');
    }
    const check = await this.inspectionCheckRepo.findOne({
      where: { id: checkId, inspection_id: inspectionId },
      relations: ['inspection', 'checklist_item'],
    });

    if (!check) {
      throw new NotFoundException('Inspection check not found');
    }

    if (check.inspection.organization_id !== organizationId) {
      throw new ForbiddenException('Access denied');
    }

    if (check.inspection.status !== InspectionStatus.IN_PROGRESS) {
      throw new BadRequestException('Inspection must be in progress to record results');
    }

    check.result = dto.result;
    check.measured_value = dto.measured_value;
    check.actual_value = dto.actual_value;
    check.captured_images = dto.captured_images;
    check.notes = dto.notes;
    check.performed_by_id = userId;
    check.performed_at = new Date();

    const updated = await this.inspectionCheckRepo.save(check);

    // Update inspection counters
    await this.updateInspectionCounters(organizationId, inspectionId);

    // If failed, create non-conformance automatically
    if (dto.result === InspectionResult.FAIL) {
      await this.createNonConformanceFromCheck(organizationId, userId, {
        title: `Failed check: ${check.name}`,
        description: `Check "${check.name}" failed during inspection ${check.inspection.inspection_number}`,
        severity: check.checklist_item?.is_critical ? NonConformanceSeverity.CRITICAL : NonConformanceSeverity.MAJOR,
        source: NonConformanceSource.INSPECTION,
        inspection_id: inspectionId,
        product_id: check.inspection.product_id,
        product_variant_id: check.inspection.product_variant_id,
        lot_id: check.inspection.lot_id,
        lot_number: check.inspection.lot_number,
        detected_quantity: 1,
        work_order_id: check.inspection.work_order_id,
        purchase_order_id: check.inspection.purchase_order_id,
        assigned_to_id: check.inspection.inspector_id,
      });
    }

    // Emit event
    this.eventEmitter.emit('quality.check.result_recorded', {
      check: updated,
      inspection: check.inspection,
      userId,
      organizationId,
    });

    return updated;
  }

  private async updateInspectionCounters(organizationId: string, inspectionId: string): Promise<void> {
    const checks = await this.inspectionCheckRepo.find({
      where: { inspection_id: inspectionId },
    });

    const total = checks.length;
    const passed = checks.filter(c => c.result === InspectionResult.PASS).length;
    const failed = checks.filter(c => c.result === InspectionResult.FAIL).length;
    const warning = checks.filter(c => c.result === InspectionResult.CONDITIONAL_PASS || c.result === InspectionResult.REWORK_REQUIRED).length;
    // Pending checks are incomplete; counting them as N/A incorrectly reports work as complete.
    const na = 0;

    const passRate = total > 0 ? (passed / total) * 100 : 0;

    await this.inspectionRepo.update({ id: inspectionId, organization_id: organizationId }, {
      total_checks: total,
      passed_checks: passed,
      failed_checks: failed,
      warning_checks: warning,
      na_checks: na,
      pass_rate: passRate,
    });
  }

  async completeInspection(
    organizationId: string,
    id: string,
    userId: string,
    dto: {
      result: InspectionResult;
      notes?: string;
      failure_analysis?: string;
      corrective_action?: string;
      accepted_quantity?: number;
      rejected_quantity?: number;
      rework_quantity?: number;
    },
  ): Promise<QualityInspection> {
    const inspection = await this.getInspection(organizationId, id);

    if (inspection.status !== InspectionStatus.IN_PROGRESS) {
      throw new BadRequestException('Inspection must be in progress to complete');
    }

    if (!Object.values(InspectionResult).includes(dto.result) || dto.result === InspectionResult.PENDING) {
      throw new BadRequestException('A final inspection result is required');
    }

    const quantities = [dto.accepted_quantity, dto.rejected_quantity, dto.rework_quantity]
      .filter((value): value is number => value !== undefined);
    if (quantities.some((value) => !Number.isInteger(value) || value < 0)) {
      throw new BadRequestException('Inspection quantities must be non-negative whole numbers');
    }
    const measuredQuantity = (dto.accepted_quantity ?? 0) + (dto.rejected_quantity ?? 0) + (dto.rework_quantity ?? 0);
    if (inspection.lot_quantity > 0 && measuredQuantity > inspection.lot_quantity) {
      throw new BadRequestException('Accepted, rejected, and rework quantities cannot exceed the lot quantity');
    }
    const unresolvedChecks = await this.inspectionCheckRepo.count({
      where: { inspection_id: id, result: InspectionResult.PENDING },
    });
    if (unresolvedChecks > 0) {
      throw new BadRequestException('All inspection checks must have a result before completing the inspection');
    }

    inspection.status = dto.result === InspectionResult.FAIL || dto.result === InspectionResult.SCRAP
      ? InspectionStatus.FAILED
      : InspectionStatus.COMPLETED;
    inspection.result = dto.result;
    inspection.completed_at = new Date();
    inspection.notes = dto.notes ? `${inspection.notes || ''}\n[${new Date().toISOString()}] ${userId}: ${dto.notes}` : inspection.notes;
    inspection.failure_analysis = dto.failure_analysis;
    inspection.corrective_action = dto.corrective_action;
    inspection.accepted_quantity = dto.accepted_quantity ?? 0;
    inspection.rejected_quantity = dto.rejected_quantity ?? 0;
    inspection.rework_quantity = dto.rework_quantity ?? 0;
    inspection.measured_quantity = measuredQuantity;

    await this.inspectionRepo.save(inspection);
    await this.updateInspectionCounters(organizationId, id);
    const refreshed = await this.getInspection(organizationId, id);

    // Emit event
    this.eventEmitter.emit('quality.inspection.completed', {
      inspection: refreshed,
      userId,
      organizationId,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'COMPLETE',
      entity_type: 'QualityInspection',
      entity_id: id,
      new_values: { status: refreshed.status, result: dto.result },
    });

    return refreshed;
  }

  // ==================== NON-CONFORMANCE MANAGEMENT ====================

  async createNonConformance(
    organizationId: string,
    userId: string,
    dto: CreateNonConformanceDto,
  ): Promise<NonConformance> {
    if (!dto.title?.trim() || !Object.values(NonConformanceSeverity).includes(dto.severity) ||
        !Object.values(NonConformanceSource).includes(dto.source)) {
      throw new BadRequestException('Title, valid severity, and valid source are required');
    }
    for (const [label, value] of [['Affected quantity', dto.affected_quantity], ['Detected quantity', dto.detected_quantity]] as const) {
      if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
        throw new BadRequestException(`${label} must be a non-negative number`);
      }
    }
    await this.validateNonConformanceReferences(organizationId, dto);
    const ncNumber = await this.generateNCNumber(organizationId);

    const nc = this.ncRepo.create({
      organization_id: organizationId,
      nc_number: ncNumber,
      title: dto.title,
      description: dto.description,
      severity: dto.severity,
      source: dto.source,
      inspection_id: dto.inspection_id,
      product_id: dto.product_id,
      product_variant_id: dto.product_variant_id,
      lot_id: dto.lot_id,
      lot_number: dto.lot_number,
      affected_quantity: dto.affected_quantity ?? 0,
      detected_quantity: dto.detected_quantity ?? 0,
      supplier_id: dto.supplier_id,
      customer_id: dto.customer_id,
      work_order_id: dto.work_order_id,
      purchase_order_id: dto.purchase_order_id,
      reported_date: new Date(),
      reported_by_id: userId,
      assigned_to_id: dto.assigned_to_id,
      root_cause_analyst_id: dto.root_cause_analyst_id,
      corrective_action_due_date: dto.corrective_action_due_date,
      preventive_action_due_date: dto.preventive_action_due_date,
      attachments: dto.attachments,
    });

    const saved = await this.ncRepo.save(nc);

    // Create default actions
    await this.createDefaultNCActions(saved.id, organizationId, userId);

    // Emit event
    this.eventEmitter.emit('quality.non_conformance.created', {
      nonConformance: saved,
      userId,
      organizationId,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'NonConformance',
      entity_id: saved.id,
      new_values: saved,
    });

    // Notify assignee
    if (dto.assigned_to_id) {
      await this.notificationsService.sendNotification({
        organization_id: organizationId,
        user_ids: [dto.assigned_to_id],
        title: 'New Non-Conformance Assigned',
        message: `Non-Conformance ${ncNumber} has been assigned to you`,
        type: 'WARNING',
        metadata: { entity_type: 'NonConformance', entity_id: saved.id },
      });
    }

    return saved;
  }

  private async generateNCNumber(organizationId: string): Promise<string> {
    const prefix = 'NC';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.ncRepo.count({
      where: {
        organization_id: organizationId,
        nc_number: Like(`${prefix}-${dateStr}-%`),
      },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  private async createDefaultNCActions(ncId: string, organizationId: string, userId: string): Promise<void> {
    const actions = [
      {
        non_conformance_id: ncId,
        action_type: 'CONTAINMENT',
        title: 'Immediate Containment',
        description: 'Implement immediate containment actions to prevent further non-conforming product from reaching customer',
        status: 'PENDING',
        assigned_to_id: userId,
        due_date: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
        organization_id: organizationId,
      },
      {
        non_conformance_id: ncId,
        action_type: 'CORRECTIVE',
        title: 'Root Cause Analysis',
        description: 'Perform root cause analysis to identify the fundamental cause of the non-conformance',
        status: 'PENDING',
        assigned_to_id: userId,
        due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
        organization_id: organizationId,
      },
      {
        non_conformance_id: ncId,
        action_type: 'CORRECTIVE',
        title: 'Corrective Action Implementation',
        description: 'Implement corrective actions to eliminate the root cause',
        status: 'PENDING',
        assigned_to_id: userId,
        due_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
        organization_id: organizationId,
      },
      {
        non_conformance_id: ncId,
        action_type: 'PREVENTIVE',
        title: 'Preventive Action',
        description: 'Implement preventive actions to prevent recurrence',
        status: 'PENDING',
        assigned_to_id: userId,
        due_date: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000), // 60 days
        organization_id: organizationId,
      },
      {
        non_conformance_id: ncId,
        action_type: 'VERIFICATION',
        title: 'Effectiveness Verification',
        description: 'Verify that corrective and preventive actions are effective',
        status: 'PENDING',
        assigned_to_id: userId,
        due_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
        organization_id: organizationId,
      },
    ];

    await this.ncActionRepo.save(actions);
  }

  private async validateNonConformanceReferences(organizationId: string, dto: CreateNonConformanceDto): Promise<void> {
    if (dto.inspection_id) await this.getInspection(organizationId, dto.inspection_id);
    if (dto.product_id) {
      const product = await this.productRepo.findOne({ where: { id: dto.product_id, organization_id: organizationId } });
      if (!product) throw new NotFoundException('Product not found');
    }
    if (dto.work_order_id) {
      const workOrder = await this.workOrderRepo.findOne({ where: { id: dto.work_order_id, organization_id: organizationId } });
      if (!workOrder) throw new NotFoundException('Work order not found');
    }
    if (dto.purchase_order_id) {
      const purchaseOrder = await this.poRepo.findOne({ where: { id: dto.purchase_order_id, organization_id: organizationId } });
      if (!purchaseOrder) throw new NotFoundException('Purchase order not found');
    }
    const userIds = [dto.assigned_to_id, dto.root_cause_analyst_id].filter((id): id is string => Boolean(id));
    if (userIds.length) {
      const users = await this.userRepo.find({ where: { id: In(userIds), organization_id: organizationId } });
      if (new Set(users.map((user) => user.id)).size !== new Set(userIds).size) {
        throw new NotFoundException('Assigned user not found in this organization');
      }
    }
  }

  private async createNonConformanceFromCheck(
    organizationId: string,
    userId: string,
    dto: CreateNonConformanceDto,
  ): Promise<NonConformance> {
    // Check if NC already exists for this check
    const existing = await this.ncRepo.findOne({
      where: {
        organization_id: organizationId,
        inspection_id: dto.inspection_id,
        product_id: dto.product_id,
        description: dto.description,
      },
    });

    if (existing) {
      return existing;
    }

    return this.createNonConformance(organizationId, userId, dto);
  }

  async getNonConformance(organizationId: string, id: string): Promise<NonConformance> {
    const nc = await this.ncRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: [
        'inspection',
        'product',
        'reported_by',
        'assigned_to',
        'root_cause_analyst',
        'corrective_action_owner',
        'preventive_action_owner',
        'verified_by',
        'closed_by',
        'actions',
        'actions.assigned_to',
        'actions.completed_by',
      ],
    });

    if (!nc) {
      throw new NotFoundException('Non-Conformance not found');
    }

    return nc;
  }

  async getNonConformances(
    organizationId: string,
    filters: {
      status?: NonConformanceStatus;
      severity?: NonConformanceSeverity;
      source?: NonConformanceSource;
      product_id?: string;
      assigned_to_id?: string;
      date_from?: Date;
      date_to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: NonConformance[]; total: number; page: number; limit: number }> {
    const { status, severity, source, product_id, assigned_to_id, date_from, date_to, page = 1, limit = 20 } = filters;
    const pagination = this.normalizePagination(page, limit);
    if ((date_from && !Number.isFinite(date_from.getTime())) || (date_to && !Number.isFinite(date_to.getTime()))) {
      throw new BadRequestException('Date filter is invalid');
    }
    if (date_from && date_to) this.validateDateRange(date_from, date_to);

    const query = this.ncRepo.createQueryBuilder('nc')
      .where('nc.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('nc.product', 'product')
      .leftJoinAndSelect('nc.assigned_to', 'assigned_to')
      .leftJoinAndSelect('nc.actions', 'actions');

    if (status) query.andWhere('nc.status = :status', { status });
    if (severity) query.andWhere('nc.severity = :severity', { severity });
    if (source) query.andWhere('nc.source = :source', { source });
    if (product_id) query.andWhere('nc.product_id = :product_id', { product_id });
    if (assigned_to_id) query.andWhere('nc.assigned_to_id = :assigned_to_id', { assigned_to_id });
    if (date_from) query.andWhere('nc.reported_date >= :date_from', { date_from });
    if (date_to) query.andWhere('nc.reported_date <= :date_to', { date_to });

    query.orderBy('nc.reported_date', 'DESC')
      .skip((pagination.page - 1) * pagination.limit)
      .take(pagination.limit);

    const [data, total] = await query.getManyAndCount();

    return { data, total, ...pagination };
  }

  async updateNCStatus(
    organizationId: string,
    id: string,
    status: NonConformanceStatus,
    userId: string,
    notes?: string,
  ): Promise<NonConformance> {
    if (!Object.values(NonConformanceStatus).includes(status)) {
      throw new BadRequestException('Invalid non-conformance status');
    }
    const nc = await this.getNonConformance(organizationId, id);

    const oldStatus = nc.status;
    nc.status = status;

    const now = new Date();
    switch (status) {
      case NonConformanceStatus.ROOT_CAUSE_ANALYSIS:
        nc.root_cause_identified_at = now;
        break;
      case NonConformanceStatus.CORRECTIVE_ACTION_COMPLETED:
        nc.corrective_action_completed_at = now;
        break;
      case NonConformanceStatus.VERIFIED:
        nc.verified_at = now;
        nc.verified_by_id = userId;
        break;
      case NonConformanceStatus.CLOSED:
        nc.closed_at = now;
        nc.closed_by_id = userId;
        break;
    }

    const updated = await this.ncRepo.save(nc);

    // Emit event
    this.eventEmitter.emit('quality.non_conformance.status_changed', {
      nonConformance: updated,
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
      entity_type: 'NonConformance',
      entity_id: id,
      old_values: { status: oldStatus },
      new_values: { status },
    });

    return updated;
  }

  async addNCAction(
    organizationId: string,
    ncId: string,
    userId: string,
    dto: {
      action_type: string;
      title: string;
      description?: string;
      assigned_to_id?: string;
      due_date?: Date;
      estimated_cost?: number;
    },
  ): Promise<NonConformanceAction> {
    const nc = await this.getNonConformance(organizationId, ncId);
    if (!['CONTAINMENT', 'CORRECTIVE', 'PREVENTIVE', 'VERIFICATION', 'REVIEW'].includes(dto.action_type)) {
      throw new BadRequestException('Invalid non-conformance action type');
    }
    if (dto.assigned_to_id) await this.requireOrganizationUser(organizationId, dto.assigned_to_id, 'Assignee');
    if (!dto.title?.trim()) throw new BadRequestException('Action title is required');
    if (dto.due_date && !Number.isFinite(new Date(dto.due_date).getTime())) {
      throw new BadRequestException('Action due date is invalid');
    }
    if (dto.estimated_cost !== undefined && (!Number.isFinite(dto.estimated_cost) || dto.estimated_cost < 0)) {
      throw new BadRequestException('Estimated cost must be a non-negative number');
    }

    const action = this.ncActionRepo.create({
      non_conformance_id: ncId,
      action_type: dto.action_type,
      title: dto.title?.trim(),
      description: dto.description,
      status: 'PENDING',
      assigned_to_id: dto.assigned_to_id,
      due_date: dto.due_date,
      estimated_cost: dto.estimated_cost ?? 0,
    });

    const saved = await this.ncActionRepo.save(action);

    // Emit event
    this.eventEmitter.emit('quality.nc_action.created', {
      action: saved,
      nonConformance: nc,
      userId,
      organizationId,
    });

    // Notify assignee
    if (dto.assigned_to_id) {
      await this.notificationsService.sendNotification({
        organization_id: organizationId,
        user_ids: [dto.assigned_to_id],
        title: 'New NC Action Assigned',
        message: `Action "${dto.title}" has been assigned to you for NC ${nc.nc_number}`,
        type: 'INFO',
        metadata: { entity_type: 'NonConformanceAction', entity_id: saved.id },
      });
    }

    return saved;
  }

  async completeNCAction(
    organizationId: string,
    actionId: string,
    userId: string,
    dto: {
      completion_notes?: string;
      actual_cost?: number;
    },
  ): Promise<NonConformanceAction> {
    const action = await this.ncActionRepo.findOne({
      where: { id: actionId },
      relations: ['non_conformance'],
    });

    if (!action || action.non_conformance.organization_id !== organizationId) {
      throw new NotFoundException('Action not found');
    }
    if (action.status === 'COMPLETED' || action.status === 'CANCELLED') {
      throw new BadRequestException('This action can no longer be completed');
    }
    if (dto.actual_cost !== undefined && (!Number.isFinite(dto.actual_cost) || dto.actual_cost < 0)) {
      throw new BadRequestException('Actual cost must be a non-negative number');
    }

    action.status = 'COMPLETED';
    action.completed_at = new Date();
    action.completed_by_id = userId;
    action.completion_notes = dto.completion_notes;
    action.actual_cost = dto.actual_cost ?? 0;

    const saved = await this.ncActionRepo.save(action);

    // Check if all actions of same type are completed
    await this.checkAndUpdateNCStatus(action.non_conformance_id, organizationId);

    // Emit event
    this.eventEmitter.emit('quality.nc_action.completed', {
      action: saved,
      nonConformance: action.non_conformance,
      userId,
      organizationId,
    });

    return saved;
  }

  private async checkAndUpdateNCStatus(ncId: string, organizationId: string): Promise<void> {
    const nc = await this.ncRepo.findOne({
      where: { id: ncId, organization_id: organizationId },
      relations: ['actions'],
    });

    if (!nc) return;

    const containmentActions = nc.actions.filter(a => a.action_type === 'CONTAINMENT');
    const correctiveActions = nc.actions.filter(a => a.action_type === 'CORRECTIVE');
    const preventiveActions = nc.actions.filter(a => a.action_type === 'PREVENTIVE');
    const verificationActions = nc.actions.filter(a => a.action_type === 'VERIFICATION');

    const allContainmentDone = containmentActions.every(a => a.status === 'COMPLETED');
    const allCorrectiveDone = correctiveActions.every(a => a.status === 'COMPLETED');
    const allPreventiveDone = preventiveActions.every(a => a.status === 'COMPLETED');
    const allVerificationDone = verificationActions.every(a => a.status === 'COMPLETED');

    let newStatus = nc.status;

    if (nc.status === NonConformanceStatus.OPEN && allContainmentDone) {
      newStatus = NonConformanceStatus.CORRECTIVE_ACTION_PLANNED;
    } else if (nc.status === NonConformanceStatus.CORRECTIVE_ACTION_PLANNED && allCorrectiveDone) {
      newStatus = NonConformanceStatus.CORRECTIVE_ACTION_COMPLETED;
    } else if (nc.status === NonConformanceStatus.CORRECTIVE_ACTION_COMPLETED && allPreventiveDone) {
      newStatus = NonConformanceStatus.VERIFICATION_PENDING;
    } else if (nc.status === NonConformanceStatus.VERIFICATION_PENDING && allVerificationDone) {
      newStatus = NonConformanceStatus.VERIFIED;
    }

    if (newStatus !== nc.status) {
      nc.status = newStatus;
      await this.ncRepo.save(nc);
    }
  }

  // ==================== CHECKLIST MANAGEMENT ====================

  async createChecklist(organizationId: string, userId: string, dto: CreateChecklistDto): Promise<Checklist> {
    if (!dto.code?.trim() || !dto.name?.trim() || !Object.values(InspectionType).includes(dto.inspection_type)) {
      throw new BadRequestException('Checklist code, name, and valid inspection type are required');
    }
    const allowedCheckTypes = ['VARIABLE', 'ATTRIBUTE', 'VISUAL', 'DIMENSIONAL', 'FUNCTIONAL', 'DOCUMENTATION'];
    if (!Array.isArray(dto.items) || dto.items.some((item) =>
      !item.name?.trim() || !Number.isInteger(item.sequence) || item.sequence < 0 || !allowedCheckTypes.includes(item.check_type) ||
      (item.lower_spec_limit !== undefined && item.upper_spec_limit !== undefined && item.lower_spec_limit > item.upper_spec_limit))) {
      throw new BadRequestException('Checklist items contain invalid sequence, name, type, or specification limits');
    }
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Validate product if provided
      if (dto.product_id) {
        const product = await this.productRepo.findOne({ where: { id: dto.product_id, organization_id: organizationId } });
        if (!product) {
          throw new NotFoundException('Product not found');
        }
      }

      // Check for existing code
      const existing = await this.checklistRepo.findOne({
        where: { code: dto.code, organization_id: organizationId },
      });
      if (existing) {
        throw new BadRequestException('Checklist with this code already exists');
      }

      const checklist = this.checklistRepo.create({
        code: dto.code,
        name: dto.name,
        description: dto.description,
        inspection_type: dto.inspection_type,
        product_id: dto.product_id,
        product_variant_id: dto.product_variant_id,
        version: dto.version || 1,
        is_mandatory: dto.is_mandatory || false,
        created_by_id: userId,
        organization_id: organizationId,
      });

      const saved = await queryRunner.manager.save(checklist);

      // Create items
      if (dto.items?.length) {
        const items = dto.items.map(item => this.checklistItemRepo.create({
          checklist_id: saved.id,
          sequence: item.sequence,
          name: item.name,
          description: item.description,
          check_type: item.check_type,
          target_value: item.target_value,
          lower_spec_limit: item.lower_spec_limit,
          upper_spec_limit: item.upper_spec_limit,
          unit_of_measure: item.unit_of_measure,
          tolerance: item.tolerance,
          expected_value: item.expected_value,
          acceptable_values: item.acceptable_values,
          reference_images: item.reference_images,
          is_mandatory: item.is_mandatory !== false,
          is_critical: item.is_critical || false,
          severity: item.severity || 1,
        }));

        await queryRunner.manager.save(items);
      }

      await queryRunner.commitTransaction();

      // Audit
      await this.auditService.log({
        organization_id: organizationId,
        user_id: userId,
        action: 'CREATE',
        entity_type: 'Checklist',
        entity_id: saved.id,
        new_values: saved,
      });

      return saved;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getChecklist(organizationId: string, id: string): Promise<Checklist> {
    const checklist = await this.checklistRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['items', 'product', 'created_by', 'approved_by'],
    });

    if (!checklist) {
      throw new NotFoundException('Checklist not found');
    }

    return checklist;
  }

  async getChecklists(organizationId: string, filters: {
    inspection_type?: InspectionType;
    product_id?: string;
    is_active?: boolean;
  } = {}): Promise<Checklist[]> {
    const { inspection_type, product_id, is_active } = filters;

    const query = this.checklistRepo.createQueryBuilder('cl')
      .where('cl.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('cl.items', 'items')
      .leftJoinAndSelect('cl.product', 'product');

    if (inspection_type) query.andWhere('cl.inspection_type = :inspection_type', { inspection_type });
    if (product_id) query.andWhere('cl.product_id = :product_id', { product_id });
    if (is_active !== undefined) query.andWhere('cl.is_active = :is_active', { is_active });

    return query.orderBy('cl.name', 'ASC').getMany();
  }

  // ==================== GAGE MANAGEMENT ====================

  async createGage(organizationId: string, userId: string, dto: CreateGageDto): Promise<Gage> {
    if (!dto.asset_number?.trim() || !dto.name?.trim() || !Object.values(GageType).includes(dto.gage_type)) {
      throw new BadRequestException('Gage asset number, name, and valid type are required');
    }
    if (dto.custodian_id) await this.requireOrganizationUser(organizationId, dto.custodian_id, 'Gage custodian');
    if (dto.calibration_frequency_months !== undefined && (!Number.isInteger(dto.calibration_frequency_months) || dto.calibration_frequency_months <= 0)) {
      throw new BadRequestException('Calibration frequency must be a positive whole number of months');
    }
    // Check for existing asset number
    const existing = await this.gageRepo.findOne({
      where: { asset_number: dto.asset_number, organization_id: organizationId },
    });
    if (existing) {
      throw new BadRequestException('Gage with this asset number already exists');
    }

    // Calculate next calibration date
    let nextCalDate: Date | null = null;
    if (dto.calibration_frequency_months) {
      nextCalDate = new Date();
      nextCalDate.setMonth(nextCalDate.getMonth() + dto.calibration_frequency_months);
    }

    const gage = this.gageRepo.create({
      ...dto,
      next_calibration_date: nextCalDate,
      organization_id: organizationId,
    });

    const saved = await this.gageRepo.save(gage);

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'Gage',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  async getGage(organizationId: string, id: string): Promise<Gage> {
    const gage = await this.gageRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['calibrations', 'custodian', 'calibrated_by'],
    });

    if (!gage) {
      throw new NotFoundException('Gage not found');
    }

    return gage;
  }

  async getGages(
    organizationId: string,
    filters: {
      status?: GageStatus;
      gage_type?: GageType;
      overdue_only?: boolean;
    } = {},
  ): Promise<Gage[]> {
    const { status, gage_type, overdue_only } = filters;

    const query = this.gageRepo.createQueryBuilder('g')
      .where('g.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('g.custodian', 'custodian')
      .leftJoinAndSelect('g.calibrations', 'calibrations');

    if (status) query.andWhere('g.status = :status', { status });
    if (gage_type) query.andWhere('g.gage_type = :gage_type', { gage_type });
    if (overdue_only) {
      query.andWhere('g.next_calibration_date IS NOT NULL')
        .andWhere('g.next_calibration_date < :now', { now: new Date() });
    }

    return query.orderBy('g.asset_number', 'ASC').getMany();
  }

  async recordCalibration(organizationId: string, userId: string, dto: RecordCalibrationDto): Promise<GageCalibration> {
    const gage = await this.getGage(organizationId, dto.gage_id);
    const performerId = dto.performed_by_id || userId;
    await this.requireOrganizationUser(organizationId, performerId, 'Calibration performer');
    if (!['PASS', 'FAIL', 'ADJUSTED', 'OUT_OF_TOLERANCE'].includes(dto.result)) {
      throw new BadRequestException('Invalid calibration result');
    }
    if (!Number.isFinite(new Date(dto.calibration_date).getTime())) {
      throw new BadRequestException('Calibration date is invalid');
    }
    if (dto.cost !== undefined && (!Number.isFinite(dto.cost) || dto.cost < 0)) {
      throw new BadRequestException('Calibration cost must be a non-negative number');
    }

    const calibration = this.gageCalibrationRepo.create({
      gage_id: dto.gage_id,
      calibration_date: dto.calibration_date,
      result: dto.result,
      as_found_data: dto.as_found_data,
      as_left_data: dto.as_left_data,
      notes: dto.notes,
      performed_by_id: performerId,
      vendor_id: dto.vendor_id,
      certificate_number: dto.certificate_number,
      cost: dto.cost || 0,
      organization_id: organizationId,
    });

    const saved = await this.gageCalibrationRepo.save(calibration);

    // Update gage status and next calibration date
    gage.last_calibration_date = dto.calibration_date;
    gage.calibrated_by_id = performerId;
    gage.calibration_results = dto.as_left_data;

    if (dto.result === 'PASS' || dto.result === 'ADJUSTED') {
      gage.status = GageStatus.ACTIVE;
      const nextDate = new Date(dto.calibration_date);
      nextDate.setMonth(nextDate.getMonth() + (gage.calibration_frequency_months || 12));
      gage.next_calibration_date = nextDate;
    } else {
      gage.status = GageStatus.OUT_OF_SERVICE;
    }

    await this.gageRepo.save(gage);

    // Emit event
    this.eventEmitter.emit('quality.gage.calibrated', {
      gage,
      calibration: saved,
      userId,
      organizationId,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CALIBRATE',
      entity_type: 'Gage',
      entity_id: gage.id,
      new_values: { last_calibration_date: gage.last_calibration_date, next_calibration_date: gage.next_calibration_date, status: gage.status },
    });

    // Notify custodian if overdue
    if (gage.custodian_id) {
      await this.notificationsService.sendNotification({
        organization_id: organizationId,
        user_ids: [gage.custodian_id],
        title: `Gage ${gage.asset_number} Calibrated`,
        message: `Calibration completed with result: ${dto.result}`,
        type: dto.result === 'PASS' ? 'SUCCESS' : 'WARNING',
        metadata: { entity_type: 'Gage', entity_id: gage.id },
      });
    }

    return saved;
  }

  // ==================== CAPABILITY STUDIES ====================

  async createCapabilityStudy(organizationId: string, userId: string, dto: CreateCapabilityStudyDto): Promise<CapabilityStudy> {
    const studyNumber = dto.study_number || await this.generateStudyNumber(organizationId);
    const performedById = dto.performed_by_id || userId;
    await this.requireOrganizationUser(organizationId, performedById, 'Study performer');
    if (dto.data_points && (dto.data_points.length > 100_000 || dto.data_points.some((value) => !Number.isFinite(value)))) {
      throw new BadRequestException('Capability study data must contain at most 100,000 finite measurements');
    }
    if (dto.lower_spec_limit !== undefined && dto.upper_spec_limit !== undefined && dto.lower_spec_limit >= dto.upper_spec_limit) {
      throw new BadRequestException('Upper specification limit must be greater than the lower specification limit');
    }
    if (dto.sample_size !== undefined && (!Number.isInteger(dto.sample_size) || dto.sample_size < 2)) {
      throw new BadRequestException('Capability study sample size must be at least 2');
    }

    // Validate product
    const product = await this.productRepo.findOne({ where: { id: dto.product_id, organization_id: organizationId } });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Calculate statistics from data points
    const stats = this.calculateProcessCapability(dto.data_points || [], {
      target: dto.target_value,
      lsl: dto.lower_spec_limit,
      usl: dto.upper_spec_limit,
    });

    const study = this.capabilityStudyRepo.create({
      study_number: studyNumber,
      name: dto.name,
      description: dto.description,
      status: CapabilityStudyStatus.IN_PROGRESS,
      product_id: dto.product_id,
      product_variant_id: dto.product_variant_id,
      characteristic_name: dto.characteristic_name,
      unit_of_measure: dto.unit_of_measure,
      target_value: dto.target_value,
      lower_spec_limit: dto.lower_spec_limit,
      upper_spec_limit: dto.upper_spec_limit,
      sample_size: dto.sample_size || 30,
      actual_sample_size: dto.data_points?.length || 0,
      data_points: dto.data_points,
      performed_by_id: performedById,
      ...stats,
      organization_id: organizationId,
    });

    const saved = await this.capabilityStudyRepo.save(study);

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'CapabilityStudy',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  private calculateProcessCapability(data: number[], specs: { target?: number; lsl?: number; usl?: number }): Record<string, any> {
    if (!data.length) return {};

    const n = data.length;
    const mean = data.reduce((a, b) => a + b, 0) / n;
    const squaredDeviationTotal = data.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0);
    const stdDev = n > 1 ? Math.sqrt(squaredDeviationTotal / (n - 1)) : 0;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min;

    let cp = null;
    let cpk = null;
    let pp = null;
    let ppk = null;

    if (specs.lsl !== undefined && specs.usl !== undefined && stdDev > 0) {
      cp = (specs.usl - specs.lsl) / (6 * stdDev);
      cpk = Math.min(
        (specs.usl - mean) / (3 * stdDev),
        (mean - specs.lsl) / (3 * stdDev)
      );
      const populationStdDev = Math.sqrt(squaredDeviationTotal / n);
      if (populationStdDev > 0) {
        pp = (specs.usl - specs.lsl) / (6 * populationStdDev);
        ppk = Math.min(
          (specs.usl - mean) / (3 * populationStdDev),
          (mean - specs.lsl) / (3 * populationStdDev),
        );
      }
    }

    return {
      mean,
      standard_deviation: stdDev,
      cp,
      cpk,
      pp,
      ppk,
      min_value: min,
      max_value: max,
      range,
      status: n > 1 ? CapabilityStudyStatus.COMPLETED : CapabilityStudyStatus.IN_PROGRESS,
    };
  }

  private async generateStudyNumber(organizationId: string): Promise<string> {
    const prefix = 'CS';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.capabilityStudyRepo.count({
      where: {
        organization_id: organizationId,
        study_number: Like(`${prefix}-${dateStr}-%`),
      },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  async getCapabilityStudy(organizationId: string, id: string): Promise<CapabilityStudy> {
    const study = await this.capabilityStudyRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['product', 'performed_by', 'reviewed_by', 'approved_by'],
    });

    if (!study) {
      throw new NotFoundException('Capability Study not found');
    }

    return study;
  }

  async getCapabilityStudies(organizationId: string, filters: {
    product_id?: string;
    status?: CapabilityStudyStatus;
  } = {}): Promise<CapabilityStudy[]> {
    const { product_id, status } = filters;

    const query = this.capabilityStudyRepo.createQueryBuilder('cs')
      .where('cs.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('cs.product', 'product')
      .leftJoinAndSelect('cs.performed_by', 'performed_by');

    if (product_id) query.andWhere('cs.product_id = :product_id', { product_id });
    if (status) query.andWhere('cs.status = :status', { status });

    return query.orderBy('cs.created_at', 'DESC').getMany();
  }

  // ==================== ANALYTICS ====================

  async getInspectionMetrics(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any> {
    this.validateDateRange(dateFrom, dateTo);
    const inspections = await this.inspectionRepo.find({
      where: {
        organization_id: organizationId,
        scheduled_date: Between(dateFrom, dateTo),
      },
    });

    const total = inspections.length;
    const completed = inspections.filter(i => i.status === InspectionStatus.COMPLETED).length;
    const inProgress = inspections.filter(i => i.status === InspectionStatus.IN_PROGRESS).length;
    const failed = inspections.filter(i => i.result === InspectionResult.FAIL).length;
    const passed = inspections.filter(i => i.result === InspectionResult.PASS).length;

    const totalChecks = inspections.reduce((sum, i) => sum + i.total_checks, 0);
    const passedChecks = inspections.reduce((sum, i) => sum + i.passed_checks, 0);
    const failedChecks = inspections.reduce((sum, i) => sum + i.failed_checks, 0);

    const totalAccepted = inspections.reduce((sum, i) => sum + i.accepted_quantity, 0);
    const totalRejected = inspections.reduce((sum, i) => sum + i.rejected_quantity, 0);
    const totalRework = inspections.reduce((sum, i) => sum + i.rework_quantity, 0);

    return {
      summary: {
        total,
        completed,
        in_progress: inProgress,
        pass_rate: total > 0 ? (passed / completed) * 100 : 0,
        fail_rate: total > 0 ? (failed / completed) * 100 : 0,
      },
      checks: {
        total: totalChecks,
        passed: passedChecks,
        failed: failedChecks,
        check_pass_rate: totalChecks > 0 ? (passedChecks / totalChecks) * 100 : 0,
      },
      quantities: {
        accepted: totalAccepted,
        rejected: totalRejected,
        rework: totalRework,
        rejection_rate: (totalAccepted + totalRejected + totalRework) > 0
          ? (totalRejected / (totalAccepted + totalRejected + totalRework)) * 100
          : 0,
      },
      by_type: inspections.reduce((acc, i) => {
        acc[i.inspection_type] = (acc[i.inspection_type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }

  async getNCMetrics(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any> {
    this.validateDateRange(dateFrom, dateTo);
    const ncs = await this.ncRepo.find({
      where: {
        organization_id: organizationId,
        reported_date: Between(dateFrom, dateTo),
      },
    });

    const total = ncs.length;
    const open = ncs.filter(nc => nc.status === NonConformanceStatus.OPEN).length;
    const closed = ncs.filter(nc => nc.status === NonConformanceStatus.CLOSED).length;
    const overdue = ncs.filter(nc => nc.is_overdue).length;

    const bySeverity = ncs.reduce((acc, nc) => {
      acc[nc.severity] = (acc[nc.severity] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const bySource = ncs.reduce((acc, nc) => {
      acc[nc.source] = (acc[nc.source] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const avgDaysOpen = ncs.length > 0
      ? ncs.reduce((sum, nc) => sum + nc.days_open, 0) / ncs.length
      : 0;

    const totalCost = ncs.reduce((sum, nc) => sum + nc.total_cost, 0);

    return {
      summary: {
        total,
        open,
        closed,
        overdue,
        closure_rate: total > 0 ? (closed / total) * 100 : 0,
        avg_days_open: Math.round(avgDaysOpen * 100) / 100,
        total_cost: totalCost,
      },
      by_severity: bySeverity,
      by_source: bySource,
      trend: ncs.reduce((acc, nc) => {
        const week = nc.reported_date.toISOString().slice(0, 10);
        acc[week] = (acc[week] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }

  async getGageCalibrationStatus(organizationId: string): Promise<any> {
    const gages = await this.gageRepo.find({
      where: { organization_id: organizationId },
    });

    const total = gages.length;
    const active = gages.filter(g => g.status === GageStatus.ACTIVE).length;
    const overdue = gages.filter(g => g.is_overdue).length;
    const dueSoon = gages.filter(g => g.days_until_calibration !== null && g.days_until_calibration! >= 0 && g.days_until_calibration! <= 30).length;
    const outOfService = gages.filter(g => g.status === GageStatus.OUT_OF_SERVICE).length;

    return {
      total,
      active,
      overdue,
      due_soon: dueSoon,
      out_of_service: outOfService,
      compliance_rate: total > 0 ? ((total - overdue) / total) * 100 : 100,
      by_type: gages.reduce((acc, g) => {
        acc[g.gage_type] = (acc[g.gage_type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }
}
