import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Resolves the tenant scope for a request.
 *
 * A large number of controllers (AI agent marketplace, AI/ML platform, event
 * streaming, healthcare compliance, ...) declare their routes with
 * `@OrganizationContext() organizationId: string`. That decorator was missing
 * from the IAM decorator barrel, so importing those controllers failed to
 * compile with `Cannot find module '../iam/decorators/organization-context.decorator'`.
 *
 * Resolution order mirrors {@link ./current-user.decorator CurrentOrg}: the
 * authenticated principal wins, then the explicit `x-org-id` header, then a
 * `organizationId`/`orgId` query/body hint. Returns `null` when no tenant can
 * be resolved so services can raise a tenant-scope error instead of silently
 * querying every organisation in the database.
 */
export const OrganizationContext = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    if (!request) return undefined;
    const user = request.user;
    const orgId =
      user?.organization_id ??
      request.headers?.['x-org-id'] ??
      request.query?.organizationId ??
      request.query?.orgId ??
      request.body?.organization_id ??
      request.body?.organizationId ??
      null;
    return data && orgId ? orgId[data] : orgId;
  },
);

/** Alias used by a few older controllers that spell the tenant scope out. */
export const OrgContext = OrganizationContext;