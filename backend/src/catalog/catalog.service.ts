import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, QueryFailedError, Repository } from 'typeorm';
import { readFile, unlink } from 'fs/promises';
import { join, resolve, sep } from 'path';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { EntitlementsService } from '../entitlements/entitlements.service';
import { withWorkspaceQuotaLock } from '../utils/workspace-quota-lock';
import { parsePagination, requireUuid } from '../utils/validation.util';
import { decodeUploadFilename } from '../utils/upload-validation.util';
import { Category } from './entities/category.entity';
import { Product } from './entities/product.entity';
import { ProductImage } from './entities/product-image.entity';
import { CompanyLogoAsset } from '../public-profile/entities/company-logo-asset.entity';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { isCompanyProfileComplete } from '../public-profile/company-profile-completeness';
import { PriceTier } from './entities/price-tier.entity';
import { normalizePriceTiers, priceTierRevision } from './catalog-pricing';
import { ProductVariant } from './entities/product-variant.entity';
import { VariantStockEvent } from './entities/variant-stock-event.entity';
import { recordVariantStockEvent } from './variant-stock-history';
import { coordinatedTransaction } from '../utils/database-transaction';
import { normalizeVariants, variantRevision } from './catalog-variants';

const defaultIndustryCategories = [
  'Agriculture & Farming',
  'Automotive & Transportation',
  'Building & Construction',
  'Chemicals & Materials',
  'Electrical Equipment',
  'Electronics & Components',
  'Energy & Power',
  'Food & Beverage',
  'Healthcare & Medical',
  'Industrial Machinery',
  'Metals & Mining',
  'Packaging & Printing',
  'Plastics & Rubber',
  'Safety & Security',
  'Textiles & Apparel',
  'Tools & Hardware',
  'Water & Environment',
];

@Injectable()
export class CatalogService {
  private readonly storageRoot = resolve(
    process.env.PRIVATE_STORAGE_PATH || join(process.cwd(), 'private-storage'),
    'products',
  );

  constructor(
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(ProductImage)
    private readonly imageRepo: Repository<ProductImage>,
    @InjectRepository(CompanyLogoAsset)
    private readonly companyLogoRepo: Repository<CompanyLogoAsset>,
    private readonly auditService: AuditService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async getVariants(org: string, id: string) {
    await this.getOwnedProduct(id, org);
    const variants = await this.productRepo.manager.getRepository(ProductVariant).find({
      where: { product_id: id }, order: { sku: 'ASC' },
    });
    return { variants, revision: variantRevision(variants) };
  }

  async getVariantStockHistory(org: string, productId: string, variantId: string, before?: string) {
    if (before !== undefined && (!/^\d+$/.test(before) || !Number.isSafeInteger(Number(before)) || Number(before) < 1))
      throw new BadRequestException('Invalid history cursor');
    return coordinatedTransaction(this.productRepo.manager, async manager => {
      const product = await manager.getRepository(Product).findOne({ where: { id: productId, organization_id: org },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_read' as const } } : {}) });
      if (!product) throw new NotFoundException('Product not found');
      const variant = await manager.getRepository(ProductVariant).findOne({ where: { id: variantId, product_id: productId } });
      if (!variant) throw new NotFoundException('Variant not found');
      const where = { organization_id: org, product_id: productId, variant_id: variantId };
      const qb = manager.getRepository(VariantStockEvent).createQueryBuilder('event')
        .where('event.organization_id = :org AND event.product_id = :productId AND event.variant_id = :variantId',
          { org, productId, variantId });
      if (before !== undefined) qb.andWhere('event.sequence < :before', { before: Number(before) });
      const rows = await qb.orderBy('event.sequence', 'DESC').take(51).getMany();
      const latest = await manager.getRepository(VariantStockEvent).findOne({ where, order: { sequence: 'DESC' } });
      const discontinuities = await manager.getRepository(VariantStockEvent).createQueryBuilder('event')
        .leftJoin(VariantStockEvent, 'prior', 'prior.variant_id = event.variant_id AND prior.sequence = event.sequence - 1')
        .where('event.organization_id = :org AND event.product_id = :productId AND event.variant_id = :variantId',
          { org, productId, variantId })
        .andWhere('(event.sequence = 1 AND event.type <> :opening) OR (event.sequence > 1 AND (prior.id IS NULL OR prior.quantity_after <> event.quantity_before))',
          { opening: 'opening' }).getCount();
      return { items: rows.slice(0, 50).map(({ actor_user_id: _actor, ...event }) => event),
        next_before: rows.length > 50 ? rows[49].sequence : null,
        current_quantity: Number(variant.stock_quantity),
        history_continuous: latest ? discontinuities === 0 : null,
        history_matches_stock: latest ? Number(latest.quantity_after) === Number(variant.stock_quantity) : null };
    });
  }

  async reconcileVariantStock(org: string, productId: string, variantId: string, actor: string, reason: unknown) {
    if (!org || !actor || typeof reason !== 'string' || reason.trim().length < 10 || reason.trim().length > 500)
      throw new BadRequestException('Provide a reconciliation reason of 10 to 500 characters');
    return coordinatedTransaction(this.productRepo.manager, async manager => {
      const product = await manager.getRepository(Product).findOne({ where: { id: productId, organization_id: org },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      if (!product) throw new NotFoundException('Product not found');
      const variant = await manager.getRepository(ProductVariant).findOne({ where: { id: variantId, product_id: productId } });
      if (!variant) throw new NotFoundException('Variant not found');
      const last = await manager.getRepository(VariantStockEvent).findOne({ where: { variant_id: variantId }, order: { sequence: 'DESC' } });
      const quantity = Number(variant.stock_quantity);
      if (last && Number(last.quantity_after) === quantity)
        throw new ConflictException('Stock already matches its history');
      const event = await recordVariantStockEvent(manager, { organization_id: org, product_id: productId,
        variant_id: variantId, actor_user_id: actor, type: last ? 'reconciliation' : 'opening',
        quantity_before: last ? Number(last.quantity_after) : 0, quantity_after: quantity, reason: reason.trim() });
      await this.auditService.log({ organization_id: org, actor_user_id: actor, action: 'catalog.variant.stock_reconciled',
        resource_type: 'product', resource_id: productId, metadata: { variant_id: variantId, event_id: event.id } }, manager);
      return { reconciled: true, quantity };
    });
  }

  async replaceVariants(org: string, id: string, actor: string, input: unknown, revision: string) {
    if (!org || !actor || !/^[a-f0-9]{64}$/.test(revision || ''))
      throw new BadRequestException('Workspace, actor and variant revision are required');
    const rows = normalizeVariants(input);
    try {
      return await coordinatedTransaction(this.productRepo.manager, async manager => {
        const product = await manager.getRepository(Product).findOne({
          where: { id, organization_id: org, is_active: true },
          ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}),
        });
        if (!product) throw new NotFoundException('Product not found');
        const repo = manager.getRepository(ProductVariant);
        const existing = await repo.find({ where: { product_id: id } });
        if (variantRevision(existing) !== revision)
          throw new ConflictException('Variants or stock changed. Reload before saving.');
        const byId = new Map(existing.map(v => [v.id, v]));
        if (rows.filter(r => r.id).length !== existing.length ||
          rows.some(r => r.id && (!byId.has(r.id) || byId.get(r.id)!.sku !== r.sku)))
          throw new BadRequestException('Keep existing variants and their SKUs. Deactivate variants to retire them.');
        const taken = rows.length ? await repo.find({ where: { sku: In(rows.map(r => r.sku)) } }) : [];
        if (taken.some(v => v.product_id !== id)) throw new ConflictException('A variant SKU is already in use');
        const saved = rows.length ? await repo.save(rows.map(r => {
          const { id: variantId, ...values } = r;
          return repo.create({ ...(variantId ? byId.get(variantId) : {}), ...values, product_id: id,
            status: values.is_active ? 'active' : 'inactive' });
        })) : [];
        for (let index = 0; index < saved.length; index++) {
          const variant = saved[index];
          const previous = rows[index].id ? byId.get(rows[index].id!) : undefined;
          const before = Number(previous?.stock_quantity || 0);
          const after = Number(variant.stock_quantity);
          if (!previous || before !== after) await recordVariantStockEvent(manager, {
            organization_id: org, product_id: id, variant_id: variant.id, actor_user_id: actor,
            type: previous ? 'adjustment' : 'opening', quantity_before: before, quantity_after: after,
          });
        }
        const nextRevision = variantRevision(saved);
        await this.auditService.log({ organization_id: org, actor_user_id: actor,
          action: 'catalog.product.variants_updated', resource_type: 'product', resource_id: id,
          metadata: { previous_revision: revision, revision: nextRevision, count: saved.length } }, manager);
        return { variants: saved, revision: nextRevision };
      });
    } catch (error) {
      if (error instanceof QueryFailedError && /unique|duplicate/i.test(String(error.message)))
        throw new ConflictException('A variant SKU is already in use');
      throw error;
    }
  }

  async getPriceTiers(org: string, id: string) {
    await this.getOwnedProduct(id, org);
    const tiers = await this.productRepo.manager.getRepository(PriceTier).find({
      where: { product_id: id }, order: { min_quantity: 'ASC' },
    });
    return { tiers, revision: priceTierRevision(tiers) };
  }

  async replacePriceTiers(org: string, id: string, actor: string, input: unknown, revision: string) {
    if (!org || !actor || !/^[a-f0-9]{64}$/.test(revision || ''))
      throw new BadRequestException('Workspace, actor and price revision are required');
    const tiers = normalizePriceTiers(input);
    return this.productRepo.manager.transaction(async manager => {
      const products = manager.getRepository(Product);
      const product = await products.findOne({ where: { id, organization_id: org, is_active: true },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      if (!product) throw new NotFoundException('Product not found');
      const repo = manager.getRepository(PriceTier);
      const existing = await repo.find({ where: { product_id: id }, order: { min_quantity: 'ASC' } });
      if (priceTierRevision(existing) !== revision) throw new ConflictException('Price tiers changed. Reload before saving.');
      const nextRevision = priceTierRevision(tiers);
      if (nextRevision === revision) return { tiers: existing, revision };
      await repo.delete({ product_id: id });
      const saved = tiers.length ? await repo.save(tiers.map(tier => repo.create({ ...tier, product_id: id }))) : [];
      await this.auditService.log({ organization_id: org, actor_user_id: actor, action: 'catalog.product.price_tiers_updated',
        resource_type: 'product', resource_id: id, metadata: { previous_revision: revision, revision: nextRevision, tiers } }, manager);
      return { tiers: saved, revision: nextRevision };
    });
  }

  async ensureDefaultCategories(organizationId: string): Promise<void> {
    const existing = await this.categoryRepo.count({
      where: { organization_id: organizationId },
    });
    if (existing > 0) return;
    await this.categoryRepo.save(
      defaultIndustryCategories.map((name, sort_order) =>
        this.categoryRepo.create({
          name,
          slug: this.slugify(name),
          description: `${name} products and industrial supplies`,
          organization_id: organizationId,
          sort_order,
          level: 0,
          status: 'active',
        }),
      ),
    );
  }

  async getCategoryTree(organizationId?: string): Promise<Category[]> {
    const where: any = { status: 'active' };
    if (organizationId) where.organization_id = organizationId;
    const categories = await this.categoryRepo.find({
      where,
      order: { sort_order: 'ASC', name: 'ASC' },
    });
    const byParent = new Map<string | null, Category[]>();
    for (const category of categories) {
      const key = category.parent_id || null;
      byParent.set(key, [...(byParent.get(key) || []), category]);
    }
    const attach = (parentId: string | null): Category[] =>
      (byParent.get(parentId) || []).map((category) => ({
        ...category,
        children: attach(category.id),
      }));
    return attach(null);
  }

  /**
   * Platform-level taxonomy for unauthenticated visitors.
   *
   * Every category row belongs to one tenant, so a public listing can never be
   * a plain query: honouring a caller-supplied organisation id exposed another
   * tenant's taxonomy, and omitting it merged every tenant's categories
   * together. This returns the shared industry taxonomy instead — top-level
   * categories de-duplicated by slug, with their de-duplicated children — and
   * takes no organisation input at all.
   */
  async getPublicCategoryTree(): Promise<Category[]> {
    const all = await this.categoryRepo.find({
      where: { status: 'active' },
      order: { sort_order: 'ASC', name: 'ASC' },
    });
    const byId = new Map(all.map((category) => [category.id, category]));
    const pathCache = new Map<string, Category[]>();

    // Resolve the full ancestry of a category. Cycles are impossible through
    // the admin API, but a legacy row must never hang a public request.
    const pathFor = (
      category: Category,
      visiting: Set<string> = new Set(),
    ): Category[] => {
      const cached = pathCache.get(category.id);
      if (cached) return cached;
      if (!category.parent_id || visiting.has(category.id)) {
        const path = [category];
        pathCache.set(category.id, path);
        return path;
      }
      visiting.add(category.id);
      const parent = byId.get(category.parent_id);
      const path = parent
        ? [...pathFor(parent, visiting), category]
        : [category];
      visiting.delete(category.id);
      pathCache.set(category.id, path);
      return path;
    };

    const keyOf = (category: Category) => category.slug || category.id;
    const nodes = new Map<string, any>();
    const roots: any[] = [];
    for (const category of all) {
      let parentNode: any = null;
      let key = '';
      for (const part of pathFor(category)) {
        key = key ? `${key}>${keyOf(part)}` : keyOf(part);
        let node = nodes.get(key);
        if (!node) {
          node = { ...part, children: [] };
          nodes.set(key, node);
          if (parentNode) parentNode.children.push(node);
          else roots.push(node);
        }
        parentNode = node;
      }
    }
    return roots;
  }

  private readonly allowedCategoryFields = new Set([
    'name',
    'slug',
    'description',
    'parent_id',
    'sort_order',
    'level',
    'status',
  ]);

  async createCategory(
    organizationId: string,
    data: Record<string, any>,
    actorId?: string,
  ): Promise<Category> {
    const name = typeof data?.name === 'string' ? data.name.trim() : '';
    if (!name) throw new BadRequestException('Category name is required');
    const slug = data.slug ? String(data.slug).trim() : this.slugify(name);
    const duplicate = await this.categoryRepo
      .createQueryBuilder('category')
      .where('category.organization_id = :organizationId', { organizationId })
      .andWhere(
        new Brackets((where) => {
          where
            .where('LOWER(category.name) = LOWER(:name)', { name })
            .orWhere('LOWER(category.slug) = LOWER(:slug)', { slug });
        }),
      )
      .getOne();
    if (duplicate)
      throw new ConflictException('Category name or slug already exists');

    let parentLevel = 0;
    if (data.parent_id) {
      requireUuid(data.parent_id, 'parent_id');
      const parent = await this.categoryRepo.findOne({
        where: { id: String(data.parent_id), organization_id: organizationId },
      });
      if (!parent) throw new BadRequestException('Invalid parent category');
      parentLevel = Number(parent.level || 0) + 1;
    }

    const sanitized: Record<string, any> = {};
    for (const key of this.allowedCategoryFields) {
      if (key in data) sanitized[key] = data[key];
    }
    const category = await this.categoryRepo.save(
      this.categoryRepo.create({
        ...sanitized,
        name,
        slug,
        parent_id: data.parent_id || null,
        organization_id: organizationId,
        level:
          data.level !== undefined && data.level !== null
            ? Number(data.level)
            : parentLevel,
        status: data.status || 'active',
      }),
    );
    await this.audit(
      organizationId,
      actorId,
      'catalog.category.create',
      'category',
      category.id,
    );
    return category;
  }

  async updateCategory(
    categoryId: string,
    organizationId: string,
    data: Record<string, any>,
    actorId?: string,
  ): Promise<Category> {
    const category = await this.categoryRepo.findOne({
      where: { id: categoryId, organization_id: organizationId },
    });
    if (!category) throw new NotFoundException('Category not found');

    const name =
      typeof data.name === 'string' ? data.name.trim() : category.name;
    if (!name) throw new BadRequestException('Category name is required');
    const nextSlug =
      typeof data.slug === 'string' && data.slug.trim()
        ? data.slug.trim()
        : 'name' in data
          ? this.slugify(name)
          : category.slug;
    const duplicate = await this.categoryRepo
      .createQueryBuilder('category')
      .where('category.organization_id = :organizationId', { organizationId })
      .andWhere('category.id != :categoryId', { categoryId })
      .andWhere(
        new Brackets((where) => {
          where
            .where('LOWER(category.name) = LOWER(:name)', { name })
            .orWhere('LOWER(category.slug) = LOWER(:slug)', {
              slug: nextSlug,
            });
        }),
      )
      .getOne();
    if (duplicate) {
      throw new ConflictException('Category name or slug already exists');
    }

    let nextLevel: number | undefined;
    if ('parent_id' in data) {
      if (data.parent_id === categoryId) {
        throw new BadRequestException('A category cannot be its own parent');
      }
      if (data.parent_id) {
        requireUuid(data.parent_id, 'parent_id');
        const parent = await this.categoryRepo.findOne({
          where: { id: data.parent_id, organization_id: organizationId },
        });
        if (!parent) throw new BadRequestException('Invalid parent category');
        nextLevel = Number(parent.level || 0) + 1;
        let ancestor: Category | null = parent;
        const visited = new Set<string>();
        while (ancestor?.parent_id && !visited.has(ancestor.id)) {
          if (ancestor.parent_id === categoryId) {
            throw new BadRequestException(
              'Category hierarchy cannot contain a cycle',
            );
          }
          visited.add(ancestor.id);
          ancestor = await this.categoryRepo.findOne({
            where: { id: ancestor.parent_id, organization_id: organizationId },
          });
        }
      } else {
        nextLevel = 0;
      }
    }

    const sanitized: Record<string, any> = {};
    for (const key of this.allowedCategoryFields) {
      if (key in data) sanitized[key] = data[key];
    }
    if ('name' in data) sanitized.name = name;
    if ('name' in data && !('slug' in data))
      sanitized.slug = this.slugify(name);
    if (nextLevel !== undefined) sanitized.level = nextLevel;
    Object.assign(category, sanitized);
    const saved = await this.categoryRepo.save(category);
    await this.audit(
      organizationId,
      actorId,
      'catalog.category.update',
      'category',
      categoryId,
    );
    return saved;
  }

  async deleteCategory(
    categoryId: string,
    organizationId: string,
    actorId?: string,
  ): Promise<void> {
    const category = await this.categoryRepo.findOne({
      where: { id: categoryId, organization_id: organizationId },
    });
    if (!category) throw new NotFoundException('Category not found');
    const [activeProductCount, childCount] = await Promise.all([
      this.productRepo.count({
        where: {
          category_id: categoryId,
          organization_id: organizationId,
          is_active: true,
        },
      }),
      this.categoryRepo.count({
        where: { parent_id: categoryId, organization_id: organizationId },
      }),
    ]);
    if (activeProductCount) {
      throw new BadRequestException(
        'Move or remove products assigned to this category first',
      );
    }
    if (childCount) {
      throw new BadRequestException('Move or remove subcategories first');
    }
    // Deleted products are archived, not removed, and still hold the foreign
    // key. Detach them so an otherwise empty category can be deleted after
    // its last product was deleted.
    await this.productRepo
      .createQueryBuilder()
      .update(Product)
      .set({ category_id: null })
      .where(
        'category_id = :categoryId AND organization_id = :organizationId',
        { categoryId, organizationId },
      )
      .execute();
    await this.categoryRepo.remove(category);
    await this.audit(
      organizationId,
      actorId,
      'catalog.category.delete',
      'category',
      categoryId,
    );
  }

  /**
   * Public categories are a merged, de-duplicated taxonomy across tenants, but
   * every product still points at its own tenant's category row. Filtering a
   * public listing by the single id exposed in the public tree therefore hid
   * every other tenant's products in that category. Resolve the selected
   * category to every row sharing its slug (plus all descendants) so the
   * public catalogue behaves as one marketplace rather than one tenant.
   */
  private async resolvePublicCategoryIds(
    categoryId: string,
  ): Promise<string[]> {
    const categories = await this.categoryRepo.find({
      where: { status: 'active' },
      select: ['id', 'slug', 'parent_id'],
    });
    const selected = categories.find((category) => category.id === categoryId);
    if (!selected) return [categoryId];
    // A missing slug cannot identify a shared family; keep the exact row.
    if (!selected.slug) return [categoryId];

    const ids = new Set<string>(
      categories
        .filter((category) => category.slug === selected.slug)
        .map((category) => category.id),
    );
    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const category of categories) {
        if (
          category.parent_id &&
          ids.has(category.parent_id) &&
          !ids.has(category.id)
        ) {
          ids.add(category.id);
          expanded = true;
        }
      }
    }
    return [...ids];
  }

  private parsePriceFilter(value: unknown, field: string): number | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    if (Array.isArray(value)) {
      throw new BadRequestException(`${field} must be a single number`);
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      throw new BadRequestException(`${field} must be a non-negative number`);
    }
    return parsed;
  }

  async getPublicProducts(query: any) {
    const { page, limit } = parsePagination(query);
    const qb = this.productRepo
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.organization', 'organization')
      .leftJoinAndSelect(
        'product.images',
        'images',
        'images.is_active = :imageActive',
        {
          imageActive: true,
        },
      )
      .where('product.is_active = :active', { active: true })
      .andWhere('product.visibility = :visibility', { visibility: 'public' })
      .andWhere('product.status = :status', { status: 'active' })
      // Products of suspended or personal accounts must never be publicly
      // discoverable, even if the product row itself is still active.
      .andWhere('organization.is_active = :orgActive', { orgActive: true })
      .andWhere(
        "(organization.type IS NULL OR LOWER(organization.type) != 'personal')",
      )
      .andWhere(
        `(organization.status IS NULL OR LOWER(organization.status) NOT IN ('personal', 'suspended', 'blocked', 'deactivated', 'deleted'))`,
      )
      // Discovery matches the identity gate: a half-saved Business Identity
      // is a personal account, so its listings stay out of the public catalogue.
      .andWhere(
        `NOT EXISTS (
          SELECT 1 FROM company_profiles biz_profile
          WHERE biz_profile.org_id = organization.id
            AND (
              COALESCE(TRIM(biz_profile.company_name), '') = ''
              OR COALESCE(TRIM(biz_profile.email), '') = ''
              OR COALESCE(TRIM(biz_profile.phone), '') = ''
              OR COALESCE(TRIM(biz_profile.company_type), '') = ''
              OR COALESCE(TRIM(biz_profile.establishment_nature), '') = ''
              OR biz_profile.founded_year IS NULL
              OR COALESCE(TRIM(biz_profile.employee_count_range), '') = ''
              OR COALESCE(TRIM(biz_profile.revenue_range), '') = ''
              OR COALESCE(TRIM(biz_profile.logo_url), '') = ''
              OR biz_profile.latitude IS NULL
              OR biz_profile.longitude IS NULL
              OR COALESCE(TRIM(biz_profile.description), '') = ''
            )
        )`,
      );
    if (query.q || query.search) {
      const searchVal = String(query.q || query.search).trim();
      const term = `%${searchVal.toLowerCase()}%`;
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          searchVal,
        );

      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('LOWER(product.name) LIKE :term', { term })
            .orWhere('LOWER(product.description) LIKE :term', { term })
            .orWhere('LOWER(product.sku) LIKE :term', { term })
            .orWhere('LOWER(organization.name) LIKE :term', { term });

          if (isUuid) {
            sub.orWhere('product.id = :exactId', { exactId: searchVal });
          }
        }),
      );
    }
    if (query.companyName) {
      qb.andWhere('LOWER(organization.name) LIKE :companyName', {
        companyName: `%${String(query.companyName).trim().toLowerCase()}%`,
      });
    }
    if (query.categoryId) {
      const categoryIds = await this.resolvePublicCategoryIds(
        String(query.categoryId),
      );
      if (categoryIds.length === 0) {
        qb.andWhere('1 = 0');
      } else {
        qb.andWhere('product.category_id IN (:...categoryIds)', {
          categoryIds,
        });
      }
    }
    if (query.orgId)
      qb.andWhere('product.organization_id = :orgId', { orgId: query.orgId });
    const listingType = query.listing_type || query.listingType;
    if (listingType) {
      const normalized = String(listingType).toLowerCase();
      if (normalized !== 'product' && normalized !== 'service') {
        throw new BadRequestException(
          'listing_type must be either product or service',
        );
      }
      qb.andWhere('product.listing_type = :listingType', {
        listingType: normalized,
      });
    }
    const country = query.country ? String(query.country) : undefined;
    const currency = query.currency ? String(query.currency) : undefined;
    if (country)
      qb.andWhere('product.origin_country = :country', {
        country,
      });
    if (currency) qb.andWhere('product.currency = :currency', { currency });
    const minPrice = this.parsePriceFilter(query.minPrice, 'minPrice');
    const maxPrice = this.parsePriceFilter(query.maxPrice, 'maxPrice');
    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      maxPrice < minPrice
    ) {
      throw new BadRequestException(
        'maxPrice must be greater than or equal to minPrice',
      );
    }
    if (minPrice !== undefined)
      qb.andWhere('product.base_price >= :minPrice', {
        minPrice,
      });
    if (maxPrice !== undefined)
      qb.andWhere('product.base_price <= :maxPrice', {
        maxPrice,
      });
    const sortColumnMap: Record<string, string> = {
      price: 'product.base_price',
      base_price: 'product.base_price',
      name: 'product.name',
      created_at: 'product.created_at',
      newest: 'product.created_at',
      featured: 'product.is_featured',
      moq: 'product.moq',
      min_order_quantity: 'product.moq',
    };
    const requestedSort =
      query.sortBy || query.sort_by || query.sort || 'featured';
    const sortColumn = sortColumnMap[requestedSort] || 'product.is_featured';
    const sortDirection =
      String(query.sortOrder || query.sort_order || 'DESC').toUpperCase() ===
      'ASC'
        ? 'ASC'
        : 'DESC';

    const [products, total] = await qb
      .orderBy(sortColumn, sortDirection)
      .addOrderBy('product.created_at', 'DESC')
      .addOrderBy('product.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return {
      products: products.map((product) => this.withPublicOrganization(product)),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Drop private organisation fields from public catalogue payloads.
   * Tax/registration identifiers, contact data and internal preferences must
   * never reach an unauthenticated caller.
   */
  private withPublicOrganization<T extends { organization?: any }>(
    product: T,
  ): T {
    if (!product || !product.organization) return product;
    const org = product.organization;
    const fields = [
      'id',
      'name',
      'type',
      'description',
      'website',
      'address',
      'city',
      'state',
      'country',
      'pin_code',
      'verification_status',
      'social_links',
      'logo_url',
      'cover_image_url',
      'latitude',
      'longitude',
      'is_active',
      'created_at',
    ];
    const projected: Record<string, any> = {};
    for (const field of fields) projected[field] = org[field];
    product.organization = projected as any;
    return product;
  }

  async getPublicProduct(id: string): Promise<Product> {
    const product = await this.productRepo.findOne({
      where: { id, is_active: true, visibility: 'public', status: 'active' },
      relations: [
        'category',
        'organization',
        'images',
        'variants',
        'specifications',
        'price_tiers',
      ],
    });
    if (!product) throw new NotFoundException('Product not found');
    const org = product.organization;
    if (
      !org ||
      org.is_active === false ||
      String(org.type || '').toLowerCase() === 'personal' ||
      ['personal', 'suspended', 'blocked', 'deactivated', 'deleted'].includes(
        String(org.status || '').toLowerCase(),
      )
    ) {
      throw new NotFoundException('Product not found');
    }
    const sellerProfile = await this.productRepo.manager
      .getRepository(CompanyProfile)
      .findOne({ where: { org_id: org.id } });
    if (sellerProfile && !isCompanyProfileComplete(sellerProfile)) {
      throw new NotFoundException('Product not found');
    }
    product.images = (product.images || []).filter((image) => image.is_active);
    // Preserve the distinction between an unconfigured listing and one whose
    // variants have all been retired, without publishing retired variants.
    Object.assign(product, { has_variants: Boolean(product.variants?.length) });
    product.variants = (product.variants || []).filter(variant => variant.is_active);
    return this.withPublicOrganization(product);
  }

  async getAdminProducts(
    organizationId: string,
    query?: any,
  ): Promise<{
    products: Product[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    const { page, limit } = parsePagination(query || {});
    const where: any = {
      organization_id: organizationId,
      is_active: true,
    };
    const listingType = query?.listing_type || query?.listingType;
    if (listingType) {
      const normalized = String(listingType).toLowerCase();
      if (normalized !== 'product' && normalized !== 'service') {
        throw new BadRequestException(
          'listing_type must be either product or service',
        );
      }
      where.listing_type = normalized;
    }
    const [products, total] = await this.productRepo.findAndCount({
      where,
      relations: [
        'category',
        'images',
        'variants',
        'specifications',
        'price_tiers',
      ],
      order: { updated_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { products, total, page, totalPages: Math.ceil(total / limit) };
  }

  private normalizeSku(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    // Anything that is not a primitive would stringify to "[object Object]"
    // and be stored as an SKU.
    if (typeof value !== 'string' && typeof value !== 'number') return null;
    const sku = String(value).trim();
    return sku || null;
  }

  private isUniqueConstraintError(err: any): boolean {
    const code = String(err?.code || err?.driverError?.code || '');
    const message = String(err?.message || '');
    return (
      code === '23505' || // PostgreSQL unique_violation
      code.startsWith('SQLITE_CONSTRAINT') ||
      /unique constraint failed/i.test(message) ||
      /duplicate key value/i.test(message)
    );
  }

  private async assertSkuUnique(
    organizationId: string,
    sku: string | null,
    excludeProductId?: string,
  ): Promise<void> {
    if (!sku) return;
    const existing = await this.productRepo.findOne({
      where: { organization_id: organizationId, sku },
    });
    if (existing && existing.id !== excludeProductId) {
      throw new ConflictException(
        `A product with SKU "${sku}" already exists in this organisation`,
      );
    }
  }

  async createProduct(
    organizationId: string,
    data: Record<string, any>,
    actorId?: string,
  ): Promise<Product> {
    if (typeof data?.name !== 'string' || !data.name.trim())
      throw new BadRequestException('Product name is required');
    await this.assertCategoryOwnership(data.category_id, organizationId);
    const sanitized: Record<string, any> = {};
    for (const key of this.allowedProductFields) {
      if (key in data) sanitized[key] = data[key];
    }
    this.normalizeShippingFields(sanitized);
    this.normalizeListingType(sanitized);
    const sku = this.normalizeSku(sanitized.sku);
    if (sku) {
      await this.assertSkuUnique(organizationId, sku);
      sanitized.sku = sku;
    } else {
      delete sanitized.sku;
    }
    let product: Product;
    try {
      product = await withWorkspaceQuotaLock(this.productRepo.manager, organizationId, async manager => {
        await this.entitlements.assertCanAddProduct(organizationId, 1, manager);
        const repo = manager.getRepository(Product);
        return repo.save(repo.create({
          ...sanitized,
          name: data.name.trim(),
          organization_id: organizationId,
          status: data.status || 'draft',
          visibility: data.visibility || 'public',
          is_active: true,
        }));
      });
    } catch (err) {
      // The pre-check above covers the common case; this also protects against
      // two concurrent requests that pass the check at the same time.
      if (this.isUniqueConstraintError(err)) {
        throw new ConflictException(
          `A product with SKU "${sku}" already exists in this organisation`,
        );
      }
      throw err;
    }
    await this.audit(
      organizationId,
      actorId,
      'catalog.product.create',
      'product',
      product.id,
    );
    return this.getAdminProduct(product.id, organizationId);
  }

  private readonly allowedProductFields = new Set([
    'name',
    'sku',
    'description',
    'category_id',
    'brand_id',
    'base_price',
    'currency',
    'price_range',
    'moq',
    'moq_unit',
    'moq_tiers',
    'lead_time_days',
    'hs_code',
    'origin_country',
    'weight',
    'weight_unit',
    'dimensions',
    'status',
    'is_featured',
    'is_new_arrival',
    'tags',
    'locations',
    'certifications',
    'catalog_pdf_url',
    'sample_info',
    'custom_options',
    'visibility',
    'shipping_mode',
    'shipping_fee',
    'shipping_notes',
    'listing_type',
  ]);

  private normalizeListingType(data: Record<string, any>): void {
    if (!('listing_type' in data)) return;
    const value = String(data.listing_type || '').toLowerCase();
    if (value !== 'product' && value !== 'service') {
      throw new BadRequestException(
        'listing_type must be either product or service',
      );
    }
    data.listing_type = value;
  }

  /**
   * Sellers either dispatch themselves (optionally with a flat fee) or ask a
   * logistics partner to ship. A third-party listing must not pre-charge a
   * shipping fee; the courier quote sets it later.
   */
  private normalizeShippingFields(data: Record<string, any>): void {
    if ('shipping_mode' in data) {
      data.shipping_mode =
        String(data.shipping_mode).toLowerCase() === 'third_party'
          ? 'third_party'
          : 'self';
    }
    if ('shipping_fee' in data) {
      const fee = Number(data.shipping_fee);
      if (!Number.isFinite(fee) || fee < 0 || fee > 10000000) {
        throw new BadRequestException(
          'Shipping fee must be zero or a positive amount',
        );
      }
      data.shipping_fee = Math.round(fee * 100) / 100;
    }
    if ('shipping_notes' in data) {
      data.shipping_notes =
        typeof data.shipping_notes === 'string'
          ? data.shipping_notes.trim().slice(0, 2000) || null
          : null;
    }
    if (data.shipping_mode === 'third_party') {
      data.shipping_fee = 0;
    }
  }

  async updateProduct(
    id: string,
    organizationId: string,
    data: Record<string, any>,
    actorId?: string,
  ): Promise<Product> {
    const product = await this.getOwnedProduct(id, organizationId);
    await this.assertCategoryOwnership(data.category_id, organizationId);
    const sanitized: Record<string, any> = {
      id,
      organization_id: organizationId,
    };
    for (const key of this.allowedProductFields) {
      if (key in data) sanitized[key] = data[key];
    }
    this.normalizeShippingFields(sanitized);
    this.normalizeListingType(sanitized);
    if ('sku' in data) {
      const sku = this.normalizeSku(data.sku);
      if (sku) {
        await this.assertSkuUnique(organizationId, sku, id);
        sanitized.sku = sku;
      } else {
        sanitized.sku = null;
      }
    }
    Object.assign(product, sanitized);
    try {
      await this.productRepo.save(product);
    } catch (err) {
      if (this.isUniqueConstraintError(err)) {
        throw new ConflictException(
          `A product with SKU "${sanitized.sku}" already exists in this organisation`,
        );
      }
      throw err;
    }
    await this.audit(
      organizationId,
      actorId,
      'catalog.product.update',
      'product',
      id,
    );
    return this.getAdminProduct(id, organizationId);
  }

  async duplicateProduct(
    id: string,
    organizationId: string,
    actorId?: string,
  ): Promise<Product> {
    const source = await this.getAdminProduct(id, organizationId);
    // A copy is a new live listing, so it consumes a product allowance slot.
    const copy = this.productRepo.create({
      ...source,
      id: undefined,
      name: `${source.name} Copy`,
      sku: source.sku ? `${source.sku}-COPY-${Date.now()}` : undefined,
      status: 'draft',
      images: [],
      variants: [],
      specifications: [],
      price_tiers: [],
      organization_id: organizationId,
      is_active: true,
    });
    const saved = await withWorkspaceQuotaLock(this.productRepo.manager, organizationId, async manager => {
      await this.entitlements.assertCanAddProduct(organizationId, 1, manager);
      return manager.getRepository(Product).save(copy);
    });
    await this.audit(
      organizationId,
      actorId,
      'catalog.product.duplicate',
      'product',
      saved.id,
    );
    return saved;
  }

  async deleteProduct(
    id: string,
    organizationId: string,
    actorId?: string,
  ): Promise<void> {
    const product = await this.getOwnedProduct(id, organizationId);
    const images = await this.imageRepo.find({ where: { product_id: id } });
    for (const image of images)
      await this.removeStoredImage(image.storage_path);
    await this.imageRepo.remove(images);
    product.is_active = false;
    product.status = 'archived';
    // Free the SKU for reuse. The unique index covers archived rows, so
    // keeping the old value permanently blocked creating a replacement.
    if (product.sku) {
      const suffix = `~ARCHIVED-${Date.now()}`;
      product.sku = `${String(product.sku).slice(0, Math.max(0, 120 - suffix.length))}${suffix}`;
    }
    await this.productRepo.save(product);
    await this.audit(
      organizationId,
      actorId,
      'catalog.product.delete',
      'product',
      id,
    );
  }

  async uploadProductImage(
    productId: string,
    organizationId: string,
    file: Express.Multer.File,
    actorId?: string,
  ): Promise<ProductImage> {
    if (!file) throw new BadRequestException('Image file is required');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      throw new BadRequestException(
        'Only JPG, PNG and WebP images are allowed',
      );
    }
    const product = await this.getOwnedProduct(productId, organizationId);
    const imageId = randomUUID();
    const apiBase = (
      process.env.API_PUBLIC_URL || 'http://localhost:3001'
    ).replace(/\/$/, '');
    const image = await withWorkspaceQuotaLock(this.productRepo.manager, organizationId, async manager => {
      // Recheck ownership and storage while holding the workspace quota lock.
      const owned = await manager.getRepository(Product).findOne({
        where: { id: productId, organization_id: organizationId, is_active: true },
      });
      if (!owned) throw new NotFoundException('Product not found');
      await this.entitlements.assertStorageAvailable(organizationId, file.size / 1_048_576, manager);
      const images = manager.getRepository(ProductImage);
      const existingCount = await images.count({ where: { product_id: productId, is_active: true } });
      return images.save(images.create({
        id: imageId,
        product_id: productId,
        url: `${apiBase}/api/v1/public/catalog/products/${productId}/images/${imageId}/content`,
        storage_path: null,
        image_data: file.buffer.toString('base64'),
        original_name: decodeUploadFilename(file.originalname),
        mime_type: file.mimetype,
        size_bytes: file.size,
        sort_order: existingCount,
        is_primary: existingCount === 0,
        is_active: true,
      }));
    });
    await this.audit(
      product.organization_id,
      actorId,
      'catalog.product_image.upload',
      'product_image',
      image.id,
    );
    return image;
  }

  async getPublicProductImage(productId: string, imageId: string) {
    const image = await this.imageRepo
      .createQueryBuilder('image')
      .addSelect('image.image_data')
      .leftJoinAndSelect('image.product', 'product')
      .where(
        'image.id = :imageId AND image.product_id = :productId AND image.is_active = true',
        { imageId, productId },
      )
      .getOne();
    if (
      !image ||
      (!image.storage_path && !image.image_data) ||
      !image.product?.is_active ||
      image.product.visibility !== 'public' ||
      image.product.status !== 'active'
    ) {
      throw new NotFoundException('Image not found');
    }
    if (image.image_data) {
      return {
        buffer: Buffer.from(image.image_data, 'base64'),
        mimeType: image.mime_type || 'application/octet-stream',
      };
    }

    // Legacy uploads used local disk. If the hosting instance was replaced,
    // show the tenant's durable logo rather than returning a broken image 500.
    if (image.storage_path) {
      try {
        return {
          buffer: await readFile(image.storage_path),
          mimeType: image.mime_type || 'application/octet-stream',
        };
      } catch (error: any) {
        if (error?.code !== 'ENOENT') throw error;
      }
    }
    const companyLogo = await this.companyLogoRepo
      .createQueryBuilder('logo')
      .addSelect('logo.logo_data')
      .where('logo.organization_id = :organizationId', {
        organizationId: image.product.organization_id,
      })
      .getOne();
    if (companyLogo?.logo_data) {
      return {
        buffer: Buffer.from(companyLogo.logo_data, 'base64'),
        mimeType: companyLogo.mime_type || 'image/png',
      };
    }
    throw new NotFoundException('Product image is no longer available');
  }

  async deleteProductImage(
    productId: string,
    imageId: string,
    organizationId: string,
    actorId?: string,
  ): Promise<void> {
    await this.getOwnedProduct(productId, organizationId);
    const image = await this.imageRepo.findOne({
      where: { id: imageId, product_id: productId },
    });
    if (!image) throw new NotFoundException('Image not found');
    await this.removeStoredImage(image.storage_path);
    await this.imageRepo.remove(image);
    await this.audit(
      organizationId,
      actorId,
      'catalog.product_image.delete',
      'product_image',
      imageId,
    );
  }

  private async getAdminProduct(
    id: string,
    organizationId: string,
  ): Promise<Product> {
    const product = await this.productRepo.findOne({
      where: { id, organization_id: organizationId, is_active: true },
      relations: [
        'category',
        'images',
        'variants',
        'specifications',
        'price_tiers',
      ],
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  private async getOwnedProduct(
    id: string,
    organizationId: string,
  ): Promise<Product> {
    const product = await this.productRepo.findOne({
      where: { id, organization_id: organizationId, is_active: true },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  private async assertCategoryOwnership(
    categoryId: string | undefined,
    organizationId: string,
  ) {
    if (!categoryId) return;
    const category = await this.categoryRepo.findOne({
      where: { id: categoryId, organization_id: organizationId },
    });
    if (!category) throw new BadRequestException('Invalid category');
  }

  private async removeStoredImage(storagePath?: string): Promise<void> {
    if (!storagePath) return;
    const resolvedPath = resolve(storagePath);
    if (
      !resolvedPath.startsWith(`${this.storageRoot}${sep}`) &&
      resolvedPath !== this.storageRoot
    )
      return;
    try {
      await unlink(resolvedPath);
    } catch (error: any) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }

  private slugify(value: string): string {
    return value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  private async audit(
    organizationId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
  ) {
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
    });
  }
}
