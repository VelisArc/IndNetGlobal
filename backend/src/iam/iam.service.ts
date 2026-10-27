import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { User } from './entities/user.entity';
import { Organization } from './entities/organization.entity';
import { Team } from './entities/team.entity';
import { OrganizationConnection } from './entities/organization-connection.entity';
import { AuditService } from '../audit/audit.service';
import { ROLE_PERMISSIONS } from '../constants/permissions.constants';
import { hashPassword, verifyPassword } from '../utils/hash.util';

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
    private readonly auditService: AuditService,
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
    if (!data.first_name?.trim() || !data.last_name?.trim()) {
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
    const saved = await this.userRepository.save(user);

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
  ): Promise<User | undefined> {
    const user = await this.userRepository.findOne({
      where: { id },
      relations: ['organization', 'team'],
    });
    if (!user) return undefined;
    this.assertSameTenant(user, organizationId, actorRole);
    return user;
  }

  async findUsersByOrg(orgId: string): Promise<User[]> {
    return this.userRepository.find({
      where: { organization_id: orgId },
      relations: ['team'],
      order: { created_at: 'DESC' },
    });
  }

  async findUsersByTeam(teamId: string, orgId: string): Promise<User[]> {
    // Scope by organisation as well so a team id from another tenant cannot
    // be used to enumerate its members.
    return this.userRepository.find({
      where: { team_id: teamId, organization_id: orgId },
    });
  }

  async updateUser(
    id: string,
    data: UpdateUserDto,
    actorId?: string,
    actorOrgId?: string,
    actorRole: string = 'org_admin',
  ): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    this.assertSameTenant(user, actorOrgId, actorRole);

    const allowedFields: Array<keyof UpdateUserDto> = [
      'first_name',
      'last_name',
      'phone',
      'team_id',
      'status',
      'language',
      'timezone',
      'preferences',
    ];

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        (user as any)[field] = data[field];
      }
    }

    if (data.role !== undefined) {
      user.role = this.resolveRole(data.role, actorRole);
    }

    if (data.status !== undefined) {
      if (!IamService.ALLOWED_USER_STATUSES.includes(data.status)) {
        throw new BadRequestException('Invalid user status');
      }
      user.status = data.status;
    }

    if (data.team_id) {
      const team = await this.teamRepository.findOne({
        where: { id: data.team_id, organization_id: user.organization_id },
      });
      if (!team) {
        throw new BadRequestException(
          'Team does not belong to this organization',
        );
      }
    }

    const saved = await this.userRepository.save(user);

    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: actorId,
      action: 'user.update',
      resource_type: 'user',
      resource_id: id,
      metadata: { updated_fields: Object.keys(data) },
    });

    return saved;
  }

  async deleteUser(
    id: string,
    actorId?: string,
    actorOrgId?: string,
    actorRole: string = 'org_admin',
  ): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    this.assertSameTenant(user, actorOrgId, actorRole);

    if (actorId && actorId === id) {
      throw new BadRequestException(
        'You cannot delete your own account through this endpoint',
      );
    }

    const orgId = user.organization_id;
    // User has no @DeleteDateColumn, so softRemove() throws at runtime.
    await this.userRepository.remove(user);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'user.delete',
      resource_type: 'user',
      resource_id: id,
    });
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
    return this.orgRepository.findOne({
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
  }

  async findAllOrganizations(
    filter?: Partial<Organization> & { q?: string },
  ): Promise<Organization[]> {
    const qb = this.orgRepository
      .createQueryBuilder('org')
      .where('org.is_active = true')
      .andWhere('(org.type IS NULL OR LOWER(org.type) != :personal)', {
        personal: 'personal',
      });

    const trimmedQuery = filter?.q?.trim();
    if (trimmedQuery && trimmedQuery.length >= 2) {
      qb.andWhere(
        '(LOWER(org.name) LIKE :q OR LOWER(org.description) LIKE :q)',
        {
          q: `%${trimmedQuery.toLowerCase()}%`,
        },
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

    const organizations = await qb
      .orderBy('org.verification_status', 'DESC')
      .addOrderBy('org.created_at', 'DESC')
      .take(50)
      .getMany();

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
    return organizations.map((org) => {
      const result: any = {};
      for (const field of publicFields) result[field] = org[field];
      return result;
    }) as Organization[];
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
    await this.orgRepository.delete(id);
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
    if (!team) return undefined;
    if (orgId && team.organization_id && team.organization_id !== orgId) {
      throw new NotFoundException('Team not found');
    }
    return team;
  }

  async findTeamsByOrg(orgId: string): Promise<Team[]> {
    return this.teamRepository.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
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

  async createConnectionRequest(
    senderOrgId: string,
    receiverOrgId: string,
  ): Promise<OrganizationConnection> {
    if (!receiverOrgId || typeof receiverOrgId !== 'string') {
      throw new BadRequestException('receiver_org_id is required');
    }
    const receiverOrg = await this.orgRepository.findOne({
      where: { id: receiverOrgId },
    });
    if (!receiverOrg) {
      throw new NotFoundException('Target organization not found');
    }
    // Guard: user must have a real company (not personal account) to connect
    const senderOrg = await this.orgRepository.findOne({
      where: { id: senderOrgId },
    });
    if (!senderOrg) {
      throw new NotFoundException('Sender organization not found');
    }
    if (senderOrg.type?.toLowerCase() === 'personal') {
      // Check if user has created a company profile that hasn't synced the legacy org type yet
      const companyProfile = await this.orgRepository.manager
        .createQueryBuilder()
        .select('p.id', 'id')
        .addSelect('p.company_type', 'company_type')
        .from('company_profiles', 'p')
        .where('p.org_id = :orgId', { orgId: senderOrgId })
        .getRawOne();

      if (companyProfile) {
        senderOrg.type = companyProfile.company_type || 'Company';
        await this.orgRepository.save(senderOrg);
      } else {
        throw new BadRequestException(
          'Please create your company profile first before connecting with other companies. Go to Ecosystem Profile > Business Identity > Create Company.',
        );
      }
    }

    if (senderOrgId === receiverOrgId) {
      throw new ConflictException('Cannot connect with your own organization');
    }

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
        const saved = await this.connectionRepository.save(existing);
        await this.auditService.log({
          organization_id: senderOrgId,
          action: 'connection.request_reopened',
          resource_type: 'organization_connection',
          resource_id: saved.id,
          metadata: { receiver_org_id: receiverOrgId },
        });
        return saved;
      }
      return existing;
    }

    const conn = this.connectionRepository.create({
      sender_org_id: senderOrgId,
      receiver_org_id: receiverOrgId,
      status: 'pending',
    });
    const saved = await this.connectionRepository.save(conn);
    await this.auditService.log({
      organization_id: senderOrgId,
      action: 'connection.request_created',
      resource_type: 'organization_connection',
      resource_id: saved.id,
      metadata: { receiver_org_id: receiverOrgId },
    });
    return saved;
  }

  async acceptConnectionRequest(
    orgId: string,
    connectionId: string,
  ): Promise<OrganizationConnection> {
    const conn = await this.connectionRepository.findOne({
      where: { id: connectionId },
    });
    if (!conn) throw new NotFoundException('Connection request not found');
    if (conn.receiver_org_id !== orgId) {
      throw new ConflictException(
        'Only the receiver organization can accept this connection request',
      );
    }
    conn.status = 'accepted';
    const saved = await this.connectionRepository.save(conn);
    await this.auditService.log({
      organization_id: orgId,
      action: 'connection.request_accepted',
      resource_type: 'organization_connection',
      resource_id: saved.id,
      metadata: { partner_org_id: conn.sender_org_id },
    });
    return saved;
  }

  async rejectConnectionRequest(
    orgId: string,
    connectionId: string,
  ): Promise<OrganizationConnection> {
    const conn = await this.connectionRepository.findOne({
      where: { id: connectionId },
    });
    if (!conn) throw new NotFoundException('Connection request not found');
    if (conn.receiver_org_id !== orgId) {
      throw new ConflictException(
        'Only the receiver organization can reject this connection request',
      );
    }
    conn.status = 'rejected';
    const saved = await this.connectionRepository.save(conn);
    await this.auditService.log({
      organization_id: orgId,
      action: 'connection.request_rejected',
      resource_type: 'organization_connection',
      resource_id: saved.id,
      metadata: { partner_org_id: conn.sender_org_id },
    });
    return saved;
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
    return this.connectionRepository.find({
      where: [{ sender_org_id: orgId }, { receiver_org_id: orgId }],
      relations: ['sender_organization', 'receiver_organization'],
      order: { created_at: 'DESC' },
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

    await this.auditService.log({
      organization_id: orgId,
      action: 'organization.connection_removed',
      resource_type: 'organization_connection',
      resource_id: connectionId,
      metadata: {
        sender_org_id: connection.sender_org_id,
        receiver_org_id: connection.receiver_org_id,
        previous_status: connection.status,
      },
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
      latitude: number | null;
      longitude: number | null;
      distance_km: number;
    }>
  > {
    // 1. Get all connected organizations of the caller (accepted or pending) to exclude them
    let connectedOrgIds: string[] = [];
    if (excludeOrgId) {
      const connections = await this.connectionRepository.find({
        where: [
          { sender_org_id: excludeOrgId },
          { receiver_org_id: excludeOrgId },
        ],
      });
      connectedOrgIds = connections.map((conn) =>
        conn.sender_org_id === excludeOrgId
          ? conn.receiver_org_id
          : conn.sender_org_id,
      );
    }

    const allOrgs = await this.orgRepository.find({
      where: { is_active: true },
      take: 200,
    });

    // 3. Filter and calculate distance, returning a public-safe projection.
    // Nearby discovery must not disclose tenant contact data (email, phone,
    // tax/registration numbers, settings or preferences).
    const results = allOrgs
      .filter((org) => org.latitude && org.longitude)
      .filter((org) => org.type !== 'personal')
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
        latitude: org.latitude ? Number(org.latitude) : null,
        longitude: org.longitude ? Number(org.longitude) : null,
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
    const myLat = myOrg?.latitude ? Number(myOrg.latitude) : null;
    const myLng = myOrg?.longitude ? Number(myOrg.longitude) : null;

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
          partnerOrg.latitude &&
          partnerOrg.longitude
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
          latitude: partnerOrg.latitude ? Number(partnerOrg.latitude) : null,
          longitude: partnerOrg.longitude ? Number(partnerOrg.longitude) : null,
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
}
