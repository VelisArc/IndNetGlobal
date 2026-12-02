import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  ScimUser,
  ScimUserStatus,
  ScimGroup,
  ScimGroupStatus,
} from '../entities';
import { ScimSchema } from '../entities/scim-schema.entity';

/* ================================================================ TYPES */

export interface ScimListResponse<T> {
  schemas: string[];
  totalResults: number;
  startIndex: number;
  itemsPerPage: number;
  Resources: T[];
}

export interface ScimPatchOp {
  op: 'add' | 'remove' | 'replace';
  path: string;
  value?: any;
}

export interface ScimBulkRequest {
  failOnErrors: number;
  data: Array<{
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    path: string;
    bulkId: string;
    data?: any;
  }>;
}

export interface ScimBulkResponse {
  schemas: string[];
  Operations: Array<{
    bulkId: string;
    method: string;
    path: string;
    status: string;
    location?: string;
    response?: any;
  }>;
}

/* ================================================================ SERVICE */

@Injectable()
export class ScimService {
  private readonly logger = new Logger(ScimService.name);

  readonly baseSchemas = {
    user: 'urn:ietf:params:scim:schemas:core:2.0:User',
    group: 'urn:ietf:params:scim:schemas:core:2.0:Group',
    list: 'urn:ietf:params:scim:api:messages:2.0:ListResponse',
    patch: 'urn:ietf:params:scim:api:messages:2.0:PatchOp',
    bulk: 'urn:ietf:params:scim:api:messages:2.0:BulkRequest',
    error: 'urn:ietf:params:scim:api:messages:2.0:Error',
  };

  constructor(
    @InjectRepository(ScimUser)
    private readonly userRepository: Repository<ScimUser>,
    @InjectRepository(ScimGroup)
    private readonly groupRepository: Repository<ScimGroup>,
  ) {}

  /* ============================================================== USERS */

  async createUser(
    organizationId: string,
    data: any,
    createdBy: string,
  ): Promise<ScimUser> {
    const existing = await this.userRepository.findOne({
      where: [
        { organizationId, userName: data.userName },
        ...(data.emails?.[0]?.value
          ? [{ organizationId, emails: data.emails[0].value }]
          : []),
      ],
    });
    if (existing) {
      throw new ConflictException(
        `User with userName "${data.userName}" already exists`,
      );
    }

    const user = this.userRepository.create({
      organizationId,
      externalId: data.externalId ?? null,
      userName: data.userName,
      displayName: data.displayName ?? null,
      name: data.name ?? { formatted: data.userName },
      emails: data.emails ?? [{ value: data.userName, type: 'work', primary: true }],
      phoneNumbers: data.phoneNumbers ?? null,
      addresses: data.addresses ?? null,
      groups: data.groups ?? null,
      roles: data.roles ?? null,
      active: data.active ?? true,
      status: data.active === false ? ScimUserStatus.INACTIVE : ScimUserStatus.ACTIVE,
      password: data.password ?? null,
      createdBy,
    });
    return this.userRepository.save(user);
  }

  async getUser(organizationId: string, id: string): Promise<ScimUser> {
    const user = await this.userRepository.findOne({
      where: { id, organizationId },
    });
    if (!user) {
      throw new NotFoundException(`SCIM user ${id} not found`);
    }
    return user;
  }

  async getUserByUserName(
    organizationId: string,
    userName: string,
  ): Promise<ScimUser | null> {
    return this.userRepository.findOne({
      where: { organizationId, userName },
    });
  }

  async listUsers(
    organizationId: string,
    filter?: string,
    startIndex = 1,
    count = 20,
    sortBy?: string,
    sortOrder: 'ascending' | 'descending' = 'ascending',
  ): Promise<ScimListResponse<ScimUser>> {
    const qb = this.userRepository
      .createQueryBuilder('u')
      .where('u.organization_id = :orgId', { orgId: organizationId });

    if (filter) {
      const clauses = this.parseScimFilter(filter);
      for (const { clause, params } of clauses) {
        qb.andWhere(clause, params);
      }
    }

    if (sortBy) {
      qb.orderBy(`u.${sortBy}`, sortOrder === 'descending' ? 'DESC' : 'ASC');
    } else {
      qb.orderBy('u.created_at', 'DESC');
    }

    const [items, total] = await qb
      .skip(Math.max(startIndex - 1, 0))
      .take(Math.min(Math.max(count, 1), 200))
      .getManyAndCount();

    return {
      schemas: [this.baseSchemas.list],
      totalResults: total,
      startIndex: Math.max(startIndex, 1),
      itemsPerPage: items.length,
      Resources: items,
    };
  }

  async updateUser(
    organizationId: string,
    id: string,
    data: any,
    updatedBy: string,
  ): Promise<ScimUser> {
    const user = await this.getUser(organizationId, id);

    if (data.userName && data.userName !== user.userName) {
      const existing = await this.userRepository.findOne({
        where: { organizationId, userName: data.userName },
      });
      if (existing && existing.id !== id) {
        throw new ConflictException(
          `User with userName "${data.userName}" already exists`,
        );
      }
    }

    if (data.displayName !== undefined) user.displayName = data.displayName;
    if (data.name) user.name = data.name;
    if (data.emails) user.emails = data.emails;
    if (data.phoneNumbers !== undefined)
      user.phoneNumbers = data.phoneNumbers;
    if (data.addresses !== undefined) user.addresses = data.addresses;
    if (data.groups !== undefined) user.groups = data.groups;
    if (data.roles !== undefined) user.roles = data.roles;
    if (data.active !== undefined) {
      user.active = data.active;
      user.status = data.active
        ? ScimUserStatus.ACTIVE
        : ScimUserStatus.INACTIVE;
    }
    if (data.password !== undefined) user.password = data.password;
    user.lastModifiedBy = updatedBy;

    return this.userRepository.save(user);
  }

  async patchUser(
    organizationId: string,
    id: string,
    ops: ScimPatchOp[],
  ): Promise<ScimUser> {
    const user = await this.getUser(organizationId, id);
    let changed = false;

    for (const op of ops) {
      switch (op.op) {
        case 'add':
          this.applyAdd(user, op.path, op.value);
          changed = true;
          break;
        case 'remove':
          this.applyRemove(user, op.path);
          changed = true;
          break;
        case 'replace':
          this.applyReplace(user, op.path, op.value);
          changed = true;
          break;
      }
    }

    if (changed) {
      user.lastModifiedBy = 'patch';
      return this.userRepository.save(user);
    }
    return user;
  }

  async deleteUser(organizationId: string, id: string): Promise<void> {
    const user = await this.getUser(organizationId, id);
    await this.userRepository.remove(user);
  }

  /* ============================================================== GROUPS */

  async createGroup(
    organizationId: string,
    data: any,
    createdBy: string,
  ): Promise<ScimGroup> {
    const existing = await this.groupRepository.findOne({
      where: { organizationId, displayName: data.displayName },
    });
    if (existing) {
      throw new ConflictException(
        `Group "${data.displayName}" already exists`,
      );
    }

    const group = this.groupRepository.create({
      organizationId,
      externalId: data.externalId ?? null,
      displayName: data.displayName,
      members: data.members ?? null,
      meta: data.meta ?? null,
      status: ScimGroupStatus.ACTIVE,
      createdBy,
    });
    return this.groupRepository.save(group);
  }

  async getGroup(organizationId: string, id: string): Promise<ScimGroup> {
    const group = await this.groupRepository.findOne({
      where: { id, organizationId },
    });
    if (!group) {
      throw new NotFoundException(`SCIM group ${id} not found`);
    }
    return group;
  }

  async listGroups(
    organizationId: string,
    filter?: string,
    startIndex = 1,
    count = 20,
  ): Promise<ScimListResponse<ScimGroup>> {
    const qb = this.groupRepository
      .createQueryBuilder('g')
      .where('g.organization_id = :orgId', { orgId: organizationId });

    if (filter) {
      const clauses = this.parseScimFilter(filter);
      for (const { clause, params } of clauses) {
        qb.andWhere(clause, params);
      }
    }

    qb.orderBy('g.created_at', 'DESC');

    const [items, total] = await qb
      .skip(Math.max(startIndex - 1, 0))
      .take(Math.min(Math.max(count, 1), 200))
      .getManyAndCount();

    return {
      schemas: [this.baseSchemas.list],
      totalResults: total,
      startIndex: Math.max(startIndex, 1),
      itemsPerPage: items.length,
      Resources: items,
    };
  }

  async updateGroup(
    organizationId: string,
    id: string,
    data: any,
  ): Promise<ScimGroup> {
    const group = await this.getGroup(organizationId, id);

    if (data.displayName && data.displayName !== group.displayName) {
      const existing = await this.groupRepository.findOne({
        where: { organizationId, displayName: data.displayName },
      });
      if (existing && existing.id !== id) {
        throw new ConflictException(
          `Group "${data.displayName}" already exists`,
        );
      }
    }

    if (data.displayName !== undefined) group.displayName = data.displayName;
    if (data.members !== undefined) group.members = data.members;
    if (data.externalId !== undefined) group.externalId = data.externalId;
    if (data.status !== undefined) group.status = data.status;

    return this.groupRepository.save(group);
  }

  async deleteGroup(organizationId: string, id: string): Promise<void> {
    const group = await this.getGroup(organizationId, id);
    await this.groupRepository.remove(group);
  }

  /* ============================================================== BULK */

  async processBulk(
    organizationId: string,
    request: ScimBulkRequest,
    createdBy: string,
  ): Promise<ScimBulkResponse> {
    const operations: ScimBulkResponse['Operations'] = [];
    let errorCount = 0;

    for (const item of request.data) {
      try {
        if (item.method === 'POST' && item.path.startsWith('/Users')) {
          const user = await this.createUser(
            organizationId,
            item.data,
            createdBy,
          );
          operations.push({
            bulkId: item.bulkId,
            method: 'POST',
            path: item.path,
            status: '201',
            location: `/Users/${user.id}`,
            response: user,
          });
        } else if (item.method === 'POST' && item.path.startsWith('/Groups')) {
          const group = await this.createGroup(
            organizationId,
            item.data,
            createdBy,
          );
          operations.push({
            bulkId: item.bulkId,
            method: 'POST',
            path: item.path,
            status: '201',
            location: `/Groups/${group.id}`,
            response: group,
          });
        } else if (item.method === 'DELETE') {
          const id = item.path.split('/').pop();
          if (item.path.startsWith('/Users/')) {
            await this.deleteUser(organizationId, id);
          } else if (item.path.startsWith('/Groups/')) {
            await this.deleteGroup(organizationId, id);
          }
          operations.push({
            bulkId: item.bulkId,
            method: 'DELETE',
            path: item.path,
            status: '204',
          });
        } else {
          operations.push({
            bulkId: item.bulkId,
            method: item.method,
            path: item.path,
            status: '400',
            response: { detail: 'Unsupported bulk operation' },
          });
          errorCount++;
        }

        if (errorCount >= (request.failOnErrors ?? 0)) {
          break;
        }
      } catch (err: any) {
        errorCount++;
        operations.push({
          bulkId: item.bulkId,
          method: item.method,
          path: item.path,
          status: '400',
          response: { detail: err.message || String(err) },
        });
        if (errorCount >= (request.failOnErrors ?? 0)) {
          break;
        }
      }
    }

    return {
      schemas: [this.baseSchemas.bulk],
      Operations: operations,
    };
  }

  /* ============================================================== SCHEMAS */

  async getSchemas(organizationId: string): Promise<any[]> {
    const standard = [
      {
        schemas: [this.baseSchemas.user],
        id: this.baseSchemas.user,
        name: 'User',
        description: 'User Account',
        attributes: [
          { name: 'userName', type: 'string', multiValued: false, required: true },
          { name: 'displayName', type: 'string', multiValued: false, required: false },
          { name: 'emails', type: 'complex', multiValued: true, required: false },
          { name: 'active', type: 'boolean', multiValued: false, required: false },
          { name: 'externalId', type: 'string', multiValued: false, required: false },
        ],
        meta: { created: new Date().toISOString(), lastModified: new Date().toISOString(), version: '1.0' },
      },
      {
        schemas: [this.baseSchemas.group],
        id: this.baseSchemas.group,
        name: 'Group',
        description: 'Group',
        attributes: [
          { name: 'displayName', type: 'string', multiValued: false, required: true },
          { name: 'members', type: 'complex', multiValued: true, required: false },
          { name: 'externalId', type: 'string', multiValued: false, required: false },
        ],
        meta: { created: new Date().toISOString(), lastModified: new Date().toISOString(), version: '1.0' },
      },
    ];
    const custom = await this.groupRepository.query(
      `SELECT schema_id as "schemaId", name, description, attributes FROM scim_schemas WHERE organization_id = $1`,
      [organizationId],
    );
    return [...standard, ...custom];
  }

  /* ============================================================== FILTER PARSING */

  private parseScimFilter(filter: string): Array<{ clause: string; params: any }> {
    const clauses: Array<{ clause: string; params: any }> = [];
    const trimmed = filter.trim();

    // Simple "attr op value" or "attr op value and attr op value"
    const parts = trimmed.split(/\s+and\s+/i);
    let paramIndex = 1;

    for (const part of parts) {
      const match = part.match(/^(.+?)\s+(eq|ne|co|sw|ew|gt|lt|ge|le|pr)\s*(.+)?$/i);
      if (!match) continue;

      const attr = match[1].trim();
      const op = match[2].toLowerCase();
      const rawValue = match[3] ? match[3].trim() : null;

      const column = this.mapScimAttribute(attr);
      let param: any;
      let clause: string;

      switch (op) {
        case 'eq':
          clause = `${column} = $${paramIndex}`;
          param = this.unquote(rawValue);
          break;
        case 'ne':
          clause = `${column} <> $${paramIndex}`;
          param = this.unquote(rawValue);
          break;
        case 'co':
          clause = `${column} ILIKE $${paramIndex}`;
          param = `%${this.unquote(rawValue)}%`;
          break;
        case 'sw':
          clause = `${column} ILIKE $${paramIndex}`;
          param = `${this.unquote(rawValue)}%`;
          break;
        case 'ew':
          clause = `${column} ILIKE $${paramIndex}`;
          param = `%${this.unquote(rawValue)}`;
          break;
        case 'gt':
        case 'ge':
        case 'lt':
        case 'le':
          clause = `${column} ${op === 'gt' ? '>' : op === 'ge' ? '>=' : op === 'lt' ? '<' : '<='} $${paramIndex}`;
          param = rawValue;
          break;
        case 'pr':
          clause = `${column} IS NOT NULL`;
          param = undefined;
          paramIndex--;
          break;
        default:
          continue;
      }

      if (param !== undefined) {
        clauses.push({ clause, params: { [String(paramIndex)]: param } });
      } else {
        clauses.push({ clause, params: {} });
      }
      paramIndex++;
    }

    // Convert named params to positional for typeorm
    return clauses.map((c, idx) => {
      const keys = Object.keys(c.params);
      const positional: any = {};
      keys.forEach((k, i) => {
        positional[String(i + 1)] = c.params[k];
      });
      // Replace $N placeholders
      let clause = c.clause;
      keys.forEach((k) => {
        clause = clause.replace(`\$${k}`, `\$${keys.indexOf(k) + 1}`);
      });
      return { clause, params: positional };
    });
  }

  private mapScimAttribute(attr: string): string {
    const map: Record<string, string> = {
      userName: 'user_name',
      displayName: 'display_name',
      externalId: 'external_id',
      active: 'active',
      status: 'status',
      emails: 'emails',
      'name.formatted': 'name',
      'name.givenName': 'name',
      'name.familyName': 'name',
    };
    return map[attr] || attr;
  }

  private unquote(value: string | null): string | null {
    if (value === null) return null;
    if (value.startsWith('"') && value.endsWith('"')) {
      return value.slice(1, -1);
    }
    return value;
  }

  /* ============================================================== PATCH HELPERS */

  private applyAdd(user: ScimUser, path: string, value: any): void {
    const key = this.normalizePatchPath(path);
    if (key === 'emails') {
      user.emails = [...(user.emails ?? []), value];
    } else if (key === 'phoneNumbers') {
      user.phoneNumbers = [...(user.phoneNumbers ?? []), value];
    } else if (key === 'addresses') {
      user.addresses = [...(user.addresses ?? []), value];
    } else if (key === 'groups') {
      user.groups = [...(user.groups ?? []), value];
    } else if (key === 'roles') {
      user.roles = [...(user.roles ?? []), value];
    } else {
      (user as any)[key] = value;
    }
  }

  private applyRemove(user: ScimUser, path: string): void {
    const key = this.normalizePatchPath(path);
    if (key === 'emails') user.emails = [];
    else if (key === 'phoneNumbers') user.phoneNumbers = [];
    else if (key === 'addresses') user.addresses = [];
    else if (key === 'groups') user.groups = [];
    else if (key === 'roles') user.roles = [];
    else (user as any)[key] = null;
  }

  private applyReplace(user: ScimUser, path: string, value: any): void {
    const key = this.normalizePatchPath(path);
    (user as any)[key] = value;
  }

  private normalizePatchPath(path: string): string {
    const cleaned = path.replace(/^\/+/, '').replace(/\//g, '');
    const map: Record<string, string> = {
      username: 'userName',
      displayname: 'displayName',
      externalid: 'externalId',
      emails: 'emails',
      phonenumbers: 'phoneNumbers',
      addresses: 'addresses',
      groups: 'groups',
      roles: 'roles',
      active: 'active',
    };
    return map[cleaned.toLowerCase()] || cleaned;
  }
}
