const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/lib/workspace-preferences.ts'), 'utf8');
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const values = new Map();
const events = [];
const localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
const context = { exports: {}, localStorage, window: { dispatchEvent: event => events.push(event) },
  CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } } };
vm.runInNewContext(output, context);
const { snapshotWorkspacePreferences, applyWorkspacePreferences } = context.exports;

const before = snapshotWorkspacePreferences();
values.set('indnet_layout_density', 'compact');
applyWorkspacePreferences({ mapTheme: 'satellite', layoutDensity: 'cozy', markerClustering: false, soundAlerts: false, defaultZoom: 'invalid' }, before);
assert.equal(values.get('indnet_map_theme'), 'satellite');
assert.equal(values.get('indnet_layout_density'), 'compact', 'preserve changes made during loading');
assert.equal(values.get('indnet_marker_clustering'), 'false');
assert.equal(values.get('indnet_sound_alerts'), 'false');
assert.equal(values.get('indnet_default_zoom'), 'balanced', 'reject unsupported values');
assert.ok(events.some(event => event.detail.key === 'mapTheme' && event.detail.value === 'satellite'));
assert.ok(!events.some(event => event.detail.key === 'layoutDensity'));
console.log('PASS workspace preferences: validation, synchronization and concurrent changes');
