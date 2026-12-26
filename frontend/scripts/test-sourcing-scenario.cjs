const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/lib/sourcing-scenario.ts'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const exportsObject = {};
vm.runInNewContext(code, { exports: exportsObject });
const { sourcingPreferences, calculateSourcingScenario, simulatedCommodityChange } = exportsObject;
const input = { bomCost: 1000, materialExposure: 50, materialChange: 20, freight: 100, dieselChange: 10, gstScore: 80, esgScore: 40 };

test('applies material exposure, diesel adjustment and balanced scoring', () => {
  const r = calculateSourcingScenario(input, sourcingPreferences({}));
  assert.equal(r.materialAdjustment, 100);
  assert.ok(Math.abs(r.freight - 110) < 0.00001);
  assert.equal(r.total, 1210);
  assert.equal(r.complianceScore, 60);
});

test('honors constant freight and risk weighting', () => {
  const r = calculateSourcingScenario(input, sourcingPreferences({ freightIndex: 'constant', riskWeight: 'environmental' }));
  assert.equal(r.freight, 100);
  assert.equal(r.complianceScore, 52);
  assert.equal(calculateSourcingScenario(input, sourcingPreferences({ riskWeight: 'financial' })).complianceScore, 68);
});

test('validates preferences and bounds scenario inputs', () => {
  assert.equal(sourcingPreferences({ lmeRefresh: 'invalid' }).lmeRefresh, 'fast');
  assert.equal(calculateSourcingScenario({ ...input, gstScore: 200, esgScore: -10 }, sourcingPreferences({})).complianceScore, 50);
  assert.equal(simulatedCommodityChange(0), 0);
  assert.notEqual(simulatedCommodityChange(1), simulatedCommodityChange(0));
});
