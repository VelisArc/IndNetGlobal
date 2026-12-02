import fs from 'node:fs';

function edit(rel, fn) {
  const p = `frontend/${rel}`;
  const text = fs.readFileSync(p, 'utf8');
  const next = fn(text);
  if (next === text) throw new Error(`no change: ${rel}`);
  fs.writeFileSync(p, next, 'utf8');
}

// 1. ai-anomaly-detection: import anomalyCreateRule from lib/api
edit('src/app/workspace/ai-anomaly-detection/page.tsx', (t) => {
  const m = t.match(/import \{([^}]*)\} from '@\/lib\/api';/);
  if (!m) throw new Error('api import not found');
  if (m[1].includes('anomalyCreateRule')) return t;
  return t.replace(m[0], m[0].replace('{', '{ anomalyCreateRule,'));
});

// 2. ATP: implement the calculateAtp handler
edit('src/app/workspace/atp/page.tsx', (t) => {
  const marker = '  useEffect(() => {\n    fetchData();\n  }, [fetchData]);';
  const alt = marker.replaceAll('\n', '\r\n');
  const useMarker = t.includes(marker) ? marker : alt;
  const eol = t.includes('\r\n') ? '\r\n' : '\n';
  const fn = [
    '',
    '  const calculateAtp = async () => {',
    '    if (!calcItemId) {',
    "      toast.error('Select an item to calculate ATP');",
    '      return;',
    '    }',
    '    try {',
    '      const result = await apiPost<any>(\'/api/v1/private/atp/calculate\', {',
    '        itemId: calcItemId,',
    '        warehouseId: calcWarehouseId || undefined,',
    '        horizon: \'daily\',',
    '      });',
    '      setAtpResult(result);',
    "      toast.success('ATP/CTP calculated');",
    '      await fetchData();',
    '    } catch (err) {',
    '      toast.error(apiErrorMessage(err));',
    '    }',
    '  };',
    '',
  ].join(eol);
  return t.replace(useMarker, useMarker + eol + fn);
});

// 3. MDM: add the missing modal state
edit('src/app/workspace/mdm/page.tsx', (t) => {
  const eol = t.includes('\r\n') ? '\r\n' : '\n';
  const marker = '  const [activeTab, setActiveTab] = useState(\'golden\');';
  return t.replace(
    marker,
    marker +
      eol +
      '  const [showRecordModal, setShowRecordModal] = useState(false);' +
      eol +
      '  const [showMergeModal, setShowMergeModal] = useState<GoldenRecord | null>(null);',
  );
});

// 4. MLOps: consistent setter name
edit('src/app/workspace/mlops-platform/page.tsx', (t) =>
  t.replaceAll('setABTestForm', 'setAbTestForm'),
);

// 5. Treasury: remove the dangling reset for a non-existent selection state
edit('src/app/workspace/treasury-payment-factory/page.tsx', (t) =>
  t.replace(/\s*setSelected\(null\);/, ''),
);

// 6. Permission templates: use the handlers that actually exist
edit('src/components/advanced-iam/permission-templates-tab.tsx', (t) =>
  t
    .replace('onClick={() => editTemplate(template)}', 'onClick={() => setEditingTemplate(template)}')
    .replace('onClick={() => deleteTemplate(template)}', 'onClick={() => handleDelete(template.id)}')
    .replace('onClick={() => tryCloneTemplate(template)}', 'onClick={() => handleClone(template)}')
    .replace(
      'const selectedPermissions = useState<string[]>([]);',
      'const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);',
    ),
);

// 7. AI agent execution engine: import WorkerStatus
edit('src/lib/ai-agent-execution-engine/api.ts', (t) =>
  t.replace('  TaskQueue,\n} from \'./types\';', '  TaskQueue,\n  WorkerStatus,\n} from \'./types\';'),
);
edit('src/lib/ai-agent-execution-engine/hooks.ts', (t) =>
  t.replace('  ExecutionTrigger,\n} from \'./types\';', '  ExecutionTrigger,\n  WorkerStatus,\n} from \'./types\';'),
);

// 8. ML platform hooks: import MLExperimentStatus
edit('src/lib/ai-ml-platform/hooks.ts', (t) =>
  t.replace('  MLExperimentType,\n', '  MLExperimentType,\n  MLExperimentStatus,\n'),
);

// 9. AI model registry enhanced types/api: import lineage + visibility enums
edit('src/lib/ai-model-registry/enhanced-types.ts', (t) =>
  t.replace('  ArtifactStorage,\n} from \'./types\';', '  ArtifactStorage,\n  LineageType,\n  LineageRelation,\n} from \'./types\';'),
);
edit('src/lib/ai-model-registry/enhanced-api.ts', (t) =>
  t.replace('  LineageRelation,\n} from \'./types\';', '  LineageRelation,\n  ModelVisibility,\n} from \'./types\';'),
);

// 10. Retail commerce: import the response types used by the API client
edit('src/lib/retail-commerce/api.ts', (t) =>
  t.replace('  RetailOrder,\n', '  RetailOrder,\n  RetailPayment,\n  RetailFulfillment,\n  RetailReturn,\n'),
);

// 11. API helper imports
edit('src/lib/contract-renewal.ts', (t) =>
  `import { apiGet, apiPost, apiPut, apiDelete } from './api';\n\n${t}`,
);
edit('src/lib/operations-command-center.ts', (t) =>
  `import { apiGet, apiPost, apiPut, apiDelete } from './api';\n\n${t}`,
);
edit('src/lib/supply-chain-orchestration.ts', (t) =>
  t.replace("import { api, apiGet, apiPost, apiPut, apiDelete } from './api';", "import { api, apiGet, apiPost, apiPut, apiPatch, apiDelete } from './api';"),
);

// 12. Add the missing DTO aliases to ai-model-registry-ext types
edit('src/lib/ai-model-registry-ext/types.ts', (t) => {
  const eol = t.includes('\r\n') ? '\r\n' : '\n';
  const block = [
    '',
    '// ==================== REQUEST DTOs ====================',
    '',
    "export type CreateMonitoringConfigDto = Partial<Omit<ModelMonitoringConfig, 'id' | 'model_id' | 'created_at' | 'updated_at'>>;",
    'export type UpdateMonitoringConfigDto = Partial<CreateMonitoringConfigDto>;',
    "export type CreateRetrainingJobDto = Partial<Omit<ModelRetrainingJob, 'id' | 'created_at' | 'updated_at'>> & { model_id: string };",
    'export type UpdateRetrainingJobDto = Partial<CreateRetrainingJobDto>;',
    "export type CreateAutoRetrainPolicyDto = Partial<Omit<ModelAutoRetrainPolicy, 'id' | 'model_id' | 'created_at' | 'updated_at'>>;",
    "export type CreateComplianceAuditDto = Partial<Omit<ModelComplianceAudit, 'id' | 'model_id' | 'created_at'>>;",
    "export type CreateModelCostDto = Partial<Omit<ModelCost, 'id' | 'model_id' | 'created_at'>> & { model_id: string; cost_type: string; amount_usd: number };",
    'export type CreateCostOptimizationRecommendationDto = Partial<Omit<CostOptimizationRecommendation, \'id\' | \'created_at\' | \'updated_at\'>>;',
    'export interface CostReportQueryDto {',
    '  start_date?: string;',
    '  end_date?: string;',
    '  model_id?: string;',
    '  cost_type?: string;',
    '  group_by?: string;',
    '}',
    '',
  ].join(eol);
  return t + eol + block;
});

// 13. Add ModalTrigger support to the modal component + barrel
edit('src/components/ui/modal.tsx', (t) => {
  const marker = 'export function ModalBody(';
  return t.replace(
    marker,
    "export function ModalTrigger({ children }: { children?: React.ReactNode; asChild?: boolean }) {\n  return <>{children}</>;\n}\n\n" + marker,
  );
});
edit('src/components/ui/index.ts', (t) =>
  t.replace('  ModalTitle,\n} from \'./modal\';', '  ModalTitle,\n  ModalTrigger,\n} from \'./modal\';'),
);

console.log('done');
