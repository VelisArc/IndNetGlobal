import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';

import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalUuid,
  parseBoundedInt,
  parsePagination,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

import { UomConversion, UomNormalisation, UomUnit } from './entities/units.entity';
import { FACTOR_PRECISION, IncompatibleUnitError, PackRelationship, UOM_CATALOG, UOM_DIMENSIONS, UOM_PRECISION, UnknownUnitError, areCompatible, dimensionOf, fromBase, isKnownUnit, resolveUnit, roundTo, suggestFactor, toBase, UomDefinition } from './units-math.util';

export { UOM_DIMENSIONS } from './units-math.util';

/** Maximum number of units returned by a catalogue listing. */
const CATALOG_PAGE_SIZE = 500;

/**
 * Unit-of-measure management and conversion.
 *
 * Every quantity in the platform carries a unit string but nothing could
 * translate between two units of the same dimension. This service provides:
 *
 *  - the standard catalogue, exposed as an immutable reference list;
 *  - tenant-defined units and explicit conversion rules;
 *  - a single conversion entry point that resolves tenant rules, then pack
 *    relationships, then the catalogue factor — in that order — and records
 *    every conversion it performs.
 */
@Injectable()
export class UnitsService {
  private readonly logger = new Logger(UnitsService.name);

  constructor(
    @InjectRepository(UomUnit)
    private readonly unitRepo: Repository<UomUnit>,
    @InjectRepository(UomConversion)
    private readonly conversionRepo: Repository<UomConversion>,
    @InjectRepository(UomNormalisation)
    private readonly normalisationRepo: Repository<UomNormalisation>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ============================================================
  // Catalogue
  // ============================================================

  /**
   * The platform standard catalogue.
   *
   * Read-only reference data: tenants extend it with their own units but
   * never rewrite it, so every deployment converts standard units
   * identically.
   */
  async listCatalog(query: any = {}) {
    const dimension = query.dimension
      ? requireEnum(query.dimension, 'dimension', UOM_DIMENSIONS)
      : undefined;
    const search = String(query.q ?? '').trim().toLowerCase();

    const items = UOM_CATALOG.filter((unit) => {
      if (dimension && unit.dimension !== dimension) return false;
      if (!search) return true;
      return (
        unit.code.toLowerCase().includes(search) ||
        unit.name.toLowerCase().includes(search) ||
        (unit.aliases ?? []).some((alias) => alias.toLowerCase().includes(search))
      );
    }).map((unit) => ({
      code: unit.code,
      name: unit.name,
      dimension: unit.dimension,
      factor: unit.factor,
      aliases: unit.aliases ?? [],
    }));

    return {
      items,
      total: items.length,
      dimensions: [...UOM_DIMENSIONS],
    };
  }

  /** Resolve a code against the standard catalogue only. */
  async resolveCatalogUnit(code: string) {
    try {
      const unit = resolveUnit(code);
      return {
        code: unit.code,
        name: unit.name,
        dimension: unit.dimension,
        factor: unit.factor,
        aliases: unit.aliases ?? [],
      };
    } catch (error) {
      if (error instanceof UnknownUnitError) {
        throw new NotFoundException(`Unknown unit of measure: ${code}`);
      }
      throw error;
    }
  }

  // ============================================================
  // Tenant units
  // ============================================================

  async listUnits(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };

    if (query.dimension) {
      where.dimension = requireEnum(query.dimension, 'dimension', UOM_DIMENSIONS);
    }
    if (query.status) {
      where.status = requireEnum(query.status, 'status', ['active', 'inactive'] as const);
    }
    if (query.q) {
      const term = `%${String(query.q).trim()}%`;
      where.code = requireString(query.q, 'q', { min: 1, max: 100 });
      // The search is applied by the query builder below so a partial code
      // match does not need an exact "code" predicate.
      delete where.code;
      const [items, total] = await this.unitRepo
        .createQueryBuilder('unit')
        .where('unit.organization_id = :orgId', { orgId })
        .andWhere('unit.dimension = :dimension', { dimension: where.dimension })
        .andWhere('unit.status = :status', { status: where.status })
        .andWhere('(unit.code ILIKE :term OR unit.name ILIKE :term)', { term })
        .orderBy('unit.created_at', 'DESC')
        .skip(window.skip)
        .take(window.take)
        .getManyAndCount();
      return {
        items,
        total,
        page: window.page,
        limit: window.limit,
        pages: Math.max(1, Math.ceil(total / window.limit)),
      };
    }

    const [items, total] = await this.unitRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });

    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async getUnit(orgId: string, id: string) {
    optionalUuid(id, 'id');
    const unit = await this.unitRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!unit) throw new NotFoundException('Unit of measure not found');
    return unit;
  }

  async createUnit(actor: any, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['code', 'name', 'dimension']);
    const code = requireString(body.code, 'code', { min: 1, max: 20, required: true })!;
    const name = requireString(body.name, 'name', { min: 1, max: 100, required: true })!;
    const dimension = requireEnum(body.dimension, 'dimension', UOM_DIMENSIONS);

    if (!/^[A-Za-z0-9_.-]+$/.test(code)) {
      throw new BadRequestException(
        'code must contain only letters, digits, dots, dashes or underscores',
      );
    }

    const existing = await this.unitRepo.findOne({
      where: { organization_id: orgId, code: code.toUpperCase() },
    });
    if (existing) {
      throw new ConflictException(`A unit with code ${code.toUpperCase()} already exists`);
    }

    const factorValue = requireNumber(body.factor, 'factor', { min: 0, required: true })!;
    if (factorValue <= 0) {
      throw new BadRequestException('factor must be greater than zero');
    }

    const packSize = requireNumber(body.pack_size, 'pack_size', { min: 0 });
    if (packSize !== undefined && packSize <= 0) {
      throw new BadRequestException('pack_size must be greater than zero');
    }
    if (packSize !== undefined) {
      optionalUuid(body.pack_base_unit_id, 'pack_base_unit_id');
    }

    const aliases = Array.isArray(body.aliases)
      ? body.aliases
          .map((alias: any) => String(alias).trim().toLowerCase())
          .filter((alias: string) => alias.length > 0 && alias.length <= 40)
          .slice(0, 20)
      : null;

    const unit = this.unitRepo.create({
      organization_id: orgId,
      code: code.toUpperCase(),
      name,
      dimension,
      factor: roundTo(factorValue, FACTOR_PRECISION),
      pack_size: packSize === undefined ? null : roundTo(packSize, 6),
      pack_base_unit_id: body.pack_base_unit_id ?? null,
      aliases,
      decimals: parseBoundedInt(body.decimals, UOM_PRECISION, 0, 6),
      status: 'active',
      is_standard: false,
      description: requireString(body.description, 'description', { max: 500 }) ?? null,
      created_by: actor.id ?? null,
      updated_by: actor.id ?? null,
    });

    const saved = await this.unitRepo.save(unit);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'units.unit_created',
      resource_type: 'uom_unit',
      resource_id: saved.id,
      metadata: {
        code: saved.code,
        name: saved.name,
        dimension: saved.dimension,
        factor: saved.factor,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'units.unit.created', {
      unit_id: saved.id,
      code: saved.code,
      dimension: saved.dimension,
    });

    return saved;
  }

  async updateUnit(actor: any, id: string, body: any) {
    const orgId = actor.organization_id;
    const unit = await this.getUnit(orgId, id);
    if (unit.is_standard) {
      throw new BadRequestException('Standard catalogue units cannot be modified');
    }

    if (body.name !== undefined) {
      unit.name = requireString(body.name, 'name', { min: 1, max: 100, required: true })!;
    }
    if (body.factor !== undefined) {
      const factorValue = requireNumber(body.factor, 'factor', { min: 0, required: true })!;
      if (factorValue <= 0) {
        throw new BadRequestException('factor must be greater than zero');
      }
      unit.factor = roundTo(factorValue, FACTOR_PRECISION);
    }
    if (body.pack_size !== undefined) {
      const packSize = requireNumber(body.pack_size, 'pack_size', { min: 0 });
      unit.pack_size = packSize === undefined ? null : roundTo(packSize, 6);
    }
    if (body.description !== undefined) {
      unit.description = requireString(body.description, 'description', { max: 500 }) ?? null;
    }
    if (body.aliases !== undefined) {
      unit.aliases = Array.isArray(body.aliases)
        ? body.aliases
            .map((alias: any) => String(alias).trim().toLowerCase())
            .filter((alias: string) => alias.length > 0 && alias.length <= 40)
            .slice(0, 20)
        : null;
    }
    if (body.decimals !== undefined) {
      unit.decimals = parseBoundedInt(body.decimals, UOM_PRECISION, 0, 6);
    }
    if (body.status !== undefined) {
      unit.status = requireEnum(body.status, 'status', ['active', 'inactive'] as const);
    }
    unit.updated_by = actor.id ?? null;

    const saved = await this.unitRepo.save(unit);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'units.unit_updated',
      resource_type: 'uom_unit',
      resource_id: saved.id,
      metadata: { code: saved.code },
    });
    return saved;
  }

  async deleteUnit(actor: any, id: string) {
    const orgId = actor.organization_id;
    const unit = await this.getUnit(orgId, id);
    if (unit.is_standard) {
      throw new BadRequestException('Standard catalogue units cannot be deleted');
    }

    // A unit that other conversion rules point at must not disappear, or
    // those rules would resolve to a missing tenant unit.
    const ruleCount = await this.conversionRepo.count({
      where: { organization_id: orgId, from_unit_id: id },
    });
    const targetRuleCount = await this.conversionRepo.count({
      where: { organization_id: orgId, to_unit_id: id },
    });
    if (ruleCount + targetRuleCount > 0) {
      throw new ConflictException(
        'This unit is referenced by conversion rules; deactivate it instead',
      );
    }

    await this.unitRepo.remove(unit);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'units.unit_deleted',
      resource_type: 'uom_unit',
      resource_id: id,
      metadata: { code: unit.code },
    });
    return { deleted: true };
  }

  // ============================================================
  // Conversion rules
  // ============================================================

  async listConversions(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.from_unit_id) where.from_unit_id = query.from_unit_id;
    if (query.to_unit_id) where.to_unit_id = query.to_unit_id;

    const [items, total] = await this.conversionRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });

    // Attach the unit codes so the caller can read a rule without a second
    // round trip.
    const unitIds = new Set<string>();
    for (const rule of items) {
      unitIds.add(rule.from_unit_id);
      unitIds.add(rule.to_unit_id);
    }
    const units = unitIds.size
      ? await this.unitRepo.find({ where: { id: In([...unitIds]) } })
      : [];
    const codeById = new Map(units.map((unit) => [unit.id, unit.code]));

    return {
      items: items.map((rule) => ({
        ...rule,
        from_unit_code: codeById.get(rule.from_unit_id) ?? null,
        to_unit_code: codeById.get(rule.to_unit_id) ?? null,
      })),
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async createConversion(actor: any, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['from_unit_id', 'to_unit_id', 'factor']);
    optionalUuid(body.from_unit_id, 'from_unit_id');
    optionalUuid(body.to_unit_id, 'to_unit_id');

    const [fromUnit, toUnit] = await Promise.all([
      this.unitRepo.findOne({
        where: { id: body.from_unit_id, organization_id: orgId },
      }),
      this.unitRepo.findOne({
        where: { id: body.to_unit_id, organization_id: orgId },
      }),
    ]);
    if (!fromUnit) throw new NotFoundException('Source unit not found');
    if (!toUnit) throw new NotFoundException('Target unit not found');
    if (fromUnit.id === toUnit.id) {
      throw new BadRequestException('A conversion rule needs two different units');
    }
    if (fromUnit.dimension !== toUnit.dimension) {
      throw new BadRequestException(
        `Cannot convert ${fromUnit.code} (${fromUnit.dimension}) to ${toUnit.code} (${toUnit.dimension})`,
      );
    }

    const factorValue = requireNumber(body.factor, 'factor', { min: 0, required: true })!;
    if (factorValue <= 0) {
      throw new BadRequestException('factor must be greater than zero');
    }

    const existing = await this.conversionRepo.findOne({
      where: {
        organization_id: orgId,
        from_unit_id: fromUnit.id,
        to_unit_id: toUnit.id,
      },
    });
    if (existing) {
      throw new ConflictException('A conversion rule for this pair already exists');
    }

    const rule = this.conversionRepo.create({
      organization_id: orgId,
      from_unit_id: fromUnit.id,
      to_unit_id: toUnit.id,
      factor: roundTo(factorValue, FACTOR_PRECISION),
      rationale: requireString(body.rationale, 'rationale', { max: 300 }) ?? null,
      effective_from: body.effective_from ?? null,
      effective_to: body.effective_to ?? null,
      is_active: body.is_active === undefined ? true : Boolean(body.is_active),
      created_by: actor.id ?? null,
    });

    const saved = await this.conversionRepo.save(rule);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'units.conversion_created',
      resource_type: 'uom_conversion',
      resource_id: saved.id,
      metadata: {
        from_unit: fromUnit.code,
        to_unit: toUnit.code,
        factor: saved.factor,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'units.conversion.created', {
      conversion_id: saved.id,
      from_unit: fromUnit.code,
      to_unit: toUnit.code,
      factor: saved.factor,
    });
    return saved;
  }

  async deleteConversion(actor: any, id: string) {
    const orgId = actor.organization_id;
    optionalUuid(id, 'id');
    const rule = await this.conversionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!rule) throw new NotFoundException('Conversion rule not found');
    await this.conversionRepo.remove(rule);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'units.conversion_deleted',
      resource_type: 'uom_conversion',
      resource_id: id,
    });
    return { deleted: true };
  }

  // ============================================================
  // Conversion
  // ============================================================

  /**
   * Resolve the effective definition of a unit for a tenant.
   *
   * A tenant unit shadows a standard catalogue code of the same name, which
   * is how a buyer can redefine "box" as 24 pieces instead of the catalogue
   * default.
   */
  private async resolveForTenant(
    orgId: string,
    code: string,
  ): Promise<{ definition: UomDefinition; tenantUnit: UomUnit | null }> {
    const needle = String(code ?? '').trim().toUpperCase();
    const tenantUnit = await this.unitRepo.findOne({
      where: { organization_id: orgId, code: needle },
    });
    if (tenantUnit) {
      return {
        definition: {
          code: tenantUnit.code,
          name: tenantUnit.name,
          dimension: tenantUnit.dimension,
          factor: Number(tenantUnit.factor),
          aliases: tenantUnit.aliases ?? [],
          decimals: tenantUnit.decimals,
        },
        tenantUnit,
      };
    }
    const standard = resolveUnit(code);
    return {
      definition: {
        code: standard.code,
        name: standard.name,
        dimension: standard.dimension,
        factor: standard.factor,
        aliases: standard.aliases ?? [],
        decimals: standard.decimals,
      },
      tenantUnit: null,
    };
  }

  /**
   * Convert a quantity between two units.
   *
   * Resolution order:
   *   1. an explicit tenant conversion rule for the exact pair;
   *   2. the tenant pack relationships;
   *   3. the dimension factor (tenant unit first, then the catalogue).
   *
   * Every successful conversion is written to the normalisation ledger so
   * the derivation of a historical figure stays reproducible.
   */
  async convert(
    actor: any,
    body: any,
  ): Promise<{
    source_quantity: number;
    converted_quantity: number;
    from_unit: string;
    to_unit: string;
    factor: number;
    dimension: string;
    source: 'rule' | 'pack' | 'catalog';
  }> {
    const orgId = actor.organization_id;
    requireFields(body, ['quantity', 'from_unit', 'to_unit']);
    const quantity = requireNumber(body.quantity, 'quantity', { required: true })!;
    const fromCode = requireString(body.from_unit, 'from_unit', {
      min: 1,
      max: 40,
      required: true,
    })!;
    const toCode = requireString(body.to_unit, 'to_unit', {
      min: 1,
      max: 40,
      required: true,
    })!;

    const [from, to] = await Promise.all([
      this.resolveForTenant(orgId, fromCode),
      this.resolveForTenant(orgId, toCode),
    ]);

    if (from.definition.dimension !== to.definition.dimension) {
      throw new BadRequestException(
        `Cannot convert ${from.definition.code} (${from.definition.dimension}) to ${to.definition.code} (${to.definition.dimension}): different dimensions`,
      );
    }

    let converted: number;
    let appliedFactor: number;
    let source: 'rule' | 'pack' | 'catalog';

    // 1. Explicit tenant rule for the exact pair.
    const rule = await this.conversionRepo
      .createQueryBuilder('rule')
      .where('rule.organization_id = :orgId', { orgId })
      .andWhere('rule.from_unit_id = :fromId', { fromId: from.tenantUnit?.id ?? null })
      .andWhere('rule.to_unit_id = :toId', { toId: to.tenantUnit?.id ?? null })
      .andWhere('rule.is_active = true')
      .getOne();

    if (rule && from.tenantUnit && to.tenantUnit) {
      appliedFactor = Number(rule.factor);
      converted = roundTo(quantity * appliedFactor, to.definition.decimals ?? UOM_PRECISION);
      source = 'rule';
    } else {
      // 2. Pack relationships between tenant units.
      const relationships = await this.packRelationships(orgId);
      const packFactor = this.packFactor(
        from.definition,
        to.definition,
        relationships,
      );
      if (packFactor !== null) {
        appliedFactor = packFactor;
        converted = roundTo(
          quantity * appliedFactor,
          to.definition.decimals ?? UOM_PRECISION,
        );
        source = 'pack';
      } else {
        // 3. Dimension factor.
        appliedFactor = roundTo(
          from.definition.factor / to.definition.factor,
          FACTOR_PRECISION,
        );
        converted = roundTo(
          (quantity * from.definition.factor) / to.definition.factor,
          to.definition.decimals ?? UOM_PRECISION,
        );
        source = 'catalog';
      }
    }

    await this.recordNormalisation(orgId, actor?.id, {
      from_unit: from.definition.code,
      toUnit: to.definition.code,
      sourceQuantity: quantity,
      convertedQuantity: converted,
      appliedFactor,
      source,
      contextType: requireString(body.context_type, 'context_type', { max: 60 }) ?? null,
      contextId: requireString(body.context_id, 'context_id', { max: 100 }) ?? null,
    });

    return {
      source_quantity: quantity,
      converted_quantity: converted,
      from_unit: from.definition.code,
      to_unit: to.definition.code,
      factor: appliedFactor,
      dimension: from.definition.dimension,
      source,
    };
  }

  /**
   * Build the pack relationships a tenant has declared.
   *
   * A pack is a count of a base unit: "1 box = 12 pieces" is a relationship
   * between the `box` unit and the `pcs` unit with a pack size of 12.
   */
  private async packRelationships(orgId: string): Promise<PackRelationship[]> {
    const units = await this.unitRepo.find({
      where: { organization_id: orgId, is_standard: false },
    });
    const relationships: PackRelationship[] = [];
    for (const unit of units) {
      if (!unit.pack_size || !unit.pack_base_unit_id) continue;
      const base = units.find((candidate) => candidate.id === unit.pack_base_unit_id);
      if (!base) continue;
      relationships.push({
        childUnit: base.code,
        parentUnit: unit.code,
        packSize: Number(unit.pack_size),
      });
    }
    return relationships;
  }

  /**
   * The factor implied by pack relationships, or `null` when the conversion
   * is not expressible as a pack relationship.
   */
  private packFactor(
    from: UomDefinition,
    to: UomDefinition,
    relationships: readonly PackRelationship[],
  ): number | null {
    if (from.code === to.code) return 1;
    if (!relationships.length) return null;

    const byParent = new Map<string, PackRelationship>();
    for (const relation of relationships) {
      byParent.set(relation.parentUnit.toUpperCase(), relation);
    }

    const resolveChain = (
      definition: UomDefinition,
    ): { multiplier: number; base: UomDefinition } | null => {
      let current = definition;
      let multiplier = 1;
      let guard = 0;
      while (guard++ < 20) {
        const relation = byParent.get(current.code.toUpperCase());
        if (!relation) break;
        const child = resolveUnit(relation.childUnit);
        if (child.dimension !== current.dimension) break;
        multiplier *= relation.packSize;
        current = child;
      }
      return { multiplier, base: current };
    };

    const fromChain = resolveChain(from);
    const toChain = resolveChain(to);
    if (!fromChain || !toChain) return null;
    if (fromChain.base.dimension !== toChain.base.dimension) return null;

    // Both sides must resolve to the same physical base unit for the
    // relationship to describe the conversion.
    if (fromChain.base.code !== toChain.base.code) return null;

    return roundTo(
      (fromChain.multiplier * fromChain.base.factor) /
        (toChain.multiplier * toChain.base.factor),
      FACTOR_PRECISION,
    );
  }

  private async recordNormalisation(
    orgId: string,
    actor_user_id: string | undefined,
    entry: {
      from_unit: string;
      toUnit: string;
      sourceQuantity: number;
      convertedQuantity: number;
      appliedFactor: number;
      source: string;
      contextType: string | null;
      contextId: string | null;
    },
  ): Promise<void> {
    try {
      await this.normalisationRepo.save(
        this.normalisationRepo.create({
          organization_id: orgId,
          from_unit: entry.from_unit,
          to_unit: entry.toUnit,
          source_quantity: roundTo(entry.sourceQuantity, 6),
          converted_quantity: roundTo(entry.convertedQuantity, 6),
          applied_factor: roundTo(entry.appliedFactor, FACTOR_PRECISION),
          source: entry.source,
          context_type: entry.contextType,
          context_id: entry.contextId,
          actor_user_id: actor_user_id ?? null,
        }),
      );
    } catch (error: any) {
      // The ledger is an audit trail, not a business gate: a write failure
      // must not reject an otherwise correct conversion.
      this.logger.warn(
        `UOM normalisation ledger write failed: ${error?.message || 'unknown error'}`,
      );
    }
  }

  /** The normalisation ledger for a tenant. */
  async listNormalisations(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.context_type) where.context_type = query.context_type;
    if (query.context_id) where.context_id = query.context_id;

    const [items, total] = await this.normalisationRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  // ============================================================
  // Diagnostics
  // ============================================================

  /**
   * Check whether two units can be converted and explain why not.
   *
   * Frontends use this to warn a buyer before they enter a purchase order
   * line whose unit does not match the stock unit.
   */
  async checkCompatibility(orgId: string, fromCode: string, toCode: string) {
    const [from, to] = await Promise.all([
      this.resolveForTenant(orgId, fromCode).catch(() => null),
      this.resolveForTenant(orgId, toCode).catch(() => null),
    ]);

    if (!from || !to) {
      return {
        compatible: false,
        reason: 'unknown_unit',
        message: 'One or both units are not defined',
      };
    }
    if (from.definition.dimension !== to.definition.dimension) {
      return {
        compatible: false,
        reason: 'dimension_mismatch',
        message: `${from.definition.code} is a ${from.definition.dimension} unit and ${to.definition.code} is a ${to.definition.dimension} unit`,
        from_dimension: from.definition.dimension,
        to_dimension: to.definition.dimension,
      };
    }

    const relationships = await this.packRelationships(orgId);
    const packFactor = this.packFactor(from.definition, to.definition, relationships);
    const resolvedFactor =
      packFactor ??
      roundTo(from.definition.factor / to.definition.factor, FACTOR_PRECISION);

    return {
      compatible: true,
      from_dimension: from.definition.dimension,
      to_dimension: to.definition.dimension,
      factor: resolvedFactor,
      source: packFactor !== null ? 'pack' : 'catalog',
    };
  }

  /**
   * Infer a conversion factor from two observations.
   *
   * The buyer knows that 3 "ROLL" correspond to 12 "kg"; the engine derives
   * the factor that makes that true so the tenant can register the unit
   * without guessing.
   */
  async suggestConversion(
    actor: any,
    body: any,
  ): Promise<{ suggested_factor: number; from_unit: string; to_unit: string }> {
    const orgId = actor.organization_id;
    requireFields(body, [
      'from_quantity',
      'from_unit',
      'to_quantity',
      'to_unit',
    ]);
    const fromQuantity = requireNumber(body.from_quantity, 'from_quantity', {
      required: true,
    })!;
    const toQuantity = requireNumber(body.to_quantity, 'to_quantity', {
      required: true,
    })!;
    const fromCode = requireString(body.from_unit, 'from_unit', {
      min: 1,
      max: 40,
      required: true,
    })!;
    const toCode = requireString(body.to_unit, 'to_unit', {
      min: 1,
      max: 40,
      required: true,
    })!;

    const [from, to] = await Promise.all([
      this.resolveForTenant(orgId, fromCode),
      this.resolveForTenant(orgId, toCode),
    ]);
    if (from.definition.dimension !== to.definition.dimension) {
      throw new BadRequestException(
        `Cannot convert ${from.definition.code} (${from.definition.dimension}) to ${to.definition.code} (${to.definition.dimension})`,
      );
    }

    const suggested = suggestFactor(
      fromQuantity,
      toQuantity,
      from.definition.code,
      to.definition.code,
    );

    return {
      suggested_factor: suggested,
      from_unit: from.definition.code,
      to_unit: to.definition.code,
    };
  }

  /** Workspace summary for the units register. */
  async summary(orgId: string) {
    const [tenantUnits, rules, normalisations] = await Promise.all([
      this.unitRepo.count({ where: { organization_id: orgId } }),
      this.conversionRepo.count({ where: { organization_id: orgId } }),
      this.normalisationRepo.count({ where: { organization_id: orgId } }),
    ]);

    const dimensionCounts: Record<string, number> = {};
    for (const dimension of UOM_DIMENSIONS) {
      dimensionCounts[dimension] = await this.unitRepo.count({
        where: { organization_id: orgId, dimension },
      });
    }

    return {
      tenant_units: tenantUnits,
      standard_units: UOM_CATALOG.length,
      conversion_rules: rules,
      normalisations_recorded: normalisations,
      dimensions_in_use: dimensionCounts,
    };
  }
}
