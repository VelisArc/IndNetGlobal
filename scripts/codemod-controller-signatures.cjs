#!/usr/bin/env node
/**
 * codemod-controller-signatures.cjs
 *
 * Repairs two systematic defects in the generated workspace controllers:
 *
 *  1. TS1016 "A required parameter cannot follow an optional parameter".
 *     NestJS injects every decorator-marked parameter positionally at runtime,
 *     so marking the injected ones (`@Request()`, `@CurrentUser()`, `@Body()`,
 *     `@Headers()`, `@Res()`, `@Ip()`) optional is safe and lets a required
 *     `@Body() dto: X` follow an optional `@Query() q?: T`.
 *
 *  2. Swapped service-call arguments. Generated code emitted
 *        this.service.createX(data, req.user.organizationId, user.id)
 *     while every service in the codebase is
 *        createX(organizationId, data, userId)
 *     because organisation scope is always threaded first.
 *
 * Usage: node scripts/codemod-controller-signatures.cjs <dir|file> [--dry-run]
 */
const fs = require('fs');
const path = require('path');

const INJECTED = [
  'Request', 'CurrentUser', 'CurrentOrg', 'Body', 'Headers', 'Header',
  'Res', 'Response', 'Req', 'Ip', 'Session', 'UploadedFile', 'UploadedFiles',
];

function collectFiles(target) {
  const abs = path.resolve(target);
  if (fs.statSync(abs).isFile()) return [abs];
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.controller\.ts$/.test(e.name)) out.push(p);
    }
  };
  walk(abs);
  return out;
}

const swappableCall = /this\.(\w+)\.([a-zA-Z_]\w*)\(\s*(\w+)\s*,\s*(req\.user(?:\.\w+|\[\w+\])+)\s*,\s*(user\.\w+|req\.user\.\w+)\s*\)/g;

function processFile(file, dryRun) {
  let src = fs.readFileSync(file, 'utf8');
  const before = src;

  // 1. Swapped arguments: (payload, organizationId, userId) -> (organizationId, payload, userId)
  src = src.replace(swappableCall, (m, svc, method, payload, org, actor) => {
    const knownActor = actor.startsWith('user.') || actor.endsWith('sub') || actor.endsWith('id');
    if (!knownActor) return m;
    return `this.${svc}.${method}(${org}, ${payload}, ${actor})`;
  });

  // 2. Optional marker for injected parameters.
  src = src.replace(
    new RegExp(`@(${INJECTED.join('|')})\\(([^)]*)\\)\\s*(\\w+)\\s*:\\s*([^,)]+)(,|,?\\s*\\))`, 'g'),
    (m, dec, decArgs, name, type, tail) => `@${dec}(${decArgs}) ${name}?: ${type}${tail}`,
  );

  if (!dryRun && src !== before) fs.writeFileSync(file, src, 'utf8');
  return src === before ? 0 : 1;
}

const targets = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dryRun = process.argv.includes('--dry-run');
let n = 0;
for (const t of targets) {
  for (const f of collectFiles(t)) {
    const changed = processFile(f, dryRun);
    if (changed) { n++; console.log(`patched  ${path.relative(process.cwd(), f)}`); }
  }
}
console.log(`\n${dryRun ? 'DRY RUN: ' : ''}${n} controller files patched`);