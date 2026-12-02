import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  BundleDefinition,
  BundleComponent,
  BundleOrder,
  BundleType,
  BundleStatus,
  BundleComponentRequirement,
} from './entities';
import { Product } from '../catalog/entities/product.entity';

export interface CreateBundleDefinitionDto {
  bundle_code: string;
  name: string;
  description?: string;
  bundle_type: BundleType;
  status?: BundleStatus;
  is_published?: boolean;
  min_quantity?: number;
  max_quantity?: number;
  bundle_price?: number;
  discount_type?: string;
  discount_value?: number;
  pricing_rules?: Record<string, any>;
  configuration_schema?: Record<string, any>;
  seo_slug?: string;
  meta_title?: string;
  meta_description?: string;
  starts_at?: Date;
  expires_at?: Date;
  metadata?: Record<string, any>;
  components?: CreateBundleComponentDto[];
}

export interface CreateBundleComponentDto {
  component_product_id: string;
  component_name: string;
  component_sku?: string;
  requirement?: BundleComponentRequirement;
  default_quantity?: number;
  min_quantity?: number;
  max_quantity?: number;
  sort_order?: number;
  is_substitutable?: boolean;
  substitute_product_ids?: string[];
  custom_price?: number;
  metadata?: Record<string, any>;
}

export interface UpdateBundleDefinitionDto {
  name?: string;
  description?: string;
  bundle_type?: BundleType;
  status?: BundleStatus;
  is_published?: boolean;
  min_quantity?: number;
  max_quantity?: number;
  bundle_price?: number;
  discount_type?: string;
  discount_value?: number;
  pricing_rules?: Record<string, any>;
  configuration_schema?: Record<string, any>;
  seo_slug?: string;
  meta_title?: string;
  meta_description?: string;
  starts_at?: Date;
  expires_at?: Date;
  metadata?: Record<string, any>;
}

export interface CreateBundleOrderDto {
  bundle_id: string;
  customer_id: string;
  bundle_configuration: Record<string, any>;
  quantity?: number;
}

export interface BundleListQuery {
  page?: number;
  limit?: number;
  status?: BundleStatus;
  bundle_type?: BundleType;
  search?: string;
  published_only?: boolean;
}

export interface BundleStats {
  total_bundles: number;
  active_bundles: number;
  draft_bundles: number;
  published_bundles: number;
  total_orders: number;
  total_revenue: number;
  avg_order_value: number;
}

@Injectable()
export class ProductBundlesService {
  private readonly logger = new Logger(ProductBundlesService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(BundleDefinition)
    private readonly bundleRepo: Repository<BundleDefinition>,
    @InjectRepository(BundleComponent)
    private readonly componentRepo: Repository<BundleComponent>,
    @InjectRepository(BundleOrder)
    private readonly orderRepo: Repository<BundleOrder>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Bundle Definition CRUD
  // ============================================================

  async createBundleDefinition(
    orgId: string,
    dto: CreateBundleDefinitionDto,
    actorId?: string,
  ): Promise<BundleDefinition> {
    const existing = await this.bundleRepo.findOne({
      where: { organization_id: orgId, bundle_code: dto.bundle_code },
    });
    if (existing) {
      throw new ConflictException(
        `Bundle code ${dto.bundle_code} already exists`,
      );
    }

    const bundle = this.bundleRepo.create({
      ...dto,
      organization_id: orgId,
      status: dto.status || BundleStatus.DRAFT,
      is_published: dto.is_published || false,
      min_quantity: dto.min_quantity || 1,
      max_quantity: dto.max_quantity || null,
      bundle_price: dto.bundle_price || null,
      discount_value: dto.discount_value || 0,
      pricing_rules: dto.pricing_rules || {},
      configuration_schema: dto.configuration_schema || {},
      metadata: dto.metadata || {},
    } as any);

    const saved: BundleDefinition = await this.bundleRepo.save(bundle) as unknown as BundleDefinition;

    // Create components
    if (dto.components && dto.components.length > 0) {
      const components = dto.components.map((comp, index) =>
        this.componentRepo.create({
          ...comp,
          organization_id: orgId,
          bundle_id: saved.id,
          requirement: comp.requirement || BundleComponentRequirement.REQUIRED,
          default_quantity: comp.default_quantity || 1,
          min_quantity: comp.min_quantity || 1,
          sort_order: comp.sort_order ?? index,
          is_substitutable: comp.is_substitutable || false,
          substitute_product_ids: comp.substitute_product_ids || [],
          metadata: comp.metadata || {},
        } as any),
      );
      await this.componentRepo.save(components as any);
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'bundles.create',
      resource_type: 'bundle_definition',
      resource_id: saved.id,
      metadata: { bundle_code: dto.bundle_code, name: dto.name },
    });

    return this.getBundleDefinition(orgId, saved.id);
  }

  async getBundleDefinition(
    orgId: string,
    id: string,
  ): Promise<BundleDefinition> {
    const bundle = await this.bundleRepo.findOne({
      where: { id, organization_id: orgId },
      relations: ['components'],
    });
    if (!bundle) throw new NotFoundException('Bundle not found');
    return bundle;
  }

  async getBundleDefinitionByCode(
    orgId: string,
    bundleCode: string,
  ): Promise<BundleDefinition> {
    const bundle = await this.bundleRepo.findOne({
      where: { organization_id: orgId, bundle_code: bundleCode },
      relations: ['components'],
    });
    if (!bundle) throw new NotFoundException('Bundle not found');
    return bundle;
  }

  async listBundleDefinitions(
    orgId: string,
    query: BundleListQuery = {},
  ): Promise<{ bundles: BundleDefinition[]; total: number }> {
    const page = query.page || 1;
    const limit = Math.min(query.limit || 20, 100);
    const skip = (page - 1) * limit;

    const where: any = { organization_id: orgId };
    if (query.status) where.status = query.status;
    if (query.bundle_type) where.bundle_type = query.bundle_type;
    if (query.published_only !== undefined)
      where.is_published = query.published_only;

    const [bundles, total] = await this.bundleRepo.findAndCount({
      where,
      relations: ['components'],
      order: { created_at: 'DESC' },
      skip,
      take: limit,
    });

    if (query.search) {
      const searchResults = await this.bundleRepo
        .createQueryBuilder('b')
        .where('b.organization_id = :orgId', { orgId })
        .andWhere(
          '(b.name ILIKE :search OR b.bundle_code ILIKE :search OR b.description ILIKE :search)',
          { search: `%${query.search}%` },
        )
        .orderBy('b.created_at', 'DESC')
        .skip(skip)
        .take(limit)
        .getMany();
      const searchTotal = await this.bundleRepo
        .createQueryBuilder('b')
        .where('b.organization_id = :orgId', { orgId })
        .andWhere(
          '(b.name ILIKE :search OR b.bundle_code ILIKE :search OR b.description ILIKE :search)',
          { search: `%${query.search}%` },
        )
        .getCount();
      return { bundles: searchResults, total: searchTotal };
    }

    return { bundles, total };
  }

  async updateBundleDefinition(
    orgId: string,
    id: string,
    dto: UpdateBundleDefinitionDto,
    actorId?: string,
  ): Promise<BundleDefinition> {
    const bundle = await this.getBundleDefinition(orgId, id);

    const allowed: Array<keyof UpdateBundleDefinitionDto> = [
      'name', 'description', 'bundle_type', 'status', 'is_published',
      'min_quantity', 'max_quantity', 'bundle_price', 'discount_type',
      'discount_value', 'pricing_rules', 'configuration_schema', 'seo_slug',
      'meta_title', 'meta_description', 'starts_at', 'expires_at', 'metadata',
    ];
    for (const key of allowed) {
      if (dto[key] !== undefined) (bundle as any)[key] = dto[key];
    }

    const saved = await this.bundleRepo.save(bundle);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'bundles.update',
      resource_type: 'bundle_definition',
      resource_id: id,
      metadata: dto as Record<string, unknown>,
    });

    return this.getBundleDefinition(orgId, id);
  }

  async deleteBundleDefinition(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<void> {
    const bundle = await this.getBundleDefinition(orgId, id);
    await this.componentRepo.delete({ bundle_id: id, organization_id: orgId });
    await this.bundleRepo.remove(bundle);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'bundles.delete',
      resource_type: 'bundle_definition',
      resource_id: id,
    });
  }

  // ============================================================
  // Bundle Components
  // ============================================================

  async addBundleComponent(
    orgId: string,
    bundleId: string,
    dto: CreateBundleComponentDto,
    actorId?: string,
  ): Promise<BundleComponent> {
    const bundle = await this.getBundleDefinition(orgId, bundleId);

    const existing = await this.componentRepo.findOne({
      where: { bundle_id: bundleId, component_product_id: dto.component_product_id },
    });
    if (existing) {
      throw new ConflictException(
        `Component ${dto.component_product_id} already exists in this bundle`,
      );
    }

    const maxSortOrder = await this.componentRepo
      .createQueryBuilder('bc')
      .select('MAX(bc.sort_order)', 'max')
      .where('bc.bundle_id = :bundleId', { bundleId })
      .getRawOne();

    const component = this.componentRepo.create({
      ...dto,
      organization_id: orgId,
      bundle_id: bundleId,
      requirement: dto.requirement || BundleComponentRequirement.REQUIRED,
      default_quantity: dto.default_quantity || 1,
      min_quantity: dto.min_quantity || 1,
      sort_order: dto.sort_order ?? (Number(maxSortOrder?.max) || 0) + 1,
      is_substitutable: dto.is_substitutable || false,
      substitute_product_ids: dto.substitute_product_ids || [],
      metadata: dto.metadata || {},
    } as any);

    const saved: BundleComponent = await this.componentRepo.save(component) as unknown as BundleComponent;

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'bundles.add_component',
      resource_type: 'bundle_component',
      resource_id: saved.id,
      metadata: { bundle_id: bundleId, product_id: dto.component_product_id },
    });

    return saved;
  }

  async getBundleComponents(
    orgId: string,
    bundleId: string,
  ): Promise<BundleComponent[]> {
    const bundle = await this.bundleRepo.findOne({
      where: { id: bundleId, organization_id: orgId },
    });
    if (!bundle) throw new NotFoundException('Bundle not found');

    return this.componentRepo.find({
      where: { bundle_id: bundleId, organization_id: orgId },
      order: { sort_order: 'ASC' },
    });
  }

  // ============================================================
  // Bundle Orders
  // ============================================================

  async createBundleOrder(
    orgId: string,
    dto: CreateBundleOrderDto,
    actorId?: string,
  ): Promise<BundleOrder> {
    const bundle = await this.getBundleDefinition(orgId, dto.bundle_id);

    if (bundle.status !== BundleStatus.ACTIVE && !bundle.is_published) {
      throw new BadRequestException('Bundle is not available for ordering');
    }

    // Validate configuration against components
    await this.validateBundleConfiguration(bundle, dto.bundle_configuration);

    const quantity = dto.quantity || 1;
    const unitPrice = bundle.bundle_price || 0;
    const discountAmount = Number(bundle.discount_value || 0);
    const totalAmount = (unitPrice * quantity) - discountAmount;

    const order = this.orderRepo.create({
      ...dto,
      organization_id: orgId,
      quantity,
      unit_price: unitPrice,
      discount_amount: discountAmount,
      total_amount: totalAmount,
      status: 'pending',
      metadata: {},
    } as any);

    const saved: BundleOrder = await this.orderRepo.save(order) as unknown as BundleOrder;

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'bundles.order.create',
      resource_type: 'bundle_order',
      resource_id: saved.id,
      metadata: { bundle_id: dto.bundle_id, customer_id: dto.customer_id, total_amount: totalAmount },
    });

    return saved;
  }

  async getBundleOrders(
    orgId: string,
    page = 1,
    limit = 20,
  ): Promise<{ orders: BundleOrder[]; total: number }> {
    const skip = (page - 1) * limit;
    const [orders, total] = await this.orderRepo.findAndCount({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      skip,
      take: limit,
    });
    return { orders, total };
  }

  private async validateBundleConfiguration(
    bundle: BundleDefinition,
    configuration: Record<string, any>,
  ): Promise<void> {
    const components = await this.componentRepo.find({
      where: { bundle_id: bundle.id, organization_id: bundle.organization_id },
    });

    for (const comp of components) {
      if (comp.requirement === BundleComponentRequirement.REQUIRED) {
        const qty = configuration[comp.component_product_id]?.quantity || comp.default_quantity;
        if (qty < comp.min_quantity) {
          throw new BadRequestException(
            `Component ${comp.component_name} quantity below minimum`,
          );
        }
        if (comp.max_quantity && qty > comp.max_quantity) {
          throw new BadRequestException(
            `Component ${comp.component_name} quantity above maximum`,
          );
        }
      }
    }
  }

  // ============================================================
  // Stats
  // ============================================================

  async getBundleStats(orgId: string): Promise<BundleStats> {
    const [bundles, totalBundles] = await this.bundleRepo.findAndCount({
      where: { organization_id: orgId },
    });

    const activeBundles = bundles.filter(
      (b) => b.status === BundleStatus.ACTIVE,
    ).length;
    const draftBundles = bundles.filter(
      (b) => b.status === BundleStatus.DRAFT,
    ).length;
    const publishedBundles = bundles.filter((b) => b.is_published).length;

    const [orders, totalOrders] = await this.orderRepo.findAndCount({
      where: { organization_id: orgId },
    });

    const totalRevenue = orders.reduce(
      (sum, o) => sum + Number(o.total_amount || 0),
      0,
    );
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

    return {
      total_bundles: totalBundles,
      active_bundles: activeBundles,
      draft_bundles: draftBundles,
      published_bundles: publishedBundles,
      total_orders: totalOrders,
      total_revenue: Math.round(totalRevenue * 100) / 100,
      avg_order_value: Math.round(avgOrderValue * 100) / 100,
    };
  }
}
