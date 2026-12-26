const { execFileSync } = require('node:child_process');
const { appendFileSync } = require('node:fs');

function isCurrentRelease(expected, remoteResult) {
  if (!/^[a-f0-9]{40}$/.test(expected || '')) throw new Error('A full release SHA is required');
  const match = /^([a-f0-9]{40})\s+refs\/heads\/main$/.exec(remoteResult.trim());
  if (!match) throw new Error('Unable to resolve the main branch');
  return match[1] === expected;
}

if (require.main === module) {
  try {
    const remote = execFileSync('git', ['ls-remote', '--exit-code', 'origin', 'refs/heads/main'], {
      encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'],
    });
    const current = isCurrentRelease(process.env.GITHUB_SHA, remote);
    if (!process.env.GITHUB_OUTPUT) throw new Error('GITHUB_OUTPUT is required');
    appendFileSync(process.env.GITHUB_OUTPUT, 'current=' + current + '\n');
    console.log(current ? 'Release matches main' : 'Skipping deployment because main has advanced');
  } catch (error) {
    console.error('Release head check failed:', error.message);
    process.exitCode = 1;
  }
}

module.exports = { isCurrentRelease };
