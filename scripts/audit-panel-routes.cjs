// Compare literal panel API calls with Nest controller routes.
// Dynamic URLs and controller paths built from constants require manual review.
const fs = require('node:fs');
const path = require('node:path');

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
let checked = 0;
let missing = 0;
for (const file of roots.flatMap(files).filter((name) => /\.[jt]sx?$/.test(name))) {
  const source = fs.readFileSync(file, 'utf8');
  for (const match of source.matchAll(/\bapi(Get|Post|Put|Patch|Delete|Upload)\s*(?:<[^\n]*?>)?\s*\(\s*(['"`])([^'"`]+)\2/g)) {
    // A concatenated URL needs data-flow analysis to determine its full path.
    if (source.slice(match.index + match[0].length).trimStart().startsWith('+')) continue;
    const method = match[1] === 'Upload' ? 'POST' : match[1].toUpperCase();
    // Calls also use concatenation, for example '/users/' + member.id.
    // Preserve the dynamic segment when the literal ends at a slash.
    const remainder = source.slice(match.index + match[0].length);
    const literal = match[3].split('?')[0].replace(/\$\{[^}]+\}/g, ':param');
    const url = literal.endsWith('/') && /^\s*\+/.test(remainder)
      ? `${literal}:param`
      : literal;
    if (!url.startsWith('/')) continue;
    checked++;
    if (!routes.some((route) => route.method === method && matches(route.url, url))) {
      const line = source.slice(0, match.index).split('\n').length;
      console.log(`${file}:${line} ${method} ${url}`);
      missing++;
    }
  }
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
