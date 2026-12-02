import { BadRequestException } from '@nestjs/common';
import {
  IsEmail,
  IsString,
  IsOptional,
  IsInt,
  MinLength,
  MaxLength,
  IsBoolean,
  IsNumber,
  Min,
  Max,
  IsArray,
  IsObject,
  IsDateString,
  IsIn,
  IsUrl,
  Matches,
} from 'class-validator';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isEmpty(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim().length === 0) ||
    (Array.isArray(value) && value.length === 0)
  );
}

/**
 * Runtime guard for controllers that accept free-form bodies. Inline object
 * types never reach the global ValidationPipe, so without this a missing
 * required column bubbles up as a database 500 instead of a 400.
 */
export function requireFields(
  body: Record<string, any> | undefined | null,
  fields: string[],
  label = 'request body',
): void {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException(`${label} must be an object`);
  }
  const missing = fields.filter((field) => isEmpty(body[field]));
  if (missing.length > 0) {
    throw new BadRequestException(
      `Missing required ${missing.length === 1 ? 'field' : 'fields'}: ${missing.join(', ')}`,
    );
  }
}

export function requireUuid(
  value: unknown,
  field: string,
): asserts value is string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    throw new BadRequestException(`${field} must be a valid UUID`);
  }
}

export function optionalUuid(value: unknown, field: string): void {
  if (value === undefined || value === null || value === '') return;
  requireUuid(value, field);
}

/**
 * Numeric parser that rejects NaN/Infinity and enforces a minimum.
 */
export function requireNumber(
  value: unknown,
  field: string,
  options: { min?: number; max?: number; required?: boolean } = {},
): number | undefined {
  if (isEmpty(value)) {
    if (options.required) {
      throw new BadRequestException(`${field} is required`);
    }
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new BadRequestException(`${field} must be a finite number`);
  }
  if (options.min !== undefined && parsed < options.min) {
    throw new BadRequestException(`${field} must be >= ${options.min}`);
  }
  if (options.max !== undefined && parsed > options.max) {
    throw new BadRequestException(`${field} must be <= ${options.max}`);
  }
  return parsed;
}

export function requireDate(value: unknown, field: string): Date {
  // Strings only where a string is possible: an object would stringify to
  // "[object Object]" and then fail with a misleading "invalid date" message.
  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (value === null || value === undefined || value === '') {
    date = new Date(Number.NaN);
  } else if (typeof value === 'string' || typeof value === 'number') {
    date = new Date(value);
  } else {
    // Booleans, symbols and objects are not dates; stringifying them would
    // produce a misleading value.
    throw new BadRequestException(`${field} must be a valid date`);
  }
  if (!Number.isFinite(date.getTime())) {
    throw new BadRequestException(`${field} must be a valid date`);
  }
  return date;
}

export function optionalDate(value: unknown, field: string): Date | undefined {
  if (isEmpty(value)) return undefined;
  return requireDate(value, field);
}

/**
 * Boolean parser for controllers that accept free-form bodies. Strings
 * `'true'`/`'false'` and 1/0 are accepted because HTML form posts and no-code
 * integrations send them as text; anything else is rejected rather than
 * silently coerced to `false`.
 */
export function requireBoolean(
  value: unknown,
  fallback: boolean,
): boolean {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  }
  if (value === 1) return true;
  if (value === 0) return false;
  throw new BadRequestException('field must be a boolean');
}

export function requireEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new BadRequestException(
      `${field} must be one of: ${allowed.join(', ')}`,
    );
  }
  return value as T;
}

export function requireString(
  value: unknown,
  field: string,
  options: { min?: number; max?: number; required?: boolean } = {},
): string | undefined {
  if (isEmpty(value)) {
    if (options.required) throw new BadRequestException(`${field} is required`);
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} must be a string`);
  }
  const trimmed = value.trim();
  if (options.min !== undefined && trimmed.length < options.min) {
    throw new BadRequestException(
      `${field} must be at least ${options.min} characters`,
    );
  }
  if (options.max !== undefined && trimmed.length > options.max) {
    throw new BadRequestException(
      `${field} must be at most ${options.max} characters`,
    );
  }
  return trimmed;
}

export class PaginationDto {
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @IsOptional()
  @IsString()
  sort_by?: string;

  @IsOptional()
  @IsIn(['ASC', 'DESC'])
  sort_order?: 'ASC' | 'DESC' = 'DESC';
}

export interface PaginationWindow {
  page: number;
  limit: number;
  skip: number;
  take: number;
}

function toIntegerOrUndefined(value: unknown): number | undefined {
  const candidate = typeof value === 'string' ? value.trim() : value;
  if (candidate === '' || candidate === null || candidate === undefined) {
    return undefined;
  }
  const parsed = typeof candidate === 'number' ? candidate : Number(candidate);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.trunc(parsed);
}

/**
 * Parse an optional integer query parameter without silently rewriting it.
 *
 * The old helpers clamped hostile input (`limit=-1`, `page=abc`,
 * `limit=1000000`) into a plausible window. That hid client bugs and let a
 * caller scrape far more rows than the endpoint advertises. Invalid or
 * out-of-range values now answer 400; only an omitted/empty value falls back.
 */
function parseExactInt(
  value: unknown,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  if (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return fallback;
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new BadRequestException(`${name} must be an integer`);
  }
  const raw = typeof value === 'string' ? value.trim() : value;
  let parsed: number;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      throw new BadRequestException(`${name} must be an integer`);
    }
    parsed = Math.trunc(raw);
  } else {
    if (!/^[+-]?\d+$/.test(raw)) {
      throw new BadRequestException(`${name} must be an integer`);
    }
    parsed = Number(raw);
  }
  if (!Number.isSafeInteger(parsed)) {
    throw new BadRequestException(`${name} must be an integer`);
  }
  if (parsed < min) {
    throw new BadRequestException(`${name} must be at least ${min}`);
  }
  if (parsed > max) {
    throw new BadRequestException(`${name} must be at most ${max}`);
  }
  return parsed;
}

/**
 * Pagination parsed from an untrusted query string.
 *
 * `?page=abc` used to reach `.skip(NaN)` and return 500, while zero, negative
 * and oversized values were silently clamped. Those inputs now answer 400 with
 * the exact invalid parameter; an omitted value still uses the default.
 */
export function parsePagination(
  raw: { page?: unknown; limit?: unknown } = {},
  options: { defaultLimit?: number; maxLimit?: number; maxPage?: number } = {},
): PaginationWindow {
  const maxLimit = Math.max(toIntegerOrUndefined(options.maxLimit) ?? 100, 1);
  const defaultLimit = Math.min(
    Math.max(toIntegerOrUndefined(options.defaultLimit) ?? 20, 1),
    maxLimit,
  );
  const maxPage = Math.max(
    toIntegerOrUndefined(options.maxPage) ?? 1_000_000,
    1,
  );

  const page = parseExactInt(raw.page, 'page', 1, 1, maxPage);
  const limit = parseExactInt(raw.limit, 'limit', defaultLimit, 1, maxLimit);

  return { page, limit, skip: (page - 1) * limit, take: limit };
}

/**
 * Validate pagination only when the caller actually supplied it.
 *
 * Some list endpoints return a bare array and have always supported a larger
 * default window. They still must reject `?page=abc` or `?limit=999999`
 * instead of ignoring the query, so this helper validates the supplied values
 * and leaves the legacy default behaviour untouched when neither is present.
 */
export function parseOptionalPagination(
  raw: { page?: unknown; limit?: unknown } = {},
  options: { defaultLimit?: number; maxLimit?: number; maxPage?: number } = {},
): PaginationWindow | undefined {
  const supplied = (value: unknown) =>
    value !== undefined &&
    value !== null &&
    !(typeof value === 'string' && value.trim() === '');
  if (!supplied(raw.page) && !supplied(raw.limit)) return undefined;
  return parsePagination(raw, options);
}

/**
 * Strict integer for non-pagination query input (counts, radii, days).
 * Invalid or out-of-range values answer 400 instead of being clamped; an
 * omitted value still uses the fallback.
 */
export function parseBoundedInt(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  return parseExactInt(value, 'Query parameter', fallback, min, max);
}

export class SearchQueryDto extends PaginationDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsString()
  @IsIn(['products', 'suppliers', 'manufacturers', 'distributors', 'all'])
  type?: string = 'all';

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  min_price?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_price?: number;

  @IsOptional()
  @IsIn(['verified', 'unverified', 'all'])
  verification_status?: string = 'all';
}

export function sanitizeInput(input: string): string {
  return input
    .replace(/<[^>]*>/g, '') // Remove HTML tags
    .replace(/javascript:/gi, '') // Prevent XSS
    .replace(/on\w+=/gi, '') // Prevent event handlers
    .replace(/\s+/g, ' ')
    .trim();
}

export function validatePhone(phone: string): boolean {
  const patterns = [
    /^\+?[1-9]\d{1,14}$/, // International
    /^(\+?91)?[6-9]\d{9}$/, // India
    /^\+?1?[2-9]\d{2}[2-9]\d{2}\d{4}$/, // US
  ];
  return patterns.some((p) => p.test(phone));
}

export function validateGST(gst: string): boolean {
  return /^(\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1})\d$/.test(gst);
}

export function validatePAN(pan: string): boolean {
  return /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan);
}

export function validateCIN(cin: string): boolean {
  return /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}[A-Z0-9]{6}$/.test(cin);
}

export function validateEmail(email: string): boolean {
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email);
}

/**
 * Copy only the whitelisted keys that the caller actually supplied.
 *
 * Controllers forward `@Body()` as `any` for several update endpoints, so
 * `Object.assign(entity, body)` also accepted ownership columns
 * (`organization_id`, `company_id`), primary keys and server-managed
 * timestamps. A workspace user could therefore move a payment term or an
 * address into another organisation. Updates must copy an explicit field
 * list; unknown keys are ignored instead of persisted.
 */
export function pickDefined<T extends object>(
  source: unknown,
  keys: readonly (keyof T & string)[],
): Partial<T> {
  const out: Partial<T> = {};
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    return out;
  }
  const record = source as Record<string, unknown>;
  for (const key of keys) {
    if (record[key] !== undefined) {
      (out as Record<string, unknown>)[key] = record[key];
    }
  }
  return out;
}
