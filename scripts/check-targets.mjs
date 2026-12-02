import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const checks = [
  'backend/src/iam/entities/user.entity.ts',
  'backend/src/iam/entities/organization.entity.ts',
  'backend/src/iam/decorators/organization-context.decorator.ts',
  'backend/src/guards/org-scope.guard.ts',
  'backend/src/guards/permissions.guard.ts',
  'backend/src/guards/permissions.decorator.ts',
  'backend/src/auth/entities/user.entity.ts',
  'backend/src/auth/guards/jwt-auth.guard.ts',
  'backend/src/auth/guards/roles.guard.ts',
  'backend/src/auth/decorators/roles.decorator.ts',
  'backend/src/auth/decorators/current-user.decorator.ts',
  'backend/src/ai/entities/ai-risk.entity.ts',
  'backend/src/ai-monetization/entities/invoice.entity.ts',
  'backend/src/accounts-payable/entities/invoice.entity.ts',
  'backend/src/supplier-lifecycle-management/entities/supplier.entity.ts',
  'backend/src/procurement/entities/purchase-order-item.entity.ts',
  'backend/src/api-gateway/entities/api-route.entity.ts',
  'backend/src/api-governance/entities/api-policy.entity.ts',
  'backend/src/api-monetization/entities/api-subscription.entity.ts',
  'backend/src/advanced-bi-platform/controllers/bi-dashboard.controller.ts',
  'backend/src/cold-chain-management/entities/cold-chain-asset.entity.ts',
  'backend/src/cold-chain-management/entities/cold-chain-shipment.entity.ts',
  'backend/src/cold-chain-management/entities/cold-chain-temperature-log.entity.ts',
  'backend/src/cold-chain-management/entities/cold-chain-compliance-rule.entity.ts',
  'backend/src/cold-chain-management/entities/cold-chain-alert.entity.ts',
  'backend/src/cold-chain-management/entities/cold-chain-certificate.entity.ts',
  'backend/src/forecasting/forecasting.service.ts',
  'backend/src/spend-analytics/services/spend-analytics.service.ts',
  'backend/src/supplier-intelligence/services/supplier-intelligence.service.ts',
  'backend/src/advanced-iam/advanced-iam.service.ts',
  'backend/src/api-monetization/api-monetization-enums.ts',
  'backend/src/embedded-reporting/embedded-reporting-enums.ts',
  'backend/src/golden-record/golden-record-enums.ts',
  'backend/src/supplier-diversity/supplier-diversity-dto.ts',
  'backend/src/contract-management/entities/contract-renewal.entity.ts',
  'backend/src/customer-success/entities/customer-interaction.entity.ts',
  'backend/src/customer-health-scoring/entities/customer-health-score.entity.ts',
  'backend/src/customer-data-platform/entities/customer-segment.entity.ts',
  'backend/src/catalog/entities/product.entity.ts',
  'backend/src/catalog/entities/category.entity.ts',
  'backend/src/scim/entities/scim-schema.entity.ts',
  'backend/src/sdk-generation/sdk-generation.service.ts',
  'backend/src/saga-orchestration/saga-orchestration-enums.ts',
  'backend/src/integration-marketplace/entities/integration-marketplace.entity.ts',
  'backend/src/realtime-collaboration/entities/realtime-collaboration.entity.ts',
  'backend/src/key-vault/services/key-vault.service.ts',
  'backend/src/cpm-advanced-planning/services/cpm-advanced-planning.service.ts',
  'backend/src/supply-chain-orchestration/controllers/supply-chain-orchestration.controller.ts',
];
for (const c of checks) console.log((fs.existsSync(path.join(root, c)) ? 'OK   ' : 'MISS ') + c);

console.log('\n=== accounts-payable files');
const ap = path.join(root, 'backend/src/accounts-payable');
if (fs.existsSync(ap)) {
  const walk = (d, out = []) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f, out);
      else out.push(path.relative(ap, f));
    }
    return out;
  };
  console.log(walk(ap).join('\n'));
}

console.log('\n=== supplier-lifecycle-management files');
const sl = path.join(root, 'backend/src/supplier-lifecycle-management');
if (fs.existsSync(sl)) {
  const walk = (d, out = []) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f, out);
      else out.push(path.relative(sl, f));
    }
    return out;
  };
  console.log(walk(sl).join('\n'));
}

console.log('\n=== procurement entities');
const pr = path.join(root, 'backend/src/procurement/entities');
if (fs.existsSync(pr)) console.log(fs.readdirSync(pr).join('\n'));
