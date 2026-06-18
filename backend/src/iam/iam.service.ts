import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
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

  async createUser(data: CreateUserDto, actorId?: string): Promise<User> {
    const existing = await this.userRepository.findOne({
      where: { email: data.email.toLowerCase() },
    });
    if (existing) throw new ConflictException('Email already exists');

    const user = this.userRepository.create({
      ...data,
      email: data.email.toLowerCase(),
      password_hash: await hashPassword(data.password_hash),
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
    return saved;
  }

  async findUserById(id: string): Promise<User | undefined> {
    return this.userRepository.findOne({
      where: { id },
      relations: ['organization', 'team'],
    });
  }

  async findUsersByOrg(orgId: string): Promise<User[]> {
    return this.userRepository.find({
      where: { organization_id: orgId },
      relations: ['team'],
      order: { created_at: 'DESC' },
    });
  }

  async findUsersByTeam(teamId: string): Promise<User[]> {
    return this.userRepository.find({ where: { team_id: teamId } });
  }

  async updateUser(
    id: string,
    data: UpdateUserDto,
    actorId?: string,
  ): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    Object.assign(user, data);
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

  async deleteUser(id: string, actorId?: string): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    const orgId = user.organization_id;
    await this.userRepository.softRemove(user);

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

  async findAllOrganizations(
    filter?: Partial<Organization> & { q?: string },
  ): Promise<Organization[]> {
    // Search-first: require search query for scalability — don't load all companies
    if (!filter?.q || filter.q.trim().length < 2) {
      return [];
    }

    const qb = this.orgRepository
      .createQueryBuilder('org')
      .where('org.is_active = true')
      .andWhere('org.type != :personal', { personal: 'personal' })
      .andWhere('(org.name LIKE :q OR org.description LIKE :q)', {
        q: `%${filter.q}%`,
      });

    if (filter.type) qb.andWhere('org.type = :type', { type: filter.type });
    if (filter.country)
      qb.andWhere('org.country = :country', { country: filter.country });

    return qb.orderBy('org.created_at', 'DESC').take(50).getMany();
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
    const team = this.teamRepository.create(data);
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

  async findTeamById(id: string): Promise<Team | undefined> {
    return this.teamRepository.findOne({
      where: { id },
      relations: ['organization', 'users'],
    });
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
  ): Promise<Team> {
    const team = await this.teamRepository.findOne({ where: { id } });
    if (!team) throw new NotFoundException('Team not found');

    Object.assign(team, data);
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

  async deleteTeam(id: string, actorId?: string): Promise<void> {
    const team = await this.teamRepository.findOne({ where: { id } });
    if (!team) throw new NotFoundException('Team not found');

    const orgId = team.organization_id;
    await this.teamRepository.softRemove(team);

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

  async getUserPermissions(userId: string): Promise<string[]> {
    const user = await this.findUserById(userId);
    if (!user) return [];

    // Import permissions mapping
    return ROLE_PERMISSIONS[user.role] || [];
  }

  async hasPermission(userId: string, permission: string): Promise<boolean> {
    const permissions = await this.getUserPermissions(userId);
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
    // Guard: user must have a real company (not personal account) to connect
    const senderOrg = await this.orgRepository.findOne({
      where: { id: senderOrgId },
    });
    if (!senderOrg || senderOrg.type === 'personal') {
      throw new BadRequestException(
        'Please create your company profile first before connecting with other companies. Go to Ecosystem Profile > Business Identity > Create Company.',
      );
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
        return this.connectionRepository.save(existing);
      }
      return existing;
    }

    const conn = this.connectionRepository.create({
      sender_org_id: senderOrgId,
      receiver_org_id: receiverOrgId,
      status: 'pending',
    });
    return this.connectionRepository.save(conn);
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
    return this.connectionRepository.save(conn);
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
    return this.connectionRepository.save(conn);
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
  ): Promise<Array<Organization & { distance_km: number }>> {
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

    // TODO: Replace with geospatial SQL query (e.g., PostGIS ST_DWithin or raw Haversine in SQL)
    // to avoid loading all organizations into memory. Currently paginates at 200 for safety.
    const allOrgs = await this.orgRepository.find({
      where: { is_active: true },
      take: 200,
    });

    // 3. Filter and calculate distance
    const results = allOrgs
      .filter((org) => org.latitude && org.longitude)
      .filter((org) => org.type !== 'personal')
      .filter((org) => !excludeOrgId || org.id !== excludeOrgId)
      .filter((org) => !connectedOrgIds.includes(org.id))
      .map((org) => ({
        ...org,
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

    return connections.map((conn) => {
      const partnerOrg =
        conn.sender_org_id === orgId
          ? conn.receiver_organization
          : conn.sender_organization;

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
    });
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
