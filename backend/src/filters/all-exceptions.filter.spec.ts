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
});
