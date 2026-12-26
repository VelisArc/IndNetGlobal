import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Request } from 'express';
import { IS_PUBLIC_KEY, OPTIONAL_AUTH_KEY } from '../decorators/public.decorator';
import { JwtUtil } from '../../utils/jwt.util';
import { SessionService } from '../services/session.service';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { CompanyProfile } from '../../public-profile/entities/company-profile.entity';
import { ApiKey } from '../entities/api-key.entity';
import { createHash } from 'crypto';
import { ApiKeyService } from '../services/api-key.service';
import { enforcePersonalAccess, resolveOrganizationKind } from './personal-access';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);
  /**
   * `last_used_at` is display metadata, not a security decision. Writing it on
   * every request turned every API call into a row-lock transaction on the same
   * key and saturated the pool during write bursts. One write per key per
   * minute is enough for the admin console.
   */
  private readonly lastUsedWrites = new Map<string, number>();

  constructor(
    private readonly reflector: Reflector,
    private readonly jwtUtil: JwtUtil,
    private readonly sessionService: SessionService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(CompanyProfile)
    private readonly companyProfileRepo: Repository<CompanyProfile>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: any; apiKeyContext?: any }>();
    const optionalAuth = this.reflector.getAllAndOverride<boolean>(OPTIONAL_AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    // Supplied credentials must still be validated on optional routes.
    if (optionalAuth && !request.headers.authorization && !request.headers['x-api-key']) {
      return true;
    }
    const apiKeyHeader = request.headers['x-api-key'];
    if (apiKeyHeader) {
      if (/^\/api\/v1\/private\/(?:admin\/)?api-keys(?:\/|$)/i.test(request.path)) {
        throw new ForbiddenException('API key management requires a bearer session');
      }
      if (/^\/api\/v1\/auth\/(?:account|gdpr\/(?:delete|export))(?:\/|$)/i.test(request.path)) {
        throw new ForbiddenException('Account privacy operations require a bearer session');
      }
      if (Array.isArray(apiKeyHeader) || request.headers.authorization) {
        throw new UnauthorizedException('Send one API key credential only');
      }
      const hash = createHash('sha256').update(apiKeyHeader).digest('hex');
      // Load by secret hash only, then explain the exact reason. The caller
      // already holds this secret, so a precise status leaks nothing new and
      // saves integrations from chasing an "expired" key that was revoked.
      const key = await this.apiKeyRepo
        .createQueryBuilder('key')
        .addSelect('key.secret_hash')
        .where('(key.secret_hash = :hash OR (key.previous_secret_hash = :hash AND key.previous_valid_until > :now))', { hash, now: new Date() })
        .getOne();
      if (!key) {
        throw new UnauthorizedException('API key is invalid or expired');
      }
      if (key.revoked_at) {
        throw new UnauthorizedException('API key has been revoked');
      }
      if (key.disabled_at) {
        throw new UnauthorizedException('API key is disabled');
      }
      if (key.expires_at && new Date(key.expires_at).getTime() <= Date.now()) {
        throw new UnauthorizedException('API key is invalid or expired');
      }
      const user = await this.userRepo.findOne({
        where: { id: key.owner_user_id },
        relations: ['organization'],
      });
      if (
        !user ||
        user.status !== 'active' ||
        (key.key_scope === 'workspace' &&
          user.organization_id !== key.organization_id) ||
        (user.organization &&
          ['suspended', 'deactivated', 'disabled'].includes(
            user.organization.status,
          ))
      ) {
        throw new UnauthorizedException('API key owner is no longer active');
      }
      if (key.key_scope === 'workspace' &&
          (!key.organization_id || await resolveOrganizationKind(
            this.organizationRepo, this.companyProfileRepo, key.organization_id,
          ) !== 'company')) {
        throw new ForbiddenException('Workspace API keys require a registered company');
      }
      // Identity is not data access: any valid key may read the profile of the
      // user it was issued to, otherwise integrations cannot verify themselves.
      const isIdentityRoute = /^\/api\/v1\/auth\/me\/?$/i.test(request.path);
      const requiredScope = isIdentityRoute
        ? null
        : this.requiredApiScope(request.path, request.method, key.key_scope);
      if (
        !isIdentityRoute &&
        (!requiredScope ||
          !key.scopes?.includes(requiredScope) ||
          !this.roleScopeAllows(key.key_scope, user.role, requiredScope))
      ) {
        // Platform administration (verifications, /private/admin/*) is not
        // reachable with a workspace key, even when its role has every
        // workspace scope. Say so explicitly instead of the generic message.
        const platformOnly =
          key.key_scope !== 'platform' &&
          this.isStrictPlatformOnlyPath(request.path);
        throw new ForbiddenException(
          platformOnly
            ? 'This endpoint requires a platform-scoped API key'
            : 'This API key does not include permission for this operation',
        );
      }
      request.user = {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        organization_id: user.organization_id,
        role: user.role,
        permissions: [],
      };
      request.apiKeyContext = {
        id: key.id,
        key_scope: key.key_scope,
        scopes: key.scopes,
      };
      await enforcePersonalAccess(
        this.organizationRepo,
        this.companyProfileRepo,
        request.user,
        request.method,
        request.path,
      );
      const now = Date.now();
      const lastWrite = this.lastUsedWrites.get(key.id) || 0;
      if (now - lastWrite >= 60_000) {
        if (this.lastUsedWrites.size > 1000) this.lastUsedWrites.clear();
        this.lastUsedWrites.set(key.id, now);
        void this.apiKeyRepo
          .update(key.id, { last_used_at: new Date(now) })
          .catch((error: any) => {
            this.logger.warn(
              `Could not update last-used timestamp for API key ${key.id}: ${error?.message || error}`,
            );
          });
      }
      return true;
    }
    const token = this.extractBearerToken(request);

    if (!token) {
      throw new UnauthorizedException('Missing bearer token');
    }

    try {
      const payload = this.jwtUtil.verifyAccessToken(token);
      if (!payload?.sub) {
        throw new UnauthorizedException('Invalid or expired token');
      }

      // Dynamic database lookup to verify user exists, is active, and is in the correct org
      const user = await this.userRepo.findOne({
        where: { id: payload.sub },
        relations: ['organization'],
      });
      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      if (user.status !== 'active') {
        throw new UnauthorizedException('User account is not active');
      }
      if ((payload.credential_version ?? 1) !== (user.credential_version ?? 1)) {
        throw new UnauthorizedException('Account credentials have been revoked');
      }

      if (
        user.organization &&
        ['suspended', 'deactivated', 'disabled'].includes(
          user.organization.status,
        )
      ) {
        throw new UnauthorizedException('Organization is not active');
      }

      // `organization_id` and the `organization` relation share one column in
      // the entity map; read the relation id when hydration replaced the
      // scalar, otherwise an unrelated membership mismatch is reported.
      const organizationId =
        (user.organization as any)?.id || user.organization_id;
      if (organizationId !== payload.organization_id) {
        throw new UnauthorizedException('Organization membership mismatch');
      }

      request.user = {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        organization_id: organizationId,
        role: user.role,
        permissions: payload.permissions || [],
      } as any;

      await enforcePersonalAccess(
        this.organizationRepo,
        this.companyProfileRepo,
        request.user,
        request.method,
        request.path,
      );

      if (payload.session_id) {
        const isSessionValid = await this.sessionService.validateSession(
          payload.session_id,
        );
        if (!isSessionValid) {
          throw new UnauthorizedException('Session expired or invalid');
        }
      }

      return true;
    } catch (error) {
      // Guards and helpers invoked above throw proper 403s (for example the
      // "complete your company profile" block). Re-wrapping every failure as
      // 401 made the client try a token refresh and clear the session even
      // though the token was valid; only authentication failures are 401.
      if (error instanceof HttpException) throw error;
      this.logger.error(`JWT validation failed: ${error.message}`);
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  private isStrictPlatformOnlyPath(path: string): boolean {
    return (
      /\/private\/admin(?:\/|$)/i.test(path) ||
      /\/api\/v1\/(admin\/|verifications|geo\/entities|private\/payment\/gateway\/(?:providers|refunds|refund-reviews|orders)(?:\/|$))/i.test(
        path,
      )
    );
  }

  private isPlatformOnlyPath(path: string): boolean {
    return (
      this.isStrictPlatformOnlyPath(path) ||
      /\/api\/v1\/private\/search\/synonyms(?:\/|$)/i.test(path)
    );
  }

  /** Describe the same platform-key policy used during request authentication. */
  describePlatformKeyAccess(path: string, method: string): { mode: 'scoped' | 'session_only' | 'unavailable'; scope: string | null } {
    if (/\/private\/admin\/api-keys(?:\/|$)/i.test(path)) return { mode: 'session_only', scope: null };
    const scope = this.requiredApiScope(path, method, 'platform');
    return { mode: scope ? 'scoped' : 'unavailable', scope };
  }

  private requiredApiScope(
    path: string,
    method: string,
    keyScope: string,
  ): string | null {
    const verb =
      method.toUpperCase() === 'GET' || method.toUpperCase() === 'HEAD'
        ? 'read'
        : 'write';
    if (keyScope === 'workspace') {
      if (this.isStrictPlatformOnlyPath(path)) return null;
      if (/\/api\/v1\/private\/integrations(?:\/|$)/i.test(path)) {
        return method.toUpperCase() === 'POST' && /^\/api\/v1\/private\/integrations\/events\/(claim|settle)\/?$/i.test(path)
          ? 'integrations:write' : null;
      }
      const isWorkspaceRoute =
        /\/api\/v1\/(geo(?:\/|$)|me\/|subscription(?:\/|$)|inquiries(?:\/|$)|shipments(?:\/|$)|orgs\/[^/]+\/review(?:\/|$)|auth\/(update-profile|update-address|invite|invitations|sessions|devices|login-history|security|gdpr|sso|2fa\/status)|public\/catalog\/admin(?:\/|$))/i.test(
          path,
        );
      if (
        (!/\/private(?:\/|$)/i.test(path) && !isWorkspaceRoute) ||
        /\/private\/admin(?:\/|$)/i.test(path)
      )
        return null;
      const mappings: Array<[RegExp, string]> = [
        [/private\/inbound(?:\/|$)/i, 'inbound'],
        [/private\/inventory-control(?:\/|$)/i, 'stock-control'],
        [/private\/operations(?:\/|$)/i, 'operations'],
        [/\/private\/analytics(?:\/|$)/i, 'analytics'],
        [/\/private\/payment(?:\/|$)/i, 'payments'],
        [/\/private\/shipments(?:\/|$)/i, 'shipments'],
        [/\/orgs\/[^/]+\/review(?:\/|$)/i, 'suppliers'],
        [/catalog|products|bom|blueprint/i, 'products'],
        [/supplier-profile/i, 'profile'],
        [/supplier/i, 'suppliers'],
        [/connection/i, 'connections'],
        [/inquir/i, 'inquiries'],
        [/quote/i, 'quotes'],
        [/purchase-orders|orders|approv|marketplace|shipping/i, 'orders'],
        [/disputes/i, 'orders'],
        [/inventory/i, 'inventory'],
        [/shipment/i, 'shipments'],
        [/carriers|incoterms/i, 'shipments'],
        [/document/i, 'documents'],
        [/procurement\//i, 'orders'],
        [/payment/i, 'payments'],
        [/feedback/i, 'feedback'],
        // Specific modules take precedence over the generic search endpoint.
        [/\/chat\//i, 'chat'],
        [/\/assistant\//i, 'assistant'],
        [/\/search(?:\/|$)/i, 'products'],
        [
          /auth\/(?:sessions|devices|login-history|security|gdpr|sso\/providers|2fa\/status)/i,
          'account',
        ],
        [
          /private\/iam\/users\/me|auth\/(?:update-profile|update-address)/i,
          'account',
        ],
        [
          /private\/iam\/users|private\/iam\/teams|auth\/(?:invite|invitations)/i,
          'team',
        ],
        [/coordinates|organizations\/nearby/i, 'geo'],
        [/private\/iam\/organizations/i, 'profile'],
        [/me\/profile/i, 'profile'],
        [/settings/i, 'settings'],
        [/favorites/i, 'favorites'],
        [/\/geo\//i, 'geo'],
        [/\/notifications(?:\/|$)/i, 'notifications'],
        [/\/audit\//i, 'audit'],
        [/\/activity(?:\/|$)/i, 'audit'],
        [/subscription(?:\/|$)/i, 'subscription'],
        [/analytics|dashboard|overview/i, 'analytics'],
      ];
      const mapping = mappings.find(([pattern]) => pattern.test(path));
      if (!mapping) return null;
      if (
        mapping[1] === 'stock-control' &&
        method.toUpperCase() === 'POST' &&
        /\/counts\/[^/]+\/(apply|reject)\/?$/i.test(path)
      )
        return 'stock-control:approve';
      if (mapping[1] === 'assistant' && verb === 'write') return null;
      return `${mapping[1]}:${verb}`;
    }
    const isPlatformRoute = this.isPlatformOnlyPath(path);
    if (!isPlatformRoute) return null;
    // Key management requires a human session so a stolen integration key
    // cannot mint or rotate credentials with broader scopes.
    if (/\/private\/admin\/api-keys(?:\/|$)/i.test(path)) return null;
    const mappings: Array<[RegExp, string]> = [
      [/\/private\/admin\/action-center(?:\/|$)/i, 'analytics'],
      [/\/private\/admin\/capabilities(?:\/|$)/i, 'configuration'],
      [/\/private\/payment\/gateway\/(?:providers|refunds|refund-reviews|orders)(?:\/|$)/i, 'payments'],
      [/\/disputes(?:\/|$)/i, 'disputes'],
      [/\/geo\/entities(?:\/|$)/i, 'geo'],
      [/\/trials(?:\/|$)/i, 'billing'],
      [/organizations/i, 'organizations'],
      [/users/i, 'users'],
      [/teams|platform-team/i, 'teams'],
      [/connections/i, 'connections'],
      [/catalog|products/i, 'catalog'],
      [/payments/i, 'payments'],
      [/feedback/i, 'feedback'],
      [/chat/i, 'chat'],
      [/broadcast|notifications/i, 'notifications'],
      [/audit|activity/i, 'audit'],
      [/ecosystem/i, 'ecosystem'],
      [/geo|synonyms|coverage|feature|configuration/i, 'configuration'],
      [/verifications?(?:\/|$)/i, 'verifications'],
      [/plans|billing|dunning/i, 'billing'],
      [/analytics|overview|monitoring/i, 'analytics'],
    ];
    const mapping = mappings.find(([pattern]) => pattern.test(path));
    return mapping ? `${mapping[1]}:${verb}` : null;
  }

  /** Recheck current role grants on every use so a later role downgrade takes effect immediately. */
  private roleScopeAllows(
    keyScope: string,
    role: string,
    scope: string,
  ): boolean {
    if (keyScope !== 'platform' && keyScope !== 'workspace') return false;
    return ApiKeyService.roleCanUseScope(keyScope, role, scope);
  }

  private extractBearerToken(request: Request): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader) return null;
    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
    return parts[1];
  }
}
