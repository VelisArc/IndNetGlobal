import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const report = process.argv[2] || 'frontend/fe-typecheck.txt';
const apply = !process.argv.includes('--dry');

// name -> module specifier
const componentMap = new Map();
function add(names, spec) {
  for (const name of names) if (!componentMap.has(name)) componentMap.set(name, spec);
}

add(['Alert', 'AlertDescription', 'AlertTitle'], '@/components/ui/alert');
add(['Avatar', 'AvatarFallback', 'AvatarImage'], '@/components/ui/avatar');
add(['Popover', 'PopoverContent', 'PopoverTrigger'], '@/components/ui/popover');
add(['Box', 'Toggle', 'ToggleGroup', 'ToggleGroupItem', 'ToggleItem'], '@/components/ui/toggle-group');
add(['Badge', 'getStatusBadge'], '@/components/ui/badge');
add(['Breadcrumbs'], '@/components/ui/breadcrumbs');
add(['Button'], '@/components/ui/button');
add(['Card', 'CardContent', 'CardDescription', 'CardFooter', 'CardHeader', 'CardTitle'], '@/components/ui/card');
add(['Checkbox'], '@/components/ui/checkbox');
add(['ConfirmationDialog'], '@/components/ui/confirmation-dialog');
add(['DataTable'], '@/components/ui/data-table');
add(['EmptyState'], '@/components/ui/empty-state');
add(['ErrorBoundary'], '@/components/ui/error-boundary');
add(['FileDropzone'], '@/components/ui/file-dropzone');
add(['Form', 'FormControl', 'FormField', 'FormItem', 'FormLabel', 'FormMessage'], '@/components/ui/form');
add(['Input'], '@/components/ui/input');
add(['LoadingIndicator'], '@/components/ui/loading-indicator');
add(['Modal', 'ModalBody', 'ModalContent', 'ModalDescription', 'ModalFooter', 'ModalHeader', 'ModalTitle'], '@/components/ui/modal');
add(['PageHeader', 'PageHeaderActions', 'PageHeaderDescription', 'PageHeaderTitle'], '@/components/ui/page-header');
add(['Pagination'], '@/components/ui/pagination');
add(['Progress'], '@/components/ui/progress');
add(['ProgressBar'], '@/components/ui/progress-bar');
add(['ScrollArea', 'ScrollBar'], '@/components/ui/scroll-area');
add(['Select', 'SelectContent', 'SelectItem', 'SelectTrigger', 'SelectValue'], '@/components/ui/select');
add(['Separator'], '@/components/ui/separator');
add(['LoadingSkeleton', 'Skeleton', 'SkeletonCard', 'SkeletonList', 'SkeletonTable'], '@/components/ui/skeleton');
add(['Stepper'], '@/components/ui/stepper');
add(['Switch'], '@/components/ui/switch');
add(['Table', 'TableBody', 'TableCaption', 'TableCell', 'TableFooter', 'TableHead', 'TableHeader', 'TableRow'], '@/components/ui/table');
add(['Tabs', 'TabsContent', 'TabsList', 'TabsTrigger'], '@/components/ui/tabs');
add(['Textarea'], '@/components/ui/textarea');
add(['Tooltip', 'TooltipContent', 'TooltipProvider', 'TooltipTrigger'], '@/components/ui/tooltip');
add(['TreeView'], '@/components/ui/tree-view');
add(['Dialog', 'DialogClose', 'DialogContent', 'DialogDescription', 'DialogFooter', 'DialogHeader', 'DialogTitle', 'DialogTrigger'], '@/components/ui/dialog');
add(['DropdownMenu', 'DropdownMenuContent', 'DropdownMenuGroup', 'DropdownMenuItem', 'DropdownMenuLabel', 'DropdownMenuSeparator', 'DropdownMenuTrigger'], '@/components/ui/dropdown-menu');

// antd shim exports (used when a file already imports from antd)
const antdNames = new Set([
  'Alert', 'Avatar', 'Badge', 'Breadcrumb', 'Button', 'Calendar', 'Card', 'Checkbox', 'Col', 'Collapse',
  'DatePicker', 'Descriptions', 'Divider', 'Drawer', 'Dropdown', 'Empty', 'Form', 'Grid', 'Image', 'Input',
  'InputNumber', 'Layout', 'List', 'Menu', 'Modal', 'Pagination', 'Popconfirm', 'Popover', 'Progress',
  'Radio', 'Rate', 'Result', 'Row', 'Select', 'Skeleton', 'Slider', 'Space', 'Spin', 'Statistic', 'Steps',
  'Switch', 'Table', 'Tabs', 'Tag', 'TextArea', 'TimePicker', 'Timeline', 'Tooltip', 'Transfer', 'Tree',
  'Typography', 'Upload', 'TabPane',
]);

const antdIconNames = new Set([
  'AlarmClockOutlined', 'AlertOutlined', 'ApiOutlined', 'AreaChartOutlined', 'ArrowDownOutlined', 'ArrowUpOutlined',
  'AuditOutlined', 'BankOutlined', 'BarChartOutlined', 'BarcodeOutlined', 'BatchFillingOutlined', 'BellOutlined',
  'BoxPlotOutlined', 'BrainOutlined', 'BugOutlined', 'BuildingOutlined', 'BulbOutlined', 'CalculatorOutlined',
  'CalendarOutlined', 'CarOutlined', 'CheckCircleOutlined', 'ClockCircleOutlined', 'CloseCircleOutlined',
  'CloudOutlined', 'CloudUploadOutlined', 'ClusterOutlined', 'CodeOutlined', 'ContactOutlined', 'ContainerOutlined',
  'CopyOutlined', 'CpuOutlined', 'CreditCardOutlined', 'CrownOutlined', 'DashboardOutlined', 'DatabaseOutlined',
  'DeleteOutlined', 'DollarCircleOutlined', 'DownOutlined', 'DownloadOutlined', 'EcoOutlined', 'EditOutlined',
  'EllipsisOutlined', 'EnvironmentOutlined', 'ExclamationCircleOutlined', 'ExperimentOutlined', 'EyeOutlined',
  'FactoryOutlined', 'FileOutlined', 'FileProtectOutlined', 'FileSearchOutlined', 'FileTextOutlined', 'FilterOutlined',
  'FireOutlined', 'FlagOutlined', 'FlaskOutlined', 'FuelOutlined', 'GavelOutlined', 'GitBranchOutlined',
  'GlobalOutlined', 'HandshakeOutlined', 'HardDriveOutlined', 'HeadphonesOutlined', 'HistoryOutlined',
  'HourglassOutlined', 'IdCardOutlined', 'InfoCircleOutlined', 'InsuranceOutlined', 'KeyOutlined', 'LaptopOutlined',
  'LeafOutlined', 'LineChartOutlined', 'LinkOutlined', 'LockOutlined', 'LogOutOutlined', 'MagicOutlined',
  'MailOutlined', 'MapOutlined', 'MapPinOutlined', 'MedalOutlined', 'MoreOutlined', 'OrderedListOutlined',
  'PauseCircleOutlined', 'PercentageOutlined', 'PhoneOutlined', 'PictureOutlined', 'PieChartOutlined',
  'PlaneOutlined', 'PlayCircleOutlined', 'PlugOutlined', 'PlusOutlined', 'ProjectOutlined', 'QrCodeOutlined',
  'QrcodeOutlined', 'RadarOutlined', 'ReceiptOutlined', 'RecycleOutlined', 'ReduceOutlined', 'ReloadOrderedOutlined',
  'ReloadOutlined', 'RobotOutlined', 'RocketOutlined', 'RouteOutlined', 'SafetyCertificateOutlined', 'SafetyOutlined',
  'ScaleOutlined', 'ScanOutlined', 'ScheduleOutlined', 'SearchOutlined', 'ServerOutlined', 'SettingOutlined',
  'ShieldOutlined', 'ShipOutlined', 'ShopOutlined', 'ShoppingCartOutlined', 'SigmaOutlined', 'SignalOutlined',
  'SolarPowerOutlined', 'StarOutlined', 'StopOutlined', 'SyncOutlined', 'TableOutlined', 'TagOutlined',
  'TeamOutlined', 'TemplateOutlined', 'TerminalOutlined', 'ThunderboltOutlined', 'ToolOutlined', 'TreeOutlined',
  'TrendUpOutlined', 'TrendingDownOutlined', 'TrendingUpOutlined', 'TrophyOutlined', 'TruckOutlined',
  'UnlinkOutlined', 'UnlockOutlined', 'UpOutlined', 'UploadOutlined', 'UserAddOutlined', 'UserGroupAddOutlined',
  'UserGroupOutlined', 'UserOutlined', 'WarningOutlined', 'WaterOutlined', 'WebhookOutlined', 'WifiOutlined',
  'WindPowerOutlined', 'WorkflowOutlined', 'WrenchOutlined',
]);

function readText(file) {
  const buf = fs.readFileSync(file);
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le');
  if (buf[0] === 0xfe && buf[1] === 0xff) {
    const swapped = Buffer.from(buf);
    swapped.swap16();
    return swapped.toString('utf16le');
  }
  return buf.toString('utf8');
}

const lines = readText(path.join(root, report)).split(/\r?\n/);
const missing = new Map(); // file -> Set(names)
for (const line of lines) {
  const m = line.match(/^([^(]+)\(\d+,\d+\): error TS2304: Cannot find name '([^']+)'/);
  if (!m) continue;
  const file = m[1];
  if (!missing.has(file)) missing.set(file, new Set());
  missing.get(file).add(m[2]);
}

let changed = 0;
const unresolved = [];
for (const [rel, names] of missing) {
  const file = path.join(root, 'frontend', rel);
  if (!fs.existsSync(file)) continue;
  let text = fs.readFileSync(file, 'utf8');
  const isAntd = /from ['"]antd['"]/.test(text);
  const toAdd = new Map(); // spec -> names[]
  const antdExtra = [];
  const iconsExtra = [];
  for (const name of names) {
    if (name === 'TextArea') {
      if (isAntd) antdExtra.push('TextArea');
      else {
        if (!toAdd.has('@/components/ui/textarea')) toAdd.set('@/components/ui/textarea', []);
        toAdd.get('@/components/ui/textarea').push('Textarea as TextArea');
      }
      continue;
    }
    if (componentMap.has(name)) {
      const spec = componentMap.get(name);
      if (!toAdd.has(spec)) toAdd.set(spec, []);
      toAdd.get(spec).push(name);
    } else if (antdNames.has(name)) {
      if (isAntd) antdExtra.push(name);
      else if (name === 'Tabs' || name === 'TabPane') {
        if (!toAdd.has('antd')) toAdd.set('antd', []);
        toAdd.get('antd').push(name);
      }
    } else if (antdIconNames.has(name)) {
      iconsExtra.push(name);
    } else {
      unresolved.push(`${rel}: ${name}`);
    }
  }
  const newImports = [];
  for (const [spec, list] of toAdd) {
    const unique = [...new Set(list)];
    if (spec === 'antd') antdExtra.push(...unique);
    else newImports.push(`import { ${unique.join(', ')} } from '${spec}';`);
  }
  if (antdExtra.length) newImports.push(`import { ${[...new Set(antdExtra)].join(', ')} } from 'antd';`);
  if (iconsExtra.length) newImports.push(`import { ${[...new Set(iconsExtra)].join(', ')} } from '@ant-design/icons';`);
  if (!newImports.length) continue;

  // Insert after the last top-level import statement.
  const fileLines = text.split(/\r?\n/);
  let lastImportEnd = -1;
  let inImport = false;
  for (let i = 0; i < fileLines.length; i += 1) {
    const trimmed = fileLines[i].trim();
    if (!inImport && /^import\s/.test(trimmed)) inImport = true;
    if (inImport) {
      if (trimmed.endsWith(';') || /from\s+['"][^'"]+['"];?\s*$/.test(trimmed)) {
        lastImportEnd = i;
        inImport = false;
      }
    }
  }
  if (lastImportEnd < 0) {
    // after 'use client' if present
    lastImportEnd = fileLines.findIndex((l) => l.trim() === "'use client';");
  }
  fileLines.splice(lastImportEnd + 1, 0, ...newImports);
  text = fileLines.join(text.includes('\r\n') ? '\r\n' : '\n');
  if (apply) fs.writeFileSync(file, text, 'utf8');
  changed += 1;
}

console.log(`Files updated: ${changed}`);
if (unresolved.length) {
  console.log(`\nUnresolved missing names (${unresolved.length}):`);
  for (const u of unresolved) console.log(`  ${u}`);
}
if (!apply) console.log('\n(dry run)');
