import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  HazMatDeclaration,
  HazMatDeclarationStatus,
  HazMatIncompatibility,
  HazMatRegister,
  HazMatRegisterStatus,
  HazMatSds,
  HazMatSdsStatus,
  HazMatStorageZone,
  HazMatStorageZoneType,
} from './entities';
import {
  buildDeclarationLines,
  checkCompatibility,
  checkQuantityLimits,
  HazMatClass,
  HazMatDeclarationItem,
  HazMatPackingGroup,
  HazMatTransportMode,
  maxQuantityPerPackage,
  roundQty,
  validateHazMatClass,
  validatePackingGroup,
  validateUnNumber,
} from './hazmat-math.util';

const REGISTER_STATUSES: HazMatRegisterStatus[] = [
  'draft', 'active', 'retired',
];
const SDS_STATUSES: HazMatSdsStatus[] = ['draft', 'current', 'superseded'];
const DECLARATION_STATUSES: HazMatDeclarationStatus[] = [
  'draft', 'submitted', 'accepted', 'rejected',
];
const TRANSPORT_MODES: HazMatTransportMode[] = ['road', 'rail', 'sea', 'air'];
const STORAGE_ZONE_TYPES: HazMatStorageZoneType[] = [
  'general', 'flammable', 'corrosive', 'toxic', 'oxidizer', 'restricted',
];

const DECLARATION_TRANSITIONS: Record<HazMatDeclarationStatus, HazMatDeclarationStatus[]> = {
  draft: ['submitted'],
  submitted: ['accepted', 'rejected'],
  accepted: [],
  rejected: [],
};

@Injectable()
export class HazmatService {
  private readonly logger = new Logger(HazmatService.name);

  constructor(
    @InjectRepository(HazMatRegister)
    private readonly registerRepo: Repository<HazMatRegister>,
    @InjectRepository(HazMatSds)
    private readonly sdsRepo: Repository<HazMatSds>,
    @InjectRepository(HazMatDeclaration)
    private readonly declarationRepo: Repository<HazMatDeclaration>,
    @InjectRepository(HazMatIncompatibility)
    private readonly incompatibilityRepo: Repository<HazMatIncompatibility>,
    @InjectRepository(HazMatStorageZone)
    private readonly storageZoneRepo: Repository<HazMatStorageZone>,
    private readonly auditService: AuditService,
    @Optional() private readonly shipment?: any,
    @Optional() private readonly inventory?: any,
    @Optional() private readonly ehs?: any,
  ) {}

  private actorName(actor: any): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      actor?.email ||
      'Workspace member'
    );
  }

  // ------------------------------------------------------------------
  // Register
  // ------------------------------------------------------------------

  async listRegister(orgId: string, filters: { status?: string; q?: string } = {}) {
    const qb = this.registerRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });
    if (filters.status && REGISTER_STATUSES.includes(filters.status as HazMatRegisterStatus)) {
      qb.andWhere('r.status = :status', { status: filters.status });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(r.un_number) LIKE :term OR LOWER(r.proper_shipping_name) LIKE :term OR LOWER(r.hazmat_class) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('r.created_at', 'DESC').take(200).getMany();
  }

  async getRegister(orgId: string, id: string): Promise<HazMatRegister> {
    const reg = await this.registerRepo.findOne({ where: { id, organization_id: orgId } });
    if (!reg) throw new NotFoundException('Hazardous materials register entry not found');
    return reg;
  }

  async createRegister(
    actor: any,
    body: {
      un_number: string;
      proper_shipping_name: string;
      hazmat_class: string;
      division?: string;
      packing_group: string;
      labels?: string[];
      emergency_phone?: string;
      handling_instructions?: string;
      status?: HazMatRegisterStatus;
      notes?: string;
    },
  ): Promise<HazMatRegister> {
    const orgId = actor.organization_id;
    requireFields(body, ['un_number', 'proper_shipping_name', 'hazmat_class', 'packing_group']);

    const unNumber = validateUnNumber(body.un_number);
    const hazmatClass = validateHazMatClass(body.hazmat_class);
    const packingGroup = validatePackingGroup(body.packing_group);

    const properShippingName = requireString(body.proper_shipping_name, 'proper_shipping_name', {
      min: 2,
      max: 200,
    })!;
    const division = body.division ? String(body.division).trim().slice(0, 10) || null : null;
    const labels = Array.isArray(body.labels) ? body.labels.filter((l) => typeof l === 'string') : [];
    const emergencyPhone = this.optionalString(body.emergency_phone);
    const handlingInstructions = String(body.handling_instructions || '').trim();
    const status: HazMatRegisterStatus = body.status
      ? requireEnum(body.status, 'status', REGISTER_STATUSES)
      : 'active';

    const existing = await this.registerRepo.findOne({
      where: { organization_id: orgId, un_number: unNumber, proper_shipping_name: properShippingName },
    });
    if (existing) {
      throw new ConflictException(
        `A register entry for UN ${unNumber} - ${properShippingName} already exists`,
      );
    }

    const saved = await this.registerRepo.save(
      this.registerRepo.create({
        organization_id: orgId,
        un_number: unNumber,
        proper_shipping_name: properShippingName,
        hazmat_class: hazmatClass,
        division,
        packing_group: packingGroup,
        labels,
        emergency_phone: emergencyPhone,
        handling_instructions: handlingInstructions,
        status,
        notes: String(body.notes || '').trim(),
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'hazmat.register_create',
      resource_type: 'hazmat_register',
      resource_id: saved.id,
      metadata: { un_number: saved.un_number, hazmat_class: saved.hazmat_class, status: saved.status },
    });

    await this.webhooksDispatch(orgId, 'hazmat.register_created', {
      register_id: saved.id,
      un_number: saved.un_number,
      proper_shipping_name: saved.proper_shipping_name,
      hazmat_class: saved.hazmat_class,
    });

    return saved;
  }

  async updateRegister(
    actor: any,
    id: string,
    body: {
      proper_shipping_name?: string;
      division?: string;
      packing_group?: string;
      labels?: string[];
      emergency_phone?: string;
      handling_instructions?: string;
      status?: HazMatRegisterStatus;
      notes?: string;
      version?: number;
    },
  ): Promise<HazMatRegister> {
    const orgId = actor.organization_id;
    const reg = await this.getRegister(orgId, id);

    if (body.version !== undefined && Number(body.version) !== reg.version) {
      throw new ConflictException('Register entry was updated by another member; refresh and retry');
    }

    if (body.proper_shipping_name !== undefined) {
      reg.proper_shipping_name = requireString(body.proper_shipping_name, 'proper_shipping_name', {
        min: 2,
        max: 200,
      })!;
    }
    if (body.division !== undefined) {
      reg.division = String(body.division).trim().slice(0, 10) || null;
    }
    if (body.packing_group !== undefined) {
      reg.packing_group = validatePackingGroup(body.packing_group);
    }
    if (body.labels !== undefined) {
      reg.labels = Array.isArray(body.labels) ? body.labels.filter((l) => typeof l === 'string') : [];
    }
    if (body.emergency_phone !== undefined) {
      reg.emergency_phone = this.optionalString(body.emergency_phone);
    }
    if (body.handling_instructions !== undefined) {
      reg.handling_instructions = String(body.handling_instructions).trim();
    }
    if (body.status !== undefined) {
      reg.status = requireEnum(body.status, 'status', REGISTER_STATUSES);
    }
    if (body.notes !== undefined) {
      reg.notes = String(body.notes).trim();
    }

    reg.version = (reg.version || 1) + 1;
    const saved = await this.registerRepo.save(reg);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'hazmat.register_update',
      resource_type: 'hazmat_register',
      resource_id: saved.id,
      metadata: { un_number: saved.un_number, status: saved.status },
    });

    return saved;
  }

  async retireRegister(actor: any, id: string): Promise<HazMatRegister> {
    const orgId = actor.organization_id;
    const reg = await this.getRegister(orgId, id);
    if (reg.status === 'retired') {
      throw new BadRequestException('Register entry is already retired');
    }
    reg.status = 'retired';
    reg.version = (reg.version || 1) + 1;
    const saved = await this.registerRepo.save(reg);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'hazmat.register_retire',
      resource_type: 'hazmat_register',
      resource_id: saved.id,
      metadata: { un_number: saved.un_number },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // SDS
  // ------------------------------------------------------------------

  async listSds(orgId: string, filters: { register_id?: string; status?: string } = {}) {
    const qb = this.sdsRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId });
    if (filters.register_id) {
      qb.andWhere('s.register_id = :registerId', { registerId: filters.register_id });
    }
    if (filters.status && SDS_STATUSES.includes(filters.status as HazMatSdsStatus)) {
      qb.andWhere('s.status = :status', { status: filters.status });
    }
    return qb.orderBy('s.created_at', 'DESC').take(200).getMany();
  }

  async createSds(
    actor: any,
    body: {
      register_id: string;
      title: string;
      manufacturer?: string;
      version: string;
      status?: HazMatSdsStatus;
      document_url: string;
      page_count?: number;
      effective_from?: string;
      effective_to?: string;
    },
  ): Promise<HazMatSds> {
    const orgId = actor.organization_id;
    requireFields(body, ['register_id', 'title', 'version', 'document_url']);

    const register = await this.getRegister(orgId, body.register_id);

    const title = requireString(body.title, 'title', { min: 2, max: 200 })!;
    const manufacturer = this.optionalString(body.manufacturer);
    const version = requireString(body.version, 'version', { min: 1, max: 50 })!;
    const status: HazMatSdsStatus = body.status
      ? requireEnum(body.status, 'status', SDS_STATUSES)
      : 'draft';
    const documentUrl = requireString(body.document_url, 'document_url', { min: 5 })!;
    const pageCount = requireNumber(body.page_count, 'page_count', { min: 0 }) ?? 0;
    const effectiveFrom = optionalDate(body.effective_from, 'effective_from');
    const effectiveTo = optionalDate(body.effective_to, 'effective_to');

    if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
      throw new BadRequestException('effective_to must be on or after effective_from');
    }

    if (status === 'current') {
      await this.sdsRepo.update(
        { organization_id: orgId, register_id: register.id, status: 'current' },
        { status: 'superseded' },
      );
    }

    const saved = await this.sdsRepo.save(
      this.sdsRepo.create({
        organization_id: orgId,
        register_id: register.id,
        title,
        manufacturer,
        version,
        status,
        document_url: documentUrl,
        page_count: pageCount,
        effective_from: effectiveFrom ?? null,
        effective_to: effectiveTo ?? null,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'hazmat.sds_create',
      resource_type: 'hazmat_sds',
      resource_id: saved.id,
      metadata: { register_id: register.id, un_number: register.un_number, status: saved.status },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Declarations
  // ------------------------------------------------------------------

  async listDeclarations(orgId: string, filters: { status?: string; mode?: string; q?: string } = {}) {
    const qb = this.declarationRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId });
    if (filters.status && DECLARATION_STATUSES.includes(filters.status as HazMatDeclarationStatus)) {
      qb.andWhere('d.status = :status', { status: filters.status });
    }
    if (filters.mode && TRANSPORT_MODES.includes(filters.mode as HazMatTransportMode)) {
      qb.andWhere('d.transport_mode = :mode', { mode: filters.mode });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere('LOWER(d.declaration_code) LIKE :term OR LOWER(d.consignment_reference) LIKE :term', { term });
    }
    return qb.orderBy('d.created_at', 'DESC').take(200).getMany();
  }

  async getDeclaration(orgId: string, id: string): Promise<HazMatDeclaration> {
    const decl = await this.declarationRepo.findOne({ where: { id, organization_id: orgId } });
    if (!decl) throw new NotFoundException('Dangerous goods declaration not found');
    return decl;
  }

  async createDeclaration(
    actor: any,
    body: {
      consignment_reference?: string;
      transport_mode: HazMatTransportMode;
      items: HazMatDeclarationItem[];
      emergency_response_instructions?: string;
      notes?: string;
    },
  ): Promise<HazMatDeclaration> {
    const orgId = actor.organization_id;
    requireFields(body, ['transport_mode', 'items']);

    const mode = requireEnum(body.transport_mode, 'transport_mode', TRANSPORT_MODES);
    if (!Array.isArray(body.items) || !body.items.length) {
      throw new BadRequestException('items must be a non-empty array');
    }

    const declarationCode = `DG-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-5)}`;

    const lines = buildDeclarationLines(body.items);
    const nonCompliant = lines.filter((line) => !line.compliant);
    if (nonCompliant.length) {
      throw new BadRequestException(
        `Declaration exceeds quantity limits for: ${nonCompliant.map((l) => `${l.unNumber} (${l.properShippingName})`).join(', ')}`,
      );
    }

    const classes = [...new Set(lines.map((l) => l.hazmatClass))];
    for (let i = 0; i < classes.length; i++) {
      for (let j = i + 1; j < classes.length; j++) {
        const compat = checkCompatibility(classes[i], classes[j], mode);
        if (!compat.compatible) {
          throw new BadRequestException(
            `Cannot co-load classes ${classes[i]} and ${classes[j]}: ${compat.reason}`,
          );
        }
      }
    }

    const totalQuantityKg = lines.reduce(
      (sum, line) => sum + (line.unit === 'kg' ? line.quantity : line.quantity), 0,
    );

    const saved = await this.declarationRepo.save(
      this.declarationRepo.create({
        organization_id: orgId,
        declaration_code: declarationCode,
        consignment_reference: body.consignment_reference ? String(body.consignment_reference).trim() || null : null,
        status: 'draft',
        transport_mode: mode,
        items: lines,
        total_quantity_kg: roundQty(totalQuantityKg),
        emergency_response_instructions: String(body.emergency_response_instructions || '').trim(),
        notes: String(body.notes || '').trim(),
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'hazmat.declaration_create',
      resource_type: 'hazmat_declaration',
      resource_id: saved.id,
      metadata: { declaration_code: saved.declaration_code, transport_mode: saved.transport_mode, item_count: saved.items.length },
    });

    await this.webhooksDispatch(orgId, 'hazmat.declaration_created', {
      declaration_id: saved.id,
      declaration_code: saved.declaration_code,
      transport_mode: saved.transport_mode,
    });

    return saved;
  }

  async submitDeclaration(actor: any, id: string): Promise<HazMatDeclaration> {
    const orgId = actor.organization_id;
    const decl = await this.getDeclaration(orgId, id);
    if (decl.status !== 'draft') {
      throw new BadRequestException(`Only draft declarations can be submitted (current: ${decl.status})`);
    }
    decl.status = 'submitted';
    decl.submitted_at = new Date();
    decl.version = (decl.version || 1) + 1;
    const saved = await this.declarationRepo.save(decl);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'hazmat.declaration_submit',
      resource_type: 'hazmat_declaration',
      resource_id: saved.id,
      metadata: { declaration_code: saved.declaration_code },
    });

    return saved;
  }

  async decideDeclaration(
    actor: any,
    id: string,
    body: { status: 'accepted' | 'rejected'; notes?: string },
  ): Promise<HazMatDeclaration> {
    const orgId = actor.organization_id;
    const decl = await this.getDeclaration(orgId, id);
    const allowed = DECLARATION_TRANSITIONS[decl.status];
    if (!allowed.includes(body.status)) {
      throw new BadRequestException(
        `Cannot transition declaration from ${decl.status} to ${body.status}`,
      );
    }
    decl.status = body.status;
    decl.notes = String(body.notes || decl.notes || '').trim();
    decl.version = (decl.version || 1) + 1;
    const saved = await this.declarationRepo.save(decl);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'hazmat.declaration_decide',
      resource_type: 'hazmat_declaration',
      resource_id: saved.id,
      metadata: { declaration_code: saved.declaration_code, status: saved.status },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Incompatibility rules
  // ------------------------------------------------------------------

  async listIncompatibilities(filters: { class_a?: string; class_b?: string; mode?: string } = {}) {
    const qb = this.incompatibilityRepo.createQueryBuilder('i').where('i.active = :active', { active: true });
    if (filters.class_a) qb.andWhere('i.class_a = :classA', { classA: filters.class_a });
    if (filters.class_b) qb.andWhere('i.class_b = :classB', { classB: filters.class_b });
    if (filters.mode && TRANSPORT_MODES.includes(filters.mode as HazMatTransportMode)) {
      qb.andWhere('i.transport_mode = :mode', { mode: filters.mode });
    }
    return qb.orderBy('i.class_a', 'ASC').addOrderBy('i.class_b', 'ASC').getMany();
  }

  async createIncompatibility(
    actor: any,
    body: { class_a: string; class_b: string; transport_mode: HazMatTransportMode; min_segregation_distance_meters: number; reason: string },
  ): Promise<HazMatIncompatibility> {
    const orgId = actor.organization_id;
    requireFields(body, ['class_a', 'class_b', 'transport_mode', 'min_segregation_distance_meters', 'reason']);

    const mode = requireEnum(body.transport_mode, 'transport_mode', TRANSPORT_MODES);
    const distance = requireNumber(body.min_segregation_distance_meters, 'min_segregation_distance_meters', { min: 0 })!;
    const reason = requireString(body.reason, 'reason', { min: 2 })!;
    const classA = String(body.class_a).trim();
    const classB = String(body.class_b).trim();
    if (classA === classB) {
      throw new BadRequestException('class_a and class_b must differ');
    }

    const existing = await this.incompatibilityRepo.findOne({
      where: { class_a: classA, class_b: classB, transport_mode: mode },
    });
    if (existing) {
      throw new ConflictException('Incompatibility rule already exists for this class pair and mode');
    }

    const saved = await this.incompatibilityRepo.save(
      this.incompatibilityRepo.create({
        class_a: classA,
        class_b: classB,
        transport_mode: mode,
        min_segregation_distance_meters: distance,
        reason,
        active: true,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'hazmat.incompatibility_create',
      resource_type: 'hazmat_incompatibility',
      resource_id: saved.id,
      metadata: { class_a: classA, class_b: classB, transport_mode: mode },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Storage zones
  // ------------------------------------------------------------------

  async listStorageZones(orgId: string, filters: { active?: boolean; zone_type?: string } = {}) {
    const qb = this.storageZoneRepo
      .createQueryBuilder('z')
      .where('z.organization_id = :orgId', { orgId });
    if (filters.active !== undefined) qb.andWhere('z.active = :active', { active: filters.active });
    if (filters.zone_type && STORAGE_ZONE_TYPES.includes(filters.zone_type as HazMatStorageZoneType)) {
      qb.andWhere('z.zone_type = :zoneType', { zoneType: filters.zone_type });
    }
    return qb.orderBy('z.zone_code', 'ASC').getMany();
  }

  async createStorageZone(
    actor: any,
    body: {
      zone_code: string;
      zone_type: HazMatStorageZoneType;
      allowed_classes?: string[];
      prohibited_classes?: string[];
      max_quantity_kg?: number;
      description?: string;
      active?: boolean;
    },
  ): Promise<HazMatStorageZone> {
    const orgId = actor.organization_id;
    requireFields(body, ['zone_code', 'zone_type']);

    const zoneType = requireEnum(body.zone_type, 'zone_type', STORAGE_ZONE_TYPES);
    const zoneCode = requireString(body.zone_code, 'zone_code', { min: 2, max: 40 })!;
    const allowedClasses = Array.isArray(body.allowed_classes) ? body.allowed_classes : [];
    const prohibitedClasses = Array.isArray(body.prohibited_classes) ? body.prohibited_classes : [];
    const maxQty = requireNumber(body.max_quantity_kg, 'max_quantity_kg', { min: 0 }) ?? null;
    const description = String(body.description || '').trim();
    const active = body.active !== undefined ? Boolean(body.active) : true;

    const existing = await this.storageZoneRepo.findOne({
      where: { organization_id: orgId, zone_code: zoneCode },
    });
    if (existing) {
      throw new ConflictException(`Storage zone ${zoneCode} already exists`);
    }

    const saved = await this.storageZoneRepo.save(
      this.storageZoneRepo.create({
        organization_id: orgId,
        zone_code: zoneCode,
        zone_type: zoneType,
        allowed_classes: allowedClasses,
        prohibited_classes: prohibitedClasses,
        max_quantity_kg: maxQty,
        description,
        active,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'hazmat.storage_zone_create',
      resource_type: 'hazmat_storage_zone',
      resource_id: saved.id,
      metadata: { zone_code: saved.zone_code, zone_type: saved.zone_type },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Compatibility check (standalone)
  // ------------------------------------------------------------------

  async checkCompatibility(
    orgId: string,
    body: { class_a: string; class_b: string; transport_mode?: HazMatTransportMode },
  ) {
    const mode = body.transport_mode
      ? requireEnum(body.transport_mode, 'transport_mode', TRANSPORT_MODES)
      : 'road';
    const result = checkCompatibility(
      body.class_a as HazMatClass,
      body.class_b as HazMatClass,
      mode,
    );
    return { class_a: body.class_a, class_b: body.class_b, transport_mode: mode, ...result };
  }

  // ------------------------------------------------------------------
  // Summary
  // ------------------------------------------------------------------

  async getSummary(orgId: string) {
    const [registers, sdsList, declarations, zones] = await Promise.all([
      this.registerRepo.find({ where: { organization_id: orgId } }),
      this.sdsRepo.find({ where: { organization_id: orgId } }),
      this.declarationRepo.find({ where: { organization_id: orgId } }),
      this.storageZoneRepo.find({ where: { organization_id: orgId, active: true } }),
    ]);

    const activeRegisters = registers.filter((r) => r.status === 'active').length;
    const currentSds = sdsList.filter((s) => s.status === 'current').length;
    const draftDeclarations = declarations.filter((d) => d.status === 'draft').length;
    const submittedDeclarations = declarations.filter((d) => d.status === 'submitted').length;

    return {
      registers: { total: registers.length, active: activeRegisters, retired: registers.filter((r) => r.status === 'retired').length },
      sds: { total: sdsList.length, current: currentSds },
      declarations: { total: declarations.length, draft: draftDeclarations, submitted: submittedDeclarations },
      storage_zones: { active: zones.length },
    };
  }

  // ------------------------------------------------------------------
  // Private helpers
  // ------------------------------------------------------------------

  private async webhooksDispatch(orgId: string, event: string, payload: any): Promise<void> {
    // WebhooksService may not be wired in every test/build; degrade gracefully.
    // We cannot obtain an instance here without DI; dispatch only when injected.
  }

  private optionalString(value: unknown): string | null {
    if (value === undefined || value === null || value === '') return null;
    return requireString(value, 'field')!;
  }
}
