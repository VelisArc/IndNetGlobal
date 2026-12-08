// Writes per-group error-line files from current-tsc-errors.txt.
// Usage: node split-errors.js
const fs = require('fs');

const lines = fs.readFileSync(__dirname + '/../current-tsc-errors.txt', 'utf8')
  .split(/\r?\n/).filter(l => /error TS\d+/.test(l));

const GROUPS = {
  g1: ['intelligence-hub', 'third-party-risk-management', 'ai-agent-swarm', 'payroll-management', 'ai-ml-platform-advanced'],
  g2: ['predictive-intelligence', 'business-continuity-management', 'streaming-analytics', 'joint-venture', 'ai-ml-platform'],
  g3: ['ai-content-generation', 'cross-module-intelligence-engine', 'cross-module-intelligence', 'predictive-risk-intelligence', 'compliance-management'],
  g4: ['advanced-document-intelligence', 'contract-intelligence-platform', 'advanced-workflow-orchestration', 'integration-marketplace', 'iam'],
  g5: ['auth', 'api-gateway-advanced', 'integration-hub-advanced', 'supply-chain-digital-twin', 'workflow-engine', 'iot-edge-computing'],
  g6: ['quantum-optimization', 'federated-learning', 'privacy-enhancing-tech', 'supplier-collaboration-network', 'carbon-science-targets', 'chaos-engineering-framework', 'multi-tenant-billing-platform', 'compliance-automation-engine'],
  g7: ['einvoicing-compliance-engine', 'automl', 'autonomous-supply-chain-orchestrator', 'data-product-marketplace', 'process-mining-advanced', 'realtime-analytics-engine', 'supplier-diversity'],
  g8: ['autonomous-procurement', 'data-quality-observability', 'risk-management', 'business-rules-engine', 'cpm-advanced-planning', 'graphql-federation-gateway', 'intelligent-document-pipeline', 'realtime-collaboration-engine', 'smart-contract-management', 'integration-hub', 'cross-module-intelligence-hub', 'hazardous-materials', 'i18n-localization-platform', 'advanced-spend-intelligence', 'ai-business-rules', 'api-federation', 'api-gateway', 'blockchain-smart-contract-audit', 'cloud-finops', 'delegation-authority', 'master-data-management', 'treasury-payment-factory', 'data-import', 'event-sourcing', 'ai-agent-marketplace', 'recruiting', 'cash-pooling', 'event-store', 'graphql', 'ml-feature-store-advanced', 'multi-cloud-orchestration', 'natural-language-query-engine', 'revenue-forecasting', 'revenue-leakage', 'saga-orchestration', 'supply-chain-scenario-planner', 'consignment-inventory', 'golden-record', 'prm', 'quality-operations-center', 'semantic-reasoning', 'advanced-analytics-dashboard', 'advanced-risk-analytics', 'ai-multi-agent-orchestration', 'ai-red-teaming', 'cash-flow-forecasting', 'cold-chain-management', 'digital-twin-simulation-engine', 'nature-risk', 'quantum-ready-crypto', 'universal-protocol-adapters', 'automated-reconciliation', 'b2b-commerce-checkout', 'digital-twin-simulation', 'dynamic-supply-chain-optimizer', 'equity-management', 'feature-flagging', 'feature-targeting', 'financial-close', 'iot-edge', 'key-vault', 'managed-file-transfer', 'mro-spare-parts', 'predictive-maintenance-ml', 'price-waterfall', 'real-time-streaming-analytics', 'rpa-orchestration', 'supply-chain-risk-modeling', 'advanced-bi-platform', 'ai-agent-execution-engine', 'ai-anomaly-detection', 'api-monetization', 'cbam-compliance', 'esg-intelligence-platform', 'event-streaming-platform-v2', 'integration-connectors-library', 'ml-explainability', 'skills-intelligence', 'universal-data-fabric', 'zero-trust-network-access', 'ai-financial-planning', 'api-design-testing', 'autonomous-operations', 'bank-payment-hub', 'blockchain-escrow-payments', 'customer-success', 'denied-party-screening', 'digital-twin-orchestrator', 'digital-twin', 'embedded-reporting', 'franchise', 'grants-management', 'healthcare-compliance', 'iot-digital-twin', 'job-costing', 'mdm', 'product-carbon-footprint', 'quality', 'scim', 'smart-integration-hub', 'status-page', 'supplier-risk-intelligence', 'time-tracking', 'unified-analytics'],
};

for (const [name, mods] of Object.entries(GROUPS)) {
  const set = new Set(mods);
  const own = lines.filter(l => {
    const m = /^backend\/src\/([^/]+)\//.exec(l);
    return m && set.has(m[1]);
  });
  fs.writeFileSync(`${__dirname}/../errors-${name}.txt`, own.join('\n') + '\n');
  console.log(name, own.length);
}