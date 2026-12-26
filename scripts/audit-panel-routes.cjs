// Compare literal panel API calls with Nest controller routes.
// Dynamic URLs and controller paths built from constants require manual review.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('../backend/node_modules/typescript');

function files(root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const name = path.join(root, entry.name);
    return entry.isDirectory() ? files(name) : [name];
  });
}

const routes = [];
for (const file of files('backend/src').filter((name) => name.endsWith('.controller.ts'))) {
  const source = fs.readFileSync(file, 'utf8');
  const controllers = [...source.matchAll(/@Controller\(\s*['"]([^'"]*)['"]\s*\)/g)];
  for (let i = 0; i < controllers.length; i++) {
    const controller = controllers[i];
    const body = source.slice(controller.index + controller[0].length, controllers[i + 1]?.index);
    for (const match of body.matchAll(/@(Get|Post|Put|Patch|Delete)\(\s*(?:['"]([^'"]*)['"])?\s*\)/g)) {
      const base = controller[1].replace(/^\/?api\/v\d+\/?/, '');
      const url = '/' + [base, match[2]].filter(Boolean).join('/');
      routes.push({ method: match[1].toUpperCase(), url, file });
    }
  }
}

function matches(route, url) {
  const a = route.split('/').filter(Boolean);
  const b = url.split('/').filter(Boolean);
  return a.length === b.length && a.every((part, i) =>
    part.startsWith(':') || b[i].startsWith(':') || part === b[i]);
}

const roots = ['frontend/src/app/admin', 'frontend/src/app/workspace'];
// Include shared components and helpers imported by panel pages.
const panelFiles = new Set(roots.flatMap(files).filter(name => /\.[jt]sx?$/.test(name)));
for (const file of panelFiles) {
  const source = fs.readFileSync(file, 'utf8');
  for (const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"]([^'"]+)['"]/g)) {
    const specifier = match[1];
    const base = specifier.startsWith('@/') ? path.join('frontend/src', specifier.slice(2))
      : specifier.startsWith('.') ? path.join(path.dirname(file), specifier) : null;
    if (!base) continue;
    const resolved = [base, ...['.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx']
      .map(extension => base + extension)].find(candidate =>
      fs.existsSync(candidate) && fs.statSync(candidate).isFile() && /\.[jt]sx?$/.test(candidate));
    if (resolved) panelFiles.add(resolved);
  }
}
let checked = 0;
let missing = 0;
function urlPart(node) {
  if (!node) return ':param';
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isParenthesizedExpression(node)) return urlPart(node.expression);
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken)
    return urlPart(node.left) + urlPart(node.right);
  if (ts.isTemplateExpression(node))
    return node.head.text + node.templateSpans.map(span => urlPart(span.expression) + span.literal.text).join('');
  if (ts.isConditionalExpression(node) && urlPart(node.whenTrue).startsWith('?')) return '?';
  return ':param';
}
for (const file of panelFiles) {
  const source = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.arguments.length) {
      const methodName = /^api(Get|Post|Put|Patch|Delete|Upload)$/.exec(node.expression.text)?.[1];
      const url = urlPart(node.arguments[0]).split('?')[0];
      if (methodName && url.startsWith('/')) {
        const method = methodName === 'Upload' ? 'POST' : methodName.toUpperCase();
        checked++;
        if (!routes.some(route => route.method === method && matches(route.url, url))) {
          const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
          console.log(`${file}:${line} ${method} ${url}`);
          missing++;
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
}
console.log(`Checked ${checked} calls against ${routes.length} routes, ${missing} unmatched.`);
if (missing) process.exitCode = 1;

// Every role allowlist entry must resolve to an actual admin page.
const access = fs.readFileSync('frontend/src/lib/admin-access.ts', 'utf8');
for (const match of access.matchAll(/'(\/admin(?:\/[^']+)?)'/g)) {
  const page = path.join('frontend/src/app', match[1], 'page.tsx');
  if (!fs.existsSync(page)) {
    console.error(`Missing admin page for role allowlist: ${match[1]}`);
    process.exitCode = 1;
  }
}
if (missing) process.exitCode = 1;
