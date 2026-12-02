'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Gauge,
  Plus,
  Trash2,
  Pencil,
  ArrowRightLeft,
  Search,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  BookOpen,
} from '@/components/icons/lucide-fallback';
import { apiDelete, apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Toaster, toast } from 'sonner';

const DIMENSIONS = [
  'mass',
  'volume',
  'length',
  'count',
  'time',
  'area',
  'energy',
  'pressure',
] as const;

interface CatalogUnit {
  code: string;
  name: string;
  dimension: string;
  factor: number;
  aliases: string[];
}

interface TenantUnit {
  id: string;
  code: string;
  name: string;
  dimension: string;
  factor: number;
  pack_size: number | null;
  pack_base_unit_id: string | null;
  aliases: string[] | null;
  decimals: number;
  status: string;
  is_standard: boolean;
  description: string | null;
  created_at: string;
}

interface ConversionRule {
  id: string;
  from_unit_id: string;
  to_unit_id: string;
  from_unit_code: string | null;
  to_unit_code: string | null;
  factor: number;
  rationale: string | null;
  is_active: boolean;
  created_at: string;
}

interface Normalisation {
  id: string;
  from_unit: string;
  to_unit: string;
  source_quantity: number;
  converted_quantity: number;
  applied_factor: number;
  source: string;
  context_type: string | null;
  created_at: string;
}

interface Summary {
  tenant_units: number;
  standard_units: number;
  conversion_rules: number;
  normalisations_recorded: number;
  dimensions_in_use: Record<string, number>;
}

const emptyUnit = {
  code: '',
  name: '',
  dimension: 'count',
  factor: '1',
  pack_size: '',
  pack_base_unit_id: '',
  aliases: '',
  decimals: '6',
  description: '',
};

const emptyRule = {
  from_unit_id: '',
  to_unit_id: '',
  factor: '',
  rationale: '',
};

function num(value: unknown, digits = 6): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  // Trim trailing zeros so a factor of 1000 does not render as 1000.000000.
  return Number(n.toFixed(digits)).toLocaleString('en-IN', { maximumFractionDigits: digits });
}

function shortDate(value: unknown): string {
  if (!value) return '—';
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function UnitsPage() {
  const [tab, setTab] = useState<'catalogue' | 'units' | 'rules' | 'converter' | 'ledger'>('catalogue');

  const [summary, setSummary] = useState<Summary | null>(null);
  const [catalog, setCatalog] = useState<CatalogUnit[]>([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogDimension, setCatalogDimension] = useState('');
  const [units, setUnits] = useState<TenantUnit[]>([]);
  const [rules, setRules] = useState<ConversionRule[]>([]);
  const [ledger, setLedger] = useState<Normalisation[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // ---- tenant unit editor -------------------------------------------------
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<TenantUnit | null>(null);
  const [unitForm, setUnitForm] = useState({ ...emptyUnit });
  const [unitErrors, setUnitErrors] = useState<Record<string, string>>({});

  // ---- conversion rule editor --------------------------------------------
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({ ...emptyRule });
  const [ruleErrors, setRuleErrors] = useState<Record<string, string>>({});

  // ---- converter ----------------------------------------------------------
  const [converter, setConverter] = useState({
    quantity: '1',
    from_unit: 'kg',
    to_unit: 'g',
  });
  const [conversion, setConversion] = useState<any>(null);
  const [converting, setConverting] = useState(false);
  const [compatibility, setCompatibility] = useState<any>(null);

  // ---- factor suggestion --------------------------------------------------
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestForm, setSuggestForm] = useState({
    from_quantity: '',
    from_unit: '',
    to_quantity: '',
    to_unit: '',
  });
  const [suggestion, setSuggestion] = useState<any>(null);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await apiGet<any>('/private/units/catalog', {
        dimension: catalogDimension || undefined,
        q: catalogSearch || undefined,
      });
      setCatalog(Array.isArray(res?.items) ? res.items : []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not load the unit catalogue'));
    }
  }, [catalogDimension, catalogSearch]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [sum, unitList, ruleList, ledgerList] = await Promise.allSettled([
      apiGet<Summary>('/private/units/summary'),
      apiGet<any>('/private/units/units', { limit: 200 }),
      apiGet<any>('/private/units/conversions', { limit: 200 }),
      apiGet<any>('/private/units/normalisations', { limit: 100 }),
    ]);
    if (sum.status === 'fulfilled') setSummary(sum.value);
    if (unitList.status === 'fulfilled')
      setUnits(Array.isArray(unitList.value?.items) ? unitList.value.items : []);
    if (ruleList.status === 'fulfilled')
      setRules(Array.isArray(ruleList.value?.items) ? ruleList.value.items : []);
    if (ledgerList.status === 'fulfilled')
      setLedger(Array.isArray(ledgerList.value?.items) ? ledgerList.value.items : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const timer = setTimeout(loadCatalog, 250);
    return () => clearTimeout(timer);
  }, [loadCatalog]);

  /** Every unit the tenant may use, standard and tenant-defined alike. */
  const unitOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: { value: string; label: string }[] = [];
    for (const unit of catalog) {
      if (seen.has(unit.code)) continue;
      seen.add(unit.code);
      options.push({ value: unit.code, label: `${unit.code} — ${unit.name}` });
    }
    for (const unit of units) {
      if (seen.has(unit.code)) continue;
      seen.add(unit.code);
      options.push({ value: unit.code, label: `${unit.code} — ${unit.name}` });
    }
    return options;
  }, [catalog, units]);

  // ============================================================
  // Tenant units
  // ============================================================

  function openCreateUnit() {
    setEditingUnit(null);
    setUnitForm({ ...emptyUnit });
    setUnitErrors({});
    setUnitModalOpen(true);
  }

  function openEditUnit(unit: TenantUnit) {
    setEditingUnit(unit);
    setUnitForm({
      code: unit.code,
      name: unit.name,
      dimension: unit.dimension,
      factor: String(unit.factor),
      pack_size: unit.pack_size == null ? '' : String(unit.pack_size),
      pack_base_unit_id: unit.pack_base_unit_id ?? '',
      aliases: (unit.aliases ?? []).join(', '),
      decimals: String(unit.decimals ?? 6),
      description: unit.description ?? '',
    });
    setUnitErrors({});
    setUnitModalOpen(true);
  }

  function validateUnit(): boolean {
    const errors: Record<string, string> = {};
    if (!editingUnit) {
      if (!unitForm.code.trim()) errors.code = 'A short code is required';
      else if (!/^[A-Za-z0-9_.-]+$/.test(unitForm.code.trim()))
        errors.code = 'Only letters, digits, dots, dashes and underscores are allowed';
    }
    if (!unitForm.name.trim()) errors.name = 'A display name is required';
    const factor = Number(unitForm.factor);
    if (!Number.isFinite(factor) || factor <= 0) errors.factor = 'Factor must be greater than zero';
    const packSize = unitForm.pack_size.trim() === '' ? null : Number(unitForm.pack_size);
    if (packSize !== null && (!Number.isFinite(packSize) || packSize <= 0))
      errors.pack_size = 'Pack size must be greater than zero';
    const decimals = Number(unitForm.decimals);
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 6)
      errors.decimals = 'Decimals must be a whole number between 0 and 6';
    setUnitErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function saveUnit() {
    if (!validateUnit()) return;
    setSaving(true);
    try {
      const payload: any = {
        name: unitForm.name.trim(),
        dimension: unitForm.dimension,
        factor: Number(unitForm.factor),
        pack_size: unitForm.pack_size.trim() === '' ? null : Number(unitForm.pack_size),
        pack_base_unit_id: unitForm.pack_base_unit_id.trim() || null,
        aliases: unitForm.aliases
          .split(',')
          .map((alias) => alias.trim())
          .filter(Boolean),
        decimals: Number(unitForm.decimals),
        description: unitForm.description.trim() || null,
      };

      if (editingUnit) {
        await apiPatch(`/private/units/units/${editingUnit.id}`, payload);
        toast.success(`Unit ${editingUnit.code} updated`);
      } else {
        await apiPost('/private/units/units', {
          ...payload,
          code: unitForm.code.trim().toUpperCase(),
        });
        toast.success(`Unit ${unitForm.code.trim().toUpperCase()} created`);
      }
      setUnitModalOpen(false);
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not save the unit'));
    } finally {
      setSaving(false);
    }
  }

  async function deleteUnit(unit: TenantUnit) {
    try {
      await apiDelete(`/private/units/units/${unit.id}`);
      toast.success(`Unit ${unit.code} deleted`);
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not delete the unit'));
    }
  }

  // ============================================================
  // Conversion rules
  // ============================================================

  function openCreateRule() {
    setRuleForm({ ...emptyRule });
    setRuleErrors({});
    setRuleModalOpen(true);
  }

  function validateRule(): boolean {
    const errors: Record<string, string> = {};
    if (!ruleForm.from_unit_id) errors.from_unit_id = 'Pick a source unit';
    if (!ruleForm.to_unit_id) errors.to_unit_id = 'Pick a target unit';
    if (ruleForm.from_unit_id && ruleForm.from_unit_id === ruleForm.to_unit_id)
      errors.to_unit_id = 'Choose two different units';
    const factor = Number(ruleForm.factor);
    if (!Number.isFinite(factor) || factor <= 0) errors.factor = 'Factor must be greater than zero';
    setRuleErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function saveRule() {
    if (!validateRule()) return;
    setSaving(true);
    try {
      await apiPost('/private/units/conversions', {
        from_unit_id: ruleForm.from_unit_id,
        to_unit_id: ruleForm.to_unit_id,
        factor: Number(ruleForm.factor),
        rationale: ruleForm.rationale.trim() || null,
      });
      toast.success('Conversion rule created');
      setRuleModalOpen(false);
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not create the conversion rule'));
    } finally {
      setSaving(false);
    }
  }

  async function deleteRule(rule: ConversionRule) {
    try {
      await apiDelete(`/private/units/conversions/${rule.id}`);
      toast.success('Conversion rule deleted');
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not delete the conversion rule'));
    }
  }

  // ============================================================
  // Converter
  // ============================================================

  useEffect(() => {
    if (!converter.from_unit || !converter.to_unit) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiGet<any>('/private/units/compatibility', {
          from_unit: converter.from_unit,
          to_unit: converter.to_unit,
        });
        if (!cancelled) setCompatibility(res);
      } catch {
        if (!cancelled) setCompatibility(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [converter.from_unit, converter.to_unit]);

  async function runConversion() {
    const quantity = Number(converter.quantity);
    if (!Number.isFinite(quantity)) {
      toast.error('Enter a numeric quantity');
      return;
    }
    setConverting(true);
    try {
      const res = await apiPost<any>('/private/units/convert', {
        quantity,
        from_unit: converter.from_unit,
        to_unit: converter.to_unit,
        context_type: 'manual',
      });
      setConversion(res);
      // Refresh the ledger so the new row is visible straight away.
      try {
        const ledgerRes = await apiGet<any>('/private/units/normalisations', { limit: 100 });
        setLedger(Array.isArray(ledgerRes?.items) ? ledgerRes.items : []);
      } catch {
        /* the ledger refresh is best effort */
      }
    } catch (err: any) {
      setConversion(null);
      toast.error(apiErrorMessage(err, 'Conversion failed'));
    } finally {
      setConverting(false);
    }
  }

  // ============================================================
  // Factor suggestion
  // ============================================================

  async function runSuggestion() {
    setSaving(true);
    try {
      const res = await apiPost<any>('/private/units/suggest', {
        from_quantity: Number(suggestForm.from_quantity),
        from_unit: suggestForm.from_unit.trim(),
        to_quantity: Number(suggestForm.to_quantity),
        to_unit: suggestForm.to_unit.trim(),
      });
      setSuggestion(res);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not infer a factor'));
    } finally {
      setSaving(false);
    }
  }

  // ============================================================
  // Render
  // ============================================================

  const stats = [
    { label: 'Standard units', value: summary?.standard_units ?? '—', hint: 'Platform catalogue' },
    { label: 'Your units', value: summary?.tenant_units ?? '—', hint: 'Tenant-defined' },
    { label: 'Conversion rules', value: summary?.conversion_rules ?? '—', hint: 'Explicit overrides' },
    {
      label: 'Conversions recorded',
      value: summary?.normalisations_recorded ?? '—',
      hint: 'Audit ledger',
    },
  ];

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Gauge className="h-6 w-6 text-slate-700" />
            Units of Measure
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Register the units you trade in, define how they convert, and translate any
            quantity between them. Every conversion is recorded so a historical figure can
            always be reproduced.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            leftIcon={<Sparkles className="h-4 w-4" />}
            onClick={() => {
              setSuggestOpen(true);
              setSuggestion(null);
            }}
          >
            Infer a factor
          </Button>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateUnit}>
            New unit
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {stat.label}
            </p>
            {loading ? (
              <Skeleton variant="text" className="mt-2 h-7 w-16" />
            ) : (
              <p className="mt-1 text-2xl font-bold text-slate-900">{stat.value}</p>
            )}
            <p className="text-xs text-slate-400">{stat.hint}</p>
          </Card>
        ))}
      </div>

      <Tabs
        activeTab={tab}
        onChange={(id) => setTab(id as any)}
        tabs={[
          { id: 'catalogue', label: 'Catalogue' },
          { id: 'units', label: 'My Units', count: units.length || undefined },
          { id: 'rules', label: 'Conversion Rules', count: rules.length || undefined },
          { id: 'converter', label: 'Converter' },
          { id: 'ledger', label: 'Ledger', count: ledger.length || undefined },
        ]}
      />

      {/* ---------------------------------------------------- catalogue */}
      {tab === 'catalogue' && (
        <Card padding={false}>
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Search by code, name or alias"
                className="pl-9"
              />
            </div>
            <Select
              value={catalogDimension}
              onChange={(e) => setCatalogDimension(e.target.value)}
              options={[
                { value: '', label: 'All dimensions' },
                ...DIMENSIONS.map((dimension) => ({ value: dimension, label: dimension })),
              ]}
              className="min-w-[180px]"
            />
          </div>

          {loading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2, 3, 4].map((row) => (
                <Skeleton key={row} variant="table-row" />
              ))}
            </div>
          ) : catalog.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-8 w-8 text-slate-400" />}
              title="No units match"
              description="Clear the filters or search for a different code, name or alias."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Code</th>
                    <th className="px-4 py-3 font-semibold">Name</th>
                    <th className="px-4 py-3 font-semibold">Dimension</th>
                    <th className="px-4 py-3 text-right font-semibold">Factor to base</th>
                    <th className="px-4 py-3 font-semibold">Aliases</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {catalog.map((unit) => (
                    <tr key={unit.code} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-bold uppercase text-slate-900">
                        {unit.code}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{unit.name}</td>
                      <td className="px-4 py-3">
                        <Badge variant="info">{unit.dimension}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                        {num(unit.factor, 10)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {unit.aliases?.length ? unit.aliases.join(', ') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* ---------------------------------------------------- tenant units */}
      {tab === 'units' && (
        <Card padding={false}>
          <div className="flex items-center justify-between border-b border-slate-100 p-4">
            <p className="text-sm text-slate-500">
              Units specific to your business. A tenant unit shadows a standard code of the
              same name, so redefining “box” changes every conversion that uses it.
            </p>
            <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateUnit}>
              New unit
            </Button>
          </div>

          {loading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} variant="table-row" />
              ))}
            </div>
          ) : units.length === 0 ? (
            <EmptyState
              icon={<Gauge className="h-8 w-8 text-slate-400" />}
              title="No units of your own yet"
              description="Register a unit such as BUNDLE or ROLL so quantities from your suppliers can be compared with your catalogue."
              action={
                <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateUnit}>
                  Register your first unit
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Code</th>
                    <th className="px-4 py-3 font-semibold">Name</th>
                    <th className="px-4 py-3 font-semibold">Dimension</th>
                    <th className="px-4 py-3 text-right font-semibold">Factor</th>
                    <th className="px-4 py-3 text-right font-semibold">Pack size</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {units.map((unit) => (
                    <tr key={unit.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-bold uppercase text-slate-900">
                        {unit.code}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {unit.name}
                        {unit.description ? (
                          <span className="block text-xs text-slate-400">{unit.description}</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="info">{unit.dimension}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                        {num(unit.factor, 10)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                        {unit.pack_size == null ? '—' : num(unit.pack_size, 4)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={unit.status === 'active' ? 'success' : 'default'}>
                          {unit.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => openEditUnit(unit)}
                            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            aria-label={`Edit ${unit.code}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => deleteUnit(unit)}
                            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label={`Delete ${unit.code}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* ---------------------------------------------------- conversion rules */}
      {tab === 'rules' && (
        <Card padding={false}>
          <div className="flex items-center justify-between border-b border-slate-100 p-4">
            <p className="text-sm text-slate-500">
              A rule overrides the catalogue factor for one exact pair of units — use it for a
              bulk-order agreement or a packing standard.
            </p>
            <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateRule}>
              New rule
            </Button>
          </div>

          {loading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} variant="table-row" />
              ))}
            </div>
          ) : rules.length === 0 ? (
            <EmptyState
              icon={<ArrowRightLeft className="h-8 w-8 text-slate-400" />}
              title="No conversion rules"
              description="Without a rule, conversions use the standard dimension factor."
              action={
                <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateRule}>
                  Create a rule
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">From</th>
                    <th className="px-4 py-3 font-semibold">To</th>
                    <th className="px-4 py-3 text-right font-semibold">Factor</th>
                    <th className="px-4 py-3 font-semibold">Rationale</th>
                    <th className="px-4 py-3 font-semibold">Created</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rules.map((rule) => (
                    <tr key={rule.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-bold uppercase text-slate-900">
                        {rule.from_unit_code ?? rule.from_unit_id.slice(0, 8)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-bold uppercase text-slate-900">
                        {rule.to_unit_code ?? rule.to_unit_id.slice(0, 8)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                        {num(rule.factor, 10)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{rule.rationale ?? '—'}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{shortDate(rule.created_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end">
                          <button
                            onClick={() => deleteRule(rule)}
                            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label="Delete conversion rule"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* ---------------------------------------------------- converter */}
      {tab === 'converter' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <h2 className="text-base font-bold text-slate-900">Convert a quantity</h2>
            <p className="mt-1 text-xs text-slate-500">
              Tenant rules are applied first, then pack relationships, then the standard
              factor.
            </p>

            <div className="mt-4 space-y-3">
              <Input
                label="Quantity"
                type="number"
                step="any"
                value={converter.quantity}
                onChange={(e) => setConverter((prev) => ({ ...prev, quantity: e.target.value }))}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label="From"
                  value={converter.from_unit}
                  onChange={(e) =>
                    setConverter((prev) => ({ ...prev, from_unit: e.target.value }))
                  }
                  options={unitOptions}
                />
                <Select
                  label="To"
                  value={converter.to_unit}
                  onChange={(e) =>
                    setConverter((prev) => ({ ...prev, to_unit: e.target.value }))
                  }
                  options={unitOptions}
                />
              </div>

              {compatibility && compatibility.compatible === false && (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{compatibility.message}</span>
                </div>
              )}

              <Button
                className="w-full"
                isLoading={converting}
                leftIcon={<ArrowRightLeft className="h-4 w-4" />}
                onClick={runConversion}
              >
                Convert
              </Button>
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-bold text-slate-900">Result</h2>
            {!conversion ? (
              <div className="mt-4 rounded-md border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
                Run a conversion to see the result.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="rounded-md border border-slate-200 bg-slate-50 p-5 text-center">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {conversion.from_unit} → {conversion.to_unit}
                  </p>
                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {num(conversion.converted_quantity)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {num(conversion.source_quantity)} {conversion.from_unit} equals{' '}
                    {num(conversion.converted_quantity)} {conversion.to_unit}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs font-semibold uppercase text-slate-500">Factor</dt>
                    <dd className="font-mono text-slate-900">
                      {num(conversion.factor, 10)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase text-slate-500">Dimension</dt>
                    <dd className="text-slate-900">{conversion.dimension}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase text-slate-500">Resolved by</dt>
                    <dd>
                      <Badge variant={conversion.source === 'rule' ? 'primary' : 'default'}>
                        {conversion.source}
                      </Badge>
                    </dd>
                  </div>
                </dl>

                {conversion.source === 'catalog' && (
                  <p className="flex items-start gap-2 text-xs text-slate-500">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    Resolved from the standard catalogue factor.
                  </p>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ---------------------------------------------------- ledger */}
      {tab === 'ledger' && (
        <Card padding={false}>
          <div className="border-b border-slate-100 p-4">
            <p className="text-sm text-slate-500">
              Every conversion the platform has performed, with the factor that was applied.
            </p>
          </div>

          {loading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2, 3].map((row) => (
                <Skeleton key={row} variant="table-row" />
              ))}
            </div>
          ) : ledger.length === 0 ? (
            <EmptyState
              icon={<ArrowRightLeft className="h-8 w-8 text-slate-400" />}
              title="No conversions recorded yet"
              description="Convert a quantity and it will be written here with the factor that produced it."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">From</th>
                    <th className="px-4 py-3 font-semibold">To</th>
                    <th className="px-4 py-3 text-right font-semibold">Quantity</th>
                    <th className="px-4 py-3 text-right font-semibold">Result</th>
                    <th className="px-4 py-3 text-right font-semibold">Factor</th>
                    <th className="px-4 py-3 font-semibold">Source</th>
                    <th className="px-4 py-3 font-semibold">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledger.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-bold uppercase text-slate-900">
                        {entry.from_unit}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-bold uppercase text-slate-900">
                        {entry.to_unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                        {num(entry.source_quantity)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900">
                        {num(entry.converted_quantity)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                        {num(entry.applied_factor, 10)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={entry.source === 'rule' ? 'primary' : 'default'}>
                          {entry.source}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{shortDate(entry.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* ---------------------------------------------------- unit modal */}
      <Modal
        isOpen={unitModalOpen}
        onClose={() => setUnitModalOpen(false)}
        title={editingUnit ? `Edit unit ${editingUnit.code}` : 'Register a unit'}
        size="lg"
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Code"
              value={unitForm.code}
              onChange={(e) => setUnitForm((prev) => ({ ...prev, code: e.target.value }))}
              placeholder="e.g. BUNDLE"
              disabled={Boolean(editingUnit)}
              error={unitErrors.code}
              helperText="Letters, digits, dots, dashes and underscores only."
            />
            <Input
              label="Name"
              value={unitForm.name}
              onChange={(e) => setUnitForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="e.g. Bundle"
              error={unitErrors.name}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Select
              label="Dimension"
              value={unitForm.dimension}
              onChange={(e) => setUnitForm((prev) => ({ ...prev, dimension: e.target.value }))}
              options={DIMENSIONS.map((dimension) => ({ value: dimension, label: dimension }))}
            />
            <Input
              label="Factor to base unit"
              value={unitForm.factor}
              onChange={(e) => setUnitForm((prev) => ({ ...prev, factor: e.target.value }))}
              placeholder="e.g. 12"
              error={unitErrors.factor}
              helperText="How many base units one of this contains."
            />
            <Input
              label="Decimals"
              type="number"
              min={0}
              max={6}
              value={unitForm.decimals}
              onChange={(e) => setUnitForm((prev) => ({ ...prev, decimals: e.target.value }))}
              error={unitErrors.decimals}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Pack size (optional)"
              value={unitForm.pack_size}
              onChange={(e) => setUnitForm((prev) => ({ ...prev, pack_size: e.target.value }))}
              placeholder="e.g. 24"
              error={unitErrors.pack_size}
              helperText="Set when this unit is a pack of another unit."
            />
            <Select
              label="Pack of (optional)"
              value={unitForm.pack_base_unit_id}
              onChange={(e) =>
                setUnitForm((prev) => ({ ...prev, pack_base_unit_id: e.target.value }))
              }
              placeholder="Not a pack"
              options={units.map((unit) => ({
                value: unit.id,
                label: `${unit.code} — ${unit.name}`,
              }))}
            />
          </div>

          <Input
            label="Aliases (comma separated)"
            value={unitForm.aliases}
            onChange={(e) => setUnitForm((prev) => ({ ...prev, aliases: e.target.value }))}
            placeholder="e.g. bundle, bdl, bundle of 24"
          />

          <Textarea
            label="Description"
            value={unitForm.description}
            onChange={(e) => setUnitForm((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="How this unit is used in your business"
            maxLength={500}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setUnitModalOpen(false)}>
              Cancel
            </Button>
            <Button isLoading={saving} onClick={saveUnit}>
              {editingUnit ? 'Save changes' : 'Create unit'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* ---------------------------------------------------- rule modal */}
      <Modal
        isOpen={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        title="Create a conversion rule"
        size="lg"
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="From unit"
              value={ruleForm.from_unit_id}
              onChange={(e) =>
                setRuleForm((prev) => ({ ...prev, from_unit_id: e.target.value }))
              }
              placeholder="Select a unit"
              options={units.map((unit) => ({
                value: unit.id,
                label: `${unit.code} — ${unit.name}`,
              }))}
              error={ruleErrors.from_unit_id}
            />
            <Select
              label="To unit"
              value={ruleForm.to_unit_id}
              onChange={(e) => setRuleForm((prev) => ({ ...prev, to_unit_id: e.target.value }))}
              placeholder="Select a unit"
              options={units.map((unit) => ({
                value: unit.id,
                label: `${unit.code} — ${unit.name}`,
              }))}
              error={ruleErrors.to_unit_id}
            />
          </div>

          <Input
            label="Factor"
            value={ruleForm.factor}
            onChange={(e) => setRuleForm((prev) => ({ ...prev, factor: e.target.value }))}
            placeholder="e.g. 18"
            error={ruleErrors.factor}
            helperText="Multiply a quantity in the source unit by this to get the target unit."
          />

          <Textarea
            label="Rationale"
            value={ruleForm.rationale}
            onChange={(e) => setRuleForm((prev) => ({ ...prev, rationale: e.target.value }))}
            placeholder="Why this rule exists"
            maxLength={300}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setRuleModalOpen(false)}>
              Cancel
            </Button>
            <Button isLoading={saving} onClick={saveRule}>
              Create rule
            </Button>
          </div>
        </div>
      </Modal>

      {/* ---------------------------------------------------- suggestion modal */}
      <Modal
        isOpen={suggestOpen}
        onClose={() => setSuggestOpen(false)}
        title="Infer a conversion factor"
        size="lg"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-500">
            Describe one known relationship and the engine derives the factor that makes it
            true. Nothing is applied until you register the unit yourself.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Quantity"
              value={suggestForm.from_quantity}
              onChange={(e) =>
                setSuggestForm((prev) => ({ ...prev, from_quantity: e.target.value }))
              }
              placeholder="e.g. 3"
              type="number"
              step="any"
            />
            <Input
              label="Unit"
              value={suggestForm.from_unit}
              onChange={(e) =>
                setSuggestForm((prev) => ({ ...prev, from_unit: e.target.value }))
              }
              placeholder="e.g. ROLL"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Equals quantity"
              value={suggestForm.to_quantity}
              onChange={(e) =>
                setSuggestForm((prev) => ({ ...prev, to_quantity: e.target.value }))
              }
              placeholder="e.g. 12"
              type="number"
              step="any"
            />
            <Input
              label="Unit"
              value={suggestForm.to_unit}
              onChange={(e) => setSuggestForm((prev) => ({ ...prev, to_unit: e.target.value }))}
              placeholder="e.g. kg"
            />
          </div>

          {suggestion && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                Suggested factor
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-900">
                {num(suggestion.suggested_factor, 10)}
              </p>
              <p className="mt-1 text-xs text-emerald-700">
                {suggestion.from_unit} → {suggestion.to_unit}. Use this value when registering
                the unit.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setSuggestOpen(false)}>
              Close
            </Button>
            <Button isLoading={saving} onClick={runSuggestion}>
              Infer factor
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
