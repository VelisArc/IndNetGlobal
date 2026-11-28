import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Uses the tenant identity resolved by OrgScopeGuard. Ordinary members resolve
 * to their JWT organization; platform owners may select an explicit x-org-id.
 */
export const CurrentOrganization = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string | undefined => {
    const request = context.switchToHttp().getRequest();
    return request.organizationId ?? request.user?.organization_id ?? request.user?.organizationId;
  },
);
