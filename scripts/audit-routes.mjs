import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(path.resolve('backend/package.json'));
const ts = require('typescript');
const METHODS = new Map(['Get', 'Post', 'Put', 'Patch', 'Delete', 'Head', 'Options', 'All'].map(method => [method, method.toUpperCase()]));

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(file) : file.endsWith('.controller.ts') ? [file] : [];
  });
}
function decorators(node) {
  if (!ts.canHaveDecorators(node)) return [];
  return (ts.getDecorators(node) || []).flatMap(decorator => {
    const call = decorator.expression;
    return ts.isCallExpression(call) && ts.isIdentifier(call.expression)
      ? [{ name: call.expression.text, args: call.arguments }]
      : [];
  });
}
function paths(expression) {
  if (!expression) return [''];
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) return [expression.text];
  if (ts.isArrayLiteralExpression(expression)) return expression.elements.flatMap(paths);
  throw new Error(`Dynamic controller path needs explicit inventory support: ${expression.getText()}`);
}
const routes = [];
for (const file of walk('backend/src')) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  for (const declaration of source.statements) {
    if (!ts.isClassDeclaration(declaration)) continue;
    const classDecorators = decorators(declaration);
    const controller = classDecorators.find(d => d.name === 'Controller');
    if (!controller) continue;
    const inheritedRoles = classDecorators.find(d => d.name === 'Roles');
    const inheritedPublic = classDecorators.some(d => d.name === 'Public');
    for (const member of declaration.members) {
      if (!ts.isMethodDeclaration(member)) continue;
      const methodDecorators = decorators(member);
      const roles = methodDecorators.find(d => d.name === 'Roles') || inheritedRoles;
      const pub = inheritedPublic || methodDecorators.some(d => d.name === 'Public');
      for (const decorator of methodDecorators.filter(d => METHODS.has(d.name))) {
        for (const base of paths(controller.args[0])) for (const sub of paths(decorator.args[0])) {
          routes.push({ file, method: METHODS.get(decorator.name), path: `/${[base, sub].filter(Boolean).join('/')}`.replace(/\/+/g, '/'), pub, roles: roles ? roles.args.map(arg => arg.getText(source)).join(', ') : '' });
        }
      }
    }
  }
}
if (process.argv.includes('--check')) {
  const normalize = entries => entries.map(route => JSON.stringify({ ...route, file: route.file.replaceAll('\\', '/') })).sort();
  const expected = normalize(JSON.parse(fs.readFileSync('scripts/backend-routes.json', 'utf8')));
  const actual = normalize(routes);
  if (JSON.stringify(expected) !== JSON.stringify(actual)) {
    console.error('Route inventory is stale. Run node scripts/audit-routes.mjs and commit the result.');
    process.exit(1);
  }
} else {
  fs.writeFileSync('scripts/backend-routes.json', JSON.stringify(routes, null, 1));
}
console.log(`Inventoried ${routes.length} routes from TypeScript decorators, including inherited and multiline permissions.`);
if (process.argv.includes('--verbose')) for (const route of routes) console.log(`${route.method.padEnd(7)} ${route.path} ${route.pub ? 'PUBLIC' : route.roles}`);
