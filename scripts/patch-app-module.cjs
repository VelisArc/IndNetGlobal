const fs = require('fs');

const file = 'backend/src/app.module.ts';
let src = fs.readFileSync(file, 'utf8');
const nl = src.includes('\r\n') ? '\r\n' : '\n';

const modules = [
  ['RealtimeAnalyticsEngineModule', './realtime-analytics-engine/realtime-analytics-engine.module'],
  ['SecuritySiemModule', './security-siem/security-siem.module'],
  ['WhiteLabelPlatformModule', './white-label-platform/white-label-platform.module'],
  ['IntegrationMarketplaceModule', './integration-marketplace/integration-marketplace.module'],
];

let importsAdded = 0;
let registrationsAdded = 0;

for (const [name, path] of modules) {
  if (!new RegExp(`import \\{ ${name} \\}`).test(src)) {
    // Insert before the AppModule decorator.
    src = src.replace('@Module({', `import { ${name} } from '${path}';${nl}@Module({`);
    importsAdded++;
  }
  if (!new RegExp(`\\b${name}\\b`).test(src.split('imports: [')[1] || '')) {
    src = src.replace(
      '    // Expansion cycle — credit control, marketing automation, lot genealogy, usage billing',
      `    // Expansion cycle — analytics engine, SIEM, white-label and integrations${nl}` +
        modules.filter(([n]) => new RegExp(`import \\{ ${n} \\}`).test(src)).map(([n]) => `    ${n},`).join(nl) + nl +
        '    // Expansion cycle — credit control, marketing automation, lot genealogy, usage billing',
    );
  }
}

// Normalise the registration block: ensure each of the four appears exactly once.
const marker = '    // Expansion cycle — analytics engine, SIEM, white-label and integrations' + nl;
if (src.includes(marker)) {
  const before = src.slice(0, src.indexOf(marker));
  const after = src.slice(src.indexOf(marker));
  // Remove duplicate lines from the previously inserted block only.
  const nextMarker = after.indexOf('    // Expansion cycle — credit control');
  if (nextMarker > 0) {
    const block = after.slice(marker.length, nextMarker);
    const lines = [...new Set(block.split(nl).map((l) => l.trim()).filter(Boolean))];
    src = before + marker + lines.map((l) => `    ${l}`).join(nl) + nl + after.slice(nextMarker);
  }
}

for (const [name] of modules) {
  if (new RegExp(`\\b${name}\\b,`).test(src.split('imports: [')[1] || '')) registrationsAdded++;
}

fs.writeFileSync(file, src, 'utf8');
console.log(`imports added: ${importsAdded}; modules registered: ${registrationsAdded}/4`);