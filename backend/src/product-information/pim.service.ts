import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalUuid,
  parseBoundedInt,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  ATTRIBUTE_DATA_TYPES,
  AttributeDataType,
  ATTRIBUTE_STATUSES,
  AttributeStatus,
  PIM_CHANNEL_STATUSES,
  PIM_CHANNEL_TYPES,
  PIM_PRODUCT_STATUSES,
  PIM_TRANSITIONS,
  PimAttributeDefinition,
  PimChangeLog,
  PimChannel,
  PimChannelStatus,
  PimChannelType,
  PimProductRecord,
  PimProductStatus,
  PimSyndicationRun,
  PimTranslation,
} from './entities';
import {
  buildVariantMatrix,
  completenessScore,
  diffRecords,
  mapChannelPayload,
  validateAttributes,
} from './pim-math.util';

const CURRENCY_RE = /^[A-Z]{3}$/;
const LOCALE_RE = /^[a-z]{2}(-[A-Z]{2})?$/;
const MAX_ROWS = 500;
const MIN_APPROVAL_SCORE = 80;

export interface PimActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/** Governed product master data with validation, localisation and channel payload generation. */
@Injectable()
export class PimService {
  private readonly logger = new Logger(PimService.name);

  constructor(
    @InjectRepository(PimAttributeDefinition)
    private readonly attributes: Repository<PimAttributeDefinition>,
    @InjectRepository(PimProductRecord)
    private readonly products: Repository<PimProductRecord>,
    @InjectRepository(PimChannel)
    private readonly channels: Repository<PimChannel>,
    @InjectRepository(PimTranslation)
    private readonly translations: Repository<PimTranslation>,
    @InjectRepository(PimSyndicationRun)
    private readonly runs: Repository<PimSyndicationRun>,
    @InjectRepository(PimChangeLog)
    private readonly changes: Repository<PimChangeLog>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async emit(org: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`PIM event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async log(
    actor: PimActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`PIM audit ${action} failed: ${String(error)}`);
    }
  }

  private async nextNumber(repo: Repository<any>, org: string, field: string, prefix: string) {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :org', { org })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private parseJsonArray(value: unknown, field: string): string[] {
    if (value === undefined || value === null || value === '') return [];
    if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed.map((item) => String(item).trim()).filter(Boolean);
      } catch {
        throw new BadRequestException(`${field} must be an array`);
      }
    }
    throw new BadRequestException(`${field} must be an array`);
  }

  private parseJsonObject(value: unknown, field: string): Record<string, unknown> {
    if (value === undefined || value === null || value === '') return {};
    if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      } catch {
        throw new BadRequestException(`${field} must be an object`);
      }
    }
    throw new BadRequestException(`${field} must be an object`);
  }

  private async getProductOrFail(org: string, id: string): Promise<PimProductRecord> {
    requireUuid(id, 'product_id');
    const product = await this.products.findOne({ where: { id, organization_id: org } });
    if (!product) throw new NotFoundException('PIM product record not found');
    return product;
  }

  private async recomputeQuality(
    org: string,
    product: PimProductRecord,
  ): Promise<PimProductRecord> {
    const rules = await this.attributes.find({
      where: { organization_id: org, status: 'active' },
      order: { code: 'ASC' },
      take: MAX_ROWS,
    });
    const locales = await this.translations.find({
      where: { organization_id: org, product_id: product.id },
      select: { locale: true },
      take: MAX_ROWS,
    });
    const result = completenessScore({
      rules,
      attributes: product.attributes || {},
      title: product.title,
      description: product.description,
      brand: product.brand,
      category_code: product.category_code,
      media_count: Number(product.media_count),
      translation_locales: locales.map((locale) => locale.locale),
    });
    product.completeness_score = result.score;
    product.quality_grade = result.grade;
    return product;
  }

  // ---------- attribute definitions ----------

  async listAttributes(org: string): Promise<PimAttributeDefinition[]> {
    return this.attributes
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org })
      .orderBy('a.code', 'ASC')
      .take(MAX_ROWS)
      .getMany();
  }

  async createAttribute(
    actor: PimActor,
    body: LooseBody,
  ): Promise<PimAttributeDefinition> {
    requireFields(body, ['code', 'name'], 'attribute');
    const code = requireString(body.code, 'code', { required: true, min: 1, max: 80 }) as string;
    if (!/^[a-z][a-z0-9_]*$/.test(code)) {
      throw new BadRequestException('code must be lower-case snake_case');
    }
    const definition = this.attributes.create({
      organization_id: actor.organization_id,
      code,
      name: requireString(body.name, 'name', { required: true, min: 1, max: 200 }) as string,
      data_type: body.data_type
        ? requireEnum(body.data_type, 'data_type', ATTRIBUTE_DATA_TYPES)
        : 'text',
      required: body.required === true,
      unit: requireString(body.unit, 'unit', { max: 30 }) || '',
      allowed_values: this.parseJsonArray(body.allowed_values, 'allowed_values'),
      validation_regex: requireString(body.validation_regex, 'validation_regex', { max: 240 }) || '',
      min_value: requireNumber(body.min_value, 'min_value'),
      max_value: requireNumber(body.max_value, 'max_value'),
      status: 'draft',
    });
    const saved = await this.attributes.save(definition);
    await this.log(actor, 'pim.attribute.created', 'pim_attribute', saved.id, { code });
    return saved;
  }

  async setAttributeStatus(
    actor: PimActor,
    id: string,
    status: AttributeStatus,
  ): Promise<PimAttributeDefinition> {
    requireUuid(id, 'id');
    const definition = await this.attributes.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!definition) throw new NotFoundException('PIM attribute definition not found');
    const next = requireEnum(status, 'status', ATTRIBUTE_STATUSES);
    if (next === definition.status) throw new ConflictException(`Attribute is already ${next}`);
    definition.status = next;
    const saved = await this.attributes.save(definition);
    await this.log(actor, 'pim.attribute.status_changed', 'pim_attribute', saved.id, {
      to: next,
    });
    return saved;
  }

  // ---------- product records ----------

  async listProducts(org: string, status?: PimProductStatus): Promise<PimProductRecord[]> {
    const qb = this.products
      .createQueryBuilder('p')
      .where('p.organization_id = :org', { org })
      .orderBy('p.created_at', 'DESC')
      .take(MAX_ROWS);
    if (status) qb.andWhere('p.status = :status', { status });
    return qb.getMany();
  }

  async getProduct(org: string, id: string): Promise<PimProductRecord> {
    return this.getProductOrFail(org, id);
  }

  async createProduct(actor: PimActor, body: LooseBody): Promise<PimProductRecord> {
    requireFields(body, ['sku', 'title'], 'product');
    const currency = String(body.currency || 'INR').toUpperCase();
    if (!CURRENCY_RE.test(currency)) {
      throw new BadRequestException('currency must be a 3-letter ISO code');
    }
    const product = this.products.create({
      organization_id: actor.organization_id,
      sku: requireString(body.sku, 'sku', { required: true, min: 1, max: 120 }) as string,
      title: requireString(body.title, 'title', { required: true, min: 2, max: 300 }) as string,
      description: requireString(body.description, 'description', { max: 20000 }) || '',
      brand: requireString(body.brand, 'brand', { max: 160 }) || '',
      category_code: requireString(body.category_code, 'category_code', { max: 120 }) || '',
      status: 'draft',
      attributes: this.parseJsonObject(body.attributes, 'attributes'),
      variants: [],
      currency,
      base_price: requireNumber(body.base_price, 'base_price', { min: 0 }) || 0,
      media_count: parseBoundedInt(body.media_count, 0, 0, 10000),
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
    });
    const saved = await this.products.save(product);
    await this.recomputeQuality(actor.organization_id, saved);
    await this.products.save(saved);
    await this.log(actor, 'pim.product.created', 'pim_product', saved.id, { sku: saved.sku });
    await this.emit(actor.organization_id, 'pim.product.created', {
      product_id: saved.id,
      sku: saved.sku,
    });
    return saved;
  }

  async updateProduct(
    actor: PimActor,
    id: string,
    body: LooseBody,
  ): Promise<PimProductRecord> {
    const product = await this.getProductOrFail(actor.organization_id, id);
    if (product.status === 'archived') {
      throw new ConflictException('An archived PIM product cannot be edited');
    }
    const before: Record<string, unknown> = {
      title: product.title,
      description: product.description,
      brand: product.brand,
      category_code: product.category_code,
      base_price: product.base_price,
      media_count: product.media_count,
      attributes: product.attributes,
      notes: product.notes,
    };
    const changes = pickDefined<PimProductRecord>(body, [
      'title',
      'description',
      'brand',
      'category_code',
      'notes',
    ]);
    if (changes.title !== undefined) {
      changes.title = requireString(changes.title, 'title', { min: 2, max: 300 }) as string;
    }
    Object.assign(product, changes);
    if (body.base_price !== undefined) {
      product.base_price = requireNumber(body.base_price, 'base_price', { min: 0 }) as number;
    }
    if (body.media_count !== undefined) {
      product.media_count = parseBoundedInt(body.media_count, 0, 0, 10000);
    }
    if (body.attributes !== undefined) {
      product.attributes = this.parseJsonObject(body.attributes, 'attributes');
    }
    if (body.currency !== undefined) {
      const currency = String(body.currency).toUpperCase();
      if (!CURRENCY_RE.test(currency)) throw new BadRequestException('currency must be a 3-letter ISO code');
      product.currency = currency;
    }

    const updated: Record<string, unknown> = {
      title: product.title,
      description: product.description,
      brand: product.brand,
      category_code: product.category_code,
      base_price: product.base_price,
      media_count: product.media_count,
      attributes: product.attributes,
      notes: product.notes,
    };
    const diffs = diffRecords(before, updated, Object.keys(before));
    const saved = await this.dataSource.transaction(async (manager) => {
      await this.recomputeQuality(actor.organization_id, product);
      const persisted = await manager.getRepository(PimProductRecord).save(product);
      const changeRepo = manager.getRepository(PimChangeLog);
      for (const diff of diffs) {
        await changeRepo.save(
          changeRepo.create({
            organization_id: actor.organization_id,
            product_id: persisted.id,
            action: 'product.updated',
            field: diff.field,
            old_value: diff.before === undefined ? null : JSON.stringify(diff.before),
            new_value: diff.after === undefined ? null : JSON.stringify(diff.after),
            actor_user_id: actor.id,
          }),
        );
      }
      return persisted;
    });
    await this.log(actor, 'pim.product.updated', 'pim_product', saved.id, {
      fields: diffs.map((diff) => diff.field),
      score: Number(saved.completeness_score),
    });
    return saved;
  }

  async transitionProduct(
    actor: PimActor,
    id: string,
    status: PimProductStatus,
  ): Promise<PimProductRecord> {
    const product = await this.getProductOrFail(actor.organization_id, id);
    const next = requireEnum(status, 'status', PIM_PRODUCT_STATUSES);
    if (!PIM_TRANSITIONS[product.status].includes(next)) {
      throw new ConflictException(`Cannot change PIM product from ${product.status} to ${next}`);
    }
    if (next === 'approved') {
      const [rules, locales] = await Promise.all([
        this.attributes.find({
          where: { organization_id: actor.organization_id, status: 'active' },
          take: MAX_ROWS,
        }),
        this.translations.find({
          where: { organization_id: actor.organization_id, product_id: product.id },
          select: { locale: true },
          take: MAX_ROWS,
        }),
      ]);
      const errors = validateAttributes(rules, product.attributes || {}).filter(
        (issue) => issue.severity === 'error',
      );
      if (errors.length) {
        throw new BadRequestException(
          `Cannot approve product with invalid attributes: ${errors.map((issue) => issue.code).join(', ')}`,
        );
      }
      if (Number(product.completeness_score) < MIN_APPROVAL_SCORE) {
        throw new BadRequestException(
          `Completeness ${product.completeness_score}% is below the ${MIN_APPROVAL_SCORE}% approval gate`,
        );
      }
      if (!locales.some((entry) => entry.locale === 'en')) {
        throw new BadRequestException('An approved English translation is required');
      }
      product.approved_by = actor.id;
      product.approved_at = new Date();
    }
    if (next === 'published') product.published_at = new Date();
    const previous = product.status;
    product.status = next;
    const saved = await this.products.save(product);
    await this.log(actor, 'pim.product.status_changed', 'pim_product', saved.id, {
      from: previous,
      to: next,
      score: Number(saved.completeness_score),
    });
    await this.emit(actor.organization_id, 'pim.product.status_changed', {
      product_id: saved.id,
      status: next,
    });
    return saved;
  }

  async generateVariants(
    actor: PimActor,
    id: string,
    body: LooseBody,
  ): Promise<PimProductRecord> {
    const product = await this.getProductOrFail(actor.organization_id, id);
    if (product.status === 'archived') throw new ConflictException('Archived products cannot gain variants');
    const options = (this.parseJsonArray(body.options, 'options') as unknown[]).map((item) => {
      const record = this.parseJsonObject(item, 'options[]');
      return {
        name: String(record.name || ''),
        values: this.parseJsonArray(record.values, 'options[].values'),
      };
    });
    if (options.length === 0) throw new BadRequestException('At least one variant option is required');
    const cap = parseBoundedInt(body.cap, 500, 1, 5000);
    const result = buildVariantMatrix(options, product.sku, cap);
    if (result.variants.length === 0) throw new BadRequestException('No valid variant combinations were produced');
    product.variants = result.variants;
    const saved = await this.products.save(product);
    await this.log(actor, 'pim.product.variants_generated', 'pim_product', saved.id, {
      variants: result.variants.length,
      total: result.total,
      truncated: result.truncated,
    });
    return saved;
  }

  // ---------- translations ----------

  async upsertTranslation(
    actor: PimActor,
    productId: string,
    body: LooseBody,
  ): Promise<PimTranslation> {
    await this.getProductOrFail(actor.organization_id, productId);
    requireFields(body, ['locale', 'title'], 'translation');
    const locale = requireString(body.locale, 'locale', { required: true, max: 10 }) as string;
    if (!LOCALE_RE.test(locale)) {
      throw new BadRequestException('locale must look like en or en-IN');
    }
    const existing = await this.translations.findOne({
      where: {
        organization_id: actor.organization_id,
        product_id: productId,
        locale,
      },
    });
    const translation =
      existing ||
      this.translations.create({
        organization_id: actor.organization_id,
        product_id: productId,
        locale,
      });
    translation.title = requireString(body.title, 'title', { required: true, min: 1, max: 300 }) as string;
    translation.description = requireString(body.description, 'description', { max: 20000 }) || '';
    translation.status = body.status
      ? requireEnum(body.status, 'status', ['draft', 'approved'] as const)
      : 'draft';
    const saved = await this.translations.save(translation);
    const product = await this.getProductOrFail(actor.organization_id, productId);
    await this.recomputeQuality(actor.organization_id, product);
    await this.products.save(product);
    await this.log(actor, 'pim.translation.upserted', 'pim_translation', saved.id, {
      product_id: productId,
      locale,
    });
    return saved;
  }

  async listTranslations(org: string, productId?: string): Promise<PimTranslation[]> {
    if (productId) optionalUuid(productId, 'product_id');
    const qb = this.translations
      .createQueryBuilder('t')
      .where('t.organization_id = :org', { org })
      .orderBy('t.locale', 'ASC')
      .take(MAX_ROWS);
    if (productId) qb.andWhere('t.product_id = :productId', { productId });
    return qb.getMany();
  }

  // ---------- channels & syndication ----------

  async listChannels(org: string): Promise<PimChannel[]> {
    return this.channels
      .createQueryBuilder('c')
      .where('c.organization_id = :org', { org })
      .orderBy('c.created_at', 'DESC')
      .take(MAX_ROWS)
      .getMany();
  }

  async createChannel(actor: PimActor, body: LooseBody): Promise<PimChannel> {
    requireFields(body, ['code', 'name'], 'channel');
    const channel = this.channels.create({
      organization_id: actor.organization_id,
      code: requireString(body.code, 'code', { required: true, min: 1, max: 80 }) as string,
      name: requireString(body.name, 'name', { required: true, min: 1, max: 200 }) as string,
      channel_type: body.channel_type
        ? requireEnum(body.channel_type, 'channel_type', PIM_CHANNEL_TYPES)
        : 'marketplace',
      field_mapping: this.parseJsonObject(body.field_mapping, 'field_mapping') as Record<string, string>,
      required_attributes: this.parseJsonArray(body.required_attributes, 'required_attributes'),
      locale: requireString(body.locale, 'locale', { max: 10 }) || 'en',
      status: 'draft',
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
    });
    const saved = await this.channels.save(channel);
    await this.log(actor, 'pim.channel.created', 'pim_channel', saved.id, { code: saved.code });
    return saved;
  }

  async setChannelStatus(
    actor: PimActor,
    id: string,
    status: PimChannelStatus,
  ): Promise<PimChannel> {
    requireUuid(id, 'id');
    const channel = await this.channels.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!channel) throw new NotFoundException('PIM channel not found');
    channel.status = requireEnum(status, 'status', PIM_CHANNEL_STATUSES);
    const saved = await this.channels.save(channel);
    await this.log(actor, 'pim.channel.status_changed', 'pim_channel', saved.id, { to: saved.status });
    return saved;
  }

  /**
   * Generate and persist channel payloads for approved/published products.
   * This is deliberately an export engine, not an external HTTP publisher: no
   * network send is claimed, and validation failures are recorded per product.
   */
  async syndicate(
    actor: PimActor,
    channelId: string,
    productIds?: string[],
  ): Promise<PimSyndicationRun> {
    requireUuid(channelId, 'channel_id');
    const channel = await this.channels.findOne({
      where: { id: channelId, organization_id: actor.organization_id },
    });
    if (!channel) throw new NotFoundException('PIM channel not found');
    if (channel.status !== 'active') throw new ConflictException('Only active channels can be syndicated');
    const requested = this.parseJsonArray(productIds, 'product_ids');
    const qb = this.products
      .createQueryBuilder('p')
      .where('p.organization_id = :org', { org: actor.organization_id })
      .andWhere('p.status IN (:...statuses)', { statuses: ['approved', 'published'] })
      .orderBy('p.sku', 'ASC')
      .take(MAX_ROWS);
    if (requested.length) {
      requested.forEach((id) => requireUuid(id, 'product_ids[]'));
      qb.andWhere('p.id IN (:...ids)', { ids: requested });
    }
    const products = await qb.getMany();
    if (products.length === 0) {
      throw new BadRequestException('No approved or published products are available for syndication');
    }
    const payloads: Array<Record<string, unknown>> = [];
    const errors: Array<Record<string, unknown>> = [];
    for (const product of products) {
      const translation = await this.translations.findOne({
        where: {
          organization_id: actor.organization_id,
          product_id: product.id,
          locale: channel.locale,
        },
      });
      const mapped = mapChannelPayload({
        record: {
          sku: product.sku,
          title: product.title,
          description: product.description,
          brand: product.brand,
          status: product.status,
          base_price: product.base_price,
          currency: product.currency,
        },
        attributes: product.attributes || {},
        translation: translation ? ({ ...translation } as Record<string, unknown>) : null,
        fieldMapping: channel.field_mapping || {},
        requiredAttributes: channel.required_attributes || [],
        locale: channel.locale,
      });
      if (mapped.ready) {
        payloads.push({ sku: product.sku, product_id: product.id, payload: mapped.payload });
      } else {
        errors.push({ sku: product.sku, product_id: product.id, missing: mapped.missing });
      }
    }
    const run = await this.dataSource.transaction(async (manager) => {
      const runRepo = manager.getRepository(PimSyndicationRun);
      const entity = runRepo.create({
        organization_id: actor.organization_id,
        run_number: await this.nextNumber(
          runRepo,
          actor.organization_id,
          'run_number',
          'PIMS',
        ),
        channel_id: channel.id,
        product_count: products.length,
        succeeded_count: payloads.length,
        failed_count: errors.length,
        status: payloads.length === 0 ? 'failed' : 'completed',
        errors,
        payloads,
        created_by: actor.id,
        finished_at: new Date(),
      });
      return runRepo.save(entity);
    });
    await this.log(actor, 'pim.syndication.run', 'pim_syndication_run', run.id, {
      channel_id: channel.id,
      succeeded: payloads.length,
      failed: errors.length,
    });
    await this.emit(actor.organization_id, 'pim.syndication.run', {
      run_id: run.id,
      channel_id: channel.id,
      succeeded: payloads.length,
    });
    return run;
  }

  async listRuns(org: string, channelId?: string): Promise<PimSyndicationRun[]> {
    if (channelId) optionalUuid(channelId, 'channel_id');
    const qb = this.runs
      .createQueryBuilder('r')
      .where('r.organization_id = :org', { org })
      .orderBy('r.created_at', 'DESC')
      .take(MAX_ROWS);
    if (channelId) qb.andWhere('r.channel_id = :channelId', { channelId });
    return qb.getMany();
  }

  async changeLogs(org: string, productId?: string): Promise<PimChangeLog[]> {
    if (productId) optionalUuid(productId, 'product_id');
    const qb = this.changes
      .createQueryBuilder('c')
      .where('c.organization_id = :org', { org })
      .orderBy('c.created_at', 'DESC')
      .take(MAX_ROWS);
    if (productId) qb.andWhere('c.product_id = :productId', { productId });
    return qb.getMany();
  }

  async validation(org: string, productId: string) {
    const product = await this.getProductOrFail(org, productId);
    const rules = await this.attributes.find({
      where: { organization_id: org, status: 'active' },
      order: { code: 'ASC' },
      take: MAX_ROWS,
    });
    return {
      product_id: product.id,
      completeness_score: Number(product.completeness_score),
      quality_grade: product.quality_grade,
      issues: validateAttributes(rules, product.attributes || {}),
    };
  }

  async summary(org: string): Promise<Record<string, number>> {
    const [attributes, products, channels, runs, approved, published, changes] = await Promise.all([
      this.attributes.count({ where: { organization_id: org } }),
      this.products.count({ where: { organization_id: org } }),
      this.channels.count({ where: { organization_id: org } }),
      this.runs.count({ where: { organization_id: org } }),
      this.products.count({ where: { organization_id: org, status: 'approved' } }),
      this.products.count({ where: { organization_id: org, status: 'published' } }),
      this.changes.count({ where: { organization_id: org } }),
    ]);
    return {
      attributes,
      products,
      channels,
      runs,
      approved_products: approved,
      published_products: published,
      logged_changes: changes,
    };
  }
}
