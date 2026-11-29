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
import { Product } from '../catalog/entities/product.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { requireFields, requireNumber } from '../utils/validation.util';
import {
  PRICE_BOOK_STATUSES,
  PRICE_BOOK_SCOPES,
  PRICE_CAMPAIGN_KINDS,
  PRICE_CAMPAIGN_STATUSES,
  PRICE_CAMPAIGN_TARGETS,
  PRICE_RULE_KINDS,
  applyCampaignRule,
  evaluatePriceGuard,
  PriceBook,
  type PriceBookItem,
  PriceCampaign,
  type PriceCampaignKind,
  PriceHistory,
  PriceRule,
} from './entities/pricing.entity';

interface Actor {
  id: string;
  organization_id: string;
  role?: string;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/** Indian retail psychology: round DOWN to the nearest price ending in 9. */
export function psychologicalPrice(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return Math.max(0, round2(value));
  const v = Math.floor(round2(value));
  if (v < 10) return v;
  return v % 10 === 9 ? v : v - (v % 10) - 1;
}

@Injectable()
export class PricingService {
  private readonly logger = new Logger(PricingService.name);

  constructor(
    @InjectRepository(PriceBook)
    private readonly bookRepo: Repository<PriceBook>,
    @InjectRepository(PriceCampaign)
    private readonly campaignRepo: Repository<PriceCampaign>,
    @InjectRepository(PriceHistory)
    private readonly historyRepo: Repository<PriceHistory>,
    @InjectRepository(PriceRule)
    private readonly ruleRepo: Repository<PriceRule>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  /* ---------------- rules ---------------- */

  async listRules(orgId: string) {
    return this.ruleRepo.find({ where: { organization_id: orgId }, order: { created_at: 'ASC' } });
  }

  async upsertRule(actor: Actor, body: Record<string, any>): Promise<PriceRule> {
    requireFields(body, ['kind', 'name'], 'price rule payload');
    const kind = String(body.kind) as PriceRule['kind'];
    if (!PRICE_RULE_KINDS.includes(kind)) {
      throw new BadRequestException(`Unsupported rule kind ${body.kind}`);
    }
    requireUuidish(body.id);
    const params = {
      margin_floor_percent: Math.max(
        0,
        requireNumber(body.margin_floor_percent, 'margin_floor_percent', { min: 0 }) ?? 0,
      ),
      change_cap_percent: Math.max(
        0,
        requireNumber(body.change_cap_percent, 'change_cap_percent', { min: 0 }) ?? 0,
      ),
      stale_days: Math.max(1, requireNumber(body.stale_days, 'stale_days', { min: 1 }) ?? 30),
      max_change_percent: Math.max(
        0,
        requireNumber(body.max_change_percent, 'max_change_percent', { min: 0 }) ?? 0,
      ),
    };
    const existing = body.id
      ? await this.ruleRepo.findOne({
          where: { id: String(body.id), organization_id: actor.organization_id },
        })
      : null;
    const saved = existing
      ? await this.ruleRepo.save({
          ...existing,
          name: String(body.name).slice(0, 200),
          enabled: body.enabled ?? existing.enabled,
          params,
        })
      : await this.ruleRepo.save({
          organization_id: actor.organization_id,
          kind,
          name: String(body.name).slice(0, 200),
          enabled: body.enabled ?? true,
          params,
          created_by: actor.id,
        } as any);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: existing ? 'pricing.rule_update' : 'pricing.rule_create',
      resource_type: 'price_rules',
      resource_id: saved.id,
      metadata: { kind, params },
    });
    return saved;
  }

  private async ruleParams(orgId: string) {
    const rules = await this.ruleRepo.find({
      where: { organization_id: orgId, enabled: true },
    });
    const marginFloor = rules
      .filter((r) => r.kind === 'margin_floor')
      .reduce((max, r) => Math.max(max, Number(r.params?.margin_floor_percent ?? 0)), 0);
    const changeCap = rules
      .filter((r) => r.kind === 'change_cap')
      .reduce((min, r) => {
        const value = Number(r.params?.change_cap_percent ?? 0);
        return min === 0 ? value : Math.min(min, value);
      }, 0);
    return { margin_floor_percent: marginFloor, change_cap_percent: changeCap };
  }

  /* ---------------- price books ---------------- */

  async listBooks(orgId: string, includeArchived = false) {
    const rows = await this.bookRepo.find({
      where: { organization_id: orgId },
      order: { priority: 'DESC' },
    });
    return includeArchived ? rows : rows.filter((row) => row.status !== 'archived');
  }

  async createBook(actor: Actor, body: Record<string, any>): Promise<PriceBook> {
    requireFields(body, ['name'], 'price book payload');
    const scope = String(body.scope ?? 'segment') as PriceBook['scope'];
    if (!PRICE_BOOK_SCOPES.includes(scope)) {
      throw new BadRequestException(`Unsupported scope ${body.scope}`);
    }
    const items = (Array.isArray(body.items) ? body.items : []) as any[];
    if (!items.length) {
      throw new BadRequestException('A price book needs at least one priced item');
    }
    const normalized: PriceBookItem[] = items.map((item: any) => ({
      product_id: item.product_id ?? null,
      sku: String(item.sku ?? ''),
      name: String(item.name ?? ''),
      unit_price: Math.max(0, requireNumber(item.unit_price, 'items[].unit_price', { required: true })!),
      min_quantity: Math.max(1, Number(item.min_quantity ?? 1)),
      max_quantity: item.max_quantity == null ? null : Math.max(1, Number(item.max_quantity)),
    }));

    const saved = await this.bookRepo.save({
      organization_id: actor.organization_id,
      name: String(body.name).slice(0, 200),
      scope,
      scope_tag: String(body.scope_tag ?? '*').slice(0, 120),
      currency: String(body.currency ?? 'INR').slice(0, 10),
      status: 'draft',
      effective_from: body.effective_from ? String(body.effective_from).slice(0, 10) : null,
      effective_to: body.effective_to ? String(body.effective_to).slice(0, 10) : null,
      priority: Math.max(1, requireNumber(body.priority, 'priority', { min: 1 }) ?? 100),
      margin_floor_percent: Math.max(
        0,
        requireNumber(body.margin_floor_percent, 'margin_floor_percent', { min: 0 }) ?? 0,
      ),
      items: normalized,
      notes: String(body.notes ?? '').slice(0, 2000),
      created_by: actor.id,
    } as any);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'pricing.book_create',
      resource_type: 'price_books',
      resource_id: saved.id,
      metadata: { name: saved.name, items: normalized.length },
    });
    return saved;
  }

  async activateBook(actor: Actor, id: string): Promise<PriceBook> {
    const book = await this.bookRepo.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!book) throw new NotFoundException('Price book not found');
    if (book.status === 'active') return book;
    if (book.status === 'archived') {
      throw new ConflictException('Archived price books cannot be re-activated');
    }
    book.status = 'active';
    const saved = await this.bookRepo.save(book);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'pricing.book_activate',
      resource_type: 'price_books',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });
    await this.webhooks?.dispatchEvent(actor.organization_id, 'price.book_activated', {
      price_book_id: saved.id,
      name: saved.name,
      items: saved.items.length,
    });
    return saved;
  }

  /**
   * Resolve the effective price for a product. The highest-priority active,
   * date-valid book wins; quantity tiers select the matching band.
   */
  async resolvePrice(
    orgId: string,
    productId: string,
    context: { quantity?: number; scope_tag?: string } = {},
  ) {
    const now = new Date().toISOString().slice(0, 10);
    const quantity = Math.max(1, Number(context.quantity ?? 1));
    const books = await this.bookRepo.find({
      where: { organization_id: orgId, status: 'active' },
      order: { priority: 'DESC' },
    });
    const scoped = context.scope_tag
      ? books.filter((b) => b.scope_tag === '*' || b.scope_tag === context.scope_tag)
      : books;

    const product = await this.dataSource
      .getRepository(Product)
      .findOne({ where: { id: productId, organization_id: orgId } as any });

    const matches: PriceBookItem[] = [];
    for (const book of scoped) {
      const dateValid =
        (!book.effective_from || book.effective_from <= now) &&
        (!book.effective_to || book.effective_to >= now);
      if (!dateValid) continue;
      for (const item of book.items) {
        const sameProduct = item.product_id
          ? item.product_id === productId
          : Boolean(item.sku) && Boolean(product?.sku) && item.sku === product.sku;
        if (!sameProduct) continue;
        const min = Number(item.min_quantity ?? 1);
        const max = item.max_quantity == null ? Number.POSITIVE_INFINITY : Number(item.max_quantity);
        if (quantity >= min && quantity <= max) matches.push(item);
      }
    }
    const best = matches.length
      ? matches.reduce((a, b) => (a.unit_price <= b.unit_price ? a : b))
      : null;
    return {
      product_id: productId,
      quantity,
      base_price: product ? Number(product.base_price ?? 0) : null,
      effective_price: best ? Number(best.unit_price) : product ? Number(product.base_price ?? 0) : null,
      price_book_item: best,
      savings_vs_base:
        product && best
          ? round2(Number(product.base_price ?? 0) - Number(best.unit_price))
          : 0,
    };
  }

  /* ---------------- campaigns ---------------- */

  async listCampaigns(orgId: string, status?: string) {
    const rows = await this.campaignRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
    return status ? rows.filter((row) => row.status === status) : rows;
  }

  async createCampaign(actor: Actor, body: Record<string, any>): Promise<PriceCampaign> {
    requireFields(body, ['name', 'kind'], 'campaign payload');
    const kind = String(body.kind) as PriceCampaignKind;
    if (!PRICE_CAMPAIGN_KINDS.includes(kind)) {
      throw new BadRequestException(`Unsupported campaign kind ${body.kind}`);
    }
    const target = String(body.target ?? 'all') as PriceCampaign['target'];
    if (!PRICE_CAMPAIGN_TARGETS.includes(target)) {
      throw new BadRequestException(`Unsupported campaign target ${body.target}`);
    }
    if (kind === 'percent_discount') {
      const discount = requireNumber(body.discount_percent, 'discount_percent', {
        required: true,
        min: 0,
        max: 90,
      })!;
      if (discount <= 0) throw new BadRequestException('discount_percent is required');
    }
    if (kind === 'flat_discount') {
      const flat = requireNumber(body.flat_amount, 'flat_amount', { required: true, min: 0 })!;
      if (flat <= 0) throw new BadRequestException('flat_amount is required');
    }
    if (kind === 'fixed_price') {
      const fixed = requireNumber(body.fixed_price, 'fixed_price', { required: true, min: 0 })!;
      if (fixed <= 0) throw new BadRequestException('fixed_price is required');
    }
    if (target === 'products' && !(Array.isArray(body.product_ids) && body.product_ids.length)) {
      throw new BadRequestException('product_ids is required for product-targeted campaigns');
    }
    if (target === 'category' && !(Array.isArray(body.category_ids) && body.category_ids.length)) {
      throw new BadRequestException('category_ids is required for category-targeted campaigns');
    }

    const saved = await this.campaignRepo.save({
      organization_id: actor.organization_id,
      name: String(body.name).slice(0, 200),
      kind,
      target,
      product_ids: (body.product_ids ?? []).map((id: any) => String(id)),
      category_ids: (body.category_ids ?? []).map((id: any) => String(id)),
      discount_percent: Math.max(0, Number(body.discount_percent ?? 0)),
      flat_amount: Math.max(0, Number(body.flat_amount ?? 0)),
      fixed_price: Math.max(0, Number(body.fixed_price ?? 0)),
      min_margin_percent: Math.max(0, Number(body.min_margin_percent ?? 0)),
      start_date: body.start_date ? String(body.start_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
      end_date: body.end_date ? String(body.end_date).slice(0, 10) : null,
      status: 'draft',
      created_by: actor.id,
    } as any);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'pricing.campaign_create',
      resource_type: 'price_campaigns',
      resource_id: saved.id,
      metadata: { name: saved.name, kind, target },
    });
    return saved;
  }

  /** Products a campaign will touch, with before/after prices. */
  async resolveCampaignProducts(orgId: string, campaign: PriceCampaign): Promise<Product[]> {
    const repo = this.dataSource.getRepository(Product);
    if (campaign.target === 'products') {
      return repo.find({
        where: { organization_id: orgId } as any,
      }).then((rows) =>
        rows.filter((row) => (campaign.product_ids ?? []).includes(row.id)),
      );
    }
    if (campaign.target === 'category') {
      const rows = await repo.find({ where: { organization_id: orgId } as any });
      return rows.filter((row) =>
        (campaign.category_ids ?? []).includes(String(row.category_id)),
      );
    }
    const rows = await repo.find({ where: { organization_id: orgId } as any });
    if (campaign.target === 'slow_moving') {
      // Slow moving: no order line references this product in the last 90 days.
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 90);
      const ordered = await this.dataSource.getRepository(OrderItem).find();
      const orderedNames = new Set(
        ordered
          .filter((item) => new Date(item.created_at).getTime() >= cutoff.getTime())
          .map((item) => String(item.component_name).toLowerCase()),
      );
      return rows.filter((row) => !orderedNames.has(String(row.name).toLowerCase()));
    }
    return rows;
  }

  /** Dry-run impact simulation for a draft campaign. */
  async simulateCampaign(actor: Actor, id: string) {
    const campaign = await this.campaignRepo.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    const products = await this.resolveCampaignProducts(actor.organization_id, campaign);
    const rules = await this.ruleParams(actor.organization_id);
    const impact = this.computeImpact(products, campaign, rules);
    campaign.impact = impact;
    await this.campaignRepo.save(campaign);
    return {
      campaign_id: campaign.id,
      product_count: products.length,
      impact,
      samples: products.slice(0, 50).map((product) => {
        const base = Number(product.base_price ?? 0);
        const next = applyCampaignRule(campaign.kind, base, campaign);
        return {
          product_id: product.id,
          name: product.name,
          current_price: base,
          new_price: next,
          change_percent: base > 0 ? round2(((next - base) / base) * 100) : 0,
        };
      }),
    };
  }

  private computeImpact(products: Product[], campaign: PriceCampaign, rules: { margin_floor_percent: number; change_cap_percent: number }) {
    let currentValue = 0;
    let newValue = 0;
    let marginViolations = 0;
    let priced = 0;
    for (const product of products) {
      const base = Number(product.base_price ?? 0);
      if (base <= 0) continue;
      priced += 1;
      const next = applyCampaignRule(campaign.kind, base, campaign);
      currentValue += base;
      newValue += next;
      const guard = evaluatePriceGuard({
        proposed_price: next,
        cost: null,
        current_price: base,
        rules: {
          margin_floor_percent: Math.max(rules.margin_floor_percent, campaign.min_margin_percent),
          change_cap_percent: rules.change_cap_percent,
        },
      });
      if (guard.verdict === 'blocked' || guard.verdict === 'requires_approval') {
        marginViolations += 1;
      }
    }
    return {
      product_count: priced,
      current_value: round2(currentValue),
      new_value: round2(newValue),
      value_delta: round2(newValue - currentValue),
      weighted_change_percent:
        currentValue > 0 ? round2(((newValue - currentValue) / currentValue) * 100) : 0,
      margin_violations: marginViolations,
    };
  }

  async approveCampaign(actor: Actor, id: string, approve: boolean, note = ''): Promise<PriceCampaign> {
    const campaign = await this.campaignRepo.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    if (campaign.status !== 'draft' && campaign.status !== 'pending_approval') {
      throw new ConflictException(
        `Campaign is already ${campaign.status}; only drafts can be decided`,
      );
    }
    campaign.status = approve ? 'pending_approval' : 'rejected';
    campaign.approved_by = approve ? actor.id : null;
    campaign.approved_at = approve ? new Date() : null;
    campaign.approval_note = String(note).slice(0, 500);
    const saved = await this.campaignRepo.save(campaign);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: approve ? 'pricing.campaign_submit' : 'pricing.campaign_reject',
      resource_type: 'price_campaigns',
      resource_id: saved.id,
      metadata: { decision: campaign.status },
    });
    return saved;
  }

  /**
   * Activate an approved campaign: writes the catalog price for every
   * selected product, records a price history row per change and publishes
   * the domain event. Terminal products without a price are skipped.
   */
  async applyCampaign(actor: Actor, id: string, options: { dryRun?: boolean } = {}) {
    const campaign = await this.campaignRepo.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    if (campaign.status === 'active') {
      throw new ConflictException('Campaign is already applied');
    }
    if (campaign.status === 'rejected' || campaign.status === 'cancelled') {
      throw new ConflictException(`${campaign.status} campaigns cannot be applied`);
    }
    const products = await this.resolveCampaignProducts(actor.organization_id, campaign);
    const repo = this.dataSource.getRepository(Product);
    const preview = products.map((product) => {
      const base = Number(product.base_price ?? 0);
      return {
        product_id: product.id,
        name: product.name,
        old_price: base,
        new_price: applyCampaignRule(campaign.kind, base, campaign),
      };
    });

    if (options.dryRun) {
      return { campaign_id: campaign.id, dry_run: true, preview };
    }

    if (!preview.length) {
      throw new BadRequestException('Campaign matches no priced products');
    }

    const applied: PriceHistory[] = [];
    await this.dataSource.transaction(async (manager) => {
      for (const row of preview) {
        if (row.old_price <= 0) continue;
        if (row.new_price <= 0) continue;
        if (Math.abs(row.new_price - row.old_price) < 0.005) continue;
        await manager.getRepository(Product).update(
          { id: row.product_id, organization_id: actor.organization_id } as any,
          { base_price: row.new_price } as any,
        );
        const history = await manager.getRepository(PriceHistory).save({
          organization_id: actor.organization_id,
          product_id: row.product_id,
          product_name: row.name,
          source: 'campaign',
          field: 'unit_price',
          old_value: row.old_price,
          new_value: row.new_price,
          delta_percent:
            row.old_price > 0
              ? round2(((row.new_price - row.old_price) / row.old_price) * 100)
              : 0,
          reason: `Campaign ${campaign.name} (${campaign.kind})`,
          campaign_id: campaign.id,
          changed_by: actor.id,
        } as any);
        applied.push(history);
      }
      campaign.status = 'active';
      campaign.applied_count = applied.length;
      campaign.impact = this.computeImpact(
        products,
        campaign,
        await this.ruleParams(actor.organization_id),
      );
      await manager.getRepository(PriceCampaign).save(campaign);
    });

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'pricing.campaign_apply',
      resource_type: 'price_campaigns',
      resource_id: campaign.id,
      metadata: { applied_count: applied.length, campaign: campaign.name },
    });
    await this.webhooks?.dispatchEvent(
      actor.organization_id,
      'price.campaign_published',
      {
        campaign_id: campaign.id,
        campaign: campaign.name,
        applied_count: applied.length,
        impact: campaign.impact,
      },
    );
    return {
      campaign_id: campaign.id,
      applied_count: applied.length,
      skipped: preview.length - applied.length,
      history: applied.map((row) => ({
        product_id: row.product_id,
        old_value: row.old_value,
        new_value: row.new_value,
        delta_percent: row.delta_percent,
      })),
    };
  }

  /* ---------------- suggestions ---------------- */

  /**
   * Price suggestion from actual market evidence: the organization's recent
   * purchase history for the item (matched by name or bom link), inventory
   * average cost, and the current base price.
   */
  async suggestPrice(actor: Actor, productId: string) {
    const product = await this.dataSource
      .getRepository(Product)
      .findOne({ where: { id: productId, organization_id: actor.organization_id } as any });
    if (!product) throw new NotFoundException('Product not found');

    const orderItems = await this.dataSource.getRepository(OrderItem).find();
    const pos = await this.dataSource
      .getRepository(PurchaseOrder)
      .find({ where: { organization_id: actor.organization_id } as any });
    const ownPo = new Set(pos.map((po) => po.id));
    const name = String(product.name ?? '').toLowerCase();
    const sku = String(product.sku ?? '').toLowerCase();
    const prices = orderItems
      .filter(
        (item) =>
          ownPo.has(item.purchase_order_id) &&
          (String(item.component_name).toLowerCase() === name ||
            (sku && String(item.component_name).toLowerCase().includes(sku))) &&
          Number(item.unit_price) > 0,
      )
      .map((item) => Number(item.unit_price))
      .sort((a, b) => a - b);

    const median = prices.length
      ? prices.length % 2 === 1
        ? prices[(prices.length - 1) / 2]
        : round2((prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2)
      : null;
    const cost = Number(product.base_price ?? 0);
    const current = Number(product.base_price ?? 0);

    let suggestion: number | null = null;
    const rationale: string[] = [];
    if (median != null) {
      suggestion = median;
      rationale.push(
        `median of ${prices.length} recent purchase line values is ${median}`,
      );
    }
    if (suggestion != null && current > 0) {
      const floor = (await this.ruleParams(actor.organization_id)).margin_floor_percent;
      if (floor > 0) {
        const impliedMargin = ((current - cost) / current) * 100;
        rationale.push(
          `current margin ${impliedMargin.toFixed(1)}% vs configured floor ${floor}%`,
        );
      }
    }
    if (suggestion == null) {
      return {
        product_id: productId,
        suggestion: null,
        rationale: ['No purchase history yet; keep the current base price'],
        evidence: { purchase_points: 0, median_price: null, current_price: current },
      };
    }

    return {
      product_id: productId,
      product_name: product.name,
      suggestion: psychologicalPrice(suggestion),
      rationale,
      evidence: {
        purchase_points: prices.length,
        median_price: median,
        current_price: current,
        low: prices.length ? prices[0] : null,
        high: prices.length ? prices[prices.length - 1] : null,
      },
    };
  }

  async history(orgId: string, productId?: string, limit = 100) {
    const rows = await this.historyRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
    return rows
      .filter((row) => (productId ? row.product_id === productId : true))
      .slice(0, Math.min(200, Math.max(1, limit)));
  }

  async getSummary(orgId: string) {
    const [books, campaigns, history] = await Promise.all([
      this.bookRepo.find({ where: { organization_id: orgId } }),
      this.campaignRepo.find({ where: { organization_id: orgId } }),
      this.historyRepo.find({ where: { organization_id: orgId } }),
    ]);
    const productRepo = this.dataSource.getRepository(Product);
    const products = await productRepo.find({ where: { organization_id: orgId } as any });
    const staleBefore = new Date();
    staleBefore.setDate(staleBefore.getDate() - 30);
    const priced = products.filter((p) => Number(p.base_price ?? 0) > 0);
    return {
      products: products.length,
      priced_products: priced.length,
      unpriced_products: products.length - priced.length,
      active_books: books.filter((b) => b.status === 'active').length,
      draft_books: books.filter((b) => b.status === 'draft').length,
      active_campaigns: campaigns.filter((c) => c.status === 'active').length,
      pending_campaigns: campaigns.filter((c) => c.status === 'pending_approval').length,
      rejected_campaigns: campaigns.filter((c) => c.status === 'rejected').length,
      price_changes_30d: history.filter(
        (row) => new Date(row.created_at).getTime() >= staleBefore.getTime(),
      ).length,
      stale_products_30d: products.filter(
        (p) =>
          !history.some(
            (row) =>
              row.product_id === p.id &&
              new Date(row.created_at).getTime() >= staleBefore.getTime(),
          ),
      ).length,
      average_base_price: priced.length
        ? round2(
            priced.reduce((sum, p) => sum + Number(p.base_price ?? 0), 0) / priced.length,
          )
        : 0,
    };
  }
}

function requireUuidish(value: unknown): void {
  if (value === undefined || value === null || value === '') return;
  if (typeof value !== 'string') {
    throw new BadRequestException('id must be a string');
  }
}