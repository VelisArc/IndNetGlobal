import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { ApiKey } from '../entities/api-key.entity';
import { AuditService } from '../../audit/audit.service';
import { PLATFORM_ORGANIZATION_ID } from '../../admin/platform-team.constants';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { CompanyProfile } from '../../public-profile/entities/company-profile.entity';
import { resolveOrganizationKind } from '../guards/personal-access';

const WORKSPACE_SCOPES = [
  'integrations:write',
  'inbound:read',
  'inbound:write',
  'stock-control:read',
  'stock-control:write',
  'stock-control:approve',
  'operations:read',
  'operations:write',
  'products:read',
  'products:write',
  'suppliers:read',
  'suppliers:write',
  'connections:read',
  'connections:write',
  'inquiries:read',
  'inquiries:write',
  'quotes:read',
  'quotes:write',
  'orders:read',
  'orders:write',
  'inventory:read',
  'inventory:write',
  'shipments:read',
  'shipments:write',
  'documents:read',
  'documents:write',
  'analytics:read',
  'analytics:write',
  'payments:read',
  'payments:write',
  'feedback:write',
  'feedback:read',
  'account:read',
  'account:write',
  'profile:read',
  'profile:write',
  'team:read',
  'team:write',
  'settings:read',
  'settings:write',
  'favorites:read',
  'favorites:write',
  'geo:read',
  'geo:write',
  'chat:read',
  'chat:write',
  'notifications:read',
  'notifications:write',
  'assistant:read',
  'audit:read',
  'audit:write',
  'subscription:read',
  'subscription:write',
];

const PLATFORM_SCOPES = [
  'disputes:read',
  'disputes:write',
  'geo:read',
  'geo:write',
  'organizations:read',
  'organizations:write',
  'users:read',
  'users:write',
  'teams:read',
  'teams:write',
  'catalog:read',
  'catalog:write',
  'payments:read',
  'payments:write',
  'feedback:read',
  'feedback:write',
  'audit:read',
  'ecosystem:read',
  'ecosystem:write',
  'configuration:read',
  'configuration:write',
  'billing:read',
  'billing:write',
  'analytics:read',
  'connections:read',
  'connections:write',
  'chat:read',
  'chat:write',
  'notifications:read',
  'notifications:write',
  'verifications:read',
  'verifications:write',
];

const WORKSPACE_ROLE_SCOPES: Record<string, string[]> = {
  workspace_owner: WORKSPACE_SCOPES,
  owner: WORKSPACE_SCOPES,
  super_admin: WORKSPACE_SCOPES,
  org_admin: WORKSPACE_SCOPES,
  procurement_manager: [
    'inbound:read',
    'inbound:write',
    'stock-control:read',
    'stock-control:write',
    'operations:read',
    'operations:write',
    'products:read',
    'products:write',
    'suppliers:read',
    'suppliers:write',
    'connections:read',
    'connections:write',
    'inquiries:read',
    'inquiries:write',
    'quotes:read',
    'quotes:write',
    'orders:read',
    'orders:write',
    'inventory:read',
    'inventory:write',
    'shipments:read',
    'shipments:write',
    'documents:read',
    'documents:write',
    'analytics:read',
    'analytics:write',
    'account:read',
    'profile:read',
    'team:read',
    'settings:read',
    'favorites:read',
    'favorites:write',
    'geo:read',
    'geo:write',
    'chat:read',
    'chat:write',
    'notifications:read',
    'notifications:write',
    'assistant:read',
    'audit:read',
    'subscription:read',
  ],
  approver: [
    'inbound:read',
    'stock-control:read',
    'stock-control:approve',
    'operations:read',
    'operations:write',
    'products:read',
    'suppliers:read',
    'inquiries:read',
    'quotes:read',
    'quotes:write',
    'orders:read',
    'orders:write',
    'documents:read',
    'analytics:read',
    'account:read',
    'profile:read',
    'settings:read',
    'favorites:read',
    'favorites:write',
    'geo:read',
    'chat:read',
    'notifications:read',
    'assistant:read',
  ],
  product_designer: [
    'inbound:read',
    'stock-control:read',
    'operations:read',
    'operations:write',
    'products:read',
    'products:write',
    'suppliers:read',
    'analytics:read',
    'account:read',
    'profile:read',
    'settings:read',
    'favorites:read',
    'favorites:write',
    'geo:read',
    'chat:read',
    'notifications:read',
    'assistant:read',
  ],
  finance_viewer: [
    'inbound:read',
    'stock-control:read',
    'operations:read',
    'orders:read',
    'payments:read',
    'analytics:read',
    'account:read',
    'profile:read',
    'settings:read',
    'favorites:read',
    'notifications:read',
    'subscription:read',
  ],
  viewer: WORKSPACE_SCOPES.filter((scope) => scope.endsWith(':read')),
};

const PLATFORM_ROLE_SCOPES: Record<string, string[]> = {
  owner: PLATFORM_SCOPES,
  super_admin: PLATFORM_SCOPES,
  platform_admin: PLATFORM_SCOPES,
  platform_operations: [
    'disputes:read',
    'disputes:write',
    'geo:read',
    'geo:write',
    'billing:read',
    'organizations:read',
    'organizations:write',
    'users:read',
    'teams:read',
    'teams:write',
    'catalog:read',
    'catalog:write',
    'feedback:read',
    'feedback:write',
    'ecosystem:read',
    'ecosystem:write',
    'configuration:read',
    'analytics:read',
    'connections:read',
    'connections:write',
    'chat:read',
    'chat:write',
    'notifications:read',
    'notifications:write',
  ],
  platform_support: [
    'disputes:read',
    'geo:read',
    'configuration:read',
    'organizations:read',
    'users:read',
    'users:write',
    'teams:read',
    'catalog:read',
    'feedback:read',
    'feedback:write',
    'ecosystem:read',
    'analytics:read',
    'connections:read',
    'chat:read',
    'chat:write',
    'notifications:read',
    'notifications:write',
    'verifications:read',
    'verifications:write',
  ],
  platform_finance: [
    'disputes:read',
    'geo:read',
    'configuration:read',
    'notifications:read',
    'organizations:read',
    'payments:read',
    'payments:write',
    'billing:read',
    'billing:write',
    'analytics:read',
  ],
  platform_auditor: [
    'disputes:read',
    'geo:read',
    'organizations:read',
    'users:read',
    'teams:read',
    'catalog:read',
    'payments:read',
    'feedback:read',
    'audit:read',
    'ecosystem:read',
    'configuration:read',
    'billing:read',
    'analytics:read',
    'connections:read',
    'chat:read',
    'notifications:read',
    'verifications:read',
  ],
  platform_viewer: [
    'disputes:read',
    'geo:read',
    'configuration:read',
    'organizations:read',
    'users:read',
    'teams:read',
    'catalog:read',
    'ecosystem:read',
    'analytics:read',
    'connections:read',
    'notifications:read',
  ],
};

const TEMPLATE_DEFINITIONS = {
  workspace: [
    {
      id: 'integration-events',
      name: 'Business event consumer',
      description: 'Consume selected business event topics. Remove unused domain read scopes.',
      scopes: ['integrations:write', 'orders:read', 'inventory:read', 'shipments:read', 'payments:read'],
      roles: ['workspace_owner', 'owner', 'super_admin', 'org_admin'],
    },
    {
      id: 'workspace-read-only',
      name: 'Workspace read-only assistant',
      description:
        'Search products, suppliers, records and analytics without changing data.',
      scopes: WORKSPACE_SCOPES.filter((scope) => scope.endsWith(':read')),
      roles: Object.keys(WORKSPACE_ROLE_SCOPES),
    },
    {
      id: 'workspace-full-access',
      name: 'Full workspace access (owner/admin)',
      description:
        'Full read and write access to every workspace API scope available to your role.',
      scopes: WORKSPACE_SCOPES,
      roles: ['workspace_owner', 'owner', 'super_admin', 'org_admin'],
    },
    {
      id: 'catalog-manager',
      name: 'Product catalog manager',
      description:
        'Create and update product listings and inspect supplier records.',
      scopes: ['products:read', 'products:write', 'suppliers:read'],
      roles: [
        'workspace_owner',
        'owner',
        'super_admin',
        'org_admin',
        'procurement_manager',
        'product_designer',
      ],
    },
    {
      id: 'procurement-agent',
      name: 'Procurement automation',
      description:
        'Handle inquiries, quotes and purchase orders with read access to supplier and product data.',
      scopes: [
        'products:read',
        'suppliers:read',
        'inquiries:read',
        'inquiries:write',
        'quotes:read',
        'quotes:write',
        'orders:read',
        'orders:write',
        'analytics:read',
      ],
      roles: [
        'workspace_owner',
        'owner',
        'super_admin',
        'org_admin',
        'procurement_manager',
      ],
    },
    {
      id: 'operations-agent',
      name: 'Operations automation',
      description:
        'Manage inventory, shipments and documents alongside procurement records.',
      scopes: [
        'products:read',
        'inquiries:read',
        'quotes:read',
        'orders:read',
        'orders:write',
        'inventory:read',
        'inventory:write',
        'shipments:read',
        'shipments:write',
        'documents:read',
        'documents:write',
      ],
      roles: [
        'workspace_owner',
        'owner',
        'super_admin',
        'org_admin',
        'procurement_manager',
      ],
    },
    {
      id: 'finance-review',
      name: 'Finance review assistant',
      description:
        'Review payment, order and analytics data without write access.',
      scopes: ['orders:read', 'payments:read', 'analytics:read'],
      roles: [
        'workspace_owner',
        'owner',
        'super_admin',
        'org_admin',
        'finance_viewer',
      ],
    },
  ],
  platform: [
    {
      id: 'platform-read-only',
      name: 'Platform read-only analyst',
      description:
        'Review organizations, users, catalog, teams, ecosystem and analytics.',
      scopes: [
        'organizations:read',
        'users:read',
        'teams:read',
        'catalog:read',
        'ecosystem:read',
        'analytics:read',
        'verifications:read',
      ],
      roles: Object.keys(PLATFORM_ROLE_SCOPES),
    },
    {
      id: 'platform-full-access',
      name: 'Full platform access (owner/admin)',
      description:
        'Full read and write access to every platform API scope available to your role.',
      scopes: PLATFORM_SCOPES,
      roles: ['owner', 'super_admin', 'platform_admin'],
    },
    {
      id: 'support-triage',
      name: 'Support and account-access triage',
      description:
        'Review account and organization records, and manage support feedback.',
      scopes: [
        'organizations:read',
        'users:read',
        'users:write',
        'teams:read',
        'feedback:read',
        'feedback:write',
        'verifications:read',
        'verifications:write',
      ],
      roles: ['owner', 'super_admin', 'platform_admin', 'platform_support'],
    },
    {
      id: 'platform-operations',
      name: 'Platform operations',
      description:
        'Manage organizations, teams, catalog moderation and ecosystem operations.',
      scopes: [
        'organizations:read',
        'organizations:write',
        'users:read',
        'teams:read',
        'teams:write',
        'catalog:read',
        'catalog:write',
        'ecosystem:read',
        'ecosystem:write',
        'connections:read',
        'connections:write',
        'feedback:read',
        'feedback:write',
      ],
      roles: ['owner', 'super_admin', 'platform_admin', 'platform_operations'],
    },
    {
      id: 'platform-finance-review',
      name: 'Platform finance reviewer',
      description: 'Review payments and subscription plan information.',
      scopes: [
        'organizations:read',
        'payments:read',
        'billing:read',
        'analytics:read',
      ],
      roles: [
        'owner',
        'super_admin',
        'platform_admin',
        'platform_finance',
        'platform_auditor',
      ],
    },
    {
      id: 'platform-audit',
      name: 'Platform audit assistant',
      description:
        'Read organization, user, payment, configuration and audit records.',
      scopes: PLATFORM_SCOPES.filter((scope) => scope.endsWith(':read')),
      roles: ['owner', 'super_admin', 'platform_admin', 'platform_auditor'],
    },
  ],
} as const;

@Injectable()
export class ApiKeyService {
  static roleCanUseScope(
    scope: 'workspace' | 'platform',
    role: string,
    permission: string,
  ): boolean {
    const grants =
      scope === 'platform' ? PLATFORM_ROLE_SCOPES : WORKSPACE_ROLE_SCOPES;
    return grants[role]?.includes(permission) || false;
  }

  constructor(
    @InjectRepository(ApiKey) private readonly keyRepo: Repository<ApiKey>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(CompanyProfile)
    private readonly companyProfileRepo: Repository<CompanyProfile>,
    private readonly auditService: AuditService,
  ) {}

  allowedScopes(scope: 'workspace' | 'platform', role: string): string[] {
    return [
      ...((scope === 'platform' ? PLATFORM_ROLE_SCOPES : WORKSPACE_ROLE_SCOPES)[
        role
      ] || []),
    ];
  }

  templates(scope: 'workspace' | 'platform', role: string) {
    const allowed = new Set(this.allowedScopes(scope, role));
    const templates = TEMPLATE_DEFINITIONS[scope]
      .filter((template) =>
        (template.roles as readonly string[]).includes(role),
      )
      .map((template) => ({
        id: template.id,
        name: template.name,
        description: template.description,
        recommended: template.id.endsWith('-read-only'),
        scopes: template.scopes.filter((item) => allowed.has(item)),
      }))
      .filter((template) => template.scopes.length > 0);
    return { templates, available_scopes: [...allowed] };
  }

  async list(scope: 'workspace' | 'platform', actor: any) {
    this.assertScopeRole(scope, actor.role);
    const where: any = { key_scope: scope };
    if (scope === 'workspace') {
      where.organization_id = actor.organization_id;
      if (
        !['owner', 'super_admin', 'workspace_owner', 'org_admin'].includes(
          actor.role,
        )
      )
        where.owner_user_id = actor.id;
    } else if (
      !['owner', 'super_admin', 'platform_admin'].includes(actor.role)
    ) {
      where.owner_user_id = actor.id;
    }
    const keys = await this.keyRepo.find({
      where,
      order: { created_at: 'DESC' },
    });
    return keys.map((key) => this.safeKey(key));
  }

  private resolveRequestedScopes(
    scope: 'workspace' | 'platform',
    role: string,
    body: any,
  ): { scopes: string[]; templateId: string } {
    const allowed = new Set(this.allowedScopes(scope, role));
    let templateId = body?.template_id
      ? String(body.template_id).slice(0, 60)
      : '';
    templateId = templateId.trim();
    let scopes: string[] = Array.from(
      new Set<string>(
        Array.isArray(body?.scopes)
          ? body.scopes.filter(
              (item: unknown): item is string => typeof item === 'string',
            )
          : [],
      ),
    );
    if (templateId && templateId !== 'custom') {
      const template = (
        TEMPLATE_DEFINITIONS[scope] as ReadonlyArray<{
          id: string;
          scopes: readonly string[];
          roles: readonly string[];
        }>
      ).find((item) => item.id === templateId);
      if (!template) throw new BadRequestException('Unknown API key template');
      if (!template.roles.includes(role))
        throw new ForbiddenException(
          'This API key template is not available for your role',
        );
      // A caller that names a template and omits scopes gets exactly the
      // template's permissions; scopes are still filtered by the role grant.
      if (!scopes.length) scopes = [...template.scopes];
    }
    if (!scopes.length)
      throw new BadRequestException(
        'Select at least one permission or an API key template',
      );
    if (scopes.some((item) => !allowed.has(item)))
      throw new ForbiddenException(
        'The selected permissions exceed your current role access',
      );
    return { scopes, templateId: templateId || 'custom' };
  }

  async create(scope: 'workspace' | 'platform', actor: any, body: any) {
    this.assertScopeRole(scope, actor.role);
    if (scope === 'workspace') {
      await this.assertCompanyAccount(actor.organization_id);
    }
    const name = String(body.name || '').trim();
    if (!name) throw new BadRequestException('API key name is required');
    if (name.length > 120)
      throw new BadRequestException(
        'API key name must be 120 characters or less',
      );

    const { scopes: requestedScopes, templateId } = this.resolveRequestedScopes(
      scope,
      actor.role,
      body,
    );
    const days = Number(body.expires_in_days ?? 90);
    if (!Number.isInteger(days) || days < 1 || days > 365)
      throw new BadRequestException('Expiry must be between 1 and 365 days');

    const key = this.generateSecret(scope);
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const entity = await this.keyRepo.save(
      this.keyRepo.create({
        owner_user_id: actor.id,
        organization_id: scope === 'workspace' ? actor.organization_id : null,
        key_scope: scope,
        name,
        template_id: templateId,
        key_prefix: key.slice(0, 24),
        secret_hash: this.hash(key),
        scopes: requestedScopes,
        expires_at: expiresAt,
        revoked_at: null,
        disabled_at: null,
        last_used_at: null,
      }),
    );
    await this.auditService.log({
      organization_id: actor.organization_id || PLATFORM_ORGANIZATION_ID,
      actor_user_id: actor.id,
      action: 'api_key.create',
      resource_type: 'api_key',
      resource_id: entity.id,
      metadata: {
        key_scope: scope,
        name,
        template_id: templateId,
        scopes: requestedScopes,
        expires_at: expiresAt.toISOString(),
      },
    });
    return { ...this.safeKey(entity), api_key: key };
  }

  async revoke(scope: 'workspace' | 'platform', id: string, actor: any) {
    this.assertScopeRole(scope, actor.role);
    const key = await this.keyRepo.findOne({ where: { id, key_scope: scope } });
    if (!key) throw new NotFoundException('API key not found');
    const isManager =
      scope === 'workspace'
        ? ['owner', 'super_admin', 'workspace_owner', 'org_admin'].includes(
            actor.role,
          )
        : ['owner', 'super_admin', 'platform_admin'].includes(actor.role);
    if (
      (scope === 'workspace' &&
        key.organization_id !== actor.organization_id) ||
      (!isManager && key.owner_user_id !== actor.id)
    ) {
      throw new NotFoundException('API key not found');
    }
    if (!key.revoked_at) {
      key.revoked_at = new Date();
      key.previous_secret_hash = null;
      key.previous_valid_until = null;
      await this.keyRepo.save(key);
      await this.auditService.log({
        organization_id: actor.organization_id || PLATFORM_ORGANIZATION_ID,
        actor_user_id: actor.id,
        action: 'api_key.revoke',
        resource_type: 'api_key',
        resource_id: key.id,
        metadata: {
          key_scope: scope,
          name: key.name,
          key_prefix: key.key_prefix,
        },
      });
    }
    return { success: true, id: key.id, revoked_at: key.revoked_at };
  }

  async update(
    scope: 'workspace' | 'platform',
    id: string,
    actor: any,
    body: any,
  ) {
    const key = await this.getManageableKey(scope, id, actor);
    if (key.revoked_at)
      throw new BadRequestException('A revoked API key cannot be edited');
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name || name.length > 120)
        throw new BadRequestException(
          'Key name must be between 1 and 120 characters',
        );
      key.name = name;
    }
    if (body.scopes !== undefined || body.template_id !== undefined) {
      const resolved = this.resolveRequestedScopes(scope, actor.role, body);
      key.scopes = resolved.scopes;
      key.template_id = resolved.templateId;
    }
    if (body.expires_at !== undefined) {
      const expiresAt = new Date(body.expires_at);
      const duration = expiresAt.getTime() - Date.now();
      if (
        !Number.isFinite(expiresAt.getTime()) ||
        duration <= 0 ||
        duration > 365 * 24 * 60 * 60 * 1000
      ) {
        throw new BadRequestException(
          'Expiry must be a future date within 365 days',
        );
      }
      key.expires_at = expiresAt;
    } else if (body.expires_in_days !== undefined) {
      const days = Number(body.expires_in_days);
      if (!Number.isInteger(days) || days < 1 || days > 365)
        throw new BadRequestException('Expiry must be between 1 and 365 days');
      key.expires_at = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }
    const saved = await this.keyRepo.save(key);
    await this.auditService.log({
      organization_id: actor.organization_id || PLATFORM_ORGANIZATION_ID,
      actor_user_id: actor.id,
      action: 'api_key.update',
      resource_type: 'api_key',
      resource_id: key.id,
      metadata: {
        key_scope: scope,
        name: key.name,
        scopes: key.scopes,
        expires_at: key.expires_at?.toISOString(),
      },
    });
    return this.safeKey(saved);
  }

  async setEnabled(
    scope: 'workspace' | 'platform',
    id: string,
    actor: any,
    enabled: boolean,
  ) {
    if (enabled && scope === 'workspace') await this.assertCompanyAccount(actor.organization_id);
    const key = await this.getManageableKey(scope, id, actor);
    if (key.revoked_at)
      throw new BadRequestException('A revoked API key cannot be re-enabled');
    key.disabled_at = enabled ? null : key.disabled_at || new Date();
    if (!enabled) { key.previous_secret_hash = null; key.previous_valid_until = null; }
    const saved = await this.keyRepo.save(key);
    await this.auditService.log({
      organization_id: actor.organization_id || PLATFORM_ORGANIZATION_ID,
      actor_user_id: actor.id,
      action: enabled ? 'api_key.enable' : 'api_key.disable',
      resource_type: 'api_key',
      resource_id: key.id,
      metadata: {
        key_scope: scope,
        name: key.name,
        key_prefix: key.key_prefix,
      },
    });
    return this.safeKey(saved);
  }

  async rotate(scope: 'workspace' | 'platform', id: string, actor: any, overlapSeconds = 0) {
    if (!Number.isInteger(overlapSeconds) || overlapSeconds < 0 || overlapSeconds > 3600)
      throw new BadRequestException('Rotation overlap must be between 0 and 3600 seconds');
    if (scope === 'workspace') await this.assertCompanyAccount(actor.organization_id);
    const key = await this.getManageableKey(scope, id, actor);
    if (key.revoked_at || key.disabled_at || (key.expires_at && new Date(key.expires_at).getTime() <= Date.now()))
      throw new BadRequestException('Only active API keys can be rotated');
    const current = await this.keyRepo.createQueryBuilder('key').addSelect('key.secret_hash')
      .where('key.id = :id', { id }).getOne();
    if (!current) throw new NotFoundException('API key not found');
    const secret = this.generateSecret(scope);
    const until = overlapSeconds ? new Date(Math.min(Date.now() + overlapSeconds * 1000,
      key.expires_at ? new Date(key.expires_at).getTime() : Infinity)) : null;
    // Compare the previous hash so two simultaneous rotations cannot both succeed.
    const result = await this.keyRepo.createQueryBuilder().update(ApiKey).set({
      secret_hash: this.hash(secret), key_prefix: secret.slice(0, 24),
      previous_secret_hash: overlapSeconds ? current.secret_hash : null,
      previous_valid_until: until, last_used_at: null,
    }).where('id = :id AND secret_hash = :hash AND revoked_at IS NULL AND disabled_at IS NULL AND (expires_at IS NULL OR expires_at > :now)',
      { id, hash: current.secret_hash, now: new Date() }).execute();
    if (result.affected !== 1) throw new BadRequestException('API key changed; refresh before rotating');
    await this.auditService.log({
      organization_id: actor.organization_id || PLATFORM_ORGANIZATION_ID, actor_user_id: actor.id,
      action: 'api_key.rotate', resource_type: 'api_key', resource_id: id,
      metadata: { key_scope: scope, name: key.name, overlap_seconds: overlapSeconds, previous_valid_until: until },
    });
    const saved = await this.keyRepo.findOneByOrFail({ id });
    return { ...this.safeKey(saved), api_key: secret };
  }

  async authenticate(rawKey: string) {
    const hash = this.hash(rawKey);
    const key = await this.keyRepo
      .createQueryBuilder('key')
      .addSelect('key.secret_hash')
      .where('(key.secret_hash = :hash OR (key.previous_secret_hash = :hash AND key.previous_valid_until > :now))', { hash, now: new Date() })
      .andWhere('key.revoked_at IS NULL')
      .getOne();
    if (
      !key ||
      key.disabled_at ||
      (key.expires_at && new Date(key.expires_at).getTime() <= Date.now())
    )
      return null;
    const user = await this.userRepo.findOne({
      where: { id: key.owner_user_id },
    });
    if (
      !user ||
      user.status !== 'active' ||
      (key.key_scope === 'workspace' &&
        user.organization_id !== key.organization_id)
    )
      return null;
    await this.keyRepo.update(key.id, { last_used_at: new Date() });
    return {
      user,
      key: {
        id: key.id,
        key_scope: key.key_scope,
        scopes: key.scopes,
        organization_id: key.organization_id,
      },
    };
  }

  private assertScopeRole(scope: 'workspace' | 'platform', role: string) {
    if (!this.allowedScopes(scope, role).length)
      throw new ForbiddenException('Your role cannot manage these API keys');
  }

  /**
   * API keys are a company integration surface. A legacy personal account
   * cannot create or rotate one until it publishes a company profile.
   */
  private async assertCompanyAccount(orgId?: string): Promise<void> {
    if (!orgId) {
      throw new ForbiddenException(
        'API keys are available only for registered companies',
      );
    }
    const kind = await resolveOrganizationKind(this.orgRepo, this.companyProfileRepo, orgId);
    if (kind !== 'company') {
      throw new ForbiddenException(
        'API keys are available only for registered companies. Publish a company profile first.',
      );
    }
  }

  private async getManageableKey(
    scope: 'workspace' | 'platform',
    id: string,
    actor: any,
  ) {
    this.assertScopeRole(scope, actor.role);
    const key = await this.keyRepo.findOne({ where: { id, key_scope: scope } });
    if (!key) throw new NotFoundException('API key not found');
    const isManager =
      scope === 'workspace'
        ? ['owner', 'super_admin', 'workspace_owner', 'org_admin'].includes(
            actor.role,
          )
        : ['owner', 'super_admin', 'platform_admin'].includes(actor.role);
    if (
      (scope === 'workspace' &&
        key.organization_id !== actor.organization_id) ||
      (!isManager && key.owner_user_id !== actor.id)
    )
      throw new NotFoundException('API key not found');
    return key;
  }

  private hash(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }

  /** Generate 384 bits of server-side entropy; only the hash is persisted. */
  private generateSecret(scope: 'workspace' | 'platform') {
    return `indnet_${scope}_${randomBytes(48).toString('base64url')}`;
  }

  private safeKey(key: ApiKey) {
    return {
      id: key.id,
      name: key.name,
      key_scope: key.key_scope,
      template_id: key.template_id,
      key_prefix: key.key_prefix,
      scopes: key.scopes,
      expires_at: key.expires_at,
      revoked_at: key.revoked_at,
      disabled_at: key.disabled_at,
      last_used_at: key.last_used_at,
      previous_valid_until: key.previous_valid_until,
      created_at: key.created_at,
      is_expired:
        !!key.expires_at && new Date(key.expires_at).getTime() <= Date.now(),
      is_active:
        !key.revoked_at &&
        !key.disabled_at &&
        (!key.expires_at || new Date(key.expires_at).getTime() > Date.now()),
    };
  }
}
