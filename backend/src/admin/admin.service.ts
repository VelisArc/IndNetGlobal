import { randomUUID } from 'crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Not, Repository } from 'typeorm';
import { parsePagination as parsePaginationWindow } from '../utils/validation.util';
import { User } from '../iam/entities/user.entity';
import { lockLifecycleUser, setUserLifecycleStatus } from '../iam/user-lifecycle';
import { Organization } from '../iam/entities/organization.entity';
import { Team } from '../iam/entities/team.entity';
import { OrganizationConnection } from '../iam/entities/organization-connection.entity';
import { Session } from '../auth/entities/session.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { SearchSynonym } from '../search/entities/search.entity';
import { GlobalSearchService } from '../search/global-search.service';
import {
  Inquiry,
  Subscription,
} from '../subscription/entities/subscription.entity';
import { SubscriptionPlan } from '../subscription/entities/subscription-plan.entity';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Quote } from '../procurement/entities/quote.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { Invoice, PaymentTransaction } from '../payment/entities';
import { Document } from '../document/entities';
import { InventoryItem } from '../inventory/entities';
import { GeoListing } from '../geo/entities';
import { AuditService } from '../audit/audit.service';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { Invitation } from '../auth/entities/invitation.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { NotificationService } from '../notifications/services/notification.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { AuthService } from '../auth/services/auth.service';
import { PrivacyDeletionService } from '../auth/services/privacy-deletion.service';
import { AccountDeletionRequest } from '../auth/entities/account-deletion-request.entity';
import { MetricsService } from '../observability/metrics.service';
import { PlatformFlagsService } from '../platform-flags/platform-flags.service';
import { ChatReport } from '../chat/entities';
import { NotificationDeliveryLog } from '../notifications/entities/notification-delivery-log.entity';
import { PlatformBroadcast } from './entities/platform-broadcast.entity';
import {
  PLAN_FEATURES,
  PLAN_LIMITS,
  SUBSCRIPTION_PLANS,
  SUBSCRIPTION_STATUSES,
} from '../subscription/plan-catalog';
import { PaymentGatewayService } from '../payment/payment-gateway.service';
import { AdminRefundCoordinator } from './admin-refund-coordinator';
import { UserRole } from '../types';
import {
  isPlatformStaffRole,
  PLATFORM_ROLE_DETAILS,
  PLATFORM_ORGANIZATION_ID,
  PLATFORM_STAFF_ROLES,
  PLATFORM_TEAM_NAME,
} from './platform-team.constants';

const USER_STATUSES = ['active', 'suspended', 'deactivated', 'deleted'];
const ORGANIZATION_STATUSES = [
  'draft',
  'active',
  'pending_verification',
  'verified',
  'suspended',
  'blocked',
  'deactivated',
  'personal',
];
const VERIFICATION_STATUSES = ['unverified', 'pending', 'verified', 'rejected'];

function parsePagination(page?: string | number, limit?: string | number) {
  const window = parsePaginationWindow(
    { page, limit },
    { defaultLimit: 20, maxLimit: 100 },
  );
  return { page: window.page, limit: window.limit, skip: window.skip };
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
    @InjectRepository(SearchSynonym)
    private readonly synonymRepo: Repository<SearchSynonym>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepo: Repository<SubscriptionPlan>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Inquiry)
    private readonly inquiryRepo: Repository<Inquiry>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(GeoListing)
    private readonly geoListingRepo: Repository<GeoListing>,
    @InjectRepository(Team)
    private readonly teamRepo: Repository<Team>,
    @InjectRepository(OrganizationConnection)
    private readonly connectionRepo: Repository<OrganizationConnection>,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(PaymentTransaction)
    private readonly transactionRepo: Repository<PaymentTransaction>,
    @InjectRepository(Document)
    private readonly documentRepo: Repository<Document>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(InventoryItem)
    private readonly inventoryItemRepo: Repository<InventoryItem>,
    @InjectRepository(CompanyProfile)
    private readonly companyProfileRepo: Repository<CompanyProfile>,
    @InjectRepository(Invitation)
    private readonly invitationRepo: Repository<Invitation>,
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    @InjectRepository(ChatReport)
    private readonly chatReportRepo: Repository<ChatReport>,
    @InjectRepository(NotificationDeliveryLog)
    private readonly deliveryLogRepo: Repository<NotificationDeliveryLog>,
    @InjectRepository(PlatformBroadcast)
    private readonly broadcastRepo: Repository<PlatformBroadcast>,
    @InjectRepository(AccountDeletionRequest)
    private readonly deletionRequestRepo: Repository<AccountDeletionRequest>,
    private readonly authService: AuthService,
    private readonly privacyDeletion: PrivacyDeletionService,
    private readonly auditService: AuditService,
    private readonly metricsService: MetricsService,
    private readonly notificationService: NotificationService,
    private readonly realtime: RealtimeGateway,
    private readonly platformFlags: PlatformFlagsService,
    private readonly paymentGateway: PaymentGatewayService,
    private readonly globalSearch: GlobalSearchService,
  ) {}

  async getConnectionStatusSummary(): Promise<
    Array<{ status: string; count: number }>
  > {
    return this.connectionRepo
      .createQueryBuilder('connection')
      .select('connection.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('connection.status')
      .orderBy('connection.status', 'ASC')
      .getRawMany()
      .then((rows) =>
        rows.map((row) => ({
          status: String(row.status),
          count: Number(row.count) || 0,
        })),
      );
  }

  // ============================================================
  // Overview
  // ============================================================

  async getOverview(includeAudit = true): Promise<Record<string, any>> {
    const now = Date.now();
    const last24h = new Date(now - 24 * 60 * 60 * 1000);
    const last7d = new Date(now - 7 * 24 * 60 * 60 * 1000);

    const [
      usersTotal,
      usersActive,
      usersNew7d,
      orgsTotal,
      orgsActive,
      orgsVerified,
      orgsPersonal,
      productsTotal,
      inquiriesTotal,
      inquiriesPending,
      poTotal,
      listingsTotal,
      listingsActive,
      subscriptionsActive,
      customPlans,
      auditEvents24h,
      connectionsTotal,
      connectionsAccepted,
      connectionsPending,
    ] = await Promise.all([
      this.userRepo.count(),
      this.userRepo.count({ where: { status: 'active' } }),
      this.userRepo
        .createQueryBuilder('u')
        .where('u.created_at >= :cutoff', { cutoff: last7d })
        .getCount(),
      this.orgRepo.count(),
      this.orgRepo.count({ where: { is_active: true } }),
      this.orgRepo.count({ where: { verification_status: 'verified' } }),
      this.orgRepo.count({ where: { type: 'personal' } }),
      this.productRepo.count(),
      this.inquiryRepo.count(),
      this.inquiryRepo.count({ where: { status: 'pending' } }),
      this.poRepo.count(),
      this.geoListingRepo.count(),
      this.geoListingRepo.count({ where: { status: 'active' } }),
      this.subscriptionRepo.count({ where: { status: 'active' } }),
      this.planRepo.count(),
      includeAudit ? this.auditRepo
        .createQueryBuilder('a')
        .where('a.created_at >= :cutoff', { cutoff: last24h })
        .getCount() : Promise.resolve(null),
      this.connectionRepo.count(),
      this.connectionRepo.count({ where: { status: 'accepted' } }),
      this.connectionRepo.count({ where: { status: 'pending' } }),
    ]);

    const [byTypeRaw, recentOrganizations, recentActivity] = await Promise.all([
      this.orgRepo
        .createQueryBuilder('o')
        .select('o.type', 'type')
        .addSelect('COUNT(*)', 'count')
        .groupBy('o.type')
        .orderBy('count', 'DESC')
        .getRawMany(),
      this.orgRepo.find({
        select: [
          'id',
          'name',
          'type',
          'status',
          'verification_status',
          'city',
          'country',
          'is_active',
          'created_at',
        ],
        order: { created_at: 'DESC' },
        take: 6,
      }),
      includeAudit ? this.auditRepo.find({ order: { created_at: 'DESC' }, take: 10 }) : Promise.resolve([]),
    ]);

    const memberCounts = await this.memberCountsFor(
      recentOrganizations.map((org) => org.id),
    );
    const orgNames = await this.orgNamesFor(
      recentActivity.map((log) => log.organization_id),
    );

    return {
      stats: {
        users: {
          total: usersTotal,
          active: usersActive,
          new_last_7d: usersNew7d,
        },
        organizations: {
          total: orgsTotal,
          active: orgsActive,
          verified: orgsVerified,
          personal: orgsPersonal,
          company: Math.max(orgsTotal - orgsPersonal, 0),
        },
        products: { total: productsTotal },
        inquiries: { total: inquiriesTotal, pending: inquiriesPending },
        purchase_orders: { total: poTotal },
        geo_listings: { total: listingsTotal, active: listingsActive },
        subscriptions: {
          active: subscriptionsActive,
          custom_plans: customPlans,
        },
        audit_events_24h: auditEvents24h,
        connections: {
          total: connectionsTotal,
          accepted: connectionsAccepted,
          pending: connectionsPending,
        },
      },
      organizations_by_type: byTypeRaw.map((row) => ({
        type: row.type || 'unknown',
        count: Number(row.count) || 0,
      })),
      recent_organizations: recentOrganizations.map((org) => ({
        ...org,
        member_count: memberCounts.get(org.id) || 0,
      })),
      recent_activity: recentActivity.map((log) => ({
        id: log.id,
        action: log.action,
        resource_type: log.resource_type,
        resource_id: log.resource_id,
        organization_id: log.organization_id,
        organization_name: orgNames.get(log.organization_id) || null,
        created_at: log.created_at,
      })),
      system: {
        environment: process.env.NODE_ENV || 'development',
        uptime_seconds: Math.round(process.uptime()),
        database: this.orgRepo.manager.connection.options.type,
      },
    };
  }

  // ============================================================
  // Organizations
  // ============================================================

  async listOrganizations(query: {
    q?: string;
    type?: string;
    status?: string;
    verification_status?: string;
    page?: string | number;
    limit?: string | number;
  }): Promise<Record<string, any>> {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const qb = this.orgRepo.createQueryBuilder('o');

    // Personal workspaces are identity containers, not companies. The internal
    // platform tenant is managed through Platform Team and is not a customer.
    qb.leftJoin(
      CompanyProfile,
      'company_profile',
      'company_profile.org_id = o.id',
    )
      .andWhere(
        "(LOWER(COALESCE(o.status, '')) <> 'personal' AND LOWER(COALESCE(o.type, '')) <> 'personal' OR company_profile.id IS NOT NULL)",
      )
      .andWhere('o.id <> :platformOrganizationId', {
        platformOrganizationId: PLATFORM_ORGANIZATION_ID,
      });

    if (query.q?.trim()) {
      qb.andWhere(
        "(LOWER(COALESCE(company_profile.company_name, o.name)) LIKE :q OR LOWER(COALESCE(o.email, '')) LIKE :q OR LOWER(COALESCE(o.city, '')) LIKE :q OR LOWER(COALESCE(o.country, '')) LIKE :q)",
        { q: `%${query.q.trim().toLowerCase()}%` },
      );
    }
    if (query.type?.trim()) {
      qb.andWhere('COALESCE(company_profile.company_type, o.type) = :type', {
        type: query.type.trim(),
      });
    }
    if (query.status?.trim()) {
      qb.andWhere('COALESCE(company_profile.status, o.status) = :status', {
        status: query.status.trim(),
      });
    }
    if (query.verification_status?.trim()) {
      qb.andWhere(
        'COALESCE(company_profile.verification_status, o.verification_status) = :verification',
        {
          verification: query.verification_status.trim(),
        },
      );
    }

    const [items, total] = await qb
      .orderBy('o.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const memberCounts = await this.memberCountsFor(items.map((org) => org.id));
    const profiles = items.length
      ? await this.companyProfileRepo.find({
          where: { org_id: In(items.map((org) => org.id)) },
        })
      : [];
    const profilesByOrg = new Map(
      profiles.map((profile) => [profile.org_id, profile]),
    );
    const profileLogos = new Map(
      profiles.map((profile) => [profile.org_id, profile.logo_url]),
    );

    return {
      items: items.map((org) => ({
        id: org.id,
        name: profilesByOrg.get(org.id)?.company_name || org.name,
        type: profilesByOrg.get(org.id)?.company_type || org.type,
        status:
          org.status === 'personal'
            ? profilesByOrg.get(org.id)?.status || 'draft'
            : org.status,
        verification_status:
          profilesByOrg.get(org.id)?.verification_status ||
          org.verification_status,
        email: org.email,
        phone: org.phone,
        website: org.website,
        city: org.city,
        state: org.state,
        country: org.country,
        description: org.description,
        is_active: org.is_active,
        // The company profile is the canonical source of the logo shown in the
        // workspace. Prefer it over the legacy organization-level URL, which
        // may be stale after a profile logo was replaced.
        logo_url: profileLogos.get(org.id) || org.logo_url || null,
        created_at: org.created_at,
        member_count: memberCounts.get(org.id) || 0,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async updateOrganization(
    id: string,
    body: Record<string, any>,
    actorId: string,
  ): Promise<Record<string, any>> {
    const org = await this.orgRepo.findOne({ where: { id } });
    if (!org) throw new NotFoundException('Organisation not found');

    const allowed = [
      'name',
      'type',
      'status',
      'verification_status',
      'is_active',
      'email',
      'phone',
      'website',
      'city',
      'state',
      'country',
      'description',
    ];
    const changes: Record<string, any> = {};
    for (const key of allowed) {
      if (body[key] !== undefined) changes[key] = body[key];
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('No updatable fields supplied');
    }

    if (changes.name !== undefined) {
      if (typeof changes.name !== 'string' || !changes.name.trim()) {
        throw new BadRequestException('Organisation name cannot be empty');
      }
      changes.name = changes.name.trim();
    }
    if (
      changes.type !== undefined &&
      (typeof changes.type !== 'string' || !changes.type.trim())
    ) {
      throw new BadRequestException('Organisation type is required');
    }
    if (
      changes.status !== undefined &&
      !ORGANIZATION_STATUSES.includes(changes.status)
    ) {
      throw new BadRequestException(
        `status must be one of: ${ORGANIZATION_STATUSES.join(', ')}`,
      );
    }
    if (
      changes.verification_status !== undefined &&
      !VERIFICATION_STATUSES.includes(changes.verification_status)
    ) {
      throw new BadRequestException(
        `verification_status must be one of: ${VERIFICATION_STATUSES.join(', ')}`,
      );
    }
    if (
      changes.is_active !== undefined &&
      typeof changes.is_active !== 'boolean'
    ) {
      throw new BadRequestException('is_active must be a boolean');
    }
    for (const field of [
      'email',
      'phone',
      'website',
      'city',
      'state',
      'country',
      'description',
    ]) {
      if (
        changes[field] !== undefined &&
        changes[field] !== null &&
        typeof changes[field] !== 'string'
      ) {
        throw new BadRequestException(`${field} must be a string`);
      }
    }

    const before = {
      status: org.status,
      verification_status: org.verification_status,
      is_active: org.is_active,
    };
    Object.assign(org, changes);
    const saved = await this.orgRepo.save(org);

    const companyProfile = await this.companyProfileRepo.findOne({
      where: { org_id: saved.id },
    });
    if (changes.verification_status !== undefined && companyProfile) {
      companyProfile.verification_status = changes.verification_status;
      // Keep the legacy boolean in lockstep; otherwise the public badge and
      // the admin-set status disagree.
      companyProfile.is_verified = changes.verification_status === 'verified';
      await this.companyProfileRepo.save(companyProfile);
    }

    await this.auditService.log({
      organization_id: saved.id,
      actor_user_id: actorId,
      action: 'organization.admin_update',
      resource_type: 'organization',
      resource_id: saved.id,
      metadata: { before, changes },
    });

    const memberCounts = await this.memberCountsFor([saved.id]);
    return {
      id: saved.id,
      name: companyProfile?.company_name || saved.name,
      type: companyProfile?.company_type || saved.type,
      status:
        saved.status === 'personal'
          ? companyProfile?.status || 'draft'
          : saved.status,
      verification_status:
        companyProfile?.verification_status || saved.verification_status,
      email: saved.email,
      phone: saved.phone,
      website: saved.website,
      city: saved.city,
      state: saved.state,
      country: saved.country,
      description: saved.description,
      is_active: saved.is_active,
      logo_url: companyProfile?.logo_url || saved.logo_url || null,
      created_at: saved.created_at,
      member_count: memberCounts.get(saved.id) || 0,
    };
  }

  // ============================================================
  // Platform catalog moderation
  // ============================================================

  async listCatalogProducts(query: {
    q?: string;
    organization_id?: string;
    status?: string;
    visibility?: string;
    page?: string | number;
    limit?: string | number;
  }): Promise<Record<string, any>> {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const qb = this.productRepo
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.organization', 'organization')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect(
        'product.images',
        'images',
        'images.is_active = :imageActive',
        { imageActive: true },
      );
    if (query.q?.trim()) {
      qb.andWhere(
        "(LOWER(product.name) LIKE :q OR LOWER(COALESCE(product.sku, '')) LIKE :q OR LOWER(COALESCE(organization.name, '')) LIKE :q)",
        { q: `%${query.q.trim().toLowerCase()}%` },
      );
    }
    if (query.organization_id?.trim()) {
      qb.andWhere('product.organization_id = :organizationId', {
        organizationId: query.organization_id.trim(),
      });
    }
    if (query.status?.trim()) {
      qb.andWhere('product.status = :status', { status: query.status.trim() });
    }
    if (query.visibility?.trim()) {
      qb.andWhere('product.visibility = :visibility', {
        visibility: query.visibility.trim(),
      });
    }

    const [items, total] = await qb
      .orderBy('product.updated_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async updateCatalogProduct(
    id: string,
    body: Record<string, any>,
    actorId: string,
  ): Promise<Product> {
    const product = await this.productRepo.findOne({ where: { id } });
    if (!product) throw new NotFoundException('Product not found');
    const changes: Record<string, any> = {};
    for (const field of ['status', 'visibility', 'is_active', 'is_featured']) {
      if (body[field] !== undefined) changes[field] = body[field];
    }
    if (!Object.keys(changes).length) {
      throw new BadRequestException(
        'Supply a product status, visibility or moderation flag',
      );
    }
    if (
      changes.status !== undefined &&
      !['draft', 'active', 'archived', 'rejected'].includes(changes.status)
    ) {
      throw new BadRequestException(
        'status must be draft, active, archived or rejected',
      );
    }
    if (
      changes.visibility !== undefined &&
      !['public', 'restricted', 'private'].includes(changes.visibility)
    ) {
      throw new BadRequestException(
        'visibility must be public, restricted or private',
      );
    }
    for (const field of ['is_active', 'is_featured']) {
      if (changes[field] !== undefined && typeof changes[field] !== 'boolean') {
        throw new BadRequestException(`${field} must be a boolean`);
      }
    }
    const before = {
      status: product.status,
      visibility: product.visibility,
      is_active: product.is_active,
      is_featured: product.is_featured,
    };
    Object.assign(product, changes);
    const saved = await this.productRepo.save(product);
    await this.auditService.log({
      organization_id: product.organization_id || PLATFORM_ORGANIZATION_ID,
      actor_user_id: actorId,
      action: 'catalog.product.platform_moderation',
      resource_type: 'product',
      resource_id: product.id,
      metadata: { before, changes },
    });
    return await this.productRepo.findOne({
      where: { id: saved.id },
      relations: ['organization', 'category', 'images'],
    });
  }

  // ============================================================
  // Users
  // ============================================================

  async listUsers(query: {
    q?: string;
    role?: string;
    status?: string;
    organization_id?: string;
    page?: string | number;
    limit?: string | number;
  }): Promise<Record<string, any>> {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const qb = this.userRepo.createQueryBuilder('u');

    if (query.q?.trim()) {
      qb.andWhere(
        '(LOWER(u.email) LIKE :q OR LOWER(u.first_name) LIKE :q OR LOWER(u.last_name) LIKE :q)',
        { q: `%${query.q.trim().toLowerCase()}%` },
      );
    }
    if (query.role?.trim()) {
      qb.andWhere('u.role = :role', { role: query.role.trim() });
    }
    if (query.status?.trim()) {
      qb.andWhere('u.status = :status', { status: query.status.trim() });
    }
    if (query.organization_id?.trim()) {
      qb.andWhere('u.organization_id = :orgId', {
        orgId: query.organization_id.trim(),
      });
    }

    const total = await qb.getCount();
    const items = await qb
      .select('u.id', 'id')
      .addSelect('u.email', 'email')
      .addSelect(
        "CASE WHEN u.avatar_url LIKE 'data:%' AND LENGTH(u.avatar_url) > 32768 THEN NULL ELSE u.avatar_url END",
        'avatar_url',
      )
      .addSelect('u.first_name', 'first_name')
      .addSelect('u.last_name', 'last_name')
      .addSelect('u.role', 'role')
      .addSelect('u.status', 'status')
      .addSelect('u.organization_id', 'organization_id')
      .addSelect('u.email_verified', 'email_verified')
      .addSelect('u.last_login_at', 'last_login_at')
      .addSelect('u.created_at', 'created_at')
      .addSelect('u.deletion_requested_at', 'deletion_requested_at')
      .addSelect('u.deactivated_at', 'deactivated_at')
      .addSelect('u.scheduled_deletion_at', 'scheduled_deletion_at')
      .addSelect('u.deletion_applied_at', 'deletion_applied_at')
      .addSelect('u.permanent_purge_at', 'permanent_purge_at')
      .addSelect('u.deletion_reason', 'deletion_reason')
      .orderBy('u.created_at', 'DESC')
      .offset(skip)
      .limit(limit)
      .getRawMany();

    const orgNames = await this.orgNamesFor(
      items.map((user) => user.organization_id),
    );

    return {
      items: items.map((user) => ({
        id: user.id,
        email: user.email,
        avatar_url: user.avatar_url || null,
        first_name: user.first_name,
        last_name: user.last_name,
        role: user.role,
        status: user.status,
        organization_id: user.organization_id,
        organization_name: orgNames.get(user.organization_id) || null,
        email_verified: Boolean(user.email_verified),
        last_login_at: user.last_login_at,
        created_at: user.created_at,
        deletion_requested_at: user.deletion_requested_at || null,
        deactivated_at: user.deactivated_at || null,
        scheduled_deletion_at: user.scheduled_deletion_at || null,
        deletion_applied_at: user.deletion_applied_at || null,
        permanent_purge_at: user.permanent_purge_at || null,
        deletion_reason: user.deletion_reason || null,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async updateUser(
    id: string,
    body: { status?: string },
    actor: { id: string; organization_id: string },
  ): Promise<Record<string, any>> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (
      [UserRole.OWNER, UserRole.SUPER_ADMIN, ...PLATFORM_STAFF_ROLES].includes(
        user.role as any,
      )
    ) {
      throw new BadRequestException(
        'Platform accounts must be managed from Platform Team',
      );
    }

    const changes: Record<string, any> = {};
    if (body.status !== undefined) {
      if (!USER_STATUSES.includes(body.status)) {
        throw new BadRequestException(
          `status must be one of: ${USER_STATUSES.join(', ')}`,
        );
      }
      if (id === actor.id && body.status !== 'active') {
        throw new BadRequestException('You cannot deactivate your own account');
      }
      changes.status = body.status;
    }

    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('No updatable fields supplied');
    }

    if (
      changes.status === 'active' &&
      (user.status === 'deleted' || user.deletion_requested_at || user.scheduled_deletion_at)
    ) {
      const restored = await this.privacyDeletion.restoreAccountBySupport(id, actor, 'Restored via status update');
      const orgNames = await this.orgNamesFor([restored.organization_id]);
      return {
        ...restored,
        organization_name: orgNames.get(restored.organization_id) || null,
      };
    }

    const saved = await this.userRepo.manager.transaction(async manager => {
      const current = await lockLifecycleUser(manager, id);
      if (!current) throw new NotFoundException('User not found');
      if ([UserRole.OWNER, UserRole.SUPER_ADMIN, ...PLATFORM_STAFF_ROLES].includes(current.role as any)) {
        throw new BadRequestException('Platform accounts must be managed from Platform Team');
      }
      const before = { role: current.role, status: current.status };
      const revoked = changes.status !== current.status || changes.status !== 'active'
        ? await setUserLifecycleStatus(manager, id, changes.status) : null;
      await this.auditService.log({ organization_id: current.organization_id, actor_user_id: actor.id,
        action: 'user.admin_update', resource_type: 'user', resource_id: id,
        metadata: { before, changes, ...revoked, actor_organization_id: actor.organization_id } }, manager);
      return manager.getRepository(User).findOneByOrFail({ id });
    });

    const orgNames = await this.orgNamesFor([saved.organization_id]);
    return {
      id: saved.id,
      email: saved.email,
      first_name: saved.first_name,
      last_name: saved.last_name,
      role: saved.role,
      status: saved.status,
      organization_id: saved.organization_id,
      organization_name: orgNames.get(saved.organization_id) || null,
    };
  }

  async listDeletionRequests(query: {
    status?: string;
    page?: string | number;
    limit?: string | number;
  }): Promise<Record<string, any>> {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const qb = this.deletionRequestRepo
      .createQueryBuilder('r')
      .where('r.purpose = :purpose', { purpose: 'deletion' });
    if (query.status?.trim()) {
      qb.andWhere('r.status = :status', { status: query.status.trim() });
    }
    const [items, total] = await qb
      .orderBy('r.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    const orgNames = await this.orgNamesFor(
      items.map((r) => r.organization_id).filter(Boolean) as string[],
    );
    return {
      items: items.map((r) => ({
        id: r.id,
        user_id: r.user_id,
        email: r.email,
        organization_id: r.organization_id,
        organization_name: r.organization_id ? orgNames.get(r.organization_id) || null : null,
        status: r.status,
        reason: r.reason,
        feedback: r.feedback,
        scheduled_deletion_at: r.scheduled_deletion_at,
        deletion_applied_at: r.deletion_applied_at,
        permanent_purge_at: r.permanent_purge_at,
        restored_at: r.restored_at,
        restored_by_user_id: r.restored_by_user_id,
        support_note: r.support_note,
        created_at: r.created_at,
        updated_at: r.updated_at,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async restoreUserAccount(
    id: string,
    actor: { id: string; organization_id: string },
    note?: string,
  ): Promise<Record<string, any>> {
    const restored = await this.privacyDeletion.restoreAccountBySupport(id, actor, note);
    const orgNames = await this.orgNamesFor([restored.organization_id]);
    return {
      ...restored,
      organization_name: orgNames.get(restored.organization_id) || null,
    };
  }

  async revokeUserSession(
    userId: string,
    sessionId: string,
    actorId: string,
  ): Promise<{ success: true; session_id: string }> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, user_id: userId, is_active: true },
    });
    if (!session)
      throw new NotFoundException('Active session not found for this user');

    session.is_active = false;
    await this.sessionRepo.save(session);
    await this.auditService.log({
      organization_id:
        session.organization_id ||
        user.organization_id ||
        PLATFORM_ORGANIZATION_ID,
      actor_user_id: actorId,
      action: 'user.session.revoke',
      resource_type: 'session',
      resource_id: session.id,
      metadata: { target_user_id: userId, device_type: session.device_type },
    });
    return { success: true, session_id: session.id };
  }

  async listPlatformTeam(): Promise<Record<string, any>> {
    await this.ensurePlatformTeamOrganization();
    const members = await this.userRepo.find({
      where: [
        {
          organization_id: PLATFORM_ORGANIZATION_ID,
          role: In([...PLATFORM_STAFF_ROLES]),
        },
        { role: UserRole.OWNER },
        { role: UserRole.SUPER_ADMIN },
      ],
      order: { created_at: 'ASC' },
    });
    const invitations = await this.invitationRepo.find({
      where: {
        organization_id: PLATFORM_ORGANIZATION_ID,
        status: 'pending',
      },
      order: { created_at: 'DESC' },
    });
    return {
      members: members.map((member) => ({
        id: member.id,
        email: member.email,
        first_name: member.first_name,
        last_name: member.last_name,
        role:
          (member.role as UserRole) === UserRole.SUPER_ADMIN
            ? UserRole.OWNER
            : member.role,
        status: member.status,
        last_login_at: member.last_login_at,
        created_at: member.created_at,
      })),
      invitations: invitations.map((invitation) => ({
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        expires_at: invitation.expires_at,
        created_at: invitation.created_at,
      })),
      roles: [UserRole.OWNER, ...PLATFORM_STAFF_ROLES],
      role_details: PLATFORM_STAFF_ROLES.map((role) => ({
        role,
        ...PLATFORM_ROLE_DETAILS[role],
      })),
    };
  }

  async invitePlatformTeamMember(
    emailValue: string,
    roleValue: string,
    actorId: string,
  ) {
    const email = String(emailValue ?? '')
      .trim()
      .toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      throw new BadRequestException('A valid email address is required');
    }
    if (!isPlatformStaffRole(roleValue)) {
      throw new BadRequestException(
        `Platform invites must use one of: ${PLATFORM_STAFF_ROLES.join(', ')}`,
      );
    }
    const existingUser = await this.userRepo.findOne({ where: { email } });
    if (existingUser) {
      throw new BadRequestException(
        'This email already has an account. Ask the owner to change its access from Platform Team.',
      );
    }
    const team = await this.ensurePlatformTeamOrganization(actorId);
    const invitation = await this.authService.inviteMember(
      PLATFORM_ORGANIZATION_ID,
      actorId,
      { email, role: roleValue, team_id: team.id },
    );
    await this.auditService.log({
      organization_id: PLATFORM_ORGANIZATION_ID,
      actor_user_id: actorId,
      action: 'platform_team.invite',
      resource_type: 'platform_team_invitation',
      resource_id: invitation.id,
      metadata: { email, role: roleValue },
    });
    return {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expires_at: invitation.expires_at,
      created_at: invitation.created_at,
    };
  }

  async updatePlatformTeamMember(
    userId: string,
    body: { role?: string; status?: string },
    actorId: string,
  ) {
    const member = await this.userRepo.findOne({ where: { id: userId } });
    if (!member) throw new NotFoundException('Platform team member not found');
    const isOwner = [UserRole.OWNER, UserRole.SUPER_ADMIN].includes(
      member.role as UserRole,
    );
    const isPlatformStaff =
      member.organization_id === PLATFORM_ORGANIZATION_ID &&
      isPlatformStaffRole(member.role);
    if (!isOwner && !isPlatformStaff) {
      throw new BadRequestException('This user is not a platform team member');
    }

    const changes: Record<string, any> = {};
    if (body.role !== undefined) {
      if (isOwner && body.role !== (UserRole.OWNER as string)) {
        const owners = await this.userRepo.count({
          where: [{ role: UserRole.OWNER }, { role: UserRole.SUPER_ADMIN }],
        });
        if (owners <= 1)
          throw new BadRequestException('At least one owner must remain');
        if (member.id === actorId)
          throw new BadRequestException(
            'You cannot change your own owner access',
          );
      }
      if (
        body.role !== (UserRole.OWNER as string) &&
        !isPlatformStaffRole(body.role)
      ) {
        throw new BadRequestException(
          'Choose Owner, Platform admin, or Platform viewer',
        );
      }
      if (body.role === (UserRole.OWNER as string) && !isOwner) {
        throw new BadRequestException(
          'A new owner can only be appointed by an existing owner',
        );
      }
      changes.role = body.role;
    }
    if (body.status !== undefined) {
      if (!['active', 'suspended', 'deactivated'].includes(body.status)) {
        throw new BadRequestException('Invalid platform account status');
      }
      if (member.id === actorId && body.status !== 'active') {
        throw new BadRequestException('You cannot deactivate your own account');
      }
      changes.status = body.status;
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('No changes supplied');
    }
    const saved = await this.userRepo.manager.transaction(async manager => {
      const current = await lockLifecycleUser(manager, userId);
      if (!current) throw new NotFoundException('Platform team member not found');
      const before = { role: current.role, status: current.status };
      const revoked = await setUserLifecycleStatus(manager, userId, changes.status ?? current.status, changes.role);
      await this.auditService.log({ organization_id: PLATFORM_ORGANIZATION_ID, actor_user_id: actorId,
        action: 'platform_team.member_update', resource_type: 'user', resource_id: userId,
        metadata: { before, changes, ...revoked } }, manager);
      return manager.getRepository(User).findOneByOrFail({ id: userId });
    });
    return {
      id: saved.id,
      email: saved.email,
      first_name: saved.first_name,
      last_name: saved.last_name,
      role:
        (saved.role as UserRole) === UserRole.SUPER_ADMIN
          ? UserRole.OWNER
          : saved.role,
      status: saved.status,
    };
  }

  async revokePlatformTeamInvitation(invitationId: string, actorId: string) {
    const invitation = await this.invitationRepo.findOne({
      where: {
        id: invitationId,
        organization_id: PLATFORM_ORGANIZATION_ID,
        status: 'pending',
      },
    });
    if (!invitation)
      throw new NotFoundException('Pending platform invitation not found');
    await this.invitationRepo.delete(invitation.id);
    await this.auditService.log({
      organization_id: PLATFORM_ORGANIZATION_ID,
      actor_user_id: actorId,
      action: 'platform_team.invitation_revoke',
      resource_type: 'platform_team_invitation',
      resource_id: invitation.id,
      metadata: { email: invitation.email },
    });
    return { message: 'Platform invitation revoked' };
  }

  private async ensurePlatformTeamOrganization(
    leadUserId?: string,
  ): Promise<Team> {
    let organization = await this.orgRepo.findOne({
      where: { id: PLATFORM_ORGANIZATION_ID },
    });
    if (!organization) {
      organization = this.orgRepo.create({
        id: PLATFORM_ORGANIZATION_ID,
        name: 'IndNetGlobal Platform',
        type: 'Platform',
        status: 'active',
        verification_status: 'verified',
      });
      organization = await this.orgRepo.save(organization);
    }
    let team = await this.teamRepo.findOne({
      where: {
        organization_id: PLATFORM_ORGANIZATION_ID,
        name: PLATFORM_TEAM_NAME,
      },
    });
    if (!team) {
      team = this.teamRepo.create({
        name: PLATFORM_TEAM_NAME,
        description: 'Internal IndNetGlobal product and operations team',
        organization_id: organization.id,
        lead_user_id: leadUserId ?? null,
        is_active: true,
      });
      team = await this.teamRepo.save(team);
    }
    return team;
  }

  // ============================================================
  // Search synonyms
  // ============================================================

  async listSynonyms(query: {
    q?: string;
    scope?: string;
    page?: string | number;
    limit?: string | number;
  }): Promise<Record<string, any>> {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const qb = this.synonymRepo.createQueryBuilder('s');

    if (query.q?.trim()) {
      qb.andWhere('LOWER(s.term) LIKE :q', {
        q: `%${query.q.trim().toLowerCase()}%`,
      });
    }
    if (query.scope?.trim()) {
      qb.andWhere('s.scope = :scope', { scope: query.scope.trim() });
    }

    const [items, total] = await qb
      .orderBy('s.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const orgNames = await this.orgNamesFor(
      items.map((item) => item.organization_id).filter(Boolean),
    );

    return {
      items: items.map((item) => ({
        id: item.id,
        term: item.term,
        synonyms: item.synonyms || [],
        scope: item.scope,
        industry: item.industry,
        organization_id: item.organization_id,
        organization_name: item.organization_id
          ? orgNames.get(item.organization_id) || null
          : null,
        created_at: item.created_at,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async createSharedSynonym(
    body: { term?: string; synonyms?: string[]; scope?: string; industry?: string },
    actor: { id: string; organization_id: string },
  ) {
    if (body.scope !== 'global' && body.scope !== 'industry') {
      throw new BadRequestException('Shared synonyms must use global or industry scope');
    }
    const industry = typeof body.industry === 'string' ? body.industry.trim() : '';
    if (body.scope === 'industry' && (!industry || industry.length > 100)) {
      throw new BadRequestException('A valid industry is required');
    }
    const saved = await this.globalSearch.addSynonym(
      body.term || '', body.synonyms || [], body.scope,
      body.scope === 'industry' ? industry : undefined,
    );
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'search.synonym_upsert',
      resource_type: 'search_synonym',
      resource_id: saved.id,
      metadata: { term: saved.term, scope: saved.scope, industry: saved.industry },
    });
    return saved;
  }

  async deleteSynonym(
    id: string,
    actor: { id: string; organization_id: string },
  ): Promise<{ deleted: boolean }> {
    const synonym = await this.synonymRepo.findOne({ where: { id } });
    if (!synonym) throw new NotFoundException('Synonym not found');
    await this.synonymRepo.remove(synonym);
    await this.auditService.log({
      organization_id: synonym.organization_id || actor.organization_id,
      actor_user_id: actor.id,
      action: 'search.synonym_delete',
      resource_type: 'search_synonym',
      resource_id: id,
      metadata: {
        term: synonym.term,
        scope: synonym.scope,
        organization_id: synonym.organization_id,
      },
    });
    return { deleted: true };
  }

  // ============================================================
  // Global audit log
  // ============================================================

  async listAuditLogs(query: {
    q?: string;
    action?: string;
    organization_id?: string;
    page?: string | number;
    limit?: string | number;
  }): Promise<Record<string, any>> {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const qb = this.auditRepo.createQueryBuilder('a');

    if (query.q?.trim()) {
      qb.andWhere(
        '(LOWER(a.action) LIKE :q OR LOWER(a.resource_type) LIKE :q OR LOWER(a.resource_id) LIKE :q)',
        { q: `%${query.q.trim().toLowerCase()}%` },
      );
    }
    if (query.action?.trim()) {
      qb.andWhere('a.action LIKE :action', {
        action: `${query.action.trim()}%`,
      });
    }
    if (query.organization_id?.trim()) {
      qb.andWhere('a.organization_id = :orgId', {
        orgId: query.organization_id.trim(),
      });
    }

    const [items, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const orgNames = await this.orgNamesFor(
      items.map((item) => item.organization_id),
    );

    return {
      items: items.map((item) => ({
        id: item.id,
        organization_id: item.organization_id,
        organization_name: orgNames.get(item.organization_id) || null,
        actor_user_id: item.actor_user_id,
        action: item.action,
        resource_type: item.resource_type,
        resource_id: item.resource_id,
        metadata: item.metadata,
        created_at: item.created_at,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  // ============================================================
  // Company / user dossiers (complete monitoring views)
  // ============================================================

  /**
   * Full 360° view of one organisation: profile, verification, members,
   * teams, ecosystem connections, subscription, money flow, commerce,
   * logistics, documents, sessions and recent activity. Every section is
   * read straight from the owning tables so the console monitors the same
   * data the workspace itself uses.
   */
  async getOrganizationDossier(id: string): Promise<Record<string, any>> {
    const org = await this.orgRepo.findOne({ where: { id } });
    if (!org) throw new NotFoundException('Organisation not found');

    const [
      memberRows,
      teams,
      connections,
      subscription,
      invoices,
      transactions,
      products,
      inquiries,
      purchaseOrders,
      shipments,
      recentShipments,
      documents,
      recentDocuments,
      geoListings,
      inventoryItems,
      lowStockItems,
      sessions,
      auditLogs,
      companyProfile,
      recentProducts,
      recentInquiries,
      recentPurchaseOrders,
      invoiceCount,
      transactionCount,
      paymentTotals,
    ] = await Promise.all([
      this.userRepo.find({
        where: { organization_id: id },
        order: { created_at: 'ASC' },
      }),
      this.teamRepo.find({
        where: { organization_id: id },
        order: { created_at: 'ASC' },
      }),
      this.connectionRepo.find({
        where: [{ sender_org_id: id }, { receiver_org_id: id }],
        order: { created_at: 'DESC' },
      }),
      this.subscriptionRepo.findOne({ where: { organization_id: id } }),
      this.invoiceRepo.find({
        where: { organization_id: id },
        order: { invoice_date: 'DESC' },
        take: 25,
      }),
      this.transactionRepo.find({
        where: { organization_id: id },
        order: { created_at: 'DESC' },
        take: 25,
      }),
      this.productRepo.count({ where: { organization_id: id } }),
      this.inquiryRepo
        .createQueryBuilder('i')
        .where('i.buyer_org_id = :id OR i.supplier_org_id = :id', { id })
        .getCount(),
      this.poRepo.count({ where: { organization_id: id } }),
      this.shipmentRepo.count({ where: { organization_id: id } }),
      this.shipmentRepo.find({
        where: { organization_id: id },
        order: { created_at: 'DESC' },
        take: 15,
      }),
      this.documentRepo.count({ where: { organization_id: id } }),
      this.documentRepo.find({
        where: { organization_id: id },
        order: { created_at: 'DESC' },
        take: 15,
      }),
      this.geoListingRepo.count({ where: { organization_id: id } }),
      this.inventoryItemRepo
        .createQueryBuilder('item')
        .innerJoin('inventory_warehouses', 'wh', 'wh.id = item.warehouse_id')
        .where('wh.organization_id = :id', { id })
        .getCount(),
      this.inventoryItemRepo
        .createQueryBuilder('item')
        .innerJoin('inventory_warehouses', 'wh', 'wh.id = item.warehouse_id')
        .where('wh.organization_id = :id AND item.status = :low', {
          id,
          low: 'low_stock',
        })
        .getCount(),
      this.sessionRepo.find({
        where: { organization_id: id, is_active: true },
        order: { last_activity_at: 'DESC' },
        take: 25,
        select: [
          'id',
          'user_id',
          'device_type',
          'device_info',
          'ip_address',
          'location',
          'is_active',
          'expires_at',
          'last_activity_at',
          'created_at',
        ],
      }),
      this.auditRepo.find({
        where: { organization_id: id },
        order: { created_at: 'DESC' },
        take: 40,
      }),
      this.companyProfileRepo.findOne({
        where: { org_id: id },
        relations: [
          'addresses',
          'contacts',
          'certifications',
          'documents',
          'bank_details',
          'product_specializations',
          'capabilities',
        ],
      }),
      this.productRepo.find({
        where: { organization_id: id },
        order: { updated_at: 'DESC' },
        take: 25,
        select: [
          'id',
          'name',
          'sku',
          'category_id',
          'base_price',
          'currency',
          'moq',
          'moq_unit',
          'status',
          'is_active',
          'visibility',
          'updated_at',
        ],
      }),
      this.inquiryRepo
        .createQueryBuilder('i')
        .where('i.buyer_org_id = :id OR i.supplier_org_id = :id', { id })
        .orderBy('i.updated_at', 'DESC')
        .take(25)
        .getMany(),
      this.poRepo.find({
        where: { organization_id: id },
        order: { updated_at: 'DESC' },
        take: 25,
      }),
      this.invoiceRepo.count({ where: { organization_id: id } }),
      this.transactionRepo.count({ where: { organization_id: id } }),
      this.transactionRepo
        .createQueryBuilder('t')
        .select(
          "COALESCE(SUM(CASE WHEN t.status = 'completed' THEN t.amount ELSE 0 END), 0)",
          'completed_amount',
        )
        .addSelect(
          "COALESCE(SUM(CASE WHEN t.status IN ('pending', 'partial') THEN t.amount ELSE 0 END), 0)",
          'pending_amount',
        )
        .where('t.organization_id = :id', { id })
        .getRawOne(),
    ]);

    const teamNames = new Map(teams.map((t) => [t.id, t.name]));
    const memberCountByTeam = new Map<string, number>();
    for (const m of memberRows) {
      if (m.team_id) {
        memberCountByTeam.set(
          m.team_id,
          (memberCountByTeam.get(m.team_id) ?? 0) + 1,
        );
      }
    }

    const counterpartyIds = connections.map((c) =>
      c.sender_org_id === id ? c.receiver_org_id : c.sender_org_id,
    );
    const counterpartyNames = await this.orgNamesFor(counterpartyIds);

    return {
      organization: {
        id: org.id,
        name: org.name,
        type: org.type,
        status: org.status,
        verification_status: org.verification_status,
        email: (org as any).email ?? null,
        phone: (org as any).phone ?? null,
        website: (org as any).website ?? null,
        city: (org as any).city ?? null,
        state: (org as any).state ?? null,
        country: (org as any).country ?? null,
        description: (org as any).description ?? null,
        registration_number: (org as any).registration_number ?? null,
        tax_id: (org as any).tax_id ?? null,
        address: (org as any).address ?? null,
        pin_code: (org as any).pin_code ?? null,
        latitude: (org as any).latitude ?? null,
        longitude: (org as any).longitude ?? null,
        // Keep admin dossiers aligned with the latest company profile logo.
        logo_url: companyProfile?.logo_url || (org as any).logo_url || null,
        social_links: (org as any).social_links ?? null,
        is_active: org.is_active,
        created_at: org.created_at,
        updated_at: org.updated_at,
      },
      company_profile: companyProfile
        ? {
            ...companyProfile,
            bank_details: (companyProfile.bank_details ?? []).map((bank) => ({
              id: bank.id,
              bank_name: bank.bank_name,
              branch_name: bank.branch_name,
              ifsc_code: bank.ifsc_code,
              account_number_masked: bank.account_number
                ? `••••${bank.account_number.slice(-4)}`
                : null,
              account_type: bank.account_type,
              account_holder_name: bank.account_holder_name,
              bank_address: bank.bank_address,
              is_primary: bank.is_primary,
              is_active: bank.is_active,
            })),
          }
        : null,
      members: memberRows.map((u) => ({
        id: u.id,
        name: `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim(),
        email: u.email,
        role: u.role,
        status: u.status,
        avatar_url: u.avatar_url ?? null,
        team_id: u.team_id ?? null,
        team_name: u.team_id ? (teamNames.get(u.team_id) ?? null) : null,
        email_verified: u.email_verified,
        created_at: u.created_at,
      })),
      teams: teams.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description ?? null,
        is_active: t.is_active,
        lead_user_id: t.lead_user_id ?? null,
        member_count: memberCountByTeam.get(t.id) ?? 0,
        created_at: t.created_at,
      })),
      connections: connections.map((c) => ({
        id: c.id,
        status: c.status,
        direction: c.sender_org_id === id ? 'outgoing' : 'incoming',
        counterparty_id:
          c.sender_org_id === id ? c.receiver_org_id : c.sender_org_id,
        counterparty_name:
          counterpartyNames.get(
            c.sender_org_id === id ? c.receiver_org_id : c.sender_org_id,
          ) ?? 'Unknown organisation',
        created_at: c.created_at,
        updated_at: c.updated_at,
      })),
      subscription: subscription
        ? {
            plan: subscription.plan,
            status: subscription.status,
            start_date: subscription.start_date ?? null,
            end_date: subscription.end_date ?? null,
            features: subscription.features ?? null,
            limits: subscription.limits ?? null,
            usage: subscription.usage ?? null,
          }
        : null,
      finance: {
        invoices,
        transactions,
        totals: {
          invoice_count: invoiceCount,
          transaction_count: transactionCount,
          completed_amount: Number(paymentTotals?.completed_amount ?? 0),
          pending_amount: Number(paymentTotals?.pending_amount ?? 0),
        },
      },
      commerce: {
        products,
        recent_products: recentProducts,
        inquiries,
        recent_inquiries: recentInquiries,
        purchase_orders: purchaseOrders,
        recent_purchase_orders: recentPurchaseOrders,
        shipments: { total: shipments, recent: recentShipments },
        inventory: { items: inventoryItems, low_stock: lowStockItems },
      },
      documents: { total: documents, recent: recentDocuments },
      geo_listings: geoListings,
      sessions,
      activity: auditLogs,
    };
  }

  /** Full 360° view of one platform user. */
  async getUserDossier(id: string): Promise<Record<string, any>> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    const [org, team, sessions, auditLogs, deletionRequests] = await Promise.all([
      this.orgRepo.findOne({ where: { id: user.organization_id } }),
      user.team_id
        ? this.teamRepo.findOne({ where: { id: user.team_id } })
        : Promise.resolve(null),
      this.sessionRepo.find({
        where: { user_id: id },
        order: { last_activity_at: 'DESC' },
        take: 25,
        select: [
          'id',
          'device_type',
          'device_info',
          'ip_address',
          'location',
          'is_active',
          'expires_at',
          'last_activity_at',
          'created_at',
        ],
      }),
      this.auditRepo.find({
        where: { actor_user_id: id },
        order: { created_at: 'DESC' },
        take: 40,
      }),
      this.deletionRequestRepo.find({
        where: { user_id: id },
        order: { created_at: 'DESC' },
        take: 20,
        select: [
          'id',
          'purpose',
          'status',
          'reason',
          'feedback',
          'scheduled_deletion_at',
          'deletion_applied_at',
          'permanent_purge_at',
          'restored_at',
          'restored_by_user_id',
          'support_note',
          'org_deactivated_with_user',
          'created_at',
        ],
      }),
    ]);

    return {
      user: {
        id: user.id,
        name: `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim(),
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        phone: user.phone ?? null,
        country_code: user.country_code ?? null,
        role: user.role,
        status: user.status,
        avatar_url: user.avatar_url ?? null,
        email_verified: user.email_verified,
        phone_verified: user.phone_verified,
        organization_id: user.organization_id,
        team_id: user.team_id ?? null,
        deletion_requested_at: user.deletion_requested_at ?? null,
        deactivated_at: user.deactivated_at ?? null,
        scheduled_deletion_at: user.scheduled_deletion_at ?? null,
        deletion_applied_at: user.deletion_applied_at ?? null,
        permanent_purge_at: user.permanent_purge_at ?? null,
        deletion_reason: user.deletion_reason ?? null,
        created_at: user.created_at,
        updated_at: user.updated_at,
      },
      organization: org
        ? {
            id: org.id,
            name: org.name,
            type: org.type,
            status: org.status,
            verification_status: org.verification_status,
          }
        : null,
      team: team ? { id: team.id, name: team.name } : null,
      sessions,
      activity: auditLogs,
      deletion_requests: deletionRequests,
    };
  }

  // ============================================================
  // Platform team management
  // ============================================================

  async listTeams(query: {
    q?: string;
    organization_id?: string;
    page?: string | number;
    limit?: string | number;
  }): Promise<Record<string, any>> {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const qb = this.teamRepo
      .createQueryBuilder('team')
      .orderBy('team.created_at', 'DESC')
      .skip(skip)
      .take(limit);
    if (query.organization_id) {
      qb.andWhere('team.organization_id = :organizationId', {
        organizationId: query.organization_id,
      });
    }
    if (query.q && query.q.trim()) {
      qb.andWhere('LOWER(team.name) LIKE :q', {
        q: `%${query.q.trim().toLowerCase()}%`,
      });
    }
    const [teams, total] = await qb.getManyAndCount();

    const orgIds = teams.map((t) => t.organization_id);
    const orgNames = await this.orgNamesFor(orgIds);
    const memberCounts = new Map<string, number>();
    if (teams.length > 0) {
      const rows = await this.userRepo
        .createQueryBuilder('u')
        .select('u.team_id', 'team_id')
        .addSelect('COUNT(*)', 'count')
        .where('u.team_id IN (:...ids)', { ids: teams.map((t) => t.id) })
        .groupBy('u.team_id')
        .getRawMany();
      for (const row of rows) {
        memberCounts.set(row.team_id, Number(row.count) || 0);
      }
    }

    return {
      teams: teams.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description ?? null,
        is_active: t.is_active,
        organization_id: t.organization_id,
        organization_name: orgNames.get(t.organization_id) ?? null,
        lead_user_id: t.lead_user_id ?? null,
        member_count: memberCounts.get(t.id) ?? 0,
        created_at: t.created_at,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async updateTeam(
    id: string,
    body: Record<string, any>,
    actorId: string,
  ): Promise<Record<string, any>> {
    const team = await this.teamRepo.findOne({ where: { id } });
    if (!team) throw new NotFoundException('Team not found');

    const changes: Record<string, any> = {};
    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim()) {
        throw new BadRequestException('Team name cannot be empty');
      }
      changes.name = body.name.trim();
    }
    if (body.description !== undefined) {
      changes.description =
        typeof body.description === 'string' ? body.description.trim() : null;
    }
    if (body.is_active !== undefined) {
      if (typeof body.is_active !== 'boolean') {
        throw new BadRequestException('is_active must be a boolean');
      }
      changes.is_active = body.is_active;
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('No updatable fields supplied');
    }

    const before = { ...team };
    Object.assign(team, changes);
    const saved = await this.teamRepo.save(team);

    await this.auditService.log({
      organization_id: saved.organization_id,
      actor_user_id: actorId,
      action: 'team.admin_update',
      resource_type: 'team',
      resource_id: saved.id,
      metadata: { before, changes },
    });

    return { id: saved.id, name: saved.name, is_active: saved.is_active };
  }

  async listTeamInvitations(teamId: string): Promise<Record<string, any>> {
    const team = await this.teamRepo.findOne({ where: { id: teamId } });
    if (!team) throw new NotFoundException('Team not found');
    const invitations = await this.invitationRepo.find({
      where: {
        organization_id: team.organization_id,
        team_id: team.id,
        status: 'pending',
      },
      order: { created_at: 'DESC' },
    });
    return {
      invitations: invitations.map((invitation) => ({
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        expires_at: invitation.expires_at,
        created_at: invitation.created_at,
      })),
    };
  }

  async inviteTeamMember(
    teamId: string,
    body: { email: string; role: string },
    actorId: string,
  ): Promise<Record<string, any>> {
    const team = await this.teamRepo.findOne({ where: { id: teamId } });
    if (!team) throw new NotFoundException('Team not found');
    if (!team.is_active)
      throw new BadRequestException(
        'Cannot invite members to an inactive team',
      );

    const email = String(body.email ?? '')
      .trim()
      .toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      throw new BadRequestException('A valid email address is required');
    }
    const allowedRoles = [
      UserRole.ORG_ADMIN,
      UserRole.PROCUREMENT_MANAGER,
      UserRole.APPROVER,
      UserRole.FINANCE_VIEWER,
      UserRole.PRODUCT_DESIGNER,
      UserRole.VIEWER,
    ];
    if (!allowedRoles.includes(body.role as UserRole)) {
      throw new BadRequestException('Invalid organization role');
    }

    const invitation = await this.authService.inviteMember(
      team.organization_id,
      actorId,
      { email, role: body.role, team_id: team.id },
    );
    await this.auditService.log({
      organization_id: team.organization_id,
      actor_user_id: actorId,
      action: 'team.admin_invite',
      resource_type: 'team_invitation',
      resource_id: invitation.id,
      metadata: { team_id: team.id, email, role: body.role },
    });
    // Invitation tokens are only delivered through the invitation email.
    return {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expires_at: invitation.expires_at,
      created_at: invitation.created_at,
    };
  }

  async revokeTeamInvitation(
    teamId: string,
    invitationId: string,
    actorId: string,
  ): Promise<{ message: string }> {
    const team = await this.teamRepo.findOne({ where: { id: teamId } });
    if (!team) throw new NotFoundException('Team not found');
    const invitation = await this.invitationRepo.findOne({
      where: {
        id: invitationId,
        organization_id: team.organization_id,
        team_id: team.id,
        status: 'pending',
      },
    });
    if (!invitation)
      throw new NotFoundException('Pending team invitation not found');
    await this.invitationRepo.delete(invitation.id);
    await this.auditService.log({
      organization_id: team.organization_id,
      actor_user_id: actorId,
      action: 'team.admin_revoke_invitation',
      resource_type: 'team_invitation',
      resource_id: invitation.id,
      metadata: { team_id: team.id, email: invitation.email },
    });
    return { message: 'Invitation revoked' };
  }

  // ============================================================
  // Platform ecosystem (organisation-to-organisation connections)
  // ============================================================

  private normalizeConnectionStatus(value: unknown): string {
    const status = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (!['pending', 'accepted', 'rejected'].includes(status)) {
      throw new BadRequestException(
        'status must be one of: pending, accepted, rejected',
      );
    }
    return status;
  }

  async listConnections(query: {
    q?: string;
    status?: string;
    organization_id?: string;
    page?: string | number;
    limit?: string | number;
  }): Promise<Record<string, any>> {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const qb = this.connectionRepo
      .createQueryBuilder('c')
      .orderBy('c.created_at', 'DESC');
    if (query.status && String(query.status).toLowerCase() !== 'all') {
      qb.andWhere('LOWER(c.status) = LOWER(:status)', {
        status: this.normalizeConnectionStatus(query.status),
      });
    }
    if (query.organization_id) {
      qb.andWhere('(c.sender_org_id = :orgId OR c.receiver_org_id = :orgId)', {
        orgId: query.organization_id,
      });
    }
    if (query.q?.trim()) {
      const trimmed = query.q.trim();
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          trimmed,
        );
      if (isUuid) {
        qb.andWhere(
          '(c.id = :searchUuid OR c.sender_org_id = :searchUuid OR c.receiver_org_id = :searchUuid)',
          {
            searchUuid: trimmed,
          },
        );
      } else {
        const matchingOrgs = await this.orgRepo
          .createQueryBuilder('org')
          .select('org.id')
          .where(
            'LOWER(org.name) LIKE :q OR LOWER(org.city) LIKE :q OR LOWER(org.state) LIKE :q OR LOWER(org.country) LIKE :q',
            {
              q: `%${trimmed.toLowerCase()}%`,
            },
          )
          .getMany();
        const matchingIds = matchingOrgs.map((org) => org.id);
        if (matchingIds.length) {
          qb.andWhere(
            '(c.sender_org_id IN (:...matchingIds) OR c.receiver_org_id IN (:...matchingIds))',
            { matchingIds },
          );
        } else {
          qb.andWhere('1 = 0');
        }
      }
    }
    qb.skip(skip).take(limit);
    const [rows, total] = await qb.getManyAndCount();

    const orgMap = await this.orgDetailsFor([
      ...rows.map((r) => r.sender_org_id),
      ...rows.map((r) => r.receiver_org_id),
    ]);

    const connections = rows.map((c) => {
      const sender = orgMap.get(c.sender_org_id);
      const receiver = orgMap.get(c.receiver_org_id);
      return {
        id: c.id,
        status: c.status,
        sender_org_id: c.sender_org_id,
        sender_org_name: sender?.name ?? 'Unknown',
        sender_org_type: sender?.type ?? 'Unknown',
        sender_verification_status: sender?.verification_status ?? 'unverified',
        sender_city: sender?.city ?? null,
        sender_state: sender?.state ?? null,
        sender_country: sender?.country ?? null,
        sender_logo_url: sender?.logo_url ?? null,
        receiver_org_id: c.receiver_org_id,
        receiver_org_name: receiver?.name ?? 'Unknown',
        receiver_org_type: receiver?.type ?? 'Unknown',
        receiver_verification_status:
          receiver?.verification_status ?? 'unverified',
        receiver_city: receiver?.city ?? null,
        receiver_state: receiver?.state ?? null,
        receiver_country: receiver?.country ?? null,
        receiver_logo_url: receiver?.logo_url ?? null,
        created_at: c.created_at,
        updated_at: c.updated_at,
      };
    });

    const statusCounts = await this.getConnectionStatusSummary();
    const summary = {
      total: statusCounts.reduce((acc, curr) => acc + curr.count, 0),
      accepted:
        statusCounts.find((s) => s.status.toLowerCase() === 'accepted')
          ?.count || 0,
      pending:
        statusCounts.find((s) => s.status.toLowerCase() === 'pending')?.count ||
        0,
      rejected:
        statusCounts.find((s) => s.status.toLowerCase() === 'rejected')
          ?.count || 0,
    };

    return {
      connections,
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
      summary,
    };
  }

  private missingOrganization(id: string) {
    return {
      id,
      name: 'Deleted organisation',
      type: 'Unknown',
      verification_status: 'unverified',
      city: null,
      state: null,
      country: null,
      logo_url: null,
      is_active: false,
      website: null,
      description: null,
    };
  }

  async getConnectionDetail(id: string): Promise<Record<string, any>> {
    const connection = await this.connectionRepo.findOne({ where: { id } });
    if (!connection) throw new NotFoundException('Connection not found');

    const orgMap = await this.orgDetailsFor([
      connection.sender_org_id,
      connection.receiver_org_id,
    ]);

    const sender =
      orgMap.get(connection.sender_org_id) ??
      this.missingOrganization(connection.sender_org_id);
    const receiver =
      orgMap.get(connection.receiver_org_id) ??
      this.missingOrganization(connection.receiver_org_id);

    const [
      senderMembers,
      receiverMembers,
      senderProducts,
      receiverProducts,
      exchangedInquiries,
      exchangedOrders,
      timelineRows,
    ] = await Promise.all([
      this.userRepo.count({
        where: { organization_id: connection.sender_org_id },
      }),
      this.userRepo.count({
        where: { organization_id: connection.receiver_org_id },
      }),
      this.productRepo.count({
        where: { organization_id: connection.sender_org_id },
      }),
      this.productRepo.count({
        where: { organization_id: connection.receiver_org_id },
      }),
      this.inquiryRepo.count({
        where: [
          {
            buyer_org_id: connection.sender_org_id,
            supplier_org_id: connection.receiver_org_id,
          },
          {
            buyer_org_id: connection.receiver_org_id,
            supplier_org_id: connection.sender_org_id,
          },
        ],
      }),
      this.poRepo.count({
        where: [
          {
            organization_id: connection.sender_org_id,
            supplier_id: connection.receiver_org_id,
          },
          {
            organization_id: connection.receiver_org_id,
            supplier_id: connection.sender_org_id,
          },
        ],
      }),
      this.auditRepo.find({
        where: {
          resource_type: 'organization_connection',
          resource_id: connection.id,
        },
        order: { created_at: 'DESC' },
        take: 20,
      }),
    ]);

    const actorIds = Array.from(
      new Set(
        timelineRows
          .map((row) => row.actor_user_id)
          .filter((id): id is string => !!id),
      ),
    );
    const actors = actorIds.length
      ? await this.userRepo.find({
          where: { id: In(actorIds) },
          select: ['id', 'first_name', 'last_name', 'email'],
        })
      : [];
    const actorNames = new Map(
      actors.map((actor) => [
        actor.id,
        `${actor.first_name || ''} ${actor.last_name || ''}`.trim() ||
          actor.email,
      ]),
    );

    return {
      id: connection.id,
      status: connection.status,
      created_at: connection.created_at,
      updated_at: connection.updated_at,
      sender: {
        ...sender,
        member_count: senderMembers,
        product_count: senderProducts,
      },
      receiver: {
        ...receiver,
        member_count: receiverMembers,
        product_count: receiverProducts,
      },
      activity: {
        exchanged_inquiries: exchangedInquiries,
        exchanged_orders: exchangedOrders,
      },
      timeline: timelineRows.map((row) => ({
        id: row.id,
        action: row.action,
        actor_user_id: row.actor_user_id || null,
        actor_name: row.actor_user_id
          ? actorNames.get(row.actor_user_id) || null
          : 'System',
        metadata: row.metadata || null,
        created_at: row.created_at,
      })),
    };
  }

  /**
   * Platform moderation of an organisation connection must reach the tenant
   * users who can act on it, not just the audit log. Notifications and live
   * socket updates are best-effort so moderation never fails because of them.
   */
  private async notifyConnectionModeration(
    connection: OrganizationConnection,
    previousStatus: string,
    action: 'status' | 'deleted' = 'status',
    options: { emitRealtime?: boolean } = {},
  ): Promise<void> {
    try {
      const organizationIds = [
        connection.sender_org_id,
        connection.receiver_org_id,
      ];
      const organizations = await this.orgRepo.find({
        where: { id: In(organizationIds) },
        select: ['id', 'name'],
      });
      const names = new Map(
        organizations.map((organization) => [
          organization.id,
          organization.name,
        ]),
      );
      const members = await this.userRepo.find({
        where: { organization_id: In(organizationIds), status: 'active' },
        select: ['id', 'organization_id', 'role'],
      });
      const admins = members.filter((member) =>
        ['org_admin', 'workspace_owner', 'owner', 'super_admin'].includes(
          String(member.role || '').toLowerCase(),
        ),
      );
      const recipients = admins.length ? admins : members;

      for (const recipient of recipients) {
        const partnerOrgId =
          recipient.organization_id === connection.sender_org_id
            ? connection.receiver_org_id
            : connection.sender_org_id;
        const partnerName = names.get(partnerOrgId) || 'another company';
        let title: string;
        let body: string;
        let type: string;
        if (action === 'deleted') {
          title = 'Partnership removed';
          body = `Platform moderation removed your connection with ${partnerName}.`;
          type = 'connection_removed';
        } else if (connection.status === 'accepted') {
          title = 'Partnership approved';
          body = `Platform moderation approved your connection with ${partnerName}.`;
          type = 'connection_accepted';
        } else if (connection.status === 'rejected') {
          title = 'Partnership declined';
          body = `Platform moderation declined your connection with ${partnerName}.`;
          type = 'connection_rejected';
        } else {
          title = 'Partnership reopened for review';
          body = `Platform moderation reopened your connection with ${partnerName}.`;
          type = 'connection_pending';
        }
        await this.notificationService.sendInApp(recipient.id, {
          title,
          body,
          type,
          action: '/workspace/connections',
        });
      }

      for (const organizationId of organizationIds) {
        if (options.emitRealtime !== false) {
          this.realtime.emitOrgEvent(organizationId, 'connection:update', {
            id: connection.id,
            status: action === 'deleted' ? 'deleted' : connection.status,
            previous_status: previousStatus,
          });
        }
      }
    } catch (error: any) {
      this.logger.warn(
        `Connection moderation notification failed: ${error?.message || error}`,
      );
    }
  }

  async updateConnectionStatus(
    id: string,
    status: string,
    actorId: string,
  ): Promise<Record<string, any>> {
    const normalizedStatus = this.normalizeConnectionStatus(status);
    const connection = await this.connectionRepo.findOne({ where: { id } });
    if (!connection) throw new NotFoundException('Connection not found');

    const previousStatus = connection.status;
    connection.status = normalizedStatus;
    const saved = await this.connectionRepo.save(connection);

    await this.auditService.log({
      organization_id: saved.sender_org_id,
      actor_user_id: actorId,
      action: 'connection.admin_update_status',
      resource_type: 'organization_connection',
      resource_id: saved.id,
      metadata: { status: normalizedStatus },
    });
    // Status changes are the only reason to alert the companies; an idempotent
    // save should not send a duplicate notification.
    if (previousStatus !== saved.status) {
      await this.notifyConnectionModeration(saved, previousStatus);
    }

    return { id: saved.id, status: saved.status };
  }

  async deleteConnection(
    id: string,
    actorId: string,
  ): Promise<{ success: boolean; id: string }> {
    const connection = await this.connectionRepo.findOne({ where: { id } });
    if (!connection) throw new NotFoundException('Connection not found');

    await this.connectionRepo.delete({ id });

    await this.auditService.log({
      organization_id: connection.sender_org_id,
      actor_user_id: actorId,
      action: 'connection.admin_delete',
      resource_type: 'organization_connection',
      resource_id: id,
      metadata: {
        sender_org_id: connection.sender_org_id,
        receiver_org_id: connection.receiver_org_id,
        previous_status: connection.status,
      },
    });
    await this.notifyConnectionModeration(
      connection,
      connection.status,
      'deleted',
    );

    return { success: true, id };
  }

  async bulkUpdateConnectionStatus(
    ids: string[],
    status: string,
    actorId: string,
  ): Promise<{ updated: number; status: string }> {
    const normalizedStatus = this.normalizeConnectionStatus(status);
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new BadRequestException(
        'ids must be a non-empty array of connection IDs',
      );
    }
    if (ids.length > 200) {
      throw new BadRequestException(
        'A bulk update accepts at most 200 connection IDs',
      );
    }

    const connections = await this.connectionRepo.find({
      where: { id: In(ids) },
    });
    const previousStatuses = new Map(
      connections.map((conn) => [conn.id, conn.status]),
    );

    for (const conn of connections) {
      conn.status = normalizedStatus;
    }
    await this.connectionRepo.save(connections);

    const changed = connections.filter(
      (conn) => previousStatuses.get(conn.id) !== normalizedStatus,
    );

    for (const conn of connections) {
      await this.auditService.log({
        organization_id: conn.sender_org_id,
        actor_user_id: actorId,
        action: 'connection.admin_bulk_update_status',
        resource_type: 'organization_connection',
        resource_id: conn.id,
        metadata: { status: normalizedStatus },
      });
    }
    for (const conn of changed) {
      await this.notifyConnectionModeration(
        conn,
        previousStatuses.get(conn.id) || 'unknown',
        'status',
        { emitRealtime: false },
      );
    }

    // One realtime signal per affected organisation instead of one per row.
    const organizationIds = new Set<string>();
    for (const conn of changed) {
      organizationIds.add(conn.sender_org_id);
      organizationIds.add(conn.receiver_org_id);
    }
    for (const organizationId of organizationIds) {
      this.realtime.emitOrgEvent(organizationId, 'connection:update', {
        bulk: true,
        status: normalizedStatus,
        count: changed.length,
      });
    }

    return { updated: connections.length, status: normalizedStatus };
  }

  // ============================================================
  // Platform payments monitoring
  // ============================================================

  async listPayments(query: {
    q?: string;
    status?: string;
    organization_id?: string;
    page?: string | number;
    limit?: string | number;
  }): Promise<Record<string, any>> {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const qb = this.transactionRepo
      .createQueryBuilder('txn')
      .orderBy('txn.created_at', 'DESC')
      .skip(skip)
      .take(limit);
    if (query.status) {
      qb.andWhere('LOWER(txn.status) = LOWER(:status)', {
        status: String(query.status).trim(),
      });
    }
    if (query.organization_id) {
      qb.andWhere('txn.organization_id = :orgId', {
        orgId: query.organization_id,
      });
    }
    if (query.q && query.q.trim()) {
      qb.andWhere(
        '(LOWER(txn.transaction_reference) LIKE :q OR LOWER(txn.reference) LIKE :q OR LOWER(txn.bank_reference) LIKE :q)',
        { q: `%${query.q.trim().toLowerCase()}%` },
      );
    }
    const [rows, total] = await qb.getManyAndCount();
    const orgNames = await this.orgNamesFor(rows.map((r) => r.organization_id));

    const totals = await this.transactionRepo
      .createQueryBuilder('txn')
      .select('txn.status', 'status')
      .addSelect('COALESCE(SUM(txn.amount), 0)', 'amount')
      .addSelect('COUNT(*)', 'count')
      .groupBy('txn.status')
      .getRawMany();

    return {
      transactions: rows.map((t) => ({
        id: t.id,
        organization_id: t.organization_id,
        organization_name: orgNames.get(t.organization_id) ?? 'Unknown',
        amount: Number(t.amount || 0),
        currency: t.currency,
        payment_method: t.payment_method,
        transaction_type: t.transaction_type,
        transaction_reference: t.transaction_reference,
        status: t.status,
        payment_date: t.payment_date ?? null,
        created_at: t.created_at,
      })),
      summary: totals.map((t) => ({
        status: t.status,
        count: Number(t.count) || 0,
        amount: Number(t.amount) || 0,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  // ============================================================
  // Helpers
  // ============================================================

  private async memberCountsFor(
    organizationIds: string[],
  ): Promise<Map<string, number>> {
    const unique = Array.from(new Set(organizationIds.filter(Boolean)));
    if (unique.length === 0) return new Map();
    const rows = await this.userRepo
      .createQueryBuilder('u')
      .select('u.organization_id', 'organization_id')
      .addSelect('COUNT(*)', 'count')
      .where('u.organization_id IN (:...ids)', { ids: unique })
      .groupBy('u.organization_id')
      .getRawMany();
    return new Map(
      rows.map((row) => [row.organization_id, Number(row.count) || 0]),
    );
  }

  private async orgNamesFor(
    organizationIds: Array<string | null | undefined>,
  ): Promise<Map<string, string>> {
    const unique = Array.from(
      new Set(organizationIds.filter((id): id is string => !!id)),
    );
    if (unique.length === 0) return new Map();
    const orgs = await this.orgRepo.find({
      where: { id: In(unique) },
      select: ['id', 'name'],
    });
    return new Map(orgs.map((org) => [org.id, org.name]));
  }

  private async orgDetailsFor(
    organizationIds: Array<string | null | undefined>,
  ): Promise<
    Map<
      string,
      {
        id: string;
        name: string;
        type: string;
        verification_status: string;
        city: string | null;
        state: string | null;
        country: string | null;
        logo_url: string | null;
        is_active: boolean;
      }
    >
  > {
    const unique = Array.from(
      new Set(organizationIds.filter((id): id is string => !!id)),
    );
    if (unique.length === 0) return new Map();
    const orgs = await this.orgRepo.find({
      where: { id: In(unique) },
      select: [
        'id',
        'name',
        'type',
        'verification_status',
        'city',
        'state',
        'country',
        'logo_url',
        'is_active',
      ],
    });
    return new Map(
      orgs.map((org) => [
        org.id,
        {
          id: org.id,
          name: org.name,
          type: org.type,
          verification_status: org.verification_status,
          city: org.city || null,
          state: org.state || null,
          country: org.country || null,
          logo_url: org.logo_url || null,
          is_active: org.is_active,
        },
      ]),
    );
  }
  // ============================================================
  // Dynamic Feature Flag Management
  // ============================================================

  async getFeatureFlags() {
    return this.platformFlags.list();
  }

  async updateFeatureFlag(key: string, enabled: boolean, actorId: string) {
    const flag = await this.platformFlags.setEnabled(key, enabled, actorId);
    await this.auditService.log({
      organization_id: PLATFORM_ORGANIZATION_ID,
      actor_user_id: actorId,
      action: 'feature_flag.update',
      resource_type: 'feature_flag',
      resource_id: key,
      metadata: { key, enabled: Boolean(enabled) },
    });
    return flag;
  }

  async resetFeatureFlags(actorId: string) {
    const flags = await this.platformFlags.reset(actorId);
    await this.auditService.log({
      organization_id: PLATFORM_ORGANIZATION_ID,
      actor_user_id: actorId,
      action: 'feature_flag.reset',
      resource_type: 'feature_flag',
      resource_id: 'all',
      metadata: { action: 'reset_to_defaults' },
    });
    return flags;
  }

  // ============================================================
  // Organization Notification Broadcasts
  // ============================================================

  private broadcastRecipientQuery(audience: string) {
    const qb = this.userRepo
      .createQueryBuilder('u')
      .innerJoin(Organization, 'org', 'org.id = u.organization_id')
      .where('u.status = :status', { status: 'active' });
    if (audience === 'suppliers') {
      qb.andWhere('LOWER(org.type) IN (:...types)', {
        types: ['supplier', 'manufacturer', 'distributor', 'exporter'],
      });
    } else if (audience === 'buyers') {
      qb.andWhere('LOWER(org.type) = :type', { type: 'buyer' });
    } else if (audience === 'verified') {
      qb.andWhere('LOWER(org.verification_status) = :verified', {
        verified: 'verified',
      });
    }
    return qb;
  }

  async listBroadcasts() {
    return this.broadcastRepo.find({
      order: { created_at: 'DESC' },
      take: 200,
    });
  }

  async getBroadcastAudienceCount(audience: string) {
    const row = await this.broadcastRecipientQuery(audience)
      .select('COUNT(DISTINCT u.organization_id)', 'org_count')
      .addSelect('COUNT(u.id)', 'recipients')
      .getRawOne();
    return {
      audience,
      org_count: Number(row?.org_count ?? 0),
      estimated_recipients: Number(row?.recipients ?? 0),
    };
  }

  /**
   * Shared query behind the recipient directory and "select every match"
   * broadcasts, so the list an operator sees is exactly the set that receives
   * the alert. Only active members are considered.
   */
  private recipientDirectoryQuery(params: {
    search?: string;
    role?: string;
    organization_id?: string;
    verified?: string;
    plan?: string;
  }) {
    const qb = this.userRepo
      .createQueryBuilder('u')
      .innerJoin(Organization, 'org', 'org.id = u.organization_id')
      .leftJoin(Subscription, 'sub', 'sub.organization_id = u.organization_id')
      .where('u.status = :status', { status: 'active' });

    const search = (params.search || '').trim();
    if (search) {
      // `%` and `_` are escape characters in LIKE; strip them so an operator
      // cannot accidentally widen the match.
      const term = `%${search.toLowerCase().replace(/[%_\\]/g, '')}%`;
      qb.andWhere(
        new Brackets((where) => {
          where
            .where('LOWER(u.email) LIKE :term', { term })
            .orWhere('LOWER(u.first_name) LIKE :term', { term })
            .orWhere('LOWER(u.last_name) LIKE :term', { term })
            .orWhere('LOWER(org.name) LIKE :term', { term });
        }),
      );
    }
    if (params.role === 'owner_admin') {
      qb.andWhere('LOWER(u.role) IN (:...ownerRoles)', {
        ownerRoles: ['owner', 'org_admin', 'workspace_owner'],
      });
    } else if (params.role) {
      qb.andWhere('LOWER(u.role) = :role', {
        role: String(params.role).toLowerCase(),
      });
    }
    if (params.organization_id) {
      qb.andWhere('u.organization_id = :orgId', {
        orgId: params.organization_id,
      });
    }
    if (params.verified === 'verified') {
      qb.andWhere('LOWER(org.verification_status) = :verified', {
        verified: 'verified',
      });
    } else if (params.verified === 'unverified') {
      qb.andWhere("LOWER(COALESCE(org.verification_status, '')) <> :verified", {
        verified: 'verified',
      });
    }
    if (params.plan === 'free') {
      qb.andWhere(
        "(sub.plan IS NULL OR sub.plan = 'free' OR LOWER(COALESCE(sub.status, '')) NOT IN ('active', 'trial'))",
      );
    } else if (params.plan === 'paid') {
      qb.andWhere(
        "sub.plan IS NOT NULL AND sub.plan <> 'free' AND LOWER(COALESCE(sub.status, '')) IN ('active', 'trial')",
      );
    } else if (params.plan) {
      qb.andWhere('sub.plan = :plan', { plan: params.plan });
    }
    return qb;
  }

  /**
   * Searchable recipient directory for hand-picked broadcasts. Only active
   * members are listed; every filter narrows the same query used for sending.
   */
  async listBroadcastRecipients(params: {
    search?: string;
    role?: string;
    organization_id?: string;
    verified?: string;
    plan?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Math.floor(Number(params.page) || 1));
    const limit = Math.min(
      200,
      Math.max(1, Math.floor(Number(params.limit) || 50)),
    );
    const qb = this.recipientDirectoryQuery(params);

    const total = await qb.getCount();
    const rows = await qb
      .select('u.id', 'id')
      .addSelect('u.first_name', 'first_name')
      .addSelect('u.last_name', 'last_name')
      .addSelect('u.email', 'email')
      .addSelect('u.role', 'role')
      .addSelect('u.organization_id', 'organization_id')
      .addSelect('org.name', 'organization_name')
      .addSelect('org.type', 'organization_type')
      .addSelect('org.verification_status', 'verification_status')
      .addSelect('sub.plan', 'plan')
      .orderBy('org.name', 'ASC')
      .addOrderBy('u.role', 'ASC')
      .addOrderBy('u.first_name', 'ASC')
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany();

    return {
      items: rows.map((row) => ({
        id: row.id,
        first_name: row.first_name || null,
        last_name: row.last_name || null,
        email: row.email,
        role: row.role,
        organization_id: row.organization_id,
        organization_name: row.organization_name || 'Unknown organisation',
        organization_type: row.organization_type || null,
        verified:
          String(row.verification_status || '').toLowerCase() === 'verified',
        plan: row.plan || 'free',
      })),
      total,
      page,
      limit,
    };
  }

  async createBroadcast(
    data: {
      title: string;
      message: string;
      priority?: string;
      audience?: string;
      channel?: string;
      recipient_ids?: string[];
      custom_emails?: string[] | string;
      select_all?: boolean;
      recipient_filters?: {
        search?: string;
        role?: string;
        organization_id?: string;
        verified?: string;
        plan?: string;
      };
    },
    actorId: string,
  ) {
    if (
      typeof data?.title !== 'string' ||
      !data.title.trim() ||
      typeof data?.message !== 'string' ||
      !data.message.trim()
    ) {
      throw new BadRequestException('title and message are required');
    }
    const priority = data.priority || 'normal';
    const channel = data.channel || 'in_app';
    if (!['in_app', 'email', 'both'].includes(channel)) {
      throw new BadRequestException('Unknown broadcast channel');
    }
    if (!['low', 'normal', 'high', 'urgent'].includes(priority)) {
      throw new BadRequestException('Unknown broadcast priority');
    }

    // Hand-picked recipients take precedence over the segment selector.
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const rawIds = Array.isArray(data.recipient_ids) ? data.recipient_ids : [];
    const validIds = rawIds.filter(
      (value): value is string =>
        typeof value === 'string' && uuidPattern.test(value),
    );
    if (validIds.length !== rawIds.length) {
      throw new BadRequestException('One or more recipient ids are invalid');
    }
    const ids = [...new Set(validIds)];
    if (ids.length > 500) {
      throw new BadRequestException(
        'A broadcast can target at most 500 selected members',
      );
    }
    const rawEmails = Array.isArray(data.custom_emails)
      ? data.custom_emails.join(',')
      : typeof data.custom_emails === 'string'
        ? data.custom_emails
        : '';
    const emailTokens = rawEmails
      .split(/[\s,;]+/)
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
    const invalidEmail = emailTokens.find(
      (value) => !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value),
    );
    if (invalidEmail) {
      throw new BadRequestException(`Invalid email address: ${invalidEmail}`);
    }
    const customEmails = [...new Set(emailTokens)];
    if (customEmails.length > 50) {
      throw new BadRequestException(
        'At most 50 additional email addresses are allowed',
      );
    }
    const isCustom =
      ids.length > 0 || customEmails.length > 0 || data.select_all === true;
    const audience = isCustom ? 'custom' : data.audience || 'all';
    if (
      !isCustom &&
      !['all', 'buyers', 'suppliers', 'verified'].includes(audience)
    ) {
      throw new BadRequestException('Unknown broadcast audience');
    }
    if (channel === 'in_app' && customEmails.length > 0) {
      throw new BadRequestException(
        'Additional email addresses need the Email or In-App + Email channel',
      );
    }

    // Resolve the real audience; the old implementation counted a heuristic
    // and then dispatched to every active user regardless of the filter.
    let recipients: Array<{
      id: string;
      email: string;
      first_name?: string;
      organization_id?: string;
    }>;
    if (data.select_all === true) {
      // "Select every match": resolve ids server-side with the exact filters
      // the operator saw, so a directory larger than one page can still be
      // reached without shipping thousands of ids from the browser.
      const filters =
        data.recipient_filters && typeof data.recipient_filters === 'object'
          ? data.recipient_filters
          : {};
      recipients = await this.recipientDirectoryQuery(filters)
        .select(['u.id', 'u.email', 'u.first_name', 'u.organization_id'])
        .orderBy('u.id', 'ASC')
        .limit(5000)
        .getMany();
      if (recipients.length === 0 && customEmails.length === 0) {
        throw new BadRequestException(
          'No active members match the selected filters',
        );
      }
    } else if (isCustom) {
      recipients = ids.length
        ? await this.userRepo.find({
            where: { id: In(ids), status: 'active' },
          })
        : [];
    } else {
      recipients = await this.broadcastRecipientQuery(audience)
        .select(['u.id', 'u.email', 'u.first_name', 'u.organization_id'])
        .getMany();
    }

    const userEmails = recipients
      .map((user) => String(user.email || '').toLowerCase())
      .filter(Boolean);
    const userEmailSet = new Set(userEmails);
    const extraCustomEmails = customEmails.filter(
      (email) => !userEmailSet.has(email),
    );
    let emailTargets = [...userEmailSet, ...extraCustomEmails];
    const recipientCount = isCustom
      ? recipients.length + extraCustomEmails.length
      : recipients.length;

    // Routine announcements honour a member's explicit email opt-out; urgent
    // operational alerts always reach the mailbox. Custom addresses are
    // supplied deliberately by the operator and are never filtered.
    let preferenceOptOuts = 0;
    if (
      ['email', 'both'].includes(channel) &&
      !['high', 'urgent'].includes(priority) &&
      userEmailSet.size > 0
    ) {
      const memberRows = await this.userRepo.find({
        where: { id: In(recipients.map((user) => user.id)) },
        select: ['id', 'email', 'preferences'],
      });
      const optedOut = new Set(
        memberRows
          .filter(
            (user) => user.preferences?.notifications?.email_enabled === false,
          )
          .map((user) => String(user.email || '').toLowerCase()),
      );
      if (optedOut.size > 0) {
        preferenceOptOuts = optedOut.size;
        emailTargets = emailTargets.filter((email) => !optedOut.has(email));
      }
    }

    const actor = await this.userRepo.findOne({ where: { id: actorId } });
    const authorName = actor
      ? `${actor.first_name} ${actor.last_name}`.trim()
      : 'Platform Admin';

    const record = this.broadcastRepo.create({
      id: `bc-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      title: data.title.trim(),
      message: data.message.trim(),
      priority,
      audience,
      channel,
      sent_by: actorId,
      author_name: authorName,
      recipient_count: recipientCount,
    });
    // Persist before dispatch so the history survives a mail/queue failure.
    const savedRecord = await this.broadcastRepo.save(record);
    const recordView = {
      ...savedRecord,
      created_at: savedRecord.created_at.toISOString(),
    };

    if (recipients.length > 0 && ['in_app', 'both'].includes(channel)) {
      // Bulk-insert in chunks so a large audience cannot exceed the driver's
      // parameter limit; each chunk is independent and best-effort.
      for (let index = 0; index < recipients.length; index += 500) {
        const chunk = recipients.slice(index, index + 500);
        const rows = chunk.map((u) => ({
          id: randomUUID(),
          user_id: u.id,
          type: 'platform_broadcast',
          title: record.title,
          body: record.message,
          priority: record.priority,
          is_read: false,
          // Pass the object: the simple-json column transformer encodes it
          // once. Pre-stringifying produced a doubly encoded JSON value.
          action_data: {
            broadcast_id: record.id,
            action: '/workspace/notifications?tab=announcements',
          },
          created_at: new Date(),
        }));
        try {
          await this.orgRepo.manager
            .createQueryBuilder()
            .insert()
            .into('notifications')
            .values(rows)
            .execute();
          // Push each stored row so open consoles show the broadcast without
          // waiting for the periodic notification poll.
          for (const row of rows) {
            try {
              this.realtime.emitNotification(row.user_id, row);
            } catch (realtimeError) {
              this.logger.warn(
                `Broadcast realtime push failed: ${(realtimeError as Error).message}`,
              );
            }
          }
        } catch (err) {
          this.logger.warn(
            `Broadcast in-app chunk failed: ${(err as Error).message}`,
          );
        }
      }
    }

    if (emailTargets.length > 0 && ['email', 'both'].includes(channel)) {
      // One private email per recipient, paced against the provider limit and
      // dispatched after the response: a large audience would otherwise hold
      // the admin request open long enough for proxies to time out.
      void this.dispatchBroadcastEmails(
        record.id,
        emailTargets,
        record.title,
        record.message,
        actorId,
        { audience, channel, recipientCount },
      );
    }

    await this.auditService.log({
      organization_id: PLATFORM_ORGANIZATION_ID,
      actor_user_id: actorId,
      action: 'broadcast.create',
      resource_type: 'broadcast',
      resource_id: record.id,
      metadata: {
        title: record.title,
        audience,
        channel,
        recipient_count: recipientCount,
        selected_members: recipients.length,
        select_all_matching: data.select_all === true,
        custom_emails: extraCustomEmails.length,
        email_preference_opt_outs: preferenceOptOuts,
        email_targets: ['email', 'both'].includes(channel)
          ? emailTargets.length
          : 0,
      },
    });

    return recordView;
  }

  /**
   * Background email fan-out for a saved broadcast. Delivery rows are written
   * per recipient by NotificationService; the aggregate lands in the audit
   * trail so operators can see how many messages actually left the platform.
   */
  private async dispatchBroadcastEmails(
    broadcastId: string,
    recipients: string[],
    subject: string,
    message: string,
    actorId: string,
    context: { audience: string; channel: string; recipientCount: number },
  ) {
    try {
      const result = await this.notificationService.sendEmailToEach(
        recipients,
        subject,
        { text: message },
      );
      await this.auditService.log({
        organization_id: PLATFORM_ORGANIZATION_ID,
        actor_user_id: actorId,
        action: 'broadcast.email_result',
        resource_type: 'broadcast',
        resource_id: broadcastId,
        metadata: {
          ...context,
          email_sent: result.sent,
          email_failed: result.failed,
        },
      });
    } catch (err) {
      this.logger.warn(
        `Broadcast ${broadcastId} email dispatch failed: ${(err as Error).message}`,
      );
      try {
        await this.auditService.log({
          organization_id: PLATFORM_ORGANIZATION_ID,
          actor_user_id: actorId,
          action: 'broadcast.email_result',
          resource_type: 'broadcast',
          resource_id: broadcastId,
          metadata: {
            ...context,
            email_sent: 0,
            email_failed: recipients.length,
            error: (err as Error).message,
          },
        });
      } catch {
        // Audit failures must not crash the background task.
      }
    }
  }

  // ============================================================
  // Per-Company Subscription Override
  // ============================================================

  async overrideCompanySubscription(
    orgId: string,
    data: {
      plan_id?: string;
      status?: string;
      expires_in_days?: number;
      notes?: string;
    },
    actorId: string,
  ) {
    const org = await this.orgRepo.findOne({ where: { id: orgId } });
    if (!org) throw new NotFoundException('Organisation not found');

    const ALLOWED_PLANS = SUBSCRIPTION_PLANS;
    const ALLOWED_STATUSES = SUBSCRIPTION_STATUSES;
    if (typeof data?.plan_id !== 'string' || !data.plan_id.trim()) {
      throw new BadRequestException('plan_id is required');
    }
    const planName = data.plan_id.trim().toLowerCase();
    if (!ALLOWED_PLANS.includes(planName)) {
      throw new BadRequestException(
        `Plan must be one of: ${ALLOWED_PLANS.join(', ')}`,
      );
    }
    const status =
      typeof data.status === 'string' && data.status.trim()
        ? data.status.trim().toLowerCase()
        : 'active';
    if (!ALLOWED_STATUSES.includes(status)) {
      throw new BadRequestException(
        `Status must be one of: ${ALLOWED_STATUSES.join(', ')}`,
      );
    }
    const durationDays = data.expires_in_days ?? 365;
    if (
      !Number.isInteger(durationDays) ||
      durationDays < 1 ||
      durationDays > 3650
    ) {
      throw new BadRequestException(
        'expires_in_days must be a whole number between 1 and 3650',
      );
    }

    let sub = await this.subscriptionRepo.findOne({
      where: { organization_id: orgId },
    });
    const nowStr = new Date().toISOString().slice(0, 10);
    const endDateStr = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const billing = {
      ...(sub.billing || {}),
      plan_id: planName,
      amount: 0,
      currency: sub.billing?.currency || 'INR',
      interval: sub.billing?.interval || ('monthly' as const),
      next_billing_date: endDateStr,
      // Without this marker the entitlement normaliser would treat a
      // platform-granted paid plan as unpaid and downgrade it to free.
      manual_override: planName !== 'free',
      override_by: actorId,
      override_at: new Date().toISOString(),
      override_notes:
        typeof data.notes === 'string' ? data.notes.slice(0, 500) : undefined,
      pending_payment: undefined,
    };

    if (!sub) {
      sub = this.subscriptionRepo.create({
        organization_id: orgId,
        plan: planName,
        status,
        start_date: nowStr,
        end_date: endDateStr,
        features: PLAN_FEATURES[planName],
        limits: PLAN_LIMITS[planName],
        billing,
      });
    } else {
      sub.plan = planName;
      sub.status = status;
      // A manual override restarts the billing window from today and keeps the
      // plan limits in sync, otherwise the workspace keeps stale entitlements.
      sub.start_date = nowStr;
      sub.end_date = endDateStr;
      sub.features = PLAN_FEATURES[planName];
      sub.limits = PLAN_LIMITS[planName];
      sub.billing = billing;
    }

    const saved = await this.subscriptionRepo.save(sub);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'subscription.admin_override',
      resource_type: 'subscription',
      resource_id: saved.id,
      metadata: {
        plan: saved.plan,
        status: saved.status,
        end_date: saved.end_date,
        notes: data.notes,
      },
    });

    return {
      success: true,
      subscription: saved,
      organization_name: org.name,
    };
  }

  // ============================================================
  // Platform Analytics Console Aggregations
  // ============================================================

  async getPlatformAnalytics() {
    const [
      totalInquiries,
      totalPOs,
      totalProducts,
      totalTransactions,
      orgsCount,
      usersCount,
    ] = await Promise.all([
      this.inquiryRepo.count(),
      this.poRepo.count(),
      this.productRepo.count(),
      this.transactionRepo.count(),
      this.orgRepo.count(),
      this.userRepo.count(),
    ]);

    const poVolumeRaw = await this.poRepo
      .createQueryBuilder('po')
      .select('SUM(CAST(po.total_amount AS NUMERIC))', 'total_gmv')
      .where('po.status NOT IN (:...excludedStatuses)', {
        excludedStatuses: ['draft', 'rejected', 'cancelled'],
      })
      .getRawOne();
    const totalGMV = Number(poVolumeRaw?.total_gmv) || 0;

    const orgTypeDistribution = await this.orgRepo
      .createQueryBuilder('o')
      .select('o.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('o.type')
      .getRawMany();

    // Quotes are persisted rows; the old 75%-of-inquiries estimate was
    // fabricated and made the funnel meaningless.
    const totalQuotes = await this.quoteRepo.count();
    const acceptedPOs = await this.poRepo.count({
      where: { status: In(['acknowledged', 'received', 'closed']) },
    });
    const completedShipments = await this.shipmentRepo.count({
      where: { status: 'delivered' },
    });

    const funnel = [
      {
        stage: 'Inquiries Exchanged',
        count: totalInquiries,
        percentage: 100,
      },
      {
        stage: 'Quotation Submissions',
        count: totalQuotes,
        percentage: totalInquiries
          ? Math.min(Math.round((totalQuotes / totalInquiries) * 100), 100)
          : 0,
      },
      {
        stage: 'Purchase Orders Placed',
        count: totalPOs,
        percentage: totalInquiries
          ? Math.min(Math.round((totalPOs / totalInquiries) * 100), 100)
          : 0,
      },
      {
        stage: 'Orders Accepted / Delivered',
        count: acceptedPOs + completedShipments,
        percentage: totalPOs
          ? Math.min(
              Math.round(
                ((acceptedPOs + completedShipments) / Math.max(totalPOs, 1)) *
                  100,
              ),
              100,
            )
          : 0,
      },
    ];

    return {
      overview: {
        total_gmv: totalGMV,
        total_inquiries: totalInquiries,
        total_quotes: totalQuotes,
        total_purchase_orders: totalPOs,
        total_products: totalProducts,
        total_organizations: orgsCount,
        total_users: usersCount,
        total_transactions: totalTransactions,
      },
      funnel,
      org_types: orgTypeDistribution.map((row) => ({
        type: row.type || 'Company',
        count: Number(row.count) || 0,
      })),
    };
  }

  // ============================================================
  // Trust & Safety: Chat Moderation & Rate Limits
  // ============================================================

  private static readonly CHAT_REPORT_STATUSES = [
    'pending',
    'reviewing',
    'resolved',
    'dismissed',
  ] as const;

  async listChatReports() {
    const reports = await this.chatReportRepo.find({
      order: { created_at: 'DESC' },
      take: 200,
    });
    if (!reports.length) return [];

    const orgIds = Array.from(
      new Set(
        reports
          .flatMap((report) => [report.reporter_org_id, report.reported_org_id])
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const orgs = orgIds.length
      ? await this.orgRepo.find({
          where: { id: In(orgIds) },
          select: ['id', 'name'],
        })
      : [];
    const names = new Map(orgs.map((org) => [org.id, org.name]));

    return reports.map((report) => ({
      id: report.id,
      reporter_org_id: report.reporter_org_id,
      reporter_org_name:
        (report.reporter_org_id && names.get(report.reporter_org_id)) ||
        'Unknown Partner',
      reported_org_id: report.reported_org_id,
      reported_org_name:
        (report.reported_org_id && names.get(report.reported_org_id)) ||
        'Reported Organisation',
      reason: report.reason,
      details: report.details,
      status: report.status,
      notes: report.notes,
      conversation_id: report.conversation_id,
      message_id: report.message_id,
      reviewed_by: report.reviewed_by,
      reviewed_at: report.reviewed_at,
      created_at: report.created_at,
      updated_at: report.updated_at,
    }));
  }

  async updateChatReportStatus(
    id: string,
    status: string,
    notes: string,
    actorId: string,
  ) {
    if (
      !AdminService.CHAT_REPORT_STATUSES.includes(
        status as (typeof AdminService.CHAT_REPORT_STATUSES)[number],
      )
    ) {
      throw new BadRequestException(
        `status must be one of: ${AdminService.CHAT_REPORT_STATUSES.join(', ')}`,
      );
    }
    const report = await this.chatReportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Chat report not found');

    report.status = status;
    if (notes) report.notes = notes.slice(0, 2000);
    report.reviewed_by = actorId;
    report.reviewed_at = new Date();
    await this.chatReportRepo.save(report);

    await this.auditService.log({
      organization_id: PLATFORM_ORGANIZATION_ID,
      actor_user_id: actorId,
      action: 'chat_report.moderate',
      resource_type: 'chat_report',
      resource_id: id,
      metadata: { status, notes },
    });
    return report;
  }

  async getAbuseAndRateLimitSummary() {
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const authQuery = this.auditRepo
      .createQueryBuilder('a')
      .where('a.created_at >= :cutoff', { cutoff: last24h })
      .andWhere('(a.action LIKE :act1 OR a.action LIKE :act2)', {
        act1: '%auth%',
        act2: '%security%',
      });

    // Count every failed/locked authentication attempt in the stated window.
    // The previous implementation only inspected the 25 newest rows, so the
    // "last 24 hours" number was silently capped at 25.
    const failedAttempts = await authQuery
      .clone()
      .andWhere(
        '(LOWER(a.action) LIKE :fail1 OR LOWER(a.action) LIKE :fail2)',
        {
          fail1: '%fail%',
          fail2: '%lockout%',
        },
      )
      .getCount();

    const authLogs = await authQuery
      .orderBy('a.created_at', 'DESC')
      .take(25)
      .getMany();

    const abuseFlags = await this.chatReportRepo
      .createQueryBuilder('r')
      .where('r.status = :status', { status: 'pending' })
      .andWhere('r.created_at >= :cutoff', { cutoff: last24h })
      .getCount();

    return {
      timeframe: 'last_24_hours',
      // Live count of throttled (HTTP 429) responses in this process. The
      // previous hardcoded 12 made the console look instrumented when it was
      // not.
      rate_limit_hits: this.metricsService.statusTotals()['429'] || 0,
      abuse_flags_triggered: abuseFlags,
      failed_authentication_attempts: failedAttempts,
      active_ip_blocks: 0,
      note: 'Rate-limit counters are per process and reset on restart. IP blocking is not instrumented yet.',
      recent_security_events: authLogs.map((e) => ({
        id: e.id,
        action: e.action,
        created_at: e.created_at,
        organization_id: e.organization_id,
      })),
    };
  }

  async getDeliveryHistory() {
    // Every channel attempt (in-app, email, SMS, push) is appended to
    // notification_delivery_logs, including provider rejections and skipped
    // deliveries. This is the operational source of truth for "did it send?".
    const logs = await this.deliveryLogRepo.find({
      order: { created_at: 'DESC' },
      take: 200,
    });
    return logs.map((log) => ({
      id: log.id,
      channel: log.channel,
      provider: log.provider || log.channel,
      recipient: log.recipient || log.recipient_user_id || '—',
      subject: log.subject || log.notification_type || '—',
      status: log.status,
      attempts: 1,
      error: log.error,
      notification_type: log.notification_type,
      provider_message_id: log.provider_message_id,
      created_at: log.created_at,
    }));
  }

  private refundCoordinator() {
    return new AdminRefundCoordinator(this.transactionRepo, this.paymentGateway, this.auditService);
  }

  processAdminRefund(id: string, data: { reason: string; amount?: number; request_id?: string }, actor: string) {
    return this.refundCoordinator().process(id, data, actor);
  }

  listAdminGatewayRefunds(id: string) { return this.refundCoordinator().list(id); }

  reconcileAdminGatewayRefund(id: string, refundId: string,
    data: { status: 'processed' | 'failed'; evidence: string; provider_refund_id?: string }, actor: string) {
    return this.refundCoordinator().reconcile(id, refundId, data, actor);
  }
}
