'use client';

import React, { useState, useEffect } from 'react';
import { useApiQuery, queryKeys } from '@/lib/hooks/useQuery';
import { apiGet } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import {
  TrendingUp,
  Activity,
  BarChart3,
  DollarSign as DollarSignIcon,
  Warehouse,
  Shield,
  Leaf,
  Edit,
  Trash2,
  Plus,
  Settings,
  FileText,
  X,
  Users as UsersIcon,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { format, formatDistanceToNow } from 'date-fns';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  Treemap,
} from 'recharts';

export interface KPIWidget {
  id: string;
  name: string;
  description: string;
  category: 'financial' | 'operational' | 'supplier' | 'inventory' | 'quality' | 'compliance' | 'sustainability' | 'custom';
  type: 'metric' | 'chart' | 'table' | 'gauge' | 'funnel' | 'progress' | 'sparkline' | 'heatmap' | 'treemap' | 'sunburst';
  visualization: 'number' | 'line' | 'bar' | 'pie' | 'area' | 'scatter' | 'radar' | 'gauge' | 'funnel' | 'treemap' | 'sunburst' | 'heatmap' | 'sankey' | 'waterfall' | 'bullet' | 'sparkline';
  dataSource: string;
  query: string;
  refreshInterval: number;
  dimensions: WidgetDimension[];
  measures: WidgetMeasure[];
  filters: WidgetFilter[];
  thresholds: WidgetThreshold[];
  target?: number;
  format: 'number' | 'currency' | 'percentage' | 'duration' | 'count' | 'custom';
  unit: string;
  decimals: number;
  prefix: string;
  suffix: string;
  colorScheme: 'default' | 'green' | 'red' | 'blue' | 'purple' | 'amber' | 'custom';
  customColors?: string[];
  size: 'small' | 'medium' | 'large' | 'full';
  position: { x: number; y: number; w: number; h: number };
  isVisible: boolean;
  isEditable: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface WidgetDimension {
  field: string;
  label: string;
  type: 'time' | 'category' | 'geo' | 'custom';
  format?: string;
  sort?: 'asc' | 'desc';
  limit?: number;
}

export interface WidgetMeasure {
  field: string;
  label: string;
  aggregation: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'count_distinct' | 'median' | 'percentile';
  format?: string;
  target?: number;
  threshold?: { warning: number; critical: number };
}

export interface WidgetFilter {
  field: string;
  operator: 'equals' | 'not_equals' | 'in' | 'not_in' | 'greater_than' | 'less_than' | 'between' | 'contains' | 'starts_with' | 'ends_with';
  value: any;
  label?: string;
}

export interface WidgetThreshold {
  field: string;
  condition: 'above' | 'below' | 'equals' | 'not_equals' | 'between';
  value: number | [number, number];
  color: 'green' | 'yellow' | 'red' | 'blue';
  label: string;
}

export interface DashboardLayout {
  id: string;
  name: string;
  description: string;
  widgets: KPIWidget[];
  gridCols: number;
  gridRows: number;
  rowHeight: number;
  margin: [number, number];
  containerPadding: [number, number];
  isDefault: boolean;
  isPublic: boolean;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_KPI_WIDGETS: KPIWidget[] = [
  {
    id: 'total-procurement-spend',
    name: 'Total Procurement Spend',
    description: 'Total spend across all purchase orders in selected period',
    category: 'financial',
    type: 'metric',
    visualization: 'number',
    dataSource: 'procurement',
    query: 'SELECT SUM(total_amount) FROM purchase_orders WHERE created_at BETWEEN ? AND ?',
    refreshInterval: 300,
    dimensions: [{ field: 'created_at', label: 'Date', type: 'time' }],
    measures: [{ field: 'total_amount', label: 'Total Spend', aggregation: 'sum', format: 'currency', target: 10000000 }],
    filters: [],
    thresholds: [{ field: 'total_amount', condition: 'below', value: 5000000, color: 'red', label: 'Below Target' }],
    format: 'currency',
    unit: 'INR',
    decimals: 0,
    prefix: '₹',
    suffix: '',
    colorScheme: 'green',
    size: 'medium',
    position: { x: 0, y: 0, w: 6, h: 4 },
    isVisible: true,
    isEditable: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'system',
  },
  {
    id: 'active-suppliers',
    name: 'Active Suppliers',
    description: 'Number of suppliers with active purchase orders',
    category: 'supplier',
    type: 'metric',
    visualization: 'number',
    dataSource: 'suppliers',
    query: 'SELECT COUNT(DISTINCT supplier_id) FROM purchase_orders WHERE status IN (?, ?, ?) AND created_at BETWEEN ? AND ?',
    refreshInterval: 300,
    dimensions: [{ field: 'created_at', label: 'Date', type: 'time' }],
    measures: [{ field: 'supplier_id', label: 'Active Suppliers', aggregation: 'count_distinct', target: 50 }],
    filters: [],
    thresholds: [{ field: 'supplier_count', condition: 'below', value: 20, color: 'red', label: 'Low Supplier Base' }],
    format: 'count',
    unit: '',
    decimals: 0,
    prefix: '',
    suffix: '',
    colorScheme: 'blue',
    size: 'medium',
    position: { x: 6, y: 0, w: 6, h: 4 },
    isVisible: true,
    isEditable: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'system',
  },
  {
    id: 'on-time-delivery-rate',
    name: 'On-Time Delivery Rate',
    description: 'Percentage of orders delivered on or before promised date',
    category: 'operational',
    type: 'gauge',
    visualization: 'gauge',
    dataSource: 'shipments',
    query: 'SELECT COUNT(CASE WHEN actual_delivery <= promised_delivery THEN 1 END) * 100.0 / COUNT(*) FROM shipments WHERE status = ? AND created_at BETWEEN ? AND ?',
    refreshInterval: 300,
    dimensions: [{ field: 'promised_delivery', label: 'Promised Date', type: 'time' }],
    measures: [{ field: 'on_time_rate', label: 'OTD Rate', aggregation: 'avg', format: 'percentage', target: 95, threshold: { warning: 90, critical: 85 } }],
    filters: [],
    thresholds: [{ field: 'on_time_rate', condition: 'below', value: 90, color: 'yellow', label: 'Warning' }, { field: 'on_time_rate', condition: 'below', value: 85, color: 'red', label: 'Critical' }],
    format: 'percentage',
    unit: '%',
    decimals: 1,
    prefix: '',
    suffix: '%',
    colorScheme: 'green',
    size: 'medium',
    position: { x: 12, y: 0, w: 6, h: 4 },
    isVisible: true,
    isEditable: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'system',
  },
  {
    id: 'inventory-turnover',
    name: 'Inventory Turnover',
    description: 'Number of times inventory is sold and replaced',
    category: 'inventory',
    type: 'chart',
    visualization: 'line',
    dataSource: 'inventory',
    query: 'SELECT DATE_TRUNC(?, movement_date) as period, SUM(quantity_out) / AVG(on_hand) as turnover FROM inventory_movements WHERE movement_date BETWEEN ? AND ? GROUP BY period ORDER BY period',
    refreshInterval: 3600,
    dimensions: [{ field: 'period', label: 'Period', type: 'time' }],
    measures: [{ field: 'turnover', label: 'Turnover', aggregation: 'avg', target: 12 }],
    filters: [],
    thresholds: [],
    format: 'number',
    unit: 'x',
    decimals: 1,
    prefix: '',
    suffix: 'x',
    colorScheme: 'blue',
    size: 'large',
    position: { x: 0, y: 4, w: 12, h: 6 },
    isVisible: true,
    isEditable: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'system',
  },
  {
    id: 'supplier-defect-rate',
    name: 'Supplier Defect Rate',
    description: 'Defect rate by supplier (PPM)',
    category: 'quality',
    type: 'chart',
    visualization: 'bar',
    dataSource: 'quality',
    query: 'SELECT supplier_name, SUM(defect_qty) * 1000000 / SUM(received_qty) as ppm FROM quality_inspections WHERE inspection_date BETWEEN ? AND ? GROUP BY supplier_name ORDER BY ppm DESC LIMIT 10',
    refreshInterval: 3600,
    dimensions: [{ field: 'supplier_name', label: 'Supplier', type: 'category' }],
    measures: [{ field: 'ppm', label: 'Defect Rate (PPM)', aggregation: 'avg', format: 'number', threshold: { warning: 500, critical: 1000 } }],
    filters: [],
    thresholds: [{ field: 'ppm', condition: 'above', value: 1000, color: 'red', label: 'Critical' }, { field: 'ppm', condition: 'above', value: 500, color: 'yellow', label: 'Warning' }],
    format: 'number',
    unit: 'PPM',
    decimals: 0,
    prefix: '',
    suffix: ' PPM',
    colorScheme: 'red',
    size: 'large',
    position: { x: 12, y: 4, w: 12, h: 6 },
    isVisible: true,
    isEditable: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'system',
  },
  {
    id: 'pending-approvals',
    name: 'Pending Approvals',
    description: 'Number of purchase requests awaiting approval',
    category: 'operational',
    type: 'metric',
    visualization: 'number',
    dataSource: 'approvals',
    query: 'SELECT COUNT(*) FROM approvals WHERE status = ? AND created_at BETWEEN ? AND ?',
    refreshInterval: 60,
    dimensions: [{ field: 'created_at', label: 'Date', type: 'time' }],
    measures: [{ field: 'id', label: 'Pending Approvals', aggregation: 'count', target: 0 }],
    filters: [],
    thresholds: [{ field: 'count', condition: 'above', value: 10, color: 'yellow', label: 'Backlog Building' }, { field: 'count', condition: 'above', value: 25, color: 'red', label: 'Critical Backlog' }],
    format: 'count',
    unit: '',
    decimals: 0,
    prefix: '',
    suffix: '',
    colorScheme: 'amber',
    size: 'small',
    position: { x: 18, y: 0, w: 6, h: 4 },
    isVisible: true,
    isEditable: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'system',
  },
  {
    id: 'open-pos',
    name: 'Open Purchase Orders',
    description: 'Total open purchase orders by status',
    category: 'operational',
    type: 'chart',
    visualization: 'pie',
    dataSource: 'procurement',
    query: 'SELECT status, COUNT(*) as count FROM purchase_orders WHERE status NOT IN (?, ?) GROUP BY status',
    refreshInterval: 300,
    dimensions: [{ field: 'status', label: 'Status', type: 'category' }],
    measures: [{ field: 'count', label: 'Count', aggregation: 'sum' }],
    filters: [],
    thresholds: [],
    format: 'count',
    unit: '',
    decimals: 0,
    prefix: '',
    suffix: '',
    colorScheme: 'default',
    size: 'medium',
    position: { x: 0, y: 10, w: 8, h: 6 },
    isVisible: true,
    isEditable: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'system',
  },
  {
    id: 'spend-by-category',
    name: 'Spend by Category',
    description: 'Procurement spend distribution across categories',
    category: 'financial',
    type: 'chart',
    visualization: 'treemap',
    dataSource: 'procurement',
    query: 'SELECT category_name, SUM(total_amount) as spend FROM purchase_orders po JOIN products p ON po.product_id = p.id WHERE po.created_at BETWEEN ? AND ? GROUP BY category_name ORDER BY spend DESC',
    refreshInterval: 3600,
    dimensions: [{ field: 'category_name', label: 'Category', type: 'category' }],
    measures: [{ field: 'spend', label: 'Spend', aggregation: 'sum', format: 'currency' }],
    filters: [],
    thresholds: [],
    format: 'currency',
    unit: 'INR',
    decimals: 0,
    prefix: '₹',
    suffix: '',
    colorScheme: 'default',
    size: 'large',
    position: { x: 8, y: 10, w: 12, h: 6 },
    isVisible: true,
    isEditable: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'system',
  },
  {
    id: 'cash-flow-forecast',
    name: 'Cash Flow Forecast',
    description: 'Projected cash outflows from approved POs',
    category: 'financial',
    type: 'chart',
    visualization: 'area',
    dataSource: 'finance',
    query: 'SELECT DATE_TRUNC(?, expected_payment_date) as week, SUM(amount) as outflow FROM payment_schedule WHERE status = ? AND expected_payment_date BETWEEN ? AND ? GROUP BY week ORDER BY week',
    refreshInterval: 3600,
    dimensions: [{ field: 'week', label: 'Week', type: 'time' }],
    measures: [{ field: 'outflow', label: 'Cash Outflow', aggregation: 'sum', format: 'currency' }],
    filters: [],
    thresholds: [],
    format: 'currency',
    unit: 'INR',
    decimals: 0,
    prefix: '₹',
    suffix: '',
    colorScheme: 'blue',
    size: 'large',
    position: { x: 0, y: 16, w: 12, h: 6 },
    isVisible: true,
    isEditable: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'system',
  },
  {
    id: 'supplier-risk-heatmap',
    name: 'Supplier Risk Heatmap',
    description: 'Risk scores across supplier base',
    category: 'supplier',
    type: 'heatmap',
    visualization: 'heatmap',
    dataSource: 'suppliers',
    query: 'SELECT supplier_name, risk_category, risk_score FROM supplier_risk_assessments WHERE assessment_date = (SELECT MAX(assessment_date) FROM supplier_risk_assessments)',
    refreshInterval: 86400,
    dimensions: [{ field: 'supplier_name', label: 'Supplier', type: 'category' }, { field: 'risk_category', label: 'Risk Category', type: 'category' }],
    measures: [{ field: 'risk_score', label: 'Risk Score', aggregation: 'avg', threshold: { warning: 60, critical: 80 } }],
    filters: [],
    thresholds: [{ field: 'risk_score', condition: 'above', value: 80, color: 'red', label: 'High Risk' }, { field: 'risk_score', condition: 'above', value: 60, color: 'yellow', label: 'Medium Risk' }],
    format: 'number',
    unit: '',
    decimals: 0,
    prefix: '',
    suffix: '',
    colorScheme: 'custom',
    customColors: ['#fee2e2', '#fecaca', '#fca5a5', '#ef4444', '#dc2626', '#b91c1c'],
    size: 'full',
    position: { x: 12, y: 16, w: 12, h: 6 },
    isVisible: true,
    isEditable: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'system',
  },
  {
    id: 'sustainability-score',
    name: 'Sustainability Score',
    description: 'Overall ESG sustainability score',
    category: 'sustainability',
    type: 'gauge',
    visualization: 'gauge',
    dataSource: 'esg',
    query: 'SELECT overall_score FROM esg_scorecard WHERE period_end = (SELECT MAX(period_end) FROM esg_scorecard)',
    refreshInterval: 86400,
    dimensions: [],
    measures: [{ field: 'overall_score', label: 'ESG Score', aggregation: 'avg', format: 'number', target: 75, threshold: { warning: 60, critical: 40 } }],
    filters: [],
    thresholds: [{ field: 'overall_score', condition: 'below', value: 60, color: 'yellow', label: 'Needs Improvement' }, { field: 'overall_score', condition: 'below', value: 40, color: 'red', label: 'Critical' }],
    format: 'number',
    unit: '',
    decimals: 0,
    prefix: '',
    suffix: '/100',
    colorScheme: 'green',
    size: 'medium',
    position: { x: 18, y: 10, w: 6, h: 6 },
    isVisible: true,
    isEditable: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'system',
  },
];

export function KPIWidgetsDashboard() {
  const [widgets] = useState<KPIWidget[]>(DEFAULT_KPI_WIDGETS);
  const [layout, setLayout] = useState<'grid' | 'list' | 'masonry'>('grid');
  const [selectedWidget, setSelectedWidget] = useState<KPIWidget | null>(null);
  const [editMode, setEditMode] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">KPI Dashboard</h2>
          <p className="mt-1 text-sm text-slate-500">Real-time key performance indicators across all business dimensions</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={layout} onValueChange={setLayout} className="w-40">
            <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="grid">Grid</SelectItem>
              <SelectItem value="list">List</SelectItem>
              <SelectItem value="masonry">Masonry</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => setEditMode(!editMode)} leftIcon={editMode ? <X className="h-4 w-4" /> : <Settings className="h-4 w-4" />}>
            {editMode ? 'Exit Edit' : 'Edit Layout'}
          </Button>
          <Button variant="default" size="sm" leftIcon={<Plus className="h-4 w-4" />}>Add Widget</Button>
        </div>
      </div>

      {editMode && (
        <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-sm text-amber-800">
          Edit mode active. Drag widgets to rearrange, click to configure. Click "Exit Edit" when done.
        </div>
      )}

      <div className={`grid gap-4 ${layout === 'grid' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : layout === 'list' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
        {widgets.map((widget) => (
          <KPIWidgetCard
            key={widget.id}
            widget={widget}
            editMode={editMode}
            onSelect={setSelectedWidget}
            onEdit={() => setSelectedWidget(widget)}
            onRemove={() => { /* remove widget */ }}
          />
        ))}
      </div>

      {selectedWidget && (
        <WidgetEditorDialog
          widget={selectedWidget}
          onClose={() => setSelectedWidget(null)}
          onSave={(w) => { /* save widget */ setSelectedWidget(null); }}
        />
      )}
    </div>
  );
}

function KPIWidgetCard({ widget, editMode, onSelect, onEdit, onRemove }: { widget: KPIWidget; editMode: boolean; onSelect: (w: KPIWidget) => void; onEdit: () => void; onRemove: () => void }) {
  const sizeClasses = {
    small: 'h-32',
    medium: 'h-48',
    large: 'h-72',
    full: 'h-96',
  };

  const formatValue = (value: number): string => {
    const { format, unit, decimals, prefix, suffix } = widget;
    let formatted: string;
    switch (format) {
      case 'currency': formatted = `${prefix}${value.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`; break;
      case 'percentage': formatted = `${value.toFixed(decimals)}${suffix}`; break;
      case 'duration': formatted = `${value.toFixed(decimals)}${suffix}`; break;
      default: formatted = value.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    }
    return formatted;
  };

  const getColorClass = () => {
    switch (widget.colorScheme) {
      case 'green': return 'border-emerald-200';
      case 'red': return 'border-red-200';
      case 'blue': return 'border-blue-200';
      case 'purple': return 'border-purple-200';
      case 'amber': return 'border-amber-200';
      default: return 'border-slate-200';
    }
  };

  const getIcon = () => {
    switch (widget.category) {
      case 'financial': return <DollarSignIcon className="h-5 w-5" />;
      case 'operational': return <Activity className="h-5 w-5" />;
      case 'supplier': return <UsersIcon className="h-5 w-5" />;
      case 'inventory': return <Warehouse className="h-5 w-5" />;
      case 'quality': return <Shield className="h-5 w-5" />;
      case 'compliance': return <FileText className="h-5 w-5" />;
      case 'sustainability': return <Leaf className="h-5 w-5" />;
      default: return <BarChart3 className="h-5 w-5" />;
    }
  };

  return (
    <Card
      className={`${sizeClasses[widget.size]} ${getColorClass()} hover:border-slate-400 transition-colors cursor-pointer ${editMode ? 'relative ring-2 ring-blue-500' : ''}`}
      onClick={() => onSelect(widget)}
    >
      {editMode && (
        <div className="absolute top-2 right-2 z-10 flex gap-1">
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={(e) => { e.stopPropagation(); onEdit(); }}><Edit className="h-3.5 w-3.5" /></Button>
          <Button variant="ghost" size="icon" className="h-6 w-6 text-red-500" onClick={(e) => { e.stopPropagation(); onRemove(); }}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      )}

      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <div className={`h-8 w-8 rounded-lg bg-slate-100 flex items-center justify-center`}>
              {getIcon()}
            </div>
            <div>
              <CardTitle className="text-sm">{widget.name}</CardTitle>
              <p className="text-xs text-slate-500">{widget.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Badge variant="outline" className="text-[9px] capitalize">{widget.category}</Badge>
            <Badge variant="outline" className="text-[9px]">{widget.visualization}</Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1">
        <WidgetVisualization widget={widget} />
      </CardContent>
    </Card>
  );
}

function WidgetVisualization({ widget }: { widget: KPIWidget }) {
  const mockData = generateMockData(widget);

  switch (widget.visualization) {
    case 'number':
      return (
        <div className="flex items-end justify-between h-full">
          <div>
            <p className="text-4xl font-bold text-slate-900">{widget.prefix}{mockData.value?.toLocaleString() || '—'}{widget.suffix}</p>
            <p className="text-sm text-slate-500 mt-1">{widget.unit}</p>
          </div>
          <div className="text-right">
            {widget.target && (
              <div className="text-xs text-slate-500">Target: {widget.prefix}{widget.target.toLocaleString()}{widget.suffix}</div>
            )}
            <div className="flex items-center gap-1 text-sm">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <span className="text-emerald-600">+12.5%</span>
              <span className="text-slate-500">vs last period</span>
            </div>
          </div>
        </div>
      );
    case 'gauge': {
      const targetVal = widget.target || 100;
      const pctVal = Math.max(0, Math.min(targetVal, mockData.value || 0));
      const gaugeData = [
        { name: widget.measures[0]?.label || 'Value', value: pctVal },
        { name: 'Remaining', value: Math.max(0, targetVal - pctVal) },
      ];
      return (
        <div className="flex flex-col items-center justify-center h-full">
          <div className="relative w-48 h-32">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={gaugeData} startAngle={180} endAngle={0} innerRadius={50} outerRadius={75} dataKey="value">
                  <Cell fill={pctVal / targetVal >= 0.8 ? '#059669' : pctVal / targetVal >= 0.5 ? '#d97706' : '#dc2626'} />
                  <Cell fill="#e2e8f0" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{mockData.value?.toFixed(1) || '—'}{widget.suffix}</p>
        </div>
      );
    }
    case 'line':
      return (
        <div className="h-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={(mockData.series || []) as any[]}>
              <defs>
                <linearGradient id="widget-gradient" x1="0" y1="0" y2="1">
                  <stop offset="5%" stopColor="#2563eb" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
              <XAxis dataKey="period" tick={{ fontSize: 10 }} tickLine={false} />
              <YAxis tick={{ fontSize: 10 }} tickLine={false} />
              <RechartsTooltip formatter={(value) => [widget.prefix + (value ?? 0).toLocaleString(), widget.measures[0]?.label || 'Value']} />
              <Area type="monotone" dataKey="value" stroke="#2563eb" strokeWidth={2} fillOpacity={1} fill="url(#widget-gradient)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      );
    case 'bar':
      return (
        <div className="h-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={(mockData.series || []) as any[]} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 10 }} tickLine={false} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} tickLine={false} width={120} />
              <RechartsTooltip formatter={(value) => [(value ?? 0).toLocaleString() + ' ' + widget.unit, 'Value']} />
              <Bar dataKey="value" fill="#dc2626" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      );
    case 'pie':
      return (
        <div className="h-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={mockData.series || []} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}>
                {(mockData.series || []).map((_, index) => <Cell key={index} fill={['#0f172a', '#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed'][index % 6]} />)}
              </Pie>
              <RechartsTooltip formatter={(value) => [(value ?? 0).toLocaleString(), 'Count']} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );
    case 'treemap':
      return (
        <div className="h-full">
          <ResponsiveContainer width="100%" height="100%">
            <Treemap
              data={mockData.treemap || []}
              stroke="#fff"
              nameKey="name"
              dataKey="value"
              content={<CustomTreemapCell />}
            />
          </ResponsiveContainer>
        </div>
      );
    default:
      return (
        <div className="flex items-center justify-center h-full text-slate-500">
          <BarChart3 className="h-8 w-8" />
        </div>
      );
  }
}

function CustomTreemapCell({ x, y, width, height, name, value, fill, index }: any) {
  if (width < 50 || height < 30) return null;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={fill} />
      <text x={x + 5} y={y + 15} fill="#fff" fontSize="10" fontWeight="bold">{name}</text>
      <text x={x + 5} y={y + 30} fill="#fff" fontSize="9" opacity={0.8}>{value.toLocaleString()}</text>
    </g>
  );
}

function generateMockData(widget: KPIWidget) {
  const baseValue = widget.target ? widget.target * (0.7 + Math.random() * 0.6) : Math.random() * 1000000;

  switch (widget.visualization) {
    case 'line':
    case 'area':
      return {
        value: baseValue,
        series: Array.from({ length: 12 }, (_, i) => ({
          period: format(new Date(Date.now() - (11 - i) * 30 * 24 * 60 * 60 * 1000), 'MMM'),
          value: baseValue * (0.8 + Math.random() * 0.4) * (1 + i * 0.02),
        })),
      };
    case 'bar':
      return {
        value: baseValue,
        series: [
          { name: 'Supplier A', value: baseValue * 0.3 },
          { name: 'Supplier B', value: baseValue * 0.25 },
          { name: 'Supplier C', value: baseValue * 0.2 },
          { name: 'Supplier D', value: baseValue * 0.15 },
          { name: 'Supplier E', value: baseValue * 0.1 },
        ].sort((a, b) => b.value - a.value),
      };
    case 'pie':
      return {
        value: baseValue,
        series: [
          { name: 'Completed', value: baseValue * 0.45 },
          { name: 'In Progress', value: baseValue * 0.25 },
          { name: 'Pending', value: baseValue * 0.2 },
          { name: 'On Hold', value: baseValue * 0.1 },
        ],
      };
    case 'treemap':
      return {
        value: baseValue,
        treemap: [
          { name: 'Electronics', value: baseValue * 0.35, category: 'Products' },
          { name: 'Raw Materials', value: baseValue * 0.25, category: 'Materials' },
          { name: 'Services', value: baseValue * 0.2, category: 'Services' },
          { name: 'Logistics', value: baseValue * 0.12, category: 'Operations' },
          { name: 'Packaging', value: baseValue * 0.08, category: 'Materials' },
        ],
      };
    default:
      return { value: baseValue };
  }
}

function WidgetEditorDialog({ widget, onClose, onSave }: { widget: KPIWidget | null; onClose: () => void; onSave: (w: KPIWidget) => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Edit Widget: {widget?.name}</h3>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-700"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-4 space-y-4">
          <p className="text-sm text-slate-500">Widget editor would go here with all configuration options</p>
        </div>
        <div className="p-4 border-t border-slate-200 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave(widget!)}>Save</Button>
        </div>
      </div>
    </div>
  );
}