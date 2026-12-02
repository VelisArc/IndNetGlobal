'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  ClipboardList,
  Download,
  Gauge,
  LineChart as LineChartIcon,
  Plus,
  RefreshCw,
  Ruler,
  ShieldAlert,
} from '@/components/icons/lucide-fallback';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type Tab = 'overview' | 'charts' | 'observations' | 'violations' | 'capability' | 'gauge';

const CHART_TYPES = [
  { value: 'i_mr', label: 'Individuals & Moving Range (I-MR)' },
  { value: 'xbar_r', label: 'X-bar & Range (X-bar R)' },
  { value: 'xbar_s', label: 'X-bar & Standard Deviation (X-bar S)' },
  { value: 'c', label: 'Defects per Unit (c)' },
  { value: 'u', label: 'Defects per Unit (u)' },
  { value: 'p', label: 'Proportion Non-Conforming (p)' },
  { value: 'np', label: 'Number Non-Conforming (np)' },
];

const CHART_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'archived', label: 'Archived' },
];

const RULE_OPTIONS = [
  { value: 'rule_1', label: 'Rule 1 — one point beyond 3 sigma' },
  { value: 'rule_2', label: 'Rule 2 — nine points on one side of centre' },
  { value: 'rule_3', label: 'Rule 3 — six points trending' },
  { value: 'rule_4', label: 'Rule 4 — fourteen points alternating' },
  { value: 'rule_5', label: 'Rule 5 — two of three beyond 2 sigma' },
  { value: 'rule_6', label: 'Rule 6 — one point beyond 1 sigma (trends)' },
  { value: 'rule_7', label: 'Rule 7 — fifteen points within 1 sigma' },
];

const VIOLATION_STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'investigating', label: 'Investigating' },
  { value: 'contained', label: 'Contained' },
  { value: 'closed', label: 'Closed' },
  { value: 'dismissed', label: 'Dismissed' },
];

const VIOLATION_TRANSITIONS: Record<string, string[]> = {
  open: ['investigating', 'contained', 'dismissed', 'closed'],
  investigating: ['contained', 'dismissed', 'closed'],
  contained: ['closed', 'investigating'],
  closed: [],
  dismissed: [],
};

const SEVERITY_VARIANT: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'info'> = {
  low: 'default',
  medium: 'info',
  high: 'warning',
  critical: 'danger',
};

const VERDICT_VARIANT: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'info'> = {
  capable: 'success',
  marginal: 'warning',
  incapable: 'danger',
  acceptable: 'success',
  unacceptable: 'danger',
  undefined: 'default',
};

const ATTRIBUTE_CHART_TYPES = ['c', 'u', 'p', 'np'];
const UNITS_REQUIRED_CHART_TYPES = ['u', 'p'];

const DEFAULT_RULES = RULE_OPTIONS.map((rule) => rule.value);

/* ------------------------------------------------------------------ */
/* Domain models                                                        */
/* ------------------------------------------------------------------ */

interface SpcChart {
  id: string;
  chart_code: string;
  title: string;
  chart_type: string;
  process_name: string;
  sku: string;
  characteristic: string;
  unit: string;
  subgroup_size: number;
  status: string;
  lower_spec_limit: number | null;
  upper_spec_limit: number | null;
  target_value: number | null;
  center_line: number | null;
  upper_control_limit: number | null;
  lower_control_limit: number | null;
  observation_count: number;
  violation_count: number;
  enabled_rules: string[];
  notes: string;
  owner_id: string | null;
  owner_name: string;
  last_analyzed_at: string | null;
  version: number;
}

interface SpcObservation {
  id: string;
  chart_id: string;
  sequence: number;
  value: number | string;
  units_inspected: number | null;
  lot_number: string | null;
  operator_name: string | null;
  source: string;
  notes: string;
  observed_at: string;
}

interface SpcViolation {
  id: string;
  chart_id: string;
  chart_code?: string | null;
  rule: string;
  severity: string;
  status: string;
  start_index: number;
  end_index: number;
  point_count: number;
  description: string;
  trigger_value: number | null;
  ncr_id: string | null;
  operation_task_id: string | null;
  investigation_notes: string;
  root_cause: string;
  corrective_action: string;
  owner_name: string;
  created_at: string;
  version: number;
}

interface SpcCapabilityStudy {
  id: string;
  chart_id: string;
  chart_code?: string | null;
  study_code: string;
  sample_size: number;
  observed_mean: number | null;
  observed_std_dev: number | null;
  within_sigma: number | null;
  overall_sigma: number | null;
  lower_spec_limit: number | null;
  upper_spec_limit: number | null;
  target_value: number | null;
  cp: number | null;
  cpk: number | null;
  pp: number | null;
  ppk: number | null;
  ppm_above: number | null;
  ppm_below: number | null;
  ppm_out_of_spec: number | null;
  verdict: string;
  rationale: string;
  created_at: string;
}

interface SpcGaugeRrStudy {
  id: string;
  chart_id: string;
  chart_code?: string | null;
  study_code: string;
  asset_id: string | null;
  instrument_name: string;
  measurement_method: string;
  part_count: number;
  operator_count: number;
  measurement_count: number;
  percent_study_variation: number | null;
  percent_tolerance: number | null;
  repeatability_std_dev: number | null;
  reproducibility_std_dev: number | null;
  total_std_dev: number | null;
  part_to_part_std_dev: number | null;
  ndc: number | null;
  verdict: string;
  rationale: string;
  created_at: string;
}

interface SpcChartHealth {
  chart_id: string;
  chart_code: string;
  title: string;
  chart_type: string;
  process_name: string;
  sku: string;
  status: string;
  observation_count: number;
  open_violations: number;
  cpk: number | null;
  verdict: string;
}

interface SpcSummary {
  charts: { total: number; active: number; paused: number; draft: number };
  violations: {
    total: number;
    open: number;
    critical: number;
    high: number;
    closed: number;
    dismissed: number;
  };
  capability: {
    studies: number;
    capable: number;
    marginal: number;
    incapable: number;
    average_cpk: number | null;
  };
  gauge: {
    studies: number;
    acceptable: number;
    marginal: number;
    unacceptable: number;
  };
  chart_health: SpcChartHealth[];
}

interface SpcLimits {
  centerLine: number;
  ucl: number;
  lcl: number;
  sigma: number;
  sampleSize: number;
}

interface SpcAnalysis {
  chart: SpcChart;
  rows: unknown[][];
  limits: SpcLimits | null;
}

function formatNumber(value: unknown, digits = 3): string {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '—';
  return numeric.toFixed(digits);
}

function formatDateTime(value: string | number | Date | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function parseNumberList(raw: string): number[] {
  return raw
    .split(/[\s,;]+/)
    .map((token) => token.trim())
    .filter(Boolean)
    .map((token) => Number(token));
}

function chartLabel(chart: SpcChart): string {
  if (!chart) return '—';
  return `${chart.chart_code} · ${chart.title}`;
}

export default function SpcPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<SpcSummary | null>(null);
  const [charts, setCharts] = useState<SpcChart[]>([]);
  const [violations, setViolations] = useState<SpcViolation[]>([]);
  const [studies, setStudies] = useState<SpcCapabilityStudy[]>([]);
  const [gauges, setGauges] = useState<SpcGaugeRrStudy[]>([]);
  const [selectedChartId, setSelectedChartId] = useState<string>('');
  const [observations, setObservations] = useState<SpcObservation[]>([]);
  const [analysis, setAnalysis] = useState<SpcAnalysis | null>(null);
  const [search, setSearch] = useState('');
  const [violationStatus, setViolationStatus] = useState('');
  const [violationSeverity, setViolationSeverity] = useState('');
  const [busy, setBusy] = useState(false);

  const [chartModal, setChartModal] = useState(false);
  const [observationModal, setObservationModal] = useState(false);
  const [violationModal, setViolationModal] = useState(false);
  const [capabilityModal, setCapabilityModal] = useState(false);
  const [gaugeModal, setGaugeModal] = useState(false);
  const [editingViolation, setEditingViolation] = useState<SpcViolation | null>(null);

  const [chartForm, setChartForm] = useState({
    chart_code: '',
    title: '',
    chart_type: 'i_mr',
    process_name: '',
    sku: '',
    characteristic: '',
    unit: 'mm',
    subgroup_size: '1',
    status: 'active',
    lower_spec_limit: '',
    upper_spec_limit: '',
    target_value: '',
    enabled_rules: DEFAULT_RULES as string[],
    notes: '',
  });

  const [observationForm, setObservationForm] = useState({
    values: '',
    units_inspected: '',
    lot_number: '',
    operator_name: '',
    source: 'manual',
    notes: '',
  });

  const [violationForm, setViolationForm] = useState({
    status: 'investigating',
    severity: 'medium',
    investigation_notes: '',
    root_cause: '',
    corrective_action: '',
  });

  const [capabilityForm, setCapabilityForm] = useState({
    lower_spec_limit: '',
    upper_spec_limit: '',
    target_value: '',
    notes: '',
  });

  const [gaugeForm, setGaugeForm] = useState({
    parts: 'P1, P2, P3',
    operators: 'Op A, Op B, Op C',
    measurements: '',
    instrument_name: '',
    measurement_method: '',
    asset_id: '',
    lower_spec_limit: '',
    upper_spec_limit: '',
    notes: '',
  });

  const selectedChart = useMemo(
    () => charts.find((chart) => chart.id === selectedChartId) || null,
    [charts, selectedChartId],
  );

  const loadObservations = useCallback(async (chartId: string) => {
    if (!chartId) {
      setObservations([]);
      setAnalysis(null);
      return;
    }
    const [obsRes, analysisRes] = await Promise.allSettled([
      apiGet<SpcObservation[]>(`/private/spc/charts/${chartId}/observations`, {
        limit: 500,
      }),
      apiGet<SpcAnalysis>(`/private/spc/charts/${chartId}/export`),
    ]);
    if (obsRes.status === 'fulfilled' && Array.isArray(obsRes.value)) {
      setObservations(obsRes.value);
    }
    if (analysisRes.status === 'fulfilled' && analysisRes.value) {
      setAnalysis(analysisRes.value);
    } else {
      setAnalysis(null);
    }
  }, []);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [sumRes, chartRes, violationRes, studyRes, gaugeRes] =
      await Promise.allSettled([
        apiGet<SpcSummary>('/private/spc/summary'),
        apiGet<SpcChart[]>('/private/spc/charts'),
        apiGet<SpcViolation[]>('/private/spc/violations'),
        apiGet<SpcCapabilityStudy[]>('/private/spc/capability-studies'),
        apiGet<SpcGaugeRrStudy[]>('/private/spc/gauge-studies'),
      ]);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
    if (chartRes.status === 'fulfilled' && Array.isArray(chartRes.value)) {
      const loadedCharts = chartRes.value;
      setCharts(loadedCharts);
      setSelectedChartId((current) => {
        if (current && loadedCharts.some((chart) => chart.id === current)) {
          return current;
        }
        return loadedCharts[0]?.id ?? '';
      });
    }
    if (violationRes.status === 'fulfilled' && Array.isArray(violationRes.value)) {
      setViolations(violationRes.value);
    }
    if (studyRes.status === 'fulfilled' && Array.isArray(studyRes.value)) {
      setStudies(studyRes.value);
    }
    if (gaugeRes.status === 'fulfilled' && Array.isArray(gaugeRes.value)) {
      setGauges(gaugeRes.value);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    void loadObservations(selectedChartId);
  }, [selectedChartId, loadObservations]);

  const filteredCharts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return charts;
    return charts.filter((chart) =>
      [chart.chart_code, chart.title, chart.process_name, chart.sku, chart.characteristic]
        .filter(Boolean)
        .some((value: string) => value.toLowerCase().includes(term)),
    );
  }, [charts, search]);

  const filteredViolations = useMemo(() => {
    const term = search.trim().toLowerCase();
    return violations.filter((violation) => {
      if (violationStatus && violation.status !== violationStatus) return false;
      if (violationSeverity && violation.severity !== violationSeverity) return false;
      if (!term) return true;
      return [violation.description, violation.rule, violation.chart_code]
        .filter((value): value is string => Boolean(value))
        .some((value) => value.toLowerCase().includes(term));
    });
  }, [violations, violationStatus, violationSeverity, search]);

  const chartObservations = useMemo(() => {
    const rows = observations.map((observation) => ({
      sequence: observation.sequence,
      value: Number(observation.value),
      observed_at: observation.observed_at,
    }));
    return rows;
  }, [observations]);

  const createChart = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await apiPost<SpcChart>('/private/spc/charts', {
        chart_code: chartForm.chart_code.trim() || undefined,
        title: chartForm.title.trim(),
        chart_type: chartForm.chart_type,
        process_name: chartForm.process_name.trim() || undefined,
        sku: chartForm.sku.trim() || undefined,
        characteristic: chartForm.characteristic.trim() || undefined,
        unit: chartForm.unit.trim() || undefined,
        subgroup_size: Number(chartForm.subgroup_size || 1),
        status: chartForm.status,
        lower_spec_limit:
          chartForm.lower_spec_limit === ''
            ? undefined
            : Number(chartForm.lower_spec_limit),
        upper_spec_limit:
          chartForm.upper_spec_limit === ''
            ? undefined
            : Number(chartForm.upper_spec_limit),
        target_value:
          chartForm.target_value === '' ? undefined : Number(chartForm.target_value),
        enabled_rules: chartForm.enabled_rules,
        notes: chartForm.notes.trim() || undefined,
      });
      toast.success(`Control chart ${created.chart_code} created`);
      setChartModal(false);
      setChartForm({
        chart_code: '',
        title: '',
        chart_type: 'i_mr',
        process_name: '',
        sku: '',
        characteristic: '',
        unit: 'mm',
        subgroup_size: '1',
        status: 'active',
        lower_spec_limit: '',
        upper_spec_limit: '',
        target_value: '',
        enabled_rules: DEFAULT_RULES as string[],
        notes: '',
      });
      await fetchAll();
      setSelectedChartId(created.id);
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to create control chart'));
    } finally {
      setBusy(false);
    }
  };

  const recordObservations = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedChart) return;
    const values = parseNumberList(observationForm.values);
    if (!values.length) {
      toast.error('Enter at least one measurement');
      return;
    }
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        values,
        lot_number: observationForm.lot_number.trim() || undefined,
        operator_name: observationForm.operator_name.trim() || undefined,
        source: observationForm.source,
        notes: observationForm.notes.trim() || undefined,
      };
      if (UNITS_REQUIRED_CHART_TYPES.includes(selectedChart.chart_type)) {
        const units = parseNumberList(observationForm.units_inspected);
        if (units.length !== values.length) {
          toast.error('Units inspected must have one entry per measurement');
          setBusy(false);
          return;
        }
        payload.units_inspected = units;
      }
      const result = await apiPost<{ observations: SpcObservation[] }>(
        `/private/spc/charts/${selectedChart.id}/observations`,
        payload,
      );
      toast.success(
        `${result.observations.length} observation(s) recorded on ${selectedChart.chart_code}`,
      );
      setObservationModal(false);
      setObservationForm({
        values: '',
        units_inspected: '',
        lot_number: '',
        operator_name: '',
        source: 'manual',
        notes: '',
      });
      await loadObservations(selectedChart.id);
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to record observations'));
    } finally {
      setBusy(false);
    }
  };

  const analyzeChart = async () => {
    if (!selectedChart) return;
    setBusy(true);
    try {
      const result = await apiPost<{ violations: SpcViolation[] }>(
        `/private/spc/charts/${selectedChart.id}/analyze`,
        {},
      );
      const found = result.violations?.length ?? 0;
      toast.success(
        found
          ? `Analysis complete — ${found} violation(s) recorded`
          : 'Analysis complete — process is in control',
      );
      await fetchAll();
      await loadObservations(selectedChart.id);
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Analysis failed'));
    } finally {
      setBusy(false);
    }
  };

  const openViolationEditor = (violation: SpcViolation) => {
    const allowed = VIOLATION_TRANSITIONS[violation.status] || [];
    setEditingViolation(violation);
    setViolationForm({
      status: allowed[0] || violation.status,
      severity: violation.severity || 'medium',
      investigation_notes: violation.investigation_notes || '',
      root_cause: violation.root_cause || '',
      corrective_action: violation.corrective_action || '',
    });
    setViolationModal(true);
  };

  const saveViolation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingViolation) return;
    setBusy(true);
    try {
      await apiPatch(`/private/spc/violations/${editingViolation.id}`, {
        status: violationForm.status,
        severity: violationForm.severity,
        investigation_notes: violationForm.investigation_notes.trim() || undefined,
        root_cause: violationForm.root_cause.trim() || undefined,
        corrective_action: violationForm.corrective_action.trim() || undefined,
        version: editingViolation.version,
      });
      toast.success('Violation updated');
      setViolationModal(false);
      setEditingViolation(null);
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to update violation'));
    } finally {
      setBusy(false);
    }
  };

  const runCapabilityStudy = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedChart) return;
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {};
      if (capabilityForm.lower_spec_limit !== '') {
        payload.lower_spec_limit = Number(capabilityForm.lower_spec_limit);
      }
      if (capabilityForm.upper_spec_limit !== '') {
        payload.upper_spec_limit = Number(capabilityForm.upper_spec_limit);
      }
      if (capabilityForm.target_value !== '') {
        payload.target_value = Number(capabilityForm.target_value);
      }
      if (capabilityForm.notes.trim()) payload.notes = capabilityForm.notes.trim();
      const study = await apiPost<SpcCapabilityStudy>(
        `/private/spc/charts/${selectedChart.id}/capability-study`,
        payload,
      );
      toast.success(
        `Capability study ${study.study_code} completed — ${study.verdict} (Cpk ${formatNumber(study.cpk, 2)})`,
      );
      setCapabilityModal(false);
      setCapabilityForm({
        lower_spec_limit: '',
        upper_spec_limit: '',
        target_value: '',
        notes: '',
      });
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Capability study failed'));
    } finally {
      setBusy(false);
    }
  };

  const runGaugeStudy = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedChart) return;
    const parts = parseNumberList(gaugeForm.parts.replace(/,/g, ' '));
    const operators = parseNumberList(gaugeForm.operators.replace(/,/g, ' '));
    const measurements = parseNumberList(gaugeForm.measurements);
    if (parts.length < 2 || operators.length < 2) {
      toast.error('Gauge R&R needs at least 2 parts and 2 operators');
      return;
    }
    if (measurements.length !== parts.length * operators.length) {
      toast.error(
        `Expected ${parts.length * operators.length} measurements (parts × operators), received ${measurements.length}`,
      );
      return;
    }
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        parts: parts.map((part) => `P${part}`),
        operators: operators.map((operator) => `Op ${operator}`),
        measurements,
        instrument_name: gaugeForm.instrument_name.trim() || undefined,
        measurement_method: gaugeForm.measurement_method.trim() || undefined,
        asset_id: gaugeForm.asset_id.trim() || undefined,
        notes: gaugeForm.notes.trim() || undefined,
      };
      if (gaugeForm.lower_spec_limit !== '') {
        payload.lower_spec_limit = Number(gaugeForm.lower_spec_limit);
      }
      if (gaugeForm.upper_spec_limit !== '') {
        payload.upper_spec_limit = Number(gaugeForm.upper_spec_limit);
      }
      const study = await apiPost<SpcGaugeRrStudy>(
        `/private/spc/charts/${selectedChart.id}/gauge-study`,
        payload,
      );
      toast.success(
        `Gauge R&R ${study.study_code} completed — ${study.verdict} (%SV ${formatNumber(study.percent_study_variation, 1)}%)`,
      );
      setGaugeModal(false);
      setGaugeForm({
        parts: 'P1, P2, P3',
        operators: 'Op A, Op B, Op C',
        measurements: '',
        instrument_name: '',
        measurement_method: '',
        asset_id: '',
        lower_spec_limit: '',
        upper_spec_limit: '',
        notes: '',
      });
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Gauge R&R study failed'));
    } finally {
      setBusy(false);
    }
  };

  const exportViolations = () => {
    exportCsv('spc-violations.csv', [
      [
        'Rule',
        'Severity',
        'Status',
        'Chart',
        'Points',
        'Trigger value',
        'Description',
        'Owner',
        'NCR',
        'Created',
      ],
      ...filteredViolations.map((violation) => [
        violation.rule,
        violation.severity,
        violation.status,
        violation.chart_code || '',
        `${violation.start_index + 1}-${violation.end_index + 1}`,
        violation.trigger_value ?? '',
        violation.description || '',
        violation.owner_name || '',
        violation.ncr_id || '',
        violation.created_at || '',
      ]),
    ]);
  };

  const exportStudies = () => {
    exportCsv('spc-capability-studies.csv', [
      [
        'Study',
        'Chart',
        'Sample size',
        'Mean',
        'Std dev',
        'Cp',
        'Cpk',
        'Pp',
        'Ppk',
        'PPM out of spec',
        'Verdict',
        'Run at',
      ],
      ...studies.map((study) => [
        study.study_code,
        study.chart_code || '',
        study.sample_size,
        study.observed_mean ?? '',
        study.observed_std_dev ?? '',
        study.cp ?? '',
        study.cpk ?? '',
        study.pp ?? '',
        study.ppk ?? '',
        study.ppm_out_of_spec ?? '',
        study.verdict,
        study.created_at || '',
      ]),
    ]);
  };

  const exportGauges = () => {
    exportCsv('spc-gauge-rr-studies.csv', [
      [
        'Study',
        'Chart',
        'Parts',
        'Operators',
        '%Study variation',
        '%Tolerance',
        'NDC',
        'Repeatability',
        'Reproducibility',
        'Total sigma',
        'Verdict',
      ],
      ...gauges.map((gauge) => [
        gauge.study_code,
        gauge.chart_code || '',
        gauge.part_count,
        gauge.operator_count,
        gauge.percent_study_variation ?? '',
        gauge.percent_tolerance ?? '',
        gauge.ndc ?? '',
        gauge.repeatability_std_dev ?? '',
        gauge.reproducibility_std_dev ?? '',
        gauge.total_std_dev ?? '',
        gauge.verdict,
      ]),
    ]);
  };

  const tabs: Array<{ id: Tab; label: string; icon: React.ElementType; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'charts', label: `Charts (${charts.length})`, icon: LineChartIcon },
    { id: 'observations', label: 'Observations', icon: ClipboardList },
    { id: 'violations', label: `Violations (${violations.length})`, icon: AlertTriangle },
    { id: 'capability', label: `Capability (${studies.length})`, icon: Gauge },
    { id: 'gauge', label: `Gauge R&R (${gauges.length})`, icon: Ruler },
  ];

  const chartControlLimits = selectedChart
    ? {
        center: selectedChart.center_line,
        ucl: selectedChart.upper_control_limit,
        lcl: selectedChart.lower_control_limit,
      }
    : null;

  const limitsFromExport = analysis?.limits
    ? {
        center: analysis.limits.centerLine,
        ucl: analysis.limits.ucl,
        lcl: analysis.limits.lcl,
      }
    : chartControlLimits;

  const requiresUnits = Boolean(
    selectedChart && UNITS_REQUIRED_CHART_TYPES.includes(selectedChart.chart_type),
  );
  const isAttributeChart = Boolean(
    selectedChart && ATTRIBUTE_CHART_TYPES.includes(selectedChart.chart_type),
  );

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Statistical Process Control</h2>
          <p className="mt-1 text-sm text-text-muted">
            Control charts, Western Electric rule detection, process capability (Cp/Cpk) and
            Gauge R&R — the statistical backbone of ISO 9001 process control.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => void fetchAll()}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            Refresh
          </Button>
          <Button
            variant="outline"
            onClick={exportViolations}
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export Violations
          </Button>
          <Button onClick={() => setChartModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New Control Chart
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Active Charts</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.charts?.active ?? 0}</p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.charts?.total ?? 0} total · {summary.charts?.paused ?? 0} paused
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Open Violations</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">
              {summary.violations?.open ?? 0}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.violations?.critical ?? 0} critical · {summary.violations?.high ?? 0} high
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Average Cpk</p>
            <p className="mt-1 text-2xl font-bold text-text">
              {summary.capability?.average_cpk !== null &&
              summary.capability?.average_cpk !== undefined
                ? formatNumber(summary.capability.average_cpk, 2)
                : '—'}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.capability?.capable ?? 0} capable · {summary.capability?.incapable ?? 0}{' '}
              incapable
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Gauge Acceptance</p>
            <p className="mt-1 text-2xl font-bold text-text">
              {summary.gauge?.acceptable ?? 0}/{summary.gauge?.studies ?? 0}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.gauge?.unacceptable ?? 0} unacceptable measurement systems
            </p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              onClick={() => setTab(entry.id)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === entry.id
                  ? 'bg-primary-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <entry.icon className="h-4 w-4" />
              {entry.label}
            </button>
          ))}
        </div>
        <input
          className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
          placeholder="Search charts, processes, violations…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((index) => (
            <Card key={index}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : tab === 'overview' ? (
        summary?.chart_health?.length ? (
          <div className="space-y-4">
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Chart</th>
                    <th className="px-4 py-3">Process</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Observations</th>
                    <th className="px-4 py-3 text-right">Open Violations</th>
                    <th className="px-4 py-3 text-right">Cpk</th>
                    <th className="px-4 py-3">Capability</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.chart_health.map((row) => (
                    <tr
                      key={row.chart_id}
                      className="cursor-pointer border-b border-border last:border-0 hover:bg-surface-muted"
                      onClick={() => {
                        setSelectedChartId(row.chart_id);
                        setTab('charts');
                      }}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold">{row.chart_code}</p>
                        <p className="text-xs text-text-muted">{row.title}</p>
                      </td>
                      <td className="px-4 py-3 text-text-muted">
                        {row.process_name || '—'}
                        {row.sku ? ` · ${row.sku}` : ''}
                      </td>
                      <td className="px-4 py-3 uppercase text-text-muted">{row.chart_type}</td>
                      <td className="px-4 py-3 text-right">{row.observation_count}</td>
                      <td className="px-4 py-3 text-right">
                        <span className={row.open_violations > 0 ? 'font-semibold text-amber-600' : ''}>
                          {row.open_violations}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {formatNumber(row.cpk, 2)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={VERDICT_VARIANT[row.verdict] || 'default'}>
                          {row.verdict}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        ) : (
          <EmptyState
            icon={<LineChartIcon className="h-8 w-8 text-text-light" />}
            title="No control charts yet"
            description="Create a control chart to start collecting measurements, computing control limits and detecting special causes."
            action={{
              label: 'New Control Chart',
              onClick: () => setChartModal(true),
            }}
          />
        )
      ) : tab === 'charts' ? (
        charts.length === 0 ? (
          <EmptyState
            icon={<LineChartIcon className="h-8 w-8 text-text-light" />}
            title="No control charts configured"
            description="A control chart links a process characteristic to its specification limits so variation can be judged against customer requirements."
            action={{
              label: 'New Control Chart',
              onClick: () => setChartModal(true),
            }}
          />
        ) : (
          <div className="space-y-4">
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Chart</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Spec Limits</th>
                    <th className="px-4 py-3">Control Limits</th>
                    <th className="px-4 py-3 text-right">Points</th>
                    <th className="px-4 py-3 text-right">Violations</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Last Analysed</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCharts.map((chart) => (
                    <tr
                      key={chart.id}
                      className={`cursor-pointer border-b border-border last:border-0 hover:bg-surface-muted ${
                        chart.id === selectedChartId ? 'bg-primary-50/40' : ''
                      }`}
                      onClick={() => setSelectedChartId(chart.id)}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold">{chart.chart_code}</p>
                        <p className="text-xs text-text-muted">
                          {chart.title}
                          {chart.process_name ? ` · ${chart.process_name}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 uppercase text-text-muted">{chart.chart_type}</td>
                      <td className="px-4 py-3 text-text-muted">
                        {formatNumber(chart.lower_spec_limit)} /{' '}
                        {formatNumber(chart.upper_spec_limit)}
                        {chart.unit ? ` ${chart.unit}` : ''}
                      </td>
                      <td className="px-4 py-3 text-text-muted">
                        {formatNumber(chart.lower_control_limit)} /{' '}
                        {formatNumber(chart.upper_control_limit)}
                      </td>
                      <td className="px-4 py-3 text-right">{chart.observation_count}</td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={
                            chart.violation_count > 0 ? 'font-semibold text-amber-600' : ''
                          }
                        >
                          {chart.violation_count}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            chart.status === 'active'
                              ? 'success'
                              : chart.status === 'paused'
                                ? 'warning'
                                : 'default'
                          }
                        >
                          {chart.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-text-muted">
                        {formatDateTime(chart.last_analyzed_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            {selectedChart && (
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-text">
                      {selectedChart.chart_code} · {selectedChart.title}
                    </h3>
                    <p className="mt-1 text-xs text-text-muted">
                      {selectedChart.process_name || 'Unnamed process'}
                      {selectedChart.sku ? ` · ${selectedChart.sku}` : ''}
                      {selectedChart.characteristic ? ` · ${selectedChart.characteristic}` : ''}
                      {selectedChart.unit ? ` · ${selectedChart.unit}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-text-muted">
                      Specification: LSL {formatNumber(selectedChart.lower_spec_limit)} · USL{' '}
                      {formatNumber(selectedChart.upper_spec_limit)} · Target{' '}
                      {formatNumber(selectedChart.target_value)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setObservationModal(true)}
                      leftIcon={<Plus className="h-4 w-4" />}
                    >
                      Record Observations
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCapabilityModal(true)}
                      leftIcon={<Gauge className="h-4 w-4" />}
                    >
                      Capability Study
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setGaugeModal(true)}
                      leftIcon={<Ruler className="h-4 w-4" />}
                    >
                      Gauge R&R
                    </Button>
                    <Button
                      size="sm"
                      onClick={analyzeChart}
                      isLoading={busy}
                      leftIcon={<Activity className="h-4 w-4" />}
                    >
                      Analyse Chart
                    </Button>
                  </div>
                </div>

                {chartObservations.length > 0 ? (
                  <div className="mt-5 h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartObservations} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="sequence" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} width={52} />
                        <Tooltip
                          formatter={(value, name) => [
                            typeof value === 'number' ? value.toFixed(4) : value,
                            name,
                          ]}
                          labelFormatter={(label) => `Subgroup ${label}`}
                        />
                        {limitsFromExport?.ucl !== null &&
                          limitsFromExport?.ucl !== undefined && (
                            <ReferenceLine
                              y={Number(limitsFromExport.ucl)}
                              stroke="#dc2626"
                              strokeDasharray="6 3"
                              label={{ value: 'UCL', position: 'right', fontSize: 11 }}
                            />
                          )}
                        {limitsFromExport?.center !== null &&
                          limitsFromExport?.center !== undefined && (
                            <ReferenceLine
                              y={Number(limitsFromExport.center)}
                              stroke="#0f172a"
                              label={{ value: 'CL', position: 'right', fontSize: 11 }}
                            />
                          )}
                        {limitsFromExport?.lcl !== null &&
                          limitsFromExport?.lcl !== undefined && (
                            <ReferenceLine
                              y={Number(limitsFromExport.lcl)}
                              stroke="#dc2626"
                              strokeDasharray="6 3"
                              label={{ value: 'LCL', position: 'right', fontSize: 11 }}
                            />
                          )}
                        <Line
                          type="monotone"
                          dataKey="value"
                          stroke="#2563eb"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          isAnimationActive={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="mt-5 rounded-lg border border-dashed border-border bg-surface-muted/40 p-6 text-center text-sm text-text-muted">
                    No observations recorded for this chart yet.
                  </p>
                )}
              </Card>
            )}
          </div>
        )
      ) : tab === 'observations' ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
            <div className="min-w-[260px] flex-1">
              <Select
                label="Control chart"
                value={selectedChartId}
                onChange={(event) => setSelectedChartId(event.target.value)}
                options={charts.map((chart) => ({ value: chart.id, label: chartLabel(chart) }))}
                placeholder="Select a chart"
              />
            </div>
            <Button
              onClick={() => setObservationModal(true)}
              disabled={!selectedChart}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Record Observations
            </Button>
          </Card>

          {!selectedChart ? (
            <EmptyState
              icon={<ClipboardList className="h-8 w-8 text-text-light" />}
              title="Select a control chart"
              description="Observations are recorded against a specific control chart so that subgroups stay atomic."
            />
          ) : observations.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="h-8 w-8 text-text-light" />}
              title="No observations recorded"
              description="Record individual readings or a full subgroup. Subgroups are the atomic unit of SPC data."
              action={{
                label: 'Record Observations',
                onClick: () => setObservationModal(true),
              }}
            />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3 text-right">#</th>
                    <th className="px-4 py-3">Value</th>
                    <th className="px-4 py-3 text-right">Units</th>
                    <th className="px-4 py-3">Lot</th>
                    <th className="px-4 py-3">Operator</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Recorded</th>
                  </tr>
                </thead>
                <tbody>
                  {observations.map((observation) => (
                    <tr key={observation.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 text-right font-mono text-text-muted">
                        {observation.sequence}
                      </td>
                      <td className="px-4 py-3 font-semibold">{observation.value}</td>
                      <td className="px-4 py-3 text-right text-text-muted">
                        {observation.units_inspected ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-text-muted">{observation.lot_number || '—'}</td>
                      <td className="px-4 py-3 text-text-muted">
                        {observation.operator_name || '—'}
                      </td>
                      <td className="px-4 py-3 text-text-muted">{observation.source || 'manual'}</td>
                      <td className="px-4 py-3 text-text-muted">
                        {formatDateTime(observation.observed_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : tab === 'violations' ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end gap-3 p-4">
            <div className="min-w-[200px]">
              <Select
                label="Status"
                value={violationStatus}
                onChange={(event) => setViolationStatus(event.target.value)}
                options={VIOLATION_STATUS_OPTIONS}
                placeholder="All statuses"
              />
            </div>
            <div className="min-w-[200px]">
              <Select
                label="Severity"
                value={violationSeverity}
                onChange={(event) => setViolationSeverity(event.target.value)}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                  { value: 'critical', label: 'Critical' },
                ]}
                placeholder="All severities"
              />
            </div>
            <Button
              variant="outline"
              onClick={exportViolations}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Export CSV
            </Button>
          </Card>

          {filteredViolations.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="h-8 w-8 text-text-light" />}
              title="No violations recorded"
              description="Western Electric rule violations appear here once a chart is analysed. Rule 1 and rule 5 findings automatically open a non-conformance report."
            />
          ) : (
            <div className="space-y-3">
              {filteredViolations.map((violation) => (
                <Card key={violation.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={SEVERITY_VARIANT[violation.severity] || 'default'}>
                          {violation.severity}
                        </Badge>
                        <Badge variant={violation.status === 'open' ? 'warning' : 'default'}>
                          {violation.status}
                        </Badge>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase text-slate-600">
                          {violation.rule}
                        </span>
                        {violation.chart_code && (
                          <span className="text-xs font-semibold text-primary-700">
                            {violation.chart_code}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-text">{violation.description}</p>
                      <p className="mt-1 text-xs text-text-muted">
                        Points {violation.start_index + 1}–{violation.end_index + 1} · Trigger{' '}
                        {formatNumber(violation.trigger_value)} · Owner{' '}
                        {violation.owner_name || 'Unassigned'} · {formatDateTime(violation.created_at)}
                      </p>
                      {violation.ncr_id && (
                        <p className="mt-1 text-xs text-danger-600">
                          Non-conformance report linked
                        </p>
                      )}
                      {violation.root_cause && (
                        <p className="mt-2 text-xs">
                          <strong>Root cause:</strong> {violation.root_cause}
                        </p>
                      )}
                      {violation.corrective_action && (
                        <p className="mt-1 text-xs">
                          <strong>Corrective action:</strong> {violation.corrective_action}
                        </p>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openViolationEditor(violation)}
                      disabled={
                        !VIOLATION_TRANSITIONS[violation.status] ||
                        VIOLATION_TRANSITIONS[violation.status].length === 0
                      }
                    >
                      Investigate
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'capability' ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
            <div className="min-w-[260px] flex-1">
              <Select
                label="Control chart"
                value={selectedChartId}
                onChange={(event) => setSelectedChartId(event.target.value)}
                options={charts.map((chart) => ({ value: chart.id, label: chartLabel(chart) }))}
                placeholder="Select a chart"
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={exportStudies}
                leftIcon={<Download className="h-4 w-4" />}
              >
                Export CSV
              </Button>
              <Button
                onClick={() => setCapabilityModal(true)}
                disabled={!selectedChart}
                leftIcon={<Gauge className="h-4 w-4" />}
              >
                Run Capability Study
              </Button>
            </div>
          </Card>

          {studies.length === 0 ? (
            <EmptyState
              icon={<Gauge className="h-8 w-8 text-text-light" />}
              title="No capability studies yet"
              description="A capability study compares the process spread to the specification window and reports Cp, Cpk, Pp, Ppk and estimated PPM out of specification."
              action={{
                label: 'Run Capability Study',
                onClick: () => setCapabilityModal(true),
              }}
            />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Study</th>
                    <th className="px-4 py-3">Chart</th>
                    <th className="px-4 py-3 text-right">Sample</th>
                    <th className="px-4 py-3 text-right">Mean</th>
                    <th className="px-4 py-3 text-right">Std Dev</th>
                    <th className="px-4 py-3 text-right">Cp</th>
                    <th className="px-4 py-3 text-right">Cpk</th>
                    <th className="px-4 py-3 text-right">Ppk</th>
                    <th className="px-4 py-3 text-right">PPM Out</th>
                    <th className="px-4 py-3">Verdict</th>
                    <th className="px-4 py-3">Run At</th>
                  </tr>
                </thead>
                <tbody>
                  {studies.map((study) => (
                    <tr key={study.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-semibold">{study.study_code}</td>
                      <td className="px-4 py-3 text-text-muted">{study.chart_code || '—'}</td>
                      <td className="px-4 py-3 text-right">{study.sample_size}</td>
                      <td className="px-4 py-3 text-right">{formatNumber(study.observed_mean)}</td>
                      <td className="px-4 py-3 text-right">
                        {formatNumber(study.observed_std_dev)}
                      </td>
                      <td className="px-4 py-3 text-right">{formatNumber(study.cp, 2)}</td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {formatNumber(study.cpk, 2)}
                      </td>
                      <td className="px-4 py-3 text-right">{formatNumber(study.ppk, 2)}</td>
                      <td className="px-4 py-3 text-right">
                        {study.ppm_out_of_spec === null ||
                        study.ppm_out_of_spec === undefined
                          ? '—'
                          : Number(study.ppm_out_of_spec).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={VERDICT_VARIANT[study.verdict] || 'default'}>
                          {study.verdict}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-text-muted">
                        {formatDateTime(study.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
            <div className="min-w-[260px] flex-1">
              <Select
                label="Control chart"
                value={selectedChartId}
                onChange={(event) => setSelectedChartId(event.target.value)}
                options={charts.map((chart) => ({ value: chart.id, label: chartLabel(chart) }))}
                placeholder="Select a chart"
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={exportGauges}
                leftIcon={<Download className="h-4 w-4" />}
              >
                Export CSV
              </Button>
              <Button
                onClick={() => setGaugeModal(true)}
                disabled={!selectedChart}
                leftIcon={<Ruler className="h-4 w-4" />}
              >
                Run Gauge R&R
              </Button>
            </div>
          </Card>

          {gauges.length === 0 ? (
            <EmptyState
              icon={<Ruler className="h-8 w-8 text-text-light" />}
              title="No Gauge R&R studies yet"
              description="A Gauge R&R study quantifies measurement-system variation (repeatability and reproducibility) as a percentage of study variation and of tolerance."
              action={{
                label: 'Run Gauge R&R',
                onClick: () => setGaugeModal(true),
              }}
            />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Study</th>
                    <th className="px-4 py-3">Chart</th>
                    <th className="px-4 py-3 text-right">Parts</th>
                    <th className="px-4 py-3 text-right">Operators</th>
                    <th className="px-4 py-3 text-right">%Study Var</th>
                    <th className="px-4 py-3 text-right">%Tolerance</th>
                    <th className="px-4 py-3 text-right">NDC</th>
                    <th className="px-4 py-3 text-right">Total σ</th>
                    <th className="px-4 py-3">Verdict</th>
                    <th className="px-4 py-3">Run At</th>
                  </tr>
                </thead>
                <tbody>
                  {gauges.map((gauge) => (
                    <tr key={gauge.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-semibold">{gauge.study_code}</td>
                      <td className="px-4 py-3 text-text-muted">{gauge.chart_code || '—'}</td>
                      <td className="px-4 py-3 text-right">{gauge.part_count}</td>
                      <td className="px-4 py-3 text-right">{gauge.operator_count}</td>
                      <td className="px-4 py-3 text-right">
                        {gauge.percent_study_variation === null ||
                        gauge.percent_study_variation === undefined
                          ? '—'
                          : `${formatNumber(gauge.percent_study_variation, 1)}%`}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {gauge.percent_tolerance === null ||
                        gauge.percent_tolerance === undefined
                          ? '—'
                          : `${formatNumber(gauge.percent_tolerance, 1)}%`}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">{gauge.ndc ?? '—'}</td>
                      <td className="px-4 py-3 text-right">
                        {formatNumber(gauge.total_std_dev)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={VERDICT_VARIANT[gauge.verdict] || 'default'}>
                          {gauge.verdict}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-text-muted">
                        {formatDateTime(gauge.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {/* Create control chart */}
      <Modal
        isOpen={chartModal}
        onClose={() => setChartModal(false)}
        title="New Control Chart"
        size="lg"
      >
        <form onSubmit={createChart} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Chart code"
              value={chartForm.chart_code}
              onChange={(event) =>
                setChartForm({ ...chartForm, chart_code: event.target.value })
              }
              helperText="Left blank, a unique SPC- code is generated."
            />
            <Input
              label="Title"
              required
              value={chartForm.title}
              onChange={(event) => setChartForm({ ...chartForm, title: event.target.value })}
            />
            <Select
              label="Chart type"
              required
              value={chartForm.chart_type}
              onChange={(event) =>
                setChartForm({
                  ...chartForm,
                  chart_type: event.target.value,
                  subgroup_size:
                    event.target.value === 'i_mr' ? '1' : chartForm.subgroup_size || '5',
                })
              }
              options={CHART_TYPES}
            />
            <Input
              label="Process name"
              value={chartForm.process_name}
              onChange={(event) =>
                setChartForm({ ...chartForm, process_name: event.target.value })
              }
            />
            <Input
              label="SKU / Part"
              value={chartForm.sku}
              onChange={(event) => setChartForm({ ...chartForm, sku: event.target.value })}
            />
            <Input
              label="Characteristic"
              value={chartForm.characteristic}
              onChange={(event) =>
                setChartForm({ ...chartForm, characteristic: event.target.value })
              }
            />
            <Input
              label="Unit"
              value={chartForm.unit}
              onChange={(event) => setChartForm({ ...chartForm, unit: event.target.value })}
            />
            <Input
              label="Subgroup size"
              type="number"
              min={1}
              max={25}
              value={chartForm.subgroup_size}
              onChange={(event) =>
                setChartForm({ ...chartForm, subgroup_size: event.target.value })
              }
              helperText="Fixed at 1 for I-MR and attribute charts."
            />
            <Select
              label="Status"
              value={chartForm.status}
              onChange={(event) => setChartForm({ ...chartForm, status: event.target.value })}
              options={CHART_STATUS_OPTIONS}
            />
            <Input
              label="Lower spec limit (LSL)"
              type="number"
              step="any"
              value={chartForm.lower_spec_limit}
              onChange={(event) =>
                setChartForm({ ...chartForm, lower_spec_limit: event.target.value })
              }
            />
            <Input
              label="Upper spec limit (USL)"
              type="number"
              step="any"
              value={chartForm.upper_spec_limit}
              onChange={(event) =>
                setChartForm({ ...chartForm, upper_spec_limit: event.target.value })
              }
            />
            <Input
              label="Target value"
              type="number"
              step="any"
              value={chartForm.target_value}
              onChange={(event) =>
                setChartForm({ ...chartForm, target_value: event.target.value })
              }
            />
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-text">Western Electric rules</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {RULE_OPTIONS.map((rule) => {
                const checked = chartForm.enabled_rules.includes(rule.value);
                return (
                  <label
                    key={rule.value}
                    className="flex items-start gap-2 rounded-lg border border-border px-3 py-2 text-xs text-text"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={checked}
                      onChange={(event) =>
                        setChartForm({
                          ...chartForm,
                          enabled_rules: event.target.checked
                            ? [...chartForm.enabled_rules, rule.value]
                            : chartForm.enabled_rules.filter((value) => value !== rule.value),
                        })
                      }
                    />
                    <span>{rule.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <Textarea
            label="Notes"
            value={chartForm.notes}
            onChange={(event) => setChartForm({ ...chartForm, notes: event.target.value })}
          />

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setChartModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy}>
              Create Chart
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record observations */}
      <Modal
        isOpen={observationModal}
        onClose={() => setObservationModal(false)}
        title={selectedChart ? `Record Observations — ${selectedChart.chart_code}` : 'Record Observations'}
        size="lg"
      >
        <form onSubmit={recordObservations} className="space-y-4">
          {isAttributeChart && (
            <p className="rounded-lg border border-primary-200 bg-primary-50 p-3 text-xs text-primary-800">
              {selectedChart?.chart_type.toUpperCase()} charts record defect counts. For u and p
              charts you must also supply the number of units inspected for each count.
            </p>
          )}
          <Textarea
            label="Measurements"
            required
            helperText={
              isAttributeChart
                ? 'Defect counts, separated by commas or spaces.'
                : 'Values separated by commas or spaces — one subgroup per line for xbar charts.'
            }
            value={observationForm.values}
            onChange={(event) =>
              setObservationForm({ ...observationForm, values: event.target.value })
            }
          />
          {requiresUnits && (
            <Textarea
              label="Units inspected"
              required
              helperText="One entry per measurement, in the same order."
              value={observationForm.units_inspected}
              onChange={(event) =>
                setObservationForm({ ...observationForm, units_inspected: event.target.value })
              }
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Lot / batch"
              value={observationForm.lot_number}
              onChange={(event) =>
                setObservationForm({ ...observationForm, lot_number: event.target.value })
              }
            />
            <Input
              label="Operator"
              value={observationForm.operator_name}
              onChange={(event) =>
                setObservationForm({ ...observationForm, operator_name: event.target.value })
              }
            />
            <Select
              label="Source"
              value={observationForm.source}
              onChange={(event) =>
                setObservationForm({ ...observationForm, source: event.target.value })
              }
              options={[
                { value: 'manual', label: 'Manual entry' },
                { value: 'inspection', label: 'Quality inspection' },
                { value: 'sensor', label: 'Sensor / IoT' },
                { value: 'import', label: 'Bulk import' },
                { value: 'api', label: 'API' },
              ]}
            />
          </div>
          <Textarea
            label="Notes"
            value={observationForm.notes}
            onChange={(event) =>
              setObservationForm({ ...observationForm, notes: event.target.value })
            }
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setObservationModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy}>
              Save Observations
            </Button>
          </div>
        </form>
      </Modal>

      {/* Violation investigation */}
      <Modal
        isOpen={violationModal}
        onClose={() => setViolationModal(false)}
        title="Investigate Violation"
        size="lg"
      >
        <form onSubmit={saveViolation} className="space-y-4">
          {editingViolation && (
            <p className="rounded-lg bg-surface-muted p-3 text-xs text-text-muted">
              {editingViolation.rule} · {editingViolation.description}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Status"
              value={violationForm.status}
              onChange={(event) =>
                setViolationForm({ ...violationForm, status: event.target.value })
              }
              options={(
                editingViolation ? VIOLATION_TRANSITIONS[editingViolation.status] || [] : []
              ).map((status) => ({
                value: status,
                label: VIOLATION_STATUS_OPTIONS.find((option) => option.value === status)?.label || status,
              }))}
            />
            <Select
              label="Severity"
              value={violationForm.severity}
              onChange={(event) =>
                setViolationForm({ ...violationForm, severity: event.target.value })
              }
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'critical', label: 'Critical' },
              ]}
            />
          </div>
          <Textarea
            label="Investigation notes"
            helperText="Required to close or dismiss a violation."
            value={violationForm.investigation_notes}
            onChange={(event) =>
              setViolationForm({ ...violationForm, investigation_notes: event.target.value })
            }
          />
          <Textarea
            label="Root cause"
            value={violationForm.root_cause}
            onChange={(event) =>
              setViolationForm({ ...violationForm, root_cause: event.target.value })
            }
          />
          <Textarea
            label="Corrective action"
            value={violationForm.corrective_action}
            onChange={(event) =>
              setViolationForm({ ...violationForm, corrective_action: event.target.value })
            }
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setViolationModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy}>
              Save Investigation
            </Button>
          </div>
        </form>
      </Modal>

      {/* Capability study */}
      <Modal
        isOpen={capabilityModal}
        onClose={() => setCapabilityModal(false)}
        title="Run Capability Study"
        size="md"
      >
        <form onSubmit={runCapabilityStudy} className="space-y-4">
          <p className="rounded-lg border border-primary-200 bg-primary-50 p-3 text-xs text-primary-800">
            A capability study needs at least 25 observations on the selected chart. Leave a limit
            blank to use the chart&apos;s own specification.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="LSL"
              type="number"
              step="any"
              placeholder={selectedChart ? String(selectedChart.lower_spec_limit ?? '') : ''}
              value={capabilityForm.lower_spec_limit}
              onChange={(event) =>
                setCapabilityForm({ ...capabilityForm, lower_spec_limit: event.target.value })
              }
            />
            <Input
              label="USL"
              type="number"
              step="any"
              placeholder={selectedChart ? String(selectedChart.upper_spec_limit ?? '') : ''}
              value={capabilityForm.upper_spec_limit}
              onChange={(event) =>
                setCapabilityForm({ ...capabilityForm, upper_spec_limit: event.target.value })
              }
            />
            <Input
              label="Target"
              type="number"
              step="any"
              placeholder={selectedChart ? String(selectedChart.target_value ?? '') : ''}
              value={capabilityForm.target_value}
              onChange={(event) =>
                setCapabilityForm({ ...capabilityForm, target_value: event.target.value })
              }
            />
          </div>
          <Textarea
            label="Notes"
            value={capabilityForm.notes}
            onChange={(event) =>
              setCapabilityForm({ ...capabilityForm, notes: event.target.value })
            }
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCapabilityModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy}>
              Run Study
            </Button>
          </div>
        </form>
      </Modal>

      {/* Gauge R&R */}
      <Modal
        isOpen={gaugeModal}
        onClose={() => setGaugeModal(false)}
        title="Run Gauge R&R Study"
        size="lg"
      >
        <form onSubmit={runGaugeStudy} className="space-y-4">
          <p className="rounded-lg border border-primary-200 bg-primary-50 p-3 text-xs text-primary-800">
            Enter at least 2 parts and 2 operators, then supply one measurement per part for each
            operator (parts × operators values, in part-major order).
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Parts"
              required
              value={gaugeForm.parts}
              onChange={(event) => setGaugeForm({ ...gaugeForm, parts: event.target.value })}
              helperText="Comma separated part identifiers."
            />
            <Input
              label="Operators"
              required
              value={gaugeForm.operators}
              onChange={(event) => setGaugeForm({ ...gaugeForm, operators: event.target.value })}
              helperText="Comma separated operator identifiers."
            />
          </div>
          <Textarea
            label="Measurements"
            required
            helperText="All measurements, separated by commas or spaces."
            value={gaugeForm.measurements}
            onChange={(event) =>
              setGaugeForm({ ...gaugeForm, measurements: event.target.value })
            }
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Instrument name"
              value={gaugeForm.instrument_name}
              onChange={(event) =>
                setGaugeForm({ ...gaugeForm, instrument_name: event.target.value })
              }
            />
            <Input
              label="Measurement method"
              value={gaugeForm.measurement_method}
              onChange={(event) =>
                setGaugeForm({ ...gaugeForm, measurement_method: event.target.value })
              }
            />
            <Input
              label="Asset ID (optional)"
              value={gaugeForm.asset_id}
              onChange={(event) => setGaugeForm({ ...gaugeForm, asset_id: event.target.value })}
              helperText="Link the study to a calibrated instrument."
            />
            <Input
              label="LSL (optional)"
              type="number"
              step="any"
              value={gaugeForm.lower_spec_limit}
              onChange={(event) =>
                setGaugeForm({ ...gaugeForm, lower_spec_limit: event.target.value })
              }
            />
            <Input
              label="USL (optional)"
              type="number"
              step="any"
              value={gaugeForm.upper_spec_limit}
              onChange={(event) =>
                setGaugeForm({ ...gaugeForm, upper_spec_limit: event.target.value })
              }
            />
          </div>
          <Textarea
            label="Notes"
            value={gaugeForm.notes}
            onChange={(event) => setGaugeForm({ ...gaugeForm, notes: event.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setGaugeModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy}>
              Run Study
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
