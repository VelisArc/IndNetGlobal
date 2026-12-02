/**
 * A tiny, deterministic expression language used by workflow `script` steps.
 *
 * The evaluator never calls `eval`, `new Function` or the `vm` module: the
 * script is tokenised and parsed into an AST that only understands a
 * whitelisted set of operators and functions. Everything that is not on the
 * whitelist is a parse/runtime error, so a workflow author can never reach
 * the host process.
 *
 * Grammar (lowest to highest precedence):
 *
 *   expression  := ternary
 *   ternary     := logical_or ( '?' expression ':' expression )?
 *   logical_or  := logical_and ( '||' logical_and )*
 *   logical_and := equality ( '&&' equality )*
 *   equality    := comparison ( ('==' | '!=') comparison )*
 *   comparison  := additive ( ('<' | '>' | '<=' | '>=') additive )*
 *   additive    := multiplicative ( ('+' | '-') multiplicative )*
 *   multiplicative := unary ( ('*' | '/' | '%') unary )*
 *   unary       := ('!' | '-') unary | primary
 *   primary     := number | string | true | false | null
 *                | path | function '(' args ')' | '(' expression ')'
 *   path        := identifier ( '.' identifier | '[' expression ']' )*
 */

export class ScriptEvaluationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScriptEvaluationError';
  }
}

type TokenType = 'number' | 'string' | 'ident' | 'op' | 'eof';

interface Token {
  type: TokenType;
  value: string;
  raw: string;
  pos: number;
}

const OPERATORS = [
  '&&',
  '||',
  '==',
  '!=',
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
  '?',
  ':',
  '(',
  ')',
  '[',
  ']',
  ',',
  '.',
];

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < source.length) {
    const ch = source[i];

    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      let raw = '';
      while (i < source.length && /[0-9.]/.test(source[i])) {
        raw += source[i];
        i += 1;
      }
      if (!/^\d+(\.\d+)?$/.test(raw)) {
        throw new ScriptEvaluationError(`Invalid number literal "${raw}"`);
      }
      tokens.push({ type: 'number', value: raw, raw, pos: i });
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      let raw = '';
      i += 1;
      while (i < source.length && source[i] !== quote) {
        if (source[i] === '\\' && i + 1 < source.length) {
          const escaped = source[i + 1];
          raw +=
            escaped === 'n'
              ? '\n'
              : escaped === 't'
                ? '\t'
                : escaped === 'r'
                  ? '\r'
                  : escaped;
          i += 2;
          continue;
        }
        raw += source[i];
        i += 1;
      }
      if (i >= source.length) {
        throw new ScriptEvaluationError('Unterminated string literal');
      }
      i += 1;
      tokens.push({ type: 'string', value: raw, raw, pos: i });
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      let raw = '';
      while (i < source.length && /[A-Za-z0-9_]/.test(source[i])) {
        raw += source[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: raw, raw, pos: i });
      continue;
    }

    const operator = OPERATORS.find((op) => source.startsWith(op, i));
    if (operator) {
      i += operator.length;
      tokens.push({ type: 'op', value: operator, raw: operator, pos: i });
      continue;
    }

    throw new ScriptEvaluationError(
      `Unexpected character "${ch}" at position ${i}`,
    );
  }

  tokens.push({ type: 'eof', value: '', raw: '', pos: source.length });
  return tokens;
}

type Node =
  | { kind: 'literal'; value: unknown }
  | { kind: 'path'; segments: Array<{ key: string } | { index: Node }> }
  | { kind: 'unary'; operator: string; operand: Node }
  | { kind: 'binary'; operator: string; left: Node; right: Node }
  | { kind: 'logical'; operator: string; left: Node; right: Node }
  | { kind: 'conditional'; test: Node; whenTrue: Node; whenFalse: Node }
  | { kind: 'call'; name: string; args: Node[] };

class Parser {
  private index = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): Node {
    const node = this.parseExpression();
    const token = this.peek();
    if (token.type !== 'eof') {
      throw new ScriptEvaluationError(
        `Unexpected token "${token.raw}" at position ${token.pos}`,
      );
    }
    return node;
  }

  private peek(): Token {
    return this.tokens[this.index];
  }

  private next(): Token {
    const token = this.tokens[this.index];
    this.index += 1;
    return token;
  }

  private matchOp(...operators: string[]): Token | null {
    const token = this.peek();
    if (token.type === 'op' && operators.includes(token.value)) {
      this.index += 1;
      return token;
    }
    return null;
  }

  private expectOp(operator: string): void {
    const token = this.matchOp(operator);
    if (!token) {
      throw new ScriptEvaluationError(
        `Expected "${operator}" at position ${this.peek().pos}`,
      );
    }
  }

  private parseExpression(): Node {
    return this.parseConditional();
  }

  private parseConditional(): Node {
    const test = this.parseLogicalOr();
    if (this.matchOp('?')) {
      const whenTrue = this.parseExpression();
      this.expectOp(':');
      const whenFalse = this.parseExpression();
      return { kind: 'conditional', test, whenTrue, whenFalse };
    }
    return test;
  }

  private parseLogicalOr(): Node {
    let left = this.parseLogicalAnd();
    for (;;) {
      if (!this.matchOp('||')) return left;
      left = { kind: 'logical', operator: '||', left, right: this.parseLogicalAnd() };
    }
  }

  private parseLogicalAnd(): Node {
    let left = this.parseEquality();
    for (;;) {
      if (!this.matchOp('&&')) return left;
      left = { kind: 'logical', operator: '&&', left, right: this.parseEquality() };
    }
  }

  private parseEquality(): Node {
    let left = this.parseComparison();
    for (;;) {
      const operator = this.matchOp('==', '!=');
      if (!operator) return left;
      left = {
        kind: 'binary',
        operator: operator.value,
        left,
        right: this.parseComparison(),
      };
    }
  }

  private parseComparison(): Node {
    let left = this.parseAdditive();
    for (;;) {
      const operator = this.matchOp('<', '>', '<=', '>=');
      if (!operator) return left;
      left = {
        kind: 'binary',
        operator: operator.value,
        left,
        right: this.parseAdditive(),
      };
    }
  }

  private parseAdditive(): Node {
    let left = this.parseMultiplicative();
    for (;;) {
      const operator = this.matchOp('+', '-');
      if (!operator) return left;
      left = {
        kind: 'binary',
        operator: operator.value,
        left,
        right: this.parseMultiplicative(),
      };
    }
  }

  private parseMultiplicative(): Node {
    let left = this.parseUnary();
    for (;;) {
      const operator = this.matchOp('*', '/', '%');
      if (!operator) return left;
      left = {
        kind: 'binary',
        operator: operator.value,
        left,
        right: this.parseUnary(),
      };
    }
  }

  private parseUnary(): Node {
    const operator = this.matchOp('!', '-');
    if (operator) {
      return { kind: 'unary', operator: operator.value, operand: this.parseUnary() };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): Node {
    const token = this.peek();

    if (token.type === 'number') {
      this.next();
      return { kind: 'literal', value: Number(token.value) };
    }

    if (token.type === 'string') {
      this.next();
      return { kind: 'literal', value: token.value };
    }

    if (token.type === 'ident') {
      this.next();
      if (token.value === 'true') return { kind: 'literal', value: true };
      if (token.value === 'false') return { kind: 'literal', value: false };
      if (token.value === 'null') return { kind: 'literal', value: null };

      if (this.matchOp('(')) {
        const args: Node[] = [];
        if (!this.matchOp(')')) {
          for (;;) {
            args.push(this.parseExpression());
            if (this.matchOp(',')) continue;
            this.expectOp(')');
            break;
          }
        }
        return { kind: 'call', name: token.value, args };
      }

      const segments: Array<{ key: string } | { index: Node }> = [];
      for (;;) {
        if (this.matchOp('.')) {
          const key = this.next();
          if (key.type !== 'ident') {
            throw new ScriptEvaluationError(
              `Expected a property name at position ${key.pos}`,
            );
          }
          segments.push({ key: key.value });
          continue;
        }
        if (this.matchOp('[')) {
          const index = this.parseExpression();
          this.expectOp(']');
          segments.push({ index });
          continue;
        }
        break;
      }
      return { kind: 'path', segments: [{ key: token.value }, ...segments] };
    }

    if (token.type === 'op' && token.value === '(') {
      this.next();
      const node = this.parseExpression();
      this.expectOp(')');
      return node;
    }

    throw new ScriptEvaluationError(
      `Unexpected token "${token.raw || 'end of input'}" at position ${token.pos}`,
    );
  }
}

type Scope = Record<string, any>;

function resolvePath(scope: Scope, segments: Array<{ key: string } | { index: Node }>): unknown {
  let current: any = scope;
  for (const segment of segments) {
    if (current === null || current === undefined) return undefined;
    if ('key' in segment) {
      current = current[segment.key];
    } else {
      const index = evaluate(segment.index, scope);
      const numericIndex =
        typeof index === 'number' ? index : Number(index);
      if (!Number.isFinite(numericIndex)) return undefined;
      current = Array.isArray(current)
        ? current[numericIndex]
        : current[String(numericIndex)];
    }
  }
  return current;
}

function toNumber(value: unknown, what: string): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new ScriptEvaluationError(`${what} is not a finite number`);
    }
    return value;
  }
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  throw new ScriptEvaluationError(`${what} is not a number`);
}

function toStringValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value);
}

function truthy(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return value.length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/** The only functions a workflow script may call. */
const FUNCTIONS: Record<
  string,
  (args: unknown[], scope: Scope) => unknown
> = {
  abs: (args) => Math.abs(toNumber(args[0], 'abs()')),
  ceil: (args) => Math.ceil(toNumber(args[0], 'ceil()')),
  floor: (args) => Math.floor(toNumber(args[0], 'floor()')),
  round: (args) => {
    const value = toNumber(args[0], 'round()');
    const digits =
      args.length > 1 ? Math.trunc(toNumber(args[1], 'round()')) : 0;
    const factor = 10 ** Math.max(0, Math.min(10, digits));
    return Math.round(value * factor) / factor;
  },
  min: (args) =>
    args.length === 0
      ? 0
      : Math.min(...args.map((value) => toNumber(value, 'min()'))),
  max: (args) =>
    args.length === 0
      ? 0
      : Math.max(...args.map((value) => toNumber(value, 'max()'))),
  sum: (args) => {
    const list = Array.isArray(args[0]) ? args[0] : args;
    return list.reduce(
      (total, value) => total + toNumber(value, 'sum()'),
      0,
    );
  },
  len: (args) => {
    const value = args[0];
    if (typeof value === 'string' || Array.isArray(value)) return value.length;
    if (value && typeof value === 'object') return Object.keys(value).length;
    return 0;
  },
  upper: (args) => toStringValue(args[0]).toUpperCase(),
  lower: (args) => toStringValue(args[0]).toLowerCase(),
  trim: (args) => toStringValue(args[0]).trim(),
  concat: (args) => args.map((value) => toStringValue(value)).join(''),
  contains: (args) => {
    const haystack = args[0];
    const needle = args[1];
    if (typeof haystack === 'string') return haystack.includes(toStringValue(needle));
    if (Array.isArray(haystack)) {
      return haystack.some((item) => item === needle);
    }
    return false;
  },
  startsWith: (args) =>
    toStringValue(args[0]).startsWith(toStringValue(args[1])),
  endsWith: (args) => toStringValue(args[0]).endsWith(toStringValue(args[1])),
  if: (args) => (truthy(args[0]) ? args[1] : args[2]),
  coalesce: (args) =>
    args.find((value) => value !== null && value !== undefined) ?? null,
  number: (args) => toNumber(args[0], 'number()'),
  string: (args) => toStringValue(args[0]),
  boolean: (args) => truthy(args[0]),
};

function evaluate(node: Node, scope: Scope): unknown {
  switch (node.kind) {
    case 'literal':
      return node.value;
    case 'path':
      return resolvePath(scope, node.segments);
    case 'unary': {
      const value = evaluate(node.operand, scope);
      if (node.operator === '!') return !truthy(value);
      return -toNumber(value, 'unary "-"');
    }
    case 'logical': {
      const left = evaluate(node.left, scope);
      if (node.operator === '&&') {
        return truthy(left) ? truthy(evaluate(node.right, scope)) : false;
      }
      return truthy(left) ? true : truthy(evaluate(node.right, scope));
    }
    case 'conditional':
      return truthy(evaluate(node.test, scope))
        ? evaluate(node.whenTrue, scope)
        : evaluate(node.whenFalse, scope);
    case 'call': {
      const handler = FUNCTIONS[node.name];
      if (!handler) {
        throw new ScriptEvaluationError(
          `Unknown function "${node.name}". Allowed: ${Object.keys(FUNCTIONS).sort().join(', ')}`,
        );
      }
      const args = node.args.map((arg) => evaluate(arg, scope));
      return handler(args, scope);
    }
    case 'binary': {
      const left = evaluate(node.left, scope);
      const right = evaluate(node.right, scope);
      switch (node.operator) {
        case '+':
          return toNumber(left, 'left operand of "+"') + toNumber(right, 'right operand of "+"');
        case '-':
          return toNumber(left, 'left operand of "-"') - toNumber(right, 'right operand of "-"');
        case '*':
          return toNumber(left, 'left operand of "*"') * toNumber(right, 'right operand of "*"');
        case '/': {
          const divisor = toNumber(right, 'right operand of "/"');
          if (divisor === 0) {
            throw new ScriptEvaluationError('Division by zero');
          }
          return toNumber(left, 'left operand of "/"') / divisor;
        }
        case '%': {
          const divisor = toNumber(right, 'right operand of "%"');
          if (divisor === 0) {
            throw new ScriptEvaluationError('Modulo by zero');
          }
          return toNumber(left, 'left operand of "%"') % divisor;
        }
        case '==':
          return left === right;
        case '!=':
          return left !== right;
        case '<':
          return toNumber(left, 'left operand of "<"') < toNumber(right, 'right operand of "<"');
        case '>':
          return toNumber(left, 'left operand of ">"') > toNumber(right, 'right operand of ">"');
        case '<=':
          return toNumber(left, 'left operand of "<="') <= toNumber(right, 'right operand of "<="');
        case '>=':
          return toNumber(left, 'left operand of ">="') >= toNumber(right, 'right operand of ">="');
        default:
          throw new ScriptEvaluationError(`Unsupported operator "${node.operator}"`);
      }
    }
    default:
      throw new ScriptEvaluationError('Unsupported expression');
  }
}

export interface ScriptResult {
  /** Value of the main `expression` (or `null` when only outputs are used). */
  result: unknown;
  /** Named values produced by the script. */
  outputs: Record<string, unknown>;
  /** Names of the expressions that were evaluated. */
  evaluated: string[];
}

const MAX_EXPRESSIONS = 50;
const MAX_EXPRESSION_LENGTH = 2000;

/**
 * Evaluates a workflow script definition.
 *
 * Accepted shape:
 * ```json
 * {
 *   "expression": "round(amount * (1 - discount), 2)",
 *   "input": { "amount": 100, "discount": 0.1 },
 *   "outputs": { "total": "amount * (1 - discount)" }
 * }
 * ```
 *
 * `expression` is optional when `outputs` is supplied. Unknown keys are
 * ignored, the scope is read-only and every produced value is JSON safe.
 */
export function evaluateScript(
  script: unknown,
  scope: Scope,
): ScriptResult {
  if (!script || typeof script !== 'object' || Array.isArray(script)) {
    throw new ScriptEvaluationError('script must be an object');
  }

  const definition = script as Record<string, any>;
  const input =
    definition.input && typeof definition.input === 'object' && !Array.isArray(definition.input)
      ? definition.input
      : {};

  const effectiveScope: Scope = { ...scope, ...input };
  const outputs: Record<string, unknown> = {};
  const evaluated: string[] = [];

  const expression = definition.expression;
  if (expression !== undefined && expression !== null) {
    if (typeof expression !== 'string') {
      throw new ScriptEvaluationError('expression must be a string');
    }
    outputs.result = evaluateExpression(expression, effectiveScope);
    evaluated.push('expression');
  }

  const namedOutputs = definition.outputs;
  if (namedOutputs !== undefined && namedOutputs !== null) {
    if (
      typeof namedOutputs !== 'object' ||
      Array.isArray(namedOutputs) ||
      namedOutputs === null
    ) {
      throw new ScriptEvaluationError('outputs must be an object');
    }
    const entries = Object.entries(namedOutputs as Record<string, unknown>);
    if (entries.length > MAX_EXPRESSIONS) {
      throw new ScriptEvaluationError(
        `outputs may contain at most ${MAX_EXPRESSIONS} expressions`,
      );
    }
    for (const [name, value] of entries) {
      if (typeof value !== 'string') {
        throw new ScriptEvaluationError(`outputs.${name} must be a string`);
      }
      outputs[name] = evaluateExpression(value, effectiveScope);
      evaluated.push(name);
    }
  }

  if (evaluated.length === 0) {
    throw new ScriptEvaluationError(
      'script must define an "expression" or a non-empty "outputs" map',
    );
  }

  const result =
    outputs.result !== undefined ? outputs.result : (outputs as Record<string, unknown>);

  return { result, outputs, evaluated };
}

/** Parses and evaluates a single expression against the given scope. */
export function evaluateExpression(expression: string, scope: Scope): unknown {
  if (typeof expression !== 'string' || expression.trim() === '') {
    throw new ScriptEvaluationError('expression must be a non-empty string');
  }
  if (expression.length > MAX_EXPRESSION_LENGTH) {
    throw new ScriptEvaluationError(
      `expression may not exceed ${MAX_EXPRESSION_LENGTH} characters`,
    );
  }
  const parser = new Parser(tokenize(expression));
  return evaluate(parser.parse(), scope);
}
