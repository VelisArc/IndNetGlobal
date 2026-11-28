import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';

function validateOrganizationScope(
  context: ExecutionContext,
  reflector: Reflector,
  requireOrganization: boolean,
): boolean {
  const isPublic = reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
    context.getHandler(),
    context.getClass(),
  ]);
  if (isPublic) return true;

  const request = context.switchToHttp().getRequest();
  const user = request.user;
  // Authentication is enforced by JwtAuthGuard. The global boundary guard can
  // run before it, so let that guard return the expected 401.
  if (!user) {
    if (requireOrganization) {
      throw new ForbiddenException('Missing organization context');
    }
    return true;
  }

  const role = String(user.role || '').toLowerCase();
  const isPlatformOperator =
    role === 'owner' || role === 'super_admin' || role.startsWith('platform_');
  const requestedOrganizationId = request.headers?.['x-org-id'];
  if (isPlatformOperator) {
    if (requestedOrganizationId !== undefined) {
      if (
        typeof requestedOrganizationId !== 'string' ||
        !requestedOrganizationId.trim()
      ) {
        throw new ForbiddenException('Invalid x-org-id organization context');
      }
      request.organizationId = requestedOrganizationId.trim();
    } else if (user.organization_id || user.organizationId) {
      request.organizationId = user.organization_id || user.organizationId;
    }
  }

  const organizationId = user.organization_id || user.organizationId;
  if (
    !isPlatformOperator &&
    requestedOrganizationId !== undefined &&
    (typeof requestedOrganizationId !== 'string' ||
      requestedOrganizationId !== organizationId)
  ) {
    throw new ForbiddenException(
      'Organization mismatch: x-org-id does not match JWT organization',
    );
  }

  const organizationKeys = new Set([
    'organizationid',
    'organizationids',
    'orgid',
    'orgids',
  ]);
  const actorKeys = new Set([
    'createdby',
    'createdbyid',
    'updatedby',
    'updatedbyid',
    'modifiedby',
    'modifiedbyid',
    'submittedby',
    'submittedbyid',
    'approvedby',
    'approvedbyid',
    'reviewedby',
    'reviewedbyid',
    'validatedby',
    'validatedbyid',
    'assessedby',
    'assessedbyid',
    'pausedby',
    'pausedbyid',
    'deletedby',
    'deletedbyid',
    'uploadedby',
    'uploadedbyid',
    'resolvedby',
    'resolvedbyid',
    'retiredby',
    'retiredbyid',
    'fundedby',
    'fundedbyid',
    'recordedby',
    'recordedbyid',
    'performedby',
    'performedbyid',
    'actorid',
  ]);
  const seen = new WeakSet<object>();
  let hasOrganizationInput = false;
  const userId = user.id || user.userId;

  const validate = (value: unknown, depth = 0): void => {
    if (!value || typeof value !== 'object' || depth > 12 || seen.has(value)) {
      return;
    }
    seen.add(value);
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index++) {
        const candidate = value[index];
        if (
          typeof candidate === 'string' &&
          candidate.trim().toLowerCase() === 'current'
        ) {
          if (!organizationId) {
            throw new ForbiddenException('Missing organization context');
          }
          value[index] = organizationId;
        } else {
          validate(candidate, depth + 1);
        }
      }
      return;
    }

    for (const [key, child] of Object.entries(value)) {
      const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (organizationKeys.has(normalizedKey)) {
        hasOrganizationInput = true;
        const values = Array.isArray(child) ? child : [child];
        for (const candidate of values) {
          if (typeof candidate !== 'string' || !candidate.trim()) continue;
          const suppliedId = candidate.trim();
            if (isPlatformOperator) continue;
          if (suppliedId.toLowerCase() === 'current') {
            if (!organizationId) {
              throw new ForbiddenException('Missing organization context');
            }
            if (Array.isArray(child)) {
              const index = child.indexOf(candidate);
              if (index >= 0) child[index] = organizationId;
            } else {
              (value as Record<string, unknown>)[key] = organizationId;
            }
          } else if (!organizationId || suppliedId !== organizationId) {
            throw new ForbiddenException(
              'Organization mismatch: requested organization does not match JWT organization',
            );
          }
        }
        } else if (actorKeys.has(normalizedKey)) {
          const values = Array.isArray(child) ? child : [child];
          for (const candidate of values) {
            if (typeof candidate !== 'string' || !candidate.trim()) continue;
            const suppliedId = candidate.trim();
            if (
              suppliedId.toLowerCase() === 'current' ||
              suppliedId.toLowerCase() === 'current_user'
            ) {
              if (!userId) throw new ForbiddenException('Missing authenticated actor');
              if (Array.isArray(child)) {
                const index = child.indexOf(candidate);
                if (index >= 0) child[index] = userId;
              } else {
                (value as Record<string, unknown>)[key] = userId;
              }
            } else if (!userId || suppliedId !== userId) {
              throw new ForbiddenException(
                'Actor mismatch: audit actor must match the authenticated user',
              );
            }
          }
      }
      validate(child, depth + 1);
    }
  };

  validate(request.params);
  validate(request.query);
  validate(request.body);
  if (!isPlatformOperator && hasOrganizationInput && !organizationId) {
    throw new ForbiddenException('Missing organization context');
  }
  if (!isPlatformOperator && requireOrganization && !organizationId) {
    throw new ForbiddenException('Missing organization context');
  }

  request.organizationId =
    isPlatformOperator && request.organizationId
      ? request.organizationId
      : organizationId;
  return true;
}

/** Requires an organization identity for a controller that operates on tenant data. */
@Injectable()
export class OrgScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    return validateOrganizationScope(context, this.reflector, true);
  }
}

/** Checks explicit tenant identifiers across the whole API request. */
@Injectable()
export class TenantBoundaryGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    return validateOrganizationScope(context, this.reflector, false);
  }
}
