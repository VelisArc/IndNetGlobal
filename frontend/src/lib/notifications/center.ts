'use client';

export interface Notification {
  id: string;
  userId: string;
  organizationId: string;
  type: NotificationType;
  category: NotificationCategory;
  priority: NotificationPriority;
  title: string;
  body: string;
  summary?: string;
  actionData?: Record<string, any>;
  actionUrl?: string;
  actionLabel?: string;
  channels: NotificationChannel[];
  status: NotificationStatus;
  read: boolean;
  readAt?: Date;
  archived: boolean;
  archivedAt?: Date;
  dismissed: boolean;
  dismissedAt?: Date;
  scheduledFor?: Date;
  sentAt?: Date;
  deliveredAt?: Date;
  clickedAt?: Date;
  expiresAt?: Date;
  metadata: NotificationMetadata;
  createdAt: Date;
  updatedAt: Date;
}

export type NotificationType =
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'alert'
  | 'reminder'
  | 'approval_request'
  | 'approval_response'
  | 'status_change'
  | 'assignment'
  | 'mention'
  | 'comment'
  | 'message'
  | 'system'
  | 'security'
  | 'billing'
  | 'marketing'
  | 'custom';

export type NotificationCategory =
  | 'procurement'
  | 'suppliers'
  | 'inventory'
  | 'orders'
  | 'shipments'
  | 'payments'
  | 'contracts'
  | 'quality'
  | 'compliance'
  | 'analytics'
  | 'system'
  | 'account'
  | 'team'
  | 'security'
  | 'billing'
  | 'marketing'
  | 'custom';

export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent' | 'critical';

export type NotificationChannel = 'in_app' | 'email' | 'sms' | 'push' | 'webhook' | 'slack' | 'teams';

export type NotificationStatus = 'pending' | 'sent' | 'delivered' | 'read' | 'clicked' | 'archived' | 'dismissed' | 'failed' | 'expired';

export interface NotificationMetadata {
  source: string;
  sourceId?: string;
  entityType?: string;
  entityId?: string;
  correlationId?: string;
  tags?: string[];
  customFields?: Record<string, any>;
  deliveryAttempts?: number;
  lastDeliveryAttempt?: Date;
  deliveryError?: string;
  batchId?: string;
  templateId?: string;
  templateVersion?: string;
}

export interface NotificationTemplate {
  id: string;
  name: string;
  description: string;
  type: NotificationType;
  category: NotificationCategory;
  subject: string;
  title: string;
  body: string;
  summary?: string;
  channels: NotificationChannel[];
  variables: TemplateVariable[];
  defaultPriority: NotificationPriority;
  defaultChannels: NotificationChannel[];
  isActive: boolean;
  version: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TemplateVariable {
  name: string;
  label: string;
  type: 'string' | 'number' | 'date' | 'boolean' | 'url' | 'email' | 'phone';
  required: boolean;
  defaultValue?: any;
  description?: string;
  validation?: { pattern?: string; min?: number; max?: number };
}

export interface NotificationPreference {
  userId: string;
  organizationId: string;
  categories: CategoryPreference[];
  channels: ChannelPreference[];
  quietHours: QuietHours;
  frequency: 'immediate' | 'batched_hourly' | 'batched_daily' | 'weekly_digest';
  language: string;
  timezone: string;
  updatedAt: Date;
}

export interface CategoryPreference {
  category: NotificationCategory;
  enabled: boolean;
  channels: NotificationChannel[];
  priority: NotificationPriority;
}

export interface ChannelPreference {
  channel: NotificationChannel;
  enabled: boolean;
  categories: NotificationCategory[];
  priorityThreshold: NotificationPriority;
}

export interface QuietHours {
  enabled: boolean;
  startTime: string;
  endTime: string;
  timezone: string;
  days: number[];
}

export interface NotificationRule {
  id: string;
  name: string;
  description: string;
  organizationId: string;
  trigger: NotificationTrigger;
  conditions: NotificationCondition[];
  actions: NotificationAction[];
  isActive: boolean;
  priority: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface NotificationTrigger {
  type: 'event' | 'schedule' | 'condition' | 'webhook' | 'manual';
  event?: string;
  schedule?: string;
  condition?: string;
  webhookUrl?: string;
}

export interface NotificationCondition {
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'greater_than' | 'less_than' | 'in' | 'not_in' | 'is_empty' | 'is_not_empty';
  value: any;
  logicalOperator?: 'AND' | 'OR';
}

export interface NotificationAction {
  type: 'send_notification' | 'send_email' | 'send_sms' | 'send_push' | 'call_webhook' | 'create_task' | 'assign_user' | 'escalate' | 'delay' | 'branch';
  config: Record<string, any>;
  delay?: number;
  retryPolicy?: RetryPolicy;
}

export interface RetryPolicy {
  maxAttempts: number;
  backoffMultiplier: number;
  initialDelayMs: number;
  maxDelayMs: number;
}

export interface NotificationBatch {
  id: string;
  name: string;
  notifications: string[];
  status: 'pending' | 'processing' | 'completed' | 'failed';
  scheduledFor: Date;
  processedAt?: Date;
  completedAt?: Date;
  failedCount: number;
  successCount: number;
  createdAt: Date;
}

export interface NotificationDigest {
  id: string;
  userId: string;
  period: 'hourly' | 'daily' | 'weekly';
  notifications: Notification[];
  generatedAt: Date;
  sentAt?: Date;
}

export interface NotificationStats {
  total: number;
  unread: number;
  read: number;
  archived: number;
  dismissed: number;
  byType: Record<NotificationType, number>;
  byCategory: Record<NotificationCategory, number>;
  byPriority: Record<NotificationPriority, number>;
  byChannel: Record<NotificationChannel, number>;
  byStatus: Record<NotificationStatus, number>;
  trends: { date: string; sent: number; read: number; clicked: number }[];
  topTemplates: { templateId: string; count: number }[];
  engagementRate: number;
}

export const NOTIFICATION_TYPE_CONFIG: Record<NotificationType, { icon: string; color: string; label: string }> = {
  info: { icon: 'ℹ️', color: 'bg-blue-500', label: 'Information' },
  success: { icon: '✅', color: 'bg-emerald-500', label: 'Success' },
  warning: { icon: '⚠️', color: 'bg-amber-500', label: 'Warning' },
  error: { icon: '❌', color: 'bg-red-500', label: 'Error' },
  alert: { icon: '🚨', color: 'bg-red-600', label: 'Alert' },
  reminder: { icon: '⏰', color: 'bg-blue-600', label: 'Reminder' },
  approval_request: { icon: '📋', color: 'bg-purple-500', label: 'Approval Request' },
  approval_response: { icon: '✅', color: 'bg-emerald-600', label: 'Approval Response' },
  status_change: { icon: '🔄', color: 'bg-indigo-500', label: 'Status Change' },
  assignment: { icon: '👤', color: 'bg-teal-500', label: 'Assignment' },
  mention: { icon: '💬', color: 'bg-pink-500', label: 'Mention' },
  comment: { icon: '💭', color: 'bg-violet-500', label: 'Comment' },
  message: { icon: '📨', color: 'bg-cyan-500', label: 'Message' },
  system: { icon: '⚙️', color: 'bg-slate-500', label: 'System' },
  security: { icon: '🔒', color: 'bg-red-700', label: 'Security' },
  billing: { icon: '💳', color: 'bg-amber-600', label: 'Billing' },
  marketing: { icon: '📢', color: 'bg-purple-600', label: 'Marketing' },
  custom: { icon: '📌', color: 'bg-gray-500', label: 'Custom' },
};

export const NOTIFICATION_PRIORITY_CONFIG: Record<NotificationPriority, { label: string; color: string; order: number }> = {
  low: { label: 'Low', color: 'bg-slate-100 text-slate-700', order: 1 },
  normal: { label: 'Normal', color: 'bg-blue-100 text-blue-700', order: 2 },
  high: { label: 'High', color: 'bg-amber-100 text-amber-700', order: 3 },
  urgent: { label: 'Urgent', color: 'bg-orange-100 text-orange-700', order: 4 },
  critical: { label: 'Critical', color: 'bg-red-100 text-red-700', order: 5 },
};

export const NOTIFICATION_CHANNEL_CONFIG: Record<NotificationChannel, { icon: string; label: string; color: string }> = {
  in_app: { icon: '🔔', label: 'In-App', color: 'bg-slate-500' },
  email: { icon: '📧', label: 'Email', color: 'bg-blue-500' },
  sms: { icon: '📱', label: 'SMS', color: 'bg-green-500' },
  push: { icon: '📲', label: 'Push', color: 'bg-purple-500' },
  webhook: { icon: '🔗', label: 'Webhook', color: 'bg-orange-500' },
  slack: { icon: '💬', label: 'Slack', color: 'bg-pink-500' },
  teams: { icon: '👥', label: 'Teams', color: 'bg-indigo-500' },
};

export function getNotificationTypeConfig(type: NotificationType) {
  return NOTIFICATION_TYPE_CONFIG[type] || NOTIFICATION_TYPE_CONFIG.custom;
}

export function getPriorityConfig(priority: NotificationPriority) {
  return NOTIFICATION_PRIORITY_CONFIG[priority];
}

export function getChannelConfig(channel: NotificationChannel) {
  return NOTIFICATION_CHANNEL_CONFIG[channel];
}

export function shouldShowNotification(notification: Notification, preferences: NotificationPreference): boolean {
  const categoryPref = preferences.categories.find(c => c.category === notification.category);
  if (!categoryPref || !categoryPref.enabled) return false;

  const channelPref = preferences.channels.find(c => c.channel === 'in_app');
  if (!channelPref || !channelPref.enabled) return false;

  const priorityOrder = { low: 1, normal: 2, high: 3, urgent: 4, critical: 5 };
  if (priorityOrder[notification.priority] < priorityOrder[channelPref.priorityThreshold]) return false;

  if (preferences.quietHours.enabled) {
    const now = new Date();
    const userTime = new Date(now.toLocaleString('en-US', { timeZone: preferences.quietHours.timezone }));
    const currentMinutes = userTime.getHours() * 60 + userTime.getMinutes();
    const startMinutes = parseTime(preferences.quietHours.startTime);
    const endMinutes = parseTime(preferences.quietHours.endTime);
    const currentDay = userTime.getDay();

    if (preferences.quietHours.days.includes(currentDay)) {
      if (startMinutes <= endMinutes) {
        if (currentMinutes >= startMinutes && currentMinutes < endMinutes) return false;
      } else {
        if (currentMinutes >= startMinutes || currentMinutes < endMinutes) return false;
      }
    }
  }

  return true;
}

function parseTime(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export const DEFAULT_NOTIFICATION_TEMPLATES: NotificationTemplate[] = [
  {
    id: 'po_created',
    name: 'Purchase Order Created',
    description: 'Notify buyer when PO is created',
    type: 'info',
    category: 'orders',
    subject: 'New Purchase Order Created: {{po_number}}',
    title: 'Purchase Order Created',
    body: 'Purchase order {{po_number}} for {{supplier_name}} has been created with total amount {{currency}} {{total_amount}}.',
    channels: ['in_app', 'email'],
    variables: [
      { name: 'po_number', label: 'PO Number', type: 'string', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'string', required: true },
      { name: 'total_amount', label: 'Total Amount', type: 'number', required: true },
      { name: 'currency', label: 'Currency', type: 'string', required: true, defaultValue: 'INR' },
    ],
    defaultPriority: 'normal',
    defaultChannels: ['in_app', 'email'],
    isActive: true,
    version: '1.0',
    createdBy: 'system',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'po_approved',
    name: 'Purchase Order Approved',
    description: 'Notify requester when PO is approved',
    type: 'success',
    category: 'orders',
    subject: 'Purchase Order Approved: {{po_number}}',
    title: 'Purchase Order Approved',
    body: 'Your purchase order {{po_number}} has been approved by {{approver_name}}. The order has been sent to {{supplier_name}}.',
    channels: ['in_app', 'email', 'push'],
    variables: [
      { name: 'po_number', label: 'PO Number', type: 'string', required: true },
      { name: 'approver_name', label: 'Approver Name', type: 'string', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'string', required: true },
    ],
    defaultPriority: 'normal',
    defaultChannels: ['in_app', 'email', 'push'],
    isActive: true,
    version: '1.0',
    createdBy: 'system',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'delivery_overdue',
    name: 'Delivery Overdue',
    description: 'Alert when delivery is overdue',
    type: 'warning',
    category: 'shipments',
    subject: 'URGENT: Delivery Overdue - PO {{po_number}}',
    title: 'Delivery Overdue Alert',
    body: 'Delivery for PO {{po_number}} from {{supplier_name}} is {{days_overdue}} days overdue. Expected delivery was {{expected_date}}.',
    channels: ['in_app', 'email', 'sms', 'slack'],
    variables: [
      { name: 'po_number', label: 'PO Number', type: 'string', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'string', required: true },
      { name: 'days_overdue', label: 'Days Overdue', type: 'number', required: true },
      { name: 'expected_date', label: 'Expected Date', type: 'date', required: true },
    ],
    defaultPriority: 'high',
    defaultChannels: ['in_app', 'email', 'sms', 'slack'],
    isActive: true,
    version: '1.0',
    createdBy: 'system',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'invoice_received',
    name: 'Invoice Received',
    description: 'Notify when supplier invoice is received',
    type: 'info',
    category: 'payments',
    subject: 'Invoice Received: {{invoice_number}}',
    title: 'Invoice Received',
    body: 'Invoice {{invoice_number}} from {{supplier_name}} for {{currency}} {{amount}} has been received. Due date: {{due_date}}.',
    channels: ['in_app', 'email'],
    variables: [
      { name: 'invoice_number', label: 'Invoice Number', type: 'string', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'string', required: true },
      { name: 'amount', label: 'Amount', type: 'number', required: true },
      { name: 'currency', label: 'Currency', type: 'string', required: true, defaultValue: 'INR' },
      { name: 'due_date', label: 'Due Date', type: 'date', required: true },
    ],
    defaultPriority: 'normal',
    defaultChannels: ['in_app', 'email'],
    isActive: true,
    version: '1.0',
    createdBy: 'system',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'approval_required',
    name: 'Approval Required',
    description: 'Request approval from designated approver',
    type: 'approval_request',
    category: 'procurement',
    subject: 'Approval Required: {{request_type}} - {{title}}',
    title: 'Approval Required',
    body: 'You have a pending approval request for {{request_type}}: {{title}}. {{description}} Please review and take action.',
    channels: ['in_app', 'email', 'push', 'slack'],
    variables: [
      { name: 'request_type', label: 'Request Type', type: 'string', required: true },
      { name: 'title', label: 'Title', type: 'string', required: true },
      { name: 'description', label: 'Description', type: 'string', required: false },
    ],
    defaultPriority: 'high',
    defaultChannels: ['in_app', 'email', 'push', 'slack'],
    isActive: true,
    version: '1.0',
    createdBy: 'system',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'quality_ncr_created',
    name: 'Quality NCR Created',
    description: 'Notify quality team of new NCR',
    type: 'alert',
    category: 'quality',
    subject: 'New NCR Created: {{ncr_number}} - {{severity}}',
    title: 'Non-Conformance Report Created',
    body: 'A new {{severity}} NCR ({{ncr_number}}) has been created for {{product_name}}. {{description}} Immediate attention required.',
    channels: ['in_app', 'email', 'sms', 'slack'],
    variables: [
      { name: 'ncr_number', label: 'NCR Number', type: 'string', required: true },
      { name: 'severity', label: 'Severity', type: 'string', required: true },
      { name: 'product_name', label: 'Product Name', type: 'string', required: true },
      { name: 'description', label: 'Description', type: 'string', required: false },
    ],
    defaultPriority: 'critical',
    defaultChannels: ['in_app', 'email', 'sms', 'slack'],
    isActive: true,
    version: '1.0',
    createdBy: 'system',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

export function renderTemplate(template: NotificationTemplate, variables: Record<string, any>): { subject: string; title: string; body: string } {
  let subject = template.subject;
  let title = template.title;
  let body = template.body;

  Object.entries(variables).forEach(([key, value]) => {
    const placeholder = `{{${key}}}`;
    const stringValue = String(value);
    subject = subject.replace(new RegExp(placeholder, 'g'), stringValue);
    title = title.replace(new RegExp(placeholder, 'g'), stringValue);
    body = body.replace(new RegExp(placeholder, 'g'), stringValue);
  });

  return { subject, title, body };
}