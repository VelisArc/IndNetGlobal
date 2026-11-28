import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = process.cwd();
const require = createRequire(path.join(ROOT, 'backend/package.json'));
const ts = require('typescript');
const SRC = path.join(ROOT, 'backend/src');
const sourceCache = new Map();

function walk(directory, suffix) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(file, suffix) : file.endsWith(suffix) ? [file] : [];
  });
}

function source(file) {
  if (!sourceCache.has(file)) {
    sourceCache.set(file, ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true));
  }
  return sourceCache.get(file);
}

function resolveFile(specifier, fromFile) {
  const normalized = specifier.replace(/\.js$/, '');
  const base = path.resolve(path.dirname(fromFile), normalized);
  for (const candidate of [base, `${base}.ts`, `${base}.module.ts`, path.join(base, 'index.ts')]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function resolveEntity(file, name, seen = new Set()) {
  if (seen.has(file)) return null;
  seen.add(file);
  const src = source(file);

  for (const node of src.statements) {
    if (!ts.isClassDeclaration(node) || node.name?.text !== name) continue;
    const decorators = ts.canHaveDecorators(node) ? ts.getDecorators(node) || [] : [];
    for (const decorator of decorators) {
      const expression = decorator.expression;
      if (!ts.isCallExpression(expression) || !ts.isIdentifier(expression.expression) || expression.expression.text !== 'Entity') continue;
      const arg = expression.arguments[0];
      return {
        table: ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg) ? arg.text : name.toLowerCase(),
        name,
        file,
      };
    }
  }

  for (const node of src.statements) {
    if (!ts.isExportDeclaration(node) || !node.moduleSpecifier || !ts.isStringLiteral(node.moduleSpecifier)) continue;
    const target = resolveFile(node.moduleSpecifier.text, file);
    if (!target) continue;

    if (!node.exportClause) {
      const resolved = resolveEntity(target, name, seen);
      if (resolved) return resolved;
      continue;
    }

    if (ts.isNamedExports(node.exportClause)) {
      for (const element of node.exportClause.elements) {
        if (element.name.text !== name) continue;
        const resolved = resolveEntity(target, element.propertyName?.text || element.name.text, seen);
        if (resolved) return resolved;
      }
    }
  }
  return null;
}

const registrations = new Map();
for (const moduleFile of walk(SRC, '.module.ts')) {
  const moduleSource = source(moduleFile);
  const imported = new Map();

  for (const node of moduleSource.statements) {
    if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) continue;
    const bindings = node.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    const target = resolveFile(node.moduleSpecifier.text, moduleFile);
    if (!target) continue;
    for (const element of bindings.elements) {
      imported.set(element.name.text, { file: target, name: element.propertyName?.text || element.name.text });
    }
  }

  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'forFeature' &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === 'TypeOrmModule' &&
      node.arguments[0] &&
      ts.isArrayLiteralExpression(node.arguments[0])
    ) {
      for (const element of node.arguments[0].elements) {
        if (!ts.isIdentifier(element)) continue;
        const reference = imported.get(element.text);
        if (!reference) continue;
        const entity = resolveEntity(reference.file, reference.name);
        if (!entity) continue;

        const table = entity.table.toLowerCase();
        if (!registrations.has(table)) registrations.set(table, new Map());
        const byEntity = registrations.get(table);
        const key = `${entity.file}:${entity.name}`;
        if (!byEntity.has(key)) byEntity.set(key, { ...entity, modules: new Set() });
        byEntity.get(key).modules.add(path.relative(ROOT, moduleFile));
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(moduleSource);
}

const duplicates = [...registrations.entries()]
  .filter(([, entities]) => entities.size > 1)
  .map(([table, entities]) => ({
    table,
    entities: [...entities.values()].map((entity) => ({
      name: entity.name,
      file: path.relative(ROOT, entity.file),
      modules: [...entity.modules].sort(),
    })),
  }));

console.log(`registered entity tables: ${registrations.size}`);
console.log(`tables mapped by multiple registered entity classes: ${duplicates.length}`);
for (const duplicate of duplicates) {
  console.log(`\n${duplicate.table}`);
  for (const entity of duplicate.entities) {
    console.log(`  ${entity.name} — ${entity.file} (${entity.modules.join(', ')})`);
  }
}

fs.mkdirSync(path.join(ROOT, '.audit'), { recursive: true });
fs.writeFileSync(path.join(ROOT, '.audit/entity-registration.json'), JSON.stringify(duplicates, null, 2));
if (duplicates.length) process.exitCode = 1;
