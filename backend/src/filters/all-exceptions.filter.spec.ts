import { UnauthorizedException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { AllExceptionsFilter } from './all-exceptions.filter';

function invoke(exception: unknown) {
  let status = 0;
  let payload: any;
  const response = {
    status(code: number) {
      status = code;
      return this;
    },
    json(body: any) {
      payload = body;
      return this;
    },
    setHeader() {
      return this;
    },
  };
  const request = {
    method: 'PUT',
    url: '/api/v1/example',
    headers: {},
    requestId: 'test-request',
  };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as any;
  new AllExceptionsFilter().catch(exception, host);
  return { status, payload };
}

describe('AllExceptionsFilter database constraint mapping', () => {
  it('maps a foreign-key violation to a clean 400', () => {
    const error = new QueryFailedError(
      'insert',
      [],
      new Error('FOREIGN KEY constraint failed'),
    );
    const { status, payload } = invoke(error);
    expect(status).toBe(400);
    expect(payload.code).toBe('INVALID_REFERENCE');
    expect(payload.message).not.toMatch(/foreign key|sqlite|postgres/i);
  });

  it('maps a duplicate key to 409', () => {
    const driver = Object.assign(new Error('duplicate key value'), {
      code: '23505',
    });
    const error = new QueryFailedError('insert', [], driver);
    const { status, payload } = invoke(error);
    expect(status).toBe(409);
    expect(payload.code).toBe('DUPLICATE_RESOURCE');
  });

  it('keeps unknown failures as a sanitized 500', () => {
    const { status, payload } = invoke(new Error('boom'));
    expect(status).toBe(500);
    expect(payload.message).toBe('Internal server error');
    expect(payload.error).toBe('InternalServerError');
  });

  it('preserves safe account lifecycle fields for ACCOUNT_DEACTIVATED and ACCOUNT_DELETED', () => {
    const scheduled = '2027-01-25T00:00:00.000Z';
    const purge = '2027-07-24T00:00:00.000Z';
    const deactivated = invoke(
      new UnauthorizedException({
        code: 'ACCOUNT_DEACTIVATED',
        message: 'Reactivate via OTP.',
        can_self_reactivate: true,
        email: 'user@example.com',
        scheduled_deletion_at: scheduled,
        permanent_purge_at: purge,
        requires_2fa: false,
        internal_secret: 'must-not-leak',
      }),
    );
    expect(deactivated.status).toBe(401);
    expect(deactivated.payload.code).toBe('ACCOUNT_DEACTIVATED');
    expect(deactivated.payload.can_self_reactivate).toBe(true);
    expect(deactivated.payload.scheduled_deletion_at).toBe(scheduled);
    expect(deactivated.payload.permanent_purge_at).toBe(purge);
    expect(deactivated.payload.requires_2fa).toBe(false);
    expect(deactivated.payload.internal_secret).toBeUndefined();

    const deleted = invoke(
      new UnauthorizedException({
        code: 'ACCOUNT_DELETED',
        message: 'Contact support.',
        can_self_reactivate: false,
        deletion_applied_at: scheduled,
        permanent_purge_at: purge,
      }),
    );
    expect(deleted.status).toBe(401);
    expect(deleted.payload.code).toBe('ACCOUNT_DELETED');
    expect(deleted.payload.can_self_reactivate).toBe(false);
    expect(deleted.payload.deletion_applied_at).toBe(scheduled);
    expect(deleted.payload.permanent_purge_at).toBe(purge);
  });
});
