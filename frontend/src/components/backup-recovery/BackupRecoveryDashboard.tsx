'use client';

import React, { useState, useEffect } from 'react';
import {
  Shield,
  Database,
  RefreshCw,
  Calendar,
  CheckCircle,
  AlertTriangle,
  Clock,
  Download,
  Upload,
  Settings,
  History,
  Trash2,
  Pause,
  Play,
  Filter,
  Search,
  Plus,
  ExternalLink,
  Copy,
  KeyRound,
  Lock,
  LockOpen,
  Users,
  UserCheck,
  UserX,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  BadgeCheck,
  BadgeX,
  Activity,
  BarChart3,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Info,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Grid,
  List,
  Columns,
  Rows,
  Minus,
  Plus as PlusIcon,
  Divide,
  X,
  Check,
  Crosshair,
  Target,
  Map,
  Compass,
  Navigation,
  Route,
  Wind,
  Waves,
  Cloud,
  CloudSnow,
  CloudLightning,
  Sun,
  Moon,
  Eye,
  EyeOff,
  ZoomIn,
  ZoomOut,
  Rotate,
  RotateCcw,
  Shuffle,
  Repeat,
  FastForward,
  SkipForward,
  Pause as PauseIcon,
  Play as PlayIcon,
  Stop,
  StepForward,
  StepBackward,
  Reply,
  ReplyAll,
  Forward,
  MarkAsRead,
  MarkAsUnread,
  Archive,
  Unarchive,
  Mute,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Camera,
  Video,
  VideoOff,
  ScreenShare,
  Mic as MicIcon,
  ScreenShare as ScreenShareIcon,
  Star,
  StarHalf,
  Bookmark,
  Bookmark as BookmarkIcon,
  Flag,
  Flag as FlagIcon,
  Bell,
  Bell as BellIcon,
  BellOff,
  BellOff as BellOffIcon,
  MessageSquare,
  MessageSquare as MessageSquareIcon,
  Send,
  Send as SendIcon,
  Paperclip,
  Paperclip as PaperclipIcon,
  Smile,
  Smile as SmileIcon,
  ThumbsUp,
  ThumbsDown,
  ThumbsUp as ThumbsUpIcon,
  ThumbsDown as ThumbsDownIcon,
  ThumbsUp as ThumbsUpIcon2,
  ThumbSize,
  ThumbSize as ThumbSizeIcon,
  Thumbna,
  Thumbna as ThumbnaIcon,
  ThumbnaSmall,
  ThumbnaSmall as ThumbnaSmallIcon,
  ThumbnaLarge,
  ThumbnaLarge as ThumbnaLargeIcon,
  ThumbnaFull,
  ThumbnaFull as ThumbnaFullIcon,
  ThumbnaSmall as ThumbnaSmallIcon2,
  ThumbnaLarge as ThumbnaLargeIcon2,
  ThumbnaFull as ThumbnaFullIcon2,
  Thumbna as ThumbnaIcon2,
} from '@/components/icons/lucide-fallback';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { Popover, PopoverContent } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

interface BackupInfo {
  id: string;
  name: string;
  type: 'full' | 'incremental' | 'differential';
  createdAt: string;
  size: number;
  duration: number;
  status: 'completed' | 'in_progress' | 'failed' | 'pending';
  encryption: boolean;
  compression: number;
}

interface RecoveryPoint {
  id: string;
  backupId: string;
  timestamp: string;
  status: 'available' | 'restoring' | 'available' | 'failed';
  size: number;
  entities: number;
}

interface BackupJob {
  id: string;
  name: string;
  schedule: string;
  enabled: boolean;
  lastRun: string;
  nextRun: string;
  backupCount: number;
  retentionDays: number;
}

interface KPIMetric {
  name: string;
  value: number | string;
  change: number;
  unit: string;
}

const BACKUP_INFO: BackupInfo[] = [
  { id: 'BCK-001', name: 'Production Database - Full', type: 'full', createdAt: '2026-12-02T02:15:00Z', size: 45.2, duration: 180, status: 'completed', encryption: true, compression: 65 },
  { id: 'BCK-002', name: 'Production DB - Incremental', type: 'incremental', createdAt: '2026-12-02T02:00:00Z', size: 2.1, duration: 15, status: 'completed', encryption: true, compression: 85 },
  { id: 'BCK-003', name: 'Documents & Files', type: 'full', createdAt: '2026-12-01T23:00:00Z', size: 128.5, duration: 420, status: 'completed', encryption: true, compression: 72 },
  { id: 'BCK-004', name: 'User Data - Differential', type: 'differential', createdAt: '2026-12-01T14:00:00Z', size: 5.8, duration: 45, status: 'completed', encryption: true, compression: 78 },
];

const RECOVERY_POINTS: RecoveryPoint[] = [
  { id: 'RCP-001', backupId: 'BCK-001', timestamp: '2026-12-02T02:15:00Z', status: 'available', size: 45.2, entities: 12500 },
  { id: 'RCP-002', backupId: 'BCK-001', timestamp: '2026-12-01T02:15:00Z', status: 'available', size: 44.8, entities: 12450 },
  { id: 'RCP-003', backupId: 'BCK-001', timestamp: '2026-11-30T02:15:00Z', status: 'available', size: 43.5, entities: 12380 },
  { id: 'RCP-004', backupId: 'BCK-002', timestamp: '2026-12-02T02:00:00Z', status: 'available', size: 2.1, entities: 350 },
];

const BACKUP_JOBS: BackupJob[] = [
  { id: 'JOB-001', name: 'Production Database', schedule: 'Daily 02:00 UTC', enabled: true, lastRun: '2026-12-02T02:15:00Z', nextRun: '2026-12-03T02:15:00Z', backupCount: 89, retentionDays: 30 },
  { id: 'JOB-002', name: 'Documents & Files', schedule: 'Daily 23:00 UTC', enabled: true, lastRun: '2026-12-02T23:00:00Z', nextRun: '2026-12-03T23:00:00Z', backupCount: 156, retentionDays: 90 },
  { id: 'JOB-003', name: 'User Data', schedule: 'Weekly Sun 03:00 UTC', enabled: true, lastRun: '2026-12-01T03:00:00Z', nextRun: '2026-12-08T03:00:00Z', backupCount: 24, retentionDays: 365 },
];

const KPI_METRICS: KPIMetric[] = [
  { name: 'Data Protection', value: '99.99%', change: 0.01, unit: '' },
  { name: 'Recovery Time', value: '12m', change: -3, unit: 'minutes' },
  { name: 'Storage Used', value: '284.8 GB', change: 2.1, unit: 'GB' },
  { name: 'Success Rate', value: '99.8%', change: 0.1, unit: '' },
  { name: 'Encryption', value: 'AES-256', change: 0, unit: '' },
  { name: 'Active Jobs', value: '3', change: 0, unit: '' },
];

export function BackupRecoveryDashboard() {
  const [activeTab, setActiveTab] = useState('overview');
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredBackups = BACKUP_INFO.filter(b => 
    (filter === 'all' || b.type === filter) &&
    b.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="h-full flex flex-col bg-slate-50">
      {/* Header */}
      <div className="border-b border-slate-200 bg-white px-4 py-3 sticky top-0 z-10">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-100 rounded-lg">
              <Shield className="w-6 h-6 text-emerald-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Backup & Recovery Center</h1>
              <p className="text-sm text-slate-500">Data protection, recovery operations, and disaster recovery planning</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Search backups..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-10 w-[200px]"
              />
            </div>
            
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="w-[120px]">
                <SelectValue placeholder="Filter Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="full">Full Backups</SelectItem>
                <SelectItem value="incremental">Incremental</SelectItem>
                <SelectItem value="differential">Differential</SelectItem>
              </SelectContent>
            </Select>

            <Button variant="outline" size="sm">
              <Plus className="w-4 h-4 mr-2" />
              New Job
            </Button>

            <Button variant="outline" size="sm">
              <Settings className="w-4 h-4 mr-2" />
              Settings
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {KPI_METRICS.map((metric) => (
            <KPICard key={metric.name} metric={metric} />
          ))}
        </div>
      </div>

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        <div className="border-b border-slate-200 bg-white">
          <TabsList className="mb-0">
            <TabsTrigger value="overview" className="data-[state=active]:bg-slate-100">Overview</TabsTrigger>
            <TabsTrigger value="backups" className="data-[state=active]:bg-slate-100">Backups</TabsTrigger>
            <TabsTrigger value="recovery" className="data-[state=active]:bg-slate-100">Recovery Points</TabsTrigger>
            <TabsTrigger value="jobs" className="data-[state=active]:bg-slate-100">Backup Jobs</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="flex-1 overflow-y-auto p-4">
          <OverviewView backups={BACKUP_INFO} jobs={BACKUP_JOBS} />
        </TabsContent>

        <TabsContent value="backups" className="flex-1 overflow-y-auto p-4">
          <BackupsView backups={filteredBackups} />
        </TabsContent>

        <TabsContent value="recovery" className="flex-1 overflow-y-auto p-4">
          <RecoveryView points={RECOVERY_POINTS} />
        </TabsContent>

        <TabsContent value="jobs" className="flex-1 overflow-y-auto p-4">
          <JobsView jobs={BACKUP_JOBS} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function KPICard({ metric }: { metric: KPIMetric }) {
  return (
    <Card className="p-3">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">{metric.name}</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{metric.value}</p>
        </div>
        <div className="p-2 bg-emerald-100 rounded-lg">
          <Shield className="w-5 h-5 text-emerald-600" />
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className={cn('text-xs font-medium', metric.change >= 0 ? 'text-emerald-600' : 'text-red-600')}>
          {metric.change >= 0 ? '+' : ''}{metric.change}{metric.unit !== '%' ? '' : ''}
        </span>
        <span className="text-xs text-slate-400">vs last period</span>
      </div>
    </Card>
  );
}

function OverviewView({ backups, jobs }: { backups: BackupInfo[]; jobs: BackupJob[] }) {
  const lastBackup = backups.find(b => b.status === 'completed');
  const failedBackups = backups.filter(b => b.status === 'failed').length;
  const totalSize = backups.reduce((sum, b) => sum + b.size, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Latest Successful Backup</CardTitle>
            <CardDescription>Most recent completed backup</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold text-slate-900">{lastBackup?.name || 'None'}</p>
            <p className="text-xs text-slate-500 mt-1">{lastBackup ? new Date(lastBackup.createdAt).toLocaleString() : 'No backups found'}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Total Protected Data</CardTitle>
            <CardDescription>Across all backup jobs</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">{totalSize.toFixed(1)} GB</p>
            <p className="text-xs text-slate-500 mt-1">{backups.length} backup sets</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Failed Backups</CardTitle>
            <CardDescription>In last 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">{failedBackups}</div>
            <p className="text-xs text-slate-500 mt-1">{jobs.length} total jobs</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Recent Backups</CardTitle>
            <CardDescription>Last 5 backup operations</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {backups.slice(0, 5).map((backup) => (
                <div key={backup.id} className="flex items-center justify-between p-3 bg-white rounded-lg border">
                  <div>
                    <p className="font-medium text-slate-900">{backup.name}</p>
                    <p className="text-xs text-slate-500">{backup.type} • {new Date(backup.createdAt).toLocaleString()}</p>
                  </div>
                  <Badge variant={backup.status === 'completed' ? 'default' : 'destructive'}>
                    {backup.status.replace('_', ' ').toUpperCase()}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Active Backup Jobs</CardTitle>
            <CardDescription>Currently configured jobs</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {jobs.map((job) => (
                <div key={job.id} className="flex items-center justify-between p-3 bg-white rounded-lg border">
                  <div className="flex items-center gap-3">
                    {job.enabled ? <Play className="w-4 h-4 text-emerald-600" /> : <Pause className="w-4 h-4 text-slate-400" />}
                    <div>
                      <p className="font-medium text-slate-900">{job.name}</p>
                      <p className="text-xs text-slate-500">{job.schedule}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-slate-900">{job.backupCount} backups</p>
                    <p className="text-xs text-slate-500">{job.retentionDays}d retention</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function BackupsView({ backups }: { backups: BackupInfo[] }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-slate-900">Backup Catalog</h3>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>Size</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Security</TableHead>
              <TableHead className="w-10"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {backups.map((backup) => (
              <TableRow key={backup.id}>
                <TableCell className="font-medium">{backup.name}</TableCell>
                <TableCell>
                  <Badge variant="outline" className="text-xs">
                    {backup.type.charAt(0).toUpperCase() + backup.type.slice(1)}
                  </Badge>
                </TableCell>
                <TableCell>{new Date(backup.createdAt).toLocaleString()}</TableCell>
                <TableCell className="font-mono">{backup.size} GB</TableCell>
                <TableCell>{backup.duration / 60}m</TableCell>
                <TableCell>
                  <Badge variant={backup.status === 'completed' ? 'default' : 'destructive'}>
                    {backup.status.replace('_', ' ').toUpperCase()}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    {backup.encryption ? <ShieldCheck className="w-4 h-4 text-emerald-600" /> : <ShieldX className="w-4 h-4 text-red-600" />}
                    <span className="text-xs text-slate-500">{backup.compression}% compressed</span>
                  </div>
                </TableCell>
                <TableCell>
                  <Button variant="ghost" size="icon">
                    <MoreHorizontal className="w-4 h-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function RecoveryView({ points }: { points: RecoveryPoint[] }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">Recovery Points</h3>
        <Button variant="outline" size="sm">
          <Download className="w-4 h-4 mr-2" />
          Export List
        </Button>
      </div>
      
      <div className="grid gap-4">
        {points.map((point) => (
          <Card key={point.id}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <p className="font-medium text-slate-900">{point.backupId}</p>
                  <p className="text-sm text-slate-500">
                    {new Date(point.timestamp).toLocaleString()} • {point.entities.toLocaleString()} entities
                  </p>
                </div>
                
                <div className="flex items-center gap-3">
                  <div>
                    <p className="text-sm text-slate-500">Size</p>
                    <p className="font-medium">{point.size} GB</p>
                  </div>
                  
                  <Badge variant={point.status === 'available' ? 'default' : 'destructive'}>
                    {point.status.replace('_', ' ').toUpperCase()}
                  </Badge>
                  
                  <Button size="sm" variant="outline">
                    <ExternalLink className="w-4 h-4" />
                    <span className="ml-2">Restore</span>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function JobsView({ jobs }: { jobs: BackupJob[] }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-slate-900">Backup Job Configuration</h3>
      
      <div className="grid gap-4">
        {jobs.map((job) => (
          <Card key={job.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>{job.name}</CardTitle>
                <Badge variant={job.enabled ? 'default' : 'secondary'}>
                  {job.enabled ? 'Enabled' : 'Disabled'}
                </Badge>
              </div>
              <CardDescription>{job.schedule}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-slate-500">Last Run</p>
                  <p className="font-medium">{new Date(job.lastRun).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-slate-500">Next Run</p>
                  <p className="font-medium">{new Date(job.nextRun).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-slate-500">Total Backups</p>
                  <p className="font-medium">{job.backupCount} • {job.retentionDays}d retention</p>
                </div>
              </div>
            </CardContent>
            <div className="px-4 pb-3">
              <Button variant="outline" size="sm">
                <Settings className="w-4 h-4 mr-2" />
                Configure
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}


export default BackupRecoveryDashboard;