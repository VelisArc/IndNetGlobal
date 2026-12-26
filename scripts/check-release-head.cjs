const { execFileSync, spawnSync } = require('node:child_process');
const { appendFileSync } = require('node:fs');

function isEligibleRelease({ expected, head, live, mode }, isAncestor) {
  for (const sha of [expected, head, live]) {
    if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha)) throw new Error('A full release SHA is required');
  }
  if (!['backend', 'frontend'].includes(mode)) throw new Error('Invalid release mode');
  if (!isAncestor(expected, head)) return false;
  // A serialized workflow may advance production along main while newer
  // commits are being tested. Never move production backwards.
  return mode === 'frontend' ? live === expected : isAncestor(live, expected);
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function isAncestor(older, newer) {
  const result = spawnSync('git', ['merge-base', '--is-ancestor', older, newer], { timeout: 30000 });
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  throw new Error('Unable to establish release ancestry');
}

async function main() {
  if (!process.env.GITHUB_OUTPUT) throw new Error('GITHUB_OUTPUT is required');
  const shallow = git(['rev-parse', '--is-shallow-repository']) === 'true';
  git(['fetch', '--no-tags', ...(shallow ? ['--unshallow'] : []), 'origin', 'refs/heads/main']);
  const head = git(['rev-parse', 'FETCH_HEAD']);
  const response = await fetch('https://api.indnet.in/healthz', { signal: AbortSignal.timeout(15000), cache: 'no-store' });
  if (!response.ok) throw new Error('Production health check failed');
  const live = (await response.json()).commit;
  const eligible = isEligibleRelease({ expected: process.env.GITHUB_SHA, head, live, mode: process.argv[2] }, isAncestor);
  appendFileSync(process.env.GITHUB_OUTPUT, 'current=' + eligible + '\n');
  console.log(eligible ? 'Release advances production safely' : 'Skipping ineligible release');
}

if (require.main === module) main().catch(error => {
  console.error('Release eligibility check failed:', error.message);
  process.exitCode = 1;
});

module.exports = { isEligibleRelease };
