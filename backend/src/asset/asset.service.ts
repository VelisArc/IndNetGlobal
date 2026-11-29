import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import {
  ASSET_SOURCES,
  ASSET_STATUS_TRANSITIONS,
  type AssetSource,
  type AssetStatus,
  AssetSerial,
  AssetSerialEvent,
} from './entities/asset-serial.entity';

export interface AssetActor {
  id: string;
  organization_id: string;
  first_name?: string;
  last_name?: string;
}

interface RegisterInput {
  serials?: string[];
  count?: number;
  prefix?: string;
  sku?: string;
  item_name: string;
  warehouse_id?: string;
  warehouse_name?: string;
  production_order_id?: string;
  production_order_number?: string;
  product_id?: string;
  source?: AssetSource;
  current_holder?: string;
  customer_name?: string;
  customer_reference?: string;
  manufactured_date?: string;
  warranty_months?: number;
  notes?: string;
}

/**
 * Serialised unit tracking: register, allocate, put into service and scrap
 * individual units of a finished good, with an append-only lifecycle ledger.
 *
 * Every row is scoped to one organisation and the serial number is unique per
 * organisation, so two tenants can hold the same manufacturer serial without
 * collision and neither can see the other's units.
 */
@Injectable()
export class AssetService {
  private readonly logger = new Logger(AssetService.name);

  constructor(
    @InjectRepository(AssetSerial)
    private readonly serialRepo: Repository<AssetSerial>,
    @InjectRepository(AssetSerialEvent)
    private readonly eventRepo: Repository<AssetSerialEvent>,
  ) {}

  private actorName(actor: AssetActor): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      'Workspace member'
    );
  }

  private requireOrg(actor: AssetActor): string {
    if (!actor?.organization_id) {
      throw new BadRequestException('Workspace context required');
    }
    return actor.organization_id;
  }

  private normaliseSerial(value: unknown): string {
    const serial = String(value ?? '').trim();
    if (!serial || serial.length > 120) {
      throw new BadRequestException(
        'Each serial must be 1–120 characters',
      );
    }
    return serial;
  }

  private buildSerials(input: RegisterInput): string[] {
    const explicit = Array.isArray(input.serials)
      ? input.serials.map((s) => this.normaliseSerial(s))
      : [];
    const generated: string[] = [];
    const count = Math.trunc(Number(input.count ?? 0));
    if (count > 0) {
      if (count > 500) {
        throw new BadRequestException('At most 500 serials per request');
      }
      const prefix = String(input.prefix ?? '').trim().slice(0, 40);
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      for (let i = 0; i < count; i += 1) {
        const suffix = String(i + 1).padStart(4, '0');
        generated.push(`${prefix}${stamp}-${suffix}-${randomUUID().slice(0, 4)}`);
      }
    }
    const all = [...explicit, ...generated];
    if (!all.length) {
      throw new BadRequestException(
        'Provide serials explicitly or a count to generate',
      );
    }
    const unique = new Set(all.map((s) => s.toUpperCase()));
    if (unique.size !== all.length) {
      throw new BadRequestException('Duplicate serial numbers in request');
    }
    return all;
  }

  private warrantyExpiry(
    manufactured: string | undefined,
    months: number | undefined,
  ): string | null {
    if (!months || months <= 0 || months > 120) return null;
    const base = manufactured ? new Date(manufactured) : new Date();
    if (Number.isNaN(base.getTime())) return null;
    const expiry = new Date(base);
    expiry.setMonth(expiry.getMonth() + Math.trunc(months));
    return expiry.toISOString().slice(0, 10);
  }

  async register(
    actor: AssetActor,
    input: RegisterInput,
  ): Promise<AssetSerial[]> {
    const orgId = this.requireOrg(actor);
    const serials = this.buildSerials(input);
    const source: AssetSource =
      input.source && (ASSET_SOURCES as readonly string[]).includes(input.source)
        ? input.source
        : 'manual';

    const existing = await this.serialRepo
      .createQueryBuilder('serial')
      .where('serial.organization_id = :orgId', { orgId })
      .andWhere('serial.serial_number IN (:...serials)', { serials })
      .getMany();
    if (existing.length) {
      throw new ConflictException(
        `Serial numbers already registered: ${existing
          .map((s) => s.serial_number)
          .join(', ')}`,
      );
    }

    const created = serials.map((serial) =>
      this.serialRepo.create({
        organization_id: orgId,
        serial_number: serial,
        sku: String(input.sku ?? '').trim().slice(0, 120),
        item_name: String(input.item_name ?? '').trim().slice(0, 300),
        product_id: input.product_id ?? null,
        warehouse_id: input.warehouse_id ?? null,
        warehouse_name: String(input.warehouse_name ?? '').slice(0, 200),
        production_order_id: input.production_order_id ?? null,
        production_order_number: String(
          input.production_order_number ?? '',
        ).slice(0, 80),
        source,
        status: 'in_stock',
        current_holder: String(input.current_holder ?? 'Warehouse stock').slice(
          0,
          300,
        ),
        customer_name: String(input.customer_name ?? '').slice(0, 200),
        customer_reference: String(input.customer_reference ?? '').slice(0, 120),
        manufactured_date: input.manufactured_date ?? null,
        warranty_expiry: this.warrantyExpiry(
          input.manufactured_date,
          input.warranty_months,
        ),
        notes: String(input.notes ?? '').slice(0, 2000),
      }),
    );

    const saved = await this.serialRepo.save(created);
    await this.eventRepo.save(
      saved.map((serial) => ({
        organization_id: orgId,
        serial_id: serial.id,
        kind: 'registered',
        message: `Serial ${serial.serial_number} registered (${source})`,
        from_status: '',
        to_status: 'in_stock',
        actor_id: actor.id,
        actor_name: this.actorName(actor),
        metadata: {
          sku: serial.sku,
          production_order_id: serial.production_order_id,
          warranty_expiry: serial.warranty_expiry,
        },
      })),
    );
    this.logger.log(
      `Registered ${saved.length} serial units for org ${orgId} (sku=${String(
        input.sku ?? '',
      )})`,
    );
    return saved;
  }

  async list(
    actor: AssetActor,
    query: {
      status?: string;
      sku?: string;
      production_order_id?: string;
      q?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ serials: AssetSerial[]; total: number; page: number; limit: number }> {
    const orgId = this.requireOrg(actor);
    const page = Math.max(1, Math.trunc(Number(query.page ?? 1)));
    const limit = Math.min(Math.max(1, Math.trunc(Number(query.limit ?? 50))), 200);

    const qb = this.serialRepo
      .createQueryBuilder('serial')
      .where('serial.organization_id = :orgId', { orgId });
    if (
      query.status &&
      (Object.keys(ASSET_STATUS_TRANSITIONS) as string[]).includes(query.status)
    ) {
      qb.andWhere('serial.status = :status', { status: query.status });
    }
    if (query.sku) {
      qb.andWhere('serial.sku ILIKE :sku', { sku: `%${query.sku}%` });
    }
    if (query.production_order_id) {
      qb.andWhere('serial.production_order_id = :mo', {
        mo: query.production_order_id,
      });
    }
    if (query.q) {
      qb.andWhere(
        '(serial.serial_number ILIKE :q OR serial.item_name ILIKE :q OR serial.current_holder ILIKE :q)',
        { q: `%${query.q}%` },
      );
    }
    qb.orderBy('serial.created_at', 'DESC');
    const [serials, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { serials, total, page, limit };
  }

  async findOne(actor: AssetActor, id: string): Promise<AssetSerial> {
    const orgId = this.requireOrg(actor);
    const serial = await this.serialRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!serial) throw new BadRequestException('Serial unit not found');
    return serial;
  }

  async events(actor: AssetActor, id: string): Promise<AssetSerialEvent[]> {
    const orgId = this.requireOrg(actor);
    return this.eventRepo.find({
      where: { organization_id: orgId, serial_id: id },
      order: { created_at: 'DESC' },
      take: 200,
    });
  }

  async transition(
    actor: AssetActor,
    id: string,
    toStatus: string,
    detail: {
      holder?: string;
      customer_name?: string;
      customer_reference?: string;
      warehouse_id?: string;
      scrap_reason?: string;
      notes?: string;
    } = {},
  ): Promise<AssetSerial> {
    const orgId = this.requireOrg(actor);
    const serial = await this.findOne(actor, id);
    if (
      !(ASSET_STATUS_TRANSITIONS[serial.status] as readonly string[]).includes(
        toStatus,
      )
    ) {
      throw new ConflictException(
        `A serial in ${serial.status} cannot move to ${toStatus}`,
      );
    }

    const patch: Partial<AssetSerial> = { status: toStatus as AssetStatus };
    if (detail.holder !== undefined) patch.current_holder = detail.holder;
    if (detail.customer_name !== undefined) {
      patch.customer_name = detail.customer_name;
    }
    if (detail.customer_reference !== undefined) {
      patch.customer_reference = detail.customer_reference;
    }
    if (detail.warehouse_id !== undefined) {
      patch.warehouse_id = detail.warehouse_id || null;
    }
    if (detail.notes !== undefined) patch.notes = detail.notes;
    if (toStatus === 'scrapped') {
      patch.scrapped_at = new Date().toISOString().slice(0, 10);
      patch.scrap_reason = String(detail.scrap_reason ?? '').slice(0, 300);
    }

    const updated = await this.serialRepo.save({
      ...serial,
      ...patch,
    });
    await this.eventRepo.save({
      organization_id: orgId,
      serial_id: id,
      kind: toStatus === 'scrapped' ? 'scrapped' : 'status',
      message: `Status ${serial.status} → ${toStatus}`,
      from_status: serial.status,
      to_status: toStatus,
      actor_id: actor.id,
      actor_name: this.actorName(actor),
      metadata: detail as Record<string, unknown>,
    });
    return updated;
  }

  async summary(actor: AssetActor) {
    const orgId = this.requireOrg(actor);
    const serials = await this.serialRepo.find({
      where: { organization_id: orgId },
    });
    const byStatus: Record<string, number> = {};
    for (const s of serials) {
      byStatus[s.status] = (byStatus[s.status] || 0) + 1;
    }
    const today = new Date().toISOString().slice(0, 10);
    const warrantyExpiringSoon = serials.filter(
      (s) =>
        s.warranty_expiry &&
        s.warranty_expiry >= today &&
        s.warranty_expiry <=
          new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10),
    ).length;
    const inService = (byStatus.in_service || 0) + (byStatus.allocated || 0);
    const scrapRate = serials.length
      ? Number((((byStatus.scrapped || 0) / serials.length) * 100).toFixed(2))
      : 0;

    return {
      total: serials.length,
      in_stock: byStatus.in_stock || 0,
      allocated: byStatus.allocated || 0,
      in_service: inService,
      scrapped: byStatus.scrapped || 0,
      warranty_expiring_60d: warrantyExpiringSoon,
      scrap_rate_pct: scrapRate,
      by_sku: Object.entries(
        serials.reduce<Record<string, number>>((acc, s) => {
          const key = s.sku || 'Unspecified SKU';
          acc[key] = (acc[key] || 0) + 1;
          return acc;
        }, {}),
      )
        .map(([sku, count]) => ({ sku, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 20),
    };
  }
}