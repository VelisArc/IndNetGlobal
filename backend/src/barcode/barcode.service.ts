import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  BarcodeLabel,
  BarcodeEntityType,
  BarcodeSymbology,
} from './entities/barcode-label.entity';
import {
  buildEan13,
  buildLabelCode,
  buildScanPayload,
  code128Checksum,
  parseScanPayload,
} from './barcode-math.util';
import { parsePagination, requireString } from '../utils/validation.util';

export interface BarcodeActor {
  id: string;
  organization_id: string;
}

export interface GenerateLabelInput {
  entity_type: string;
  entity_id: string;
  symbology?: string;
  label_text?: string;
  copies?: number;
  ean_base?: string;
}

const SYMBOLOGIES: BarcodeSymbology[] = ['code128', 'ean13', 'qr', 'code39'];
const ENTITY_TYPES: BarcodeEntityType[] = [
  'product',
  'variant',
  'inventory_item',
  'lot',
  'serial',
  'purchase_order',
  'sales_order',
  'shipment',
  'requisition',
];

@Injectable()
export class BarcodeService {
  constructor(
    @InjectRepository(BarcodeLabel)
    private readonly repo: Repository<BarcodeLabel>,
    private readonly audit: AuditService,
  ) {}

  private clean(input: GenerateLabelInput) {
    const entityType = String(input?.entity_type || '');
    const entityId = String(input?.entity_id || '');
    if (!ENTITY_TYPES.includes(entityType as BarcodeEntityType)) {
      throw new BadRequestException(
        `entity_type must be one of: ${ENTITY_TYPES.join(', ')}`,
      );
    }
    if (!entityId.trim()) throw new BadRequestException('entity_id is required');
    const symbology = (input.symbology || 'code128') as string;
    if (!SYMBOLOGIES.includes(symbology as BarcodeSymbology)) {
      throw new BadRequestException(`symbology must be one of: ${SYMBOLOGIES.join(', ')}`);
    }
    const copies = Number(input.copies ?? 1);
    if (!Number.isInteger(copies) || copies < 1 || copies > 1000) {
      throw new BadRequestException('copies must be an integer between 1 and 1000');
    }
    if (symbology === 'ean13') {
      const ean = buildEan13(input.ean_base || '');
      if (!ean) {
        throw new BadRequestException('ean13 requires ean_base: exactly 12 numeric digits');
      }
    }
    return {
      entityType,
      entity_id: entityId.slice(0, 100),
      symbology: symbology as BarcodeSymbology,
      copies,
      label_text: input.label_text ? String(input.label_text).slice(0, 300) : null,
      eanBase: input.ean_base,
    };
  }

  /** Idempotent: a repeated request for the same entity returns the existing label. */
  async generate(actor: BarcodeActor, input: GenerateLabelInput) {
    const clean = this.clean(input);
    const code = buildLabelCode(clean.entityType, clean.entity_id);
    const existing = await this.repo.findOne({
      where: { organization_id: actor.organization_id, code },
    });
    if (existing) return { label: existing, reused: true };

    const payload =
      clean.symbology === 'ean13'
        ? buildEan13(clean.eanBase!)!
        : buildScanPayload({
            organization_id: actor.organization_id,
            entity_type: clean.entityType,
            entity_id: clean.entity_id,
          });

    const label = await this.repo.save(
      this.repo.create({
        organization_id: actor.organization_id,
        code,
        symbology: clean.symbology,
        payload,
        entity_type: clean.entityType as BarcodeEntityType,
        entity_id: clean.entity_id,
        label_text: clean.label_text,
        copies: clean.copies,
        printed_count: 0,
        created_by: actor.id,
      }),
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'barcode.generated',
      resource_type: 'barcode_label',
      resource_id: label.id,
      metadata: { code, symbology: label.symbology, entity_type: label.entity_type },
    });
    return { label, reused: false };
  }

  async bulkGenerate(actor: BarcodeActor, inputs: GenerateLabelInput[]) {
    if (!Array.isArray(inputs) || inputs.length === 0) {
      throw new BadRequestException('labels must be a non-empty array');
    }
    if (inputs.length > 500) throw new BadRequestException('Maximum 500 labels per batch');
    const results = [];
    for (const input of inputs) results.push(await this.generate(actor, input));
    return {
      created: results.filter((r) => !r.reused).length,
      reused: results.filter((r) => r.reused).length,
      labels: results.map((r) => r.label),
    };
  }

  /**
   * Decode and verify a scanned string. Cross-tenant payloads are rejected,
   * and unknown-but-valid payloads are reported honestly instead of creating
   * a label implicitly.
   */
  async scan(actor: BarcodeActor, raw: string) {
    const text = requireString(raw, 'payload', { required: true, min: 1, max: 2000 })!;
    const decoded = parseScanPayload(text);
    if (!decoded.valid) {
      throw new BadRequestException(`Invalid barcode payload: ${decoded.reason}`);
    }
    if (decoded.organization_id !== actor.organization_id) {
      throw new ForbiddenException('Barcode belongs to another organization');
    }
    const label = await this.repo.findOne({
      where: {
        organization_id: actor.organization_id,
        entity_type: decoded.entity_type as BarcodeEntityType,
        entity_id: decoded.entity_id,
      },
      order: { created_at: 'DESC' },
    });
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'barcode.scanned',
      resource_type: 'barcode_label',
      resource_id: label?.id || decoded.entity_id,
      metadata: { entity_type: decoded.entity_type, known: !!label },
    });
    return {
      ...decoded,
      known: !!label,
      label: label || null,
    };
  }

  async print(actor: BarcodeActor, id: string, copies?: number) {
    const label = await this.get(actor.organization_id, id);
    const count = copies === undefined ? label.copies : Number(copies);
    if (!Number.isInteger(count) || count < 1 || count > 1000) {
      throw new BadRequestException('copies must be an integer between 1 and 1000');
    }
    label.printed_count = Number(label.printed_count) + count;
    const saved = await this.repo.save(label);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'barcode.printed',
      resource_type: 'barcode_label',
      resource_id: id,
      metadata: { copies: count, printed_count: saved.printed_count },
    });
    return saved;
  }

  async get(organizationId: string, id: string) {
    const label = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!label) throw new NotFoundException('Barcode label not found');
    return label;
  }

  async list(
    organizationId: string,
    filters: {
      entity_type?: string;
      symbology?: string;
      q?: string;
      page?: unknown;
      limit?: unknown;
    } = {},
  ) {
    const window = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 20, maxLimit: 100 },
    );
    const qb = this.repo
      .createQueryBuilder('label')
      .where('label.organization_id = :org', { org: organizationId });
    if (filters.entity_type)
      qb.andWhere('label.entity_type = :type', { type: filters.entity_type });
    if (filters.symbology)
      qb.andWhere('label.symbology = :symbology', { symbology: filters.symbology });
    if (filters.q)
      qb.andWhere('(label.code ILIKE :q OR label.entity_id ILIKE :q OR label.label_text ILIKE :q)', {
        q: `%${String(filters.q).slice(0, 100)}%`,
      });
    qb.orderBy('label.created_at', 'DESC').skip(window.skip).take(window.take);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page: window.page, limit: window.limit };
  }

  async summary(organizationId: string) {
    const rows = await this.repo.find({ where: { organization_id: organizationId } });
    const bySymbology: Record<string, number> = {};
    const byEntityType: Record<string, number> = {};
    let printed = 0;
    for (const row of rows) {
      bySymbology[row.symbology] = (bySymbology[row.symbology] || 0) + 1;
      byEntityType[row.entity_type] = (byEntityType[row.entity_type] || 0) + 1;
      printed += Number(row.printed_count) || 0;
    }
    return { count: rows.length, by_symbology: bySymbology, by_entity_type: byEntityType, total_printed: printed };
  }

  async remove(actor: BarcodeActor, id: string) {
    const label = await this.get(actor.organization_id, id);
    await this.repo.remove(label);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'barcode.deleted',
      resource_type: 'barcode_label',
      resource_id: id,
    });
    return { deleted: true, id };
  }

  /** Checksum helper exposed for printer integrations. */
  checksum(symbology: string, value: string) {
    if (symbology === 'code128' || symbology === 'code39') {
      return { checksum: code128Checksum(value), symbology };
    }
    throw new BadRequestException('Checksum helper supports code128/code39 only');
  }
}
