/**
 * Parser for the read-only graph query dialects supported by the knowledge
 * graph module.
 *
 * Two dialects are implemented:
 *
 *  - **Cypher** — a deliberately bounded subset that covers the graph shapes
 *    this platform actually stores (nodes, typed edges, optional variable
 *    length paths, predicates, projections, aggregation and ordering).
 *  - **Gremlin** — a bounded step pipeline covering traversal, filtering,
 *    projection and counting.
 *
 * The parser is deliberately strict: anything it does not understand raises a
 * {@link GraphQueryError} instead of being silently ignored. A graph query
 * that "succeeds" while quietly ignoring half of its text is far more
 * dangerous than one that is rejected.
 *
 * The grammar is fully self contained and free of side effects, so it can be
 * reused by any caller that needs to validate or explain a query.
 */

export class GraphQueryError extends Error {
  constructor(message: string, readonly code: string = 'GRAPH_QUERY_ERROR') {
    super(message);
    this.name = 'GraphQueryError';
  }
}

// ---------------------------------------------------------------------------
// Tokenizer
// ---------------------------------------------------------------------------

type TokenType = 'ident' | 'number' | 'string' | 'param' | 'op' | 'eof';

interface Token {
  type: TokenType;
  value: string;
}

const MULTI_CHAR_OPERATORS = ['->', '<-', '<=', '>=', '<>', '!='];
const SINGLE_CHAR_OPERATORS = '()[]{},.:-*<>!|+/%';

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < input.length) {
    const char = input[index];

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (char === '/' && input[index + 1] === '/') {
      while (index < input.length && input[index] !== '\n') index += 1;
      continue;
    }

    if (char === '/' && input[index + 1] === '*') {
      index += 2;
      while (index < input.length && !(input[index] === '*' && input[index + 1] === '/')) index += 1;
      index += 2;
      continue;
    }

    if (char === '"' || char === "'") {
      const quote = char;
      index += 1;
      let value = '';
      while (index < input.length && input[index] !== quote) {
        if (input[index] === '\\') {
          const next = input[index + 1];
          const escapes: Record<string, string> = {
            n: '\n',
            t: '\t',
            r: '\r',
            b: '\b',
            f: '\f',
            '0': '\0',
            '\\': '\\',
            "'": "'",
            '"': '"',
          };
          value += escapes[next] ?? next;
          index += 2;
          continue;
        }
        value += input[index];
        index += 1;
      }
      if (index >= input.length) {
        throw new GraphQueryError('Unterminated string literal in query', 'PARSE_ERROR');
      }
      index += 1;
      tokens.push({ type: 'string', value });
      continue;
    }

    if (char === '$') {
      index += 1;
      let name = '';
      while (index < input.length && /[A-Za-z0-9_]/.test(input[index])) {
        name += input[index];
        index += 1;
      }
      if (!name) {
        throw new GraphQueryError('Parameter names must not be empty', 'PARSE_ERROR');
      }
      tokens.push({ type: 'param', value: name });
      continue;
    }

    if (/[0-9]/.test(char) || (char === '.' && /[0-9]/.test(input[index + 1] ?? ''))) {
      let raw = '';
      while (index < input.length && /[0-9]/.test(input[index])) {
        raw += input[index];
        index += 1;
      }
      if (input[index] === '.' && /[0-9]/.test(input[index + 1] ?? '')) {
        raw += '.';
        index += 1;
        while (index < input.length && /[0-9]/.test(input[index])) {
          raw += input[index];
          index += 1;
        }
      }
      if (/[eE]/.test(input[index] ?? '')) {
        let exponent = input[index];
        index += 1;
        if (input[index] === '+' || input[index] === '-') {
          exponent += input[index];
          index += 1;
        }
        while (index < input.length && /[0-9]/.test(input[index])) {
          exponent += input[index];
          index += 1;
        }
        raw += exponent;
      }
      tokens.push({ type: 'number', value: raw });
      continue;
    }

    if (/[A-Za-z_]/.test(char)) {
      let value = '';
      while (index < input.length && /[A-Za-z0-9_]/.test(input[index])) {
        value += input[index];
        index += 1;
      }
      tokens.push({ type: 'ident', value });
      continue;
    }

    const two = input.slice(index, index + 2);
    if (MULTI_CHAR_OPERATORS.includes(two)) {
      tokens.push({ type: 'op', value: two });
      index += 2;
      continue;
    }

    if (SINGLE_CHAR_OPERATORS.includes(char)) {
      tokens.push({ type: 'op', value: char });
      index += 1;
      continue;
    }

    throw new GraphQueryError(`Unexpected character '${char}' at position ${index}`, 'PARSE_ERROR');
  }

  tokens.push({ type: 'eof', value: '' });
  return tokens;
}

// ---------------------------------------------------------------------------
// AST
// ---------------------------------------------------------------------------

export interface ParamRef {
  __param: string;
}

export function isParamRef(value: unknown): value is ParamRef {
  return typeof value === 'object' && value !== null && '__param' in (value as Record<string, unknown>);
}

export type Operand =
  | { kind: 'var'; name: string }
  | { kind: 'prop'; name: string; path: string[] }
  | { kind: 'literal'; value: unknown }
  | { kind: 'param'; name: string };

export type Predicate =
  | { kind: 'and'; left: Predicate; right: Predicate }
  | { kind: 'or'; left: Predicate; right: Predicate }
  | { kind: 'not'; expr: Predicate }
  | { kind: 'compare'; op: string; left: Operand; right: Operand }
  | { kind: 'text'; mode: 'contains' | 'starts' | 'ends'; operand: Operand; value: Operand }
  | { kind: 'in'; operand: Operand; values: Operand[] }
  | { kind: 'null'; operand: Operand; negated: boolean }
  | { kind: 'truthy'; operand: Operand };

export type AggregateFunction =
  | 'count'
  | 'sum'
  | 'avg'
  | 'min'
  | 'max'
  | 'collect'
  | 'countDistinct';

export type ReturnExpression = Operand | { kind: 'aggregate'; fn: AggregateFunction; operand?: Operand; distinct: boolean };

export interface ReturnItem {
  expression: ReturnExpression;
  alias: string;
}

export interface NodePattern {
  variable: string;
  label?: string;
  properties: Record<string, unknown>;
}

export interface RelationshipPattern {
  variable?: string;
  types: string[];
  direction: 'out' | 'in' | 'both';
  minHops: number;
  maxHops: number;
  properties: Record<string, unknown>;
}

export interface PathSegment {
  from: string;
  to: string;
  relationship: RelationshipPattern;
}

export interface MatchClause {
  nodes: NodePattern[];
  segments: PathSegment[];
}

export interface OrderByItem {
  expression: ReturnExpression;
  direction: 'ASC' | 'DESC';
}

export interface ParsedGraphQuery {
  matches: MatchClause[];
  where: Predicate | null;
  returns: ReturnItem[];
  distinct: boolean;
  orderBy: OrderByItem[];
  limit: number | null;
  skip: number;
}

// ---------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------

const AGGREGATE_FUNCTIONS = new Set<string>([
  'count',
  'sum',
  'avg',
  'min',
  'max',
  'collect',
  'countdistinct',
]);

class Parser {
  private position = 0;

  constructor(private readonly tokens: Token[]) {}

  // -- token helpers -------------------------------------------------------

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.position + offset, this.tokens.length - 1)];
  }

  private next(): Token {
    return this.tokens[this.position++];
  }

  private atKeyword(word: string): boolean {
    const token = this.peek();
    return token.type === 'ident' && token.value.toUpperCase() === word;
  }

  private eatKeyword(word: string): boolean {
    if (this.atKeyword(word)) {
      this.position += 1;
      return true;
    }
    return false;
  }

  private expectKeyword(word: string): void {
    if (!this.eatKeyword(word)) {
      throw new GraphQueryError(
        `Expected ${word} but found '${this.peek().value || 'end of query'}'`,
        'PARSE_ERROR',
      );
    }
  }

  private atOperator(operator: string): boolean {
    const token = this.peek();
    return token.type === 'op' && token.value === operator;
  }

  private eatOperator(operator: string): boolean {
    if (this.atOperator(operator)) {
      this.position += 1;
      return true;
    }
    return false;
  }

  private expectOperator(operator: string): void {
    if (!this.eatOperator(operator)) {
      throw new GraphQueryError(
        `Expected '${operator}' but found '${this.peek().value || 'end of query'}'`,
        'PARSE_ERROR',
      );
    }
  }

  private expectIdentifier(): string {
    const token = this.peek();
    if (token.type !== 'ident') {
      throw new GraphQueryError(
        `Expected an identifier but found '${token.value || 'end of query'}'`,
        'PARSE_ERROR',
      );
    }
    this.position += 1;
    return token.value;
  }

  // -- entry point ---------------------------------------------------------

  parse(): ParsedGraphQuery {
    const matches: MatchClause[] = [];
    let where: Predicate | null = null;
    let returns: ReturnItem[] = [];
    let distinct = false;
    const orderBy: OrderByItem[] = [];
    let limit: number | null = null;
    let skip = 0;
    let sawReturn = false;

    while (this.peek().type !== 'eof') {
      if (this.eatKeyword('MATCH')) {
        if (sawReturn) {
          throw new GraphQueryError('MATCH must appear before RETURN', 'PARSE_ERROR');
        }
        matches.push(this.parseMatchClause());
        continue;
      }

      if (this.eatKeyword('WHERE')) {
        if (sawReturn) {
          throw new GraphQueryError('WHERE must appear before RETURN', 'PARSE_ERROR');
        }
        where = this.parsePredicate();
        continue;
      }

      if (this.eatKeyword('RETURN')) {
        if (sawReturn) {
          throw new GraphQueryError('Only one RETURN clause is supported', 'PARSE_ERROR');
        }
        distinct = this.eatKeyword('DISTINCT');
        returns = this.parseReturnItems();
        sawReturn = true;
        continue;
      }

      if (this.eatKeyword('ORDER')) {
        this.expectKeyword('BY');
        orderBy.push(...this.parseOrderByItems());
        continue;
      }

      if (this.eatKeyword('SKIP')) {
        skip = this.parseNonNegativeInteger('SKIP');
        continue;
      }

      if (this.eatKeyword('LIMIT')) {
        limit = this.parseNonNegativeInteger('LIMIT');
        continue;
      }

      throw new GraphQueryError(
        `Unsupported clause '${this.peek().value || 'end of query'}'. Supported clauses are MATCH, WHERE, RETURN, ORDER BY, SKIP and LIMIT.`,
        'UNSUPPORTED',
      );
    }

    if (!matches.length) {
      throw new GraphQueryError('A graph query must contain at least one MATCH clause', 'PARSE_ERROR');
    }

    if (!returns.length) {
      throw new GraphQueryError('A graph query must contain a RETURN clause', 'PARSE_ERROR');
    }

    return { matches, where, returns, distinct, orderBy, limit, skip };
  }

  private parseNonNegativeInteger(clause: string): number {
    const token = this.peek();
    if (token.type !== 'number') {
      throw new GraphQueryError(`${clause} expects an integer but found '${token.value}'`, 'PARSE_ERROR');
    }
    this.position += 1;
    const value = Number(token.value);
    if (!Number.isFinite(value) || value < 0) {
      throw new GraphQueryError(`${clause} expects a non-negative integer`, 'PARSE_ERROR');
    }
    return value;
  }

  // -- MATCH ---------------------------------------------------------------

  private parseMatchClause(): MatchClause {
    const nodes: NodePattern[] = [];
    const segments: PathSegment[] = [];

    do {
      const first = this.parseNodePattern();
      nodes.push(first);

      if (this.atOperator('-') || this.atOperator('<-')) {
        const relationship = this.parseRelationshipPattern();
        const second = this.parseNodePattern();
        nodes.push(second);
        segments.push({ from: first.variable, to: second.variable, relationship });
      }
    } while (this.eatOperator(','));

    return { nodes, segments };
  }

  private parseNodePattern(): NodePattern {
    this.expectOperator('(');
    const variable = this.expectIdentifier();
    let label: string | undefined;
    if (this.eatOperator(':')) {
      label = this.expectIdentifier();
    }
    const properties = this.atOperator('{') ? this.parsePropertyMap() : {};
    this.expectOperator(')');
    return { variable, label, properties };
  }

  private parseRelationshipPattern(): RelationshipPattern {
    let sawIncomingArrow = false;
    if (this.eatOperator('<-')) {
      sawIncomingArrow = true;
    } else {
      this.expectOperator('-');
    }

    let variable: string | undefined;
    const types: string[] = [];
    let minHops = 1;
    let maxHops = 1;
    let properties: Record<string, unknown> = {};

    if (this.eatOperator('[')) {
      if (!this.atOperator(']')) {
        if (this.peek().type === 'ident' && !this.atOperator(':')) {
          variable = this.expectIdentifier();
        }
        if (this.eatOperator(':')) {
          types.push(this.expectIdentifier());
          while (this.eatOperator('|')) {
            this.eatOperator(':');
            types.push(this.expectIdentifier());
          }
        }
        if (this.eatOperator('*')) {
          minHops = 1;
          maxHops = 8;
          if (this.peek().type === 'number') {
            minHops = Number(this.next().value);
            maxHops = minHops;
          }
          if (this.eatOperator('..')) {
            if (this.peek().type === 'number') {
              maxHops = Number(this.next().value);
            } else {
              maxHops = 8;
            }
          }
          if (maxHops < minHops) {
            throw new GraphQueryError('Variable length path upper bound is below its lower bound', 'PARSE_ERROR');
          }
        }
        if (this.atOperator('{')) {
          properties = this.parsePropertyMap();
        }
      }
      this.expectOperator(']');
    }

    let direction: RelationshipPattern['direction'];
    if (this.eatOperator('->')) {
      direction = sawIncomingArrow ? 'in' : 'out';
    } else if (this.eatOperator('-')) {
      direction = sawIncomingArrow ? 'in' : 'both';
    } else {
      throw new GraphQueryError(
        `Expected '->' or '-' to close a relationship pattern but found '${this.peek().value || 'end of query'}'`,
        'PARSE_ERROR',
      );
    }

    return { variable, types, direction, minHops, maxHops, properties };
  }

  private parsePropertyMap(): Record<string, unknown> {
    this.expectOperator('{');
    const properties: Record<string, unknown> = {};
    if (!this.atOperator('}')) {
      do {
        const key = this.expectIdentifier();
        this.expectOperator(':');
        properties[key] = this.parseLiteralValue();
      } while (this.eatOperator(','));
    }
    this.expectOperator('}');
    return properties;
  }

  private parseLiteralValue(): unknown {
    const token = this.peek();
    if (token.type === 'string') {
      this.position += 1;
      return token.value;
    }
    if (token.type === 'number') {
      this.position += 1;
      return Number(token.value);
    }
    if (token.type === 'param') {
      this.position += 1;
      return { __param: token.value } satisfies ParamRef;
    }
    if (token.type === 'ident') {
      const upper = token.value.toUpperCase();
      if (upper === 'TRUE') {
        this.position += 1;
        return true;
      }
      if (upper === 'FALSE') {
        this.position += 1;
        return false;
      }
      if (upper === 'NULL') {
        this.position += 1;
        return null;
      }
    }
    throw new GraphQueryError(`Unsupported literal '${token.value}'`, 'PARSE_ERROR');
  }

  // -- WHERE ---------------------------------------------------------------

  private parsePredicate(): Predicate {
    return this.parseOrPredicate();
  }

  private parseOrPredicate(): Predicate {
    let left = this.parseAndPredicate();
    while (this.eatKeyword('OR')) {
      const right = this.parseAndPredicate();
      left = { kind: 'or', left, right };
    }
    return left;
  }

  private parseAndPredicate(): Predicate {
    let left = this.parseNotPredicate();
    while (this.eatKeyword('AND')) {
      const right = this.parseNotPredicate();
      left = { kind: 'and', left, right };
    }
    return left;
  }

  private parseNotPredicate(): Predicate {
    if (this.eatKeyword('NOT')) {
      return { kind: 'not', expr: this.parseNotPredicate() };
    }
    return this.parseComparisonPredicate();
  }

  private parseComparisonPredicate(): Predicate {
    if (this.atOperator('(')) {
      this.position += 1;
      const inner = this.parsePredicate();
      this.expectOperator(')');
      return inner;
    }

    const left = this.parseOperand();

    if (this.eatKeyword('IS')) {
      const negated = this.eatKeyword('NOT');
      this.expectKeyword('NULL');
      return { kind: 'null', operand: left, negated };
    }

    if (this.eatKeyword('CONTAINS')) {
      return { kind: 'text', mode: 'contains', operand: left, value: this.parseOperand() };
    }

    if (this.eatKeyword('STARTS')) {
      this.expectKeyword('WITH');
      return { kind: 'text', mode: 'starts', operand: left, value: this.parseOperand() };
    }

    if (this.eatKeyword('ENDS')) {
      this.expectKeyword('WITH');
      return { kind: 'text', mode: 'ends', operand: left, value: this.parseOperand() };
    }

    if (this.eatKeyword('IN')) {
      const values = this.parseOperandList();
      return { kind: 'in', operand: left, values };
    }

    const token = this.peek();
    if (token.type === 'op' && ['=', '<>', '!=', '<', '<=', '>', '>='].includes(token.value)) {
      this.position += 1;
      const right = this.parseOperand();
      return { kind: 'compare', op: token.value, left, right };
    }

    return { kind: 'truthy', operand: left };
  }

  private parseOperandList(): Operand[] {
    this.expectOperator('[');
    const values: Operand[] = [];
    if (!this.atOperator(']')) {
      do {
        values.push(this.parseOperand());
      } while (this.eatOperator(','));
    }
    this.expectOperator(']');
    return values;
  }

  private parseOperand(): Operand {
    const token = this.peek();

    if (token.type === 'param') {
      this.position += 1;
      return { kind: 'param', name: token.value };
    }

    if (token.type === 'string') {
      this.position += 1;
      return { kind: 'literal', value: token.value };
    }

    if (token.type === 'number') {
      this.position += 1;
      return { kind: 'literal', value: Number(token.value) };
    }

    if (token.type === 'ident') {
      const upper = token.value.toUpperCase();
      if (upper === 'TRUE' || upper === 'FALSE' || upper === 'NULL') {
        this.position += 1;
        return { kind: 'literal', value: upper === 'TRUE' ? true : upper === 'FALSE' ? false : null };
      }
      this.position += 1;
      const path: string[] = [];
      while (this.atOperator('.')) {
        this.position += 1;
        path.push(this.expectIdentifier());
      }
      if (path.length) {
        return { kind: 'prop', name: token.value, path };
      }
      return { kind: 'var', name: token.value };
    }

    throw new GraphQueryError(
      `Expected a value but found '${token.value || 'end of query'}'`,
      'PARSE_ERROR',
    );
  }

  // -- RETURN / ORDER BY ---------------------------------------------------

  private parseReturnItems(): ReturnItem[] {
    const items: ReturnItem[] = [];
    do {
      const expression = this.parseReturnExpression();
      let alias: string;
      if (this.eatKeyword('AS')) {
        alias = this.expectIdentifier();
      } else {
        alias = defaultAlias(expression);
      }
      items.push({ expression, alias });
    } while (this.eatOperator(','));
    return items;
  }

  private parseReturnExpression(): ReturnExpression {
    if (this.atOperator('*')) {
      this.position += 1;
      return { kind: 'aggregate', fn: 'count', distinct: false };
    }

    const token = this.peek();
    if (token.type === 'ident' && this.peek(1).type === 'op' && this.peek(1).value === '(') {
      const fn = token.value.toLowerCase();
      if (!AGGREGATE_FUNCTIONS.has(fn)) {
        throw new GraphQueryError(`Unsupported aggregate function '${token.value}'`, 'UNSUPPORTED');
      }
      this.position += 2;
      const distinct = this.eatKeyword('DISTINCT');
      let operand: Operand | undefined;
      if (!this.atOperator(')')) {
        operand = this.parseOperand();
      }
      this.expectOperator(')');
      return {
        kind: 'aggregate',
        fn: fn === 'countdistinct' ? 'countDistinct' : (fn as AggregateFunction),
        operand,
        distinct,
      };
    }

    return this.parseOperand();
  }

  private parseOrderByItems(): OrderByItem[] {
    const items: OrderByItem[] = [];
    do {
      const expression = this.parseReturnExpression();
      let direction: OrderByItem['direction'] = 'ASC';
      if (this.eatKeyword('DESC')) {
        direction = 'DESC';
      } else {
        this.eatKeyword('ASC');
      }
      items.push({ expression, direction });
    } while (this.eatOperator(','));
    return items;
  }
}

function defaultAlias(expression: ReturnExpression): string {
  if (expression.kind === 'aggregate') {
    return expression.fn === 'count' && !expression.operand ? 'count(*)' : `${expression.fn}(${describeOperand(expression.operand)})`;
  }
  return describeOperand(expression);
}

function describeOperand(operand: Operand | undefined): string {
  if (!operand) return '*';
  if (operand.kind === 'var') return operand.name;
  if (operand.kind === 'prop') return `${operand.name}.${operand.path.join('.')}`;
  if (operand.kind === 'param') return `$${operand.name}`;
  return JSON.stringify(operand.value ?? null);
}

/**
 * Parse a Cypher query into the engine's intermediate representation.
 *
 * @throws {GraphQueryError} when the query is malformed or uses a construct
 *   outside the supported subset.
 */
export function parseCypher(query: string): ParsedGraphQuery {
  if (!query || !query.trim()) {
    throw new GraphQueryError('Query must not be empty', 'PARSE_ERROR');
  }
  const parser = new Parser(tokenize(query));
  return parser.parse();
}

// ---------------------------------------------------------------------------
// Gremlin step helpers
// ---------------------------------------------------------------------------

/**
 * Split a Gremlin traversal into its individual steps while respecting
 * quoted strings and nested parentheses, so that a literal containing a dot
 * does not split the traversal.
 */
export function splitGremlinSteps(source: string): string[] {
  const steps: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = '';

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (quote) {
      current += char;
      if (char === '\\') {
        current += source[index + 1] ?? '';
        index += 1;
        continue;
      }
      if (char === quote) quote = null;
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }

    if (char === '(') {
      depth += 1;
      current += char;
      continue;
    }

    if (char === ')') {
      depth -= 1;
      current += char;
      continue;
    }

    if (char === '.' && depth === 0) {
      const trimmed = current.trim();
      if (trimmed) steps.push(trimmed);
      current = '';
      continue;
    }

    current += char;
  }

  const trailing = current.trim();
  if (trailing) steps.push(trailing);

  return steps;
}

/** Extract the arguments of a Gremlin step, preserving quoted commas. */
export function parseGremlinArguments(step: string): string[] {
  const open = step.indexOf('(');
  if (open === -1) return [];
  const close = step.lastIndexOf(')');
  const inner = close > open ? step.slice(open + 1, close) : step.slice(open + 1);

  const args: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = '';

  for (const char of inner) {
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(' || char === '[') depth += 1;
    if (char === ')' || char === ']') depth -= 1;
    if (char === ',' && depth === 0) {
      args.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }

  if (current.trim()) args.push(current.trim());

  return args.map((argument) => decodeGremlinArgument(argument));
}

function decodeGremlinArgument(argument: string): string {
  const trimmed = argument.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    const inner = trimmed.slice(1, -1);
    return inner.replace(/\\(['"\\])/g, '$1');
  }
  return trimmed;
}

/** Return the step name of a Gremlin step (`has` from `has('a', 'b')`). */
export function gremlinStepName(step: string): string {
  const open = step.indexOf('(');
  return (open === -1 ? step : step.slice(0, open)).trim();
}
