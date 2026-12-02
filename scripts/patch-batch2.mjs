import fs from 'node:fs';

function edit(rel, fn, { optional = false } = {}) {
  const p = `frontend/${rel}`;
  const text = fs.readFileSync(p, 'utf8');
  const next = fn(text);
  if (next === text) {
    if (!optional) console.log(`skip (already applied): ${rel}`);
    return;
  }
  fs.writeFileSync(p, next, 'utf8');
}

function removeTrailingImportBlock(text) {
  const lines = text.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (/^\s*\/\/\s*(Helper icons|Need to import Archive icon)/i.test(lines[i])) {
      let j = i + 1;
      while (j < lines.length && lines[j].trim() === '') j += 1;
      let end = j;
      if (j < lines.length && /^import\s/.test(lines[j].trim())) {
        while (end < lines.length && !/;\s*$/.test(lines[end])) end += 1;
        if (end < lines.length) end += 1;
      }
      lines.splice(i, end - i);
      return lines.join('\n');
    }
  }
  return text;
}

// ------------------------------------------------------------------ api-client
edit('src/lib/api-client/index.ts', (t) => {
  const start = t.indexOf('// Export types');
  if (start < 0) return t;
  const replacement = `// Export types
export type {
  Shipment,
  ShipmentAlert,
  Milestone,
  ShipmentDocument,
  RiskAssessment,
  RiskFactor,
  KPIMetrics,
  CarrierPerformance,
  LanePerformance,
  NetworkNode,
  WeatherAlert,
  CustomsAlert,
  ControlTowerFilters,
} from './control-tower';

export type {
  DecisionInsight,
  ModelPerformance,
  DecisionRequest,
  AlternativeOption,
  AIInsightRequest,
  AIInsightResponse,
  ModelExecutionResult,
} from './ai-decision-intelligence';

export type {
  RiskEvent,
  RiskTimeline,
  EarlyWarning,
  RiskCategory,
  Indicator,
  RiskMetric,
  Threat,
  RiskDashboardData,
  RiskFilters,
} from './risk-radar';

export type {
  DecisionInsight as AIDecisionInsight,
  ModelPerformance as AIModelPerformance,
  DecisionRequest as AIRequest,
} from './ai-decision-intelligence';

export type {
  RiskEvent as RadarRiskEvent,
  EarlyWarning as RadarEarlyWarning,
  RiskCategory as RadarRiskCategory,
} from './risk-radar';
`;
  return t.slice(0, start) + replacement;
});

// ------------------------------------------------------------------- api helpers
edit('src/lib/api.ts', (t) => {
  let next = t;
  if (!next.includes('export const apiClient = api;')) {
    next = next.replace('export { api };', 'export { api };\nexport const apiClient = api;');
  }
  if (!next.includes('export const apiQuery = apiGet;')) {
    next = next.replace(
      /(export async function apiGet<T>\([\s\S]*?\n\}\n)/,
      '$1\nexport const apiQuery = apiGet;\n',
    );
  }
  return next;
});

// ------------------------------------------------------------- lib barrel conflict
edit('src/lib/index.ts', (t) =>
  t.replace(
    "export * from './supply-chain-orchestration';",
    "export * as supplyChainOrchestration from './supply-chain-orchestration';",
  ),
);

// ------------------------------------------------------- retail duplicate DTO
edit('src/lib/retail-commerce/api.ts', (t) => {
  const start = t.indexOf('export interface CreateChannelDto {');
  if (start < 0) return t;
  const end = t.indexOf('}', start);
  if (end < 0) return t;
  return t.slice(0, start) + t.slice(end + 1);
});

// --------------------------------------------------------- ai-ml-platform types
edit('src/lib/ai-ml-platform/types.ts', (t) => {
  if (t.includes('export type CreateMLModelDto')) return t;
  const eol = t.includes('\r\n') ? '\r\n' : '\n';
  const block = [
    '',
    '// ==================== REQUEST DTOs ====================',
    '',
    "export type CreateMLModelDto = Partial<Omit<MLModel, 'id' | 'created_at' | 'updated_at'>> & { name: string; model_type: MLModelType };",
    "export type CreateMLModelVersionDto = Partial<Omit<MLModelVersion, 'id' | 'created_at' | 'updated_at'>> & { model_id: string; version: string };",
    "export type CreateMLExperimentDto = Partial<Omit<MLExperiment, 'id' | 'created_at' | 'updated_at'>> & { name: string; experiment_type: MLExperimentType };",
    "export type CreateMLPipelineDto = Partial<Omit<MLPipeline, 'id' | 'created_at' | 'updated_at'>> & { name: string; pipeline_type: MLPipelineType };",
    "export type CreateMLFeatureGroupDto = Partial<Omit<MLFeatureGroup, 'id' | 'created_at' | 'updated_at'>> & { name: string };",
    "export type CreateMLFeatureDto = Partial<Omit<MLFeature, 'id' | 'created_at' | 'updated_at'>> & { name: string; feature_type: FeatureType };",
    'export type MLPipelineRunDto = Partial<MLPipelineRun> & { pipeline_id: string };',
    'export interface GetFeatureValuesDto {',
    '  feature_ids?: string[];',
    '  entity_ids?: string[];',
    '  limit?: number;',
    '}',
    '',
  ].join(eol);
  return t + eol + block;
});

edit('src/lib/ai-ml-platform/api.ts', (t) =>
  t
    .replace(
      "    const { organizationId, ...versionData } = dto;",
      "    const { organizationId: _dtoOrganizationId, ...versionData } = dto;",
    )
    .replace(
      "    const { organizationId, ...experimentData } = dto;",
      "    const { organizationId: _dtoOrganizationId, ...experimentData } = dto;",
    ),
);

// ------------------------------------------------------------ react-query shim
edit('src/lib/shims/react-query.ts', (t) => {
  let next = t.replace(
    '  invalidateQueries(filters?: { queryKey?: QueryKey }): void {\n    const prefix = filters?.queryKey ? keyOf(filters.queryKey) : null;',
    '  invalidateQueries(filters?: QueryKey | { queryKey?: QueryKey }): void {\n    const queryKey = Array.isArray(filters) ? (filters as QueryKey) : filters?.queryKey;\n    const prefix = queryKey ? keyOf(queryKey) : null;',
  );
  next = next.replace(
    'export function useMutation<TData = any, TError = any, TVariables = any, TContext = any>(\n  options: UseMutationOptions<TData, TError, TVariables, TContext>\n) {',
    `export function useMutation<TData = any, TError = any, TVariables = any, TContext = any>(
  optionsOrFn: UseMutationOptions<TData, TError, TVariables, TContext> | ((variables: TVariables) => Promise<TData>),
  maybeOptions?: Omit<UseMutationOptions<TData, TError, TVariables, TContext>, 'mutationFn'>,
) {
  const options: UseMutationOptions<TData, TError, TVariables, TContext> =
    typeof optionsOrFn === 'function'
      ? { ...(maybeOptions as any), mutationFn: optionsOrFn }
      : optionsOrFn;
  return useMutationImpl<TData, TError, TVariables, TContext>(options);
}

function useMutationImpl<TData = any, TError = any, TVariables = any, TContext = any>(
  options: UseMutationOptions<TData, TError, TVariables, TContext>,
) {`,
  );
  return next;
});

// ---------------------------------------------------------------- antd icons
edit('src/lib/shims/antd-icons.tsx', (t) => {
  if (t.includes('RuleOutlined')) return t;
  const eol = t.includes('\r\n') ? '\r\n' : '\n';
  const block = [
    '',
    "import { Gavel, Loader2, RefreshCw, RotateCcw, Users, Wallet } from 'lucide-react';",
    '',
    "export const RuleOutlined = makeIcon(Gavel, 'RuleOutlined');",
    "export const LoadingOutlined = makeIcon(Loader2, 'LoadingOutlined');",
    "export const RefreshOutlined = makeIcon(RefreshCw, 'RefreshOutlined');",
    "export const RedoOutlined = makeIcon(RotateCcw, 'RedoOutlined');",
    "export const WalletOutlined = makeIcon(Wallet, 'WalletOutlined');",
    "export const MergeUsersOutlined = makeIcon(Users, 'MergeUsersOutlined');",
    '',
  ].join(eol);
  return t + block;
});

// --------------------------------------------------------------- badge variants
edit('src/components/ui/badge.tsx', (t) => {
  if (t.includes('export function badgeVariants')) return t;
  const marker = 'export function getStatusBadge(status: string) {';
  const fn = `export function badgeVariants(band: string): { variant: BadgeProps['variant'] } {
  const normalized = (band || '').toLowerCase();
  if (['healthy', 'excellent', 'low', 'good', 'green'].includes(normalized)) return { variant: 'success' };
  if (['at_risk', 'at-risk', 'high', 'warning', 'amber'].includes(normalized)) return { variant: 'warning' };
  if (['critical', 'churn', 'severe', 'red'].includes(normalized)) return { variant: 'danger' };
  return { variant: 'default' };
}

`;
  return t.replace(marker, fn + marker);
});

// ------------------------------------------------- supply chain orchestration
edit('src/lib/supply-chain-orchestration.ts', (t) => {
  if (t.includes('export const scoListNodes')) return t;
  const eol = t.includes('\r\n') ? '\r\n' : '\n';
  const block = [
    '',
    '// ============================================================================',
    '// Backwards-compatible aliases used by the orchestration dashboards.',
    '// ============================================================================',
    '',
    "export type CreateSupplyChainOrchestrationDto = Omit<SupplyChainOrchestration, 'id' | 'organizationId' | 'orchestrationId' | 'status' | 'createdAt' | 'updatedAt' | 'startedBy' | 'stoppedBy' | 'lastRunAt' | 'completedAt' | 'failureReason'> & {",
    '  orchestrationId?: string;',
    '  status?: OrchestrationStatus;',
    '};',
    '',
    'export const scoListNodes = listNodes;',
    'export const scoListEvents = listEvents;',
    'export const scoListOrchestrations = listOrchestrations;',
    '',
  ].join(eol);
  return t + block;
});

// ------------------------------------------------------------- useOrganization
edit('src/hooks/use-org-id.ts', (t) =>
  t.replace(
    '  return {\n    orgId: organization_id,\n    user,\n    isAuthenticated: !!user?.id,\n  };',
    '  return {\n    orgId: organization_id,\n    organizationId: organization_id,\n    user,\n    isAuthenticated: !!user?.id,\n  };',
  ),
);

// ------------------------------------------------------------- duplicate names
edit('src/components/supply-chain/ControlTowerDashboard.tsx', (t) =>
  t.replace('  TrendingUp,\n', '  TrendingUp,\n  TrendingDown,\n'),
);

edit('src/components/ai/DecisionIntelligenceDashboard.tsx', (t) =>
  removeTrailingImportBlock(t).replace('\n  Badge,\n  BadgeCheck,', '\n  BadgeCheck,'),
);

edit('src/components/risk/RiskRadarDashboard.tsx', (t) =>
  removeTrailingImportBlock(t).replace('\n  Badge,\n  BadgeCheck,', '\n  BadgeCheck,'),
);

edit('src/components/backup-recovery/BackupRecoveryDashboard.tsx', (t) =>
  t.replace('\n  Badge,\n', '\n'),
);

edit('src/app/workspace/feature-targeting/page.tsx', (t) => removeTrailingImportBlock(t));

edit('src/app/workspace/travel/page.tsx', (t) =>
  t.replace(
    '  // Claim fields\n  trip_start: string;\n  trip_end: string;\n',
    '  // Claim fields\n',
  ),
);

edit('src/app/workspace/compensation-benefits/page.tsx', (t) =>
  t.replace(
    '  benefit_currency: string;\n  is_active: string;\n  eligibility_rule: string;',
    '  benefit_currency: string;\n  eligibility_rule: string;',
  ),
);

console.log('patched batch 2');
