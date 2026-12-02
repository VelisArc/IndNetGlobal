/**
 * Deterministic expression evaluator for the BI engine.
 *
 * Dashboard widgets, dataset transformations and custom functions all store
 * small expressions in the database. Those expressions used to be evaluated
 * with `new Function`, which turned every stored dashboard definition into
 * arbitrary code execution inside the API process.
 *
 * This module implements a real parser instead: a tokenizer plus a recursive
 * descent parser for a small, side-effect free expression language. It can
 * only read values from the supplied scope, so an expression can never reach
 * the file system, the network or the host runtime.
 *
 * Grammar (lowest precedence first):
 *
 *   expression  := ternary
 *   ternary     := logicalOr ('?' expression ':' expression)?
 *   logicalOr   := logicalAnd ('||' logicalAnd)*
 *   logicalAnd  := equality ('&&' equality)*
 *   equality    := comparison (('==' | '!=' | '<>') comparison)*
 *   comparison  := additive (('<' | '<=' | '>' | '>=') additive)*
 *   additive    := multiplicative (('+' | '-') multiplicative)*
 *   multiplicative := unary (('*' | '/' | '%') unary)*
 *   unary       := ('!' | '-') unary | postfix
 *   postfix     := primary ( '(' args ')' | '[' expression ']' | '.' identifier )*
 *   primary     := number | string | 'true' | 'false' | 'null'
 *                | identifier | '(' expression ')' | '[' list ']'
 */

/** Values an expression can read. Field names are resolved case sensitively. */
export type ExpressionScope = Record<string, any>;

export class ExpressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExpressionError';
  }
}

type TokenType =
  | 'number'
  | 'string'
  | 'identifier'
  | 'operator'
  | 'punctuation'
  | 'eof';

interface Token {
  type: TokenType;
  value: string;
  position: number;
}

const OPERATORS = [
  '&&',
  '||',
  '==',
  '!=',
  '<>',
  '<=',
  '>=',
  '<',
  '>',
  '+',
  '-',
  '*',
  '/',
  '%',
  '!',
];

const PUNCTUATION = ['(', ')', '[', ']', ',', '.', '?', ':'];

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < input.length) {
    const char = input[index];

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (char === '"' || char === "'") {
      const quote = char;
      let value = '';
      index += 1;
      while (index < input.length && input[index] !== quote) {
        if (input[index] === '\\' && index + 1 < input.length) {
          const escaped = input[index + 1];
          value +=
            escaped === 'n'
              ? '\n'
              : escaped === 't'
                ? '\t'
                : escaped === 'r'
                  ? '\r'
                  : escaped;
          index += 2;
          continue;
        }
        value += input[index];
        index += 1;
      }
      if (index >= input.length) {
        throw new ExpressionError('Unterminated string literal in expression');
      }
      index += 1;
      tokens.push({ type: 'string', value, position: index });
      continue;
    }

    if (/[0-9]/.test(char) || (char === '.' && /[0-9]/.test(input[index + 1] || ''))) {
      const start = index;
      while (index < input.length && /[0-9._]/.test(input[index])) {
        index += 1;
      }
      if (index < input.length && /[eE]/.test(input[index])) {
        index += 1;
        if (input[index] === '+' || input[index] === '-') index += 1;
        while (index < input.length && /[0-9]/.test(input[index])) index += 1;
      }
      const raw = input.slice(start, index).replace(/_/g, '');
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) {
        throw new ExpressionError(`Invalid number literal "${raw}"`);
      }
      tokens.push({ type: 'number', value: String(parsed), position: start });
      continue;
    }

    if (/[A-Za-z_$]/.test(char)) {
      const start = index;
      while (index < input.length && /[A-Za-z0-9_$]/.test(input[index])) {
        index += 1;
      }
      tokens.push({
        type: 'identifier',
        value: input.slice(start, index),
        position: start,
      });
      continue;
    }

    const operator = OPERATORS.find((candidate) =>
      input.startsWith(candidate, index),
    );
    if (operator) {
      tokens.push({ type: 'operator', value: operator, position: index });
      index += operator.length;
      continue;
    }

    if (PUNCTUATION.includes(char)) {
      tokens.push({ type: 'punctuation', value: char, position: index });
      index += 1;
      continue;
    }

    throw new ExpressionError(
      `Unexpected character "${char}" at position ${index} in expression`,
    );
  }

  tokens.push({ type: 'eof', value: '', position: index });
  return tokens;
}

function toNumber(value: any): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value === null || value === undefined || value === '') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function toText(value: any): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof Date) return value.toISOString();
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function isTruthy(value: any): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) && value !== 0;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function compare(left: any, right: any): number {
  if (typeof left === 'number' || typeof right === 'number') {
    const a = toNumber(left);
    const b = toNumber(right);
    if (Number.isNaN(a) || Number.isNaN(b)) return Number.NaN;
    return a === b ? 0 : a < b ? -1 : 1;
  }
  if (left instanceof Date || right instanceof Date) {
    const a = new Date(left as any).getTime();
    const b = new Date(right as any).getTime();
    return a === b ? 0 : a < b ? -1 : 1;
  }
  const a = toText(left);
  const b = toText(right);
  return a === b ? 0 : a < b ? -1 : 1;
}

const FUNCTIONS: Record<string, (...args: any[]) => any> = {
  abs: (value: any) => Math.abs(toNumber(value)),
  ceil: (value: any) => Math.ceil(toNumber(value)),
  floor: (value: any) => Math.floor(toNumber(value)),
  round: (value: any, digits?: any) => {
    const factor = 10 ** Math.max(0, Math.trunc(toNumber(digits ?? 0)));
    return Math.round(toNumber(value) * factor) / factor;
  },
  trunc: (value: any) => Math.trunc(toNumber(value)),
  sign: (value: any) => Math.sign(toNumber(value)),
  sqrt: (value: any) => Math.sqrt(Math.max(0, toNumber(value))),
  pow: (base: any, exponent: any) => toNumber(base) ** toNumber(exponent),
  exp: (value: any) => Math.exp(toNumber(value)),
  log: (value: any) => Math.log(toNumber(value)),
  min: (...args: any[]) => Math.min(...args.map(toNumber)),
  max: (...args: any[]) => Math.max(...args.map(toNumber)),
  sum: (...args: any[]) => args.map(toNumber).reduce((a, b) => a + b, 0),
  avg: (...args: any[]) => {
    const numbers = args.map(toNumber).filter((n) => Number.isFinite(n));
    return numbers.length
      ? numbers.reduce((a, b) => a + b, 0) / numbers.length
      : 0;
  },
  mean: (...args: any[]) => FUNCTIONS.avg(...args),
  count: (...args: any[]) => args.length,
  upper: (value: any) => toText(value).toUpperCase(),
  lower: (value: any) => toText(value).toLowerCase(),
  trim: (value: any) => toText(value).trim(),
  len: (value: any) =>
    Array.isArray(value) ? value.length : toText(value).length,
  length: (value: any) =>
    Array.isArray(value) ? value.length : toText(value).length,
  concat: (...args: any[]) => args.map(toText).join(''),
  coalesce: (...args: any[]) =>
    args.find((value) => value !== null && value !== undefined && value !== ''),
  if: (condition: any, whenTrue: any, whenFalse: any = null) =>
    isTruthy(condition) ? whenTrue : whenFalse,
  isnull: (value: any) => value === null || value === undefined,
  number: (value: any) => toNumber(value),
  string: (value: any) => toText(value),
  boolean: (value: any) => isTruthy(value),
  startsWith: (value: any, prefix: any) =>
    toText(value).startsWith(toText(prefix)),
  endsWith: (value: any, suffix: any) => toText(value).endsWith(toText(suffix)),
  contains: (haystack: any, needle: any) =>
    Array.isArray(haystack)
      ? haystack.some((item) => compare(item, needle) === 0)
      : toText(haystack).includes(toText(needle)),
  includes: (haystack: any, needle: any) => FUNCTIONS.contains(haystack, needle),
  substring: (value: any, start: any, end?: any) => {
    const text = toText(value);
    const from = Math.max(0, Math.trunc(toNumber(start)));
    const to = end === undefined || end === null ? text.length : Math.trunc(toNumber(end));
    return text.slice(from, to);
  },
  replace: (value: any, search: any, replacement: any) =>
    toText(value).split(toText(search)).join(toText(replacement)),
  indexOf: (value: any, needle: any) => toText(value).indexOf(toText(needle)),
  toFixed: (value: any, digits: any) =>
    toNumber(value).toFixed(Math.max(0, Math.min(20, Math.trunc(toNumber(digits ?? 0))))),
};

const CONSTANTS: Record<string, any> = {
  pi: Math.PI,
  e: Math.E,
  true: true,
  false: false,
  null: null,
};

class Parser {
  private readonly tokens: Token[];
  private index = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(scope: ExpressionScope): any {
    const value = this.parseTernary(scope);
    const token = this.peek();
    if (token.type !== 'eof') {
      throw new ExpressionError(
        `Unexpected token "${token.value}" in expression`,
      );
    }
    return value;
  }

  private peek(): Token {
    return this.tokens[this.index];
  }

  private next(): Token {
    return this.tokens[this.index++];
  }

  private match(value: string): boolean {
    const token = this.peek();
    if (
      (token.type === 'operator' || token.type === 'punctuation') &&
      token.value === value
    ) {
      this.index += 1;
      return true;
    }
    return false;
  }

  private expect(value: string): Token {
    const token = this.next();
    if (token.value !== value) {
      throw new ExpressionError(
        `Expected "${value}" but found "${token.value || 'end of expression'}"`,
      );
    }
    return token;
  }

  private parseTernary(scope: ExpressionScope): any {
    const condition = this.parseLogicalOr(scope);
    if (!this.match('?')) return condition;
    const whenTrue = this.parseTernary(scope);
    this.expect(':');
    const whenFalse = this.parseTernary(scope);
    return isTruthy(condition) ? whenTrue : whenFalse;
  }

  private parseLogicalOr(scope: ExpressionScope): any {
    let left = this.parseLogicalAnd(scope);
    while (this.match('||')) {
      const right = this.parseLogicalAnd(scope);
      left = isTruthy(left) || isTruthy(right);
    }
    return left;
  }

  private parseLogicalAnd(scope: ExpressionScope): any {
    let left = this.parseEquality(scope);
    while (this.match('&&')) {
      const right = this.parseEquality(scope);
      left = isTruthy(left) && isTruthy(right);
    }
    return left;
  }

  private parseEquality(scope: ExpressionScope): any {
    let left = this.parseComparison(scope);
    while (this.peek().type === 'operator' && ['==', '!=', '<>'].includes(this.peek().value)) {
      const operator = this.next().value;
      const right = this.parseComparison(scope);
      if (operator === '==') {
        left = compare(left, right) === 0;
      } else {
        left = compare(left, right) !== 0;
      }
    }
    return left;
  }

  private parseComparison(scope: ExpressionScope): any {
    let left = this.parseAdditive(scope);
    while (
      this.peek().type === 'operator' &&
      ['<', '<=', '>', '>='].includes(this.peek().value)
    ) {
      const operator = this.next().value;
      const right = this.parseAdditive(scope);
      const result = compare(left, right);
      if (Number.isNaN(result)) {
        left = false;
      } else if (operator === '<') left = result < 0;
      else if (operator === '<=') left = result <= 0;
      else if (operator === '>') left = result > 0;
      else left = result >= 0;
    }
    return left;
  }

  private parseAdditive(scope: ExpressionScope): any {
    let left = this.parseMultiplicative(scope);
    while (this.peek().type === 'operator' && ['+', '-'].includes(this.peek().value)) {
      const operator = this.next().value;
      const right = this.parseMultiplicative(scope);
      if (operator === '+') {
        left =
          typeof left === 'string' || typeof right === 'string'
            ? toText(left) + toText(right)
            : toNumber(left) + toNumber(right);
      } else {
        left = toNumber(left) - toNumber(right);
      }
    }
    return left;
  }

  private parseMultiplicative(scope: ExpressionScope): any {
    let left = this.parseUnary(scope);
    while (
      this.peek().type === 'operator' &&
      ['*', '/', '%'].includes(this.peek().value)
    ) {
      const operator = this.next().value;
      const right = this.parseUnary(scope);
      if (operator === '*') left = toNumber(left) * toNumber(right);
      else if (operator === '/') left = toNumber(left) / toNumber(right);
      else left = toNumber(left) % toNumber(right);
    }
    return left;
  }

  private parseUnary(scope: ExpressionScope): any {
    if (this.match('!')) {
      return !isTruthy(this.parseUnary(scope));
    }
    if (this.match('-')) {
      return -toNumber(this.parseUnary(scope));
    }
    return this.parsePostfix(scope);
  }

  private parsePostfix(scope: ExpressionScope): any {
    let value = this.parsePrimary(scope);
    for (;;) {
      if (this.match('(')) {
        const args: any[] = [];
        if (!this.match(')')) {
          do {
            args.push(this.parseTernary(scope));
          } while (this.match(','));
          this.expect(')');
        }
        value = this.callFunction(value, args);
        continue;
      }
      if (this.match('[')) {
        const key = this.parseTernary(scope);
        this.expect(']');
        value = Array.isArray(value)
          ? value[Math.trunc(toNumber(key))]
          : value?.[toText(key)];
        continue;
      }
      if (this.match('.')) {
        const property = this.next();
        if (property.type !== 'identifier') {
          throw new ExpressionError('Expected a property name after "."');
        }
        value = value?.[property.value];
        continue;
      }
      return value;
    }
  }

  private callFunction(name: any, args: any[]): any {
    const key = toText(name);
    if (Object.prototype.hasOwnProperty.call(FUNCTIONS, key)) {
      return FUNCTIONS[key](...args);
    }
    throw new ExpressionError(`Unknown function "${key}"`);
  }

  private parsePrimary(scope: ExpressionScope): any {
    const token = this.next();

    if (token.type === 'number') return Number(token.value);
    if (token.type === 'string') return token.value;

    if (token.type === 'identifier') {
      const lower = token.value.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(CONSTANTS, lower)) {
        return CONSTANTS[lower];
      }
      if (Object.prototype.hasOwnProperty.call(FUNCTIONS, lower)) {
        return lower;
      }
      return resolvePath(scope, token.value);
    }

    if (token.type === 'punctuation' && token.value === '(') {
      const value = this.parseTernary(scope);
      this.expect(')');
      return value;
    }

    if (token.type === 'punctuation' && token.value === '[') {
      const items: any[] = [];
      if (!this.match(']')) {
        do {
          items.push(this.parseTernary(scope));
        } while (this.match(','));
        this.expect(']');
      }
      return items;
    }

    throw new ExpressionError(
      `Unexpected token "${token.value || 'end of expression'}" in expression`,
    );
  }
}

function resolvePath(scope: ExpressionScope, path: string): any {
  if (Object.prototype.hasOwnProperty.call(scope, path)) {
    return scope[path];
  }
  if (!path.includes('.')) return undefined;
  let current: any = scope;
  for (const segment of path.split('.')) {
    if (current === null || current === undefined) return undefined;
    current = current[segment];
  }
  return current;
}

/**
 * Evaluate an expression against a scope of row values.
 *
 * Throws {@link ExpressionError} when the expression cannot be parsed or
 * references an unknown function; unknown field names evaluate to `undefined`
 * so that `coalesce(field, 0)` style expressions keep working.
 */
export function evaluateExpression(
  expression: string,
  scope: ExpressionScope = {},
): any {
  const source = String(expression ?? '').trim();
  if (!source) return null;
  const parser = new Parser(tokenize(source));
  return parser.parse(scope || {});
}

/** Names of every function the evaluator understands. */
export function supportedExpressionFunctions(): string[] {
  return Object.keys(FUNCTIONS).sort();
}
