import fs from 'node:fs';
import path from 'node:path';
import { buildCleanupSql } from './cleanup-sql.mjs';

function countBy(results, status) {
  return results.filter((item) => item.status === status).length;
}

function suiteRows(results) {
  const suites = new Map();
  for (const result of results) {
    if (!suites.has(result.suite)) {
      suites.set(result.suite, { suite: result.suite, pass: 0, fail: 0, skip: 0, warn: 0, ms: 0 });
    }
    const row = suites.get(result.suite);
    row[result.status] = (row[result.status] || 0) + 1;
    row.ms += result.ms || 0;
  }
  return [...suites.values()];
}

export function writeReport({ config, shared, startedAt, outDir }) {
  fs.mkdirSync(outDir, { recursive: true });
  const results = shared.results;
  const failures = results.filter((item) => item.status === 'fail');
  const skips = results.filter((item) => item.status === 'skip');
  const warnings = results.filter((item) => item.status === 'warn');
  const totals = {
    pass: countBy(results, 'pass'),
    fail: failures.length,
    skip: skips.length,
    warn: warnings.length,
    total: results.length,
    durationMs: Date.now() - startedAt,
  };

  const cleanup = buildCleanupSql(shared.dbCleanup);
  const cleanupFile = path.join(outDir, 'cleanup.sql');
  fs.writeFileSync(
    cleanupFile,
    `-- QA fixture cleanup for marker ${config.marker}\n${cleanup.sql}\n`,
  );

  const payload = {
    generated_at: new Date().toISOString(),
    marker: config.marker,
    api_base: config.apiBase,
    workspace_email: config.userEmail || null,
    org_id: config.orgId || null,
    platform_suite: Boolean(shared.platformAvailable),
    totals,
    coverage: shared.coverage,
    failures,
    warnings,
    skips,
    suites: suiteRows(results),
    results,
    cleanup_tables: cleanup.tables,
  };

  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(payload, null, 2));

  const lines = [];
  lines.push('# IndNetGlobal API QA report');
  lines.push('');
  lines.push(`- Generated: ${payload.generated_at}`);
  lines.push(`- Marker: \`${config.marker}\``);
  lines.push(`- API: ${config.apiBase}`);
  lines.push(`- Workspace: ${config.userEmail || 'n/a'} (\`${config.orgId || 'n/a'}\`)`);
  lines.push(`- Platform suite: ${shared.platformAvailable ? 'enabled' : 'waiting for QA_PLATFORM_API_KEY'}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`| Pass | Fail | Skip | Warn | Total | Duration |`);
  lines.push(`| ---: | ---: | ---: | ---: | ---: | ---: |`);
  lines.push(
    `| ${totals.pass} | ${totals.fail} | ${totals.skip} | ${totals.warn} | ${totals.total} | ${(totals.durationMs / 1000).toFixed(1)}s |`,
  );
  lines.push('');

  const sweep = shared.coverage.routeSweep;
  if (sweep) {
    lines.push('## Route sweep');
    lines.push('');
    lines.push(`- Authenticated inventory routes: ${sweep.authenticatedRoutes}`);
    lines.push(`- Routes exercised (reads): ${sweep.exercised}`);
    lines.push(`- Server errors (5xx): ${sweep.serverErrors}`);
    lines.push(`- Auth failures (401): ${sweep.unauthorized}`);
    lines.push(`- Role/scope gated (403): ${sweep.forbidden}`);
    lines.push(`- Not found / validation (4xx): ${sweep.clientErrors}`);
    lines.push(`- Mutations covered by workflow suites: ${sweep.mutationsCovered ?? 'n/a'}`);
    lines.push('');
  }

  lines.push('## Suites');
  lines.push('');
  lines.push('| Suite | Pass | Fail | Skip | Warn | Time |');
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
  for (const row of suiteRows(results)) {
    lines.push(
      `| ${row.suite} | ${row.pass} | ${row.fail} | ${row.skip} | ${row.warn} | ${(row.ms / 1000).toFixed(1)}s |`,
    );
  }
  lines.push('');

  if (failures.length) {
    lines.push('## Failures');
    lines.push('');
    for (const failure of failures) {
      lines.push(`### ${failure.suite} — ${failure.name}`);
      lines.push('');
      lines.push(`- HTTP: ${failure.httpStatus ?? 'n/a'}${failure.requestId ? ` · request ${failure.requestId}` : ''}`);
      lines.push(`- Detail: ${failure.detail || ''}`);
      lines.push('');
    }
  }

  if (warnings.length) {
    lines.push('## Warnings');
    lines.push('');
    for (const warning of warnings) {
      lines.push(`- **${warning.suite} / ${warning.name}**: ${warning.detail || ''}`);
    }
    lines.push('');
  }

  if (skips.length) {
    lines.push('## Skipped');
    lines.push('');
    for (const skip of skips) {
      lines.push(`- **${skip.suite} / ${skip.name}**: ${skip.detail || ''}`);
    }
    lines.push('');
  }

  lines.push('## Cleanup');
  lines.push('');
  lines.push(`Fixtures that lack a DELETE endpoint: \`${cleanupFile}\` (${cleanup.tables.length} tables).`);
  lines.push('');

  const reportPath = path.join(outDir, 'REPORT.md');
  fs.writeFileSync(reportPath, lines.join('\n'));
  fs.writeFileSync(path.join(outDir, 'latest.json'), JSON.stringify(payload, null, 2));

  return { reportPath, payload, cleanupFile };
}
