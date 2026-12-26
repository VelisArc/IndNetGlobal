// Check the owner registry against actual Nest routes and sidebar destinations.
// Runtime role metadata is checked by the coverage API and its unit tests.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('../backend/node_modules/typescript');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
function normalize(value) {
  return ('/' + value).replace(/\/+/g, '/').replace(/^\/api\/v1(?=\/|$)/, '')
    .replace(/\/$/, '').replace(/:[A-Za-z0-9_]+/g, ':param') || '/';
}
function decorator(node, name) {
  return (ts.canHaveDecorators(node) ? ts.getDecorators(node) || [] : [])
    .map(d => d.expression).find(e => ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === name);
}
function literals(node) {
  if (!node) return [''];
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(literals);
  return [];
}
const routes = new Set();
for (const file of walk('backend/src').filter(f => f.endsWith('.controller.ts'))) {
  const ast = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  for (const cls of ast.statements.filter(ts.isClassDeclaration)) {
    const controller = decorator(cls, 'Controller');
    if (!controller) continue;
    for (const member of cls.members.filter(ts.isMethodDeclaration)) {
      for (const method of ['Get', 'Post', 'Put', 'Patch', 'Delete']) {
        const action = decorator(member, method);
        if (!action) continue;
        for (const base of literals(controller.arguments[0])) for (const suffix of literals(action.arguments[0]))
          routes.add(method.toUpperCase() + ' ' + normalize(base + '/' + suffix));
      }
    }
  }
}
const registrySource = fs.readFileSync('backend/src/admin/owner-capabilities.registry.ts', 'utf8');
const compiled = ts.transpileModule(registrySource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const registry = {};
new Function('exports', compiled)(registry);
const pages = registry.OWNER_CAPABILITIES;
const sidebar = fs.readFileSync('frontend/src/components/sidebar.tsx', 'utf8');
const nav = [...sidebar.matchAll(/href:\s*'(\/admin(?:\/[^']*)?)'/g)].map(m => m[1]);
const registeredPages = new Set(pages.map(page => page.path));
let errors = 0;
function fail(message) { console.error(message); errors++; }
for (const href of new Set(nav)) if (!registeredPages.has(href)) fail('Unregistered navigation page: ' + href);
for (const page of pages) {
  const file = path.join('frontend/src/app', page.path, 'page.tsx');
  if (!fs.existsSync(file)) fail('Missing page: ' + page.path);
  for (const [method, url] of page.routes)
    if (!routes.has(method + ' ' + normalize(url))) fail(page.path + ' references missing ' + method + ' ' + url);
  if (!fs.existsSync(file)) continue;
  // Direct literal and template calls must also appear in the page's register.
  // Calls through variables and shared components are checked by the route audit.
  const ast = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const listed = new Set(page.routes.map(([method, url]) => method + ' ' + normalize(url)));
  function urlPart(node) {
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isTemplateExpression(node))
      return node.head.text + node.templateSpans.map(span => ':param' + span.literal.text).join('');
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken)
      return urlPart(node.left) + urlPart(node.right);
    return ':param';
  }
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.arguments[0]) {
      const method = /^api(Get|Post|Put|Patch|Delete|Upload)$/.exec(node.expression.text)?.[1];
      const url = urlPart(node.arguments[0]).split('?')[0];
      if (method && url.startsWith('/')) {
        const key = (method === 'Upload' ? 'POST' : method.toUpperCase()) + ' ' + normalize(url);
        if (!listed.has(key)) fail(page.path + ' has an unlisted direct call: ' + key);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
}
console.log('Owner panel audit: ' + pages.length + ' pages, ' +
  pages.reduce((n, p) => n + p.routes.length, 0) + ' routes, ' + errors + ' errors.');
process.exitCode = errors ? 1 : 0;
