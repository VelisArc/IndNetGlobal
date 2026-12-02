#!/usr/bin/env node
/**
 * generate-migration.cjs
 *
 * Generates a reversible TypeORM migration from entity metadata so the physical
 * PostgreSQL schema can never drift from the entities. Parses @Entity blocks
 * (columns, types, nullability, defaults, enum check constraints, composite
 * indexes and in-file foreign keys) and emits the migration the house style
 * expects: postgres-only `up()` guard, `CREATE EXTENSION "uuid-ossp"`,
 * `IF NOT EXISTS` everywhere, snake_case columns, `down()` in reverse order.
 *
 * Usage:
 *   node scripts/generate-migration.cjs <EntityFileOrDir> <MigrationClassName> <timestamp>
 *   node scripts/generate-migration.cjs backend/src/quality/entities/quality.entity.ts Quality20261217000000 20261217000000 --out backend/src/migrations/20261217000000-Quality.ts
 *
 * Type mapping follows the rest of the codebase: untyped strings become TEXT
 * (arbitrary length is always safe), `length: n` becomes VARCHAR(n), decimals
 * keep their precision/scale, enum columns become VARCHAR + CHECK so SQLite and
 * PostgreSQL share one definition.
 */
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outFile = outIdx >= 0 ? args[outIdx + 1] : null;
const positional = args.filter((a, i) => !a.startsWith('--') && i !== outIdx && i !== outIdx + 1);

const [target, className, timestamp] = positional;
if (!target || !className || !timestamp) {
  console.error('usage: node scripts/generate-migration.cjs <file|dir> <Class> <timestamp> [--out file]');
  process.exit(1);
}

/* ------------------------------------------------------------------ parsing */

function collectFiles(t) {
  const abs = path.resolve(t);
  if (fs.statSync(abs).isFile()) return [abs];
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.entity\.ts$/.test(e.name)) out.push(p);
    }
  };
  walk(abs);
  return out;
}

/** Enum-name -> [values] for every `export enum X { A = 'a', ... }` in a file. */
function parseEnums(src) {
  const enums = {};
  const re = /export enum (\w+)\s*\{([\s\S]*?)\n\}/g;
  let m;
  while ((m = re.exec(src))) {
    const values = [...m[2].matchAll(/=\s*'([^']*)'/g)].map((x) => x[1]);
    if (values.length) enums[m[1]] = values;
  }
  return enums;
}

/** Splits an entity file into per-class descriptor arrays. */
function parseEntities(src) {
  const lines = src.split('\n');
  const entities = [];
  let current = null;

  const decorators = [];
  const flushDecorators = (line) => {
    if (current && decorators.length) {
      current.decorators.push(...decorators);
      decorators.length = 0;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^export (class|enum|enum)\s/.test(line) && !current) {
      const isClass = /^export class /.test(line);
      if (!isClass) continue;
    }
    const entityMatch = line.match(/^\s*@Entity\(\s*'([^']+)'\s*\)/);
    if (entityMatch) {
      flushDecorators();
      current = { table: entityMatch[1], decorators: [], columns: [], indexes: [], foreignKeys: [], className: null };
      entities.push(current);
      continue;
    }
    if (!current) continue;
    if (/^export class (\w+)/.test(line)) {
      current.className = line.match(/^export class (\w+)/)[1];
      continue;
    }
    if (/^\s*@/.test(line)) { decorators.push(line.trim()); continue; }
    flushDecorators();

    const propMatch = line.match(/^\s{2}([a-zA-Z_]\w*)(\??)\s*:\s*([^;]+);/);
    if (propMatch) {
      const [, name, optional, type] = propMatch;
      current.columns.push({ name, optional: optional === '?', type: type.trim(), decorators: [] });
      continue;
    }
    // Class-scope decorators (@Index) attached above the class, not a property.
    const idxMatch = line.match(/^\s*@Index\(\s*'([^']+)'\s*,\s*\[([^\]]*)\]/);
    if (idxMatch) {
      const cols = idxMatch[2].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
      const isUnique = /unique:\s*true/.test(line);
      current.indexes.push({ name: idxMatch[1], columns: cols, unique: isUnique });
    }
  }
  return entities;
}

/** Attaches pending decorators to the column they precede. */
function attachDecorators(src) {
  const lines = src.split('\n');
  const entities = [];
  let current = null;
  const pending = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const entityMatch = line.match(/^\s*@Entity\(\s*'([^']+)'\s*\)/);
    if (entityMatch) {
      current = { table: entityMatch[1], className: null, columns: [], indexes: [], foreignKeys: [] };
      entities.push(current);
      pending.length = 0;
      continue;
    }
    if (!current) continue;
    if (/^export class (\w+)/.test(line)) { current.className = line.match(/^export class (\w+)/)[1]; continue; }

    const idxMatch = line.match(/^\s*@Index\(\s*'([^']+)'\s*,\s*\[([^\]]*)\]/);
    if (idxMatch) {
      const cols = idxMatch[2].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
      current.indexes.push({ name: idxMatch[1], columns: cols, unique: /unique:\s*true/.test(line) });
      pending.length = 0;
      continue;
    }

    const fkMatch = line.match(/^\s*@JoinColumn\(\s*\{\s*name:\s*'([^']+)'\s*\}\s*\)/);
    if (fkMatch) {
      const relation = pending.find((d) => /@ManyToOne/.test(d)) || null;
      const targetMatch = relation && relation.match(/@ManyToOne\(\s*\(\)\s*=>\s*(\w+)/);
      current.foreignKeys.push({ column: fkMatch[1], targetEntity: targetMatch ? targetMatch[1] : null });
      pending.length = 0;
      continue;
    }

    if (/^\s*@/.test(line)) { pending.push(line.trim()); continue; }

    const propMatch = line.match(/^\s{2}([a-zA-Z_]\w*)(\??)\s*:\s*([^;]+);/);
    if (propMatch) {
      const [, name, optional, type] = propMatch;
      current.columns.push({ name, optional: optional === '?', type: type.trim(), decorators: pending.slice() });
      pending.length = 0;
      continue;
    }
    pending.length = 0;
  }
  return entities;
}

/* ------------------------------------------------------------- sql emission */

function columnSql(col, enums, tableByClass) {
  const d = col.decorators.find((x) => /^@(Column|CreateDateColumn|UpdateDateColumn|PrimaryGeneratedColumn)/.test(x));
  if (!d) return null;

  const primary = /^@PrimaryGeneratedColumn/.test(d);
  const dateKind = d.match(/^@(CreateDateColumn|UpdateDateColumn)/);

  const opts = {};
  const nameOpt = d.match(/name:\s*'([^']+)'/);
  const typeOpt = d.match(/type:\s*'([^']+)'/);
  const defaultOpt = d.match(/default:\s*([^,}]+)/);
  const lengthOpt = d.match(/length:\s*(\d+)/);
  const precisionOpt = d.match(/precision:\s*(\d+)/);
  const scaleOpt = d.match(/scale:\s*(\d+)/);
  const nullable = /nullable:\s*true/.test(d);
  const enumOpt = d.match(/enum:\s*(\w+)/);

  if (nameOpt) opts.name = nameOpt[1];
  if (typeOpt) opts.type = typeOpt[1];
  if (lengthOpt) opts.length = parseInt(lengthOpt[1], 10);
  if (precisionOpt) opts.precision = parseInt(precisionOpt[1], 10);
  if (scaleOpt) opts.scale = parseInt(scaleOpt[1], 10);

  const colName = opts.name || col.name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

  if (primary) return { name: colName, sql: 'UUID PRIMARY KEY DEFAULT uuid_generate_v4()' };

  if (dateKind) {
    return {
      name: colName,
      sql: `${colName} TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
      check: null,
    };
  }

  // Fall back to the TypeScript property type when the decorator omits `type`.
  const tsType = col.type.replace(/\|/g, '').replace(/\?/g, '').trim();
  const inferred =
    !opts.type && !enumOpt
      ? /^Date$/.test(tsType)
        ? 'timestamptz'
        : /^number$/.test(tsType)
          ? 'int'
          : /^boolean$/.test(tsType)
            ? 'boolean'
            : /^(string|Record<string, any>|Record<string, unknown>)\[\]$/.test(tsType) &&
              !/type:\s*'json'|type:\s*'jsonb'/.test(d)
              ? 'text'
              : null
      : null;

  let type;
  const t = inferred || opts.type;
  if (enumOpt && enums[enumOpt[1]]) {
    type = `VARCHAR(${Math.max(...enums[enumOpt[1]].map((v) => v.length), 1) + 4})`;
  } else if (t === 'decimal' || t === 'numeric') {
    type = `NUMERIC(${opts.precision || 12},${opts.scale || 2})`;
  } else if (t === 'int' || t === 'integer' || t === 'smallint') {
    type = 'INTEGER';
  } else if (t === 'boolean' || t === 'bool') {
    type = 'BOOLEAN';
  } else if (t === 'timestamptz' || t === 'timestamp' || t === 'datetime') {
    type = 'TIMESTAMPTZ';
  } else if (t === 'date') {
    type = 'DATE';
  } else if (t === 'time') {
    type = 'TIME';
  } else if (t === 'jsonb' || t === 'json' || t === 'simple-json') {
    type = 'JSONB';
  } else if (opts.length) {
    type = `VARCHAR(${opts.length})`;
  } else if (t === 'varchar' || t === 'char' || t === 'uuid' || !t) {
    type = opts.length ? `VARCHAR(${opts.length})` : 'TEXT';
  } else if (t === 'text') {
    type = 'TEXT';
  } else if (t === 'float' || t === 'double' || t === 'real') {
    type = 'DOUBLE PRECISION';
  } else {
    type = 'TEXT';
  }

  let sql = `${colName} ${type}`;
  if (!nullable) sql += ' NOT NULL';
  if (defaultOpt) {
    let def = defaultOpt[1].trim();
    if (def === 'true' || def === 'false') sql += ` DEFAULT ${def}`;
    else if (/^-?\d+(\.\d+)?$/.test(def)) sql += ` DEFAULT ${def}`;
    else if (def.startsWith("'")) sql += ` DEFAULT ${def}`;
    else if (def === '{}' || def === '[]') sql += ` DEFAULT '${def === '{}' ? '{}' : '[]'}'::jsonb`;
    else if (/^[A-Za-z_][\w.]*$/.test(def)) {
      // Default referencing an enum member: resolve to its value when known.
      const [enumName, member] = def.split('.');
      const values = enums[enumName];
      const found = values && values.find((v) => v === member.toLowerCase().replace(/_/g, '_'));
      if (found) sql += ` DEFAULT '${found}'`;
      else if (values) sql += ` DEFAULT '${values[0]}'`;
    }
  }

  const check = enumOpt && enums[enumOpt[1]]
    ? `${colName} IN (${enums[enumOpt[1]].map((v) => `'${v}'`).join(',')})`
    : null;

  return { name: colName, sql, check };
}

/* ------------------------------------------------------------------- driver */

const files = collectFiles(target);
const allEntities = [];
const tableByClass = {};

for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const enums = parseEnums(src);
  const entities = attachDecorators(src);
  for (const e of entities) {
    allEntities.push({ ...e, enums });
    if (e.className) tableByClass[e.className] = e.table;
  }
}

if (!allEntities.length) {
  console.error('No @Entity definitions found in ' + target);
  process.exit(1);
}

const created = [];
const lines = [];
lines.push(`import { MigrationInterface, QueryRunner } from 'typeorm';`);
lines.push('');
lines.push('/**');
lines.push(` * Generated from entity metadata by scripts/generate-migration.cjs.`);
lines.push(' * Additive and reversible; PostgreSQL only (SQLite dev boots rely on synchronise).');
allEntities.forEach((e) => lines.push(` *   ${e.table.padEnd(34)} ${e.className || ''}`));
lines.push(' */');
lines.push(`export class ${className} implements MigrationInterface {`);
lines.push(`  name = '${className}';`);
lines.push('');
lines.push('  async up(runner: QueryRunner): Promise<void> {');
lines.push(`    if (runner.connection.options.type !== 'postgres') return;`);
lines.push(`    await runner.query(\`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"\`);`);

const drops = [];
const checks = [];

for (const e of allEntities) {
  const cols = [];
  const emitted = new Set();
  for (const c of e.columns) {
    // A relation property (`foo: BarEntity`) has no @Column of its own.
    const hasColumn = c.decorators.some((x) => /^@(Column|CreateDateColumn|UpdateDateColumn|PrimaryGeneratedColumn)/.test(x));
    if (!hasColumn) continue;
    const built = columnSql(c, e.enums, tableByClass);
    if (!built) continue;
    if (built.sql.startsWith('UUID PRIMARY KEY')) continue;
    if (emitted.has(built.name)) continue;
    emitted.add(built.name);
    // Foreign-key columns are UUIDs in the relational schema.
    const isFk = e.foreignKeys.some((fk) => fk.column === built.name);
    if (isFk && !built.sql.includes('UUID')) {
      built.sql = built.sql.replace(/\b(TEXT|VARCHAR\(\d+\))\b/, 'UUID');
    }
    cols.push(`        ${built.sql}`);
    if (built.check) checks.push(`        CONSTRAINT CHK_${e.table}_${built.name} CHECK (${built.check})`);
  }
  // Deduplicate check constraints while preserving order.
  const uniqueChecks = [...new Set(checks)];
  checks.length = 0;
  checks.push(...uniqueChecks);

  const body = [...cols, ...checks].join(',\n');
  lines.push('');
  lines.push(`    await runner.query(\``);
  lines.push(`      CREATE TABLE IF NOT EXISTS ${e.table} (`);
  lines.push('        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),');
  lines.push(body);
  lines.push('      )');
  lines.push('    `);');
  for (const idx of e.indexes) {
    const kind = idx.unique ? 'CREATE UNIQUE INDEX' : 'CREATE INDEX';
    lines.push(`    await runner.query(\`${kind} IF NOT EXISTS "${idx.name}" ON ${e.table} (${idx.columns.join(', ')})\`);`);
  }
  for (const fk of e.foreignKeys) {
    const target = tableByClass[fk.targetEntity];
    if (!target) continue;
    const fkName = `FK_${e.table}_${fk.column}`;
    lines.push(`    await runner.query(\`ALTER TABLE ${e.table} DROP CONSTRAINT IF EXISTS "${fkName}"\`);`);
    lines.push(`    await runner.query(\`ALTER TABLE ${e.table} ADD CONSTRAINT "${fkName}" FOREIGN KEY (${fk.column}) REFERENCES ${target}(id) ON DELETE CASCADE\`);`);
  }
  drops.push(e.table);
}

lines.push('  }');
lines.push('');
lines.push('  async down(runner: QueryRunner): Promise<void> {');
for (const t of [...drops].reverse()) {
  lines.push(`    await runner.query(\`DROP TABLE IF EXISTS ${t}\`);`);
}
lines.push('  }');
lines.push('}');
lines.push('');

const sql = lines.join('\n');
const destination = outFile || path.join('backend/src/migrations', `${timestamp}-Generated.ts`);
fs.mkdirSync(path.dirname(path.resolve(destination)), { recursive: true });
fs.writeFileSync(destination, sql, 'utf8');
console.log(`Wrote ${destination} (${allEntities.length} tables)`);
for (const e of allEntities) console.log(`  ${e.table} — ${e.columns.length} props, ${e.indexes.length} indexes, ${e.foreignKeys.length} fks`);