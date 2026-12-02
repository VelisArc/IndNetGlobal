'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useApiQuery, useApiMutation, useInfiniteApiQuery, queryKeys } from '@/lib/hooks/useQuery';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import {
  Notification,
  NotificationType,
  NotificationCategory,
  NotificationPriority,
  NotificationChannel,
  NotificationTemplate,
  NotificationPreference,
  NotificationRule,
  NotificationStats,
  NOTIFICATION_TYPE_CONFIG,
  NOTIFICATION_PRIORITY_CONFIG,
  NOTIFICATION_CHANNEL_CONFIG,
  DEFAULT_NOTIFICATION_TEMPLATES,
  getNotificationTypeConfig,
  getPriorityConfig,
  getChannelConfig,
} from '@/lib/notifications/center';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { Tooltip } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Bell,
  BellOff,
  Mail,
  MessageSquare,
  Smartphone,
  Globe,
  Zap,
  Filter,
  X,
  Check,
  Eye,
  Edit,
  Trash2,
  Archive,
  Flag,
  Star,
  Settings,
  Download,
  RefreshCw,
  Loader2,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Info,
  Clock,
  Calendar,
  Inbox,
  Archive as ArchiveIcon,
  Trash,
  Shield,
  Bell as BellIcon,
  Volume2,
  VolumeX,
  Moon,
  Sun,
  LayoutList,
  LayoutGrid,
  BarChart3,
  Copy,
  ChevronRight,
  Plus,
} from '@/components/icons/lucide-fallback';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip } from 'recharts';
import { Toaster, toast } from 'sonner';
import { format, formatDistanceToNow } from 'date-fns';

interface NotificationCenterProps {
  organizationId?: string;
  onNotificationClick?: (notification: Notification) => void;
  embedded?: boolean;
}

const VIEW_MODES = ['list', 'compact'] as const;
type ViewMode = typeof VIEW_MODES[number];

export function NotificationCenter({ organizationId, onNotificationClick, embedded = false }: NotificationCenterProps) {
  const [activeTab, setActiveTab] = useState<'inbox' | 'unread' | 'archived' | 'templates' | 'rules' | 'preferences' | 'stats'>('inbox');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [filters, setFilters] = useState({
    types: [] as NotificationType[],
    categories: [] as NotificationCategory[],
    priorities: [] as NotificationPriority[],
    channels: [] as NotificationChannel[],
    readStatus: 'all' as 'all' | 'read' | 'unread',
    dateRange: 'all' as 'all' | 'today' | 'week' | 'month' | 'custom',
    search: '',
  });
  const [selectedNotifications, setSelectedNotifications] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [detailNotification, setDetailNotification] = useState<Notification | null>(null);
  const [preferencesDialogOpen, setPreferencesDialogOpen] = useState(false);
  const [templateDialogOpen, setTemplateDialogOpen] = useState<NotificationTemplate | null>(null);
  const [ruleDialogOpen, setRuleDialogOpen] = useState<NotificationRule | null>(null);

  const { data: notifications, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage, refetch } = useInfiniteApiQuery<Notification>(
    ['notifications', organizationId, activeTab, filters],
    '/private/notifications',
    { tab: activeTab, ...filters },
    { enabled: !!organizationId, getNextPageParam: (lastPage: any) => lastPage.meta?.hasNext ? lastPage.meta.page + 1 : undefined }
  );

  const { data: stats } = useApiQuery<NotificationStats>(
    (queryKeys as any).notifications?.list?.() || ['notifications', 'stats'],
    '/private/notifications/stats',
    { organizationId },
    { enabled: !!organizationId }
  );

  const { data: preferences } = useApiQuery<NotificationPreference>(
    ['notifications', 'preferences', organizationId],
    '/private/notifications/preferences',
    { organizationId },
    { enabled: !!organizationId }
  );

  const { data: templates } = useApiQuery<NotificationTemplate[]>(
    ['notifications', 'templates', organizationId],
    '/private/notifications/templates',
    { organizationId },
    { enabled: !!organizationId }
  );

  const { data: rules } = useApiQuery<NotificationRule[]>(
    ['notifications', 'rules', organizationId],
    '/private/notifications/rules',
    { organizationId },
    { enabled: !!organizationId }
  );

  const markReadMutation = useApiMutation(
    '/private/notifications/mark-read',
    'post',
    { onSuccess: () => { refetch(); toast.success('Marked as read'); } }
  );

  const markUnreadMutation = useApiMutation(
    '/private/notifications/mark-unread',
    'post',
    { onSuccess: () => { refetch(); toast.success('Marked as unread'); } }
  );

  const archiveMutation = useApiMutation(
    '/private/notifications/archive',
    'post',
    { onSuccess: () => { refetch(); toast.success('Archived'); } }
  );

  const deleteMutation = useApiMutation(
    '/private/notifications',
    'delete',
    { onSuccess: () => { refetch(); toast.success('Deleted'); } }
  );

  const bulkActionMutation = useApiMutation(
    '/private/notifications/bulk-action',
    'post',
    { onSuccess: () => { refetch(); setSelectedNotifications([]); toast.success('Bulk action completed'); } }
  );

  const updatePreferenceMutation = useApiMutation(
    '/private/notifications/preferences',
    'put',
    { onSuccess: () => { toast.success('Preferences updated'); setPreferencesDialogOpen(false); } }
  );

  const allNotifications = notifications?.pages.flatMap(p => p.data) || [];
  const unreadCount = allNotifications.filter(n => !n.read).length;

  const handleNotificationClick = (notification: Notification) => {
    setDetailNotification(notification);
    if (!notification.read) {
      markReadMutation.mutate({ ids: [notification.id] });
    }
    onNotificationClick?.(notification);
  };

  const handleBulkAction = (action: 'read' | 'unread' | 'archive' | 'delete') => {
    if (selectedNotifications.length === 0) return;
    bulkActionMutation.mutate({ action, ids: selectedNotifications });
  };

  const toggleSelection = (id: string) => {
    setSelectedNotifications(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const selectAll = () => {
    setSelectedNotifications(allNotifications.map(n => n.id));
  };

  const clearSelection = () => {
    setSelectedNotifications([]);
  };

  if (embedded) {
    return <EmbeddedNotifications notifications={allNotifications.slice(0, 10)} unreadCount={unreadCount} onClick={handleNotificationClick} />;
  }

  return (
    <div className="h-full flex flex-col bg-white">
      <Toaster position="top-right" />

      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Bell className="h-5 w-5" />
            Notification Center
            {unreadCount > 0 && <Badge variant="default" className="text-xs">{unreadCount}</Badge>}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <Input
            placeholder="Search notifications..."
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            className="w-64 text-sm"
          />
          <Button variant="outline" size="sm" onClick={() => setShowFilters(!showFilters)} leftIcon={<Filter className="h-4 w-4" />}>
            Filters
          </Button>
          <div className="flex border border-slate-200 rounded-lg overflow-hidden">
            {VIEW_MODES.map(mode => (
              <Button key={mode} variant={viewMode === mode ? 'default' : 'ghost'} size="icon" className="h-8 w-8 rounded-none" onClick={() => setViewMode(mode)}>
                {mode === 'list' && <LayoutList className="h-4 w-4" />}
                {mode === 'compact' && <LayoutGrid className="h-4 w-4" />}
              </Button>
            ))}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" leftIcon={<MoreHorizontal className="h-4 w-4" />}>
                Actions
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Bulk Actions ({selectedNotifications.length} selected)</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => handleBulkAction('read')} disabled={selectedNotifications.length === 0}><CheckCircle className="h-4 w-4 mr-2" /> Mark as Read</DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleBulkAction('unread')} disabled={selectedNotifications.length === 0}><XCircle className="h-4 w-4 mr-2" /> Mark as Unread</DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleBulkAction('archive')} disabled={selectedNotifications.length === 0}><ArchiveIcon className="h-4 w-4 mr-2" /> Archive</DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleBulkAction('delete')} disabled={selectedNotifications.length === 0} className="text-red-500"><Trash className="h-4 w-4 mr-2" /> Delete</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={selectAll}><Check className="h-4 w-4 mr-2" /> Select All</DropdownMenuItem>
              <DropdownMenuItem onClick={clearSelection}><X className="h-4 w-4 mr-2" /> Clear Selection</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={() => refetch()} leftIcon={<RefreshCw className="h-4 w-4" />}>Refresh</Button>
        </div>
      </div>

      {showFilters && (
        <FilterPanel filters={filters} onChange={setFilters} />
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="border-b border-slate-200">
        <TabsList className="grid w-full grid-cols-4 lg:grid-cols-7">
          <TabsTrigger value="inbox">Inbox <Badge variant="outline" className="ml-1">{allNotifications.length}</Badge></TabsTrigger>
          <TabsTrigger value="unread">Unread <Badge variant="default" className="ml-1">{unreadCount}</Badge></TabsTrigger>
          <TabsTrigger value="archived">Archived</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="rules">Rules</TabsTrigger>
          <TabsTrigger value="preferences">Preferences</TabsTrigger>
          <TabsTrigger value="stats">Stats</TabsTrigger>
        </TabsList>

        <TabsContent value="inbox" className="p-4">
          <NotificationList
            notifications={allNotifications}
            viewMode={viewMode}
            selected={selectedNotifications}
            onSelect={handleNotificationClick}
            onToggleSelect={toggleSelection}
          />
          {hasNextPage && (
            <Button className="w-full mt-4" variant="outline" onClick={() => fetchNextPage()} isLoading={isFetchingNextPage} leftIcon={<Loader2 className="h-4 w-4" />}>
              Load More
            </Button>
          )}
        </TabsContent>

        <TabsContent value="unread" className="p-4">
          <NotificationList
            notifications={allNotifications.filter(n => !n.read)}
            viewMode={viewMode}
            selected={selectedNotifications}
            onSelect={handleNotificationClick}
            onToggleSelect={toggleSelection}
          />
        </TabsContent>

        <TabsContent value="archived" className="p-4">
          <NotificationList
            notifications={allNotifications.filter(n => n.archived)}
            viewMode={viewMode}
            selected={selectedNotifications}
            onSelect={handleNotificationClick}
            onToggleSelect={toggleSelection}
          />
        </TabsContent>

        <TabsContent value="templates" className="p-4">
          <TemplatesView templates={templates || DEFAULT_NOTIFICATION_TEMPLATES} onEdit={setTemplateDialogOpen} onCreate={() => setTemplateDialogOpen(null)} />
        </TabsContent>

        <TabsContent value="rules" className="p-4">
          <RulesView rules={rules || []} onEdit={setRuleDialogOpen} onCreate={() => setRuleDialogOpen(null)} />
        </TabsContent>

        <TabsContent value="preferences" className="p-4">
          <PreferencesView preferences={preferences} onSave={updatePreferenceMutation.mutate} />
        </TabsContent>

        <TabsContent value="stats" className="p-4">
          <StatsView stats={stats} />
        </TabsContent>
      </Tabs>

      {detailNotification && (
        <NotificationDetailDialog
          notification={detailNotification}
          onClose={() => setDetailNotification(null)}
          onMarkRead={() => markReadMutation.mutate({ ids: [detailNotification.id] })}
          onMarkUnread={() => markUnreadMutation.mutate({ ids: [detailNotification.id] })}
          onArchive={() => archiveMutation.mutate({ ids: [detailNotification.id] })}
          onDelete={() => deleteMutation.mutate({ id: detailNotification.id })}
        />
      )}

      {templateDialogOpen && (
        <TemplateDialog
          template={templateDialogOpen}
          onClose={() => setTemplateDialogOpen(null)}
          onSave={(t) => { /* save template */ }}
        />
      )}

      {ruleDialogOpen && (
        <RuleDialog
          rule={ruleDialogOpen}
          onClose={() => setRuleDialogOpen(null)}
          onSave={(r) => { /* save rule */ }}
        />
      )}

      {preferencesDialogOpen && (
        <PreferencesDialog
          preferences={preferences}
          onClose={() => setPreferencesDialogOpen(false)}
          onSave={updatePreferenceMutation.mutate}
        />
      )}
    </div>
  );
}

function FilterPanel({ filters, onChange }: { filters: any; onChange: (f: any) => void }) {
  return (
    <div className="border-b border-slate-200 bg-slate-50 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">Filters</h3>
        <Button variant="ghost" size="sm" onClick={() => onChange({ ...filters, types: [], categories: [], priorities: [], channels: [], readStatus: 'all', dateRange: 'all', search: '' })}>Clear all</Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
        <FilterSelect label="Type" options={Object.entries(NOTIFICATION_TYPE_CONFIG).map(([k, v]) => ({ value: k, label: `${v.icon} ${v.label}` }))} value={filters.types[0]} onChange={(v) => onChange({ ...filters, types: v ? [v] : [] })} />
        <FilterSelect label="Category" options={Object.values(['procurement', 'suppliers', 'inventory', 'orders', 'shipments', 'payments', 'contracts', 'quality', 'compliance', 'analytics', 'system', 'account', 'team', 'security', 'billing', 'marketing']).map(c => ({ value: c, label: c }))} value={filters.categories[0]} onChange={(v) => onChange({ ...filters, categories: v ? [v] : [] })} />
        <FilterSelect label="Priority" options={Object.entries(NOTIFICATION_PRIORITY_CONFIG).map(([k, v]) => ({ value: k, label: v.label }))} value={filters.priorities[0]} onChange={(v) => onChange({ ...filters, priorities: v ? [v] : [] })} />
        <FilterSelect label="Channel" options={Object.entries(NOTIFICATION_CHANNEL_CONFIG).map(([k, v]) => ({ value: k, label: `${v.icon} ${v.label}` }))} value={filters.channels[0]} onChange={(v) => onChange({ ...filters, channels: v ? [v] : [] })} />
        <FilterSelect label="Read Status" options={[{ value: 'all', label: 'All' }, { value: 'read', label: 'Read' }, { value: 'unread', label: 'Unread' }]} value={filters.readStatus} onChange={(v) => onChange({ ...filters, readStatus: v as any })} />
        <FilterSelect label="Date Range" options={[{ value: 'all', label: 'All Time' }, { value: 'today', label: 'Today' }, { value: 'week', label: 'This Week' }, { value: 'month', label: 'This Month' }]} value={filters.dateRange} onChange={(v) => onChange({ ...filters, dateRange: v as any })} />
      </div>
    </div>
  );
}

function FilterSelect({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value?: string; onChange: (v: string | undefined) => void }) {
  return (
    <div>
      <label className="text-xs font-medium text-slate-500 mb-1 block">{label}</label>
      <Select value={value || ''} onValueChange={onChange}>
        <SelectTrigger className="h-8 text-sm"><SelectValue placeholder={label} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="">All</SelectItem>
          {options.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function NotificationList({ notifications, viewMode, selected, onSelect, onToggleSelect }: { notifications: Notification[]; viewMode: ViewMode; selected: string[]; onSelect: (n: Notification) => void; onToggleSelect: (id: string) => void }) {
  if (notifications.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <BellOff className="h-16 w-16 text-slate-300 mb-4" />
        <h3 className="text-lg font-semibold text-slate-900">No notifications</h3>
        <p className="text-slate-500 mt-1">You're all caught up!</p>
      </div>
    );
  }

  if (viewMode === 'compact') {
    return (
      <div className="space-y-1">
        {notifications.map((notification) => (
          <NotificationCompactItem key={notification.id} notification={notification} selected={selected.includes(notification.id)} onClick={onSelect} onToggleSelect={onToggleSelect} />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {notifications.map((notification) => (
        <NotificationItem key={notification.id} notification={notification} selected={selected.includes(notification.id)} onClick={onSelect} onToggleSelect={onToggleSelect} />
      ))}
    </div>
  );
}

function NotificationItem({ notification, selected, onClick, onToggleSelect }: { notification: Notification; selected: boolean; onClick: (n: Notification) => void; onToggleSelect: (id: string) => void }) {
  const typeConfig = getNotificationTypeConfig(notification.type);
  const priorityConfig = getPriorityConfig(notification.priority);
  const channels = notification.channels.map(c => getChannelConfig(c)).slice(0, 3);

  return (
    <Card
      className={`p-4 flex items-start gap-4 transition-colors cursor-pointer ${selected ? 'bg-blue-50 border-blue-200' : 'hover:bg-slate-50'}`}
      onClick={() => onClick(notification)}
    >
      <input type="checkbox" checked={selected} onChange={() => onToggleSelect(notification.id)} onClick={(e) => e.stopPropagation()} className="mt-1 h-4 w-4" />
      <div className={`flex-shrink-0 h-10 w-10 rounded-full flex items-center justify-center ${typeConfig.color} text-white`}>
        <span className="text-lg">{typeConfig.icon}</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h4 className={`font-semibold text-slate-900 ${!notification.read ? '' : 'text-slate-600'}`}>{notification.title}</h4>
              {!notification.read && <span className="h-2 w-2 rounded-full bg-blue-500" />}
              <Badge variant="outline" className={priorityConfig.color + ' text-xs'}>{priorityConfig.label}</Badge>
              {notification.priority === 'critical' && <Badge variant="destructive" className="text-xs animate-pulse">CRITICAL</Badge>}
            </div>
            <p className="text-sm text-slate-600 mt-1 line-clamp-2">{notification.body}</p>
            <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-slate-500">
              <span>{formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}</span>
              {notification.category && <Badge variant="outline" className="text-[9px]">{notification.category}</Badge>}
              {channels.map(c => <Badge key={c.label} variant="outline" className="text-[9px]">{c.icon} {c.label}</Badge>)}
              {notification.actionUrl && <Badge variant="outline" className="text-[9px]"><span className="underline">Action available</span></Badge>}
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            {notification.archived && <Badge variant="outline" className="text-xs"><ArchiveIcon className="h-2.5 w-2.5 mr-1" />Archived</Badge>}
            {notification.dismissed && <Badge variant="outline" className="text-xs"><XCircle className="h-2.5 w-2.5 mr-1" />Dismissed</Badge>}
          </div>
        </div>
      </div>
    </Card>
  );
}

function NotificationCompactItem({ notification, selected, onClick, onToggleSelect }: { notification: Notification; selected: boolean; onClick: (n: Notification) => void; onToggleSelect: (id: string) => void }) {
  const typeConfig = getNotificationTypeConfig(notification.type);
  const priorityConfig = getPriorityConfig(notification.priority);

  return (
    <Card
      className={`p-3 flex items-center gap-3 transition-colors cursor-pointer ${selected ? 'bg-blue-50 border-blue-200' : 'hover:bg-slate-50'}`}
      onClick={() => onClick(notification)}
    >
      <input type="checkbox" checked={selected} onChange={() => onToggleSelect(notification.id)} onClick={(e) => e.stopPropagation()} className="h-4 w-4" />
      <div className={`flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center ${typeConfig.color} text-white`}>
        <span className="text-sm">{typeConfig.icon}</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <h4 className={`font-medium text-slate-900 truncate ${!notification.read ? '' : 'text-slate-600'}`}>{notification.title}</h4>
          <Badge variant="outline" className={priorityConfig.color + ' text-xs shrink-0'}>{priorityConfig.label}</Badge>
        </div>
        <p className="text-sm text-slate-500 truncate mt-0.5">{notification.body}</p>
        <span className="text-xs text-slate-400">{formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}</span>
      </div>
    </Card>
  );
}

function NotificationDetailDialog({ notification, onClose, onMarkRead, onMarkUnread, onArchive, onDelete }: { notification: Notification; onClose: () => void; onMarkRead: () => void; onMarkUnread: () => void; onArchive: () => void; onDelete: () => void }) {
  const typeConfig = getNotificationTypeConfig(notification.type);
  const priorityConfig = getPriorityConfig(notification.priority);

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh]">
        <DialogHeader className="flex flex-row items-start justify-between">
          <div className="flex items-center gap-4">
            <div className={`h-12 w-12 rounded-full flex items-center justify-center ${typeConfig.color} text-white`}>
              <span className="text-2xl">{typeConfig.icon}</span>
            </div>
            <div>
              <DialogTitle>{notification.title}</DialogTitle>
              <DialogDescription>{notification.category} · {priorityConfig.label} priority</DialogDescription>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="h-5 w-5" /></Button>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh] p-4 space-y-4">
          <div className="prose prose-sm max-w-none whitespace-pre-wrap">{notification.body}</div>

          <div className="grid gap-4 md:grid-cols-3 border-t border-slate-200 pt-4">
            <div className="p-3 bg-slate-50 rounded-lg">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Status</p>
              <p className="font-medium capitalize">{notification.status}</p>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Channels</p>
              <p className="font-medium">{notification.channels.map(c => getChannelConfig(c).label).join(', ')}</p>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Created</p>
              <p className="font-medium">{format(new Date(notification.createdAt), 'PPpp')}</p>
            </div>
          </div>

          {notification.actionData && Object.keys(notification.actionData).length > 0 && (
            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Action Data</h4>
              <pre className="bg-slate-50 p-3 rounded text-sm overflow-auto max-h-40"><code>{JSON.stringify(notification.actionData, null, 2)}</code></pre>
            </div>
          )}

          {notification.metadata && (
            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Metadata</h4>
              <div className="grid gap-2 md:grid-cols-2 text-sm">
                {Object.entries(notification.metadata).map(([key, value]) => (
                  <div key={key} className="p-2 bg-slate-50 rounded">
                    <span className="text-slate-500">{key}:</span>
                    <span className="font-mono ml-2">{String(value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {notification.actionUrl && (
            <Button className="w-full" leftIcon={<ChevronRight className="h-4 w-4" />} onClick={() => window.open(notification.actionUrl!, '_blank')}>
              {notification.actionLabel || 'Take Action'}
            </Button>
          )}
        </ScrollArea>

        <DialogFooter className="border-t border-slate-200 flex-wrap gap-2">
          {!notification.read && <Button variant="default" onClick={onMarkRead} leftIcon={<Check className="h-4 w-4" />}>Mark as Read</Button>}
          {notification.read && <Button variant="outline" onClick={onMarkUnread} leftIcon={<X className="h-4 w-4" />}>Mark as Unread</Button>}
          {!notification.archived && <Button variant="outline" onClick={onArchive} leftIcon={<ArchiveIcon className="h-4 w-4" />}>Archive</Button>}
          <Button variant="destructive" onClick={onDelete} leftIcon={<Trash2 className="h-4 w-4" />}>Delete</Button>
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TemplatesView({ templates, onEdit, onCreate }: { templates: NotificationTemplate[]; onEdit: (t: NotificationTemplate | null) => void; onCreate: () => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">Notification Templates</h3>
        <Button onClick={onCreate} leftIcon={<Plus className="h-4 w-4" />}>Create Template</Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {templates.map((template) => (
          <Card key={template.id} className="p-4 hover:border-slate-400 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{getNotificationTypeConfig(template.type).icon}</span>
                <div>
                  <h4 className="font-semibold text-slate-900">{template.name}</h4>
                  <p className="text-sm text-slate-500">{template.description}</p>
                </div>
              </div>
              <Badge variant={template.isActive ? 'success' : 'outline'} className="text-xs">{template.isActive ? 'Active' : 'Inactive'}</Badge>
            </div>
            <div className="flex flex-wrap gap-1 mb-3">
              {template.channels.map(c => <Badge key={c} variant="outline" className="text-[9px]">{getChannelConfig(c).icon} {getChannelConfig(c).label}</Badge>)}
            </div>
            <div className="text-sm text-slate-500">
              <p>Priority: <span className="font-medium">{getPriorityConfig(template.defaultPriority).label}</span></p>
              <p>Version: <span className="font-medium">{template.version}</span></p>
            </div>
            <div className="mt-3 flex gap-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => onEdit(template)} leftIcon={<Edit className="h-3.5 w-3.5" />}>Edit</Button>
              <Button variant="outline" size="sm" onClick={() => { /* duplicate */ }} leftIcon={<Copy className="h-3.5 w-3.5" />}>Duplicate</Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function RulesView({ rules, onEdit, onCreate }: { rules: NotificationRule[]; onEdit: (r: NotificationRule | null) => void; onCreate: () => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">Notification Rules</h3>
        <Button onClick={onCreate} leftIcon={<Plus className="h-4 w-4" />}>Create Rule</Button>
      </div>
      {rules.length === 0 ? (
        <Card className="p-8 text-center">
          <AlertTriangle className="h-12 w-12 mx-auto text-slate-400 mb-4" />
          <h3 className="text-lg font-semibold text-slate-900">No rules configured</h3>
          <p className="text-slate-500 mt-1">Create rules to automate notification routing</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => (
            <Card key={rule.id} className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <Badge variant={rule.isActive ? 'success' : 'outline'} className="text-sm">{rule.isActive ? 'Active' : 'Inactive'}</Badge>
                <div>
                  <h4 className="font-semibold text-slate-900">{rule.name}</h4>
                  <p className="text-sm text-slate-500">{rule.description}</p>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Badge variant="outline">{rule.trigger.type}</Badge>
                  {rule.actions.map(a => <Badge key={a.type} variant="outline" className="text-xs">{a.type}</Badge>)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => onEdit(rule)} leftIcon={<Edit className="h-3.5 w-3.5" />}>Edit</Button>
                <Button variant="ghost" size="sm" className="text-red-500" onClick={() => { /* delete */ }} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Delete</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function PreferencesView({ preferences, onSave }: { preferences: NotificationPreference | undefined; onSave: (p: any) => void }) {
  if (!preferences) return <p className="text-center text-slate-500 py-8">Loading preferences...</p>;

  return (
    <div className="space-y-6 max-w-3xl">
      <h3 className="font-semibold text-slate-900">Notification Preferences</h3>

      <Card>
        <CardHeader><CardTitle>Delivery Frequency</CardTitle></CardHeader>
        <CardContent>
          <Select value={preferences.frequency} onValueChange={(v) => onSave({ ...preferences, frequency: v as any })} className="w-64">
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="immediate">Immediate</SelectItem>
              <SelectItem value="batched_hourly">Hourly Digest</SelectItem>
              <SelectItem value="batched_daily">Daily Digest</SelectItem>
              <SelectItem value="weekly_digest">Weekly Digest</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Quiet Hours</CardTitle></CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={preferences.quietHours.enabled} onChange={(e) => onSave({ ...preferences, quietHours: { ...preferences.quietHours, enabled: e.target.checked } })} className="h-4 w-4" />
              <span>Enable quiet hours</span>
            </label>
            {preferences.quietHours.enabled && (
              <>
                <Input type="time" value={preferences.quietHours.startTime} onChange={(e) => onSave({ ...preferences, quietHours: { ...preferences.quietHours, startTime: e.target.value } })} className="w-32" />
                <span>to</span>
                <Input type="time" value={preferences.quietHours.endTime} onChange={(e) => onSave({ ...preferences, quietHours: { ...preferences.quietHours, endTime: e.target.value } })} className="w-32" />
                <Select value={preferences.quietHours.timezone} onValueChange={(v) => onSave({ ...preferences, quietHours: { ...preferences.quietHours, timezone: v } })} className="w-48">
                  <SelectTrigger><SelectValue placeholder="Timezone" /></SelectTrigger>
                  <SelectContent>
                    {['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'].map(tz => <SelectItem key={tz} value={tz}>{tz}</SelectItem>)}
                  </SelectContent>
                </Select>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Category Preferences</CardTitle></CardHeader>
        <CardContent>
          <div className="space-y-3">
            {preferences.categories.map((cat, i) => (
              <div key={cat.category} className="flex items-center justify-between p-3 bg-slate-50 rounded">
                <div className="flex items-center gap-3">
                  <input type="checkbox" checked={cat.enabled} onChange={(e) => onSave({ ...preferences, categories: preferences.categories.map((c, j) => j === i ? { ...c, enabled: e.target.checked } : c) })} className="h-4 w-4" />
                  <span className="font-medium capitalize">{cat.category}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Select value={cat.priority} onValueChange={(v) => onSave({ ...preferences, categories: preferences.categories.map((c, j) => j === i ? { ...c, priority: v as any } : c) })} className="w-32">
                    <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(NOTIFICATION_PRIORITY_CONFIG).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Channel Preferences</CardTitle></CardHeader>
        <CardContent>
          <div className="space-y-3">
            {preferences.channels.map((ch, i) => (
              <div key={ch.channel} className="flex items-center justify-between p-3 bg-slate-50 rounded">
                <div className="flex items-center gap-3">
                  <input type="checkbox" checked={ch.enabled} onChange={(e) => onSave({ ...preferences, channels: preferences.channels.map((c, j) => j === i ? { ...c, enabled: e.target.checked } : c) })} className="h-4 w-4" />
                  <span className="flex items-center gap-1">
                    <span>{getChannelConfig(ch.channel).icon}</span>
                    <span className="font-medium capitalize">{getChannelConfig(ch.channel).label}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Select value={ch.priorityThreshold} onValueChange={(v) => onSave({ ...preferences, channels: preferences.channels.map((c, j) => j === i ? { ...c, priorityThreshold: v as any } : c) })} className="w-32">
                    <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(NOTIFICATION_PRIORITY_CONFIG).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatsView({ stats }: { stats: NotificationStats | undefined }) {
  if (!stats) return <p className="text-center text-slate-500 py-8">Loading stats...</p>;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total" value={stats.total} icon={<Bell className="h-5 w-5" />} color="bg-slate-500" />
        <StatCard label="Unread" value={stats.unread} icon={<Bell className="h-5 w-5" />} color="bg-blue-500" />
        <StatCard label="Read" value={stats.read} icon={<CheckCircle className="h-5 w-5" />} color="bg-emerald-500" />
        <StatCard label="Engagement" value={`${stats.engagementRate.toFixed(1)}%`} icon={<BarChart3 className="h-5 w-5" />} color="bg-purple-500" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>By Type</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {Object.entries(stats.byType).map(([type, count]) => (
                <div key={type} className="flex items-center justify-between">
                  <span className="flex items-center gap-2"><span>{getNotificationTypeConfig(type as NotificationType).icon}</span> {getNotificationTypeConfig(type as NotificationType).label}</span>
                  <span className="font-mono">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>By Category</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {Object.entries(stats.byCategory).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([cat, count]) => (
                <div key={cat} className="flex items-center justify-between">
                  <span className="capitalize">{cat}</span>
                  <span className="font-mono">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Engagement Trend</CardTitle></CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats.trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} />
                <RechartsTooltip />
                <Line type="monotone" dataKey="sent" stroke="#0f172a" strokeWidth={2} name="Sent" />
                <Line type="monotone" dataKey="read" stroke="#2563eb" strokeWidth={2} name="Read" />
                <Line type="monotone" dataKey="clicked" stroke="#059669" strokeWidth={2} name="Clicked" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: number | string; icon: React.ReactNode; color: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{label}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
        </div>
        <div className={`${color} text-white p-3 rounded-lg`}>{icon}</div>
      </div>
    </Card>
  );
}

function TemplateDialog({ template, onClose, onSave }: { template: NotificationTemplate | null; onClose: () => void; onSave: (t: NotificationTemplate) => void }) {
  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>{template ? 'Edit Template' : 'Create Template'}</DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-4">
          <p className="text-sm text-slate-500">Template editor would go here</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave(template!)}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RuleDialog({ rule, onClose, onSave }: { rule: NotificationRule | null; onClose: () => void; onSave: (r: NotificationRule) => void }) {
  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>{rule ? 'Edit Rule' : 'Create Rule'}</DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-4">
          <p className="text-sm text-slate-500">Rule editor would go here</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave(rule!)}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PreferencesDialog({ preferences, onClose, onSave }: { preferences: NotificationPreference | undefined; onClose: () => void; onSave: (p: any) => void }) {
  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>Notification Preferences</DialogTitle>
        </DialogHeader>
        <ScrollArea className="max-h-[70vh] p-4">
          <PreferencesView preferences={preferences} onSave={onSave} />
        </ScrollArea>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave(preferences)}>Save Preferences</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EmbeddedNotifications({ notifications, unreadCount, onClick }: { notifications: Notification[]; unreadCount: number; onClick: (n: Notification) => void }) {
  return (
    <div className="h-full flex flex-col">
      <div className="border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <h3 className="font-semibold text-slate-900 flex items-center gap-2">
          <Bell className="h-5 w-5" />
          Notifications
          {unreadCount > 0 && <Badge variant="default" className="text-xs">{unreadCount}</Badge>}
        </h3>
        <Button variant="ghost" size="icon"><BellOff className="h-4 w-4" /></Button>
      </div>
      <ScrollArea className="flex-1">
        <NotificationList notifications={notifications} viewMode="compact" selected={[]} onSelect={onClick} onToggleSelect={() => {}} />
      </ScrollArea>
    </div>
  );
}