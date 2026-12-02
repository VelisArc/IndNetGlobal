import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Resolves the authenticated principal attached by JwtAuthGuard to `req.user`.
 * Optionally narrows to a single key when a string argument is passed.
 */
export const CurrentUser = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request?.user;
    if (!user) return undefined;
    return data ? user[data] : user;
  },
);

/** Resolves the current organization id (from the principal or the x-org-id header). */
export const CurrentOrg = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return (
      request?.user?.organization_id ??
      request?.headers?.['x-org-id'] ??
      request?.query?.orgId ??
      null
    );
  },
);
