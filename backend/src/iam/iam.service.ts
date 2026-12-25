import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, Brackets } from 'typeorm';
import { User } from './entities/user.entity';
import { Organization } from './entities/organization.entity';
import { Team } from './entities/team.entity';
import { OrganizationConnection } from './entities/organization-connection.entity';
import { ProductConnection } from './entities/product-connection.entity';
import { Product } from '../catalog/entities/product.entity';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { isCompanyProfileComplete } from '../public-profile/company-profile-completeness';
import { AuditService } from '../audit/audit.service';
import { EntitlementsService } from '../entitlements/entitlements.service';
import { NotificationService } from '../notifications/services/notification.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { ROLE_PERMISSIONS } from '../constants/permissions.constants';
import { PLATFORM_ORGANIZATION_ID } from '../admin/platform-team.constants';
import { hashPassword, verifyPassword } from '../utils/hash.util';
import { withWorkspaceQuotaLock } from '../utils/workspace-quota-lock';
import { lockLifecycleUser, setUserLifecycleStatus } from './user-lifecycle';

export interface CreateUserDto {
  first_name: string;
  last_name: string;
  email: string;
  password_hash: string;
  organization_id: string;
  team_id?: string;
  role?: string;
  phone?: string;
  status?: string;
}

export interface UpdateUserDto {
  first_name?: string;
  last_name?: string;
  phone?: string;
  role?: string;
  team_id?: string;
  status?: string;
  language?: string;
  timezone?: string;
  preferences?: Record<string, any>;
  reason?: string;
}

@Injectable()
export class IamService {
  private readonly logger = new Logger(IamService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    @InjectRepository(Team)
    private readonly teamRepository: Repository<Team>,
    @InjectRepository(OrganizationConnection)
    private readonly connectionRepository: Repository<OrganizationConnection>,
    @InjectRepository(ProductConnection)
    private readonly productConnectionRepository: Repository<ProductConnection>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(CompanyProfile)
    private readonly companyProfileRepository: Repository<CompanyProfile>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly realtime: RealtimeGateway,
    private readonly entitlements: EntitlementsService,
  ) {}

  // ============================================================
  // User Operations
  // ============================================================

  private static readonly ASSIGNABLE_ROLES = [
    'org_admin',
    'procurement_manager',
    'approver',
    'finance_viewer',
    'product_designer',
    'viewer',
  ];

  private static readonly ALLOWED_USER_STATUSES = [
    'active',
    'suspended',
    'deactivated',
  ];

  // Accounts that outrank an org_admin. Without this check an org_admin could
  // demote or delete the workspace owner and take over the tenant.
  private static readonly OWNER_ROLES = [
    'owner',
    'super_admin',
    'workspace_owner',
  ];

  private assertCanManageUser(
    actorRole: string,
    targetRole: string,
    actorId?: string,
    targetId?: string,
  ): void {
    if (actorId && targetId && actorId === targetId) return;
    const isProtected = IamService.OWNER_ROLES.includes(
      String(targetRole || '').toLowerCase(),
    );
    const actorIsOwner = ['owner', 'super_admin'].includes(actorRole);
    if (isProtected && !actorIsOwner) {
      throw new ForbiddenException(
        'Only the workspace owner can change or remove this account',
      );
    }
  }

  private resolveRole(role: string | undefined, actorRole: string): string {
    const nextRole = role || 'procurement_manager';
    if (nextRole === 'super_admin' || nextRole === 'owner') {
      if (actorRole !== 'super_admin' && actorRole !== 'owner') {
        throw new ForbiddenException(
          'Only a platform owner can assign owner access',
        );
      }
      return nextRole;
    }
    if (!IamService.ASSIGNABLE_ROLES.includes(nextRole)) {
      throw new BadRequestException('Invalid role');
    }
    return nextRole;
  }

  private assertSameTenant(
    user: Pick<User, 'organization_id'>,
    organizationId?: string,
    actorRole?: string,
  ): void {
    if (!organizationId || actorRole === 'super_admin' || actorRole === 'owner')
      return;
    if (user.organization_id !== organizationId) {
      // Return 404 rather than 403 so ids from other tenants are not
      // enumerable.
      throw new NotFoundException('User not found');
    }
  }

  async createUser(
    data: CreateUserDto,
    actorId?: string,
    actorRole: string = 'org_admin',
  ): Promise<User> {
    if (
      typeof data?.email !== 'string' ||
      !data.email.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email.trim())
    ) {
      throw new BadRequestException('A valid email is required');
    }
    if (
      typeof data?.first_name !== 'string' ||
      !data.first_name.trim() ||
      typeof data?.last_name !== 'string' ||
      !data.last_name.trim()
    ) {
      throw new BadRequestException('first_name and last_name are required');
    }
    const existing = await this.userRepository.findOne({
      where: { email: data.email.trim().toLowerCase() },
    });
    if (existing) throw new ConflictException('Email already exists');

    const role = this.resolveRole(data.role, actorRole);
    const status =
      data.status && IamService.ALLOWED_USER_STATUSES.includes(data.status)
        ? data.status
        : 'active';

    if (!data.organization_id) {
      throw new BadRequestException('organization_id is required');
    }

    if (data.team_id) {
      const team = await this.teamRepository.findOne({
        where: { id: data.team_id, organization_id: data.organization_id },
      });
      if (!team) {
        throw new BadRequestException(
          'Team does not belong to this organization',
        );
      }
    }

    const rawPassword = (data as any).password || data.password_hash;
    if (!rawPassword || String(rawPassword).length < 8) {
      throw new BadRequestException(
        'A password of at least 8 characters is required',
      );
    }

    const user = this.userRepository.create({
      first_name: data.first_name.trim(),
      last_name: data.last_name.trim(),
      email: data.email.trim().toLowerCase(),
      phone: data.phone,
      team_id: data.team_id,
      role,
      status,
      organization_id: data.organization_id,
      password_hash: await hashPassword(rawPassword),
    });
    const saved = await withWorkspaceQuotaLock(this.userRepository.manager, data.organization_id, async manager => {
      // Direct creation must leave room for already reserved invitation seats.
      await this.entitlements.assertCanInvite(data.organization_id, 1, manager);
      return manager.getRepository(User).save(user);
    });

    await this.auditService.log({
      organization_id: data.organization_id,
      actor_user_id: actorId,
      action: 'user.create',
      resource_type: 'user',
      resource_id: saved.id,
    });

    this.logger.log(`User created: ${saved.id}`);
    // `save()` returns the entity with the freshly hashed password still in
    // memory even though the column is select:false. Never serialise it.
    delete (saved as any).password_hash;
    delete (saved as any).totp_secret;
    return saved;
  }

  async findUserById(
    id: string,
    organizationId?: string,
    actorRole?: string,
    actorId?: string,
    includeSecurityTelemetry = true,
  ): Promise<User | undefined> {
    const user = await this.userRepository.findOne({
      where: { id },
      relations: ['organization', 'team'],
    });
    // A missing user must be a 404, not an empty 200: clients use this route to
    // resolve members and cannot tell "deleted" from "no data" otherwise.
    if (!user) throw new NotFoundException('User not found');
    this.assertSameTenant(user, organizationId, actorRole);
    // Security telemetry belongs to the person it describes. A member lookup
    // (even of your own id through /users/:id) only returns identity, role and
    // status; TOTP enrolment, failed attempts and the last login IP stay on
    // /private/iam/users/me.
    if (!includeSecurityTelemetry || (actorId && actorId !== user.id)) {
      const projected: any = { ...user };
      delete projected.failed_login_attempts;
      delete projected.locked_until;
      delete projected.last_login_ip;
      delete projected.totp_enabled_at;
      delete projected.oauth_provider_id;
      return projected as User;
    }
    return user;
  }

  async findUsersByOrg(
    orgId: string,
    paging?: { limit: number; skip: number },
  ): Promise<User[]> {
    return this.userRepository.find({
      where: { organization_id: orgId },
      relations: ['team'],
      order: { created_at: 'DESC' },
      take: paging?.limit ?? 500,
      skip: paging?.skip ?? 0,
    });
  }

  async findUsersByTeam(
    teamId: string,
    orgId: string,
    paging?: { limit: number; skip: number },
  ): Promise<User[]> {
    // Scope by organisation as well so a team id from another tenant cannot
    // be used to enumerate its members.
    return this.userRepository.find({
      where: { team_id: teamId, organization_id: orgId },
      take: paging?.limit,
      skip: paging?.skip ?? 0,
    });
  }

  async updateUser(
    id: string, data: UpdateUserDto, actorId?: string, actorOrgId?: string,
    actorRole = 'org_admin', action = 'user.update',
  ): Promise<User> {
    return this.userRepository.manager.transaction(async manager => {
      const initial = await manager.getRepository(User).findOneBy({ id });
      if (!initial) throw new NotFoundException('User not found');
      const orgQuery = manager.getRepository(Organization).createQueryBuilder('org')
        .where('org.id = :id', { id: initial.organization_id });
      if (manager.connection.options.type === 'postgres') orgQuery.setLock('pessimistic_write');
      if (!await orgQuery.getOne()) throw new NotFoundException('Workspace not found');
      const user = await lockLifecycleUser(manager, id);
      if (!user) throw new NotFoundException('User not found');
      this.assertSameTenant(user, actorOrgId, actorRole);
      this.assertCanManageUser(actorRole, user.role, actorId, id);
      const role = data.role !== undefined ? this.resolveRole(data.role, actorRole) : user.role;
      const status = data.status !== undefined ? data.status : user.status;
      if (data.reason !== undefined && (typeof data.reason !== 'string' || data.reason.trim().length > 500)) {
        throw new BadRequestException('Reason must be a string of at most 500 characters');
      }
      if (!IamService.ALLOWED_USER_STATUSES.includes(status)) throw new BadRequestException('Invalid user status');
      if (actorId === id && (role !== user.role || status !== user.status)) {
        throw new BadRequestException('You cannot change your own role or account status');
      }
      if (IamService.OWNER_ROLES.includes(user.role) && user.status === 'active' &&
        (!IamService.OWNER_ROLES.includes(role) || status !== 'active')) {
        const owners = await manager.getRepository(User).count({
          where: { organization_id: user.organization_id, status: 'active', role: In(IamService.OWNER_ROLES) },
        });
        if (owners <= 1) throw new ConflictException('The last active workspace owner cannot be removed');
      }
      if (data.team_id && !await manager.getRepository(Team).findOneBy({ id: data.team_id, organization_id: user.organization_id })) {
        throw new BadRequestException('Team does not belong to this organization');
      }
      const changes: Partial<User> = {};
      for (const field of ['first_name', 'last_name', 'phone', 'team_id', 'language', 'timezone', 'preferences'] as const) {
        if (data[field] !== undefined) (changes as any)[field] = data[field];
      }
      const lifecycleChanged = status !== user.status || role !== user.role || (data.status !== undefined && status !== 'active');
      if (Object.keys(changes).length) await manager.getRepository(User).update(id, changes);
      const revoked = lifecycleChanged ? await setUserLifecycleStatus(manager, id, status, role) : null;
      await this.auditService.log({ organization_id: user.organization_id, actor_user_id: actorId,
        action, resource_type: 'user', resource_id: id, metadata: {
          updated_fields: Object.keys(data), previous_status: user.status, status,
          previous_role: user.role, role, ...revoked,
          ...(data.reason?.trim() ? { reason: data.reason.trim() } : {}),
        } }, manager);
      return manager.getRepository(User).findOneByOrFail({ id });
    });
  }

  async deleteUser(id: string, actorId?: string, actorOrgId?: string, actorRole = 'org_admin'): Promise<void> {
    if (actorId === id) throw new BadRequestException('You cannot deactivate your own account through this endpoint');
    // Preserve historical references and audit evidence when removing a workspace member.
    await this.updateUser(id, { status: 'deactivated' }, actorId, actorOrgId, actorRole, 'user.deactivate');
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password_hash')
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!user) throw new NotFoundException('User not found');

    // Verify current password
    const isValid = await this.comparePassword(
      currentPassword,
      user.password_hash,
    );
    if (!isValid) throw new NotFoundException('Current password is incorrect');

    user.password_hash = await hashPassword(newPassword);
    await this.userRepository.save(user);

    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: userId,
      action: 'user.password_change',
      resource_type: 'user',
      resource_id: userId,
    });
  }

  private async comparePassword(
    password: string,
    hash: string,
  ): Promise<boolean> {
    return verifyPassword(password, hash);
  }

  // ============================================================
  // Workspace Preferences & Favorites
  // ============================================================

  private readonly FAVORITES_KEY = 'favorite_product_ids';

  async getUserPreferences(userId: string): Promise<Record<string, any>> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return user.preferences || {};
  }

  async updateUserPreferences(
    userId: string,
    data: Record<string, any>,
  ): Promise<Record<string, any>> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // Merge instead of replace so independent settings panels do not clobber
    // each other. Favorites are managed through their own endpoint.
    const next = { ...(user.preferences || {}), ...(data || {}) };
    delete next[this.FAVORITES_KEY];
    user.preferences = next;
    await this.userRepository.save(user);
    return user.preferences;
  }

  async getFavorites(userId: string): Promise<{ product_ids: string[] }> {
    const preferences = await this.getUserPreferences(userId);
    const ids = preferences[this.FAVORITES_KEY];
    return { product_ids: Array.isArray(ids) ? ids : [] };
  }

  async syncFavorites(
    userId: string,
    productIds: string[],
  ): Promise<{ product_ids: string[] }> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const unique = Array.from(
      new Set(
        (Array.isArray(productIds) ? productIds : []).filter(
          (id) => typeof id === 'string' && id.length > 0,
        ),
      ),
    ).slice(0, 500);

    user.preferences = {
      ...(user.preferences || {}),
      [this.FAVORITES_KEY]: unique,
    };
    await this.userRepository.save(user);
    return { product_ids: unique };
  }

  // ============================================================
  // Organization Operations
  // ============================================================

  async createOrganization(
    data: {
      name: string;
      type: string;
      tax_id?: string;
      email?: string;
      phone?: string;
      website?: string;
      address?: string;
      city?: string;
      state?: string;
      country?: string;
      pin_code?: string;
      registration_number?: string;
      description?: string;
    },
    actorId?: string,
  ): Promise<Organization> {
    const existing = await this.orgRepository.findOne({
      where: { name: data.name },
    });
    if (existing)
      throw new ConflictException('Organization with this name already exists');

    const org = this.orgRepository.create({
      ...data,
      status: 'draft',
      verification_status: 'unverified',
      is_active: true,
    });
    const saved = await this.orgRepository.save(org);

    await this.auditService.log({
      organization_id: saved.id,
      actor_user_id: actorId,
      action: 'organization.create',
      resource_type: 'organization',
      resource_id: saved.id,
    });

    this.logger.log(`Organization created: ${saved.id}`);
    return saved;
  }

  async findOrganizationById(id: string): Promise<Organization | undefined> {
    return this.orgRepository.findOne({
      where: { id },
    });
  }

  /**
   * Public projection: excludes tax identifiers, registration numbers and
   * direct contact details that must not be readable without authentication.
   */
  async findPublicOrganizationById(
    id: string,
  ): Promise<Partial<Organization> | undefined> {
    const organization = await this.orgRepository.findOne({
      where: { id, is_active: true },
      select: [
        'id',
        'name',
        'type',
        'website',
        'address',
        'city',
        'state',
        'country',
        'pin_code',
        'description',
        'status',
        'verification_status',
        'social_links',
        'logo_url',
        'cover_image_url',
        'latitude',
        'longitude',
        'is_active',
        'created_at',
      ],
    });
    if (!organization) return undefined;
    // Personal, suspended, blocked and deactivated accounts are never a public
    // company profile, even when their id is known from another response.
    const organizationType = String(organization.type || '').toLowerCase();
    const organizationStatus = String(organization.status || '').toLowerCase();
    if (
      organizationType === 'personal' ||
      ['personal', 'suspended', 'blocked', 'deactivated', 'deleted'].includes(
        organizationStatus,
      )
    ) {
      return undefined;
    }
    const trustScores = await this.trustScoreMap([organization.id]);
    return {
      ...organization,
      // Keep this projection in lockstep with the profile endpoints, which
      // expose verification as a boolean as well as the raw status string.
      is_verified:
        String(organization.verification_status || '').toLowerCase() ===
        'verified',
      trust_score: trustScores.get(organization.id) ?? null,
    } as Partial<Organization>;
  }

  private buildPublicOrganizationQuery(
    filter?: Partial<Organization> & {
      q?: string;
      city?: string;
      state?: string;
      verified?: boolean;
      sort?: string;
    },
  ) {
    const qb = this.orgRepository
      .createQueryBuilder('org')
      .where('org.is_active = true')
      .andWhere('(org.type IS NULL OR LOWER(org.type) != :personal)', {
        personal: 'personal',
      })
      .andWhere(
        `(org.status IS NULL OR LOWER(org.status) NOT IN ('personal', 'suspended', 'blocked', 'deactivated', 'deleted'))`,
      )
      // Match the identity gate: an account whose Business Identity is
      // half-saved is personal, so discovery must not present it as a company.
      .andWhere(
        `NOT EXISTS (
          SELECT 1 FROM company_profiles biz_profile
          WHERE biz_profile.org_id = org.id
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

    const trimmedQuery = filter?.q?.trim();
    if (trimmedQuery && trimmedQuery.length >= 2) {
      const term = `%${trimmedQuery.toLowerCase()}%`;
      // Company discovery is product-led as much as name-led: buyers search
      // for what a company sells, so match catalogue product names too.
      qb.andWhere(
        new Brackets((where) => {
          where
            .where('LOWER(org.name) LIKE :q', { q: term })
            .orWhere('LOWER(org.description) LIKE :q', { q: term })
            .orWhere('LOWER(org.city) LIKE :q', { q: term })
            .orWhere('LOWER(org.state) LIKE :q', { q: term })
            .orWhere('LOWER(org.country) LIKE :q', { q: term })
            .orWhere(
              `EXISTS (
                SELECT 1 FROM catalog_products product
                WHERE product.organization_id = org.id
                  AND product.is_active = :productActive
                  AND product.visibility = :productVisibility
                  AND product.status = :productStatus
                  AND (LOWER(product.name) LIKE :q OR LOWER(product.sku) LIKE :q)
              )`,
              {
                q: term,
                productActive: true,
                productVisibility: 'public',
                productStatus: 'active',
              },
            );
        }),
      );
    }

    if (filter?.type && filter.type !== 'all') {
      qb.andWhere('LOWER(org.type) = LOWER(:type)', { type: filter.type });
    }
    if (filter?.country && filter.country !== 'all') {
      qb.andWhere('LOWER(org.country) = LOWER(:country)', {
        country: filter.country,
      });
    }
    for (const field of ['city', 'state'] as const) {
      const value = filter?.[field]?.trim();
      if (value && value !== 'all')
        qb.andWhere(`LOWER(org.${field}) LIKE LOWER(:${field})`, {
          [field]: `%${value}%`,
        });
    }
    if (filter?.verified !== undefined)
      qb.andWhere(
        filter.verified
          ? `LOWER(COALESCE(org.verification_status, '')) = 'verified'`
          : `(org.verification_status IS NULL OR LOWER(org.verification_status) != 'verified')`,
      );
    if (filter?.sort === 'name') qb.orderBy('org.name', 'ASC');
    else if (filter?.sort === 'newest') qb.orderBy('org.created_at', 'DESC');
    else
      qb.orderBy(
        `CASE WHEN LOWER(COALESCE(org.verification_status, '')) = 'verified' THEN 0 ELSE 1 END`,
        'ASC',
      ).addOrderBy('org.created_at', 'DESC');
    return qb.addOrderBy('org.id', 'ASC');
  }

  private async projectPublicOrganizations(
    organizations: Organization[],
  ): Promise<Organization[]> {
    // Public listing: strip tax ids, registration numbers and contact data.
    const publicFields = [
      'id',
      'name',
      'type',
      'website',
      'address',
      'city',
      'state',
      'country',
      'pin_code',
      'description',
      'status',
      'verification_status',
      'social_links',
      'logo_url',
      'cover_image_url',
      'latitude',
      'longitude',
      'is_active',
      'created_at',
    ] as const;
    const trustScores = await this.trustScoreMap(
      organizations.map((org) => org.id),
    );
    return organizations.map((org) => {
      const result: any = {};
      for (const field of publicFields) result[field] = org[field];
      result.is_verified =
        String(org.verification_status || '').toLowerCase() === 'verified';
      result.trust_score = trustScores.get(org.id) ?? null;
      return result;
    }) as Organization[];
  }

  async findAllOrganizations(
    filter?: Partial<Organization> & { q?: string },
  ): Promise<Organization[]> {
    const organizations = await this.buildPublicOrganizationQuery(filter)
      .take(50)
      .getMany();
    return this.projectPublicOrganizations(organizations);
  }

  /**
   * Paginated public company directory used by ecosystem discovery. Returns a
   * stable envelope so the UI can show how many companies exist and load more
   * without silently truncating the network at 50 rows.
   */
  async findOrganizationDirectory(
    filter?: Partial<Organization> & {
      q?: string;
      city?: string;
      state?: string;
      verified?: boolean;
      sort?: string;
    },
    page = 1,
    limit = 24,
  ): Promise<{
    organizations: Organization[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const safePage = Math.max(Math.floor(Number(page) || 1), 1);
    const safeLimit = Math.min(
      Math.max(Math.floor(Number(limit) || 24), 1),
      60,
    );
    const [organizations, total] = await this.buildPublicOrganizationQuery(
      filter,
    )
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit)
      .getManyAndCount();
    return {
      organizations: await this.projectPublicOrganizations(organizations),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    };
  }

  private directoryFilterCache?: { expires: number; countries: string[] };

  async organizationDirectoryFilters(): Promise<{ countries: string[] }> {
    if (
      this.directoryFilterCache &&
      this.directoryFilterCache.expires > Date.now()
    )
      return { countries: this.directoryFilterCache.countries };
    const rows = await this.buildPublicOrganizationQuery()
      .select('TRIM(org.country)', 'country')
      .andWhere("COALESCE(TRIM(org.country), '') != ''")
      .orderBy('TRIM(org.country)', 'ASC')
      .groupBy('TRIM(org.country)')
      .limit(500)
      .getRawMany<{ country: string }>();
    const countries = rows.map((row) => row.country);
    this.directoryFilterCache = { countries, expires: Date.now() + 30000 };
    return { countries };
  }

  async updateOrganization(
    id: string,
    data: Partial<Organization>,
    actorId?: string,
  ): Promise<Organization> {
    const org = await this.orgRepository.findOne({ where: { id } });
    if (!org) throw new NotFoundException('Organization not found');

    const allowedFields = [
      'name',
      'type',
      'tax_id',
      'email',
      'phone',
      'website',
      'address',
      'city',
      'state',
      'country',
      'pin_code',
      'registration_number',
      'description',
      'logo_url',
      'cover_image_url',
      'social_links',
      'preferences',
      'settings',
    ];
    const filtered: any = {};
    for (const key of allowedFields) {
      if (key in data) filtered[key] = data[key];
    }

    const before = { ...org };
    Object.assign(org, filtered);
    const saved = await this.orgRepository.save(org);

    await this.auditService.log({
      organization_id: id,
      actor_user_id: actorId,
      action: 'organization.update',
      resource_type: 'organization',
      resource_id: id,
      metadata: { changes: this.diffObjects(before, saved) },
    });

    return saved;
  }

  async deleteOrganization(id: string, actorId?: string): Promise<void> {
    const org = await this.orgRepository.findOne({ where: { id } });
    if (!org) throw new NotFoundException('Organization not found');
    try {
      await this.orgRepository.delete(id);
    } catch (error) {
      const code = error?.code || error?.driverError?.code;
      if (code === '23503' || String(code).startsWith('SQLITE_CONSTRAINT')) {
        throw new ConflictException(
          'This organization still owns members or records. Deactivate it instead of deleting.',
        );
      }
      throw error;
    }
    await this.auditService.log({
      organization_id: id,
      actor_user_id: actorId,
      action: 'organization.delete',
      resource_type: 'organization',
      resource_id: id,
    });
  }

  // ============================================================
  // Team Operations
  // ============================================================

  async createTeam(
    data: {
      name: string;
      description?: string;
      organization_id: string;
      lead_user_id?: string;
      settings?: Record<string, any>;
    },
    actorId?: string,
  ): Promise<Team> {
    if (!data?.name || !String(data.name).trim()) {
      throw new BadRequestException('Team name is required');
    }
    const team = this.teamRepository.create({
      ...data,
      name: String(data.name).trim(),
    });
    const saved = await this.teamRepository.save(team);

    await this.auditService.log({
      organization_id: data.organization_id,
      actor_user_id: actorId,
      action: 'team.create',
      resource_type: 'team',
      resource_id: saved.id,
    });

    return saved;
  }

  async findTeamById(id: string, orgId?: string): Promise<Team | undefined> {
    const team = await this.teamRepository.findOne({
      where: { id },
      relations: ['organization', 'users'],
    });
    if (!team) throw new NotFoundException('Team not found');
    if (orgId && team.organization_id && team.organization_id !== orgId) {
      throw new NotFoundException('Team not found');
    }
    return team;
  }

  async findTeamsByOrg(orgId: string): Promise<Team[]> {
    return this.teamRepository.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 200,
    });
  }

  async updateTeam(
    id: string,
    data: Partial<Team>,
    actorId?: string,
    orgId?: string,
  ): Promise<Team> {
    const team = await this.teamRepository.findOne({ where: { id } });
    if (!team) throw new NotFoundException('Team not found');
    if (orgId && team.organization_id !== orgId) {
      throw new NotFoundException('Team not found');
    }

    // Whitelist mutable fields; never allow organization_id/id changes.
    const allowed: Array<keyof Team> = [
      'name',
      'description',
      'lead_user_id',
      'settings',
      'is_active',
    ];
    for (const key of allowed) {
      if (data[key] !== undefined) {
        (team as any)[key] = data[key];
      }
    }
    const saved = await this.teamRepository.save(team);

    await this.auditService.log({
      organization_id: team.organization_id,
      actor_user_id: actorId,
      action: 'team.update',
      resource_type: 'team',
      resource_id: id,
    });

    return saved;
  }

  async deleteTeam(
    id: string,
    actorId?: string,
    actorOrgId?: string,
  ): Promise<void> {
    const team = await this.teamRepository.findOne({ where: { id } });
    if (!team) throw new NotFoundException('Team not found');
    if (actorOrgId && team.organization_id !== actorOrgId) {
      throw new NotFoundException('Team not found');
    }

    const orgId = team.organization_id;
    // Team has no @DeleteDateColumn either; remove() performs a hard delete.
    await this.teamRepository.remove(team);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'team.delete',
      resource_type: 'team',
      resource_id: id,
    });
  }

  // ============================================================
  // Permissions
  // ============================================================

  async getUserPermissions(
    userId: string,
    orgId?: string,
    actorRole?: string,
  ): Promise<string[]> {
    const user = await this.findUserById(userId, orgId, actorRole);
    if (!user) return [];

    // Import permissions mapping
    return ROLE_PERMISSIONS[user.role] || [];
  }

  async hasPermission(
    userId: string,
    permission: string,
    orgId?: string,
    actorRole?: string,
  ): Promise<boolean> {
    const permissions = await this.getUserPermissions(userId, orgId, actorRole);
    return permissions.includes(permission);
  }

  private diffObjects(before: any, after: any): Record<string, any> {
    const changes: Record<string, any> = {};
    for (const key of Object.keys(after)) {
      if (typeof after[key] === 'object' && after[key] !== null) continue;
      if (before[key] !== after[key]) {
        changes[key] = { from: before[key], to: after[key] };
      }
    }
    return changes;
  }

  // ============================================================
  // Organization Connection Operations (B2B Ecosystem)
  // ============================================================

  /**
   * Public projection of an organisation. Connection rows embed both
   * counterparties, and the raw entity carries tax ids, registration numbers,
   * contact details and internal settings that must never cross a tenant
   * boundary while a request is only pending.
   */
  private async trustScoreMap(
    organizationIds: Array<string | null | undefined>,
  ): Promise<Map<string, number>> {
    const unique = Array.from(
      new Set(organizationIds.filter((id): id is string => !!id)),
    );
    if (unique.length === 0) return new Map();
    const profiles = await this.companyProfileRepository.find({
      where: { org_id: In(unique) },
      select: ['org_id', 'trust_score'],
    });
    const scores = new Map<string, number>();
    for (const profile of profiles) {
      if (profile.org_id && profile.trust_score != null) {
        scores.set(profile.org_id, Number(profile.trust_score));
      }
    }
    return scores;
  }

  private toPublicOrganization(
    org?: Organization | null,
    trustScores?: Map<string, number>,
  ) {
    if (!org) return null;
    return {
      id: org.id,
      name: org.name,
      type: org.type,
      website: org.website,
      address: org.address,
      city: org.city,
      state: org.state,
      country: org.country,
      pin_code: org.pin_code,
      description: org.description,
      status: org.status,
      verification_status: org.verification_status,
      social_links: org.social_links,
      logo_url: org.logo_url,
      cover_image_url: org.cover_image_url,
      trust_score: trustScores?.get(org.id) ?? null,
      latitude: org.latitude,
      longitude: org.longitude,
      is_active: org.is_active,
      created_at: org.created_at,
      updated_at: org.updated_at,
    };
  }

  private async notifyOrgAdmins(
    organizationId: string,
    payload: {
      title: string;
      body: string;
      type: string;
      action?: string;
    },
  ): Promise<void> {
    // Never fan out a notification without a tenant: an undefined id would
    // match every active user and leak connection events across organisations.
    if (!organizationId) return;
    try {
      const admins = await this.userRepository.find({
        where: { organization_id: organizationId, status: 'active' },
        select: ['id', 'role'],
      });
      const recipients = admins.filter((user) =>
        ['org_admin', 'owner', 'workspace_owner'].includes(
          String(user.role || '').toLowerCase(),
        ),
      );
      const targets = recipients.length ? recipients : admins;
      for (const user of targets) {
        await this.notificationService.sendInApp(user.id, payload);
      }
      this.realtime.emitOrgEvent(organizationId, 'connection:update', {
        type: payload.type,
        organization_id: organizationId,
      });
    } catch (err) {
      // Notifications are best-effort and must never break the connection flow.
      this.logger.warn(`Connection notification failed: ${err.message}`);
    }
  }

  /**
   * Relevant companies the caller is not connected to yet. Ranking blends
   * verification, shared catalogue categories, geography and trust score so a
   * new tenant sees a useful starting network instead of an empty directory.
   */
  async getConnectionSuggestions(
    orgId: string,
    limit = 8,
  ): Promise<
    Array<
      Partial<Organization> & {
        match_score: number;
        match_reasons: string[];
      }
    >
  > {
    const caller = await this.orgRepository.findOne({ where: { id: orgId } });
    if (
      !caller ||
      String(caller.type || '').toLowerCase() === 'personal' ||
      String(caller.status || '').toLowerCase() === 'personal'
    ) {
      return [];
    }
    const callerProfile = await this.companyProfileRepository.findOne({
      where: { org_id: orgId },
      select: [
        'id',
        'company_name',
        'email',
        'phone',
        'company_type',
        'establishment_nature',
        'founded_year',
        'employee_count_range',
        'revenue_range',
        'logo_url',
        'latitude',
        'longitude',
        'description',
      ],
    });
    if (callerProfile && !isCompanyProfileComplete(callerProfile)) {
      return [];
    }

    const connections = await this.connectionRepository.find({
      where: [
        { sender_org_id: orgId, status: In(['accepted', 'pending']) },
        { receiver_org_id: orgId, status: In(['accepted', 'pending']) },
      ],
      select: ['sender_org_id', 'receiver_org_id'],
    });
    const excluded = new Set<string>([orgId]);
    for (const connection of connections) {
      excluded.add(
        connection.sender_org_id === orgId
          ? connection.receiver_org_id
          : connection.sender_org_id,
      );
    }

    const take = Math.min(Math.max(Math.floor(Number(limit) || 8), 1), 20);
    const candidates = await this.buildPublicOrganizationQuery()
      .take(200)
      .getMany();
    const eligible = candidates.filter((org) => !excluded.has(org.id));
    if (eligible.length === 0) return [];

    const orgIds = [orgId, ...eligible.map((org) => org.id)];
    const productRows = await this.orgRepository.manager
      .createQueryBuilder()
      .select('product.organization_id', 'organization_id')
      .addSelect('product.category_id', 'category_id')
      .from('catalog_products', 'product')
      .where('product.organization_id IN (:...orgIds)', { orgIds })
      .andWhere('product.category_id IS NOT NULL')
      .andWhere('product.is_active = :active', { active: true })
      .andWhere('product.status = :status', { status: 'active' })
      .andWhere('product.visibility = :visibility', {
        visibility: 'public',
      })
      .getRawMany<{ organization_id: string; category_id: string }>();

    const categoryIds = Array.from(
      new Set(productRows.map((row) => row.category_id)),
    );
    const categoryRows = categoryIds.length
      ? await this.orgRepository.manager
          .createQueryBuilder()
          .select('category.id', 'id')
          .addSelect('category.slug', 'slug')
          .addSelect('category.name', 'name')
          .from('catalog_categories', 'category')
          .where('category.id IN (:...categoryIds)', { categoryIds })
          .getRawMany<{ id: string; slug: string | null; name: string }>()
      : [];
    const categoryKeys = new Map(
      categoryRows.map((category) => [
        category.id,
        (category.slug || category.name || category.id).toLowerCase(),
      ]),
    );

    const categoriesByOrg = new Map<string, Set<string>>();
    for (const row of productRows) {
      let orgCategories = categoriesByOrg.get(row.organization_id);
      if (!orgCategories) {
        orgCategories = new Set();
        categoriesByOrg.set(row.organization_id, orgCategories);
      }
      // Category rows are tenant-specific; compare the shared slug so two
      // companies in the same industry actually match.
      orgCategories.add(categoryKeys.get(row.category_id) || row.category_id);
    }
    const callerCategories = categoriesByOrg.get(orgId) || new Set<string>();

    const trustScores = await this.trustScoreMap(orgIds);
    const scored = eligible.map((org) => {
      let score = 0;
      const reasons: string[] = [];
      const trust = trustScores.get(org.id) || 0;

      if (String(org.verification_status || '').toLowerCase() === 'verified') {
        score += 3;
        reasons.push('Verified company');
      }
      if (
        caller.country &&
        org.country &&
        caller.country.toLowerCase() === org.country.toLowerCase()
      ) {
        score += 2;
        reasons.push(`Same country: ${org.country}`);
      }
      if (
        caller.state &&
        org.state &&
        caller.state.toLowerCase() === org.state.toLowerCase()
      ) {
        score += 1;
        reasons.push(`Same state: ${org.state}`);
      }
      if (
        caller.city &&
        org.city &&
        caller.city.toLowerCase() === org.city.toLowerCase()
      ) {
        score += 2;
        reasons.push(`Same city: ${org.city}`);
      }

      const categories = categoriesByOrg.get(org.id) || new Set<string>();
      let shared = 0;
      for (const categoryId of categories) {
        if (callerCategories.has(categoryId)) shared += 1;
      }
      if (shared > 0) {
        score += Math.min(shared, 5) * 5;
        reasons.push(
          `${shared} shared product ${shared === 1 ? 'category' : 'categories'}`,
        );
      }
      if (trust > 0) {
        score += trust;
        if (trust >= 4) reasons.push(`High trust score (${trust.toFixed(1)})`);
      }
      if (reasons.length === 0) reasons.push('New company on the network');

      return { org, score, reasons };
    });

    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, take);
    const projected = await this.projectPublicOrganizations(
      top.map((item) => item.org),
    );
    return projected.map((organization, index) => ({
      ...organization,
      match_score: top[index].score,
      match_reasons: top[index].reasons.slice(0, 3),
    }));
  }

  async createConnectionRequest(
    senderOrgId: string,
    receiverOrgId: string,
    actorId?: string,
  ): Promise<OrganizationConnection> {
    if (!receiverOrgId || typeof receiverOrgId !== 'string') {
      throw new BadRequestException('receiver_org_id is required');
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        receiverOrgId,
      )
    ) {
      throw new BadRequestException('receiver_org_id must be a valid UUID');
    }
    if (senderOrgId === receiverOrgId) {
      throw new ConflictException('Cannot connect with your own organization');
    }
    const receiverOrg = await this.orgRepository.findOne({
      where: { id: receiverOrgId },
    });
    if (!receiverOrg) {
      throw new NotFoundException('Target organization not found');
    }
    if (receiverOrg.is_active === false) {
      throw new BadRequestException('Target organization is not active');
    }
    if (receiverOrg.type?.toLowerCase() === 'personal') {
      throw new BadRequestException(
        'This account has not completed a company profile yet',
      );
    }
    // Match the public identity rule: a half-saved profile is still a personal
    // account, so it cannot receive company connection requests.
    if (receiverOrgId !== PLATFORM_ORGANIZATION_ID) {
      const receiverProfile = await this.companyProfileRepository.findOne({
        where: { org_id: receiverOrgId },
        select: [
          'id',
          'company_name',
          'email',
          'phone',
          'company_type',
          'establishment_nature',
          'founded_year',
          'employee_count_range',
          'revenue_range',
          'logo_url',
          'latitude',
          'longitude',
          'description',
        ],
      });
      if (receiverProfile && !isCompanyProfileComplete(receiverProfile)) {
        throw new BadRequestException(
          'This account has not completed a company profile yet',
        );
      }
    }
    // Guard: the company profile is the source of truth for business
    // identity. Accounts (including legacy rows typed Buyer/Supplier) that
    // never completed one cannot invite other companies.
    const senderOrg = await this.orgRepository.findOne({
      where: { id: senderOrgId },
    });
    if (!senderOrg) {
      throw new NotFoundException('Sender organization not found');
    }
    const senderProfile = await this.companyProfileRepository.findOne({
      where: { org_id: senderOrgId },
      select: [
        'id',
        'company_name',
        'email',
        'phone',
        'company_type',
        'establishment_nature',
        'founded_year',
        'employee_count_range',
        'revenue_range',
        'logo_url',
        'latitude',
        'longitude',
        'description',
      ],
    });
    const senderIsRegistered = Boolean(
      senderProfile && isCompanyProfileComplete(senderProfile),
    );

    if (senderIsRegistered) {
      // Keep the legacy org type in sync with the profile.
      if (senderOrg.type?.toLowerCase() === 'personal') {
        senderOrg.type = senderProfile.company_type || 'Company';
        await this.orgRepository.save(senderOrg);
      }
    } else if (senderOrgId !== PLATFORM_ORGANIZATION_ID) {
      throw new BadRequestException(
        'Please complete your company profile first before connecting with other companies. Go to Ecosystem Profile > Business Identity.',
      );
    }

    if (senderOrgId === receiverOrgId) {
      throw new ConflictException('Cannot connect with your own organization');
    }

    const requestedByName = await this.actorDisplayName(actorId);
    const existing = await this.connectionRepository.findOne({
      where: [
        { sender_org_id: senderOrgId, receiver_org_id: receiverOrgId },
        { sender_org_id: receiverOrgId, receiver_org_id: senderOrgId },
      ],
    });

    if (existing) {
      if (existing.status === 'rejected') {
        // Allow sending connection request again if previously rejected
        existing.status = 'pending';
        existing.sender_org_id = senderOrgId;
        existing.receiver_org_id = receiverOrgId;
        existing.requested_by = actorId || null;
        existing.requested_by_name = requestedByName;
        existing.responded_by = null;
        existing.responded_by_name = null;
        existing.responded_at = null;
        const saved = await this.connectionRepository.save(existing);
        await this.auditService.log({
          organization_id: senderOrgId,
          actor_user_id: actorId,
          action: 'connection.request_reopened',
          resource_type: 'organization_connection',
          resource_id: saved.id,
          metadata: { receiver_org_id: receiverOrgId },
        });
        await this.notifyOrgAdmins(receiverOrgId, {
          title: 'New connection request',
          body: `${senderOrg.name} wants to connect with your company.`,
          type: 'connection_request',
          action: '/workspace/connections',
        });
        return saved;
      }
      if (existing.status === 'accepted') {
        throw new ConflictException(
          'You are already connected with this company',
        );
      }
      throw new ConflictException(
        'A connection request is already pending with this company',
      );
    }

    const conn = this.connectionRepository.create({
      sender_org_id: senderOrgId,
      receiver_org_id: receiverOrgId,
      status: 'pending',
      requested_by: actorId || null,
      requested_by_name: requestedByName,
    });
    let saved: OrganizationConnection;
    try {
      saved = await this.connectionRepository.save(conn);
    } catch (error) {
      // Two simultaneous requests (or an A→B / B→A race) hit the unordered
      // pair index; surface a clean conflict rather than a 500.
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(
          'A connection request already exists with this company',
        );
      }
      throw error;
    }
    await this.auditService.log({
      organization_id: senderOrgId,
      actor_user_id: actorId,
      action: 'connection.request_created',
      resource_type: 'organization_connection',
      resource_id: saved.id,
      metadata: { receiver_org_id: receiverOrgId },
    });
    await this.notifyOrgAdmins(receiverOrgId, {
      title: 'New connection request',
      body: `${senderOrg.name} wants to connect with your company.`,
      type: 'connection_request',
      action: '/workspace/connections',
    });
    return saved;
  }

  async acceptConnectionRequest(
    orgId: string,
    connectionId: string,
    actorId?: string,
  ): Promise<OrganizationConnection> {
    return this.respondToConnection(orgId, connectionId, actorId, 'accepted');
  }

  async rejectConnectionRequest(
    orgId: string,
    connectionId: string,
    actorId?: string,
  ): Promise<OrganizationConnection> {
    return this.respondToConnection(orgId, connectionId, actorId, 'rejected');
  }

  /**
   * Accept and reject share one atomic transition: only a pending request
   * addressed to this organisation can move, so two members (or an accept and
   * a reject racing together) cannot both write a decision.
   */
  private async respondToConnection(
    orgId: string,
    connectionId: string,
    actorId: string | undefined,
    status: 'accepted' | 'rejected',
  ): Promise<OrganizationConnection> {
    const actorName = await this.actorDisplayName(actorId);
    const result = await this.connectionRepository
      .createQueryBuilder()
      .update(OrganizationConnection)
      .set({
        status,
        responded_by: actorId || null,
        responded_by_name: actorName,
        responded_at: new Date(),
      })
      .where('id = :connectionId', { connectionId })
      .andWhere('receiver_org_id = :orgId', { orgId })
      .andWhere('status = :pending', { pending: 'pending' })
      .execute();

    const current = await this.connectionRepository.findOne({
      where: { id: connectionId },
    });
    if (!current) throw new NotFoundException('Connection request not found');
    if (!result.affected) {
      if (current.receiver_org_id !== orgId) {
        throw new ConflictException(
          `Only the receiver organization can ${status === 'accepted' ? 'accept' : 'reject'} this connection request`,
        );
      }
      throw new ConflictException(
        `Only pending requests can be ${status === 'accepted' ? 'accepted' : 'rejected'} (current status: ${current.status})`,
      );
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action:
        status === 'accepted'
          ? 'connection.request_accepted'
          : 'connection.request_rejected',
      resource_type: 'organization_connection',
      resource_id: current.id,
      metadata: { partner_org_id: current.sender_org_id },
    });
    await this.notifyConnectionDecision(orgId, current.sender_org_id, status);
    return current;
  }

  private async notifyConnectionDecision(
    actorOrgId: string,
    counterpartyOrgId: string,
    status: 'accepted' | 'rejected',
  ): Promise<void> {
    try {
      const actorOrg = await this.orgRepository.findOne({
        where: { id: actorOrgId },
        select: ['id', 'name'],
      });
      await this.notifyOrgAdmins(counterpartyOrgId, {
        title:
          status === 'accepted'
            ? 'Connection request accepted'
            : 'Connection request declined',
        body: `${actorOrg?.name || 'A company'} ${status} your connection request.`,
        type: `connection_${status}`,
        action: '/workspace/connections',
      });
    } catch (err) {
      this.logger.warn(
        `Connection decision notification failed: ${err.message}`,
      );
    }
  }

  async getConnectionStatus(
    orgId1: string,
    orgId2: string,
  ): Promise<OrganizationConnection | null> {
    return this.connectionRepository.findOne({
      where: [
        { sender_org_id: orgId1, receiver_org_id: orgId2 },
        { sender_org_id: orgId2, receiver_org_id: orgId1 },
      ],
    });
  }

  async listMyConnections(orgId: string): Promise<OrganizationConnection[]> {
    const rows = await this.connectionRepository.find({
      where: [{ sender_org_id: orgId }, { receiver_org_id: orgId }],
      relations: ['sender_organization', 'receiver_organization'],
      order: { created_at: 'DESC' },
      take: 500,
    });
    const trustScores = await this.trustScoreMap([
      ...rows.map((row) => row.sender_org_id),
      ...rows.map((row) => row.receiver_org_id),
    ]);
    const actorIds = [
      ...new Set(
        rows
          .flatMap((row) => [row.requested_by, row.responded_by])
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const actors = actorIds.length
      ? await this.userRepository.find({
          where: { id: In(actorIds) },
          select: ['id', 'first_name', 'last_name', 'email'],
        })
      : [];
    const actorNames = new Map(
      actors.map((user) => [
        user.id,
        `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email,
      ]),
    );
    // Never expose the raw counterparty entity: it carries tax ids,
    // registration numbers, contact data and internal settings even when the
    // request is still pending or was rejected.
    return rows.map((row) => {
      const safe = new OrganizationConnection();
      Object.assign(safe, {
        id: row.id,
        sender_org_id: row.sender_org_id,
        receiver_org_id: row.receiver_org_id,
        status: row.status,
        requested_by: row.requested_by || null,
        requested_by_name:
          row.requested_by_name ||
          (row.requested_by ? actorNames.get(row.requested_by) || null : null),
        responded_by: row.responded_by || null,
        responded_by_name:
          row.responded_by_name ||
          (row.responded_by ? actorNames.get(row.responded_by) || null : null),
        responded_at: row.responded_at || null,
        sender_organization: this.toPublicOrganization(
          row.sender_organization,
          trustScores,
        ),
        receiver_organization: this.toPublicOrganization(
          row.receiver_organization,
          trustScores,
        ),
        created_at: row.created_at,
        updated_at: row.updated_at,
      });
      return safe;
    });
  }

  /**
   * Returns the key contacts of an accepted partner organisation. Contact
   * details are only disclosed once a connection has been accepted by both
   * sides, and only for active members of that organisation.
   */
  async getPartnerContacts(
    orgId: string,
    partnerOrgId: string,
  ): Promise<{
    organization: { id: string; name: string };
    contacts: Array<{
      id: string;
      first_name: string;
      last_name: string;
      email: string;
      phone: string | null;
      role: string;
      department: string | null;
      avatar_url: string | null;
    }>;
  }> {
    if (!partnerOrgId) {
      throw new BadRequestException('partner organisation id is required');
    }
    if (partnerOrgId === orgId) {
      throw new BadRequestException(
        'Use your own team directory for internal contacts',
      );
    }

    const connection = await this.connectionRepository.findOne({
      where: [
        {
          sender_org_id: orgId,
          receiver_org_id: partnerOrgId,
          status: 'accepted',
        },
        {
          sender_org_id: partnerOrgId,
          receiver_org_id: orgId,
          status: 'accepted',
        },
      ],
    });
    if (!connection) {
      throw new ForbiddenException(
        'Contact details are only available for accepted connections',
      );
    }

    const partnerOrg = await this.orgRepository.findOne({
      where: { id: partnerOrgId },
      select: ['id', 'name'],
    });
    if (!partnerOrg) {
      throw new NotFoundException('Organisation not found');
    }

    const users = await this.userRepository.find({
      where: { organization_id: partnerOrgId, status: 'active' },
      select: [
        'id',
        'first_name',
        'last_name',
        'email',
        'phone',
        'role',
        'department',
        'avatar_url',
      ],
      order: { first_name: 'ASC', last_name: 'ASC' },
      take: 100,
    });

    return {
      organization: { id: partnerOrg.id, name: partnerOrg.name },
      contacts: users.map((user) => ({
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        phone: user.phone || null,
        role: user.role,
        department: user.department || null,
        avatar_url: user.avatar_url || null,
      })),
    };
  }

  /**
   * Removes a connection. Either side may disconnect; the row is deleted so
   * that a fresh request can be sent later without inheriting old state.
   */
  async removeConnection(
    orgId: string,
    connectionId: string,
    actorId?: string,
  ): Promise<{ removed: boolean }> {
    const connection = await this.connectionRepository.findOne({
      where: { id: connectionId },
    });
    if (!connection) throw new NotFoundException('Connection not found');
    if (
      connection.sender_org_id !== orgId &&
      connection.receiver_org_id !== orgId
    ) {
      // 404 avoids confirming the existence of another tenant's connection.
      throw new NotFoundException('Connection not found');
    }

    await this.connectionRepository.delete({ id: connectionId });

    const counterpartyOrgId =
      connection.sender_org_id === orgId
        ? connection.receiver_org_id
        : connection.sender_org_id;

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'organization.connection_removed',
      resource_type: 'organization_connection',
      resource_id: connectionId,
      metadata: {
        sender_org_id: connection.sender_org_id,
        receiver_org_id: connection.receiver_org_id,
        previous_status: connection.status,
      },
    });

    try {
      const actorOrg = await this.orgRepository.findOne({
        where: { id: orgId },
        select: ['id', 'name'],
      });
      const wasPending = connection.status === 'pending';
      await this.notifyOrgAdmins(counterpartyOrgId, {
        title: wasPending
          ? 'Connection request withdrawn'
          : 'Partnership removed',
        body: wasPending
          ? `${actorOrg?.name || 'A company'} withdrew its connection request.`
          : `${actorOrg?.name || 'A company'} removed your B2B connection.`,
        type: 'connection_removed',
        action: '/workspace/connections',
      });
    } catch (err) {
      this.logger.warn(
        `Connection removal notification failed: ${err.message}`,
      );
    }

    this.realtime.emitOrgEvent(orgId, 'connection:update', {
      id: connectionId,
      status: 'deleted',
      previous_status: connection.status,
    });

    return { removed: true };
  }

  // ============================================================
  // Geo / Coordinates Operations
  // ============================================================

  async updateOrgCoordinates(
    orgId: string,
    latitude: number,
    longitude: number,
    actorId?: string,
  ): Promise<Organization> {
    const org = await this.orgRepository.findOne({ where: { id: orgId } });
    if (!org) throw new NotFoundException('Organization not found');

    org.latitude = latitude;
    org.longitude = longitude;
    const saved = await this.orgRepository.save(org);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'organization.update_coordinates',
      resource_type: 'organization',
      resource_id: orgId,
      metadata: { latitude, longitude },
    });

    this.logger.log(
      `Organization ${orgId} coordinates updated: ${latitude}, ${longitude}`,
    );
    return saved;
  }

  async findNearbyOrganizations(
    lat: number,
    lng: number,
    radiusKm: number = 100,
    excludeOrgId?: string,
  ): Promise<
    Array<{
      id: string;
      name: string;
      type: string;
      description: string | null;
      website: string | null;
      city: string | null;
      state: string | null;
      country: string | null;
      logo_url: string | null;
      verification_status: string;
      trust_score: number | null;
      latitude: number | null;
      longitude: number | null;
      distance_km: number;
    }>
  > {
    // Hide organisations the caller already has an active or pending link
    // with. A rejected request must not hide a discoverable company forever.
    let connectedOrgIds: string[] = [];
    if (excludeOrgId) {
      const connections = await this.connectionRepository.find({
        where: [
          { sender_org_id: excludeOrgId, status: In(['accepted', 'pending']) },
          {
            receiver_org_id: excludeOrgId,
            status: In(['accepted', 'pending']),
          },
        ],
      });
      connectedOrgIds = connections.map((conn) =>
        conn.sender_org_id === excludeOrgId
          ? conn.receiver_org_id
          : conn.sender_org_id,
      );
    }

    // Bounding box in SQL keeps the scan bounded even when the platform grows;
    // filtering after an unordered LIMIT used to silently drop nearby rows.
    const latDelta = Math.max(radiusKm / 111, 0.01);
    const lngDelta = Math.max(
      radiusKm / (111 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01)),
      0.01,
    );
    const where = {
      is_active: true,
      latitude: Between(lat - latDelta, lat + latDelta),
      longitude: Between(lng - lngDelta, lng + lngDelta),
    };
    const allOrgs = await this.orgRepository.find({
      where,
      take: 1000,
    });

    // 3. Filter and calculate distance, returning a public-safe projection.
    // Nearby discovery must not disclose tenant contact data (email, phone,
    // tax/registration numbers, settings or preferences).
    const trustScores = await this.trustScoreMap(allOrgs.map((org) => org.id));
    const results = allOrgs
      .filter((org) => org.latitude != null && org.longitude != null)
      .filter((org) => (org.type || '').toLowerCase() !== 'personal')
      .filter((org) => !excludeOrgId || org.id !== excludeOrgId)
      .filter((org) => !connectedOrgIds.includes(org.id))
      .map((org) => ({
        id: org.id,
        name: org.name,
        type: org.type,
        description: org.description || null,
        website: org.website || null,
        city: org.city || null,
        state: org.state || null,
        country: org.country || null,
        logo_url: org.logo_url || null,
        verification_status: org.verification_status,
        trust_score: trustScores.get(org.id) ?? null,
        latitude: Number(org.latitude),
        longitude: Number(org.longitude),
        distance_km: this.haversineDistance(
          lat,
          lng,
          Number(org.latitude),
          Number(org.longitude),
        ),
      }))
      .filter((org) => org.distance_km <= radiusKm)
      .sort((a, b) => a.distance_km - b.distance_km)
      .slice(0, 100);

    return results;
  }

  async getConnectedOrgsWithCoordinates(orgId: string): Promise<
    Array<{
      id: string;
      name: string;
      type: string;
      latitude: number | null;
      longitude: number | null;
      city: string | null;
      state: string | null;
      country: string | null;
      status: string;
      connection_status: string;
      distance_km: number | null;
    }>
  > {
    const connections = await this.connectionRepository.find({
      where: [
        { sender_org_id: orgId, status: 'accepted' },
        { receiver_org_id: orgId, status: 'accepted' },
      ],
      relations: ['sender_organization', 'receiver_organization'],
    });

    const myOrg = await this.orgRepository.findOne({ where: { id: orgId } });
    const myLat = myOrg?.latitude != null ? Number(myOrg.latitude) : null;
    const myLng = myOrg?.longitude != null ? Number(myOrg.longitude) : null;

    return connections
      .map((conn) => {
        const partnerOrg =
          conn.sender_org_id === orgId
            ? conn.receiver_organization
            : conn.sender_organization;

        if (!partnerOrg) return null;

        let distance_km: number | null = null;
        if (
          myLat !== null &&
          myLng !== null &&
          partnerOrg.latitude != null &&
          partnerOrg.longitude != null
        ) {
          distance_km = this.haversineDistance(
            myLat,
            myLng,
            Number(partnerOrg.latitude),
            Number(partnerOrg.longitude),
          );
        }

        return {
          id: partnerOrg.id,
          name: partnerOrg.name,
          type: partnerOrg.type,
          latitude:
            partnerOrg.latitude != null ? Number(partnerOrg.latitude) : null,
          longitude:
            partnerOrg.longitude != null ? Number(partnerOrg.longitude) : null,
          city: partnerOrg.city || null,
          state: partnerOrg.state || null,
          country: partnerOrg.country || null,
          status: partnerOrg.status,
          connection_status: conn.status,
          distance_km,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }

  private haversineDistance(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
  ): number {
    const toRad = (v: number) => (v * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 100) / 100;
  }

  private async actorDisplayName(userId?: string): Promise<string | null> {
    if (!userId) return null;
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: ['id', 'first_name', 'last_name', 'email'],
    });
    if (!user) return null;
    return (
      `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
      user.email ||
      null
    );
  }

  private isUniqueViolation(error: any): boolean {
    const code = error?.code || error?.driverError?.code;
    return (
      code === '23505' ||
      code === 'SQLITE_CONSTRAINT' ||
      String(error?.message || '').includes('UNIQUE constraint failed')
    );
  }

  // ============================================================
  // Product-level connections (Product Ecosystem)
  // ============================================================

  /**
   * Product connections are deliberately separate from company connections:
   * a personal account can connect to a listing, the listing's seller decides
   * whether to accept, and My Network only keeps direct company relationships.
   */
  async createProductConnection(
    buyerOrgId: string,
    productId: string,
    actorId?: string,
  ): Promise<ProductConnection> {
    if (!productId || typeof productId !== 'string') {
      throw new BadRequestException('product_id is required');
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        productId,
      )
    ) {
      throw new BadRequestException('product_id must be a valid UUID');
    }
    if (!buyerOrgId) {
      throw new BadRequestException(
        'An organisation is required to connect with a product',
      );
    }

    const product = await this.productRepository.findOne({
      where: { id: productId },
      relations: ['organization'],
    });
    if (
      !product ||
      product.is_active === false ||
      product.status !== 'active' ||
      product.visibility !== 'public'
    ) {
      throw new NotFoundException('Product not found');
    }
    const supplierOrg = product.organization;
    if (!supplierOrg || supplierOrg.is_active === false) {
      throw new BadRequestException('Product seller is not active');
    }
    if (supplierOrg.id === buyerOrgId) {
      throw new ConflictException('Cannot connect with your own product');
    }
    if (supplierOrg.type?.toLowerCase() === 'personal') {
      throw new BadRequestException(
        'This seller has not completed a company profile yet',
      );
    }

    const requestedByName = await this.actorDisplayName(actorId);
    const existing = await this.productConnectionRepository.findOne({
      where: { buyer_org_id: buyerOrgId, product_id: productId },
    });

    if (existing) {
      if (existing.status === 'rejected') {
        existing.status = 'pending';
        existing.supplier_org_id = supplierOrg.id;
        existing.requested_by = actorId || null;
        existing.requested_by_name = requestedByName;
        existing.responded_by = null;
        existing.responded_by_name = null;
        existing.responded_at = null;
        const saved = await this.productConnectionRepository.save(existing);
        await this.auditService.log({
          organization_id: buyerOrgId,
          actor_user_id: actorId,
          action: 'product_connection.request_reopened',
          resource_type: 'product_connection',
          resource_id: saved.id,
          metadata: { product_id: productId, supplier_org_id: supplierOrg.id },
        });
        await this.notifyOrgAdmins(supplierOrg.id, {
          title: 'New product connection request',
          body: `${(await this.actorDisplayName(actorId)) || 'A buyer'} wants to connect with ${product.name}.`,
          type: 'product_connection_request',
          action: '/workspace/connections?tab=products',
        });
        return saved;
      }
      if (existing.status === 'accepted') {
        throw new ConflictException(
          'You are already connected to this product',
        );
      }
      throw new ConflictException(
        'A product connection request is already pending',
      );
    }

    const connection = this.productConnectionRepository.create({
      buyer_org_id: buyerOrgId,
      supplier_org_id: supplierOrg.id,
      product_id: productId,
      status: 'pending',
      requested_by: actorId || null,
      requested_by_name: requestedByName,
    });

    let saved: ProductConnection;
    try {
      saved = await this.productConnectionRepository.save(connection);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(
          'A product connection request already exists',
        );
      }
      throw error;
    }

    await this.auditService.log({
      organization_id: buyerOrgId,
      actor_user_id: actorId,
      action: 'product_connection.request_created',
      resource_type: 'product_connection',
      resource_id: saved.id,
      metadata: { product_id: productId, supplier_org_id: supplierOrg.id },
    });
    await this.notifyOrgAdmins(supplierOrg.id, {
      title: 'New product connection request',
      body: `${requestedByName || 'A buyer'} wants to connect with ${product.name}.`,
      type: 'product_connection_request',
      action: '/workspace/connections?tab=products',
    });

    return saved;
  }

  async listMyProductConnections(orgId: string): Promise<any[]> {
    if (!orgId) return [];
    // The product-connection table stores organisation and product ids as
    // varchar for migration safety, while their entities use uuid keys.
    // Joining them at SQL level raises `uuid = character varying`, so resolve
    // the organisations and products in separate queries.
    const rows = await this.productConnectionRepository.find({
      where: [{ buyer_org_id: orgId }, { supplier_org_id: orgId }],
      order: { created_at: 'DESC' },
      take: 500,
    });
    if (rows.length === 0) return [];

    const productIds = Array.from(
      new Set(rows.map((row) => row.product_id).filter(Boolean)),
    );
    const orgIds = Array.from(
      new Set(
        rows
          .flatMap((row) => [row.buyer_org_id, row.supplier_org_id])
          .filter(Boolean),
      ),
    );
    const [products, organizations] = await Promise.all([
      productIds.length
        ? this.productRepository.find({
            where: { id: In(productIds) },
            relations: ['images', 'organization'],
          })
        : Promise.resolve([]),
      orgIds.length
        ? this.orgRepository.find({ where: { id: In(orgIds) } })
        : Promise.resolve([]),
    ]);
    const productMap = new Map(
      products.map((product) => [product.id, product]),
    );
    const organizationMap = new Map(
      organizations.map((organization) => [organization.id, organization]),
    );
    const trustScores = await this.trustScoreMap(orgIds);

    return rows.map((row) => ({
      ...row,
      role: row.buyer_org_id === orgId ? 'buyer' : 'supplier',
      buyer_organization: this.toPublicOrganization(
        organizationMap.get(row.buyer_org_id),
        trustScores,
      ),
      supplier_organization: this.toPublicOrganization(
        organizationMap.get(row.supplier_org_id),
        trustScores,
      ),
      product: productMap.get(row.product_id) || null,
    }));
  }

  async getProductConnectionStatus(
    orgId: string,
    productId: string,
  ): Promise<ProductConnection | null> {
    if (!orgId || !productId) return null;
    return this.productConnectionRepository.findOne({
      where: { buyer_org_id: orgId, product_id: productId },
    });
  }

  async acceptProductConnection(
    orgId: string,
    connectionId: string,
    actorId?: string,
  ): Promise<ProductConnection> {
    return this.respondToProductConnection(
      orgId,
      connectionId,
      actorId,
      'accepted',
    );
  }

  async rejectProductConnection(
    orgId: string,
    connectionId: string,
    actorId?: string,
  ): Promise<ProductConnection> {
    return this.respondToProductConnection(
      orgId,
      connectionId,
      actorId,
      'rejected',
    );
  }

  private async respondToProductConnection(
    orgId: string,
    connectionId: string,
    actorId: string | undefined,
    status: 'accepted' | 'rejected',
  ): Promise<ProductConnection> {
    if (!orgId) {
      throw new ForbiddenException('Missing organization context');
    }
    const actorName = await this.actorDisplayName(actorId);
    const result = await this.productConnectionRepository
      .createQueryBuilder()
      .update(ProductConnection)
      .set({
        status,
        responded_by: actorId || null,
        responded_by_name: actorName,
        responded_at: new Date(),
      })
      .where('id = :connectionId', { connectionId })
      .andWhere('supplier_org_id = :orgId', { orgId })
      .andWhere('status = :pending', { pending: 'pending' })
      .execute();

    const current = await this.productConnectionRepository.findOne({
      where: { id: connectionId },
    });
    if (!current) throw new NotFoundException('Product connection not found');
    if (!result.affected) {
      if (current.supplier_org_id !== orgId) {
        throw new ConflictException(
          'Only the product seller can respond to this request',
        );
      }
      throw new ConflictException(
        `Only pending requests can be ${status === 'accepted' ? 'accepted' : 'rejected'} (current status: ${current.status})`,
      );
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action:
        status === 'accepted'
          ? 'product_connection.request_accepted'
          : 'product_connection.request_rejected',
      resource_type: 'product_connection',
      resource_id: current.id,
      metadata: { buyer_org_id: current.buyer_org_id },
    });
    const sellerOrg = await this.orgRepository.findOne({
      where: { id: orgId },
      select: ['id', 'name'],
    });
    await this.notifyOrgAdmins(current.buyer_org_id, {
      title:
        status === 'accepted'
          ? 'Product connection accepted'
          : 'Product connection declined',
      body: `${sellerOrg?.name || 'The seller'} ${status} your product connection request.`,
      type: `product_connection_${status}`,
      action: '/workspace/connections?tab=products',
    });
    return current;
  }

  async removeProductConnection(
    orgId: string,
    connectionId: string,
    actorId?: string,
  ): Promise<{ success: boolean }> {
    if (!orgId) {
      throw new ForbiddenException('Missing organization context');
    }
    const connection = await this.productConnectionRepository.findOne({
      where: { id: connectionId },
    });
    if (
      !connection ||
      (connection.buyer_org_id !== orgId &&
        connection.supplier_org_id !== orgId)
    ) {
      throw new NotFoundException('Product connection not found');
    }
    await this.productConnectionRepository.delete(connectionId);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'product_connection.removed',
      resource_type: 'product_connection',
      resource_id: connectionId,
      metadata: {
        product_id: connection.product_id,
        buyer_org_id: connection.buyer_org_id,
        supplier_org_id: connection.supplier_org_id,
      },
    });
    const counterpartyOrgId =
      connection.buyer_org_id === orgId
        ? connection.supplier_org_id
        : connection.buyer_org_id;
    const actorOrg = await this.orgRepository.findOne({
      where: { id: orgId },
      select: ['id', 'name'],
    });
    await this.notifyOrgAdmins(counterpartyOrgId, {
      title: 'Product connection removed',
      body: `${actorOrg?.name || 'The other party'} removed a product connection.`,
      type: 'product_connection_removed',
      action: '/workspace/connections?tab=products',
    });
    return { success: true };
  }
}
