const fs = require('fs');

const file = 'frontend/src/components/sidebar.tsx';
let src = fs.readFileSync(file, 'utf8');
const nl = src.includes('\r\n') ? '\r\n' : '\n';

const navAnchor = "      { href: '/workspace/ai-negotiation', label: 'AI Procurement Negotiation', icon: Scale }," + nl;
const navEntries = [
  "      { href: '/workspace/analytics-engine', label: 'Analytics Engine', icon: BarChart3 },",
  "      { href: '/workspace/ai-agent-orchestration', label: 'AI Agent Orchestration', icon: Bot },",
  "      { href: '/workspace/integration-marketplace', label: 'Integration Marketplace', icon: Store },",
  "      { href: '/workspace/siem', label: 'Security Operations (SIEM)', icon: ShieldAlert },",
  "      { href: '/workspace/white-label', label: 'White-Label Platform', icon: Globe },",
].join(nl) + nl;

if (!src.includes("'/workspace/siem'")) {
  if (!src.includes(navAnchor)) throw new Error('navigation anchor not found');
  src = src.replace(navAnchor, navAnchor + navEntries);
}

const flagAnchor = "  '/workspace/customer-portal': appConfig.features.enableProcurement," + nl;
const flagEntries = [
  "  '/workspace/analytics-engine': appConfig.features.enableAnalytics,",
  "  '/workspace/ai-agent-orchestration': true,",
  "  '/workspace/integration-marketplace': true,",
  "  '/workspace/siem': true,",
  "  '/workspace/white-label': true,",
].join(nl) + nl;

if (!src.includes("'/workspace/siem': true")) {
  if (src.includes(flagAnchor)) {
    src = src.replace(flagAnchor, flagAnchor + flagEntries);
  } else {
    // Fall back to the last known featureFlagMap entry.
    const fallback = "  '/workspace/rebates': appConfig.features.enableProcurement," + nl;
    if (!src.includes(fallback)) throw new Error('feature flag anchor not found');
    src = src.replace(fallback, fallback + flagEntries);
  }
}

fs.writeFileSync(file, src, 'utf8');
console.log('sidebar navigation and feature flags patched');