// Codemod: rewrite relative import specifiers that do not resolve to canonical
// files that DO exist. Only unresolvable specifiers are touched.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', 'backend', 'src');

// filename base (without extension) -> canonical path relative to src root
const CANONICAL = {
  'organization.entity': 'iam/entities/organization.entity',
  'user.entity': 'iam/entities/user.entity',
  'organization.module': 'iam/iam.module',
  'user.module': 'iam/iam.module',
  'ai-model-registry.entity': 'ai-model-registry/entities/model.entity',
  'supplier-intelligence.service': 'supplier-intelligence/services/supplier-intelligence.service',
  'events.module': 'events/domain-events.module',
  'organization-context.decorator': 'iam/decorators/organization-context.decorator',
  'organization.decorator': 'iam/decorators/organization-context.decorator',
  'current-user.decorator': 'auth/decorators/current-user.decorator',
  'jwt-auth.guard': 'auth/guards/jwt-auth.guard',
  'auth.guard': 'auth/guards/jwt-auth.guard',
  // cross-module service files that actually exist
  'ai-ml-platform.service': 'ai-ml-platform/services/ml-pipeline.service',
  'predictive-analytics-platform.service': 'predictive-analytics-platform/services/predictive-analytics.service',
  'supply-chain-control-tower.service': 'supply-chain-control-tower/services/control-tower.service',
  'cross-module-intelligence.service': 'cross-module-intelligence/services/cross-module-intelligence.service',
  'spend-analytics.service': 'spend-analytics/services/spend-analytics.service',
  'operational-cockpit.service': 'operational-cockpit/operational-cockpit.service',
  'customer-health-scoring.service': 'customer-health-scoring/customer-health-scoring.service',
  'risk-radar.service': 'risk-radar/risk-radar.service',
  'financial-analytics.service': 'financial-analytics/financial-analytics.service',
  'fp-and-a.service': 'financial-analytics/services/fp-and-a.service',
  'bi.service': 'business-intelligence/bi.service',
  'advanced-analytics.service': 'advanced-analytics/advanced-analytics.service',
};

// symbol -> real exported class in the canonical target (import aliasing)
const SYMBOL_ALIAS = {
  'AiMlPlatformService': 'MLPipelineService',
  'PredictiveAnalyticsPlatformService': 'PredictiveAnalyticsService',
  'SupplyChainControlTowerService': 'ControlTowerService',
  'BusinessIntelligenceService': 'BiService',
  'EventsModule': 'DomainEventsModule',
  'OperationalCockpitService': 'OperationalCockpitService',
  'RiskRadarService': 'RiskRadarService',
  'FinancialAnalyticsService': 'FinancialAnalyticsService',
  'CustomerHealthScoringService': 'CustomerHealthScoringService',
  'CrossModuleIntelligenceService': 'CrossModuleIntelligenceService',
  'SpendAnalyticsService': 'SpendAnalyticsService',
  'AdvancedAnalyticsService': 'AdvancedAnalyticsService',
};

function resolveExisting(base) {
  return [base, base + '.ts', base + '.tsx', base + '.d.ts', path.join(base, 'index.ts')]
    .some(c => fs.existsSync(c));
}

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.(ts|tsx|d\.ts)$/.test(e.name)) continue;
    fixFile(p);
  }
}

let total = 0;
function fixFile(file) {
  const src = fs.readFileSync(file, 'utf8');
  // full import statement: import { A, B as C } from './spec';
  const stmtRx = /import\s*\{([^}]+)\}\s*from\s*(['"])(\.[^'"]+)(['"])/g;
  let changed = 0;
  const out = src.replace(stmtRx, (m, names, q1, spec, q2) => {
    const base = path.resolve(path.dirname(file), spec);
    if (resolveExisting(base)) return m;
    const baseName = path.basename(spec);
    if (!CANONICAL[baseName]) return m;
    const target = path.join(root, CANONICAL[baseName]);
    let rel = path.relative(path.dirname(file), target).replace(/\\/g, '/');
    if (!rel.startsWith('.')) rel = './' + rel;
    let nameList = names
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean)
      .map((n) => {
        const parts = n.split(/\s+as\s+/);
        const original = parts[0].trim();
        const local = (parts[1] || original).trim();
        if (SYMBOL_ALIAS[original] && SYMBOL_ALIAS[original] !== original) {
          return `${SYMBOL_ALIAS[original]} as ${local}`;
        }
        return n;
      })
      .join(', ');
    changed++;
    return `import { ${nameList} } from '${rel}';`;
  });
  if (changed > 0) {
    fs.writeFileSync(file, out);
    total += changed;
    console.log(`${file.replace(root, 'src')}: ${changed}`);
  }
}

walk(root);
console.log('TOTAL rewritten:', total);