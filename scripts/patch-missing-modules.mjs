import fs from 'node:fs';

function edit(rel, fn) {
  const p = `frontend/${rel}`;
  const text = fs.readFileSync(p, 'utf8');
  const next = fn(text);
  if (next === text) {
    console.log(`skip (already applied): ${rel}`);
    return;
  }
  fs.writeFileSync(p, next, 'utf8');
}

// 1. BI page: lazy is not a property of React when React is not imported.
edit('src/app/bi/page.tsx', (t) =>
  t
    .replace("import { Suspense } from 'react';", "import { Suspense, lazy } from 'react';")
    .replaceAll('React.lazy(', 'lazy('),
);

// 2. Correct the shim path.
edit('src/lib/ai-agent-execution-engine/hooks.ts', (t) =>
  t.replace("from './shims/react-query'", "from '@/lib/shims/react-query'"),
);

// 3. Auto replenishment has no hooks module.
edit('src/lib/auto-replenishment/index.ts', (t) =>
  t.replace(/\r?\nexport \* from '\.\/hooks';\r?\n?/, '\n'),
);

// 4. Risk radar API lives in the api-client package.
edit('src/lib/risk-radar/index.ts', (t) =>
  t.replace(
    "export { riskRadarApi } from './risk-radar';",
    "export { riskRadarAPI as riskRadarApi } from '@/lib/api-client/risk-radar';",
  ),
);

// 5. Remove namespace exports whose implementation files were never created.
edit('src/lib/index.ts', (t) =>
  t
    .replace("// Advanced Analytics Dashboard Platform\nexport * as advancedAnalyticsDashboard from './advanced-analytics-dashboard-client';\n\n", '')
    .replace("// API Governance Platform\nexport * as apiGovernance from './api-governance-client';\n\n", ''),
);

// 6. api-client.ts shadowed the richer api-client/ directory.
edit('src/lib/api-client.ts', (t) => `export * from './api-client/index';
export {
  api,
  api as apiClient,
  api as default,
  apiGet,
  apiPost,
  apiPut,
  apiPatch,
  apiDelete,
  apiUpload,
  apiErrorMessage,
} from './api';
`);

// 7. date-fns shim: add the helpers used by the workspace screens.
edit('src/lib/shims/date-fns.ts', (t) => {
  const marker = 'export function formatDistance(';
  const helpers = `export function addDays(date: DateLike, amount: number): Date {
  const d = toDate(date);
  const next = new Date(d);
  next.setDate(next.getDate() + amount);
  return next;
}

export function subDays(date: DateLike, amount: number): Date {
  return addDays(date, -amount);
}

export function addMonths(date: DateLike, amount: number): Date {
  const d = toDate(date);
  const next = new Date(d);
  next.setMonth(next.getMonth() + amount);
  return next;
}

export function subMonths(date: DateLike, amount: number): Date {
  return addMonths(date, -amount);
}

export function differenceInDays(later: DateLike, earlier: DateLike): number {
  const a = toDate(later);
  const b = toDate(earlier);
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  return Math.trunc((a.getTime() - b.getTime()) / MS_PER_DAY);
}

export function startOfDay(date: DateLike): Date {
  const d = toDate(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function endOfDay(date: DateLike): Date {
  const d = toDate(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

`;
  return t
    .replace(marker, helpers + marker)
    .replace(
      'export default { format, formatDistanceToNow, formatDistance };',
      'export default { format, formatDistanceToNow, formatDistance, addDays, subDays, addMonths, subMonths, differenceInDays, startOfDay, endOfDay };',
    );
});

// 8. New UI modules in the barrel.
edit('src/components/ui/index.ts', (t) => {
  const marker = "export { Checkbox } from './checkbox';";
  return t.replace(
    marker,
    `${marker}
export { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from './chart';
export type { ChartConfig } from './chart';
export { Collapsible, CollapsibleContent, CollapsibleTrigger } from './collapsible';
export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from './command';
export { Slider } from './slider';`,
  );
});

// 9. channel-partner uses ModalTrigger but never imported it.
edit('src/app/workspace/channel-partner/page.tsx', (t) =>
  t.replace(
    "import { ModalContent, ModalHeader } from '@/components/ui/modal';",
    "import { ModalContent, ModalHeader, ModalTrigger } from '@/components/ui/modal';",
  ),
);

console.log('patched');
