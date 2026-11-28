'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Mail,
  Send,
  FileText,
  Users,
  BarChart2,
  Settings,
  Plus,
  Eye,
  Edit,
  Trash2,
  Download,
  Upload,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RefreshCw,
  Zap,
  Database,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Copy,
  Share2,
  GitBranch,
  FlaskConical,
  Trophy,
  MessageSquare,
  Smartphone,
  Globe,
  Link,
} from 'lucide-react';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Toaster, toast } from 'sonner';

const dateLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const dateTimeLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleString('en-US', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const CHANNELS = [
  { value: 'email', label: 'Email', icon: Mail },
  { value: 'sms', label: 'SMS', icon: Smartphone },
  { value: 'push', label: 'Push', icon: Bell },
  { value: 'in_app', label: 'In-App', icon: MessageSquare },
  { value: 'webhook', label: 'Webhook', icon: Link },
  { value: 'slack', label: 'Slack', icon: MessageSquare },
  { value: 'teams', label: 'Teams', icon: Users },
  { value: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
];

const TEMPLATE_TYPES = [
  { value: 'transactional', label: 'Transactional' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'system', label: 'System' },
  { value: 'alert', label: 'Alert' },
  { value: 'reminder', label: 'Reminder' },
  { value: 'digest', label: 'Digest' },
];

const TEMPLATE_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const CAMPAIGN_TYPES = [
  { value: 'one_time', label: 'One Time' },
  { value: 'ab_test', label: 'A/B Test' },
];

const CAMPAIGN_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'running', label: 'Running' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'failed', label: 'Failed' },
];

const DELIVERY_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'queued', label: 'Queued' },
  { value: 'sent', label: 'Sent' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'opened', label: 'Opened' },
  { value: 'clicked', label: 'Clicked' },
  { value: 'bounced', label: 'Bounced' },
  { value: 'failed', label: 'Failed' },
  { value: 'spam', label: 'Spam' },
  { value: 'unsubscribed', label: 'Unsubscribed' },
];

const AB_TEST_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'running', label: 'Running' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const AB_TEST_CRITERIA = [
  { value: 'open_rate', label: 'Open Rate' },
  { value: 'click_rate', label: 'Click Rate' },
];

const SUPPRESSION_REASONS = [
  { value: 'BOUNCE', label: 'Bounce' },
  { value: 'COMPLAINT', label: 'Complaint' },
  { value: 'UNSUBSCRIBE', label: 'Unsubscribe' },
  { value: 'MANUAL', label: 'Manual' },
];

const getStatusVariant = (status: string) => {
  const variants: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'secondary'> = {
    draft: 'secondary',
    active: 'success',
    inactive: 'secondary',
    scheduled: 'info',
    running: 'success',
    paused: 'warning',
    completed: 'success',
    cancelled: 'danger',
    failed: 'danger',
    pending: 'secondary',
    queued: 'info',
    sent: 'info',
    delivered: 'success',
    opened: 'success',
    clicked: 'success',
    bounced: 'danger',
    spam: 'danger',
    unsubscribed: 'warning',
  };
  return variants[status] || 'secondary';
};

const getChannelIcon = (channel: string) => {
  const ch = CHANNELS.find((c) => c.value === channel);
  return ch?.icon || Bell;
};

export default function NotificationHubPage() {
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'templates' | 'campaigns' | 'deliveries' | 'ab-tests' | 'providers' | 'suppression' | 'preferences'
  >('dashboard');

  // Templates State
  const [templates, setTemplates] = useState<any[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [tempTotal, setTempTotal] = useState(0);
  const [tempPage, setTempPage] = useState(1);
  const [tempLimit] = useState(20);
  const [tempFilters, setTempFilters] = useState({
    type: '',
    channel: '',
    status: '',
  });

  // Campaigns State
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [campaignsLoading, setCampaignsLoading] = useState(true);
  const [campTotal, setCampTotal] = useState(0);
  const [campPage, setCampPage] = useState(1);
  const [campLimit] = useState(20);
  const [campFilters, setCampFilters] = useState({
    type: '',
    status: '',
  });

  // Deliveries State
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [deliveriesLoading, setDeliveriesLoading] = useState(true);
  const [delTotal, setDelTotal] = useState(0);
  const [delPage, setDelPage] = useState(1);
  const [delLimit] = useState(20);
  const [delFilters, setDelFilters] = useState({
    status: '',
    channel: '',
  });

  // A/B Tests State
  const [abTests, setAbTests] = useState<any[]>([]);
  const [abTestsLoading, setAbTestsLoading] = useState(true);
  const [abTotal, setAbTotal] = useState(0);
  const [abPage, setAbPage] = useState(1);
  const [abLimit] = useState(20);
  const [abFilters, setAbFilters] = useState({
    status: '',
  });

  // Providers State
  const [providers, setProviders] = useState<any[]>([]);
  const [providersLoading, setProvidersLoading] = useState(true);
  const [provTotal, setProvTotal] = useState(0);
  const [provPage, setProvPage] = useState(1);
  const [provLimit] = useState(20);
  const [provFilters, setProvFilters] = useState({
    channel: '',
    is_active: '',
  });

  // Suppression State
  const [suppressions, setSuppressions] = useState<any[]>([]);
  const [suppressionsLoading, setSuppressionsLoading] = useState(true);
  const [suppTotal, setSuppTotal] = useState(0);
  const [suppPage, setSuppPage] = useState(1);
  const [suppLimit] = useState(20);
  const [suppFilters, setSuppFilters] = useState({
    reason: '',
    is_active: '',
  });

  // Dashboard State
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState<any>(null);

  // Preferences State
  const [preferencesLoading, setPreferencesLoading] = useState(true);
  const [preferences, setPreferences] = useState<any>(null);

  // Modals
  const [createTempModal, setCreateTempModal] = useState(false);
  const [createCampModal, setCreateCampModal] = useState(false);
  const [createProvModal, setCreateProvModal] = useState(false);
  const [createSuppModal, setCreateSuppModal] = useState(false);
  const [viewTempModal, setViewTempModal] = useState<any | null>(null);
  const [viewCampModal, setViewCampModal] = useState<any | null>(null);
  const [renderTempModal, setRenderTempModal] = useState<any | null>(null);
  const [editTempModal, setEditTempModal] = useState<any | null>(null);
  const [editTempForm, setEditTempForm] = useState({ name: '', description: '', subject: '', content: '', textContent: '', isActive: true });

  // Forms
  const [tempForm, setTempForm] = useState({
    template_key: '',
    name: '',
    description: '',
    type: 'transactional',
    channel: 'email',
    subject: '',
    content: '',
    html_content: '',
    text_content: '',
  });

  const [campForm, setCampForm] = useState({
    campaign_key: '',
    name: '',
    description: '',
    type: 'one_time',
    template_id: '',
    audience_type: 'all',
    audience_user_ids: '',
    segment_id: '',
    schedule_type: 'immediate',
    scheduled_at: '',
    ab_criteria: 'open_rate',
    ab_min_sample_size: '10',
    variant_a_subject: '',
    variant_a_content: '',
    variant_b_subject: '',
    variant_b_content: '',
  });

  const [provForm, setProvForm] = useState({
    channel: 'email',
    provider: '',
    is_active: true,
    is_default: false,
  });
  const [providerConfigText, setProviderConfigText] = useState('{}');
  const [providerCredentialsText, setProviderCredentialsText] = useState('{}');

  const [suppForm, setSuppForm] = useState({
    email: '',
    phone: '',
    reason: 'MANUAL',
    details: '',
  });

  const [renderForm, setRenderForm] = useState({
    template_id: '',
    variables: '{}',
  });

  const [saving, setSaving] = useState(false);

  // Fetch functions
  const fetchTemplates = async (page = 1, reset = false) => {
    setTemplatesLoading(true);
    try {
      const params = new URLSearchParams({
        limit: tempLimit.toString(),
        page: page.toString(),
      });
      if (tempFilters.type) params.append('type', tempFilters.type);
      if (tempFilters.channel) params.append('channel', tempFilters.channel);
      if (tempFilters.status) params.append('isActive', String(tempFilters.status === 'active'));

      const response = await apiGet<any>(`/notification-hub/templates?${params}`);
      const rows = response.data.map((row: any) => ({
        ...row,
        template_key: row.key,
        text_content: row.textContent,
        created_at: row.createdAt,
        is_active: row.isActive,
        status: row.isActive ? 'active' : 'inactive',
      }));
      if (reset) setTemplates(rows);
      else setTemplates((prev) => [...prev, ...rows]);
      setTempTotal(response.total);
      setTempPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load templates');
    } finally {
      setTemplatesLoading(false);
    }
  };

  const fetchCampaigns = async (page = 1, reset = false) => {
    setCampaignsLoading(true);
    try {
      const params = new URLSearchParams({
        limit: campLimit.toString(),
        page: page.toString(),
      });
      if (campFilters.type) params.append('type', campFilters.type);
      if (campFilters.status) params.append('status', campFilters.status);

      const response = await apiGet<any>(`/notification-hub/campaigns?${params}`);
      const rows = response.data.map((row: any) => ({
        ...row,
        campaign_key: row.key,
        created_at: row.createdAt,
        started_at: row.startedAt,
        completed_at: row.completedAt,
        type: row.metadata?.type || 'one_time',
        winner_variant: row.metadata?.winner_variant,
      }));
      if (reset) setCampaigns(rows);
      else setCampaigns((prev) => [...prev, ...rows]);
      setCampTotal(response.total);
      setCampPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load campaigns');
    } finally {
      setCampaignsLoading(false);
    }
  };

  const fetchDeliveries = async (page = 1, reset = false) => {
    setDeliveriesLoading(true);
    try {
      const params = new URLSearchParams({
        limit: delLimit.toString(),
        offset: ((page - 1) * delLimit).toString(),
      });
      if (delFilters.status) params.append('status', delFilters.status);
      if (delFilters.channel) params.append('channel', delFilters.channel);

      const response = await apiGet<any>(`/notification-hub/deliveries?${params}`);
      if (reset) setDeliveries(response.data);
      else setDeliveries((prev) => [...prev, ...response.data]);
      setDelTotal(response.total);
      setDelPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load deliveries');
    } finally {
      setDeliveriesLoading(false);
    }
  };

  const fetchAbTests = async (page = 1, reset = false) => {
    setAbTestsLoading(true);
    try {
      const params = new URLSearchParams({
        limit: abLimit.toString(),
        offset: ((page - 1) * abLimit).toString(),
      });
      if (abFilters.status) params.append('status', abFilters.status);

      const response = await apiGet<any>(`/notification-hub/ab-tests?${params}`);
      if (reset) setAbTests(response.data);
      else setAbTests((prev) => [...prev, ...response.data]);
      setAbTotal(response.total);
      setAbPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load A/B tests');
    } finally {
      setAbTestsLoading(false);
    }
  };

  const fetchProviders = async (page = 1, reset = false) => {
    setProvidersLoading(true);
    try {
      const params = new URLSearchParams({
        limit: provLimit.toString(),
        offset: ((page - 1) * provLimit).toString(),
      });
      if (provFilters.channel) params.append('channel', provFilters.channel);
      if (provFilters.is_active) params.append('is_active', provFilters.is_active);

      const response = await apiGet<any>(`/notification-hub/providers?${params}`);
      if (reset) setProviders(response.data);
      else setProviders((prev) => [...prev, ...response.data]);
      setProvTotal(response.total);
      setProvPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load providers');
    } finally {
      setProvidersLoading(false);
    }
  };

  const fetchSuppressions = async (page = 1, reset = false) => {
    setSuppressionsLoading(true);
    try {
      const params = new URLSearchParams({
        limit: suppLimit.toString(),
        offset: ((page - 1) * suppLimit).toString(),
      });
      if (suppFilters.reason) params.append('reason', suppFilters.reason);
      if (suppFilters.is_active) params.append('is_active', suppFilters.is_active);

      const response = await apiGet<any>(`/notification-hub/suppression?${params}`);
      if (reset) setSuppressions(response.data);
      else setSuppressions((prev) => [...prev, ...response.data]);
      setSuppTotal(response.total);
      setSuppPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load suppression list');
    } finally {
      setSuppressionsLoading(false);
    }
  };

  const fetchDashboard = async () => {
    setDashboardLoading(true);
    try {
      const data = await apiGet<any>('/notification-hub/dashboard/summary');
      setDashboardData(data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load dashboard');
    } finally {
      setDashboardLoading(false);
    }
  };

  const fetchPreferences = async () => {
    setPreferencesLoading(true);
    try {
      const data = await apiGet<any>('/notification-hub/preferences');
      setPreferences(data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load preferences');
    } finally {
      setPreferencesLoading(false);
    }
  };

  useEffect(() => {
    switch (activeTab) {
      case 'templates':
        fetchTemplates(1, true);
        break;
      case 'campaigns':
        fetchCampaigns(1, true);
        break;
      case 'deliveries':
        fetchDeliveries(1, true);
        break;
      case 'ab-tests':
        fetchAbTests(1, true);
        break;
      case 'providers':
        fetchProviders(1, true);
        break;
      case 'suppression':
        fetchSuppressions(1, true);
        break;
      case 'preferences':
        fetchPreferences();
        break;
      case 'dashboard':
        fetchDashboard();
        break;
    }
  }, [activeTab]);

  // Actions
  const createTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempForm.template_key || !tempForm.name || !tempForm.content) {
      toast.error('Key, Name, and Content are required');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/notification-hub/templates', {
        key: tempForm.template_key,
        name: tempForm.name,
        description: tempForm.description || undefined,
        type: tempForm.type,
        channel: tempForm.channel,
        subject: tempForm.subject || undefined,
        content: tempForm.html_content || tempForm.content,
        textContent: tempForm.text_content || (tempForm.html_content ? tempForm.content : undefined),
      });
      toast.success('Template created');
      setCreateTempModal(false);
      resetTempForm();
      fetchTemplates(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create template');
    } finally {
      setSaving(false);
    }
  };

  const publishTemplate = async (id: string) => {
    try {
      await apiPut(`/notification-hub/templates/${id}`, { isActive: true });
      toast.success('Template published');
      fetchTemplates(tempPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to publish template');
    }
  };

  const editTemplate = (template: any) => {
    setEditTempModal(template);
    setEditTempForm({
      name: template.name || '',
      description: template.description || '',
      subject: template.subject || '',
      content: template.content || '',
      textContent: template.textContent || '',
      isActive: Boolean(template.isActive),
    });
  };

  const saveTemplateEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTempModal) return;
    try {
      await apiPut(`/notification-hub/templates/${editTempModal.id}`, editTempForm);
      toast.success('Template updated');
      setEditTempModal(null);
      fetchTemplates(tempPage, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update template');
    }
  };

  const exportTemplate = (template: any) => {
    const blob = new Blob([JSON.stringify({
      key: template.key,
      name: template.name,
      description: template.description,
      channel: template.channel,
      type: template.type,
      subject: template.subject,
      content: template.content,
      textContent: template.textContent,
      variablesSchema: template.variablesSchema,
    }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${template.key || 'notification-template'}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const renderTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renderForm.template_id || !renderForm.variables) {
      toast.error('Template and variables are required');
      return;
    }
    setSaving(true);
    try {
      let vars = {};
      try {
        vars = JSON.parse(renderForm.variables);
      } catch {
        toast.error('Invalid JSON variables');
        setSaving(false);
        return;
      }
      const rendered = await apiPost(`/notification-hub/templates/${renderForm.template_id}/render`, { variables: vars });
      setRenderTempModal(rendered);
      toast.success('Template rendered');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to render template');
    } finally {
      setSaving(false);
    }
  };

  const createCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campForm.campaign_key || !campForm.name || !campForm.template_id) {
      toast.error('Key, Name, and Template are required');
      return;
    }
    setSaving(true);
    try {
      const userIds = campForm.audience_user_ids.split(/[\n,;]+/).map((id) => id.trim()).filter(Boolean);
      if (campForm.audience_type === 'list' && userIds.length === 0) {
        toast.error('Enter at least one user ID for a list audience');
        setSaving(false);
        return;
      }
      if (campForm.audience_type === 'segment' && !campForm.segment_id.trim()) {
        toast.error('Enter a segment ID');
        setSaving(false);
        return;
      }
      if (campForm.schedule_type === 'scheduled' && !campForm.scheduled_at) {
        toast.error('Choose a scheduled start time');
        setSaving(false);
        return;
      }
      const minSampleSize = Number(campForm.ab_min_sample_size);
      if (campForm.type === 'ab_test') {
        const variantA = `${campForm.variant_a_subject.trim()}\n${campForm.variant_a_content.trim()}`;
        const variantB = `${campForm.variant_b_subject.trim()}\n${campForm.variant_b_content.trim()}`;
        if ((!campForm.variant_a_subject.trim() && !campForm.variant_a_content.trim()
          && !campForm.variant_b_subject.trim() && !campForm.variant_b_content.trim())
          || (variantA === variantB)) {
          toast.error('Set different subject or content for the A/B variants');
          setSaving(false);
          return;
        }
        if (!Number.isInteger(minSampleSize) || minSampleSize < 1) {
          toast.error('Minimum sample size must be a positive whole number');
          setSaving(false);
          return;
        }
      }
      await apiPost('/notification-hub/campaigns', {
        key: campForm.campaign_key,
        name: campForm.name,
        description: campForm.description || undefined,
        templateId: campForm.template_id,
        metadata: { type: campForm.type },
        audience: {
          type: campForm.audience_type,
          ...(campForm.audience_type === 'list' ? { userIds } : {}),
          ...(campForm.audience_type === 'segment' ? { segmentId: campForm.segment_id.trim() } : {}),
        },
        schedule: campForm.schedule_type === 'scheduled'
          ? { type: 'scheduled', startAt: new Date(campForm.scheduled_at).toISOString() }
          : { type: 'immediate' },
        ...(campForm.type === 'ab_test' ? {
          abTest: {
            enabled: true,
            variants: [
              { id: 'variant_a', name: 'Variant A', weight: 50, subject: campForm.variant_a_subject.trim() || undefined, content: campForm.variant_a_content.trim() || undefined },
              { id: 'variant_b', name: 'Variant B', weight: 50, subject: campForm.variant_b_subject.trim() || undefined, content: campForm.variant_b_content.trim() || undefined },
            ],
            winnerCriteria: campForm.ab_criteria,
            minSampleSize,
            confidenceLevel: 95,
            maxDurationHours: 72,
          },
        } : {}),
      });
      toast.success('Campaign created');
      setCreateCampModal(false);
      resetCampForm();
      fetchCampaigns(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create campaign');
    } finally {
      setSaving(false);
    }
  };

  const startCampaign = async (id: string, launchImmediately = false) => {
    try {
      const campaign = await apiPost<any>(`/notification-hub/campaigns/${id}/launch`, { launchImmediately });
      toast.success(campaign.status === 'scheduled' ? 'Campaign scheduled' : 'Campaign started');
      fetchCampaigns(campPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to start campaign');
    }
  };

  const pauseCampaign = async (id: string) => {
    const reason = prompt('Reason for pausing:');
    if (!reason) return;
    try {
      await apiPost(`/notification-hub/campaigns/${id}/pause`, { reason });
      toast.success('Campaign paused');
      fetchCampaigns(campPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to pause campaign');
    }
  };

  const resumeCampaign = async (id: string) => {
    try {
      await apiPost(`/notification-hub/campaigns/${id}/resume`, {});
      toast.success('Campaign resumed');
      fetchCampaigns(campPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to resume campaign');
    }
  };

  const completeAbTest = async (id: string) => {
    try {
      const campaign = await apiPost<any>(`/notification-hub/campaigns/${id}/complete-ab-test`, {});
      toast.success(`Winning variant: ${campaign.metadata?.winner_variant || 'selected'}`);
      fetchCampaigns(campPage);
      fetchAbTests(abPage, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to select an A/B test winner');
    }
  };

  const retryDelivery = async (id: string) => {
    try {
      await apiPost(`/notification-hub/deliveries/${id}/retry`, {});
      toast.success('Delivery retry queued');
      fetchDeliveries(delPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to retry delivery');
    }
  };

  const cancelCampaign = async (id: string) => {
    const reason = prompt('Reason for cancellation:');
    if (!reason) return;
    try {
      await apiPost(`/notification-hub/campaigns/${id}/cancel`, { reason });
      toast.success('Campaign cancelled');
      fetchCampaigns(campPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to cancel campaign');
    }
  };

  const createProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!provForm.provider) {
      toast.error('Provider name is required');
      return;
    }
    setSaving(true);
    try {
      const config = JSON.parse(providerConfigText);
      const credentials = JSON.parse(providerCredentialsText);
      if (!config || typeof config !== 'object' || Array.isArray(config)
        || !credentials || typeof credentials !== 'object' || Array.isArray(credentials)) {
        throw new Error('Configuration and credentials must be JSON objects');
      }
      await apiPost('/notification-hub/providers', {
        name: provForm.provider.trim(),
        provider: provForm.provider.trim().toLowerCase(),
        channel: provForm.channel,
        configuration: { ...config, credentials },
        isDefault: provForm.is_default,
        isActive: provForm.is_active,
      });
      toast.success('Provider config created');
      setCreateProvModal(false);
      resetProvForm();
      fetchProviders(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create provider');
    } finally {
      setSaving(false);
    }
  };

  const addToSuppression = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suppForm.email && !suppForm.phone) {
      toast.error('Email or Phone is required');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/notification-hub/suppression', suppForm);
      toast.success('Added to suppression list');
      setCreateSuppModal(false);
      resetSuppForm();
      fetchSuppressions(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to add to suppression list');
    } finally {
      setSaving(false);
    }
  };

  const removeFromSuppression = async (id: string) => {
    if (!confirm('Remove from suppression list?')) return;
    try {
      await apiDelete(`/notification-hub/suppression/${id}`);
      toast.success('Removed from suppression list');
      fetchSuppressions(suppPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to remove from suppression list');
    }
  };

  const savePreferences = async () => {
    setSaving(true);
    try {
      const response = await apiPut('/notification-hub/preferences', {
        channel_preferences: preferences?.channel_preferences || {},
      });
      setPreferences(response);
      toast.success('Notification preferences saved');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  // Helpers
  const resetTempForm = () => {
    setTempForm({
      template_key: '',
      name: '',
      description: '',
      type: 'transactional',
      channel: 'email',
      subject: '',
      content: '',
      html_content: '',
      text_content: '',
    });
  };

  const resetCampForm = () => {
    setCampForm({
      campaign_key: '',
      name: '',
      description: '',
      type: 'one_time',
      template_id: '',
      audience_type: 'all',
      audience_user_ids: '',
      segment_id: '',
      schedule_type: 'immediate',
      scheduled_at: '',
      ab_criteria: 'open_rate',
      ab_min_sample_size: '10',
      variant_a_subject: '',
      variant_a_content: '',
      variant_b_subject: '',
      variant_b_content: '',
    });
  };

  const resetProvForm = () => {
    setProvForm({
      channel: 'email',
      provider: '',
      is_active: true,
      is_default: false,
    });
    setProviderConfigText('{}');
    setProviderCredentialsText('{}');
  };

  const resetSuppForm = () => {
    setSuppForm({
      email: '',
      phone: '',
      reason: 'MANUAL',
      details: '',
    });
  };

  // Render functions
  const renderDashboard = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div>
        <h2 className="text-2xl font-bold text-text">Notification Hub Dashboard</h2>
        <p className="mt-1 text-sm text-text-muted">Monitor campaigns, templates, deliveries, and engagement metrics</p>
      </div>

      {dashboardLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="p-5">
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : dashboardData ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Sent', value: dashboardData.notifications?.totals?.sent || 0, icon: Send, color: 'text-blue-500' },
              { label: 'Delivered', value: dashboardData.notifications?.totals?.delivered || 0, icon: CheckCircle, color: 'text-green-500' },
              { label: 'Opened', value: dashboardData.notifications?.totals?.opened || 0, icon: Eye, color: 'text-purple-500' },
              { label: 'Clicked', value: dashboardData.notifications?.totals?.clicked || 0, icon: Zap, color: 'text-orange-500' },
              { label: 'Bounced', value: dashboardData.notifications?.totals?.bounced || 0, icon: AlertTriangle, color: 'text-red-500' },
            ].map((stat) => (
              <Card key={stat.label} className="p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{stat.label}</p>
                    <p className="mt-1 text-2xl font-bold text-text">{stat.value}</p>
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-50">
                    <stat.icon className={`h-5 w-5 ${stat.color}`} />
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Delivery Rates</h3>
              </div>
              <div className="p-5 space-y-3">
                {[
                  { label: 'Delivery Rate', value: dashboardData.notifications?.rates?.delivery_rate?.toFixed(1) || '0' },
                  { label: 'Open Rate', value: dashboardData.notifications?.rates?.open_rate?.toFixed(1) || '0' },
                  { label: 'Click Rate', value: dashboardData.notifications?.rates?.click_rate?.toFixed(1) || '0' },
                  { label: 'Bounce Rate', value: dashboardData.notifications?.rates?.bounce_rate?.toFixed(1) || '0' },
                ].map((stat) => (
                  <div key={stat.label} className="flex items-center justify-between">
                    <span className="text-text-muted">{stat.label}</span>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary-500 transition-all"
                          style={{ width: `${Math.min(parseFloat(stat.value), 100)}%` }}
                        />
                      </div>
                      <span className="font-semibold text-text w-16 text-right">{stat.value}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Campaign Status</h3>
              </div>
              <div className="p-5 space-y-3">
                {dashboardData.campaigns?.by_status?.map((s: any) => (
                  <div key={s.status} className="flex items-center justify-between">
                    <span className="capitalize text-text-muted">{s.status.replace(/_/g, ' ')}</span>
                    <Badge variant={getStatusVariant(s.status)}>{s.count}</Badge>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="lg:col-span-2">
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Channel Performance</h3>
              </div>
              <div className="p-5">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs font-semibold uppercase tracking-wide text-text-muted border-b">
                        <th className="pb-2">Channel</th>
                        <th className="pb-2">Sent</th>
                        <th className="pb-2">Delivered</th>
                        <th className="pb-2">Opened</th>
                        <th className="pb-2">Clicked</th>
                        <th className="pb-2">Failed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboardData.notifications?.by_channel?.map((c: any) => (
                        <tr key={c.channel} className="border-b border-slate-100">
                          <td className="py-2">
                            <div className="flex items-center gap-2">
                              {React.createElement(getChannelIcon(c.channel), { className: 'h-4 w-4 text-text-muted' })}
                              <span className="capitalize">{c.channel}</span>
                            </div>
                          </td>
                          <td className="py-2 text-text-muted">{c.count}</td>
                          <td className="py-2 text-text">-</td>
                          <td className="py-2 text-text">-</td>
                          <td className="py-2 text-text">-</td>
                          <td className="py-2 text-text">-</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Card>
          </div>
        </>
      ) : (
        <EmptyState icon={<Bell className="h-8 w-8 text-text-light" />} title="No dashboard data" description="No notification data available yet." />
      )}
    </div>
  );

  const renderTemplates = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Notification Templates</h2>
          <p className="mt-1 text-sm text-text-muted">Create and manage reusable notification templates</p>
        </div>
        <Button onClick={() => { resetTempForm(); setCreateTempModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          New Template
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Types"
            value={tempFilters.type}
            options={TEMPLATE_TYPES}
            onChange={(e) => setTempFilters({ ...tempFilters, type: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Channels"
            value={tempFilters.channel}
            options={CHANNELS.map((c) => ({ value: c.value, label: c.label }))}
            onChange={(e) => setTempFilters({ ...tempFilters, channel: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Statuses"
            value={tempFilters.status}
            options={TEMPLATE_STATUSES}
            onChange={(e) => setTempFilters({ ...tempFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {templatesLoading && templates.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : templates.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-8 w-8 text-text-light" />}
          title="No templates"
          description="Create a template to start sending consistent notifications."
        />
      ) : (
        <div className="space-y-4">
          {templates.map((temp) => (
            <Card key={temp.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{temp.name}</h3>
                    <Badge variant="secondary">{temp.template_key}</Badge>
                    <Badge variant="info">{temp.type}</Badge>
                    <Badge variant="secondary">{temp.channel}</Badge>
                    <Badge variant={getStatusVariant(temp.status)}>{temp.status}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    {temp.subject && <span>Subject: <strong className="text-text truncate max-w-xs">{temp.subject}</strong></span>}
                    <span>Created: {dateLabel(temp.created_at)}</span>
                    {temp.published_at && <span>Published: {dateLabel(temp.published_at)}</span>}
                  </div>
                  {temp.description && <p className="mt-1 truncate text-xs text-text-muted">{temp.description}</p>}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setViewTempModal(temp)} leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  <Button variant="ghost" size="sm" onClick={() => setRenderTempModal({ ...temp, variables: '{}' })} leftIcon={<PlayCircle className="h-3 w-3" />}>Test</Button>
                  {temp.status === 'inactive' && (
                    <Button variant="outline" size="sm" onClick={() => publishTemplate(temp.id)} leftIcon={<CheckCircle className="h-3 w-3" />}>Publish</Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => editTemplate(temp)} leftIcon={<Edit className="h-3 w-3" />}>Edit</Button>
                  <Button variant="ghost" size="sm" onClick={() => exportTemplate(temp)} leftIcon={<Download className="h-3 w-3" />}>Export</Button>
                </div>
              </div>
            </Card>
          ))}

          {templates.length < tempTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchTemplates(tempPage + 1)} isLoading={templatesLoading}>
                Load More ({templates.length} / {tempTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderCampaigns = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Campaigns</h2>
          <p className="mt-1 text-sm text-text-muted">Manage notification campaigns, A/B tests, and scheduled sends</p>
        </div>
        <Button onClick={() => { resetCampForm(); setCreateCampModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          New Campaign
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Types"
            value={campFilters.type}
            options={CAMPAIGN_TYPES}
            onChange={(e) => setCampFilters({ ...campFilters, type: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Statuses"
            value={campFilters.status}
            options={CAMPAIGN_STATUSES}
            onChange={(e) => setCampFilters({ ...campFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {campaignsLoading && campaigns.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : campaigns.length === 0 ? (
        <EmptyState
          icon={<Send className="h-8 w-8 text-text-light" />}
          title="No campaigns"
          description="Create a campaign to send notifications at scale."
        />
      ) : (
        <div className="space-y-4">
          {campaigns.map((camp) => (
            <Card key={camp.id} hover className={camp.status === 'failed' ? 'border-red-200' : ''}>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{camp.name}</h3>
                    <Badge variant="secondary">{camp.campaign_key}</Badge>
                    <Badge variant="info">{camp.type.replace(/_/g, ' ')}</Badge>
                    <Badge variant={getStatusVariant(camp.status)}>{camp.status}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    {camp.template && <span>Template: <strong className="text-text">{camp.template.name}</strong></span>}
                    <span>Created: {dateLabel(camp.created_at)}</span>
                    {camp.started_at && <span>Started: {dateTimeLabel(camp.started_at)}</span>}
                    {camp.completed_at && <span>Completed: {dateTimeLabel(camp.completed_at)}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setViewCampModal(camp)} leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  {camp.status === 'draft' && (
                    <Button variant="outline" size="sm" onClick={() => startCampaign(camp.id)} leftIcon={<PlayCircle className="h-3 w-3" />}>Start</Button>
                  )}
                  {camp.status === 'scheduled' && (
                    <Button variant="outline" size="sm" onClick={() => startCampaign(camp.id, true)} leftIcon={<Clock className="h-3 w-3" />}>Start Now</Button>
                  )}
                  {camp.status === 'running' && (
                    <Button variant="outline" size="sm" onClick={() => pauseCampaign(camp.id)} leftIcon={<PauseCircle className="h-3 w-3" />}>Pause</Button>
                  )}
                  {camp.status === 'paused' && (
                    <Button variant="outline" size="sm" onClick={() => resumeCampaign(camp.id)} leftIcon={<PlayCircle className="h-3 w-3" />}>Resume</Button>
                  )}
                  {['running', 'paused', 'scheduled', 'draft'].includes(camp.status) && (
                    <Button variant="ghost" size="sm" onClick={() => cancelCampaign(camp.id)} leftIcon={<XCircle className="h-3 w-3" />} className="text-red-600 hover:bg-red-50">
                      Cancel
                    </Button>
                  )}
                  {camp.type === 'ab_test' && camp.status === 'completed' && !camp.winner_variant && (
                    <Button variant="outline" size="sm" onClick={() => completeAbTest(camp.id)} leftIcon={<Trophy className="h-3 w-3" />}>Select Winner</Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {campaigns.length < campTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchCampaigns(campPage + 1)} isLoading={campaignsLoading}>
                Load More ({campaigns.length} / {campTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderDeliveries = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Deliveries</h2>
          <p className="mt-1 text-sm text-text-muted">Track individual notification deliveries and engagement</p>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Statuses"
            value={delFilters.status}
            options={DELIVERY_STATUSES}
            onChange={(e) => setDelFilters({ ...delFilters, status: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Channels"
            value={delFilters.channel}
            options={CHANNELS.map((c) => ({ value: c.value, label: c.label }))}
            onChange={(e) => setDelFilters({ ...delFilters, channel: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {deliveriesLoading && deliveries.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : deliveries.length === 0 ? (
        <EmptyState
          icon={<Send className="h-8 w-8 text-text-light" />}
          title="No deliveries"
          description="Deliveries will appear when campaigns are executed."
        />
      ) : (
        <div className="space-y-4">
          {deliveries.map((del) => (
            <Card key={del.id} hover className={del.status === 'failed' || del.status === 'bounced' ? 'border-red-200' : ''}>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{del.delivery_id}</Badge>
                    <Badge variant={getStatusVariant(del.status)}>{del.status}</Badge>
                    <Badge variant="secondary">
                      {React.createElement(getChannelIcon(del.channel), { className: 'h-3 w-3 mr-1' })} {del.channel}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>To: <strong className="text-text">{del.recipient_email || del.recipient_phone || del.recipient?.name || '—'}</strong></span>
                    {del.campaign && <span>Campaign: <strong className="text-text">{del.campaign.campaign_key}</strong></span>}
                    <span>Sent: {dateTimeLabel(del.sent_at)}</span>
                    {del.delivered_at && <span>Delivered: {dateTimeLabel(del.delivered_at)}</span>}
                    {del.opened_at && <span>Opened: {dateTimeLabel(del.opened_at)}</span>}
                    {del.clicked_at && <span>Clicked: {dateTimeLabel(del.clicked_at)}</span>}
                    {del.error_message && <span className="text-red-600">Error: {del.error_message}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {del.status === 'failed' && (
                    <Button variant="outline" size="sm" onClick={() => retryDelivery(del.id)} leftIcon={<RotateCcw className="h-3 w-3" />}>Retry</Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {deliveries.length < delTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchDeliveries(delPage + 1)} isLoading={deliveriesLoading}>
                Load More ({deliveries.length} / {delTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderAbTests = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">A/B Tests</h2>
          <p className="mt-1 text-sm text-text-muted">Run experiments to optimize notification performance</p>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Statuses"
            value={abFilters.status}
            options={AB_TEST_STATUSES}
            onChange={(e) => setAbFilters({ ...abFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {abTestsLoading && abTests.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : abTests.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="h-8 w-8 text-text-light" />}
          title="No A/B tests"
          description="Create A/B tests to optimize your notification campaigns."
        />
      ) : (
        <div className="space-y-4">
          {abTests.map((test) => (
            <Card key={test.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{test.name}</h3>
                    <Badge variant="secondary">{test.test_key}</Badge>
                    <Badge variant={getStatusVariant(test.status)}>{test.status}</Badge>
                    <Badge variant="info">{test.winner_criteria?.replace(/_/g, ' ')}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Campaign: <strong className="text-text">{test.campaign?.name || test.campaign_id}</strong></span>
                    <span>Sample: <strong className="text-text">{test.sample_size}</strong></span>
                    <span>Confidence: <strong className="text-text">{test.confidence_level}%</strong></span>
                    <span>Created: {dateLabel(test.created_at)}</span>
                    {test.started_at && <span>Started: {dateTimeLabel(test.started_at)}</span>}
                    {test.completed_at && <span>Completed: {dateTimeLabel(test.completed_at)}</span>}
                    {test.winner_variant && (
                      <Badge variant="success">Winner: {test.winner_variant}</Badge>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {test.status === 'completed' && !test.winner_variant && (
                    <Button variant="outline" size="sm" onClick={() => completeAbTest(test.campaign_id)} leftIcon={<Trophy className="h-3 w-3" />}>Select Winner</Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {abTests.length < abTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchAbTests(abPage + 1)} isLoading={abTestsLoading}>
                Load More ({abTests.length} / {abTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderProviders = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Provider Configs</h2>
          <p className="mt-1 text-sm text-text-muted">Configure notification delivery providers for each channel</p>
        </div>
        <Button onClick={() => { resetProvForm(); setCreateProvModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          Add Provider
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Channels"
            value={provFilters.channel}
            options={CHANNELS.map((c) => ({ value: c.value, label: c.label }))}
            onChange={(e) => setProvFilters({ ...provFilters, channel: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Statuses"
            value={provFilters.is_active}
            options={[
              { value: 'true', label: 'Active' },
              { value: 'false', label: 'Inactive' },
            ]}
            onChange={(e) => setProvFilters({ ...provFilters, is_active: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {providersLoading && providers.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : providers.length === 0 ? (
        <EmptyState
          icon={<Settings className="h-8 w-8 text-text-light" />}
          title="No provider configs"
          description="Add provider configurations to send notifications."
        />
      ) : (
        <div className="space-y-4">
          {providers.map((prov) => (
            <Card key={prov.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-2">
                      {React.createElement(getChannelIcon(prov.channel), { className: 'h-4 w-4 text-text-muted' })}
                      <h3 className="font-semibold text-text">{prov.provider}</h3>
                    </div>
                    <Badge variant={prov.is_default ? 'success' : 'secondary'}>{prov.is_default ? 'Default' : ''}</Badge>
                    <Badge variant={prov.is_active ? 'success' : 'secondary'}>{prov.is_active ? 'Active' : 'Inactive'}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Channel: <strong className="text-text capitalize">{prov.channel}</strong></span>
                    <span>Created: {dateLabel(prov.created_at)}</span>
                  </div>
                </div>
              </div>
            </Card>
          ))}

          {providers.length < provTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchProviders(provPage + 1)} isLoading={providersLoading}>
                Load More ({providers.length} / {provTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderSuppression = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Suppression List</h2>
          <p className="mt-1 text-sm text-text-muted">Manage suppressed emails and phone numbers</p>
        </div>
        <Button onClick={() => { resetSuppForm(); setCreateSuppModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          Add Entry
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Reasons"
            value={suppFilters.reason}
            options={SUPPRESSION_REASONS}
            onChange={(e) => setSuppFilters({ ...suppFilters, reason: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Statuses"
            value={suppFilters.is_active}
            options={[
              { value: 'true', label: 'Active' },
              { value: 'false', label: 'Inactive' },
            ]}
            onChange={(e) => setSuppFilters({ ...suppFilters, is_active: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {suppressionsLoading && suppressions.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : suppressions.length === 0 ? (
        <EmptyState
          icon={<XCircle className="h-8 w-8 text-text-light" />}
          title="No suppression entries"
          description="Add emails or phone numbers to prevent sending notifications."
        />
      ) : (
        <div className="space-y-4">
          {suppressions.map((supp) => (
            <Card key={supp.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-text">{supp.email || supp.phone}</span>
                    <Badge variant="info">{supp.reason}</Badge>
                    <Badge variant={supp.is_active ? 'success' : 'secondary'}>{supp.is_active ? 'Active' : 'Inactive'}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    {supp.details && <span>{supp.details}</span>}
                    <span>Added: {dateLabel(supp.created_at)}</span>
                    <span>By: {supp.added_by?.name || supp.added_by?.email || '—'}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {supp.is_active && (
                    <Button variant="ghost" size="sm" onClick={() => removeFromSuppression(supp.id)} leftIcon={<Trash2 className="h-3 w-3" />} className="text-red-600 hover:bg-red-50">
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {suppressions.length < suppTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchSuppressions(suppPage + 1)} isLoading={suppressionsLoading}>
                Load More ({suppressions.length} / {suppTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderPreferences = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Notification Preferences</h2>
          <p className="mt-1 text-sm text-text-muted">Manage your notification preferences</p>
        </div>
        {preferences && <Button onClick={savePreferences} isLoading={saving}>Save Preferences</Button>}
      </div>

      {preferencesLoading ? (
        <Card className="p-5">
          <Skeleton variant="text" className="mb-2 w-1/3" />
          <Skeleton variant="text" className="w-2/3" />
        </Card>
      ) : preferences ? (
        <Card>
          <div className="p-5 border-b">
            <h3 className="font-semibold text-text">Channel Preferences</h3>
          </div>
          <div className="p-5 space-y-4">
            {Object.entries(preferences.channel_preferences || {}).map(([channel, enabled]) => (
              <div key={channel} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {React.createElement(getChannelIcon(channel), { className: 'h-5 w-5 text-text-muted' })}
                  <span className="capitalize">{channel.replace(/_/g, ' ')}</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(enabled)}
                    className="sr-only peer"
                    onChange={(e) => setPreferences({ ...preferences, channel_preferences: { ...preferences.channel_preferences, [channel]: e.target.checked } })}
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600" />
                </label>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <EmptyState icon={<Settings className="h-8 w-8 text-text-light" />} title="No preferences" description="Preferences will appear here once loaded." />
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-text">Notification Hub</h1>
          <p className="mt-1 text-sm text-text-muted">Templates, campaigns, A/B testing, multi-channel delivery, and engagement analytics</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="campaigns">Campaigns</TabsTrigger>
          <TabsTrigger value="deliveries">Deliveries</TabsTrigger>
        </TabsList>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="ab-tests">A/B Tests</TabsTrigger>
          <TabsTrigger value="providers">Providers</TabsTrigger>
          <TabsTrigger value="suppression">Suppression</TabsTrigger>
          <TabsTrigger value="preferences">Preferences</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard">{renderDashboard()}</TabsContent>
        <TabsContent value="templates">{renderTemplates()}</TabsContent>
        <TabsContent value="campaigns">{renderCampaigns()}</TabsContent>
        <TabsContent value="deliveries">{renderDeliveries()}</TabsContent>
        <TabsContent value="ab-tests">{renderAbTests()}</TabsContent>
        <TabsContent value="providers">{renderProviders()}</TabsContent>
        <TabsContent value="suppression">{renderSuppression()}</TabsContent>
        <TabsContent value="preferences">{renderPreferences()}</TabsContent>
      </Tabs>

      {/* Modals */}
      <Modal isOpen={createTempModal} onClose={() => setCreateTempModal(false)} title="Create Notification Template" size="xl">
        <form onSubmit={createTemplate} className="space-y-4">
          <Input label="Template Key" value={tempForm.template_key} onChange={(e) => setTempForm({ ...tempForm, template_key: e.target.value })} required placeholder="e.g., welcome_email" />
          <Input label="Name" value={tempForm.name} onChange={(e) => setTempForm({ ...tempForm, name: e.target.value })} required />
          <Input label="Description" value={tempForm.description} onChange={(e) => setTempForm({ ...tempForm, description: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Type"
              required
              value={tempForm.type}
              options={TEMPLATE_TYPES}
              onChange={(e) => setTempForm({ ...tempForm, type: e.target.value })}
            />
            <Select
              label="Channel"
              required
              value={tempForm.channel}
              options={CHANNELS.map((c) => ({ value: c.value, label: c.label }))}
              onChange={(e) => setTempForm({ ...tempForm, channel: e.target.value })}
            />
          </div>
          <Input label="Subject (for email/push)" value={tempForm.subject} onChange={(e) => setTempForm({ ...tempForm, subject: e.target.value })} />
          <Input label="Content" value={tempForm.content} onChange={(e) => setTempForm({ ...tempForm, content: e.target.value })} required className="min-h-[100px]" />
          <Input label="HTML Content (Optional)" value={tempForm.html_content} onChange={(e) => setTempForm({ ...tempForm, html_content: e.target.value })} className="min-h-[100px]" />
          <Input label="Text Content (Optional)" value={tempForm.text_content} onChange={(e) => setTempForm({ ...tempForm, text_content: e.target.value })} className="min-h-[100px]" />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateTempModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Template</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!editTempModal} onClose={() => setEditTempModal(null)} title={`Edit Template: ${editTempModal?.name}`} size="xl">
        {editTempModal && (
          <form onSubmit={saveTemplateEdit} className="space-y-4">
            <Input label="Name" value={editTempForm.name} onChange={(e) => setEditTempForm({ ...editTempForm, name: e.target.value })} required />
            <Input label="Description" value={editTempForm.description} onChange={(e) => setEditTempForm({ ...editTempForm, description: e.target.value })} />
            <Input label="Subject" value={editTempForm.subject} onChange={(e) => setEditTempForm({ ...editTempForm, subject: e.target.value })} />
            <Input label="Content" value={editTempForm.content} onChange={(e) => setEditTempForm({ ...editTempForm, content: e.target.value })} required className="min-h-[100px]" />
            <Input label="Text Content" value={editTempForm.textContent} onChange={(e) => setEditTempForm({ ...editTempForm, textContent: e.target.value })} className="min-h-[80px]" />
            <label className="flex items-center gap-2 text-sm text-text">
              <input type="checkbox" checked={editTempForm.isActive} onChange={(e) => setEditTempForm({ ...editTempForm, isActive: e.target.checked })} />
              Active and available for campaigns
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditTempModal(null)}>Cancel</Button>
              <Button type="submit" isLoading={saving}>Save Template</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={createCampModal} onClose={() => setCreateCampModal(false)} title="Create Campaign" size="xl">
        <form onSubmit={createCampaign} className="space-y-4">
          <Input label="Campaign Key" value={campForm.campaign_key} onChange={(e) => setCampForm({ ...campForm, campaign_key: e.target.value })} required placeholder="e.g., summer_sale_2024" />
          <Input label="Name" value={campForm.name} onChange={(e) => setCampForm({ ...campForm, name: e.target.value })} required />
          <Input label="Description" value={campForm.description} onChange={(e) => setCampForm({ ...campForm, description: e.target.value })} />
          <Select
            label="Type"
            required
            value={campForm.type}
            options={CAMPAIGN_TYPES}
            onChange={(e) => setCampForm({ ...campForm, type: e.target.value })}
          />
          <Select
            label="Template"
            required
            placeholder="Select an active template"
            value={campForm.template_id}
            options={templates.filter((t) => t.status === 'active').map((t) => ({ value: t.id, label: `${t.name} (${t.template_key})` }))}
            onChange={(e) => setCampForm({ ...campForm, template_id: e.target.value })}
          />
          <Select
            label="Audience"
            required
            value={campForm.audience_type}
            options={[
              { value: 'all', label: 'All active organization users' },
              { value: 'list', label: 'Specific user IDs' },
              { value: 'segment', label: 'Saved segment' },
            ]}
            onChange={(e) => setCampForm({ ...campForm, audience_type: e.target.value })}
          />
          {campForm.audience_type === 'list' && (
            <div>
              <label className="mb-1 block text-sm font-medium text-text">User IDs</label>
              <textarea
                value={campForm.audience_user_ids}
                onChange={(e) => setCampForm({ ...campForm, audience_user_ids: e.target.value })}
                placeholder="Paste organization user UUIDs, separated by commas or new lines"
                className="min-h-24 w-full rounded-md border border-border bg-background p-3 text-sm text-text"
                required
              />
            </div>
          )}
          {campForm.audience_type === 'segment' && (
            <Input label="Segment ID" value={campForm.segment_id} onChange={(e) => setCampForm({ ...campForm, segment_id: e.target.value })} required placeholder="Saved segment UUID" />
          )}
          <Select
            label="Start"
            required
            value={campForm.schedule_type}
            options={[
              { value: 'immediate', label: 'When launched' },
              { value: 'scheduled', label: 'At a scheduled time' },
            ]}
            onChange={(e) => setCampForm({ ...campForm, schedule_type: e.target.value })}
          />
          {campForm.schedule_type === 'scheduled' && (
            <Input label="Scheduled start" type="datetime-local" value={campForm.scheduled_at} onChange={(e) => setCampForm({ ...campForm, scheduled_at: e.target.value })} required />
          )}
          {campForm.type === 'ab_test' && (
            <div className="space-y-4 rounded-lg border border-border p-4">
              <h3 className="font-semibold text-text">A/B Test Variants</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Winner criterion" value={campForm.ab_criteria} options={AB_TEST_CRITERIA} onChange={(e) => setCampForm({ ...campForm, ab_criteria: e.target.value })} />
                <Input label="Minimum sent messages per variant" type="number" min="1" value={campForm.ab_min_sample_size} onChange={(e) => setCampForm({ ...campForm, ab_min_sample_size: e.target.value })} required />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-text">Variant A (50%)</p>
                  <Input label="Subject override" value={campForm.variant_a_subject} onChange={(e) => setCampForm({ ...campForm, variant_a_subject: e.target.value })} />
                  <textarea aria-label="Variant A content override" value={campForm.variant_a_content} onChange={(e) => setCampForm({ ...campForm, variant_a_content: e.target.value })} placeholder="Content override (optional)" className="min-h-24 w-full rounded-md border border-border bg-background p-3 text-sm text-text" />
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium text-text">Variant B (50%)</p>
                  <Input label="Subject override" value={campForm.variant_b_subject} onChange={(e) => setCampForm({ ...campForm, variant_b_subject: e.target.value })} />
                  <textarea aria-label="Variant B content override" value={campForm.variant_b_content} onChange={(e) => setCampForm({ ...campForm, variant_b_content: e.target.value })} placeholder="Content override (optional)" className="min-h-24 w-full rounded-md border border-border bg-background p-3 text-sm text-text" />
                </div>
              </div>
              <p className="text-xs text-text-muted">Enter a different subject or content in at least one variant. Both variants share the selected template when overrides are blank.</p>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateCampModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Campaign</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createProvModal} onClose={() => setCreateProvModal(false)} title="Add Provider Config" size="lg">
        <form onSubmit={createProvider} className="space-y-4">
          <Select
            label="Channel"
            required
            value={provForm.channel}
            options={CHANNELS.filter((c) => ['email', 'sms', 'whatsapp'].includes(c.value)).map((c) => ({ value: c.value, label: c.label }))}
            onChange={(e) => setProvForm({ ...provForm, channel: e.target.value })}
          />
          <Input label="Provider Adapter" value={provForm.provider} onChange={(e) => setProvForm({ ...provForm, provider: e.target.value })} required placeholder="resend for email, twilio for SMS" />
          <p className="-mt-2 text-xs text-text-muted">Resend supports email; Twilio supports SMS and WhatsApp. Credentials are encrypted before storage.</p>
          <p className="-mt-2 text-xs text-text-muted">Resend config: {`{"fromEmail":"Team <mail@example.com>"}`} · credentials: {`{"apiKey":"..."}`}. Twilio config: {`{"fromNumber":"+15550000000"}`} · credentials: {`{"accountSid":"AC...","authToken":"..."}`}.</p>
          <Input label="Config (JSON)" value={providerConfigText} onChange={(e) => setProviderConfigText(e.target.value)} className="min-h-[80px] font-mono text-sm" />
          <Input label="Credentials (JSON)" value={providerCredentialsText} onChange={(e) => setProviderCredentialsText(e.target.value)} className="min-h-[80px] font-mono text-sm" />
          <div className="flex items-center gap-2">
            <input type="checkbox" id="is_active" checked={provForm.is_active} onChange={(e) => setProvForm({ ...provForm, is_active: e.target.checked })} />
            <label htmlFor="is_active">Active</label>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="is_default" checked={provForm.is_default} onChange={(e) => setProvForm({ ...provForm, is_default: e.target.checked })} />
            <label htmlFor="is_default">Default for channel</label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateProvModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Add Provider</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createSuppModal} onClose={() => setCreateSuppModal(false)} title="Add to Suppression List" size="lg">
        <form onSubmit={addToSuppression} className="space-y-4">
          <Input label="Email (Optional)" value={suppForm.email} onChange={(e) => setSuppForm({ ...suppForm, email: e.target.value })} placeholder="user@example.com" />
          <Input label="Phone (Optional)" value={suppForm.phone} onChange={(e) => setSuppForm({ ...suppForm, phone: e.target.value })} placeholder="+1234567890" />
          <Select
            label="Reason"
            required
            value={suppForm.reason}
            options={SUPPRESSION_REASONS}
            onChange={(e) => setSuppForm({ ...suppForm, reason: e.target.value })}
          />
          <Input label="Details (Optional)" value={suppForm.details} onChange={(e) => setSuppForm({ ...suppForm, details: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateSuppModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Add to Suppression List</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!viewTempModal} onClose={() => setViewTempModal(null)} title={`Template: ${viewTempModal?.name}`} size="xl">
        {viewTempModal && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Key</p>
                <p className="font-mono text-sm text-text">{viewTempModal.template_key}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Type</p>
                <Badge variant="info">{viewTempModal.type}</Badge>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Channel</p>
                <Badge variant="secondary">{viewTempModal.channel}</Badge>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Status</p>
                <Badge variant={getStatusVariant(viewTempModal.status)}>{viewTempModal.status}</Badge>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Subject</p>
                <p className="font-medium text-text truncate max-w-xs">{viewTempModal.subject || '—'}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Created</p>
                <p className="font-medium text-text">{dateTimeLabel(viewTempModal.created_at)}</p>
              </div>
              {viewTempModal.published_at && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Published</p>
                  <p className="font-medium text-text">{dateTimeLabel(viewTempModal.published_at)}</p>
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-3 font-semibold text-text">Content</h4>
              <div className="bg-slate-50 p-4 rounded font-mono text-sm max-h-64 overflow-auto">
                {viewTempModal.html_content || viewTempModal.content}
              </div>
            </div>

            {viewTempModal.variables && Object.keys(viewTempModal.variables).length > 0 && (
              <div>
                <h4 className="mb-3 font-semibold text-text">Variables</h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {Object.entries(viewTempModal.variables).map(([key, value]) => (
                    <div key={key} className="bg-slate-50 p-2 rounded">
                      <code className="text-sm text-text">{key}</code>
                      <p className="text-xs text-text-muted">{JSON.stringify(value)}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal isOpen={!!viewCampModal} onClose={() => setViewCampModal(null)} title={`Campaign: ${viewCampModal?.name}`} size="lg">
        {viewCampModal && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Key</p><p className="font-mono text-sm text-text">{viewCampModal.campaign_key}</p></div>
              <div><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Status</p><Badge variant={getStatusVariant(viewCampModal.status)}>{viewCampModal.status}</Badge></div>
              <div><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Type</p><p className="font-medium text-text">{viewCampModal.type.replace(/_/g, ' ')}</p></div>
              <div><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Template</p><p className="font-medium text-text">{viewCampModal.template?.name || '—'}</p></div>
              <div><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Audience</p><p className="font-medium text-text">{viewCampModal.audience?.type || '—'}</p></div>
              <div><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Scheduled Start</p><p className="font-medium text-text">{dateTimeLabel(viewCampModal.schedule?.startAt)}</p></div>
              <div><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Created</p><p className="font-medium text-text">{dateTimeLabel(viewCampModal.created_at)}</p></div>
              <div><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Completed</p><p className="font-medium text-text">{dateTimeLabel(viewCampModal.completedAt || viewCampModal.completed_at)}</p></div>
              {viewCampModal.winner_variant && <div><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">A/B Winner</p><Badge variant="success">{viewCampModal.winner_variant}</Badge></div>}
            </div>
            {viewCampModal.description && <p className="border-t border-border pt-3 text-sm text-text-muted">{viewCampModal.description}</p>}
          </div>
        )}
      </Modal>

      <Modal isOpen={!!renderTempModal} onClose={() => setRenderTempModal(null)} title="Render Template" size="xl">
        {renderTempModal && (
          <form onSubmit={renderTemplate} className="space-y-4">
            <Input
              type="hidden"
              value={renderTempModal.id}
              onChange={(e) => setRenderForm({ ...renderForm, template_id: e.target.value })}
            />
            <Input
              label="Variables (JSON)"
              value={renderForm.variables}
              onChange={(e) => setRenderForm({ ...renderForm, variables: e.target.value })}
              placeholder='{"name": "John", "company": "Acme Inc"}'
              className="min-h-[100px]"
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setRenderTempModal(null)}>Cancel</Button>
              <Button type="submit" isLoading={saving}>Render</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
