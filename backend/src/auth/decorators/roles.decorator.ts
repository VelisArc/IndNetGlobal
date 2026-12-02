import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';
export const Require2FA = () => SetMetadata('require_2fa', true);
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Re-exported so that a controller can pull its whole decorator set from one
 * module. Several controllers import `Roles`, `CurrentUser` and `CurrentOrg`
 * together; splitting the import across two files is easy to get wrong and
 * previously produced "has no exported member" build failures.
 */
export { CurrentUser, CurrentOrg } from './current-user.decorator';
