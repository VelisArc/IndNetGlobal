import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/** Resolves the authenticated principal attached by the JWT guard. */
export const CurrentUser = createParamDecorator(
  (property: string | undefined, context: ExecutionContext) => {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    return property && user ? user[property] : user;
  },
);
