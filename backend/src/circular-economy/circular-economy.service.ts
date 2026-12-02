import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between, IsNull, Not } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

import {
  DigitalProductPassport,
  DPPStatus,
  MaterialPassport,
  MaterialType,
  CircularProductInstance,
  CircularProductStatus,
  LifecycleStage,
  CircularityStrategy,
  LifeCycleAssessment,
  CarbonCredit,
  CarbonCreditStatus,
  CircularSupplyChainNode,
  CircularMaterialFlow,
  IndustrialSymbiosisExchange,
  CircularEconomyKPI,
} from './entities/circular-economy.entity';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';

@Injectable()
export class CircularEconomyService {
  private readonly logger = new Logger(CircularEconomyService.name);

  constructor(
    @InjectRepository(DigitalProductPassport)
    private readonly dppRepo: Repository<DigitalProductPassport>,
    @InjectRepository(MaterialPassport)
    private readonly materialPassportRepo: Repository<MaterialPassport>,
    @InjectRepository(CircularProductInstance)
    private readonly instanceRepo: Repository<CircularProductInstance>,
    @InjectRepository(LifeCycleAssessment)
    private readonly lcaRepo: Repository<LifeCycleAssessment>,
    @InjectRepository(CarbonCredit)
    private readonly carbonCreditRepo: Repository<CarbonCredit>,
    @InjectRepository(CircularSupplyChainNode)
    private readonly nodeRepo: Repository<CircularSupplyChainNode>,
    @InjectRepository(CircularMaterialFlow)
    private readonly flowRepo: Repository<CircularMaterialFlow>,
    @InjectRepository(IndustrialSymbiosisExchange)
    private readonly symbiosisRepo: Repository<IndustrialSymbiosisExchange>,
    @InjectRepository(CircularEconomyKPI)
    private readonly kpiRepo: Repository<CircularEconomyKPI>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== DIGITAL PRODUCT PASSPORTS ====================

  async createDPP(
    organizationId: string,
    userId: string,
    data: {
      product_id: string;
      version: string;
      productIdentification: DigitalProductPassport['product_identification'];
      materialComposition: DigitalProductPassport['material_composition'];
      circularBom?: DigitalProductPassport['circular_bom'];
      carbonFootprint: DigitalProductPassport['carbon_footprint'];
      circularityMetrics: DigitalProductPassport['circularity_metrics'];
      endOfLifeOptions: DigitalProductPassport['end_of_life_options'];
      regulatoryCompliance?: DigitalProductPassport['regulatory_compliance'];
      certifications?: DigitalProductPassport['certifications'];
      dataAccess?: DigitalProductPassport['data_access'];
      expiresAt?: Date;
    },
  ): Promise<DigitalProductPassport> {
    await this.validateOrgAccess(userId, organizationId);

    const product = await this.productRepo.findOne({
      where: { id: data.product_id, organization_id: organizationId },
    });
    if (!product) throw new NotFoundException('Product not found');

    const dppId = `DPP-${product.sku || product.id.slice(0, 8)}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const dpp = this.dppRepo.create({
      organization_id: organizationId,
      product_id: data.product_id,
      dpp_id: dppId,
      version: data.version,
      status: DPPStatus.DRAFT,
      product_identification: data.productIdentification,
      material_composition: data.materialComposition,
      circular_bom: data.circularBom,
      carbon_footprint: data.carbonFootprint,
      circularity_metrics: data.circularityMetrics,
      end_of_life_options: data.endOfLifeOptions,
      regulatory_compliance: data.regulatoryCompliance,
      certifications: data.certifications,
      data_access: data.dataAccess || {
        public_fields: ['product_identification', 'material_composition', 'carbon_footprint', 'circularity_metrics'],
        restricted_fields: ['circular_bom', 'use_phase_tracking', 'end_of_life_options'],
        access_policies: [],
      },
      created_by_id: userId,
      expires_at: data.expiresAt,
    });

    const saved = await this.dppRepo.save(dpp);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'dpp_created',
      resource_type: 'digital_product_passport',
      resource_id: saved.id,
      metadata: { dpp_id: dppId, product_id: data.product_id },
    });

    this.eventEmitter.emit('dpp.created', { dpp: saved, organizationId });
    return saved;
  }

  async publishDPP(organizationId: string, userId: string, dpp_id: string): Promise<DigitalProductPassport> {
    const dpp = await this.dppRepo.findOne({
      where: { id: dpp_id, organization_id: organizationId },
    });
    if (!dpp) throw new NotFoundException('DPP not found');

    dpp.status = DPPStatus.ACTIVE;
    dpp.published_at = new Date();
    dpp.updated_by_id = userId;

    const saved = await this.dppRepo.save(dpp);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'dpp_published',
      resource_type: 'digital_product_passport',
      resource_id: dpp_id,
      metadata: { dpp_id: dpp.dpp_id },
    });

    this.eventEmitter.emit('dpp.published', { dpp: saved, organizationId });
    return saved;
  }

  async getDPPs(
    organizationId: string,
    filters?: {
      productId?: string;
      status?: DPPStatus;
      search?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: DigitalProductPassport[]; total: number }> {
    const qb = this.dppRepo
      .createQueryBuilder('dpp')
      .leftJoinAndSelect('dpp.product', 'product')
      .leftJoinAndSelect('dpp.createdBy', 'creator')
      .where('dpp.organization_id = :orgId', { org_id: organizationId });

    if (filters?.productId) qb.andWhere('dpp.product_id = :productId', { product_id: filters.productId });
    if (filters?.status) qb.andWhere('dpp.status = :status', { status: filters.status });
    if (filters?.search) {
      qb.andWhere('(dpp.dpp_id ILIKE :search OR dpp.product_identification->>\'manufacturer\'->>\'name\' ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    const total = await qb.getCount();
    const page = filters?.page || 1;
    const limit = filters?.limit || 20;

    qb.orderBy('dpp.created_at', 'DESC').skip((page - 1) * limit).take(limit);
    const data = await qb.getMany();

    return { data, total };
  }

  async getDPPById(organizationId: string, dpp_id: string): Promise<DigitalProductPassport> {
    const dpp = await this.dppRepo.findOne({
      where: { id: dpp_id, organization_id: organizationId },
      relations: ['product', 'createdBy', 'updatedBy'],
    });
    if (!dpp) throw new NotFoundException('DPP not found');
    return dpp;
  }

  async updateDPP(
    organizationId: string,
    userId: string,
    dpp_id: string,
    data: Partial<DigitalProductPassport>,
  ): Promise<DigitalProductPassport> {
    const dpp = await this.getDPPById(organizationId, dpp_id);

    const allowedFields = [
      'version',
      'description',
      'material_composition',
      'circular_bom',
      'carbon_footprint',
      'circularity_metrics',
      'end_of_life_options',
      'regulatory_compliance',
      'certifications',
      'data_access',
      'expires_at',
    ];

    for (const key of allowedFields) {
      if (data[key] !== undefined) {
        (dpp as any)[key] = data[key];
      }
    }

    dpp.updated_by_id = userId;
    dpp.status = DPPStatus.UPDATED;

    const saved = await this.dppRepo.save(dpp);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'dpp_updated',
      resource_type: 'digital_product_passport',
      resource_id: dpp_id,
      metadata: { updated_fields: Object.keys(data) },
    });

    return saved;
  }

  async deleteDPP(organizationId: string, userId: string, dpp_id: string): Promise<void> {
    const dpp = await this.getDPPById(organizationId, dpp_id);
    if (dpp.status !== DPPStatus.DRAFT) {
      throw new BadRequestException('Only draft product passports can be deleted');
    }
    const linkedInstances = await this.instanceRepo.count({ where: { dpp_id, organization_id: organizationId } });
    if (linkedInstances > 0) {
      throw new ConflictException('A product passport with registered instances cannot be deleted');
    }
    await this.dppRepo.delete({ id: dpp_id, organization_id: organizationId });
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'dpp_deleted',
      resource_type: 'digital_product_passport',
      resource_id: dpp_id,
      metadata: { dpp_id: dpp.dpp_id },
    });
  }

  // ==================== PRODUCT INSTANCES ====================

  async registerProductInstance(
    organizationId: string,
    userId: string,
    data: {
      dpp_id: string;
      serialNumber: string;
      batchLotNumber?: string;
      initialOwnerId?: string;
      initialCondition?: CircularProductInstance['current_condition'];
    },
  ): Promise<CircularProductInstance> {
    await this.validateOrgAccess(userId, organizationId);

    const dpp = await this.dppRepo.findOne({
      where: { id: data.dpp_id, organization_id: organizationId },
    });
    if (!dpp) throw new NotFoundException('DPP not found');

    const instance = this.instanceRepo.create({
      organization_id: organizationId,
      dpp_id: data.dpp_id,
      serial_number: data.serialNumber,
      batch_lot_number: data.batchLotNumber,
      status: CircularProductStatus.ACTIVE,
      current_owner_id: data.initialOwnerId,
      current_custodian: data.initialOwnerId ? {
        type: 'manufacturer',
        entity_id: data.initialOwnerId,
        entity_name: (await this.orgRepo.findOneByOrFail({ id: data.initialOwnerId })).name,
        location: 'manufacturing_facility',
        since: new Date(),
      } : undefined,
      lifecycle_events: [{
        event_id: crypto.randomUUID(),
        stage: LifecycleStage.MANUFACTURING,
        timestamp: new Date(),
        location: 'manufacturing_facility',
        actor: {
          type: 'manufacturer',
          entity_id: organizationId,
          entity_name: (await this.orgRepo.findOneByOrFail({ id: organizationId })).name,
        },
        description: 'Product manufactured and registered',
        output_condition: 100,
      }],
      current_condition: data.initialCondition || {
        overall_score: 100,
        cosmetic_score: 100,
        functional_score: 100,
        last_inspection: new Date(),
        issues: [],
      },
      ownership_history: data.initialOwnerId ? [{
        owner_id: data.initialOwnerId,
        owner_name: (await this.orgRepo.findOneByOrFail({ id: data.initialOwnerId })).name,
        owner_type: 'manufacturer',
        acquired_at: new Date(),
        transfer_type: 'sale',
      }] : [],
      created_by_id: userId,
    });

    const saved = await this.instanceRepo.save(instance);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'product_instance_registered',
      resource_type: 'circular_product_instance',
      resource_id: saved.id,
      metadata: { serial_number: data.serialNumber, dpp_id: dpp.dpp_id },
    });

    this.eventEmitter.emit('product_instance.registered', { instance: saved, organizationId });
    return saved;
  }

  async recordLifecycleEvent(
    organizationId: string,
    userId: string,
    instanceId: string,
    event: {
      stage: LifecycleStage;
      strategy?: CircularityStrategy;
      location: string;
      actor: { type: string; entity_id: string; entity_name: string };
      description: string;
      inputCondition?: number;
      outputCondition?: number;
      componentsRecovered?: string[];
      materialsRecoveredKg?: number;
      carbonImpactKgCo2e?: number;
      costRevenue?: number;
      documentation?: string[];
      verifiedBy?: string;
    },
  ): Promise<CircularProductInstance> {
    const instance = await this.instanceRepo.findOne({
      where: { id: instanceId, organization_id: organizationId },
    });
    if (!instance) throw new NotFoundException('Product instance not found');

    const newEvent = {
      event_id: crypto.randomUUID(),
      ...event,
      timestamp: new Date(),
    };

    instance.lifecycle_events = [...(instance.lifecycle_events || []), newEvent];
    instance.status = this.mapStageToStatus(event.stage);

    // Update current condition if provided
    if (event.outputCondition !== undefined) {
      instance.current_condition = {
        ...instance.current_condition,
        overall_score: event.outputCondition,
        functional_score: event.outputCondition,
        last_inspection: new Date(),
      };
    }

    // Update custodian
    if (event.actor) {
      instance.current_custodian = {
        type: event.actor.type as any,
        entity_id: event.actor.entity_id,
        entity_name: event.actor.entity_name,
        location: event.location,
        since: new Date(),
      };
    }

    // Update ownership if transfer
    if (event.stage === LifecycleStage.USE && event.actor.entity_id !== instance.current_owner_id) {
      instance.ownership_history = [...(instance.ownership_history || []), {
        owner_id: event.actor.entity_id,
        owner_name: event.actor.entity_name,
        owner_type: event.actor.type,
        acquired_at: new Date(),
        transfer_type: 'sale',
      }];
      instance.current_owner_id = event.actor.entity_id;
    }

    const saved = await this.instanceRepo.save(instance);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'lifecycle_event_recorded',
      resource_type: 'circular_product_instance',
      resource_id: instanceId,
      metadata: { event: newEvent },
    });

    this.eventEmitter.emit('lifecycle_event.recorded', { instance: saved, event: newEvent, organizationId });
    return saved;
  }

  private mapStageToStatus(stage: LifecycleStage): CircularProductStatus {
    const mapping: Record<LifecycleStage, CircularProductStatus> = {
      [LifecycleStage.RAW_MATERIAL]: CircularProductStatus.ACTIVE,
      [LifecycleStage.MANUFACTURING]: CircularProductStatus.ACTIVE,
      [LifecycleStage.DISTRIBUTION]: CircularProductStatus.ACTIVE,
      [LifecycleStage.USE]: CircularProductStatus.IN_USE,
      [LifecycleStage.COLLECTION]: CircularProductStatus.COLLECTED,
      [LifecycleStage.SORTING]: CircularProductStatus.COLLECTED,
      [LifecycleStage.REFURBISHMENT]: CircularProductStatus.REFURBISHING,
      [LifecycleStage.RECYCLING]: CircularProductStatus.RECYCLING,
      [LifecycleStage.ENERGY_RECOVERY]: CircularProductStatus.RECYCLING,
      [LifecycleStage.DISPOSAL]: CircularProductStatus.DISPOSED,
    };
    return mapping[stage] || CircularProductStatus.ACTIVE;
  }

  async getProductInstances(
    organizationId: string,
    filters?: {
      dppId?: string;
      status?: CircularProductStatus;
      ownerId?: string;
      serialNumber?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: CircularProductInstance[]; total: number }> {
    const qb = this.instanceRepo
      .createQueryBuilder('inst')
      .leftJoinAndSelect('inst.dpp', 'dpp')
      .leftJoinAndSelect('inst.currentOwner', 'owner')
      .where('inst.organization_id = :orgId', { org_id: organizationId });

    if (filters?.dppId) qb.andWhere('inst.dpp_id = :dppId', { dpp_id: filters.dppId });
    if (filters?.status) qb.andWhere('inst.status = :status', { status: filters.status });
    if (filters?.ownerId) qb.andWhere('inst.current_owner_id = :ownerId', { ownerId: filters.ownerId });
    if (filters?.serialNumber) qb.andWhere('inst.serial_number ILIKE :serial', { serial: `%${filters.serialNumber}%` });

    const total = await qb.getCount();
    const page = filters?.page || 1;
    const limit = filters?.limit || 20;

    qb.orderBy('inst.created_at', 'DESC').skip((page - 1) * limit).take(limit);
    const data = await qb.getMany();

    return { data, total };
  }

  // ==================== MATERIAL PASSPORTS ====================

  async createMaterialPassport(
    organizationId: string,
    userId: string,
    data: {
      material_id: string;
      version: string;
      materialType: MaterialType;
      materialName: string;
      description?: string;
      chemicalFormula?: string;
      casNumber?: string;
      ecNumber?: string;
      composition: MaterialPassport['composition'];
      physicalProperties: MaterialPassport['physical_properties'];
      sourcing: MaterialPassport['sourcing'];
      environmentalImpact: MaterialPassport['environmental_impact'];
      circularityPotential: MaterialPassport['circularity_potential'];
      regulatory?: MaterialPassport['regulatory'];
      marketData?: MaterialPassport['market_data'];
    },
  ): Promise<MaterialPassport> {
    await this.validateOrgAccess(userId, organizationId);

    const passport = this.materialPassportRepo.create({
      organization_id: organizationId,
      material_id: data.material_id,
      version: data.version,
      material_type: data.materialType,
      material_name: data.materialName,
      description: data.description,
      chemical_formula: data.chemicalFormula,
      cas_number: data.casNumber,
      ec_number: data.ecNumber,
      composition: data.composition,
      physical_properties: data.physicalProperties,
      sourcing: data.sourcing,
      environmental_impact: data.environmentalImpact,
      circularity_potential: data.circularityPotential,
      regulatory: data.regulatory,
      market_data: data.marketData,
      created_by_id: userId,
    });

    const saved = await this.materialPassportRepo.save(passport);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'material_passport_created',
      resource_type: 'material_passport',
      resource_id: saved.id,
      metadata: { material_id: data.material_id, material_type: data.materialType },
    });

    return saved;
  }

  async getMaterialPassports(
    organizationId: string,
    filters?: { materialType?: MaterialType; search?: string },
  ): Promise<MaterialPassport[]> {
    const qb = this.materialPassportRepo
      .createQueryBuilder('mp')
      .leftJoinAndSelect('mp.createdBy', 'creator')
      .where('mp.organization_id = :orgId', { org_id: organizationId });

    if (filters?.materialType) qb.andWhere('mp.material_type = :materialType', { material_type: filters.materialType });
    if (filters?.search) {
      qb.andWhere('(mp.material_name ILIKE :search OR mp.material_id ILIKE :search OR mp.cas_number ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    return qb.orderBy('mp.created_at', 'DESC').getMany();
  }

  // ==================== LIFE CYCLE ASSESSMENT ====================

  async createLCA(
    organizationId: string,
    userId: string,
    data: {
      productId?: string;
      name: string;
      version: string;
      description?: string;
      standard: string;
      scope: LifeCycleAssessment['scope'];
      functionalUnit: LifeCycleAssessment['functional_unit'];
      systemBoundaries: LifeCycleAssessment['system_boundaries'];
      inventoryAnalysis: LifeCycleAssessment['inventory_analysis'];
      impactAssessment: LifeCycleAssessment['impact_assessment'];
      interpretation?: LifeCycleAssessment['interpretation'];
    },
  ): Promise<LifeCycleAssessment> {
    await this.validateOrgAccess(userId, organizationId);

    const lca = this.lcaRepo.create({
      organization_id: organizationId,
      product_id: data.productId,
      name: data.name,
      version: data.version,
      description: data.description,
      standard: data.standard,
      scope: data.scope,
      functional_unit: data.functionalUnit,
      system_boundaries: data.systemBoundaries,
      inventory_analysis: data.inventoryAnalysis,
      impact_assessment: data.impactAssessment,
      interpretation: data.interpretation,
      status: 'draft',
      created_by_id: userId,
    });

    const saved = await this.lcaRepo.save(lca);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'lca_created',
      resource_type: 'life_cycle_assessment',
      resource_id: saved.id,
      metadata: { name: data.name, standard: data.standard },
    });

    return saved;
  }

  async completeLCA(
    organizationId: string,
    userId: string,
    lcaId: string,
    data: {
      interpretation?: LifeCycleAssessment['interpretation'];
      verification?: LifeCycleAssessment['verification'];
      epdRegistration?: LifeCycleAssessment['epd_registration'];
    },
  ): Promise<LifeCycleAssessment> {
    const lca = await this.lcaRepo.findOne({
      where: { id: lcaId, organization_id: organizationId },
    });
    if (!lca) throw new NotFoundException('LCA not found');

    lca.interpretation = data.interpretation;
    lca.verification = data.verification;
    lca.epd_registration = data.epdRegistration;
    lca.status = data.verification?.verified ? 'verified' : 'completed';
    lca.completed_at = new Date();

    const saved = await this.lcaRepo.save(lca);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'lca_completed',
      resource_type: 'life_cycle_assessment',
      resource_id: lcaId,
      metadata: { status: lca.status },
    });

    return saved;
  }

  async getLCAs(
    organizationId: string,
    filters?: { productId?: string; status?: string; standard?: string },
  ): Promise<LifeCycleAssessment[]> {
    const qb = this.lcaRepo
      .createQueryBuilder('lca')
      .leftJoinAndSelect('lca.product', 'product')
      .leftJoinAndSelect('lca.createdBy', 'creator')
      .where('lca.organization_id = :orgId', { org_id: organizationId });

    if (filters?.productId) qb.andWhere('lca.product_id = :productId', { product_id: filters.productId });
    if (filters?.status) qb.andWhere('lca.status = :status', { status: filters.status });
    if (filters?.standard) qb.andWhere('lca.standard = :standard', { standard: filters.standard });

    return qb.orderBy('lca.created_at', 'DESC').getMany();
  }

  // ==================== CARBON CREDITS ====================

  async createCarbonCredit(
    organizationId: string,
    userId: string,
    data: {
      project_id: string;
      projectName: string;
      projectDescription?: string;
      registry: string;
      serialNumber: string;
      vintage: number;
      quantityTonsCo2e: number;
      projectDetails: CarbonCredit['project_details'];
      purchaseDetails?: CarbonCredit['purchase_details'];
      qualityAttributes?: CarbonCredit['quality_attributes'];
      linkedDppId?: string;
    },
  ): Promise<CarbonCredit> {
    await this.validateOrgAccess(userId, organizationId);

    const existing = await this.carbonCreditRepo.findOne({
      where: { registry: data.registry, serial_number: data.serialNumber },
    });
    if (existing) throw new BadRequestException('Carbon credit with this serial number already exists');

    const credit = this.carbonCreditRepo.create({
      organization_id: organizationId,
      project_id: data.project_id,
      project_name: data.projectName,
      project_description: data.projectDescription,
      registry: data.registry,
      serial_number: data.serialNumber,
      vintage: data.vintage,
      quantity_tons_co2e: data.quantityTonsCo2e,
      quantity_retired_tons_co2e: 0,
      status: CarbonCreditStatus.PENDING,
      project_details: data.projectDetails,
      purchase_details: data.purchaseDetails,
      quality_attributes: data.qualityAttributes,
      linked_dpp_id: data.linkedDppId,
      created_by_id: userId,
    });

    const saved = await this.carbonCreditRepo.save(credit);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'carbon_credit_created',
      resource_type: 'carbon_credit',
      resource_id: saved.id,
      metadata: { project_id: data.project_id, registry: data.registry, quantity: data.quantityTonsCo2e },
    });

    return saved;
  }

  async retireCarbonCredit(
    organizationId: string,
    userId: string,
    creditId: string,
    data: {
      quantity_tons_co2e: number;
      retirementReason: string;
      beneficiary?: string;
    },
  ): Promise<CarbonCredit> {
    const credit = await this.carbonCreditRepo.findOne({
      where: { id: creditId, organization_id: organizationId },
    });
    if (!credit) throw new NotFoundException('Carbon credit not found');

    if (data.quantity_tons_co2e > Number(credit.quantity_tons_co2e) - Number(credit.quantity_retired_tons_co2e)) {
      throw new BadRequestException('Cannot retire more than available quantity');
    }

    credit.quantity_retired_tons_co2e = Number(credit.quantity_retired_tons_co2e) + data.quantity_tons_co2e;
    credit.status = credit.quantity_retired_tons_co2e >= Number(credit.quantity_tons_co2e)
      ? CarbonCreditStatus.RETIRED
      : CarbonCreditStatus.ISSUED;
    credit.retirement_details = {
      retired_at: new Date(),
      retired_by: userId,
      retirement_reason: data.retirementReason,
      beneficiary: data.beneficiary,
    };

    const saved = await this.carbonCreditRepo.save(credit);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'carbon_credit_retired',
      resource_type: 'carbon_credit',
      resource_id: creditId,
      metadata: { quantity_retired: data.quantity_tons_co2e, reason: data.retirementReason },
    });

    return saved;
  }

  async getCarbonCredits(
    organizationId: string,
    filters?: { status?: CarbonCreditStatus; projectId?: string; vintage?: number },
  ): Promise<CarbonCredit[]> {
    const qb = this.carbonCreditRepo
      .createQueryBuilder('cc')
      .leftJoinAndSelect('cc.linkedDpp', 'dpp')
      .where('cc.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('cc.status = :status', { status: filters.status });
    if (filters?.projectId) qb.andWhere('cc.project_id = :projectId', { project_id: filters.projectId });
    if (filters?.vintage) qb.andWhere('cc.vintage = :vintage', { vintage: filters.vintage });

    return qb.orderBy('cc.created_at', 'DESC').getMany();
  }

  // ==================== CIRCULAR SUPPLY CHAIN NODES ====================

  async createSupplyChainNode(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      nodeType: CircularSupplyChainNode['node_type'];
      location: CircularSupplyChainNode['location'];
      capacity: CircularSupplyChainNode['capacity'];
      certifications?: CircularSupplyChainNode['certifications'];
      environmentalPerformance: CircularSupplyChainNode['environmental_performance'];
      economics?: CircularSupplyChainNode['economics'];
      partnerships?: CircularSupplyChainNode['partnerships'];
      supplierProfileId?: string;
    },
  ): Promise<CircularSupplyChainNode> {
    await this.validateOrgAccess(userId, organizationId);

    const node = this.nodeRepo.create({
      organization_id: organizationId,
      name: data.name,
      node_type: data.nodeType,
      location: data.location,
      capacity: data.capacity,
      certifications: data.certifications || [],
      environmental_performance: data.environmentalPerformance,
      economics: data.economics,
      partnerships: data.partnerships,
      supplier_profile_id: data.supplierProfileId,
      status: 'active',
      created_by_id: userId,
    });

    const saved = await this.nodeRepo.save(node);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'circular_node_created',
      resource_type: 'circular_supply_chain_node',
      resource_id: saved.id,
      metadata: { name: data.name, node_type: data.nodeType },
    });

    return saved;
  }

  async getSupplyChainNodes(
    organizationId: string,
    filters?: { nodeType?: string; status?: string },
  ): Promise<CircularSupplyChainNode[]> {
    const qb = this.nodeRepo
      .createQueryBuilder('node')
      .leftJoinAndSelect('node.supplierProfile', 'supplier')
      .where('node.organization_id = :orgId', { org_id: organizationId });

    if (filters?.nodeType) qb.andWhere('node.node_type = :nodeType', { node_type: filters.nodeType });
    if (filters?.status) qb.andWhere('node.status = :status', { status: filters.status });

    return qb.orderBy('node.created_at', 'DESC').getMany();
  }

  // ==================== MATERIAL FLOWS ====================

  async recordMaterialFlow(
    organizationId: string,
    userId: string,
    data: {
      from_node_id: string;
      toNodeId: string;
      materialType: MaterialType;
      materialGrade?: string;
      quantityTons: number;
      quality: CircularMaterialFlow['quality'];
      logistics: CircularMaterialFlow['logistics'];
      processing?: CircularMaterialFlow['processing'];
      traceability?: CircularMaterialFlow['traceability'];
      timestamp?: Date;
    },
  ): Promise<CircularMaterialFlow> {
    await this.validateOrgAccess(userId, organizationId);

    const flow = this.flowRepo.create({
      organization_id: organizationId,
      from_node_id: data.from_node_id,
      to_node_id: data.toNodeId,
      material_type: data.materialType,
      material_grade: data.materialGrade,
      quantity_tons: data.quantityTons,
      quality: data.quality,
      logistics: data.logistics,
      processing: data.processing,
      traceability: data.traceability,
      timestamp: data.timestamp || new Date(),
      created_by_id: userId,
    });

    const saved = await this.flowRepo.save(flow);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'material_flow_recorded',
      resource_type: 'circular_material_flow',
      resource_id: saved.id,
      metadata: { from: data.from_node_id, to: data.toNodeId, material: data.materialType, quantity: data.quantityTons },
    });

    return saved;
  }

  async getMaterialFlows(
    organizationId: string,
    filters?: {
      fromNodeId?: string;
      toNodeId?: string;
      materialType?: MaterialType;
      fromDate?: Date;
      toDate?: Date;
    },
  ): Promise<CircularMaterialFlow[]> {
    const qb = this.flowRepo
      .createQueryBuilder('flow')
      .leftJoinAndSelect('flow.fromNode', 'fromNode')
      .leftJoinAndSelect('flow.toNode', 'toNode')
      .where('flow.organization_id = :orgId', { org_id: organizationId });

    if (filters?.fromNodeId) qb.andWhere('flow.from_node_id = :fromNodeId', { from_node_id: filters.fromNodeId });
    if (filters?.toNodeId) qb.andWhere('flow.to_node_id = :toNodeId', { to_node_id: filters.toNodeId });
    if (filters?.materialType) qb.andWhere('flow.material_type = :materialType', { material_type: filters.materialType });
    if (filters?.fromDate) qb.andWhere('flow.timestamp >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('flow.timestamp <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('flow.timestamp', 'DESC').getMany();
  }

  // ==================== INDUSTRIAL SYMBIOSIS ====================

  async createSymbiosisExchange(
    organizationId: string,
    userId: string,
    data: {
      provider_node_id: string;
      receiverNodeId: string;
      name: string;
      description?: string;
      resourceType: MaterialType;
      resourceName?: string;
      annualQuantityTons: number;
      resourceSpecifications: IndustrialSymbiosisExchange['resource_specifications'];
      benefits: IndustrialSymbiosisExchange['benefits'];
      agreement?: IndustrialSymbiosisExchange['agreement'];
    },
  ): Promise<IndustrialSymbiosisExchange> {
    await this.validateOrgAccess(userId, organizationId);

    const exchange = this.symbiosisRepo.create({
      organization_id: organizationId,
      provider_node_id: data.provider_node_id,
      receiver_node_id: data.receiverNodeId,
      name: data.name,
      description: data.description,
      resource_type: data.resourceType,
      resource_name: data.resourceName,
      annual_quantity_tons: data.annualQuantityTons,
      resource_specifications: data.resourceSpecifications,
      benefits: data.benefits,
      agreement: data.agreement,
      status: 'proposed',
      created_by_id: userId,
    });

    const saved = await this.symbiosisRepo.save(exchange);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'symbiosis_exchange_created',
      resource_type: 'industrial_symbiosis_exchange',
      resource_id: saved.id,
      metadata: { provider: data.provider_node_id, receiver: data.receiverNodeId, resource: data.resourceType },
    });

    return saved;
  }

  async getSymbiosisExchanges(
    organizationId: string,
    filters?: { status?: string; providerNodeId?: string; receiverNodeId?: string },
  ): Promise<IndustrialSymbiosisExchange[]> {
    const qb = this.symbiosisRepo
      .createQueryBuilder('ex')
      .leftJoinAndSelect('ex.providerNode', 'provider')
      .leftJoinAndSelect('ex.receiverNode', 'receiver')
      .where('ex.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('ex.status = :status', { status: filters.status });
    if (filters?.providerNodeId) qb.andWhere('ex.provider_node_id = :providerNodeId', { provider_node_id: filters.providerNodeId });
    if (filters?.receiverNodeId) qb.andWhere('ex.receiver_node_id = :receiverNodeId', { receiver_node_id: filters.receiverNodeId });

    return qb.orderBy('ex.created_at', 'DESC').getMany();
  }

  // ==================== KPIs ====================

  async recordKPI(
    organizationId: string,
    userId: string,
    data: {
      kpi_type: CircularEconomyKPI['kpi_type'];
      kpiName: string;
      value: number;
      unit: string;
      periodStart: Date;
      periodEnd: Date;
      breakdown?: CircularEconomyKPI['breakdown'];
      targets?: CircularEconomyKPI['targets'];
      methodology?: CircularEconomyKPI['methodology'];
    },
  ): Promise<CircularEconomyKPI> {
    await this.validateOrgAccess(userId, organizationId);

    const kpi = this.kpiRepo.create({
      organization_id: organizationId,
      kpi_type: data.kpi_type,
      kpi_name: data.kpiName,
      value: data.value,
      unit: data.unit,
      period_start: data.periodStart,
      period_end: data.periodEnd,
      breakdown: data.breakdown,
      targets: data.targets,
      methodology: data.methodology,
      created_by_id: userId,
    });

    const saved = await this.kpiRepo.save(kpi);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'circular_kpi_recorded',
      resource_type: 'circular_economy_kpi',
      resource_id: saved.id,
      metadata: { kpi_type: data.kpi_type, value: data.value },
    });

    return saved;
  }

  async getKPIs(
    organizationId: string,
    filters?: { kpiType?: string; fromDate?: Date; toDate?: Date },
  ): Promise<CircularEconomyKPI[]> {
    const qb = this.kpiRepo
      .createQueryBuilder('kpi')
      .where('kpi.organization_id = :orgId', { org_id: organizationId });

    if (filters?.kpiType) qb.andWhere('kpi.kpi_type = :kpiType', { kpi_type: filters.kpiType });
    if (filters?.fromDate) qb.andWhere('kpi.period_start >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('kpi.period_end <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('kpi.period_start', 'DESC').getMany();
  }

  async calculateCircularityIndicators(organizationId: string, period_start: Date, period_end: Date): Promise<{
    materialCircularityIndicator: number;
    recycledInputRate: number;
    recyclingRate: number;
    reuseRate: number;
    wasteDiversionRate: number;
    carbonFootprintReduction: number;
  }> {
    // Get all material flows in period
    const flows = await this.flowRepo.find({
      where: {
        organization_id: organizationId,
        timestamp: Between(period_start, period_end),
      },
    });

    // Get all product instances in period
    const instances = await this.instanceRepo.find({
      where: {
        organization_id: organizationId,
        created_at: Between(period_start, period_end),
      },
    });

    // Calculate MCI (simplified Ellen MacArthur Foundation methodology)
    const virginMaterialInput = flows
      .filter(f => f.from_node_id === f.to_node_id) // Simplified
      .reduce((sum, f) => sum + Number(f.quantity_tons), 0);

    const recycledMaterialInput = flows
      .filter(f => f.from_node_id !== f.to_node_id) // Simplified
      .reduce((sum, f) => sum + Number(f.quantity_tons), 0);

    const totalMaterialInput = virginMaterialInput + recycledMaterialInput;
    const recycledInputRate = totalMaterialInput > 0 ? recycledMaterialInput / totalMaterialInput : 0;

    // Calculate recycling rate
    const collectedForRecycling = instances.filter(i =>
      [CircularProductStatus.COLLECTED, CircularProductStatus.RECYCLING, CircularProductStatus.RECYCLED].includes(i.status)
    ).length;
    const totalEndOfLife = instances.filter(i =>
      [CircularProductStatus.COLLECTED, CircularProductStatus.RECYCLING, CircularProductStatus.RECYCLED, CircularProductStatus.DISPOSED].includes(i.status)
    ).length;
    const recyclingRate = totalEndOfLife > 0 ? collectedForRecycling / totalEndOfLife : 0;

    // Calculate reuse rate
    const reused = instances.filter(i =>
      [CircularProductStatus.REFURBISHED, CircularProductStatus.IN_USE].includes(i.status)
    ).length;
    const reuseRate = totalEndOfLife > 0 ? reused / totalEndOfLife : 0;

    // Waste diversion rate
    const landfilled = instances.filter(i => i.status === CircularProductStatus.DISPOSED).length;
    const wasteDiversionRate = totalEndOfLife > 0 ? 1 - (landfilled / totalEndOfLife) : 0;

    // MCI calculation (simplified)
    const linearFlow = virginMaterialInput + landfilled;
    const circularFlow = recycledMaterialInput + reused;
    const totalFlow = linearFlow + circularFlow;
    const mci = totalFlow > 0 ? circularFlow / totalFlow : 0;

    // Carbon footprint reduction
    const lcas = await this.lcaRepo.find({
      where: {
        organization_id: organizationId,
        completed_at: Between(period_start, period_end),
        status: In(['completed', 'verified', 'published']),
      },
    });
    const avgCarbonFootprint = lcas.length > 0
      ? lcas.reduce((sum, lca) => sum + lca.impact_assessment.key_impact_categories.climate_change_kg_co2e, 0) / lcas.length
      : 0;

    return {
      materialCircularityIndicator: mci,
      recycledInputRate,
      recyclingRate,
      reuseRate,
      wasteDiversionRate,
      carbonFootprintReduction: avgCarbonFootprint,
    };
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organization_id: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organization_id) {
      throw new ForbiddenException('Access denied to organization');
    }
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async generateDailyKPIs(): Promise<void> {
    const organizations = await this.orgRepo.find();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const today = new Date();

    for (const org of organizations) {
      try {
        const indicators = await this.calculateCircularityIndicators(org.id, yesterday, today);

        await this.recordKPI(org.id, 'system', {
          kpi_type: 'material_circularity_indicator',
          kpiName: 'Material Circularity Indicator (Daily)',
          value: indicators.materialCircularityIndicator,
          unit: 'index',
          periodStart: yesterday,
          periodEnd: today,
        });

        await this.recordKPI(org.id, 'system', {
          kpi_type: 'recycled_input_rate',
          kpiName: 'Recycled Input Rate (Daily)',
          value: indicators.recycledInputRate,
          unit: 'percentage',
          periodStart: yesterday,
          periodEnd: today,
        });
      } catch (error) {
        this.logger.error(`Failed to generate daily KPIs for org ${org.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async checkDPPExpiry(): Promise<void> {
    const expiringDpps = await this.dppRepo.find({
      where: {
        expires_at: LessThan(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
        status: In([DPPStatus.ACTIVE, DPPStatus.UPDATED]),
      },
    });

    for (const dpp of expiringDpps) {
      if (dpp.created_by_id) {
        await this.notificationsService.sendInApp(dpp.created_by_id, {
          type: 'dpp_expiring',
          title: 'Digital Product Passport Expiring Soon',
          body: `DPP ${dpp.dpp_id} for product ${dpp.product_id} expires in 30 days`,
          priority: 'medium',
          metadata: { dpp_id: dpp.id, organization_id: dpp.organization_id },
        });
      }
    }
  }
}
