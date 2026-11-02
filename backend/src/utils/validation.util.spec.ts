import { BadRequestException } from '@nestjs/common';
import {
  optionalDate,
  parseBoundedInt,
  parseOptionalPagination,
  parsePagination,
  pickDefined,
  requireDate,
} from './validation.util';

describe('parsePagination (untrusted query input)', () => {
  it('defaults to page 1 with the requested page size', () => {
    expect(parsePagination({})).toEqual({
      page: 1,
      limit: 20,
      skip: 0,
      take: 20,
    });
  });

  it('rejects non-numeric input with 400 instead of NaN', () => {
    // These values used to reach TypeORM as NaN and return HTTP 500 from
    // public routes.
    for (const raw of ['abc', 'null', 'NaN', {}, [], '1e999x']) {
      expect(() => parsePagination({ page: raw })).toThrow(BadRequestException);
      expect(() => parsePagination({ limit: raw })).toThrow(
        BadRequestException,
      );
    }
    // An omitted or empty value is still the documented default.
    expect(parsePagination({ page: '', limit: ' ' })).toEqual({
      page: 1,
      limit: 20,
      skip: 0,
      take: 20,
    });
  });

  it('rejects zero and negative pages with 400', () => {
    expect(() => parsePagination({ page: '0' })).toThrow(BadRequestException);
    expect(() => parsePagination({ page: '-5' })).toThrow(BadRequestException);
  });

  it('rejects negative and zero page sizes with 400', () => {
    expect(() => parsePagination({ limit: '-1' })).toThrow(BadRequestException);
    expect(() => parsePagination({ limit: '0' })).toThrow(BadRequestException);
  });

  it('rejects a page size above the endpoint cap instead of trimming it', () => {
    expect(() => parsePagination({ limit: '999999' })).toThrow(
      BadRequestException,
    );
    expect(() =>
      parsePagination({ limit: '999999' }, { maxLimit: 50 }),
    ).toThrow(BadRequestException);
    expect(() => parsePagination({ limit: '500' }, { maxLimit: 200 })).toThrow(
      BadRequestException,
    );
    expect(parsePagination({ limit: '200' }, { maxLimit: 200 }).limit).toBe(
      200,
    );
  });

  it('honours valid values and computes the offset', () => {
    expect(parsePagination({ page: '3', limit: '25' })).toEqual({
      page: 3,
      limit: 25,
      skip: 50,
      take: 25,
    });
  });

  it('accepts numeric input and truncates fractional pages', () => {
    expect(parsePagination({ page: 2.9, limit: 15.7 }).page).toBe(2);
    expect(parsePagination({ page: 2, limit: 15.7 }).limit).toBe(15);
  });

  it('respects a default page size that exceeds the cap', () => {
    expect(
      parsePagination({}, { defaultLimit: 500, maxLimit: 100 }).limit,
    ).toBe(100);
  });

  it('is stable across repeated calls (no shared state)', () => {
    const first = parsePagination({ page: '4', limit: '10' });
    const second = parsePagination({ page: '4', limit: '10' });
    expect(second).toEqual(first);
  });
});

describe('parseBoundedInt', () => {
  it('falls back for omitted input and rejects hostile input', () => {
    expect(parseBoundedInt(undefined, 10, 1, 100)).toBe(10);
    expect(parseBoundedInt('42', 10, 1, 100)).toBe(42);
    expect(() => parseBoundedInt('abc', 20, 1, 100)).toThrow(
      BadRequestException,
    );
    expect(() => parseBoundedInt('-3', 20, 1, 100)).toThrow(
      BadRequestException,
    );
    expect(() => parseBoundedInt('5000', 20, 1, 100)).toThrow(
      BadRequestException,
    );
  });
});

describe('parseOptionalPagination', () => {
  it('returns undefined when the caller did not paginate', () => {
    expect(parseOptionalPagination({})).toBeUndefined();
    expect(parseOptionalPagination({ page: '', limit: ' ' })).toBeUndefined();
  });

  it('validates supplied values without changing the legacy default', () => {
    expect(parseOptionalPagination({ limit: '10' })).toEqual({
      page: 1,
      limit: 10,
      skip: 0,
      take: 10,
    });
    expect(() => parseOptionalPagination({ page: 'abc' })).toThrow(
      BadRequestException,
    );
    expect(() =>
      parseOptionalPagination({ limit: '1000000' }, { maxLimit: 100 }),
    ).toThrow(BadRequestException);
  });
});

describe('requireDate / optionalDate', () => {
  it('accepts ISO strings and Date instances', () => {
    expect(requireDate('2026-10-26', 'start_date').toISOString()).toMatch(
      /^2026-10-26/,
    );
    const now = new Date();
    expect(requireDate(now, 'start_date')).toBe(now);
  });

  it('rejects unparseable values with a 400 instead of an Invalid Date', () => {
    for (const bad of ['not-a-date', '', null, undefined]) {
      expect(() => requireDate(bad, 'start_date')).toThrow(/valid date/);
    }
  });

  it('rejects objects rather than stringifying them', () => {
    expect(() => requireDate({ $gt: 'x' }, 'start_date')).toThrow(/valid date/);
  });

  it('treats an empty optional as undefined', () => {
    expect(optionalDate(undefined, 'end_date')).toBeUndefined();
    expect(optionalDate('', 'end_date')).toBeUndefined();
    expect(optionalDate('2026-01-01', 'end_date')).toBeInstanceOf(Date);
  });
});

describe('pickDefined (mass-assignment guard)', () => {
  it('keeps only whitelisted editable fields', () => {
    const body = {
      name: 'Net 45',
      days: 45,
      is_active: false,
      organization_id: 'attacker-controlled',
      id: 'rewritten',
      created_at: '1970-01-01T00:00:00.000Z',
    };
    expect(pickDefined(body, ['name', 'days', 'is_active'])).toEqual({
      name: 'Net 45',
      days: 45,
      is_active: false,
    });
    expect(pickDefined(body, ['name', 'days'])).toEqual({
      name: 'Net 45',
      days: 45,
    });
  });

  it('ignores absent keys so a partial update stays partial', () => {
    expect(pickDefined({ name: 'x' }, ['name', 'days'])).toEqual({ name: 'x' });
  });

  it('is inert for null, arrays and primitives', () => {
    for (const raw of [null, undefined, [], 'text', 42]) {
      expect(pickDefined(raw, ['name'])).toEqual({});
    }
  });
});
