import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { JwtUtil } from '../../utils/jwt.util';
import { SessionService } from '../services/session.service';
import { User } from '../../iam/entities/user.entity';
import { ApiKey } from '../entities/api-key.entity';
import { createHash } from 'crypto';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly jwtUtil: JwtUtil,
    private readonly sessionService: SessionService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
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
    const apiKeyHeader = request.headers['x-api-key'];
    if (apiKeyHeader) {
      if (Array.isArray(apiKeyHeader) || request.headers.authorization) {
        throw new UnauthorizedException('Send one API key credential only');
      }
      const hash = createHash('sha256').update(apiKeyHeader).digest('hex');
      const key = await this.apiKeyRepo.createQueryBuilder('key')
        .addSelect('key.secret_hash')
        .where('key.secret_hash = :hash', { hash })
        .andWhere('key.revoked_at IS NULL')
        .andWhere('key.disabled_at IS NULL')
        .getOne();
      if (!key || (key.expires_at && new Date(key.expires_at).getTime() <= Date.now())) {
        throw new UnauthorizedException('API key is invalid or expired');
      }
      const user = await this.userRepo.findOne({ where: { id: key.owner_user_id } });
      if (!user || user.status !== 'active' || (key.key_scope === 'workspace' && user.organization_id !== key.organization_id)) {
        throw new UnauthorizedException('API key owner is no longer active');
      }
      const requiredScope = this.requiredApiScope(request.path, request.method, key.key_scope);
      if (!requiredScope || !key.scopes?.includes(requiredScope) || !this.roleScopeAllows(key.key_scope, user.role, requiredScope)) {
        throw new ForbiddenException('This API key does not include permission for this operation');
      }
      request.user = { id: user.id, email: user.email, organization_id: user.organization_id, role: user.role, permissions: [] };
      request.apiKeyContext = { id: key.id, key_scope: key.key_scope, scopes: key.scopes };
      try {
        await this.apiKeyRepo.update(key.id, { last_used_at: new Date() });
      } catch (error: any) {
        this.logger.warn(`Could not update last-used timestamp for API key ${key.id}: ${error?.message || error}`);
      }
      return true;
    }
    const token = this.extractBearerToken(request);

    if (!token) {
      throw new UnauthorizedException('Missing bearer token');
    }

    try {
      const payload = this.jwtUtil.verifyAccessToken(token);

      // Dynamic database lookup to verify user exists, is active, and is in the correct org
      const user = await this.userRepo.findOne({ where: { id: payload.sub } });
      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      if (user.status !== 'active') {
        throw new UnauthorizedException('User account is not active');
      }

      if (user.organization_id !== payload.organization_id) {
        throw new UnauthorizedException('Organization membership mismatch');
      }

      request.user = {
        id: user.id,
        email: user.email,
        organization_id: user.organization_id,
        role: user.role,
        permissions: payload.permissions || [],
      } as any;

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
      if (error instanceof UnauthorizedException) throw error;
      this.logger.error(`JWT validation failed: ${error.message}`);
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  private requiredApiScope(path: string, method: string, keyScope: string): string | null {
    const verb = method.toUpperCase() === 'GET' || method.toUpperCase() === 'HEAD' ? 'read' : 'write';
    if (keyScope === 'workspace') {
      const isWorkspaceRoute = /\/api\/v1\/(geo(?:\/|$)|me\/|subscription(?:\/|$)|inquiries(?:\/|$)|shipments(?:\/|$)|auth\/(update-profile|update-address|invite|invitations)|public\/catalog\/admin(?:\/|$))/i.test(path);
      if ((!path.includes('/private/') && !isWorkspaceRoute) || path.includes('/private/admin/')) return null;
      const mappings: Array<[RegExp, string]> = [
        [/api-keys/i, 'api_keys'], [/catalog|products|bom|blueprint/i, 'products'], [/supplier-profile/i, 'profile'], [/supplier/i, 'suppliers'], [/connection/i, 'connections'],
        [/inquir/i, 'inquiries'], [/quote/i, 'quotes'], [/purchase-orders|orders|approv/i, 'orders'],
        [/inventory/i, 'inventory'], [/shipment/i, 'shipments'], [/document/i, 'documents'],
        [/procurement\//i, 'orders'], [/payment/i, 'payments'], [/feedback/i, 'feedback'],
        [/private\/iam\/users\/me|auth\/(?:update-profile|update-address)/i, 'account'],
        [/private\/iam\/users|private\/iam\/teams|auth\/(?:invite|invitations)/i, 'team'],
        [/coordinates|organizations\/nearby/i, 'geo'], [/private\/iam\/organizations/i, 'profile'],
        [/me\/profile/i, 'profile'], [/settings/i, 'settings'], [/favorites/i, 'favorites'],
        [/\/geo\//i, 'geo'], [/\/chat\//i, 'chat'], [/\/notifications(?:\/|$)/i, 'notifications'],
        [/\/assistant\//i, 'assistant'], [/\/audit\//i, 'audit'], [/subscription(?:\/|$)/i, 'subscription'],
        [/analytics|dashboard|overview/i, 'analytics'],
      ];
      const mapping = mappings.find(([pattern]) => pattern.test(path));
      if (!mapping) return null;
      if (mapping[1] === 'assistant' && verb === 'write') return null;
      return `${mapping[1]}:${verb}`;
    }
    const isPlatformRoute = path.includes('/private/admin/') || /\/api\/v1\/(admin\/|verifications)/i.test(path);
    if (!isPlatformRoute) return null;
    const mappings: Array<[RegExp, string]> = [
      [/organizations/i, 'organizations'], [/users/i, 'users'], [/teams|platform-team/i, 'teams'], [/connections/i, 'connections'],
      [/catalog|products/i, 'catalog'], [/payments/i, 'payments'], [/feedback/i, 'feedback'],
      [/audit/i, 'audit'], [/ecosystem/i, 'ecosystem'], [/geo|synonyms|coverage|feature|configuration/i, 'configuration'],
      [/verification/i, 'organizations'],
      [/plans|billing|dunning/i, 'billing'], [/analytics|overview/i, 'analytics'],
    ];
    const mapping = mappings.find(([pattern]) => pattern.test(path));
    return mapping ? `${mapping[1]}:${verb}` : null;
  }

  /** Recheck current role grants on every use so a later role downgrade takes effect immediately. */
  private roleScopeAllows(keyScope: string, role: string, scope: string): boolean {
    if (keyScope === 'platform' && ['owner', 'super_admin', 'platform_admin'].includes(role)) return true;
    if (keyScope === 'workspace' && ['owner', 'super_admin', 'workspace_owner', 'org_admin'].includes(role)) return true;
    const workspace: Record<string, string[]> = {
      workspace_owner: ['products:read', 'products:write', 'suppliers:read', 'suppliers:write', 'connections:read', 'connections:write', 'inquiries:read', 'inquiries:write', 'quotes:read', 'quotes:write', 'orders:read', 'orders:write', 'inventory:read', 'inventory:write', 'shipments:read', 'shipments:write', 'documents:read', 'documents:write', 'analytics:read', 'payments:read', 'payments:write', 'feedback:write', 'account:read', 'account:write', 'profile:read', 'profile:write', 'team:read', 'team:write', 'settings:read', 'settings:write', 'favorites:read', 'favorites:write', 'geo:read', 'geo:write', 'chat:read', 'chat:write', 'notifications:read', 'notifications:write', 'assistant:read', 'audit:read', 'subscription:read', 'subscription:write'],
      org_admin: ['products:read', 'products:write', 'suppliers:read', 'connections:read', 'connections:write', 'inquiries:read', 'inquiries:write', 'quotes:read', 'quotes:write', 'orders:read', 'orders:write', 'inventory:read', 'inventory:write', 'shipments:read', 'shipments:write', 'documents:read', 'documents:write', 'analytics:read', 'payments:read', 'payments:write', 'feedback:write', 'account:read', 'account:write', 'profile:read', 'profile:write', 'team:read', 'team:write', 'settings:read', 'settings:write', 'favorites:read', 'favorites:write', 'geo:read', 'geo:write', 'chat:read', 'chat:write', 'notifications:read', 'notifications:write', 'assistant:read', 'audit:read', 'subscription:read', 'subscription:write'],
      procurement_manager: ['products:read', 'products:write', 'suppliers:read', 'suppliers:write', 'connections:read', 'connections:write', 'inquiries:read', 'inquiries:write', 'quotes:read', 'quotes:write', 'orders:read', 'orders:write', 'inventory:read', 'inventory:write', 'shipments:read', 'shipments:write', 'documents:read', 'documents:write', 'analytics:read', 'account:read', 'profile:read', 'team:read', 'settings:read', 'favorites:read', 'favorites:write', 'geo:read', 'geo:write', 'chat:read', 'chat:write', 'notifications:read', 'notifications:write', 'assistant:read', 'audit:read', 'subscription:read'],
      approver: ['products:read', 'suppliers:read', 'inquiries:read', 'quotes:read', 'quotes:write', 'orders:read', 'orders:write', 'documents:read', 'analytics:read', 'account:read', 'profile:read', 'settings:read', 'favorites:read', 'favorites:write', 'geo:read', 'chat:read', 'notifications:read', 'assistant:read'],
      product_designer: ['products:read', 'products:write', 'suppliers:read', 'analytics:read', 'account:read', 'profile:read', 'settings:read', 'favorites:read', 'favorites:write', 'geo:read', 'chat:read', 'notifications:read', 'assistant:read'],
      finance_viewer: ['orders:read', 'payments:read', 'analytics:read', 'account:read', 'profile:read', 'settings:read', 'favorites:read', 'notifications:read', 'subscription:read'],
      viewer: ['products:read', 'suppliers:read', 'connections:read', 'inquiries:read', 'quotes:read', 'orders:read', 'inventory:read', 'shipments:read', 'documents:read', 'analytics:read', 'payments:read', 'account:read', 'profile:read', 'team:read', 'settings:read', 'favorites:read', 'geo:read', 'chat:read', 'notifications:read', 'assistant:read', 'audit:read', 'subscription:read'],
    };
    const platform: Record<string, string[]> = {
      platform_operations: ['organizations:read', 'organizations:write', 'users:read', 'teams:read', 'teams:write', 'catalog:read', 'catalog:write', 'feedback:read', 'feedback:write', 'ecosystem:read', 'ecosystem:write', 'configuration:read', 'analytics:read', 'connections:read', 'connections:write'],
      platform_support: ['organizations:read', 'users:read', 'users:write', 'teams:read', 'catalog:read', 'feedback:read', 'feedback:write', 'ecosystem:read', 'analytics:read', 'connections:read'],
      platform_finance: ['organizations:read', 'payments:read', 'billing:read', 'billing:write', 'analytics:read'],
      platform_auditor: ['organizations:read', 'users:read', 'teams:read', 'catalog:read', 'payments:read', 'feedback:read', 'audit:read', 'ecosystem:read', 'configuration:read', 'billing:read', 'analytics:read', 'connections:read'],
      platform_viewer: ['organizations:read', 'users:read', 'teams:read', 'catalog:read', 'ecosystem:read', 'analytics:read', 'connections:read'],
    };
    return (keyScope === 'platform' ? platform : workspace)[role]?.includes(scope) || false;
  }

  private extractBearerToken(request: Request): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader) return null;
    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
    return parts[1];
  }
}
