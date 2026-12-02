import fs from 'node:fs';

const p = 'frontend/src/components/supply-chain/ControlTowerDashboard.tsx';
let t = fs.readFileSync(p, 'utf8');
const eol = t.includes('\r\n') ? '\r\n' : '\n';
const lines = t.split(/\r?\n/);

const icons = new Set([
  'Radar', 'Shield', 'AlertTriangle', 'CheckCircle', 'Clock', 'Truck', 'Package', 'MapPin',
  'BarChart3', 'TrendingUp', 'RefreshCw', 'Filter', 'Search', 'Download', 'MoreHorizontal',
  'ExternalLink', 'Settings', 'Layers', 'Database', 'Activity', 'Bell',
]);

const start = lines.findIndex((l) => l.trim() === 'import {');
const end = lines.findIndex((l, i) => i > start && l.trim().startsWith("} from '@/components/ui';"));
if (start < 0 || end < 0) throw new Error('import block not found');

const block = lines.slice(start + 1, end).map((l) => l.trim().replace(/,$/, ''));
const iconNames = block.filter((n) => icons.has(n));
const rest = block.filter((n) => !icons.has(n) && n !== 'Toaster' && n !== 'toast as useToastFn');

const uiImport = ['import {', ...rest.map((n) => `  ${n},`), '  Toaster,', "} from '@/components/ui';"];
const sonnerImport = ["import { toast as useToastFn } from 'sonner';"];
const lucideImport = ['import {', ...iconNames.map((n) => `  ${n},`), "} from 'lucide-react';"];

lines.splice(start, end - start + 1, ...uiImport, '', ...sonnerImport, '', ...lucideImport);
fs.writeFileSync(p, lines.join(eol), 'utf8');
console.log('icons:', iconNames.join(', '));
