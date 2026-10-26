import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { SearchSynonym } from '../search/entities/search.entity';
import {
  Inquiry,
  Subscription,
} from '../subscription/entities/subscription.entity';
import { SubscriptionPlan } from '../subscription/entities/subscription-plan.entity';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { GeoListing } from '../geo/entities';
import { AuditService } from '../audit/audit.service';
import { UserRole } from '../types';

const USER_STATUSES = ['active', 'suspended', 'deactivated'];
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
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  return { page: safePage, limit: safeLimit, skip: (safePage - 1) * safeLimit };
}

@Injectable()
export class AdminService {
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
    @InjectRepository(GeoListing)
    private readonly geoListingRepo: Repository<GeoListing>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Overview
  // ============================================================

  async getOverview(): Promise<Record<string, any>> {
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
      this.auditRepo
        .createQueryBuilder('a')
        .where('a.created_at >= :cutoff', { cutoff: last24h })
        .getCount(),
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
      this.auditRepo.find({ order: { created_at: 'DESC' }, take: 10 }),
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
        subscriptions: { active: subscriptionsActive, custom_plans: customPlans },
        audit_events_24h: auditEvents24h,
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

    if (query.q?.trim()) {
      qb.andWhere(
        '(LOWER(o.name) LIKE :q OR LOWER(COALESCE(o.email, \'\')) LIKE :q OR LOWER(COALESCE(o.city, \'\')) LIKE :q OR LOWER(COALESCE(o.country, \'\')) LIKE :q)',
        { q: `%${query.q.trim().toLowerCase()}%` },
      );
    }
    if (query.type?.trim()) {
      qb.andWhere('o.type = :type', { type: query.type.trim() });
    }
    if (query.status?.trim()) {
      qb.andWhere('o.status = :status', { status: query.status.trim() });
    }
    if (query.verification_status?.trim()) {
      qb.andWhere('o.verification_status = :verification', {
        verification: query.verification_status.trim(),
      });
    }

    const [items, total] = await qb
      .orderBy('o.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const memberCounts = await this.memberCountsFor(items.map((org) => org.id));

    return {
      items: items.map((org) => ({
        id: org.id,
        name: org.name,
        type: org.type,
        status: org.status,
        verification_status: org.verification_status,
        email: org.email,
        phone: org.phone,
        website: org.website,
        city: org.city,
        state: org.state,
        country: org.country,
        description: org.description,
        is_active: org.is_active,
        logo_url: org.logo_url,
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
    if (changes.is_active !== undefined && typeof changes.is_active !== 'boolean') {
      throw new BadRequestException('is_active must be a boolean');
    }
    for (const field of ['email', 'phone', 'website', 'city', 'state', 'country', 'description']) {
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
      name: saved.name,
      type: saved.type,
      status: saved.status,
      verification_status: saved.verification_status,
      email: saved.email,
      phone: saved.phone,
      website: saved.website,
      city: saved.city,
      state: saved.state,
      country: saved.country,
      description: saved.description,
      is_active: saved.is_active,
      created_at: saved.created_at,
      member_count: memberCounts.get(saved.id) || 0,
    };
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

    const [items, total] = await qb
      .orderBy('u.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const orgNames = await this.orgNamesFor(
      items.map((user) => user.organization_id),
    );

    return {
      items: items.map((user) => ({
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        role: user.role,
        status: user.status,
        organization_id: user.organization_id,
        organization_name: orgNames.get(user.organization_id) || null,
        email_verified: user.email_verified,
        last_login_at: user.last_login_at,
        created_at: user.created_at,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async updateUser(
    id: string,
    body: { role?: string; status?: string },
    actor: { id: string; organization_id: string },
  ): Promise<Record<string, any>> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    const changes: Record<string, any> = {};
    if (body.role !== undefined) {
      const roles = Object.values(UserRole) as string[];
      if (!roles.includes(body.role)) {
        throw new BadRequestException(`role must be one of: ${roles.join(', ')}`);
      }
      if (id === actor.id && body.role !== UserRole.SUPER_ADMIN) {
        throw new BadRequestException(
          'You cannot remove your own super admin access',
        );
      }
      if (
        user.role === UserRole.SUPER_ADMIN &&
        body.role !== UserRole.SUPER_ADMIN
      ) {
        const superAdmins = await this.userRepo.count({
          where: { role: UserRole.SUPER_ADMIN },
        });
        if (superAdmins <= 1) {
          throw new BadRequestException(
            'At least one super admin must remain on the platform',
          );
        }
      }
      changes.role = body.role;
    }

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

    const before = { role: user.role, status: user.status };
    Object.assign(user, changes);
    const saved = await this.userRepo.save(user);

    await this.auditService.log({
      organization_id: saved.organization_id,
      actor_user_id: actor.id,
      action: 'user.admin_update',
      resource_type: 'user',
      resource_id: saved.id,
      metadata: { before, changes, actor_organization_id: actor.organization_id },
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
      qb.andWhere('a.action LIKE :action', { action: `${query.action.trim()}%` });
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
}
