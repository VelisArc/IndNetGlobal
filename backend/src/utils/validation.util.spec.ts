import {
  optionalDate,
  parseBoundedInt,
  parsePagination,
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

  it('never produces NaN for non-numeric input', () => {
    // These values used to reach TypeORM as NaN and return HTTP 500 from
    // public routes.
    for (const raw of ['abc', '', ' ', 'null', 'NaN', {}, [], '1e999x']) {
      const window = parsePagination({ page: raw, limit: raw });
      expect(Number.isFinite(window.page)).toBe(true);
      expect(Number.isFinite(window.limit)).toBe(true);
      expect(window.skip).toBeGreaterThanOrEqual(0);
    }
  });

  it('clamps zero and negative pages to the first page', () => {
    expect(parsePagination({ page: '0', limit: '20' }).skip).toBe(0);
    expect(parsePagination({ page: '-5', limit: '20' }).page).toBe(1);
  });

  it('clamps negative and zero page sizes to the minimum', () => {
    expect(parsePagination({ limit: '-1' }).limit).toBe(1);
    expect(parsePagination({ limit: '0' }).limit).toBe(1);
  });

  it('caps the page size so a request cannot scrape the whole table', () => {
    expect(parsePagination({ limit: '999999' }).limit).toBe(100);
    expect(parsePagination({ limit: '999999' }, { maxLimit: 50 }).limit).toBe(
      50,
    );
    expect(parsePagination({ limit: '500' }, { maxLimit: 200 }).limit).toBe(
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
  it('falls back and clamps for hostile input', () => {
    expect(parseBoundedInt('abc', 20, 1, 100)).toBe(20);
    expect(parseBoundedInt('-3', 20, 1, 100)).toBe(1);
    expect(parseBoundedInt('5000', 20, 1, 100)).toBe(100);
    expect(parseBoundedInt(undefined, 10, 1, 100)).toBe(10);
    expect(parseBoundedInt('42', 10, 1, 100)).toBe(42);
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
