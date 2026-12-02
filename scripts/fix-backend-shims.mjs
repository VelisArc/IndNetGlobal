import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('.');
const backend = path.join(root, 'backend', 'src');

const shims = {
  'api-developer-portal/entities/api-specification.entity.ts': "export { ApiSpecification } from './index';\n",
  'api-developer-portal/entities/api-endpoint.entity.ts': "export { ApiEndpoint } from './index';\n",
  'api-developer-portal/entities/api-developer-key.entity.ts': "export { ApiDeveloperKey } from './index';\n",
  'api-developer-portal/entities/api-console-session.entity.ts': "export { ApiConsoleSession } from './index';\n",
  'customer-360-view/entities/customer-360-profile.entity.ts': "export { Customer360Profile } from './index';\n",
  'denied-party-screening/entities/denied-party-list.entity.ts': "export { DeniedPartyList } from './index';\n",
  'denied-party-screening/entities/denied-party-entry.entity.ts': "export { DeniedPartyEntry } from './index';\n",
  'denied-party-screening/entities/screening-record.entity.ts': "export { ScreeningRecord } from './index';\n",
  'denied-party-screening/entities/screening-match.entity.ts': "export { ScreeningMatch } from './index';\n",
  'einvoicing-compliance-engine/entities/einvoice-compliance-rule.entity.ts': "export { EinvoiceComplianceRule } from './index';\n",
  'einvoicing-compliance-engine/entities/einvoice-validation-result.entity.ts': "export { EinvoiceValidationResult } from './index';\n",
  'einvoicing-compliance-engine/entities/einvoice-transmission.entity.ts': "export { EinvoiceTransmission } from './index';\n",
  'ml-model-drift-detection/entities/ml-model.entity.ts': "export { MlModel } from './index';\n",
  'ml-model-drift-detection/entities/model-drift-report.entity.ts': "export { ModelDriftReport } from './index';\n",
  'ml-model-drift-detection/entities/drift-alert.entity.ts': "export { DriftAlert } from './index';\n",
  'ml-model-drift-detection/entities/model-performance-baseline.entity.ts': "export { ModelPerformanceBaseline } from './index';\n",
};

for (const [rel, content] of Object.entries(shims)) {
  const full = path.join(backend, rel);
  if (!fs.existsSync(full)) {
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
    console.log('created ' + rel);
  }
}

// Fix imports that are one directory too shallow.
const fixes = [
  ['edi/services/edi.service.ts', "from './entities'", "from '../entities'"],
  ['edi/services/edi.service.ts', "from './dto'", "from '../dto'"],
  ['key-vault/services/key-vault.service.ts', "from './entities'", "from '../entities'"],
  ['scim/services/scim.service.ts', "from './entities'", "from '../entities'"],
  ['einvoicing-compliance-engine/dto/index.ts', "from './entities'", "from '../entities'"],
];

for (const [rel, from, to] of fixes) {
  const full = path.join(backend, rel);
  let text = fs.readFileSync(full, 'utf8');
  const next = text.split(from).join(to);
  if (next !== text) {
    fs.writeFileSync(full, next, 'utf8');
    console.log('fixed ' + rel + ': ' + from + ' -> ' + to);
  }
}
