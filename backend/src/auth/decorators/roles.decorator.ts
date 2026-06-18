import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';
export const Require2FA = () => SetMetadata('require_2fa', true);
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
