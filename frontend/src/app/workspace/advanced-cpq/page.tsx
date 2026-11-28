'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { apiGet, apiPost } from '@/lib/api';
import {
  FileText, DollarSign, Tag, Settings, RefreshCw, Plus, Search, Filter, ChevronDown, ChevronUp,
  MoreHorizontal, Eye, Edit, Trash2, Download, Upload, Clipboard, CheckCircle, XCircle,
  AlertTriangle, Info, BarChart, Package, Layers, Sliders, Calculator, Zap, Shield,
  Users, Award, Tag as TagIcon, ArrowRightLeft, Calendar, Clock, RotateCcw, Copy, X
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface Quote {
  id: string;
  quote_number: string;
  revision_number: number;
  type: string;
  status: string;
  customer_name: string;
  customer_email?: string;
  valid_from: string;
  valid_until: string;
  currency: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  shipping_amount: number;
  total_amount: number;
  margin_amount: number;
  margin_percentage: number;
  terms_and_conditions?: string;
  notes?: string;
  sales_rep_id?: string;
  approved_at?: string;
  sent_at?: string;
  accepted_at?: string;
  rejected_at?: string;
  rejection_reason?: string;
  lines: QuoteLine[];
  approvals: Approval[];
  created_at: string;
  updated_at: string;
}

interface QuoteLine {
  id: string;
  line_number: number;
  type: string;
  product_id?: string;
  product_sku?: string;
  product_name: string;
  description?: string;
  quantity: number;
  unit_of_measure: string;
  list_price: number;
  unit_price: number;
  discount_type: string;
  discount_value: number;
  discount_amount: number;
  net_unit_price: number;
  line_subtotal: number;
  tax_rate: number;
  tax_amount: number;
  line_total: number;
  cost_price?: number;
  margin_amount: number;
  margin_percentage: number;
  configuration_id?: string;
  is_optional: boolean;
  is_recurring: boolean;
}

interface Approval {
  id: string;
  quote_id?: string;
  approval_number: string;
  type: string;
  status: string;
  title: string;
  description?: string;
  approver_id?: string;
  approval_level: number;
  max_approval_level: number;
  due_date?: string;
  responded_at?: string;
  decision_data?: any;
}

interface Template {
  id: string;
  name: string;
  description?: string;
  category: string;
  is_active: boolean;
  is_default: boolean;
  usage_count: number;
  created_at: string;
}

interface Configuration {
  id: string;
  product_id: string;
  product_name: string;
  name: string;
  type: string;
  status: string;
  is_active: boolean;
  base_price: number;
  currency?: string;
  version: number;
  created_at: string;
}

interface PricingRule {
  id: string;
  name: string;
  type: string;
  scope: string;
  priority: number;
  is_active: boolean;
  is_stackable: boolean;
  valid_from: string;
  valid_until?: string;
  usage_count: number;
  total_discount_given: number;
  created_at: string;
}

interface Discount {
  id: string;
  discount_code: string;
  name: string;
  type: string;
  scope: string;
  status: string;
  discount_percentage?: number;
  discount_amount?: number;
  valid_from: string;
  valid_until?: string;
  usage_count: number;
  usage_limit?: number;
  auto_apply: boolean;
  priority: number;
  created_at: string;
}

const statusColors = {
  draft: 'bg-slate-100 text-slate-700',
  pending_review: 'bg-amber-100 text-amber-700',
  approved: 'bg-blue-100 text-blue-700',
  rejected: 'bg-red-100 text-red-700',
  sent: 'bg-violet-100 text-violet-700',
  accepted: 'bg-emerald-100 text-emerald-700',
  expired: 'bg-slate-100 text-slate-500',
  converted: 'bg-purple-100 text-purple-700',
  archived: 'bg-slate-100 text-slate-500',
};

const approvalStatusColors = {
  pending: 'bg-amber-100 text-amber-700',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
  delegated: 'bg-blue-100 text-blue-700',
  escalated: 'bg-orange-100 text-orange-700',
  expired: 'bg-slate-100 text-slate-500',
  cancelled: 'bg-slate-100 text-slate-500',
};

const discountStatusColors = {
  active: 'bg-emerald-100 text-emerald-700',
  pending_approval: 'bg-amber-100 text-amber-700',
  approved: 'bg-blue-100 text-blue-700',
  rejected: 'bg-red-100 text-red-700',
  expired: 'bg-slate-100 text-slate-500',
  archived: 'bg-slate-100 text-slate-500',
};

const configStatusColors = {
  active: 'bg-emerald-100 text-emerald-700',
  draft: 'bg-slate-100 text-slate-700',
  deprecated: 'bg-amber-100 text-amber-700',
  archived: 'bg-slate-100 text-slate-500',
};

const inr = (n: number, currency = 'INR') => new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n || 0);

const listFrom = (value: any): any[] => Array.isArray(value) ? value : value?.items ?? value?.data ?? [];
const numeric = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

function normalizeQuote(value: any): Quote {
  const lines = Array.isArray(value?.lines) ? value.lines : [];
  const workflowSteps = Array.isArray(value?.approval_workflow?.steps) ? value.approval_workflow.steps : [];
  const status = value?.status === 'pending_approval' ? 'pending_review' : value?.status || 'draft';
  return {
    id: value.id,
    quote_number: value.quote_number || value.name || 'Quote',
    revision_number: Array.isArray(value.versions) ? Math.max(1, value.versions.length) : 1,
    type: value.metadata?.type || 'quote',
    status,
    customer_name: value.account?.company_name || value.account?.business_name || value.account?.name || value.name || value.account_id || 'Unassigned',
    customer_email: value.account?.email,
    valid_from: value.created_at,
    valid_until: value.valid_until,
    currency: value.currency || 'INR',
    subtotal: numeric(value.subtotal),
    discount_amount: numeric(value.discount_amount),
    tax_amount: numeric(value.tax_amount),
    shipping_amount: numeric(value.shipping_amount),
    total_amount: numeric(value.total_amount),
    margin_amount: lines.reduce((sum: number, line: any) => sum + numeric(line.cost_details?.margin) * numeric(line.quantity), 0),
    margin_percentage: 0,
    terms_and_conditions: value.terms_conditions,
    notes: value.customer_notes,
    sales_rep_id: value.owner_id,
    approved_at: value.approved_at,
    sent_at: value.sent_at,
    accepted_at: value.accepted_at,
    rejected_at: value.rejected_at,
    rejection_reason: value.rejection_reason,
    lines: lines.map((line: any, index: number) => ({
      id: line.id || `${value.id}-line-${index}`,
      line_number: line.line_number || index + 1,
      type: 'product',
      product_id: line.product_id,
      product_sku: line.product_code,
      product_name: line.product_name || line.product?.name || 'Product',
      description: line.description,
      quantity: numeric(line.quantity),
      unit_of_measure: line.unit_of_measure || 'EA',
      list_price: numeric(line.list_price),
      unit_price: numeric(line.list_price),
      discount_type: line.discount_percentage ? 'percentage' : 'fixed',
      discount_value: numeric(line.discount_percentage),
      discount_amount: numeric(line.discount_amount),
      net_unit_price: numeric(line.net_price),
      line_subtotal: numeric(line.extended_price),
      tax_rate: 0,
      tax_amount: numeric(line.tax_amount),
      line_total: numeric(line.extended_price) + numeric(line.tax_amount),
      cost_price: numeric(line.cost_details?.unit_cost),
      margin_amount: numeric(line.cost_details?.margin),
      margin_percentage: numeric(line.cost_details?.margin_percentage),
      configuration_id: undefined,
      is_optional: false,
      is_recurring: false,
    })),
    approvals: workflowSteps.map((step: any, index: number) => ({
      id: value.id,
      quote_id: value.id,
      approval_number: `${value.quote_number || value.id}-${index + 1}`,
      type: 'quote',
      status: step.status || 'pending',
      title: step.name || 'Quote approval',
      description: step.comments,
      approver_id: step.approver_id,
      approval_level: numeric(step.step) || index + 1,
      max_approval_level: workflowSteps.length,
      due_date: step.due_date,
      responded_at: step.decided_at,
      decision_data: step,
    })),
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
}

function normalizeTemplate(value: any): Template {
  return { ...value, category: value.template?.category || 'standard', is_active: value.status === 'active', usage_count: numeric(value.usage_count) };
}

function normalizeConfiguration(value: any): Configuration {
  return {
    id: value.id,
    product_id: value.product_id || value.id,
    product_name: value.name || value.code || 'Product',
    name: value.name || value.code || 'Configuration',
    type: value.template_type || 'product',
    status: value.status || 'active',
    is_active: value.status === 'active',
    base_price: numeric(value.pricing_model?.base_price),
    currency: value.pricing_model?.currency || 'INR',
    version: 1,
    created_at: value.created_at,
  };
}

function normalizePriceBook(value: any): PricingRule {
  return {
    id: value.id,
    name: value.name,
    type: value.description || (value.is_standard ? 'standard' : 'custom'),
    scope: value.currency || 'INR',
    priority: value.is_standard ? 1 : 0,
    is_active: value.is_active !== false,
    is_stackable: value.is_standard === true,
    valid_from: value.valid_from || value.created_at,
    valid_until: value.valid_to,
    usage_count: Array.isArray(value.entries) ? value.entries.length : 0,
    total_discount_given: 0,
    created_at: value.created_at,
  };
}

function normalizePromotion(value: any): Discount {
  const percentage = value.discount_type === 'percentage';
  return {
    id: value.id,
    discount_code: value.code,
    name: value.name,
    type: value.discount_type,
    scope: value.conditions?.product_codes?.join(', ') || 'All eligible products',
    status: value.status,
    discount_percentage: percentage ? numeric(value.discount_value) : undefined,
    discount_amount: percentage ? undefined : numeric(value.discount_value),
    valid_from: value.valid_from,
    valid_until: value.valid_to,
    usage_count: numeric(value.usage_count),
    usage_limit: numeric(value.conditions?.max_uses) || undefined,
    auto_apply: false,
    priority: 0,
    created_at: value.created_at,
  };
}

export default function AdvancedCpqPage() {
  const [activeTab, setActiveTab] = useState<'quotes' | 'templates' | 'configurations' | 'pricing' | 'discounts' | 'approvals'>('quotes');
  const [loading, setLoading] = useState(false);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [configurations, setConfigurations] = useState<Configuration[]>([]);
  const [pricingRules, setPricingRules] = useState<PricingRule[]>([]);
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [selectedQuote, setSelectedQuote] = useState<Quote | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [selectedConfig, setSelectedConfig] = useState<Configuration | null>(null);
  const [selectedRule, setSelectedRule] = useState<PricingRule | null>(null);
  const [selectedDiscount, setSelectedDiscount] = useState<Discount | null>(null);
  const [selectedApproval, setSelectedApproval] = useState<Approval | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({ status: '', type: '' });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createType, setCreateType] = useState<'quote' | 'template' | 'config' | 'rule' | 'discount'>('quote');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [quotesRes, templatesRes, configsRes, rulesRes, discountsRes] = await Promise.allSettled([
        apiGet('/cpq/quotes?limit=100'),
        apiGet('/cpq/templates'),
        apiGet('/cpq/products?isConfigurable=true&limit=100'),
        apiGet('/cpq/price-books'),
        apiGet('/cpq/promotions'),
      ]);

      const quoteItems = quotesRes.status === 'fulfilled' ? listFrom(quotesRes.value) : [];
      if (quotesRes.status === 'fulfilled') setQuotes(quoteItems.map(normalizeQuote));
      if (templatesRes.status === 'fulfilled') setTemplates(listFrom(templatesRes.value).map(normalizeTemplate));
      if (configsRes.status === 'fulfilled') setConfigurations(listFrom(configsRes.value).map(normalizeConfiguration));
      if (rulesRes.status === 'fulfilled') setPricingRules(listFrom(rulesRes.value).map(normalizePriceBook));
      if (discountsRes.status === 'fulfilled') setDiscounts(listFrom(discountsRes.value).map(normalizePromotion));
      setApprovals(quoteItems.flatMap((quote: any) => {
        if (quote.status !== 'pending_approval' || !quote.approval_workflow?.required) return [];
        return (quote.approval_workflow.steps || [])
          .filter((step: any) => step.status === 'pending')
          .map((step: any, index: number) => ({
            id: quote.id,
            quote_id: quote.id,
            approval_number: `${quote.quote_number}-${index + 1}`,
            type: 'quote',
            status: 'pending',
            title: step.name || quote.name,
            description: quote.name,
            approver_id: step.approver_id,
            approval_level: numeric(step.step) || index + 1,
            max_approval_level: quote.approval_workflow.steps.length,
            due_date: step.due_date,
            responded_at: step.decided_at,
          }));
      }));
    } catch (error) {
      console.error('Failed to load CPQ data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (data: any) => {
    try {
      let endpoint = '';
      let payload: any = data;
      switch (createType) {
        case 'quote':
          endpoint = '/cpq/quotes';
          payload = {
            name: String(data.customerName || 'Customer').trim(),
            accountId: data.customerId || undefined,
            currency: data.currency || 'INR',
            validUntil: data.validUntil,
            lines: (Array.isArray(data.lines) ? data.lines : []).map((line: any) => ({
              productId: line.productId || line.product_id,
              quantity: Number(line.quantity),
              unitOfMeasure: line.unitOfMeasure || line.unit_of_measure,
              description: line.description,
              configuration: line.configuration,
            })),
          };
          break;
        case 'template':
          endpoint = '/cpq/templates';
          payload = {
            name: data.name,
            description: data.category,
            template: { category: data.category, header: {}, footer: {}, sections: [], branding: {}, terms_conditions: '', page_settings: {} },
          };
          break;
        case 'config':
          endpoint = '/cpq/products';
          payload = {
            code: `CPQ-${String(data.productId).replace(/[^a-zA-Z0-9]/g, '').slice(0, 40)}`,
            name: data.name,
            productId: data.productId,
            isConfigurable: true,
            pricingModel: { method: 'fixed', base_price: Number(data.basePrice), currency: 'INR' },
          };
          break;
        case 'rule':
          endpoint = '/cpq/price-books';
          payload = { name: data.name, description: data.type, currency: 'INR', adjustmentRules: [] };
          break;
        case 'discount':
          endpoint = '/cpq/promotions';
          payload = {
            code: data.discountCode,
            name: data.name,
            discountType: ['percentage', 'fixed_amount', 'tiered', 'volume', 'loyalty', 'promotional', 'contract'].includes(data.type) ? data.type : 'promotional',
            discountValue: Number(data.discountValue),
            validFrom: data.validFrom,
            validTo: data.validTo,
            conditions: data.usageLimit ? { max_uses: Number(data.usageLimit) } : undefined,
          };
          break;
      }
      if (createType === 'quote' && (!payload.lines.length || payload.lines.some((line: any) => !line.productId || !Number.isFinite(line.quantity) || line.quantity <= 0))) {
        throw new Error('Add at least one quote line with a valid CPQ product ID and positive quantity.');
      }
      await apiPost(endpoint, payload);
      setShowCreateModal(false);
      await loadData();
    } catch (error) {
      console.error('Failed to create:', error);
      alert(error instanceof Error ? error.message : 'Failed to create. Please try again.');
    }
  };

  const viewQuote = async (quote: Quote) => {
    try {
      const detail = await apiGet(`/cpq/quotes/${quote.id}`);
      setSelectedQuote(normalizeQuote(detail));
    } catch (error) {
      console.error('Failed to load quote details:', error);
      setSelectedQuote(quote);
    }
  };

  const filteredQuotes = quotes.filter(q =>
    q.quote_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
    q.customer_name.toLowerCase().includes(searchQuery.toLowerCase())
  ).filter(q => {
    if (filters.status && q.status !== filters.status) return false;
    if (filters.type && q.type !== filters.type) return false;
    return true;
  });

  const quoteStatuses = [...new Set(quotes.map(q => q.status))];
  const quoteTypes = [...new Set(quotes.map(q => q.type))];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Advanced CPQ</h1>
          <p className="text-slate-500">Configure, Price, Quote - Advanced quoting engine</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => loadData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          {activeTab !== 'approvals' && <Button onClick={() => {
            const typeMap: Record<string, any> = {
              quotes: 'quote',
              templates: 'template',
              configurations: 'config',
              pricing: 'rule',
              discounts: 'discount',
            };
            setCreateType(typeMap[activeTab] || 'quote');
            setShowCreateModal(true);
          }}>
            <Plus className="h-4 w-4 mr-2" /> New
          </Button>}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <TabsTrigger value="quotes"><FileText className="h-4 w-4 mr-2" />Quotes</TabsTrigger>
          <TabsTrigger value="templates"><Clipboard className="h-4 w-4 mr-2" />Templates</TabsTrigger>
          <TabsTrigger value="configurations"><Layers className="h-4 w-4 mr-2" />Configurations</TabsTrigger>
          <TabsTrigger value="pricing"><Sliders className="h-4 w-4 mr-2" />Price Books</TabsTrigger>
          <TabsTrigger value="discounts"><TagIcon className="h-4 w-4 mr-2" />Discounts</TabsTrigger>
          <TabsTrigger value="approvals"><Shield className="h-4 w-4 mr-2" />Approvals</TabsTrigger>
        </TabsList>

        {/* Quotes Tab */}
        <TabsContent value="quotes" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Quotes ({filteredQuotes.length})</CardTitle>
              <div className="flex items-center gap-2">
                <Select value={filters.type} onValueChange={v => setFilters({...filters, type: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Types" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Types</SelectItem>
                    {quoteTypes.map(t => <SelectItem key={t} value={t}>{t.replace('_', ' ').toUpperCase()}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filters.status} onValueChange={v => setFilters({...filters, status: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Status</SelectItem>
                    {Object.entries(statusColors).map(([key, value]) => (
                      <SelectItem key={key} value={key}>{key.replace('_', ' ').toUpperCase()}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input placeholder="Search quotes..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Quote #</TableHead>
                      <TableHead>Revision</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Valid Until</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Margin</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredQuotes.map(quote => (
                      <TableRow key={quote.id} onClick={() => viewQuote(quote)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{quote.quote_number}</TableCell>
                        <TableCell>v{quote.revision_number}</TableCell>
                        <TableCell>{quote.customer_name}</TableCell>
                        <TableCell><Badge variant="outline">{quote.type}</Badge></TableCell>
                        <TableCell>
                          <Badge className={cn(statusColors[quote.status as keyof typeof statusColors] || 'bg-slate-100 text-slate-700')}>
                            {quote.status === 'approved' && <CheckCircle className="h-3 w-3 mr-1" />}
                            {quote.status === 'rejected' && <XCircle className="h-3 w-3 mr-1" />}
                            {quote.status === 'pending_review' && <Clock className="h-3 w-3 mr-1" />}
                            {quote.status.replace('_', ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell className={new Date(quote.valid_until) < new Date() ? 'text-red-600 font-medium' : ''}>
                          {format(new Date(quote.valid_until), 'MMM dd, yyyy')}
                        </TableCell>
                        <TableCell className="text-right font-bold font-mono">{inr(quote.total_amount, quote.currency)}</TableCell>
                        <TableCell className="text-right font-mono">
                          {quote.margin_percentage.toFixed(1)}% ({inr(quote.margin_amount, quote.currency)})
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); void viewQuote(quote); }}><Eye className="h-4 w-4" /></Button>
                            {quote.status === 'draft' && (
                                <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); void handleSendQuote(quote.id, loadData); }}>
                                <ArrowRightLeft className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Templates Tab */}
        <TabsContent value="templates" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Quote Templates ({templates.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Usage</TableHead>
                      <TableHead>Default</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {templates.map(template => (
                      <TableRow key={template.id} onClick={() => setSelectedTemplate(template)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{template.name}</TableCell>
                        <TableCell><Badge variant="outline">{template.category}</Badge></TableCell>
                        <TableCell>
                          <Badge variant={template.is_active ? 'default' : 'secondary'}>
                            {template.is_active ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                        <TableCell>{template.usage_count}</TableCell>
                        <TableCell>{template.is_default ? <CheckCircle className="h-4 w-4 text-emerald-600" /> : '-'}</TableCell>
                        <TableCell>{format(new Date(template.created_at), 'MMM dd, yyyy')}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedTemplate(template); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Configurations Tab */}
        <TabsContent value="configurations" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Product Configurations ({configurations.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>Configuration</TableHead>
                      <TableHead>CPQ Product ID</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Active</TableHead>
                      <TableHead>Base Price</TableHead>
                      <TableHead>Version</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {configurations.map(config => (
                      <TableRow key={config.id} onClick={() => setSelectedConfig(config)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell>{config.product_name}</TableCell>
                        <TableCell className="font-medium">{config.name}</TableCell>
                        <TableCell className="font-mono text-xs">{config.id}</TableCell>
                        <TableCell><Badge variant="outline">{config.type}</Badge></TableCell>
                        <TableCell>
                          <Badge className={cn(configStatusColors[config.status as keyof typeof configStatusColors] || 'bg-slate-100 text-slate-700')}>
                            {config.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{config.is_active ? <CheckCircle className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-slate-400" />}</TableCell>
                        <TableCell className="font-mono">{inr(config.base_price, config.currency)}</TableCell>
                        <TableCell>v{config.version}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedConfig(config); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Pricing Rules Tab */}
        <TabsContent value="pricing" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Price Books ({pricingRules.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Currency</TableHead>
                      <TableHead>Standard</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Valid From</TableHead>
                      <TableHead>Entries</TableHead>
                      <TableHead>Valid Until</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pricingRules.map(rule => (
                      <TableRow key={rule.id} onClick={() => setSelectedRule(rule)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{rule.name}</TableCell>
                        <TableCell>{rule.type.replace('_', ' ')}</TableCell>
                        <TableCell><Badge variant="outline">{rule.scope}</Badge></TableCell>
                        <TableCell>{rule.is_stackable ? 'Yes' : 'No'}</TableCell>
                        <TableCell>
                          <Badge variant={rule.is_active ? 'default' : 'secondary'}>
                            {rule.is_active ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                        <TableCell>{rule.valid_from ? format(new Date(rule.valid_from), 'MMM dd, yyyy') : '-'}</TableCell>
                        <TableCell>{rule.usage_count}</TableCell>
                        <TableCell>{rule.valid_until ? format(new Date(rule.valid_until), 'MMM dd, yyyy') : 'No expiry'}</TableCell>
                        <TableCell>{format(new Date(rule.created_at), 'MMM dd, yyyy')}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedRule(rule); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Discounts Tab */}
        <TabsContent value="discounts" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Discounts ({discounts.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Scope</TableHead>
                      <TableHead>Value</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Usage</TableHead>
                      <TableHead>Validity</TableHead>
                      <TableHead>Auto Apply</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {discounts.map(discount => (
                      <TableRow key={discount.id} onClick={() => setSelectedDiscount(discount)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-mono font-medium">{discount.discount_code}</TableCell>
                        <TableCell>{discount.name}</TableCell>
                        <TableCell><Badge variant="outline">{discount.type.replace('_', ' ')}</Badge></TableCell>
                        <TableCell><Badge variant="outline">{discount.scope}</Badge></TableCell>
                        <TableCell className="font-mono font-bold">
                          {discount.discount_percentage ? `${discount.discount_percentage}%` : discount.discount_amount ? inr(discount.discount_amount) : '-'}
                        </TableCell>
                        <TableCell>
                          <Badge className={cn(discountStatusColors[discount.status as keyof typeof discountStatusColors] || 'bg-slate-100 text-slate-700')}>
                            {discount.status.replace('_', ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell>{discount.usage_count} / {discount.usage_limit || '∞'}</TableCell>
                        <TableCell>
                          {format(new Date(discount.valid_from), 'MMM dd')}
                          {discount.valid_until && ` - ${format(new Date(discount.valid_until), 'MMM dd, yyyy')}`}
                        </TableCell>
                        <TableCell>{discount.auto_apply ? <CheckCircle className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-slate-400" />}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedDiscount(discount); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Approvals Tab */}
        <TabsContent value="approvals" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Pending Approvals ({approvals.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Approval #</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Level</TableHead>
                      <TableHead>Due Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {approvals.map(approval => (
                      <TableRow key={approval.id} onClick={() => setSelectedApproval(approval)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-mono font-medium">{approval.approval_number}</TableCell>
                        <TableCell><Badge variant="outline">{approval.type.replace('_', ' ')}</Badge></TableCell>
                        <TableCell className="max-w-xs truncate">{approval.title}</TableCell>
                        <TableCell>{approval.approval_level} / {approval.max_approval_level}</TableCell>
                        <TableCell className={approval.due_date && new Date(approval.due_date) < new Date() ? 'text-red-600 font-medium' : ''}>
                          {approval.due_date ? format(new Date(approval.due_date), 'MMM dd, HH:mm') : 'No deadline'}
                        </TableCell>
                        <TableCell>
                          <Badge className={cn(approvalStatusColors[approval.status as keyof typeof approvalStatusColors] || 'bg-slate-100 text-slate-700')}>
                            {approval.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedApproval(approval); }}><Eye className="h-4 w-4" /></Button>
                            {approval.status === 'pending' && (
                              <>
                                <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); void handleApprove(approval.quote_id || approval.id, loadData); }}><CheckCircle className="h-4 w-4 text-emerald-600" /></Button>
                                <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); void handleReject(approval.quote_id || approval.id, loadData); }}><XCircle className="h-4 w-4 text-red-600" /></Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Detail Modals */}
      {selectedQuote && <QuoteDetailModal quote={selectedQuote} onClose={() => setSelectedQuote(null)} onSend={(id) => handleSendQuote(id, loadData)} onApprove={(id) => handleApproveQuote(id, loadData)} onReject={(id) => handleRejectQuote(id, loadData)} />}
      {selectedTemplate && <TemplateDetailModal template={selectedTemplate} onClose={() => setSelectedTemplate(null)} />}
      {selectedConfig && <ConfigDetailModal config={selectedConfig} onClose={() => setSelectedConfig(null)} />}
      {selectedRule && <RuleDetailModal rule={selectedRule} onClose={() => setSelectedRule(null)} />}
      {selectedDiscount && <DiscountDetailModal discount={selectedDiscount} onClose={() => setSelectedDiscount(null)} />}
      {selectedApproval && <ApprovalDetailModal approval={selectedApproval} onClose={() => setSelectedApproval(null)} onApprove={(id) => handleApprove(id, loadData)} onReject={(id) => handleReject(id, loadData)} />}

      {/* Create Modal */}
      {showCreateModal && <CreateModal type={createType} onClose={() => setShowCreateModal(false)} onSubmit={handleCreate} />}
    </div>
  );
}

async function handleSendQuote(quoteId: string, onDone?: () => Promise<void>) {
  try {
    await apiPost(`/cpq/quotes/${quoteId}/send`);
    alert('Quote sent successfully');
    await onDone?.();
  } catch (error) {
    alert('Failed to send quote');
  }
}

async function handleApproveQuote(quoteId: string, onDone?: () => Promise<void>) {
  try {
    await apiPost(`/cpq/quotes/${quoteId}/approve`, {});
    alert('Quote approved');
    await onDone?.();
  } catch (error) {
    alert('Failed to approve quote');
  }
}

async function handleRejectQuote(quoteId: string, onDone?: () => Promise<void>) {
  const reason = prompt('Rejection reason:');
  if (reason) {
    try {
      await apiPost(`/cpq/quotes/${quoteId}/reject`, { reason });
      alert('Quote rejected');
      await onDone?.();
    } catch (error) {
      alert('Failed to reject quote');
    }
  }
}

async function handleApprove(approvalId: string, onDone?: () => Promise<void>) {
  try {
    await apiPost(`/cpq/quotes/${approvalId}/approve`, {});
    alert('Approved');
    await onDone?.();
  } catch (error) {
    alert('Failed to approve');
  }
}

async function handleReject(approvalId: string, onDone?: () => Promise<void>) {
  const reason = prompt('Rejection reason:');
  if (reason) {
    try {
      await apiPost(`/cpq/quotes/${approvalId}/reject`, { reason });
      alert('Rejected');
      await onDone?.();
    } catch (error) {
      alert('Failed to reject');
    }
  }
}

// Modal Components
function QuoteDetailModal({ quote, onClose, onSend, onApprove, onReject }: { quote: Quote; onClose: () => void; onSend: (id: string) => void; onApprove: (id: string) => void; onReject: (id: string) => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100">
              <FileText className="h-6 w-6 text-violet-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{quote.quote_number} (v{quote.revision_number})</h2>
              <p className="text-slate-500">{quote.customer_name}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="lines">Line Items ({quote.lines.length})</TabsTrigger>
            <TabsTrigger value="approvals">Approvals ({quote.approvals.length})</TabsTrigger>
            <TabsTrigger value="pricing">Pricing</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Status" value={<Badge className={cn(statusColors[quote.status as keyof typeof statusColors] || 'bg-slate-100 text-slate-700')}>{quote.status.replace('_', ' ')}</Badge>} icon={<Info className="h-5 w-5" />} />
              <StatCard label="Type" value={<Badge variant="outline">{quote.type}</Badge>} icon={<Package className="h-5 w-5" />} />
              <StatCard label="Valid Until" value={format(new Date(quote.valid_until), 'MMM dd, yyyy')} icon={<Calendar className="h-5 w-5" />} />
              <StatCard label="Currency" value={quote.currency} icon={<DollarSign className="h-5 w-5" />} />
            </div>

            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Subtotal" value={inr(quote.subtotal, quote.currency)} icon={<DollarSign className="h-5 w-5" />} />
              <StatCard label="Discount" value={inr(quote.discount_amount, quote.currency)} icon={<Tag className="h-5 w-5" />} color="text-red-600" />
              <StatCard label="Tax" value={inr(quote.tax_amount, quote.currency)} icon={<Calculator className="h-5 w-5" />} />
              <StatCard label="Total" value={inr(quote.total_amount, quote.currency)} icon={<DollarSign className="h-5 w-5" />} color="text-violet-600" />
            </div>

            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Margin" value={inr(quote.margin_amount, quote.currency)} icon={<ArrowRightLeft className="h-5 w-5" />} color="text-emerald-600" />
              <StatCard label="Margin %" value={`${quote.margin_percentage.toFixed(1)}%`} icon={<BarChart className="h-5 w-5" />} color={quote.margin_percentage > 20 ? 'text-emerald-600' : 'text-amber-600'} />
              <StatCard label="Created" value={format(new Date(quote.created_at), 'MMM dd, yyyy')} icon={<Calendar className="h-5 w-5" />} />
              <StatCard label="Updated" value={format(new Date(quote.updated_at), 'MMM dd, yyyy')} icon={<Clock className="h-5 w-5" />} />
            </div>

            {quote.terms_and_conditions && (
              <Card>
                <CardHeader><CardTitle>Terms & Conditions</CardTitle></CardHeader>
                <CardContent><p className="whitespace-pre-wrap">{quote.terms_and_conditions}</p></CardContent>
              </Card>
            )}

            {quote.notes && (
              <Card>
                <CardHeader><CardTitle>Notes</CardTitle></CardHeader>
                <CardContent><p>{quote.notes}</p></CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="flex items-center justify-between"><CardTitle>Actions</CardTitle></CardHeader>
              <CardContent className="flex gap-2 flex-wrap">
                {quote.status === 'draft' && (
                  <Button onClick={() => { onSend(quote.id); onClose(); }}>
                    <ArrowRightLeft className="h-4 w-4 mr-2" /> Send Quote
                  </Button>
                )}
                {quote.status === 'sent' && (
                  <>
                    <Button variant="outline" onClick={() => { onApprove(quote.id); onClose(); }}>
                      <CheckCircle className="h-4 w-4 mr-2" /> Mark Accepted
                    </Button>
                    <Button variant="destructive" onClick={() => { onReject(quote.id); onClose(); }}>
                      <XCircle className="h-4 w-4 mr-2" /> Reject
                    </Button>
                  </>
                )}
                <Button variant="outline" onClick={() => onClose()}>Close</Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="lines" className="space-y-4">
            <Card>
              <CardHeader><CardTitle>Line Items ({quote.lines.length})</CardTitle></CardHeader>
              <CardContent>
                <ScrollArea className="h-[400px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Qty</TableHead>
                        <TableHead>Unit Price</TableHead>
                        <TableHead>Discount</TableHead>
                        <TableHead>Net Price</TableHead>
                        <TableHead className="text-right">Subtotal</TableHead>
                        <TableHead className="text-right">Tax</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead>Margin</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {quote.lines.map((line, i) => (
                        <TableRow key={line.id}>
                          <TableCell>{line.line_number}</TableCell>
                          <TableCell className="font-medium">{line.product_name}</TableCell>
                          <TableCell><Badge variant="outline">{line.type}</Badge></TableCell>
                          <TableCell className="font-mono">{line.quantity} {line.unit_of_measure}</TableCell>
                          <TableCell className="font-mono">{inr(line.unit_price, quote.currency)}</TableCell>
                          <TableCell>
                            {line.discount_amount > 0 && (
                              <span className="text-red-600 font-mono">
                                {line.discount_type === 'percentage' ? `${line.discount_value}%` : inr(line.discount_amount, quote.currency)}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="font-bold font-mono">{inr(line.net_unit_price, quote.currency)}</TableCell>
                          <TableCell className="text-right font-mono">{inr(line.line_subtotal, quote.currency)}</TableCell>
                          <TableCell className="text-right font-mono">{inr(line.tax_amount, quote.currency)}</TableCell>
                          <TableCell className="text-right font-bold font-mono">{inr(line.line_total, quote.currency)}</TableCell>
                          <TableCell className={line.margin_percentage > 20 ? 'text-emerald-600' : 'text-amber-600'}>
                            {line.margin_percentage.toFixed(1)}%
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="approvals" className="space-y-4">
            {quote.approvals.length === 0 ? (
              <p className="text-slate-500 text-center py-8">No approvals required</p>
            ) : (
              <Card>
                <CardHeader><CardTitle>Approvals ({quote.approvals.length})</CardTitle></CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Approval #</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Title</TableHead>
                        <TableHead>Level</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Due Date</TableHead>
                        <TableHead>Responded</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {quote.approvals.map(approval => (
                        <TableRow key={approval.id}>
                          <TableCell className="font-mono">{approval.approval_number}</TableCell>
                          <TableCell><Badge variant="outline">{approval.type.replace('_', ' ')}</Badge></TableCell>
                          <TableCell>{approval.title}</TableCell>
                          <TableCell>{approval.approval_level} / {approval.max_approval_level}</TableCell>
                          <TableCell>
                            <Badge className={cn(approvalStatusColors[approval.status as keyof typeof approvalStatusColors] || 'bg-slate-100 text-slate-700')}>
                              {approval.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{approval.due_date ? format(new Date(approval.due_date), 'MMM dd, HH:mm') : '-'}</TableCell>
                          <TableCell>{approval.responded_at ? format(new Date(approval.responded_at), 'MMM dd, HH:mm') : 'Pending'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="pricing" className="space-y-4">
            <p className="text-slate-500 text-center py-8">Pricing breakdown and rule application details</p>
          </TabsContent>
        </Tabs>
      </div>
    </Modal>
  );
}

function TemplateDetailModal({ template, onClose }: { template: Template; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{template.name}</h2>
            <p className="text-slate-500">{template.category}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge variant={template.is_active ? 'default' : 'secondary'}>{template.is_active ? 'Active' : 'Inactive'}</Badge>} icon={<Info className="h-5 w-5" />} />
          <StatCard label="Default" value={template.is_default ? 'Yes' : 'No'} icon={<Award className="h-5 w-5" />} />
          <StatCard label="Usage" value={template.usage_count} icon={<BarChart className="h-5 w-5" />} />
          <StatCard label="Created" value={format(new Date(template.created_at), 'MMM dd, yyyy')} icon={<Calendar className="h-5 w-5" />} />
        </div>

        {template.description && (
          <Card>
            <CardHeader><CardTitle>Description</CardTitle></CardHeader>
            <CardContent><p>{template.description}</p></CardContent>
          </Card>
        )}
      </div>
    </Modal>
  );
}

function ConfigDetailModal({ config, onClose }: { config: Configuration; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{config.name}</h2>
            <p className="text-slate-500">{config.product_name} • {config.type} • v{config.version}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(configStatusColors[config.status as keyof typeof configStatusColors] || 'bg-slate-100 text-slate-700')}>{config.status}</Badge>} icon={<Info className="h-5 w-5" />} />
          <StatCard label="Active" value={config.is_active ? 'Yes' : 'No'} icon={<Shield className="h-5 w-5" />} />
          <StatCard label="Base Price" value={inr(config.base_price, config.currency)} icon={<DollarSign className="h-5 w-5" />} />
          <StatCard label="Version" value={`v${config.version}`} icon={<RotateCcw className="h-5 w-5" />} />
        </div>
      </div>
    </Modal>
  );
}

function RuleDetailModal({ rule, onClose }: { rule: PricingRule; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{rule.name}</h2>
            <p className="text-slate-500">{rule.type.replace('_', ' ')} • {rule.scope}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge variant={rule.is_active ? 'default' : 'secondary'}>{rule.is_active ? 'Active' : 'Inactive'}</Badge>} icon={<Info className="h-5 w-5" />} />
          <StatCard label="Standard Price Book" value={rule.is_stackable ? 'Yes' : 'No'} icon={<Layers className="h-5 w-5" />} />
          <StatCard label="Entries" value={rule.usage_count} icon={<BarChart className="h-5 w-5" />} />
          <StatCard label="Currency" value={rule.scope} icon={<DollarSign className="h-5 w-5" />} />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <StatCard label="Valid From" value={rule.valid_from ? format(new Date(rule.valid_from), 'MMM dd, yyyy') : '—'} icon={<Calendar className="h-5 w-5" />} />
          <StatCard label="Valid Until" value={rule.valid_until ? format(new Date(rule.valid_until), 'MMM dd, yyyy') : 'No expiry'} icon={<Calendar className="h-5 w-5" />} />
        </div>
      </div>
    </Modal>
  );
}

function DiscountDetailModal({ discount, onClose }: { discount: Discount; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{discount.name}</h2>
            <p className="text-slate-500">{discount.discount_code} • {discount.type.replace('_', ' ')}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(discountStatusColors[discount.status as keyof typeof discountStatusColors] || 'bg-slate-100 text-slate-700')}>{discount.status.replace('_', ' ')}</Badge>} icon={<Info className="h-5 w-5" />} />
          <StatCard label="Scope" value={discount.scope} icon={<Users className="h-5 w-5" />} />
          <StatCard label="Value" value={discount.discount_percentage ? `${discount.discount_percentage}%` : discount.discount_amount ? inr(discount.discount_amount) : '-'} icon={<TagIcon className="h-5 w-5" />} />
          <StatCard label="Usage" value={`${discount.usage_count} / ${discount.usage_limit || '∞'}`} icon={<BarChart className="h-5 w-5" />} />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <StatCard label="Auto Apply" value={discount.auto_apply ? 'Yes' : 'No'} icon={<Zap className="h-5 w-5" />} />
          <StatCard label="Priority" value={discount.priority} icon={<Sliders className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Validity</CardTitle></CardHeader>
          <CardContent>
            <p>From: {format(new Date(discount.valid_from), 'MMM dd, yyyy')}</p>
            {discount.valid_until && <p>Until: {format(new Date(discount.valid_until), 'MMM dd, yyyy')}</p>}
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function ApprovalDetailModal({ approval, onClose, onApprove, onReject }: { approval: Approval; onClose: () => void; onApprove: (id: string) => void; onReject: (id: string) => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{approval.approval_number}</h2>
            <p className="text-slate-500">{approval.type.replace('_', ' ')} • Level {approval.approval_level} of {approval.max_approval_level}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(approvalStatusColors[approval.status as keyof typeof approvalStatusColors] || 'bg-slate-100 text-slate-700')}>{approval.status}</Badge>} icon={<Info className="h-5 w-5" />} />
          <StatCard label="Type" value={approval.type.replace('_', ' ')} icon={<Shield className="h-5 w-5" />} />
          <StatCard label="Level" value={`${approval.approval_level} / ${approval.max_approval_level}`} icon={<Layers className="h-5 w-5" />} />
          <StatCard label="Due" value={approval.due_date ? format(new Date(approval.due_date), 'MMM dd, HH:mm') : 'No deadline'} icon={<Calendar className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Description</CardTitle></CardHeader>
          <CardContent><p>{approval.description || 'No description'}</p></CardContent>
        </Card>

        {approval.decision_data && (
          <Card>
            <CardHeader><CardTitle>Decision Data</CardTitle></CardHeader>
            <CardContent>
              <pre className="text-sm bg-slate-50 p-4 rounded">{JSON.stringify(approval.decision_data, null, 2)}</pre>
            </CardContent>
          </Card>
        )}

        {approval.status === 'pending' && (
          <Card>
            <CardHeader className="flex items-center justify-between"><CardTitle>Actions</CardTitle></CardHeader>
            <CardContent className="flex gap-2">
              <Button onClick={() => { onApprove(approval.id); onClose(); }}>
                <CheckCircle className="h-4 w-4 mr-2" /> Approve
              </Button>
              <Button variant="destructive" onClick={() => { onReject(approval.id); onClose(); }}>
                <XCircle className="h-4 w-4 mr-2" /> Reject
              </Button>
              <Button variant="outline" onClick={() => onClose()}>Close</Button>
            </CardContent>
          </Card>
        )}
      </div>
    </Modal>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: string | number | React.ReactNode; icon: React.ReactNode; color?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">{label}</p>
            <p className={`text-xl font-bold ${color || 'text-slate-900'}`}>{typeof value === 'string' || typeof value === 'number' ? value : ''}</p>
            {typeof value === 'object' && value}
          </div>
          <div className="p-2 bg-violet-100 rounded-lg">{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function CreateModal({ type, onClose, onSubmit }: { type: string; onClose: () => void; onSubmit: (data: any) => void }) {
  const [formData, setFormData] = useState<any>({});
  const [linesText, setLinesText] = useState('[]');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (type === 'quote') {
      try {
        const lines = JSON.parse(linesText || '[]');
        if (!Array.isArray(lines)) throw new Error('Quote lines must be a JSON array.');
        onSubmit({ ...formData, lines });
      } catch {
        alert('Enter quote lines as a valid JSON array. Each line needs productId and quantity.');
      }
      return;
    }
    onSubmit(formData);
  };

  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <form onSubmit={handleSubmit}>
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Create {type === 'rule' ? 'Price Book' : type.charAt(0).toUpperCase() + type.slice(1)}</h2>
            <button type="button" onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
          </div>

          {type === 'quote' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Customer Name *</label>
                <Input value={formData.customerName || ''} onChange={e => setFormData({...formData, customerName: e.target.value})} placeholder="Customer Name" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Customer Profile ID (optional)</label>
                <Input value={formData.customerId || ''} onChange={e => setFormData({...formData, customerId: e.target.value})} placeholder="Customer profile UUID" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Valid Until *</label>
                <Input type="date" value={formData.validUntil || ''} onChange={e => setFormData({...formData, validUntil: e.target.value})} required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Currency *</label>
                <Select value={formData.currency || 'INR'} onValueChange={value => setFormData({ ...formData, currency: value })}>
                  <SelectTrigger><SelectValue placeholder="Select currency" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INR">INR — Indian Rupee</SelectItem>
                    <SelectItem value="USD">USD — US Dollar</SelectItem>
                    <SelectItem value="EUR">EUR — Euro</SelectItem>
                    <SelectItem value="GBP">GBP — Pound Sterling</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Lines (JSON; use CPQ Product ID from Configurations)</label>
                <Textarea value={linesText} onChange={e => setLinesText(e.target.value)} rows={6} placeholder='[{"productId": "CPQ product UUID", "quantity": 1, "unitOfMeasure": "EA"}]' />
              </div>
            </div>
          )}

          {type === 'template' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Name *</label>
                <Input value={formData.name || ''} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="Template Name" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Category</label>
                <Select value={formData.category || 'standard'} onValueChange={v => setFormData({...formData, category: v})}>
                  <SelectTrigger><SelectValue placeholder="Select Category" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="enterprise">Enterprise</SelectItem>
                    <SelectItem value="smb">SMB</SelectItem>
                    <SelectItem value="government">Government</SelectItem>
                    <SelectItem value="channel">Channel</SelectItem>
                    <SelectItem value="renewal">Renewal</SelectItem>
                    <SelectItem value="custom">Custom</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {type === 'config' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Product ID *</label>
                <Input value={formData.productId || ''} onChange={e => setFormData({...formData, productId: e.target.value})} placeholder="Product UUID" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Name *</label>
                <Input value={formData.name || ''} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="Configuration Name" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Base Price *</label>
                <Input type="number" value={formData.basePrice || ''} onChange={e => setFormData({...formData, basePrice: Number(e.target.value)})} placeholder="10000" required />
              </div>
            </div>
          )}

          {type === 'rule' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Name *</label>
                <Input value={formData.name || ''} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="Rule Name" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Type *</label>
                <Select value={formData.type || 'standard'} onValueChange={v => setFormData({...formData, type: v})}>
                  <SelectTrigger><SelectValue placeholder="Select Type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="customer">Customer specific</SelectItem>
                    <SelectItem value="contract">Contract</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {type === 'discount' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Discount Code *</label>
                <Input value={formData.discountCode || ''} onChange={e => setFormData({...formData, discountCode: e.target.value})} placeholder="DISC001" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Name *</label>
                <Input value={formData.name || ''} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="Discount Name" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Type *</label>
                <Select value={formData.type || 'promotional'} onValueChange={v => setFormData({...formData, type: v})}>
                  <SelectTrigger><SelectValue placeholder="Select Type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">Percentage</SelectItem>
                    <SelectItem value="fixed_amount">Fixed amount</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Value *</label>
                <Input type="number" min="0.01" value={formData.discountValue || ''} onChange={e => setFormData({...formData, discountValue: Number(e.target.value)})} placeholder="10" step="0.01" required />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium mb-1">Valid From *</label>
                  <Input type="date" value={formData.validFrom || ''} onChange={e => setFormData({...formData, validFrom: e.target.value})} required />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Valid Until *</label>
                  <Input type="date" value={formData.validTo || ''} onChange={e => setFormData({...formData, validTo: e.target.value})} required />
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Create</Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
