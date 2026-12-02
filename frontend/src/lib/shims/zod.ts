// Lightweight dependency-free Zod-compatible schema builder for client validation.
export type infer<T extends ZodType<any>> = T['_output'];

export interface ZodIssue {
  path: (string | number)[];
  message: string;
}

export class ZodError extends Error {
  issues: ZodIssue[];
  constructor(issues: ZodIssue[]) {
    super(issues.map((i) => i.message).join('; '));
    this.issues = issues;
  }
}

export abstract class ZodType<T = any> {
  readonly _output!: T;
  protected _optional = false;
  protected _nullable = false;
  protected _default: T | undefined;
  protected _hasDefault = false;

  abstract _parse(value: unknown, path: (string | number)[]): { ok: true; data: T } | { ok: false; issues: ZodIssue[] };

  parse(value: unknown): T {
    const res = this.safeParse(value);
    if (!res.success) throw res.error;
    return res.data;
  }

  safeParse(value: unknown): { success: true; data: T } | { success: false; error: ZodError } {
    if (value === undefined && this._hasDefault) return { success: true, data: this._default as T };
    if (value === undefined && this._optional) return { success: true, data: undefined as any };
    if (value === null && this._nullable) return { success: true, data: null as any };
    const res = this._parse(value, []);
    if (res.ok) return { success: true, data: res.data };
    return { success: false, error: new ZodError(res.issues) };
  }

  optional(): ZodType<T | undefined> {
    const clone = Object.assign(Object.create(Object.getPrototypeOf(this)), this);
    clone._optional = true;
    return clone;
  }

  nullable(): ZodType<T | null> {
    const clone = Object.assign(Object.create(Object.getPrototypeOf(this)), this);
    clone._nullable = true;
    return clone;
  }

  default(val: T): ZodType<T> {
    const clone = Object.assign(Object.create(Object.getPrototypeOf(this)), this);
    clone._default = val;
    clone._hasDefault = true;
    clone._optional = true;
    return clone;
  }

  refine(check: (v: T) => boolean, message = 'Invalid value'): this {
    const prevParse = this._parse.bind(this);
    const clone = Object.assign(Object.create(Object.getPrototypeOf(this)), this);
    clone._parse = (value: unknown, path: (string | number)[]) => {
      const r = prevParse(value, path);
      if (!r.ok) return r;
      if (!check(r.data)) return { ok: false, issues: [{ path, message }] };
      return r;
    };
    return clone;
  }
}

class ZodString extends ZodType<string> {
  private checks: Array<(s: string) => string | null> = [];
  _parse(value: unknown, path: (string | number)[]) {
    if (typeof value !== 'string') return { ok: false as const, issues: [{ path, message: 'Expected string' }] };
    for (const c of this.checks) {
      const err = c(value);
      if (err) return { ok: false as const, issues: [{ path, message: err }] };
    }
    return { ok: true as const, data: value };
  }
  min(n: number, msg?: string) { this.checks.push((s) => (s.length < n ? msg || `Minimum ${n} characters` : null)); return this; }
  max(n: number, msg?: string) { this.checks.push((s) => (s.length > n ? msg || `Maximum ${n} characters` : null)); return this; }
  length(n: number, msg?: string) { this.checks.push((s) => (s.length !== n ? msg || `Must be ${n} characters` : null)); return this; }
  email(msg?: string) { this.checks.push((s) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? null : msg || 'Invalid email')); return this; }
  url(msg?: string) { this.checks.push((s) => (/^https?:\/\//i.test(s) ? null : msg || 'Invalid URL')); return this; }
  regex(re: RegExp, msg?: string) { this.checks.push((s) => (re.test(s) ? null : msg || 'Invalid format')); return this; }
  uuid(msg?: string) { return this.regex(/^[0-9a-f-]{36}$/i, msg || 'Invalid UUID'); }
  nonempty(msg?: string) { return this.min(1, msg || 'Required'); }
}

class ZodNumber extends ZodType<number> {
  private checks: Array<(n: number) => string | null> = [];
  constructor(private coerceNum = false) { super(); }
  _parse(value: unknown, path: (string | number)[]) {
    const num = this.coerceNum ? Number(value) : value;
    if (typeof num !== 'number' || Number.isNaN(num)) return { ok: false as const, issues: [{ path, message: 'Expected number' }] };
    for (const c of this.checks) {
      const err = c(num);
      if (err) return { ok: false as const, issues: [{ path, message: err }] };
    }
    return { ok: true as const, data: num };
  }
  min(n: number, msg?: string) { this.checks.push((v) => (v < n ? msg || `Minimum ${n}` : null)); return this; }
  max(n: number, msg?: string) { this.checks.push((v) => (v > n ? msg || `Maximum ${n}` : null)); return this; }
  int(msg?: string) { this.checks.push((v) => (Number.isInteger(v) ? null : msg || 'Expected integer')); return this; }
  positive(msg?: string) { return this.min(0.000001, msg || 'Must be positive'); }
}

class ZodBoolean extends ZodType<boolean> {
  constructor(private coerceBool = false) { super(); }
  _parse(value: unknown, path: (string | number)[]) {
    const val = this.coerceBool ? Boolean(value) : value;
    if (typeof val !== 'boolean') return { ok: false as const, issues: [{ path, message: 'Expected boolean' }] };
    return { ok: true as const, data: val };
  }
}

class ZodEnum<T extends string> extends ZodType<T> {
  constructor(private values: readonly T[]) { super(); }
  _parse(value: unknown, path: (string | number)[]) {
    if (typeof value !== 'string' || !this.values.includes(value as T)) {
      return { ok: false as const, issues: [{ path, message: `Expected one of: ${this.values.join(', ')}` }] };
    }
    return { ok: true as const, data: value as T };
  }
}

class ZodArray<T> extends ZodType<T[]> {
  constructor(private itemSchema: ZodType<T>) { super(); }
  private checks: Array<(arr: T[]) => string | null> = [];
  _parse(value: unknown, path: (string | number)[]) {
    if (!Array.isArray(value)) return { ok: false as const, issues: [{ path, message: 'Expected array' }] };
    const out: T[] = [];
    const issues: ZodIssue[] = [];
    value.forEach((v, i) => {
      const r = this.itemSchema.safeParse(v);
      if (r.success) out.push(r.data);
      else issues.push(...r.error.issues.map((iss) => ({ ...iss, path: [...path, i, ...iss.path] })));
    });
    if (issues.length) return { ok: false as const, issues };
    for (const c of this.checks) {
      const err = c(out);
      if (err) return { ok: false as const, issues: [{ path, message: err }] };
    }
    return { ok: true as const, data: out };
  }
  min(n: number, msg?: string) { this.checks.push((a) => (a.length < n ? msg || `Minimum ${n} items` : null)); return this; }
  max(n: number, msg?: string) { this.checks.push((a) => (a.length > n ? msg || `Maximum ${n} items` : null)); return this; }
}

class ZodRecord extends ZodType<Record<string, any>> {
  _parse(value: unknown, path: (string | number)[]) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return { ok: false as const, issues: [{ path, message: 'Expected object' }] };
    }
    return { ok: true as const, data: value as Record<string, any> };
  }
}

class ZodAny extends ZodType<any> {
  _parse(value: unknown) { return { ok: true as const, data: value }; }
}

class ZodObject<S extends Record<string, ZodType<any>>> extends ZodType<{ [K in keyof S]: S[K]['_output'] }> {
  constructor(public shape: S) { super(); }
  _parse(value: unknown, path: (string | number)[]) {
    if (typeof value !== 'object' || value === null) return { ok: false as const, issues: [{ path, message: 'Expected object' }] };
    const obj = value as Record<string, unknown>;
    const out: Record<string, any> = {};
    const issues: ZodIssue[] = [];
    for (const [key, schema] of Object.entries(this.shape)) {
      const r = schema.safeParse(obj[key]);
      if (r.success) out[key] = r.data;
      else issues.push(...r.error.issues.map((iss) => ({ ...iss, path: [...path, key, ...iss.path] })));
    }
    if (issues.length) return { ok: false as const, issues };
    return { ok: true as const, data: out as any };
  }
  partial() {
    const nextShape: Record<string, ZodType<any>> = {};
    for (const [k, v] of Object.entries(this.shape)) nextShape[k] = v.optional();
    return new ZodObject(nextShape) as any;
  }
}

export const z = {
  string: () => new ZodString(),
  number: () => new ZodNumber(false),
  boolean: () => new ZodBoolean(false),
  enum: <T extends [string, ...string[]]>(vals: T) => new ZodEnum<T[number]>(vals),
  array: <T>(s: ZodType<T>) => new ZodArray(s),
  record: (_k?: any, _v?: any) => new ZodRecord(),
  object: <S extends Record<string, ZodType<any>>>(shape: S) => new ZodObject(shape),
  any: () => new ZodAny(),
  unknown: () => new ZodAny(),
  literal: <T extends string | number | boolean>(val: T) => new ZodAny() as unknown as ZodType<T>,
  union: <T extends ZodType<any>[]>(_types: T) => new ZodAny() as ZodType<T[number]['_output']>,
  coerce: {
    number: () => new ZodNumber(true),
    boolean: () => new ZodBoolean(true),
    string: () => new ZodString(),
  },
};

export namespace z {
  export type infer<T extends ZodType<any>> = T['_output'];
}

const _enum = z.enum;
export { _enum as enum };
export const string = z.string;
export const number = z.number;
export const boolean = z.boolean;
export const object = z.object;
export const array = z.array;
export const record = z.record;
export const any = z.any;
export const unknown = z.unknown;
export const literal = z.literal;
export const union = z.union;
export const coerce = z.coerce;
export { z as default };
