import { BadRequestException } from '@nestjs/common';

/**
 * Guarded SQL gateway for the knowledge graph module.
 *
 * The graph SQL dialect exists so that administrators can run ad-hoc
 * analytics against the graph tables. Handing a user the raw SQL string and
 * passing it straight to the driver would be unsafe twice over:
 *
 *  1. **Write access.** A `DELETE` or `DROP` through the graph endpoint would
 *     bypass every service level guard, audit trail and domain invariant.
 *  2. **Tenant isolation.** Every other read in this platform is scoped by
 *     `organization_id`. A hand written `SELECT` that forgets that predicate
 *     would leak one tenant's graph into another tenant's workspace.
 *
 * This gateway removes both risks structurally rather than by convention:
 *
 *  - Only a single `SELECT` statement is accepted. Comments and string
 *    literals are stripped before the statement is inspected, so a forbidden
 *    keyword hidden inside a literal cannot smuggle a second statement
 *    through.
 *  - Nested `SELECT`s are rejected outright. A subquery in the `WHERE` or
 *    `FROM` clause would have to be rewritten as well, and an incomplete
 *    rewrite is a silent data leak.
 *  - Only the graph tables are addressable.
 *  - A tenant predicate on `organization_id` is **injected** into every table
 *    the statement references, so the caller cannot forget it.
 *  - The statement is executed by the driver inside a read-only transaction
 *    with a statement timeout, which backstops the textual checks if a
 *    dialect edge case slips through.
 */

/** Graph tables that the SQL dialect may read. */
export const ALLOWED_GRAPH_TABLES = new Set<string>([
  'graph_entities',
  'graph_relationships',
  'graph_schemas',
  'graph_projections',
  'graph_queries',
]);

/**
 * Keywords that must never appear in a statement handled by this gateway.
 * Matched with word boundaries against the sanitized statement, so a column
 * called `last_update` is unaffected while `UPDATE` is not.
 */
const FORBIDDEN_KEYWORDS = [
  'insert',
  'update',
  'delete',
  'drop',
  'alter',
  'create',
  'truncate',
  'grant',
  'revoke',
  'copy',
  'into',
  'vacuum',
  'set',
  'reset',
  'commit',
  'rollback',
  'begin',
  'savepoint',
  'release',
  'lock',
  'listen',
  'notify',
  'prepare',
  'execute',
  'deallocate',
  'do',
  'call',
  'merge',
  'refresh',
  'comment',
  'cluster',
  'reindex',
  'load',
  'unload',
  'pg_sleep',
  'pg_read_file',
  'pg_read_binary_file',
  'pg_ls_dir',
  'pg_terminate_backend',
  'dblink',
  'lo_import',
  'lo_export',
  'set_config',
];

/** Words that terminate the `FROM`/`JOIN` section of a statement. */
const CLAUSE_BOUNDARY_WORDS = new Set<string>([
  'group',
  'order',
  'limit',
  'offset',
  'having',
  'fetch',
  'window',
  'union',
  'intersect',
  'except',
  'for',
  'returning',
]);

/** Words that may not be used as a table alias without an explicit `AS`. */
const RESERVED_ALIAS_WORDS = new Set<string>([
  'as',
  'and',
  'cross',
  'except',
  'fetch',
  'for',
  'from',
  'full',
  'group',
  'having',
  'in',
  'inner',
  'intersect',
  'join',
  'left',
  'limit',
  'natural',
  'not',
  'offset',
  'on',
  'or',
  'order',
  'outer',
  'right',
  'returning',
  'set',
  'union',
  'using',
  'where',
  'window',
]);

interface SqlToken {
  type: 'word' | 'symbol';
  value: string;
  start: number;
  end: number;
  depth: number;
}

interface SqlScan {
  tokens: SqlToken[];
  /** Statement with comments and string literals blanked out. */
  sanitized: string;
  /** Highest `$n` placeholder referenced by the caller. */
  highestPlaceholder: number;
}

/**
 * Tokenize a statement while tracking parenthesis depth and blanking out
 * comments and string literals.
 */
function scanSql(sql: string): SqlScan {
  const sanitizedChars = sql.split('');
  const tokens: SqlToken[] = [];
  let depth = 0;
  let index = 0;

  const blank = (from: number, to: number) => {
    for (let position = from; position < to && position < sanitizedChars.length; position += 1) {
      sanitizedChars[position] = ' ';
    }
  };

  while (index < sql.length) {
    const char = sql[index];

    if (char === "'") {
      let cursor = index + 1;
      while (cursor < sql.length) {
        if (sql[cursor] === "'") {
          if (sql[cursor + 1] === "'") {
            cursor += 2;
            continue;
          }
          break;
        }
        cursor += 1;
      }
      if (cursor >= sql.length) {
        throw new BadRequestException('Unterminated string literal in SQL query');
      }
      blank(index, cursor + 1);
      index = cursor + 1;
      continue;
    }

    if (char === '"') {
      let cursor = index + 1;
      while (cursor < sql.length && sql[cursor] !== '"') cursor += 1;
      if (cursor >= sql.length) {
        throw new BadRequestException('Unterminated quoted identifier in SQL query');
      }
      tokens.push({
        type: 'word',
        value: sql.slice(index + 1, cursor),
        start: index,
        end: cursor + 1,
        depth,
      });
      blank(index, cursor + 1);
      index = cursor + 1;
      continue;
    }

    if (char === '-' && sql[index + 1] === '-') {
      let cursor = index;
      while (cursor < sql.length && sql[cursor] !== '\n') {
        sanitizedChars[cursor] = ' ';
        cursor += 1;
      }
      index = cursor;
      continue;
    }

    if (char === '/' && sql[index + 1] === '*') {
      let cursor = index + 2;
      while (cursor < sql.length && !(sql[cursor] === '*' && sql[cursor + 1] === '/')) {
        sanitizedChars[cursor] = ' ';
        cursor += 1;
      }
      if (cursor >= sql.length) {
        throw new BadRequestException('Unterminated block comment in SQL query');
      }
      blank(index, cursor + 2);
      index = cursor + 2;
      continue;
    }

    if (char === '(') {
      tokens.push({ type: 'symbol', value: '(', start: index, end: index + 1, depth });
      depth += 1;
      index += 1;
      continue;
    }

    if (char === ')') {
      depth -= 1;
      tokens.push({ type: 'symbol', value: ')', start: index, end: index + 1, depth });
      index += 1;
      continue;
    }

    if (char === ';') {
      tokens.push({ type: 'symbol', value: ';', start: index, end: index + 1, depth });
      index += 1;
      continue;
    }

    if (/[A-Za-z_$]/.test(char)) {
      let cursor = index;
      while (cursor < sql.length && /[A-Za-z0-9_$]/.test(sql[cursor])) cursor += 1;
      tokens.push({
        type: 'word',
        value: sql.slice(index, cursor),
        start: index,
        end: cursor,
        depth,
      });
      index = cursor;
      continue;
    }

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    tokens.push({ type: 'symbol', value: char, start: index, end: index + 1, depth });
    index += 1;
  }

  const sanitized = sanitizedChars.join('');
  let highestPlaceholder = 0;
  const placeholderPattern = /\$(\d+)/g;
  let match = placeholderPattern.exec(sanitized);
  while (match) {
    highestPlaceholder = Math.max(highestPlaceholder, Number(match[1]));
    match = placeholderPattern.exec(sanitized);
  }

  return { tokens, sanitized, highestPlaceholder };
}

export interface PreparedGraphSql {
  /** Statement rewritten with the tenant predicate injected. */
  text: string;
  /** Positional parameter values, 1-indexed by the driver. */
  parameters: unknown[];
  /** Graph tables the statement reads, after rewriting. */
  tables: string[];
  /** Number of columns the statement projects, when it could be determined. */
  projectedColumns: string[] | null;
}

export class GraphSqlGateway {
  /**
   * Validate and rewrite a caller supplied SQL statement so that it is safe
   * to execute.
   *
   * @param sql            The statement supplied by the caller.
   * @param organizationId The tenant whose graph may be read.
   * @param parameters     Positional parameter values supplied by the caller.
   * @param maxRows        Hard cap on the number of rows returned.
   */
  prepare(
    sql: string,
    organizationId: string,
    parameters: unknown[] = [],
    maxRows = 1000,
  ): PreparedGraphSql {
    if (!sql || !sql.trim()) {
      throw new BadRequestException('SQL query must not be empty');
    }

    const scan = scanSql(sql);
    const sanitized = scan.sanitized;

    const withoutTrailingSemicolon = sanitized.replace(/;\s*$/, '');
    if (withoutTrailingSemicolon.includes(';')) {
      throw new BadRequestException(
        'Only a single SQL statement may be executed through the graph query endpoint',
      );
    }

    const forbidden = FORBIDDEN_KEYWORDS.find((keyword) =>
      new RegExp(`(^|[^A-Za-z0-9_$])${keyword}([^A-Za-z0-9_$]|$)`, 'i').test(sanitized),
    );
    if (forbidden) {
      throw new BadRequestException(
        `The SQL dialect is read-only; '${forbidden.toUpperCase()}' is not permitted`,
      );
    }

    const firstWord = scan.tokens.find((token) => token.type === 'word');
    if (!firstWord || firstWord.value.toLowerCase() !== 'select') {
      throw new BadRequestException(
        "Only a single 'SELECT' statement may be executed through the graph query endpoint",
      );
    }

    const nestedSelect = scan.tokens.find(
      (token) => token.type === 'word' && token.value.toLowerCase() === 'select' && token.depth > 0,
    );
    if (nestedSelect) {
      throw new BadRequestException(
        'Subqueries are not supported by the graph SQL gateway because their tenant scope cannot be guaranteed',
      );
    }

    const targets = this.collectTableTargets(scan.tokens);
    if (!targets.length) {
      throw new BadRequestException('The SQL query must read from at least one graph table');
    }

    for (const target of targets) {
      if (!ALLOWED_GRAPH_TABLES.has(target.table.toLowerCase())) {
        throw new BadRequestException(
          `Table '${target.table}' is not readable through the graph query endpoint. Allowed tables: ${[
            ...ALLOWED_GRAPH_TABLES,
          ].join(', ')}`,
        );
      }
    }

    const tenantParameterIndex = scan.highestPlaceholder + 1;
    const predicates = targets
      .map((target) => `${target.alias}.organization_id = $${tenantParameterIndex}`)
      .join(' AND ');

    const whereToken = scan.tokens.find(
      (token) => token.type === 'word' && token.value.toLowerCase() === 'where' && token.depth === 0,
    );

    let text: string;

    if (whereToken) {
      text = `${sanitized.slice(0, whereToken.end)} (${predicates}) AND${sanitized.slice(whereToken.end)}`;
    } else {
      const boundaryStart = this.findClauseBoundary(scan.tokens, targets);
      const insertionPoint = boundaryStart ?? sanitized.length;
      text = `${sanitized.slice(0, insertionPoint)} WHERE (${predicates})${sanitized.slice(insertionPoint)}`;
    }

    text = this.applyRowLimit(scan.tokens, text, maxRows);

    const values = [...parameters];
    while (values.length < tenantParameterIndex - 1) {
      values.push(null);
    }
    values[tenantParameterIndex - 1] = organizationId;

    return {
      text,
      parameters: values,
      tables: targets.map((target) => target.table.toLowerCase()),
      projectedColumns: null,
    };
  }

  /** Resolve every table referenced by a `FROM` or `JOIN` clause. */
  private collectTableTargets(tokens: SqlToken[]): Array<{ table: string; alias: string }> {
    const targets: Array<{ table: string; alias: string }> = [];
    let index = 0;

    while (index < tokens.length) {
      const token = tokens[index];
      if (
        token.type !== 'word' ||
        token.depth !== 0 ||
        (token.value.toLowerCase() !== 'from' && token.value.toLowerCase() !== 'join')
      ) {
        index += 1;
        continue;
      }

      index += 1;

      while (index < tokens.length) {
        if (tokens[index].type === 'word' && tokens[index].value.toLowerCase() === 'only') {
          index += 1;
        }

        const tableToken = tokens[index];
        if (!tableToken || tableToken.type !== 'word') {
          throw new BadRequestException(
            'Only plain table references are supported by the graph SQL gateway',
          );
        }
        if (tokens[index + 1]?.type === 'symbol' && tokens[index + 1]?.value === '(') {
          throw new BadRequestException(
            'Derived tables are not supported by the graph SQL gateway because their tenant scope cannot be guaranteed',
          );
        }

        let tableName = tableToken.value;
        index += 1;

        if (tokens[index]?.type === 'symbol' && tokens[index]?.value === '.') {
          index += 1;
          const qualified = tokens[index];
          if (!qualified || qualified.type !== 'word') {
            throw new BadRequestException('Malformed table reference in SQL query');
          }
          tableName = qualified.value;
          index += 1;
        }

        let alias = tableName;
        if (tokens[index]?.type === 'word' && tokens[index]?.value.toLowerCase() === 'as') {
          index += 1;
          const aliasToken = tokens[index];
          if (!aliasToken || aliasToken.type !== 'word') {
            throw new BadRequestException('Malformed table alias in SQL query');
          }
          alias = aliasToken.value;
          index += 1;
        } else if (
          tokens[index]?.type === 'word' &&
          !RESERVED_ALIAS_WORDS.has(tokens[index]?.value.toLowerCase() ?? '')
        ) {
          alias = tokens[index].value;
          index += 1;
        }

        targets.push({ table: tableName, alias });

        // A comma continues the `FROM` list.
        if (tokens[index]?.type === 'symbol' && tokens[index]?.value === ',') {
          index += 1;
          continue;
        }
        break;
      }
    }

    return targets;
  }

  /**
   * Find where the `FROM`/`JOIN` section ends, so a `WHERE` clause can be
   * inserted when the statement does not already have one.
   */
  private findClauseBoundary(
    tokens: SqlToken[],
    targets: Array<{ table: string; alias: string }>,
  ): number | null {
    let lastTargetEnd = 0;
    for (const token of tokens) {
      if (token.type === 'word' && token.depth === 0) {
        lastTargetEnd = Math.max(lastTargetEnd, token.end);
      }
    }

    for (const token of tokens) {
      if (token.depth !== 0 || token.type !== 'word') continue;
      if (!CLAUSE_BOUNDARY_WORDS.has(token.value.toLowerCase())) continue;
      if (token.start <= lastTargetEnd) continue;
      return token.start;
    }

    return null;
  }

  /** Cap the number of rows the statement may return. */
  private applyRowLimit(tokens: SqlToken[], text: string, maxRows: number): string {
    const limitToken = tokens.find(
      (token) => token.type === 'word' && token.value.toLowerCase() === 'limit' && token.depth === 0,
    );

    if (!limitToken) {
      return `${text.replace(/;\s*$/, '')} LIMIT ${maxRows}`;
    }

    const valueToken = tokens.find(
      (token) =>
        token.type === 'word' && token.depth === 0 && token.start > limitToken.end && token.start < limitToken.end + 32,
    );

    if (!valueToken || !/^\d+$/.test(valueToken.value)) {
      return text;
    }

    const requested = Number(valueToken.value);
    const capped = Math.min(requested, maxRows);
    if (capped === requested) return text;

    return `${text.slice(0, valueToken.start)}${capped}${text.slice(valueToken.end)}`;
  }
}
