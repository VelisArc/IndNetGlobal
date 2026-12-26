// Check direct admin page reads against the API's declared role guards.
// Conditional requests and shared components still require manual review.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('../backend/node_modules/typescript');

function loadExports(file) {
  const source = fs.readFileSync(file, 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  new Function('exports', code)(exports);
  return exports;
}
const access = loadExports('frontend/src/lib/admin-access.ts');
const roles = loadExports('backend/src/admin/platform-team.constants.ts');
const controller = ts.createSourceFile('admin.controller.ts',
  fs.readFileSync('backend/src/admin/admin.controller.ts', 'utf8'), ts.ScriptTarget.Latest, true);
function decorators(node) {
  return ts.canHaveDecorators(node) ? ts.getDecorators(node) || [] : [];
}
function decoratorCall(node, name) {
  return decorators(node).map(d => d.expression).find(e =>
    ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === name);
}
const endpoints = [];
function collect(node) {
  if (ts.isMethodDeclaration(node)) {
    const get = decoratorCall(node, 'Get');
    const guard = decoratorCall(node, 'Roles');
    if (get && guard) {
      const url = '/private/admin/' + (get.arguments[0]?.text || '');
      const allowed = guard.arguments.flatMap(arg => {
        const name = ts.isSpreadElement(arg) ? arg.expression.getText(controller) : '';
        if (name) return roles[name] || [];
        if (ts.isStringLiteral(arg)) return [arg.text];
        if (ts.isPropertyAccessExpression(arg)) return [arg.name.text.toLowerCase()];
        return [];
      });
      endpoints.push({ url: url.replace(/\/$/, ''), allowed });
    }
  }
  ts.forEachChild(node, collect);
}
collect(controller);
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
function matches(pattern, url) {
  const a = pattern.split('/'), b = url.split('/');
  return a.length === b.length && a.every((part, i) => part.startsWith(':') || b[i].startsWith(':') || part === b[i]);
}
let warnings = 0;
let checked = 0;
for (const file of walk('frontend/src/app/admin').filter(f => /(?:page|dossier)\.tsx$/.test(f))) {
  const page = '/' + path.relative('frontend/src/app', path.dirname(file)).split(path.sep).join('/');
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'apiGet') {
      const arg = node.arguments[0];
      const url = arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg) ? arg.text
        : ts.isTemplateExpression(arg) ? arg.head.text + arg.templateSpans.map(s => ':param' + s.literal.text).join('') : '');
      if (url?.startsWith('/private/admin/')) {
        const endpoint = endpoints.find(e => matches(e.url, url.split('?')[0]));
        if (endpoint) checked++;
        if (endpoint) for (const role of Object.keys(access.ADMIN_ROLE_PATHS)) {
          if (access.canAccessAdminPath(role, page) && !endpoint.allowed.includes(role)) {
            console.log(role + ' can open ' + page + ' but cannot read ' + endpoint.url);
            warnings++;
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
console.log('Admin role access review: ' + checked + ' reads, ' + warnings + ' potential mismatches');
process.exitCode = warnings || !checked ? 1 : 0;
