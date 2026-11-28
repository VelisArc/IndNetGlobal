// Schema drift audit: every TypeORM entity table/column must be reachable on an
// EXISTING production database. Because production never auto-syncs (only a
// one-time bootstrap when `iam_users` is missing), the only safe way for a table
// or column added after that bootstrap to exist is an idempotent migration.
// Usage: node scripts/schema-drift.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(p, 'utf8');

function walk(dir, filter, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir)) {
    const p = path.join(dir, e);
    const s = fs.statSync(p);
    if (s.isDirectory()) walk(p, filter, out);
    else if (filter(p)) out.push(p);
  }
  return out;
}

// ---------------- entities ----------------
const entities = [];
for (const file of walk(path.join(ROOT, 'backend/src'), (p) => p.endsWith('.entity.ts'))) {
  const src = read(file);
  const ent = src.match(/@Entity\(\s*['"`]([^'"`]+)['"`]/);
  const tableName = ent ? ent[1] : null;
  const cls = (src.match(/export class (\w+)/) || [])[1] || path.basename(file, '.entity.ts');
  if (!tableName) {
    // Re-export barrels/compatibility shims are not TypeORM entities.
    if (!/@Entity\s*\(/.test(src)) continue;
    entities.push({ file, cls, tableName: null, columns: new Set(), raw: src });
    continue;
  }
  const columns = new Set();
  // property + explicit name inside a @Column/primary/generated decorators block
  const blockRe =
    /@(?:Column|CreateDateColumn|UpdateDateColumn|DeleteDateColumn|PrimaryGeneratedColumn|VersionColumn)\s*\(([^)]*)\)\s*(?:@[\w()[\].,'"`:\s]*\n\s*)?[^\n]*?\n?\s*(?:readonly\s+)?(\w+)(?:!)??\s*[?:]/g;
  let m;
  while ((m = blockRe.exec(src))) {
    const args = m[1] || '';
    const optsName = args.match(/name\s*:\s*['"`]([^'"`]+)['"`]/);
    const relName = args.match(/propertyName\s*:\s*['"`]([^'"`]+)['"`]/);
    columns.add((optsName && optsName[1]) || (relName && relName[1]) || m[2]);
  }
  // fallback: simple "@Column... \n prop:" pairs missed by the big regex
  const simpleRe = /@(?:Column|CreateDateColumn|UpdateDateColumn|PrimaryGeneratedColumn)\(([^)]*)\)\s*\n\s*(?:readonly\s+)?(\w+)/g;
  while ((m = simpleRe.exec(src))) {
    const args = m[1] || '';
    const optsName = args.match(/name\s*:\s*['"`]([^'"`]+)['"`]/);
    columns.add((optsName && optsName[1]) || m[2]);
  }
  // join columns from relations
  const relRe = /@(?:ManyToOne|OneToMany|OneToMany|ManyToMany)\([^)]*\)\s*(?:@[\w()[\].,'"`:\s]*\n\s*)?[^\n]*\n?\s*(?:readonly\s+)?(\w+)(?:!)??\s*[?:]/g;
  while ((m = relRe.exec(src))) {
    const opts = src.slice(m.index, m.index + 260);
    const jc = opts.match(/joinColumnName\s*:\s*['"`]([^'"`]+)['"`]/);
    if (jc) columns.add(jc[1]);
    else if (/@ManyToOne/.test(opts)) columns.add(`${m[1]}Id`);
  }
  entities.push({ file, cls, tableName, columns, raw: src });
}

// ---------------- migrations ----------------
const migDir = path.join(ROOT, 'backend/src/migrations');
const createdTables = new Set();
const tableColumns = new Map(); // table -> Set(column)
const migFiles = fs.existsSync(migDir)
  ? fs.readdirSync(migDir).filter((f) => f.endsWith('.ts'))
  : [];
// A reconciler baseline migration (e.g. BaselineEntitySchema) creates every
// mapped entity table/column dynamically from live entity metadata, so static
// CREATE TABLE grep cannot see its coverage. Detect it and treat all entities
// as covered instead of reporting false drift.
let reconcilerBaseline = null;
for (const f of migFiles) {
  const src = read(path.join(migDir, f));
  if (!reconcilerBaseline && /reconcileSchema\s*\(/.test(src)) {
    reconcilerBaseline = f;
  }
  for (const m of src.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?[`"']?(\w+)[`"']?/gi)) {
    createdTables.add(m[1].toLowerCase());
    if (!tableColumns.has(m[1].toLowerCase())) tableColumns.set(m[1].toLowerCase(), new Set());
    // column names declared right after the table name
    const decl = src.slice(m.index, src.indexOf(')', m.index) > -1 ? src.indexOf('(', m.index) + 2500 : m.index + 2500);
    for (const c of decl.matchAll(/(?:^|[,\s(])["`']?(\w+)["`']?\s+(?:varchar|text|integer|bigint|bigserial|serial|boolean|timestamp|double|numeric|real|json|uuid|int\b|smallint)/gi)) {
      tableColumns.get(m[1].toLowerCase()).add(c[1].toLowerCase());
    }
  }
  for (const m of src.matchAll(/ALTER TABLE (?:IF EXISTS )?[`"']?(\w+)[`"']?\s+ADD (?:IF NOT EXISTS )?[`"']?(\w+)[`"']?/gi)) {
    const t = m[1].toLowerCase();
    if (!tableColumns.has(t)) tableColumns.set(t, new Set());
    tableColumns.get(t).add(m[2].toLowerCase());
    createdTables.add(t);
  }
}

// ---------------- report ----------------
const missingTables = reconcilerBaseline
  ? []
  : entities.filter((e) => e.tableName && !createdTables.has(e.tableName.toLowerCase()));
const noTableName = entities.filter((e) => !e.tableName);
const entitiesByTable = new Map();
for (const entity of entities) {
  if (!entity.tableName) continue;
  const key = entity.tableName.toLowerCase();
  if (!entitiesByTable.has(key)) entitiesByTable.set(key, []);
  entitiesByTable.get(key).push(entity);
}
const duplicateTables = [...entitiesByTable.entries()]
  .filter(([, mappings]) => mappings.length > 1)
  .map(([table, mappings]) => ({
    table,
    mappings: mappings.map((entity) => ({
      cls: entity.cls,
      file: path.relative(ROOT, entity.file),
      columns: [...entity.columns].sort(),
    })),
  }));

console.log(`entities: ${entities.length}, migrations: ${migFiles.length}, tables created by migrations: ${createdTables.size}`);
if (reconcilerBaseline) {
  console.log(`baseline reconciler migration detected: ${reconcilerBaseline} — all mapped entity tables/columns are created dynamically at migration time.`);
}

console.log(`\n### ENTITY TABLES WITH NO MIGRATION THAT CREATES THEM (${missingTables.length})`);
for (const e of missingTables.sort((a, b) => a.tableName.localeCompare(b.tableName))) {
  console.log(`  ${e.tableName.padEnd(34)} ${e.cls.padEnd(28)} ${path.relative(ROOT, e.file)}`);
}

const riskyColumns = [];
for (const e of entities) {
  if (!e.tableName) continue;
  if (reconcilerBaseline) continue; // baseline reconciler covers every mapped column
  const t = e.tableName.toLowerCase();
  if (!tableColumns.has(t)) continue; // whole table missing, already reported
  const have = tableColumns.get(t);
  for (const c of e.columns) {
    if (!have.has(c.toLowerCase())) riskyColumns.push({ table: e.tableName, column: c, cls: e.cls, file: e.file });
  }
}
console.log(`\n### ENTITY COLUMNS ABSENT FROM MIGRATIONS for tables a migration DOES create (${riskyColumns.length})`);
for (const c of riskyColumns.slice(0, 60)) {
  console.log(`  ${c.table}.${c.column}  (${c.cls})  ${path.relative(ROOT, c.file)}`);
}
if (riskyColumns.length > 60) console.log(`  ... ${riskyColumns.length - 60} more`);

console.log(`\n### ENTITIES WITHOUT AN EXPLICIT @Entity('name') (${noTableName.length})`);
for (const e of noTableName) console.log(`  ${e.cls}  ${path.relative(ROOT, e.file)}`);

console.log(`\n### TABLES MAPPED BY MULTIPLE ENTITY CLASSES (${duplicateTables.length})`);
for (const duplicate of duplicateTables) {
  console.log(`  ${duplicate.table}`);
  for (const mapping of duplicate.mappings) {
    console.log(`    ${mapping.cls}  ${mapping.file}`);
  }
}

fs.mkdirSync(path.join(ROOT, '.audit'), { recursive: true });
fs.writeFileSync(
  path.join(ROOT, '.audit/schema-drift.json'),
  JSON.stringify(
    {
      baselineReconciler: reconcilerBaseline,
      missingTables: missingTables.map((e) => ({ table: e.tableName, cls: e.cls, file: path.relative(ROOT, e.file) })),
      riskyColumns,
      duplicateTables,
      migrations: migFiles,
    },
    null,
    1,
  ),
);
