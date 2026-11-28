'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Shield,
  Search,
  Package,
  FileText,
  Award,
  Gavel,
  Flag,
  Globe,
  Plus,
  Eye,
  Edit,
  Trash2,
  Download,
  Upload,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  DollarSign,
  Filter,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RefreshCw,
  Zap,
  Database,
  Users,
  Settings,
  BarChart2,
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

const money = (value: number | string | undefined | null, currency = 'USD') => {
  const amount = Number(value || 0);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en-US')}`;
  }
};

const dateLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const dateTimeLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleString('en-US', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const SCREENING_TYPES = [
  { value: 'party', label: 'Party' },
  { value: 'product', label: 'Product' },
  { value: 'transaction', label: 'Transaction' },
  { value: 'shipment', label: 'Shipment' },
  { value: 'country', label: 'Country' },
  { value: 'end_user', label: 'End User' },
  { value: 'end_use', label: 'End Use' },
];

const SCREENING_RESULTS = [
  'clear',
  'potential_match',
  'confirmed_match',
  'false_positive',
  'requires_review',
  'blocked',
];

const LICENSE_TYPES = [
  { value: 'export', label: 'Export' },
  { value: 'import', label: 'Import' },
  { value: 'reexport', label: 'Re-export' },
  { value: 'transit', label: 'Transit' },
  { value: 'brokering', label: 'Brokering' },
  { value: 'temporary', label: 'Temporary' },
  { value: 'general', label: 'General' },
  { value: 'specific', label: 'Specific' },
  { value: 'open', label: 'Open' },
  { value: 'individual', label: 'Individual' },
  { value: 'global', label: 'Global' },
];

const LICENSE_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'approved',
  'denied',
  'expired',
  'revoked',
  'suspended',
  'amended',
];

const CUSTOMS_ENTRY_TYPES = [
  { value: 'consumption', label: 'Consumption' },
  { value: 'warehouse', label: 'Warehouse' },
  { value: 'ftz', label: 'FTZ' },
  { value: 'temporary', label: 'Temporary' },
  { value: 'repair', label: 'Repair' },
  { value: 'return', label: 'Return' },
  { value: 'exhibition', label: 'Exhibition' },
  { value: 'sample', label: 'Sample' },
  { value: 'diplomatic', label: 'Diplomatic' },
  { value: 'military', label: 'Military' },
];

const CUSTOMS_ENTRY_STATUSES = [
  'pre_filed',
  'filed',
  'accepted',
  'examined',
  'released',
  'liquidated',
  'denied',
  'protested',
];

const ORIGIN_RULE_TYPES = [
  { value: 'wholly_obtained', label: 'Wholly Obtained' },
  { value: 'substantial_transformation', label: 'Substantial Transformation' },
  { value: 'value_added', label: 'Value Added' },
  { value: 'change_tariff', label: 'Change Tariff' },
  { value: 'specific_processing', label: 'Specific Processing' },
  { value: 'regional_value_content', label: 'Regional Value Content' },
];

const TRADE_AGREEMENT_TYPES = [
  { value: 'fta', label: 'FTA' },
  { value: 'customs_union', label: 'Customs Union' },
  { value: 'economic_partnership', label: 'Economic Partnership' },
  { value: 'preferential', label: 'Preferential' },
  { value: 'multilateral', label: 'Multilateral' },
];

const AUDIT_TYPES = [
  { value: 'customs', label: 'Customs' },
  { value: 'export_control', label: 'Export Control' },
  { value: 'import_compliance', label: 'Import Compliance' },
  { value: 'sanctions', label: 'Sanctions' },
  { value: 'origin', label: 'Origin' },
  { value: 'valuation', label: 'Valuation' },
  { value: 'classification', label: 'Classification' },
  { value: 'licensing', label: 'Licensing' },
  { value: 'record_keeping', label: 'Record Keeping' },
  { value: 'internal', label: 'Internal' },
  { value: 'external', label: 'External' },
];

const AUDIT_STATUSES = [
  'planned',
  'in_progress',
  'completed',
  'findings_issued',
  'closed',
  'cancelled',
];

const PREFERENCE_CLAIM_STATUSES = [
  'pending',
  'claimed',
  'verified',
  'denied',
  'expired',
];

export default function TradeCompliancePage() {
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'screenings' | 'classifications' | 'licenses' | 'customs' | 'origin' | 'agreements' | 'audits' | 'claims'
  >('dashboard');

  // Screenings State
  const [screenings, setScreenings] = useState<any[]>([]);
  const [screeningsLoading, setScreeningsLoading] = useState(true);
  const [screeningsTotal, setScreeningsTotal] = useState(0);
  const [screenPage, setScreenPage] = useState(1);
  const [screenLimit] = useState(20);
  const [screenFilters, setScreenFilters] = useState({
    screening_type: '',
    result: '',
    screened_entity_type: '',
  });

  // Classifications State
  const [classifications, setClassifications] = useState<any[]>([]);
  const [classificationsLoading, setClassificationsLoading] = useState(true);
  const [classTotal, setClassTotal] = useState(0);
  const [classPage, setClassPage] = useState(1);
  const [classLimit] = useState(20);
  const [classFilters, setClassFilters] = useState({ hs_code: '', eccn: '' });

  // Licenses State
  const [licenses, setLicenses] = useState<any[]>([]);
  const [licensesLoading, setLicensesLoading] = useState(true);
  const [licTotal, setLicTotal] = useState(0);
  const [licPage, setLicPage] = useState(1);
  const [licLimit] = useState(20);
  const [licFilters, setLicFilters] = useState({
    license_type: '',
    status: '',
    product_id: '',
  });

  // Customs State
  const [customs, setCustoms] = useState<any[]>([]);
  const [customsLoading, setCustomsLoading] = useState(true);
  const [custTotal, setCustTotal] = useState(0);
  const [custPage, setCustPage] = useState(1);
  const [custLimit] = useState(20);
  const [custFilters, setCustFilters] = useState({
    entry_type: '',
    status: '',
  });

  // Origin Rules State
  const [originRules, setOriginRules] = useState<any[]>([]);
  const [originLoading, setOriginLoading] = useState(true);
  const [originTotal, setOriginTotal] = useState(0);
  const [originPage, setOriginPage] = useState(1);
  const [originLimit] = useState(20);
  const [originFilters, setOriginFilters] = useState({
    agreement: '',
    rule_type: '',
  });

  // Agreements State
  const [agreements, setAgreements] = useState<any[]>([]);
  const [agreementsLoading, setAgreementsLoading] = useState(true);
  const [agreeTotal, setAgreeTotal] = useState(0);
  const [agreePage, setAgreePage] = useState(1);
  const [agreeLimit] = useState(20);
  const [agreeFilters, setAgreeFilters] = useState({
    partner_country: '',
    agreement_type: '',
  });

  // Audits State
  const [audits, setAudits] = useState<any[]>([]);
  const [auditsLoading, setAuditsLoading] = useState(true);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditLimit] = useState(20);
  const [auditFilters, setAuditFilters] = useState({
    audit_type: '',
    status: '',
  });

  // Claims State
  const [claims, setClaims] = useState<any[]>([]);
  const [claimsLoading, setClaimsLoading] = useState(true);
  const [claimsTotal, setClaimsTotal] = useState(0);
  const [claimsPage, setClaimsPage] = useState(1);
  const [claimsLimit] = useState(20);
  const [claimsFilters, setClaimsFilters] = useState({
    status: '',
    trade_agreement_id: '',
  });

  // Dashboard State
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState<any>(null);

  // Modals
  const [createScreenModal, setCreateScreenModal] = useState(false);
  const [createClassModal, setCreateClassModal] = useState(false);
  const [createLicModal, setCreateLicModal] = useState(false);
  const [createCustModal, setCreateCustModal] = useState(false);
  const [createOriginModal, setCreateOriginModal] = useState(false);
  const [createAgreeModal, setCreateAgreeModal] = useState(false);
  const [createAuditModal, setCreateAuditModal] = useState(false);
  const [createClaimModal, setCreateClaimModal] = useState(false);
  const [screenTransactionModal, setScreenTransactionModal] = useState(false);

  // Forms
  const [screenForm, setScreenForm] = useState({
    screening_type: 'party',
    screened_entity_type: 'SupplierProfile',
    screened_entity_id: '',
    screened_entity_name: '',
    screened_entity_address: '',
    screened_entity_country: '',
  });

  const [classForm, setClassForm] = useState({
    product_id: '',
    hs_code: '',
    hs_description: '',
    eccn: '',
    eccn_description: '',
    usml_category: '',
    eu_dual_use_code: '',
    wassennaar_code: '',
    customs_tariff_number: '',
    customs_duty_rate: '',
    duty_currency: 'USD',
    is_duty_free: false,
  });

  const [licForm, setLicForm] = useState({
    license_type: 'export',
    product_id: '',
    product_variant_id: '',
    quantity: '',
    unit_of_measure: 'EA',
    value: '',
    currency: 'USD',
    end_user_id: '',
    end_user_name: '',
    end_user_address: '',
    end_user_country: '',
    end_use: '',
    issue_date: new Date().toISOString().split('T')[0],
    expiration_date: '',
  });

  const [custForm, setCustForm] = useState({
    entry_type: 'consumption',
    shipment_id: '',
    purchase_order_id: '',
    importer_id: '',
    importer_name: '',
    broker_id: '',
    broker_name: '',
    entry_date: new Date().toISOString().split('T')[0],
    arrival_date: '',
    port_of_entry: '',
    country_of_origin: '',
    entered_value: '',
    currency: 'USD',
    duty_amount: '',
    tax_amount: '',
    fee_amount: '',
  });

  const [originForm, setOriginForm] = useState({
    product_id: '',
    hs_code: '',
    agreement: '',
    rule_type: 'wholly_obtained',
    rule_description: '',
    minimum_value_percentage: '',
    is_active: true,
    effective_date: new Date().toISOString().split('T')[0],
    expiration_date: '',
  });

  const [agreeForm, setAgreeForm] = useState({
    agreement_code: '',
    name: '',
    description: '',
    agreement_type: 'fta',
    partner_country: '',
    effective_date: new Date().toISOString().split('T')[0],
    expiration_date: '',
    is_active: true,
  });

  const [auditForm, setAuditForm] = useState({
    title: '',
    description: '',
    audit_type: 'customs',
    planned_start_date: new Date().toISOString().split('T')[0],
    planned_end_date: '',
    lead_auditor_id: '',
  });

  const [claimForm, setClaimForm] = useState({
    trade_agreement_id: '',
    product_id: '',
    hs_code: '',
    claimed_value: '',
    mfn_rate: '',
    preferential_rate: '',
    claim_date: new Date().toISOString().split('T')[0],
  });

  const [screenTxnForm, setScreenTxnForm] = useState({
    purchase_order_id: '',
    shipment_id: '',
  });

  const [saving, setSaving] = useState(false);

  // Fetch functions
  const fetchScreenings = async (page = 1, reset = false) => {
    setScreeningsLoading(true);
    try {
      const params = new URLSearchParams({
        limit: screenLimit.toString(),
        offset: ((page - 1) * screenLimit).toString(),
      });
      if (screenFilters.screening_type) params.append('screening_type', screenFilters.screening_type);
      if (screenFilters.result) params.append('result', screenFilters.result);
      if (screenFilters.screened_entity_type) params.append('screened_entity_type', screenFilters.screened_entity_type);

      const response = await apiGet<any>(`/trade-compliance/screenings?${params}`);
      if (reset) setScreenings(response.data);
      else setScreenings((prev) => [...prev, ...response.data]);
      setScreeningsTotal(response.total);
      setScreenPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load screenings');
    } finally {
      setScreeningsLoading(false);
    }
  };

  const fetchClassifications = async (page = 1, reset = false) => {
    setClassificationsLoading(true);
    try {
      const params = new URLSearchParams({
        limit: classLimit.toString(),
        offset: ((page - 1) * classLimit).toString(),
      });
      if (classFilters.hs_code) params.append('hs_code', classFilters.hs_code);
      if (classFilters.eccn) params.append('eccn', classFilters.eccn);

      const response = await apiGet<any>(`/trade-compliance/product-classifications?${params}`);
      if (reset) setClassifications(response.data);
      else setClassifications((prev) => [...prev, ...response.data]);
      setClassTotal(response.total);
      setClassPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load classifications');
    } finally {
      setClassificationsLoading(false);
    }
  };

  const fetchLicenses = async (page = 1, reset = false) => {
    setLicensesLoading(true);
    try {
      const params = new URLSearchParams({
        limit: licLimit.toString(),
        offset: ((page - 1) * licLimit).toString(),
      });
      if (licFilters.license_type) params.append('license_type', licFilters.license_type);
      if (licFilters.status) params.append('status', licFilters.status);
      if (licFilters.product_id) params.append('product_id', licFilters.product_id);

      const response = await apiGet<any>(`/trade-compliance/export-licenses?${params}`);
      if (reset) setLicenses(response.data);
      else setLicenses((prev) => [...prev, ...response.data]);
      setLicTotal(response.total);
      setLicPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load licenses');
    } finally {
      setLicensesLoading(false);
    }
  };

  const fetchCustoms = async (page = 1, reset = false) => {
    setCustomsLoading(true);
    try {
      const params = new URLSearchParams({
        limit: custLimit.toString(),
        offset: ((page - 1) * custLimit).toString(),
      });
      if (custFilters.entry_type) params.append('entry_type', custFilters.entry_type);
      if (custFilters.status) params.append('status', custFilters.status);

      const response = await apiGet<any>(`/trade-compliance/customs-entries?${params}`);
      if (reset) setCustoms(response.data);
      else setCustoms((prev) => [...prev, ...response.data]);
      setCustTotal(response.total);
      setCustPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load customs entries');
    } finally {
      setCustomsLoading(false);
    }
  };

  const fetchOriginRules = async (page = 1, reset = false) => {
    setOriginLoading(true);
    try {
      const params = new URLSearchParams({
        limit: originLimit.toString(),
        offset: ((page - 1) * originLimit).toString(),
      });
      if (originFilters.agreement) params.append('agreement', originFilters.agreement);
      if (originFilters.rule_type) params.append('rule_type', originFilters.rule_type);

      const response = await apiGet<any>(`/trade-compliance/rules-of-origin?${params}`);
      if (reset) setOriginRules(response.data);
      else setOriginRules((prev) => [...prev, ...response.data]);
      setOriginTotal(response.total);
      setOriginPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load origin rules');
    } finally {
      setOriginLoading(false);
    }
  };

  const fetchAgreements = async (page = 1, reset = false) => {
    setAgreementsLoading(true);
    try {
      const params = new URLSearchParams({
        limit: agreeLimit.toString(),
        offset: ((page - 1) * agreeLimit).toString(),
      });
      if (agreeFilters.partner_country) params.append('partner_country', agreeFilters.partner_country);
      if (agreeFilters.agreement_type) params.append('agreement_type', agreeFilters.agreement_type);

      const response = await apiGet<any>(`/trade-compliance/trade-agreements?${params}`);
      if (reset) setAgreements(response.data);
      else setAgreements((prev) => [...prev, ...response.data]);
      setAgreeTotal(response.total);
      setAgreePage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load agreements');
    } finally {
      setAgreementsLoading(false);
    }
  };

  const fetchAudits = async (page = 1, reset = false) => {
    setAuditsLoading(true);
    try {
      const params = new URLSearchParams({
        limit: auditLimit.toString(),
        offset: ((page - 1) * auditLimit).toString(),
      });
      if (auditFilters.audit_type) params.append('audit_type', auditFilters.audit_type);
      if (auditFilters.status) params.append('status', auditFilters.status);

      const response = await apiGet<any>(`/trade-compliance/compliance-audits?${params}`);
      if (reset) setAudits(response.data);
      else setAudits((prev) => [...prev, ...response.data]);
      setAuditTotal(response.total);
      setAuditPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load audits');
    } finally {
      setAuditsLoading(false);
    }
  };

  const fetchClaims = async (page = 1, reset = false) => {
    setClaimsLoading(true);
    try {
      const params = new URLSearchParams({
        limit: claimsLimit.toString(),
        offset: ((page - 1) * claimsLimit).toString(),
      });
      if (claimsFilters.status) params.append('status', claimsFilters.status);
      if (claimsFilters.trade_agreement_id) params.append('trade_agreement_id', claimsFilters.trade_agreement_id);

      const response = await apiGet<any>(`/trade-compliance/preference-claims?${params}`);
      if (reset) setClaims(response.data);
      else setClaims((prev) => [...prev, ...response.data]);
      setClaimsTotal(response.total);
      setClaimsPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load claims');
    } finally {
      setClaimsLoading(false);
    }
  };

  const fetchDashboard = async () => {
    setDashboardLoading(true);
    try {
      const data = await apiGet<any>('/trade-compliance/dashboard/summary');
      setDashboardData(data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load dashboard');
    } finally {
      setDashboardLoading(false);
    }
  };

  useEffect(() => {
    switch (activeTab) {
      case 'screenings':
        fetchScreenings(1, true);
        break;
      case 'classifications':
        fetchClassifications(1, true);
        break;
      case 'licenses':
        fetchLicenses(1, true);
        break;
      case 'customs':
        fetchCustoms(1, true);
        break;
      case 'origin':
        fetchOriginRules(1, true);
        break;
      case 'agreements':
        fetchAgreements(1, true);
        break;
      case 'audits':
        fetchAudits(1, true);
        break;
      case 'claims':
        fetchClaims(1, true);
        break;
      case 'dashboard':
        fetchDashboard();
        break;
    }
  }, [activeTab]);

  // Actions
  const createScreening = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!screenForm.screened_entity_id || !screenForm.screened_entity_name) {
      toast.error('Entity ID and Name are required');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/trade-compliance/screenings', screenForm);
      toast.success('Screening created');
      setCreateScreenModal(false);
      resetScreenForm();
      fetchScreenings(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create screening');
    } finally {
      setSaving(false);
    }
  };

  const screenTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!screenTxnForm.purchase_order_id) {
      toast.error('Purchase Order ID is required');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/trade-compliance/screenings/transaction', screenTxnForm);
      toast.success('Transaction screened');
      setScreenTransactionModal(false);
      setScreenTxnForm({ purchase_order_id: '', shipment_id: '' });
      fetchScreenings(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to screen transaction');
    } finally {
      setSaving(false);
    }
  };

  const createClassification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classForm.product_id || !classForm.hs_code) {
      toast.error('Product ID and HS Code are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...classForm,
        customs_duty_rate: Number(classForm.customs_duty_rate) || 0,
        is_duty_free: classForm.is_duty_free,
      };
      await apiPost('/trade-compliance/product-classifications', payload);
      toast.success('Classification created');
      setCreateClassModal(false);
      resetClassForm();
      fetchClassifications(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create classification');
    } finally {
      setSaving(false);
    }
  };

  const createLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licForm.product_id || !licForm.quantity || !licForm.value) {
      toast.error('Product ID, Quantity, and Value are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...licForm,
        quantity: Number(licForm.quantity),
        value: Number(licForm.value),
      };
      await apiPost('/trade-compliance/export-licenses', payload);
      toast.success('License application created');
      setCreateLicModal(false);
      resetLicForm();
      fetchLicenses(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create license');
    } finally {
      setSaving(false);
    }
  };

  const updateLicense = async (id: string, data: any) => {
    try {
      await apiPut(`/trade-compliance/export-licenses/${id}`, data);
      toast.success('License updated');
      fetchLicenses(licPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update license');
    }
  };

  const updateCustomsEntry = async (id: string, status: string) => {
    try {
      await apiPut(`/trade-compliance/customs-entries/${id}`, { status });
      toast.success(status === 'cleared' ? 'Customs entry released' : 'Customs entry accepted');
      fetchCustoms(custPage, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update customs entry');
    }
  };

  const updateAudit = async (id: string, status: string) => {
    try {
      await apiPut(`/trade-compliance/compliance-audits/${id}`, { status });
      toast.success(status === 'in_progress' ? 'Audit started' : 'Audit completed');
      fetchAudits(auditPage, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update audit');
    }
  };

  const addAuditFinding = async (id: string) => {
    const finding = window.prompt('Describe the audit finding:')?.trim();
    if (!finding) return;
    try {
      await apiPut(`/trade-compliance/compliance-audits/${id}`, { finding });
      toast.success('Audit finding added');
      fetchAudits(auditPage, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to add audit finding');
    }
  };

  const reviewScreening = async (screening: any) => {
    if (!screening.party_id || !screening.matches?.length) {
      toast.error('This screening has no reviewable match');
      return;
    }
    const reviewStatus = window.prompt('Enter cleared, confirmed, or false_positive:', 'false_positive');
    if (!reviewStatus) return;
    const normalized = reviewStatus.trim().toLowerCase();
    if (!['cleared', 'confirmed', 'false_positive'].includes(normalized)) {
      toast.error('Choose cleared, confirmed, or false_positive');
      return;
    }
    try {
      await apiPost(`/trade-compliance/screenings/${screening.id}/review`, { matchIndex: 0, reviewStatus: normalized });
      toast.success('Screening reviewed');
      fetchScreenings(screenPage, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to review screening');
    }
  };

  const verifyPreferenceClaim = async (id: string) => {
    try {
      await apiPut(`/trade-compliance/preference-claims/${id}`, { status: 'verified' });
      toast.success('Preference claim verified');
      fetchClaims(claimsPage, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to verify preference claim');
    }
  };

  const createCustoms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custForm.entered_value) {
      toast.error('Entered value is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...custForm,
        entered_value: Number(custForm.entered_value),
        duty_amount: Number(custForm.duty_amount) || 0,
        tax_amount: Number(custForm.tax_amount) || 0,
        fee_amount: Number(custForm.fee_amount) || 0,
      };
      await apiPost('/trade-compliance/customs-entries', payload);
      toast.success('Customs entry created');
      setCreateCustModal(false);
      resetCustForm();
      fetchCustoms(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create customs entry');
    } finally {
      setSaving(false);
    }
  };

  const createOriginRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!originForm.product_id || !originForm.hs_code || !originForm.agreement) {
      toast.error('Product ID, HS Code, and Agreement are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...originForm,
        minimum_value_percentage: Number(originForm.minimum_value_percentage) || undefined,
        is_active: originForm.is_active,
      };
      await apiPost('/trade-compliance/rules-of-origin', payload);
      toast.success('Origin rule created');
      setCreateOriginModal(false);
      resetOriginForm();
      fetchOriginRules(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create origin rule');
    } finally {
      setSaving(false);
    }
  };

  const createAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreeForm.agreement_code || !agreeForm.name || !agreeForm.partner_country) {
      toast.error('Code, Name, and Partner Country are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...agreeForm,
        is_active: agreeForm.is_active,
      };
      await apiPost('/trade-compliance/trade-agreements', payload);
      toast.success('Trade agreement created');
      setCreateAgreeModal(false);
      resetAgreeForm();
      fetchAgreements(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create agreement');
    } finally {
      setSaving(false);
    }
  };

  const createAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auditForm.title || !auditForm.audit_type) {
      toast.error('Title and Audit Type are required');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/trade-compliance/compliance-audits', auditForm);
      toast.success('Audit created');
      setCreateAuditModal(false);
      resetAuditForm();
      fetchAudits(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create audit');
    } finally {
      setSaving(false);
    }
  };

  const createClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimForm.trade_agreement_id || !claimForm.product_id || !claimForm.claimed_value || !claimForm.mfn_rate || !claimForm.preferential_rate) {
      toast.error('All fields are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...claimForm,
        claimed_value: Number(claimForm.claimed_value),
        mfn_rate: Number(claimForm.mfn_rate),
        preferential_rate: Number(claimForm.preferential_rate),
      };
      await apiPost('/trade-compliance/preference-claims', payload);
      toast.success('Preference claim created');
      setCreateClaimModal(false);
      resetClaimForm();
      fetchClaims(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create claim');
    } finally {
      setSaving(false);
    }
  };

  // Helpers
  const resetScreenForm = () => {
    setScreenForm({
      screening_type: 'party',
      screened_entity_type: 'SupplierProfile',
      screened_entity_id: '',
      screened_entity_name: '',
      screened_entity_address: '',
      screened_entity_country: '',
    });
  };

  const resetClassForm = () => {
    setClassForm({
      product_id: '',
      hs_code: '',
      hs_description: '',
      eccn: '',
      eccn_description: '',
      usml_category: '',
      eu_dual_use_code: '',
      wassennaar_code: '',
      customs_tariff_number: '',
      customs_duty_rate: '',
      duty_currency: 'USD',
      is_duty_free: false,
    });
  };

  const resetLicForm = () => {
    setLicForm({
      license_type: 'export',
      product_id: '',
      product_variant_id: '',
      quantity: '',
      unit_of_measure: 'EA',
      value: '',
      currency: 'USD',
      end_user_id: '',
      end_user_name: '',
      end_user_address: '',
      end_user_country: '',
      end_use: '',
      issue_date: new Date().toISOString().split('T')[0],
      expiration_date: '',
    });
  };

  const resetCustForm = () => {
    setCustForm({
      entry_type: 'consumption',
      shipment_id: '',
      purchase_order_id: '',
      importer_id: '',
      importer_name: '',
      broker_id: '',
      broker_name: '',
      entry_date: new Date().toISOString().split('T')[0],
      arrival_date: '',
      port_of_entry: '',
      country_of_origin: '',
      entered_value: '',
      currency: 'USD',
      duty_amount: '',
      tax_amount: '',
      fee_amount: '',
    });
  };

  const resetOriginForm = () => {
    setOriginForm({
      product_id: '',
      hs_code: '',
      agreement: '',
      rule_type: 'wholly_obtained',
      rule_description: '',
      minimum_value_percentage: '',
      is_active: true,
      effective_date: new Date().toISOString().split('T')[0],
      expiration_date: '',
    });
  };

  const resetAgreeForm = () => {
    setAgreeForm({
      agreement_code: '',
      name: '',
      description: '',
      agreement_type: 'fta',
      partner_country: '',
      effective_date: new Date().toISOString().split('T')[0],
      expiration_date: '',
      is_active: true,
    });
  };

  const resetAuditForm = () => {
    setAuditForm({
      title: '',
      description: '',
      audit_type: 'customs',
      planned_start_date: new Date().toISOString().split('T')[0],
      planned_end_date: '',
      lead_auditor_id: '',
    });
  };

  const resetClaimForm = () => {
    setClaimForm({
      trade_agreement_id: '',
      product_id: '',
      hs_code: '',
      claimed_value: '',
      mfn_rate: '',
      preferential_rate: '',
      claim_date: new Date().toISOString().split('T')[0],
    });
  };

  const getResultBadge = (result: string) => {
    const variants: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'secondary'> = {
      clear: 'success',
      potential_match: 'warning',
      confirmed_match: 'danger',
      false_positive: 'info',
      requires_review: 'warning',
      blocked: 'danger',
    };
    return variants[result] || 'secondary';
  };

  const getStatusBadgeVariant = (status: string) => {
    const variants: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'secondary'> = {
      approved: 'success',
      denied: 'danger',
      expired: 'danger',
      revoked: 'danger',
      suspended: 'warning',
      draft: 'secondary',
      submitted: 'info',
      under_review: 'warning',
      filed: 'info',
      accepted: 'success',
      released: 'success',
      liquidated: 'success',
      pre_filed: 'secondary',
      completed: 'success',
      in_progress: 'info',
      findings_issued: 'warning',
      closed: 'secondary',
      cancelled: 'danger',
      pending: 'warning',
      claimed: 'info',
      verified: 'success',
      active: 'success',
      inactive: 'secondary',
    };
    return variants[status] || 'secondary';
  };

  // Render functions
  const renderDashboard = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div>
        <h2 className="text-2xl font-bold text-text">Trade Compliance Dashboard</h2>
        <p className="mt-1 text-sm text-text-muted">Monitor sanctions screening, export licenses, customs compliance, and trade agreements</p>
      </div>

      {dashboardLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="p-5">
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : dashboardData ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {[
              { label: 'Screenings', value: dashboardData.overview?.totals?.screenings || 0, icon: Search, color: 'text-blue-500' },
              { label: 'Classifications', value: dashboardData.overview?.totals?.classifications || 0, icon: Package, color: 'text-green-500' },
              { label: 'Licenses', value: dashboardData.overview?.totals?.licenses || 0, icon: FileText, color: 'text-purple-500' },
              { label: 'Customs Entries', value: dashboardData.overview?.totals?.customs_entries || 0, icon: Globe, color: 'text-orange-500' },
              { label: 'Audits', value: dashboardData.overview?.totals?.audits || 0, icon: Gavel, color: 'text-red-500' },
              { label: 'Pref. Claims', value: dashboardData.overview?.totals?.preference_claims || 0, icon: Award, color: 'text-cyan-500' },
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
                <h3 className="font-semibold text-text">Screening Results</h3>
              </div>
              <div className="p-5 space-y-3">
                {dashboardData.screenings?.by_result?.map((r: any) => (
                  <div key={r.result} className="flex items-center justify-between">
                    <span className="capitalize text-text-muted">{r.result.replace(/_/g, ' ')}</span>
                    <Badge variant={getResultBadge(r.result)}>{r.count}</Badge>
                  </div>
                ))}
                <div className="pt-2 border-t">
                  <span className="text-text-muted">Potential Matches</span>
                  <Badge variant={dashboardData.screenings?.potential_matches > 0 ? 'danger' : 'success'}>
                    {dashboardData.screenings?.potential_matches || 0}
                  </Badge>
                </div>
              </div>
            </Card>

            <Card>
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">License Status</h3>
              </div>
              <div className="p-5 space-y-3">
                {dashboardData.licenses?.by_status?.map((s: any) => (
                  <div key={s.status} className="flex items-center justify-between">
                    <span className="capitalize text-text-muted">{s.status.replace(/_/g, ' ')}</span>
                    <Badge variant={getStatusBadgeVariant(s.status)}>{s.count}</Badge>
                  </div>
                ))}
                <div className="pt-2 border-t">
                  <span className="text-text-muted">Expiring Soon</span>
                  <Badge variant={dashboardData.licenses?.expiring_soon > 0 ? 'warning' : 'success'}>
                    {dashboardData.licenses?.expiring_soon || 0}
                  </Badge>
                </div>
              </div>
            </Card>

            <Card className="lg:col-span-2">
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Customs & Duties</h3>
              </div>
              <div className="p-5 grid gap-4 sm:grid-cols-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Total Duty</p>
                  <p className="mt-1 text-xl font-bold text-text">{money(dashboardData.customs?.total_duty)}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Total Landed Cost</p>
                  <p className="mt-1 text-xl font-bold text-text">{money(dashboardData.customs?.total_landed_cost)}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Duty Saved (Claims)</p>
                  <p className="mt-1 text-xl font-bold text-green-600">{money(dashboardData.preferences?.total_duty_saved)}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Total Claims Value</p>
                  <p className="mt-1 text-xl font-bold text-text">{money(dashboardData.preferences?.total_duty_saved)}</p>
                </div>
              </div>
            </Card>

            <Card className="lg:col-span-2">
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Recent Activity</h3>
              </div>
              <div className="p-5">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <h4 className="font-medium text-text-muted mb-2">Screening Types</h4>
                    <div className="space-y-1">
                      {dashboardData.screenings?.by_type?.map((t: any) => (
                        <div key={t.type} className="flex justify-between text-sm">
                          <span className="capitalize">{t.type.replace(/_/g, ' ')}</span>
                          <span>{t.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h4 className="font-medium text-text-muted mb-2">License Types</h4>
                    <div className="space-y-1">
                      {dashboardData.licenses?.by_type?.map((t: any) => (
                        <div key={t.type} className="flex justify-between text-sm">
                          <span className="capitalize">{t.type}</span>
                          <span>{t.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h4 className="font-medium text-text-muted mb-2">Audit Types</h4>
                    <div className="space-y-1">
                      {dashboardData.audits?.by_type?.map((t: any) => (
                        <div key={t.type} className="flex justify-between text-sm">
                          <span className="capitalize">{t.type.replace(/_/g, ' ')}</span>
                          <span>{t.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </>
      ) : (
        <EmptyState icon={<Shield className="h-8 w-8 text-text-light" />} title="No dashboard data" description="No trade compliance data available yet." />
      )}
    </div>
  );

  const renderScreenings = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Party Screenings</h2>
          <p className="mt-1 text-sm text-text-muted">Screen parties, products, and transactions against sanctions lists</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setScreenTransactionModal(true)} leftIcon={<Zap className="h-4 w-4" />}>
            Screen Transaction
          </Button>
          <Button onClick={() => { resetScreenForm(); setCreateScreenModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
            Manual Screening
          </Button>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Types"
            value={screenFilters.screening_type}
            options={SCREENING_TYPES}
            onChange={(e) => setScreenFilters({ ...screenFilters, screening_type: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Results"
            value={screenFilters.result}
            options={SCREENING_RESULTS.map((s) => ({ value: s, label: s.replace(/_/g, ' ') }))}
            onChange={(e) => setScreenFilters({ ...screenFilters, result: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {screeningsLoading && screenings.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : screenings.length === 0 ? (
        <EmptyState
          icon={<Search className="h-8 w-8 text-text-light" />}
          title="No screenings"
          description="Create screenings to check parties against sanctions lists."
        />
      ) : (
        <div className="space-y-4">
          {screenings.map((s) => (
            <Card key={s.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{s.screening_number}</h3>
                    <Badge variant={getResultBadge(s.result)}>{s.result.replace(/_/g, ' ')}</Badge>
                    <Badge variant="secondary">{s.screening_type}</Badge>
                    <Badge variant="info">{s.screened_entity_type}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Entity: <strong className="text-text">{s.screened_entity_name}</strong></span>
                    {s.screened_entity_country && <span>Country: <strong className="text-text">{s.screened_entity_country}</strong></span>}
                    <span>Score: <strong className="text-text">{s.match_score}%</strong></span>
                    <span>Screened: {dateTimeLabel(s.screened_at)}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => {}} leftIcon={<Eye className="h-3 w-3" />}>
                    View
                  </Button>
                  {s.result === 'requires_review' && s.matches?.length > 0 && (
                    <Button variant="outline" size="sm" onClick={() => reviewScreening(s)} leftIcon={<CheckCircle className="h-3 w-3" />}>
                      Review
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {screenings.length < screeningsTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchScreenings(screenPage + 1)} isLoading={screeningsLoading}>
                Load More ({screenings.length} / {screeningsTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderClassifications = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Product Classifications</h2>
          <p className="mt-1 text-sm text-text-muted">Manage HS codes, ECCN, USML categories, and export controls</p>
        </div>
        <Button onClick={() => { resetClassForm(); setCreateClassModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          Add Classification
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Input
            placeholder="HS Code"
            value={classFilters.hs_code}
            onChange={(e) => setClassFilters({ ...classFilters, hs_code: e.target.value })}
            leftIcon={<Search className="h-4 w-4" />}
            className="w-40"
          />
          <Input
            placeholder="ECCN"
            value={classFilters.eccn}
            onChange={(e) => setClassFilters({ ...classFilters, eccn: e.target.value })}
            leftIcon={<Search className="h-4 w-4" />}
            className="w-40"
          />
        </div>
      </Card>

      {classificationsLoading && classifications.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : classifications.length === 0 ? (
        <EmptyState
          icon={<Package className="h-8 w-8 text-text-light" />}
          title="No classifications"
          description="Add product classifications to manage export controls."
        />
      ) : (
        <div className="space-y-4">
          {classifications.map((c) => (
            <Card key={c.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{c.product?.name || c.product_id}</h3>
                    <Badge variant="secondary">HS: {c.hs_code}</Badge>
                    {c.eccn && <Badge variant="info">ECCN: {c.eccn}</Badge>}
                    {c.usml_category && <Badge variant="warning">USML: {c.usml_category}</Badge>}
                    {c.eu_dual_use_code && <Badge variant="secondary">EU: {c.eu_dual_use_code}</Badge>}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Duty: <strong className="text-text">{c.customs_duty_rate}%</strong></span>
                    {c.is_duty_free && <span className="text-green-600">Duty Free</span>}
                    <span>Classified: {dateLabel(c.classified_at)}</span>
                    {c.verified_at && <span>Verified: {dateLabel(c.verified_at)}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  <Button variant="ghost" size="sm" leftIcon={<Edit className="h-3 w-3" />}>Edit</Button>
                </div>
              </div>
            </Card>
          ))}

          {classifications.length < classTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchClassifications(classPage + 1)} isLoading={classificationsLoading}>
                Load More ({classifications.length} / {classTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderLicenses = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Export Licenses</h2>
          <p className="mt-1 text-sm text-text-muted">Manage export license applications, approvals, and usage tracking</p>
        </div>
        <Button onClick={() => { resetLicForm(); setCreateLicModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          New License
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Types"
            value={licFilters.license_type}
            options={LICENSE_TYPES}
            onChange={(e) => setLicFilters({ ...licFilters, license_type: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Statuses"
            value={licFilters.status}
            options={LICENSE_STATUSES.map((s) => ({ value: s, label: s.replace(/_/g, ' ') }))}
            onChange={(e) => setLicFilters({ ...licFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {licensesLoading && licenses.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : licenses.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-8 w-8 text-text-light" />}
          title="No licenses"
          description="Create export license applications for controlled products."
        />
      ) : (
        <div className="space-y-4">
          {licenses.map((l) => (
            <Card key={l.id} hover className={l.is_expired ? 'border-red-200' : ''}>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{l.license_number}</h3>
                    <Badge variant={getStatusBadgeVariant(l.status)}>{l.status.replace(/_/g, ' ')}</Badge>
                    <Badge variant="secondary">{l.license_type}</Badge>
                    {l.is_expired && <Badge variant="danger">EXPIRED</Badge>}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Product: <strong className="text-text">{l.product?.name || l.product_id}</strong></span>
                    <span>Qty: <strong className="text-text">{l.quantity} {l.unit_of_measure}</strong></span>
                    <span>Value: <strong className="text-text">{money(l.value, l.currency)}</strong></span>
                    {l.end_user_name && <span>End User: <strong className="text-text">{l.end_user_name}</strong></span>}
                    <span>Issued: {dateLabel(l.issue_date)}</span>
                    {l.expiration_date && <span>Expires: {dateLabel(l.expiration_date)}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  {l.status === 'draft' && (
                    <Button variant="outline" size="sm" onClick={() => updateLicense(l.id, { status: 'submitted' })} leftIcon={<ExternalLink className="h-3 w-3" />}>
                      Submit
                    </Button>
                  )}
                  {['submitted', 'under_review'].includes(l.status) && (
                    <Button variant="outline" size="sm" onClick={() => updateLicense(l.id, { status: 'approved' })} leftIcon={<CheckCircle className="h-3 w-3" />} className="text-green-600 hover:bg-green-50">
                      Approve
                    </Button>
                  )}
                  {['submitted', 'under_review'].includes(l.status) && (
                    <Button variant="ghost" size="sm" onClick={() => updateLicense(l.id, { status: 'denied', denial_reason: prompt('Denial reason:') })} leftIcon={<XCircle className="h-3 w-3" />} className="text-red-600 hover:bg-red-50">
                      Deny
                    </Button>
                  )}
                  {l.status === 'approved' && (
                    <Button variant="ghost" size="sm" leftIcon={<Database className="h-3 w-3" />}>
                      Record Usage
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {licenses.length < licTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchLicenses(licPage + 1)} isLoading={licensesLoading}>
                Load More ({licenses.length} / {licTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderCustoms = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Customs Entries</h2>
          <p className="mt-1 text-sm text-text-muted">Manage customs declarations, duties, and compliance</p>
        </div>
        <Button onClick={() => { resetCustForm(); setCreateCustModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          New Entry
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Types"
            value={custFilters.entry_type}
            options={CUSTOMS_ENTRY_TYPES}
            onChange={(e) => setCustFilters({ ...custFilters, entry_type: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Statuses"
            value={custFilters.status}
            options={CUSTOMS_ENTRY_STATUSES.map((s) => ({ value: s, label: s.replace(/_/g, ' ') }))}
            onChange={(e) => setCustFilters({ ...custFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {customsLoading && customs.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : customs.length === 0 ? (
        <EmptyState
          icon={<Globe className="h-8 w-8 text-text-light" />}
          title="No customs entries"
          description="Create customs entries for import shipments."
        />
      ) : (
        <div className="space-y-4">
          {customs.map((c) => (
            <Card key={c.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{c.entry_number}</h3>
                    <Badge variant={getStatusBadgeVariant(c.status)}>{c.status.replace(/_/g, ' ')}</Badge>
                    <Badge variant="secondary">{c.entry_type}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    {c.shipment && <span>Shipment: <strong className="text-text">{c.shipment.tracking_number}</strong></span>}
                    <span>Value: <strong className="text-text">{money(c.entered_value, c.currency)}</strong></span>
                    <span>Duty: <strong className="text-text">{money(c.duty_amount, c.currency)}</strong></span>
                    <span>Total: <strong className="text-text">{money(c.total_landed_cost, c.currency)}</strong></span>
                    <span>Port: {c.port_of_entry || '—'}</span>
                    <span>Entry Date: {dateLabel(c.entry_date)}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  {['pre_filed', 'filed'].includes(c.status) && (
                    <Button variant="outline" size="sm" onClick={() => updateCustomsEntry(c.id, 'accepted')} leftIcon={<CheckCircle className="h-3 w-3" />}>Accept</Button>
                  )}
                  {c.status === 'accepted' && (
                    <Button variant="outline" size="sm" onClick={() => updateCustomsEntry(c.id, 'cleared')} leftIcon={<ExternalLink className="h-3 w-3" />}>Release</Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {customs.length < custTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchCustoms(custPage + 1)} isLoading={customsLoading}>
                Load More ({customs.length} / {custTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderOriginRules = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Rules of Origin</h2>
          <p className="mt-1 text-sm text-text-muted">Define origin criteria for preferential trade agreements</p>
        </div>
        <Button onClick={() => { resetOriginForm(); setCreateOriginModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          Add Rule
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Input
            placeholder="Agreement"
            value={originFilters.agreement}
            onChange={(e) => setOriginFilters({ ...originFilters, agreement: e.target.value })}
            leftIcon={<Search className="h-4 w-4" />}
            className="w-40"
          />
          <Select
            placeholder="All Rule Types"
            value={originFilters.rule_type}
            options={ORIGIN_RULE_TYPES}
            onChange={(e) => setOriginFilters({ ...originFilters, rule_type: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {originLoading && originRules.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : originRules.length === 0 ? (
        <EmptyState
          icon={<Flag className="h-8 w-8 text-text-light" />}
          title="No origin rules"
          description="Define rules of origin for your trade agreements."
        />
      ) : (
        <div className="space-y-4">
          {originRules.map((r) => (
            <Card key={r.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{r.product?.name || r.product_id}</h3>
                    <Badge variant="secondary">HS: {r.hs_code}</Badge>
                    <Badge variant="info">{r.agreement}</Badge>
                    <Badge variant="warning">{r.rule_type.replace(/_/g, ' ')}</Badge>
                    {!r.is_active && <Badge variant="secondary">Inactive</Badge>}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    {r.minimum_value_percentage && <span>Min Value: <strong className="text-text">{r.minimum_value_percentage}%</strong></span>}
                    <span>Effective: {dateLabel(r.effective_date)}</span>
                    {r.expiration_date && <span>Expires: {dateLabel(r.expiration_date)}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  <Button variant="ghost" size="sm" leftIcon={<Edit className="h-3 w-3" />}>Edit</Button>
                </div>
              </div>
            </Card>
          ))}

          {originRules.length < originTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchOriginRules(originPage + 1)} isLoading={originLoading}>
                Load More ({originRules.length} / {originTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderAgreements = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Trade Agreements</h2>
          <p className="mt-1 text-sm text-text-muted">Manage free trade agreements and preferential arrangements</p>
        </div>
        <Button onClick={() => { resetAgreeForm(); setCreateAgreeModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          Add Agreement
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Input
            placeholder="Partner Country"
            value={agreeFilters.partner_country}
            onChange={(e) => setAgreeFilters({ ...agreeFilters, partner_country: e.target.value })}
            leftIcon={<Search className="h-4 w-4" />}
            className="w-40"
          />
          <Select
            placeholder="All Types"
            value={agreeFilters.agreement_type}
            options={TRADE_AGREEMENT_TYPES}
            onChange={(e) => setAgreeFilters({ ...agreeFilters, agreement_type: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {agreementsLoading && agreements.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : agreements.length === 0 ? (
        <EmptyState
          icon={<Globe className="h-8 w-8 text-text-light" />}
          title="No trade agreements"
          description="Add trade agreements to claim preferential duties."
        />
      ) : (
        <div className="space-y-4">
          {agreements.map((a) => (
            <Card key={a.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{a.name}</h3>
                    <Badge variant="secondary">{a.agreement_code}</Badge>
                    <Badge variant="info">{a.agreement_type}</Badge>
                    <Badge variant="secondary">{a.partner_country}</Badge>
                    {!a.is_active && <Badge variant="secondary">Inactive</Badge>}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Effective: {dateLabel(a.effective_date)}</span>
                    {a.expiration_date && <span>Expires: {dateLabel(a.expiration_date)}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  <Button variant="ghost" size="sm" leftIcon={<Edit className="h-3 w-3" />}>Edit</Button>
                </div>
              </div>
            </Card>
          ))}

          {agreements.length < agreeTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchAgreements(agreePage + 1)} isLoading={agreementsLoading}>
                Load More ({agreements.length} / {agreeTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderAudits = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Compliance Audits</h2>
          <p className="mt-1 text-sm text-text-muted">Schedule and track trade compliance audits</p>
        </div>
        <Button onClick={() => { resetAuditForm(); setCreateAuditModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          New Audit
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Types"
            value={auditFilters.audit_type}
            options={AUDIT_TYPES}
            onChange={(e) => setAuditFilters({ ...auditFilters, audit_type: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Statuses"
            value={auditFilters.status}
            options={AUDIT_STATUSES.map((s) => ({ value: s, label: s.replace(/_/g, ' ') }))}
            onChange={(e) => setAuditFilters({ ...auditFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {auditsLoading && audits.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : audits.length === 0 ? (
        <EmptyState
          icon={<Gavel className="h-8 w-8 text-text-light" />}
          title="No audits"
          description="Schedule compliance audits to ensure regulatory adherence."
        />
      ) : (
        <div className="space-y-4">
          {audits.map((a) => (
            <Card key={a.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{a.audit_number}</h3>
                    <Badge variant={getStatusBadgeVariant(a.status)}>{a.status.replace(/_/g, ' ')}</Badge>
                    <Badge variant="info">{a.audit_type.replace(/_/g, ' ')}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>{a.title}</span>
                    <span>Lead: <strong className="text-text">{a.lead_auditor?.user?.name || '—'}</strong></span>
                    <span>Planned: {dateLabel(a.planned_start_date)} - {dateLabel(a.planned_end_date)}</span>
                    {a.actual_start_date && <span>Actual: {dateLabel(a.actual_start_date)} - {dateLabel(a.actual_end_date)}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  {a.status === 'planned' && (
                    <Button variant="outline" size="sm" onClick={() => updateAudit(a.id, 'in_progress')} leftIcon={<Clock className="h-3 w-3" />}>Start</Button>
                  )}
                  {a.status === 'in_progress' && (
                    <Button variant="outline" size="sm" onClick={() => updateAudit(a.id, 'completed')} leftIcon={<CheckCircle className="h-3 w-3" />}>Complete</Button>
                  )}
                  {a.status === 'completed' && (
                    <Button variant="ghost" size="sm" onClick={() => addAuditFinding(a.id)} leftIcon={<FileText className="h-3 w-3" />}>Add Findings</Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {audits.length < auditTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchAudits(auditPage + 1)} isLoading={auditsLoading}>
                Load More ({audits.length} / {auditTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderClaims = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Preference Claims</h2>
          <p className="mt-1 text-sm text-text-muted">Claim preferential duties under trade agreements</p>
        </div>
        <Button onClick={() => { resetClaimForm(); setCreateClaimModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          New Claim
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Statuses"
            value={claimsFilters.status}
            options={PREFERENCE_CLAIM_STATUSES.map((s) => ({ value: s, label: s }))}
            onChange={(e) => setClaimsFilters({ ...claimsFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {claimsLoading && claims.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : claims.length === 0 ? (
        <EmptyState
          icon={<Award className="h-8 w-8 text-text-light" />}
          title="No preference claims"
          description="Submit claims to save on import duties."
        />
      ) : (
        <div className="space-y-4">
          {claims.map((c) => (
            <Card key={c.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{c.claim_number}</h3>
                    <Badge variant={getStatusBadgeVariant(c.status)}>{c.status}</Badge>
                    <Badge variant="secondary">{c.trade_agreement?.agreement_code}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Product: <strong className="text-text">{c.product?.name || c.product_id}</strong></span>
                    <span>Claimed: <strong className="text-text">{money(c.claimed_value)}</strong></span>
                    <span>Duty Saved: <strong className="text-text">{money(c.duty_saved)}</strong></span>
                    <span>MFN: {c.mfn_rate}% → Pref: {c.preferential_rate}%</span>
                    {c.claim_date && <span>Claimed: {dateLabel(c.claim_date)}</span>}
                    {c.verification_date && <span>Verified: {dateLabel(c.verification_date)}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  {c.status === 'pending' && (
                    <Button variant="outline" size="sm" onClick={() => verifyPreferenceClaim(c.id)} leftIcon={<CheckCircle className="h-3 w-3" />}>Verify</Button>
                  )}
                  {c.status === 'claimed' && (
                    <Button variant="outline" size="sm" onClick={() => verifyPreferenceClaim(c.id)} leftIcon={<Clock className="h-3 w-3" />}>Verify</Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {claims.length < claimsTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchClaims(claimsPage + 1)} isLoading={claimsLoading}>
                Load More ({claims.length} / {claimsTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-text">Trade Compliance</h1>
          <p className="mt-1 text-sm text-text-muted">Sanctions screening, export controls, customs, origin rules, and trade agreements</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="screenings">Screenings</TabsTrigger>
          <TabsTrigger value="classifications">Classifications</TabsTrigger>
          <TabsTrigger value="licenses">Licenses</TabsTrigger>
          <TabsTrigger value="customs">Customs</TabsTrigger>
        </TabsList>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="origin">Origin Rules</TabsTrigger>
          <TabsTrigger value="agreements">Agreements</TabsTrigger>
          <TabsTrigger value="audits">Audits</TabsTrigger>
          <TabsTrigger value="claims">Claims</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard">{renderDashboard()}</TabsContent>
        <TabsContent value="screenings">{renderScreenings()}</TabsContent>
        <TabsContent value="classifications">{renderClassifications()}</TabsContent>
        <TabsContent value="licenses">{renderLicenses()}</TabsContent>
        <TabsContent value="customs">{renderCustoms()}</TabsContent>
        <TabsContent value="origin">{renderOriginRules()}</TabsContent>
        <TabsContent value="agreements">{renderAgreements()}</TabsContent>
        <TabsContent value="audits">{renderAudits()}</TabsContent>
        <TabsContent value="claims">{renderClaims()}</TabsContent>
      </Tabs>

      {/* Modals */}
      <Modal isOpen={createScreenModal} onClose={() => setCreateScreenModal(false)} title="Create Screening" size="lg">
        <form onSubmit={createScreening} className="space-y-4">
          <Select
            label="Screening Type"
            required
            value={screenForm.screening_type}
            options={SCREENING_TYPES}
            onChange={(e) => setScreenForm({ ...screenForm, screening_type: e.target.value })}
          />
          <Input
            label="Entity Type"
            value={screenForm.screened_entity_type}
            onChange={(e) => setScreenForm({ ...screenForm, screened_entity_type: e.target.value })}
            required
          />
          <Input
            label="Entity ID"
            value={screenForm.screened_entity_id}
            onChange={(e) => setScreenForm({ ...screenForm, screened_entity_id: e.target.value })}
            required
          />
          <Input
            label="Entity Name"
            value={screenForm.screened_entity_name}
            onChange={(e) => setScreenForm({ ...screenForm, screened_entity_name: e.target.value })}
            required
          />
          <Input
            label="Entity Address"
            value={screenForm.screened_entity_address}
            onChange={(e) => setScreenForm({ ...screenForm, screened_entity_address: e.target.value })}
          />
          <Input
            label="Entity Country"
            value={screenForm.screened_entity_country}
            onChange={(e) => setScreenForm({ ...screenForm, screened_entity_country: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateScreenModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Screening</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={screenTransactionModal} onClose={() => setScreenTransactionModal(false)} title="Screen Transaction" size="lg">
        <form onSubmit={screenTransaction} className="space-y-4">
          <Input
            label="Purchase Order ID"
            value={screenTxnForm.purchase_order_id}
            onChange={(e) => setScreenTxnForm({ ...screenTxnForm, purchase_order_id: e.target.value })}
            required
          />
          <Input
            label="Shipment ID (Optional)"
            value={screenTxnForm.shipment_id}
            onChange={(e) => setScreenTxnForm({ ...screenTxnForm, shipment_id: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setScreenTransactionModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Screen Transaction</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createClassModal} onClose={() => setCreateClassModal(false)} title="Add Product Classification" size="xl">
        <form onSubmit={createClassification} className="space-y-4">
          <Input label="Product ID" value={classForm.product_id} onChange={(e) => setClassForm({ ...classForm, product_id: e.target.value })} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="HS Code" value={classForm.hs_code} onChange={(e) => setClassForm({ ...classForm, hs_code: e.target.value })} required />
            <Input label="HS Description" value={classForm.hs_description} onChange={(e) => setClassForm({ ...classForm, hs_description: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="ECCN" value={classForm.eccn} onChange={(e) => setClassForm({ ...classForm, eccn: e.target.value })} />
            <Input label="ECCN Description" value={classForm.eccn_description} onChange={(e) => setClassForm({ ...classForm, eccn_description: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="USML Category" value={classForm.usml_category} onChange={(e) => setClassForm({ ...classForm, usml_category: e.target.value })} />
            <Input label="EU Dual Use Code" value={classForm.eu_dual_use_code} onChange={(e) => setClassForm({ ...classForm, eu_dual_use_code: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Wassenaar Code" value={classForm.wassennaar_code} onChange={(e) => setClassForm({ ...classForm, wassennaar_code: e.target.value })} />
            <Input label="Customs Tariff Number" value={classForm.customs_tariff_number} onChange={(e) => setClassForm({ ...classForm, customs_tariff_number: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Duty Rate %" type="number" step="0.01" value={classForm.customs_duty_rate} onChange={(e) => setClassForm({ ...classForm, customs_duty_rate: e.target.value })} />
            <Input label="Duty Currency" value={classForm.duty_currency} onChange={(e) => setClassForm({ ...classForm, duty_currency: e.target.value })} maxLength={3} />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="is_duty_free" checked={classForm.is_duty_free} onChange={(e) => setClassForm({ ...classForm, is_duty_free: e.target.checked })} />
            <label htmlFor="is_duty_free">Duty Free</label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateClassModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Add Classification</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createLicModal} onClose={() => setCreateLicModal(false)} title="New Export License" size="xl">
        <form onSubmit={createLicense} className="space-y-4">
          <Select
            label="License Type"
            required
            value={licForm.license_type}
            options={LICENSE_TYPES}
            onChange={(e) => setLicForm({ ...licForm, license_type: e.target.value })}
          />
          <Input label="Product ID" value={licForm.product_id} onChange={(e) => setLicForm({ ...licForm, product_id: e.target.value })} required />
          <Input label="Product Variant ID (Optional)" value={licForm.product_variant_id} onChange={(e) => setLicForm({ ...licForm, product_variant_id: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Quantity" type="number" step="0.01" value={licForm.quantity} onChange={(e) => setLicForm({ ...licForm, quantity: e.target.value })} required />
            <Input label="Unit of Measure" value={licForm.unit_of_measure} onChange={(e) => setLicForm({ ...licForm, unit_of_measure: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Value" type="number" step="0.01" value={licForm.value} onChange={(e) => setLicForm({ ...licForm, value: e.target.value })} required />
            <Input label="Currency" value={licForm.currency} onChange={(e) => setLicForm({ ...licForm, currency: e.target.value })} maxLength={3} />
          </div>
          <Input label="End User Name" value={licForm.end_user_name} onChange={(e) => setLicForm({ ...licForm, end_user_name: e.target.value })} />
          <Input label="End User Address" value={licForm.end_user_address} onChange={(e) => setLicForm({ ...licForm, end_user_address: e.target.value })} />
          <Input label="End User Country" value={licForm.end_user_country} onChange={(e) => setLicForm({ ...licForm, end_user_country: e.target.value })} />
          <Input label="End Use" value={licForm.end_use} onChange={(e) => setLicForm({ ...licForm, end_use: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Issue Date" type="date" value={licForm.issue_date} onChange={(e) => setLicForm({ ...licForm, issue_date: e.target.value })} required />
            <Input label="Expiration Date" type="date" value={licForm.expiration_date} onChange={(e) => setLicForm({ ...licForm, expiration_date: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateLicModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create License</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createCustModal} onClose={() => setCreateCustModal(false)} title="New Customs Entry" size="xl">
        <form onSubmit={createCustoms} className="space-y-4">
          <Select
            label="Entry Type"
            required
            value={custForm.entry_type}
            options={CUSTOMS_ENTRY_TYPES}
            onChange={(e) => setCustForm({ ...custForm, entry_type: e.target.value })}
          />
          <Input label="Shipment ID (Optional)" value={custForm.shipment_id} onChange={(e) => setCustForm({ ...custForm, shipment_id: e.target.value })} />
          <Input label="Purchase Order ID (Optional)" value={custForm.purchase_order_id} onChange={(e) => setCustForm({ ...custForm, purchase_order_id: e.target.value })} />
          <Input label="Importer Name" value={custForm.importer_name} onChange={(e) => setCustForm({ ...custForm, importer_name: e.target.value })} />
          <Input label="Broker Name" value={custForm.broker_name} onChange={(e) => setCustForm({ ...custForm, broker_name: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Entry Date" type="date" value={custForm.entry_date} onChange={(e) => setCustForm({ ...custForm, entry_date: e.target.value })} required />
            <Input label="Arrival Date" type="date" value={custForm.arrival_date} onChange={(e) => setCustForm({ ...custForm, arrival_date: e.target.value })} />
          </div>
          <Input label="Port of Entry" value={custForm.port_of_entry} onChange={(e) => setCustForm({ ...custForm, port_of_entry: e.target.value })} />
          <Input label="Country of Origin" value={custForm.country_of_origin} onChange={(e) => setCustForm({ ...custForm, country_of_origin: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Entered Value" type="number" step="0.01" value={custForm.entered_value} onChange={(e) => setCustForm({ ...custForm, entered_value: e.target.value })} required />
            <Input label="Currency" value={custForm.currency} onChange={(e) => setCustForm({ ...custForm, currency: e.target.value })} maxLength={3} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Duty Amount" type="number" step="0.01" value={custForm.duty_amount} onChange={(e) => setCustForm({ ...custForm, duty_amount: e.target.value })} />
            <Input label="Tax Amount" type="number" step="0.01" value={custForm.tax_amount} onChange={(e) => setCustForm({ ...custForm, tax_amount: e.target.value })} />
            <Input label="Fee Amount" type="number" step="0.01" value={custForm.fee_amount} onChange={(e) => setCustForm({ ...custForm, fee_amount: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateCustModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Entry</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createOriginModal} onClose={() => setCreateOriginModal(false)} title="Add Rule of Origin" size="xl">
        <form onSubmit={createOriginRule} className="space-y-4">
          <Input label="Product ID" value={originForm.product_id} onChange={(e) => setOriginForm({ ...originForm, product_id: e.target.value })} required />
          <Input label="HS Code" value={originForm.hs_code} onChange={(e) => setOriginForm({ ...originForm, hs_code: e.target.value })} required />
          <Input label="Agreement" value={originForm.agreement} onChange={(e) => setOriginForm({ ...originForm, agreement: e.target.value })} required />
          <Select
            label="Rule Type"
            required
            value={originForm.rule_type}
            options={ORIGIN_RULE_TYPES}
            onChange={(e) => setOriginForm({ ...originForm, rule_type: e.target.value })}
          />
          <Input label="Rule Description" value={originForm.rule_description} onChange={(e) => setOriginForm({ ...originForm, rule_description: e.target.value })} />
          <Input label="Minimum Value %" type="number" step="0.01" min={0} max={100} value={originForm.minimum_value_percentage} onChange={(e) => setOriginForm({ ...originForm, minimum_value_percentage: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Effective Date" type="date" value={originForm.effective_date} onChange={(e) => setOriginForm({ ...originForm, effective_date: e.target.value })} required />
            <Input label="Expiration Date" type="date" value={originForm.expiration_date} onChange={(e) => setOriginForm({ ...originForm, expiration_date: e.target.value })} />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="is_active_origin" checked={originForm.is_active} onChange={(e) => setOriginForm({ ...originForm, is_active: e.target.checked })} />
            <label htmlFor="is_active_origin">Active</label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOriginModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Add Rule</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createAgreeModal} onClose={() => setCreateAgreeModal(false)} title="Add Trade Agreement" size="xl">
        <form onSubmit={createAgreement} className="space-y-4">
          <Input label="Agreement Code" value={agreeForm.agreement_code} onChange={(e) => setAgreeForm({ ...agreeForm, agreement_code: e.target.value })} required />
          <Input label="Name" value={agreeForm.name} onChange={(e) => setAgreeForm({ ...agreeForm, name: e.target.value })} required />
          <Input label="Description" value={agreeForm.description} onChange={(e) => setAgreeForm({ ...agreeForm, description: e.target.value })} />
          <Select
            label="Agreement Type"
            required
            value={agreeForm.agreement_type}
            options={TRADE_AGREEMENT_TYPES}
            onChange={(e) => setAgreeForm({ ...agreeForm, agreement_type: e.target.value })}
          />
          <Input label="Partner Country" value={agreeForm.partner_country} onChange={(e) => setAgreeForm({ ...agreeForm, partner_country: e.target.value })} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Effective Date" type="date" value={agreeForm.effective_date} onChange={(e) => setAgreeForm({ ...agreeForm, effective_date: e.target.value })} required />
            <Input label="Expiration Date" type="date" value={agreeForm.expiration_date} onChange={(e) => setAgreeForm({ ...agreeForm, expiration_date: e.target.value })} />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="is_active_agree" checked={agreeForm.is_active} onChange={(e) => setAgreeForm({ ...agreeForm, is_active: e.target.checked })} />
            <label htmlFor="is_active_agree">Active</label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateAgreeModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Add Agreement</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createAuditModal} onClose={() => setCreateAuditModal(false)} title="New Compliance Audit" size="xl">
        <form onSubmit={createAudit} className="space-y-4">
          <Input label="Title" value={auditForm.title} onChange={(e) => setAuditForm({ ...auditForm, title: e.target.value })} required />
          <Input label="Description" value={auditForm.description} onChange={(e) => setAuditForm({ ...auditForm, description: e.target.value })} />
          <Select
            label="Audit Type"
            required
            value={auditForm.audit_type}
            options={AUDIT_TYPES}
            onChange={(e) => setAuditForm({ ...auditForm, audit_type: e.target.value })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Planned Start Date" type="date" value={auditForm.planned_start_date} onChange={(e) => setAuditForm({ ...auditForm, planned_start_date: e.target.value })} required />
            <Input label="Planned End Date" type="date" value={auditForm.planned_end_date} onChange={(e) => setAuditForm({ ...auditForm, planned_end_date: e.target.value })} />
          </div>
          <Input label="Lead Auditor ID (Optional)" value={auditForm.lead_auditor_id} onChange={(e) => setAuditForm({ ...auditForm, lead_auditor_id: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateAuditModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Audit</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createClaimModal} onClose={() => setCreateClaimModal(false)} title="New Preference Claim" size="xl">
        <form onSubmit={createClaim} className="space-y-4">
          <Input label="Trade Agreement ID" value={claimForm.trade_agreement_id} onChange={(e) => setClaimForm({ ...claimForm, trade_agreement_id: e.target.value })} required />
          <Input label="Product ID" value={claimForm.product_id} onChange={(e) => setClaimForm({ ...claimForm, product_id: e.target.value })} required />
          <Input label="HS Code (Optional)" value={claimForm.hs_code} onChange={(e) => setClaimForm({ ...claimForm, hs_code: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Claimed Value" type="number" step="0.01" value={claimForm.claimed_value} onChange={(e) => setClaimForm({ ...claimForm, claimed_value: e.target.value })} required />
            <Input label="MFN Rate %" type="number" step="0.01" value={claimForm.mfn_rate} onChange={(e) => setClaimForm({ ...claimForm, mfn_rate: e.target.value })} required />
          </div>
          <Input label="Preferential Rate %" type="number" step="0.01" value={claimForm.preferential_rate} onChange={(e) => setClaimForm({ ...claimForm, preferential_rate: e.target.value })} required />
          <Input label="Claim Date" type="date" value={claimForm.claim_date} onChange={(e) => setClaimForm({ ...claimForm, claim_date: e.target.value })} required />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateClaimModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Claim</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
