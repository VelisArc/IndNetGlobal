#!/usr/bin/env node
/**
 * Cross-platform build wrapper that gives Node a predictable heap.
 *
 * Next.js production builds for this app exceed Node's default old-space limit
 * on Windows/macOS, which surfaced as `FATAL ERROR: Zone Allocation failed`.
 * This wrapper spawns the requested command with `--max-old-space-size` set
 * (4096 MB by default) without requiring the caller to know about NODE_OPTIONS
 * quoting differences between PowerShell, cmd and POSIX shells.
 *
 * Usage:
 *   node scripts/with-heap.mjs next build
 *   node scripts/with-heap.mjs opennextjs-cloudflare build --config worker.wrangler.jsonc
 *
 * Override the heap with NEXT_BUILD_MAX_OLD_SPACE_MB or --heap=<mb>.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

const nodeOptions = (process.env.NODE_OPTIONS || '').trim();
const existingHeap = /--max-old-space-size(?:=|\s+)(\d+)/.exec(nodeOptions);
let heapMb = Number(process.env.NEXT_BUILD_MAX_OLD_SPACE_MB || existingHeap?.[1] || 4096);
const heapFlagIndex = args.findIndex((arg) => arg.startsWith('--heap='));
if (heapFlagIndex !== -1) {
  heapMb = Number(args[heapFlagIndex].slice('--heap='.length));
  args.splice(heapFlagIndex, 1);
}
if (!Number.isSafeInteger(heapMb) || heapMb < 1024) {
  console.error('with-heap: heap size must be an integer of at least 1024 MB');
  process.exit(2);
}

if (!args.length) {
  console.error('with-heap: expected a command, e.g. `node scripts/with-heap.mjs next build`');
  process.exit(2);
}

function withHeap(nodeOptions) {
  const current = (nodeOptions || '').trim();
  const withoutHeap = current.replace(/(?:^|\s)--max-old-space-size(?:=|\s+)\d+(?=\s|$)/g, ' ').trim();
  const heap = `--max-old-space-size=${heapMb}`;
  return `${withoutHeap} ${heap}`.trim();
}

const env = {
  ...process.env,
  NODE_OPTIONS: withHeap(process.env.NODE_OPTIONS),
  NEXT_TELEMETRY_DISABLED: process.env.NEXT_TELEMETRY_DISABLED || '1',
  // Next 15.5's single-CPU build worker path can fail with
  // `ENOENT: .next/server/pages-manifest.json` on Windows; two workers are
  // stable and still bounded for low-memory machines.
  NEXT_BUILD_CPUS: process.env.NEXT_BUILD_CPUS || '2',
};

const [command, ...commandArgs] = args;

/** Resolve a dependency binary without relying on shell PATH quirks. */
function resolveLocalBin(name) {
  const candidates =
    process.platform === 'win32'
      ? [
          join(projectRoot, 'node_modules', '.bin', `${name}.cmd`),
          join(projectRoot, 'node_modules', '.bin', `${name}`),
        ]
      : [join(projectRoot, 'node_modules', '.bin', name)];
  return candidates.find((candidate) => existsSync(candidate));
}

let spawnCommand = command;
let spawnArgs = commandArgs;
let useShell = false;

if (command === 'next') {
  const nextBin = join(projectRoot, 'node_modules', 'next', 'dist', 'bin', 'next');
  if (!existsSync(nextBin)) {
    console.error('with-heap: Next.js is not installed (node_modules/next missing). Run `npm ci` first.');
    process.exit(1);
  }
  spawnCommand = process.execPath;
  spawnArgs = [`--max-old-space-size=${heapMb}`, nextBin, ...commandArgs];
} else if (command === 'opennextjs-cloudflare') {
  // Resolve the CLI entry directly so a workspace path containing spaces does
  // not break cmd.exe argument joining.
  const cliEntry = join(
    projectRoot,
    'node_modules',
    '@opennextjs',
    'cloudflare',
    'dist',
    'cli',
    'index.js',
  );
  if (!existsSync(cliEntry)) {
    console.error('with-heap: @opennextjs/cloudflare is not installed. Run `npm ci` first.');
    process.exit(1);
  }
  spawnCommand = process.execPath;
  spawnArgs = [`--max-old-space-size=${heapMb}`, cliEntry, ...commandArgs];
} else if (command === 'eslint') {
  // Invoke the JavaScript entry point directly to preserve arguments on Windows.
  const cliEntry = join(projectRoot, 'node_modules', 'eslint', 'bin', 'eslint.js');
  if (!existsSync(cliEntry)) {
    console.error('with-heap: ESLint is not installed. Run npm ci first.');
    process.exit(1);
  }
  spawnCommand = process.execPath;
  spawnArgs = [`--max-old-space-size=${heapMb}`, cliEntry, ...commandArgs];
} else {
  const localBin = resolveLocalBin(command);
  if (localBin) {
    spawnCommand =
      process.platform === 'win32' && localBin.endsWith('.cmd')
        ? `"${localBin}"`
        : localBin;
    // .cmd scripts are executed through the shell on Windows.
    useShell = process.platform === 'win32' && localBin.endsWith('.cmd');
  } else {
    useShell = process.platform === 'win32';
  }
}

const child = spawn(spawnCommand, spawnArgs, {
  cwd: projectRoot,
  env,
  stdio: 'inherit',
  shell: useShell,
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (!child.killed) child.kill(signal);
  });
}

child.on('error', (error) => {
  console.error(`with-heap: failed to start ${command}: ${error.message}`);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    console.error(`with-heap: ${command} terminated by ${signal}`);
    process.exit(1);
  }
  process.exit(code ?? 0);
});
