import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const OPTIONAL_AUTH_KEY = 'optionalAuth';
/** Authenticate supplied credentials while allowing requests without them. */
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH_KEY, true);
