'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import {
  ShieldCheck,
  ShieldAlert,
  Globe2,
  FileBadge,
  ScrollText,
  Radar,
  RefreshCw,
  Search,
  Plus,
  Download,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Ban,
  Scale,
} from '@/components/icons/lucide-fallback';
import { api } from '@/lib/api';
import { toast } from 'sonner';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Summary {
  lists: { total: number; active: number; parties: number };
  screenings: {
    total: number;
    pending: number;
    potential_match: number;
    confirmed_match: number;
    cleared: number;
    false_positive: number;
    escalated: number;
  };
  licenses: {
    total: number;
    draft: number;
    submitted: number;
    under_review: number;
    approved: number;
    denied: number;
    expiring_soon: number;
    expired: number;
  };
  classifications: { total: number; controlled: number };
  certificates: { total: number; valid: number; expired: number; pending_verification: number };
  countries: { total: number; embargoed: number; high_or_extreme: number };
  exposure: {
    open_high_risk_screenings: number;
    blocked_countries: string[];
    licenses_expiring_in_30_days: number;
    unresolved_matches: number;
  };
}

interface ScreeningListRecord {
  id: string;
  list_type: string;
  list_name: string;
  source_url: string | null;
  record_count: number;
  is_active: boolean;
  last_updated: string | null;
}

interface DeniedParty {
  id: string;
  list_type: string;
  name: string;
  aliases: string[] | null;
  address: string | null;
  country: string | null;
  id_numbers: string | null;
  is_active: boolean;
}

interface ScreeningResult {
  id: string;
  screened_entity_type: string;
  screened_entity_id: string | null;
  screened_name: string;
  disposition: string;
  match_score: number | null;
  match_type: string | null;
  matched_party_id: string | null;
  matched_fields: Array<{ field: string; value: string; matched_value: string; score: number }> | null;
  resolution_notes: string | null;
  resolved_at: string | null;
  created_at: string;
}

interface Match {
  party_id: string;
  party_name: string;
  list_type?: string;
  score: number;
  match_type: string;
  matched_fields: Array<{ field: string; value: string; matched_value: string; score: number }>;
}

interface Classification {
  id: string;
  product_name: string;
  classification: string;
  eccn: string | null;
  usml_category: string | null;
  description: string | null;
  is_active: boolean;
}

interface License {
  id: string;
  license_number: string;
  status: string;
  license_type: string;
  description: string;
  commodity_details: Array<{ eccn?: string; description: string; quantity?: string; value_usd?: number }>;
  parties: Record<string, any>;
  issue_date: string | null;
  expiry_date: string | null;
  denial_reason: string | null;
  created_at: string;
}

interface Certificate {
  id: string;
  type: string;
  certificate_number: string;
  issuing_authority: string;
  issuing_country: string;
  issue_date: string;
  expiry_date: string;
  end_user_name: string | null;
  status: string;
}

interface CountryRisk {
  id: string;
  country_code: string;
  country_name: string;
  risk_level: string;
  sanctions_programs: string[] | null;
  is_embargoed: boolean;
  requires_license: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const LIST_TYPES = [
  'sdn',
  'dpl',
  'ue',
  'el',
  'meu',
  'fse',
  'nonprolif',
  'ssi',
  'eu_sanctions',
  'uk_sanctions',
  'un_sanctions',
  'custom',
];

const DISPOSITIONS = [
  'clear',
  'potential_match',
  'confirmed_match',
  'false_positive',
  'escalated',
];

const CLASSIFICATIONS = ['EAR99', 'CCL', 'ITAR', 'NUCLEAR', 'CHEMICAL', 'BIOLGICAL'];
const CERTIFICATE_TYPES = ['end_user', 'end_use', 'ultimate_consignee', 'intermediate_consignee'];
const LICENSE_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'approved',
  'denied',
  'expired',
  'revoked',
];

const dispositionBadge: Record<string, string> = {
  clear: 'bg-emerald-100 text-emerald-800',
  pending: 'bg-slate-100 text-slate-800',
  potential_match: 'bg-amber-100 text-amber-800',
  confirmed_match: 'bg-red-100 text-red-800',
  false_positive: 'bg-slate-100 text-slate-600',
  escalated: 'bg-purple-100 text-purple-800',
};

const riskBadge: Record<string, string> = {
  low: 'bg-emerald-100 text-emerald-800',
  medium: 'bg-amber-100 text-amber-800',
  high: 'bg-orange-100 text-orange-800',
  extreme: 'bg-red-100 text-red-800',
  embargoed: 'bg-red-200 text-red-900',
};

function apiErrorMessage(error: any, fallback: string): string {
  const message = error?.response?.data?.message ?? error?.response?.data?.error;
  if (Array.isArray(message)) return message.join(', ');
  if (typeof message === 'string' && message.trim()) return message;
  return error?.message || fallback;
}

function formatDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString().slice(0, 10);
}

function StatCard({
  label,
  value,
  hint,
  tone = 'default',
  icon: Icon,
}: {
  label: string;
  value: number | string;
  hint?: string;
  tone?: 'default' | 'danger' | 'warn' | 'good';
  icon?: React.ComponentType<{ className?: string }>;
}) {
  const toneClass =
    tone === 'danger'
      ? 'text-red-600'
      : tone === 'warn'
        ? 'text-amber-600'
        : tone === 'good'
          ? 'text-emerald-600'
          : 'text-slate-900';
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          {Icon ? <Icon className="h-4 w-4 text-muted-foreground" /> : null}
        </div>
        <p className={`mt-2 text-2xl font-semibold ${toneClass}`}>{value}</p>
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function TradeCompliancePage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [lists, setLists] = useState<ScreeningListRecord[]>([]);
  const [parties, setParties] = useState<DeniedParty[]>([]);
  const [screenings, setScreenings] = useState<ScreeningResult[]>([]);
  const [classifications, setClassifications] = useState<Classification[]>([]);
  const [licenses, setLicenses] = useState<License[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [countries, setCountries] = useState<CountryRisk[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dispositionFilter, setDispositionFilter] = useState('all');
  const [partySearch, setPartySearch] = useState('');

  const [screenOpen, setScreenOpen] = useState(false);
  const [screenForm, setScreenForm] = useState({
    name: '',
    aliases: '',
    address: '',
    country: '',
    id_numbers: '',
    screened_entity_type: 'supplier',
  });
  const [screenMatches, setScreenMatches] = useState<Match[] | null>(null);

  const [partyOpen, setPartyOpen] = useState(false);
  const [partyForm, setPartyForm] = useState({
    name: '',
    list_type: 'sdn',
    aliases: '',
    address: '',
    country: '',
    id_numbers: '',
  });

  const [licenseOpen, setLicenseOpen] = useState(false);
  const [licenseForm, setLicenseForm] = useState({
    license_type: 'SGL',
    description: '',
    eccn: '',
    commodity_description: '',
    quantity: '',
    value_usd: '',
    exporter: '',
    ultimate_consignee: '',
    end_user: '',
    issue_date: '',
    expiry_date: '',
    conditions: '',
  });

  const [classificationOpen, setClassificationOpen] = useState(false);
  const [classificationForm, setClassificationForm] = useState({
    product_name: '',
    classification: 'CCL',
    eccn: '',
    description: '',
  });

  const [certificateOpen, setCertificateOpen] = useState(false);
  const [certificateForm, setCertificateForm] = useState({
    type: 'end_user',
    certificate_number: '',
    issuing_authority: '',
    issuing_country: '',
    issue_date: '',
    expiry_date: '',
    end_user_name: '',
    end_use_description: '',
  });

  const [countryOpen, setCountryOpen] = useState(false);
  const [countryForm, setCountryForm] = useState({
    country_code: '',
    country_name: '',
    risk_level: 'medium',
    sanctions_programs: '',
    is_embargoed: false,
    requires_license: false,
  });

  const [lookup, setLookup] = useState({ product_name: '', destination_country: '' });
  const [lookupResult, setLookupResult] = useState<any>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [summaryRes, listsRes, partiesRes, screeningsRes, classRes, licRes, certRes, countryRes] =
        await Promise.all([
          api.get('/private/trade-compliance/summary'),
          api.get('/private/trade-compliance/lists'),
          api.get('/private/trade-compliance/denied-parties', { params: { limit: 200 } }),
          api.get('/private/trade-compliance/screenings', { params: { limit: 200 } }),
          api.get('/private/trade-compliance/classifications'),
          api.get('/private/trade-compliance/licenses', { params: { limit: 200 } }),
          api.get('/private/trade-compliance/certificates'),
          api.get('/private/trade-compliance/countries'),
        ]);
      setSummary(summaryRes.data);
      setLists(listsRes.data);
      setParties(partiesRes.data?.parties ?? []);
      setScreenings(screeningsRes.data?.screenings ?? []);
      setClassifications(classRes.data ?? []);
      setLicenses(licRes.data?.licenses ?? []);
      setCertificates(certRes.data ?? []);
      setCountries(countryRes.data ?? []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load trade compliance data'));
    } finally {
      setLoading(false);
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredScreenings = useMemo(
    () =>
      dispositionFilter === 'all'
        ? screenings
        : screenings.filter((s) => s.disposition === dispositionFilter),
    [screenings, dispositionFilter],
  );

  const filteredParties = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    if (!q) return parties;
    return parties.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.country ?? '').toLowerCase().includes(q) ||
        (p.aliases ?? []).some((a) => a.toLowerCase().includes(q)),
    );
  }, [parties, partySearch]);

  const runScreen = async () => {
    if (!screenForm.name.trim()) {
      toast.error('A party name is required');
      return;
    }
    setBusy(true);
    try {
      const res = await api.post('/private/trade-compliance/screen', {
        name: screenForm.name.trim(),
        aliases: screenForm.aliases
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean),
        address: screenForm.address.trim() || undefined,
        country: screenForm.country.trim() || undefined,
        id_numbers: screenForm.id_numbers.trim() || undefined,
        screened_entity_type: screenForm.screened_entity_type,
      });
      const data = res.data;
      setScreenMatches(data.matches ?? []);
      toast.success(
        `Screening complete — disposition: ${data.disposition} (top score ${data.top_score ?? 0}%)`,
      );
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Screening failed'));
    } finally {
      setBusy(false);
    }
  };

  const resolveScreening = async (id: string, disposition: string) => {
    const notes =
      disposition === 'false_positive' || disposition === 'confirmed_match'
        ? window.prompt('Resolution note (required for this disposition):') ?? ''
        : window.prompt('Resolution note (optional):') ?? '';
    if (disposition === 'false_positive' && !notes.trim()) {
      toast.error('A note is required to mark a false positive');
      return;
    }
    setBusy(true);
    try {
      await api.put(`/private/trade-compliance/screenings/${id}/resolve`, { disposition, notes });
      toast.success('Screening resolved');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to resolve screening'));
    } finally {
      setBusy(false);
    }
  };

  const addParty = async () => {
    if (!partyForm.name.trim()) {
      toast.error('A party name is required');
      return;
    }
    setBusy(true);
    try {
      await api.post('/private/trade-compliance/denied-parties', {
        name: partyForm.name.trim(),
        list_type: partyForm.list_type,
        aliases: partyForm.aliases.split(',').map((a) => a.trim()).filter(Boolean),
        address: partyForm.address.trim() || undefined,
        country: partyForm.country.trim() || undefined,
        id_numbers: partyForm.id_numbers.trim() || undefined,
      });
      toast.success('Denied party added');
      setPartyOpen(false);
      setPartyForm({ name: '', list_type: 'sdn', aliases: '', address: '', country: '', id_numbers: '' });
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to add denied party'));
    } finally {
      setBusy(false);
    }
  };

  const createLicense = async () => {
    if (!licenseForm.description.trim() || !licenseForm.commodity_description.trim()) {
      toast.error('Description and a commodity line are required');
      return;
    }
    setBusy(true);
    try {
      await api.post('/private/trade-compliance/licenses', {
        license_type: licenseForm.license_type,
        description: licenseForm.description.trim(),
        commodity_details: [
          {
            eccn: licenseForm.eccn.trim() || undefined,
            description: licenseForm.commodity_description.trim(),
            quantity: licenseForm.quantity.trim() || undefined,
            value_usd: licenseForm.value_usd ? Number(licenseForm.value_usd) : undefined,
          },
        ],
        parties: {
          exporter: licenseForm.exporter.trim(),
          ultimate_consignee: licenseForm.ultimate_consignee.trim(),
          end_user: licenseForm.end_user.trim(),
        },
        issue_date: licenseForm.issue_date || undefined,
        expiry_date: licenseForm.expiry_date || undefined,
        conditions: licenseForm.conditions.trim() || undefined,
      });
      toast.success('Export license drafted');
      setLicenseOpen(false);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to create export license'));
    } finally {
      setBusy(false);
    }
  };

  const transitionLicense = async (id: string, action: string) => {
    const denialReason =
      action === 'deny' ? window.prompt('Denial reason (required):') ?? '' : '';
    if (action === 'deny' && !denialReason.trim()) {
      toast.error('A denial reason is required');
      return;
    }
    const body: Record<string, string> = action === 'deny' ? { notes: denialReason } : {};
    setBusy(true);
    try {
      await api.put(`/private/trade-compliance/licenses/${id}/${action}`, body);
      toast.success(`License ${action}ed`);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'License action failed'));
    } finally {
      setBusy(false);
    }
  };

  const upsertClassification = async () => {
    if (!classificationForm.product_name.trim()) {
      toast.error('A product name is required');
      return;
    }
    setBusy(true);
    try {
      await api.post('/private/trade-compliance/classifications', {
        product_name: classificationForm.product_name.trim(),
        classification: classificationForm.classification,
        eccn: classificationForm.eccn.trim() || undefined,
        description: classificationForm.description.trim() || undefined,
      });
      toast.success('Classification saved');
      setClassificationOpen(false);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save classification'));
    } finally {
      setBusy(false);
    }
  };

  const createCertificate = async () => {
    if (!certificateForm.certificate_number.trim() || !certificateForm.issue_date || !certificateForm.expiry_date) {
      toast.error('Certificate number, issue date and expiry date are required');
      return;
    }
    setBusy(true);
    try {
      await api.post('/private/trade-compliance/certificates', {
        type: certificateForm.type,
        certificate_number: certificateForm.certificate_number.trim(),
        issuing_authority: certificateForm.issuing_authority.trim(),
        issuing_country: certificateForm.issuing_country.trim(),
        issue_date: certificateForm.issue_date,
        expiry_date: certificateForm.expiry_date,
        end_user_name: certificateForm.end_user_name.trim() || undefined,
        end_use_description: certificateForm.end_use_description.trim() || undefined,
      });
      toast.success('Certificate registered — pending verification');
      setCertificateOpen(false);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to register certificate'));
    } finally {
      setBusy(false);
    }
  };

  const verifyCertificate = async (id: string, status: string) => {
    setBusy(true);
    try {
      await api.put(`/private/trade-compliance/certificates/${id}/verify`, { status });
      toast.success(`Certificate marked ${status}`);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to verify certificate'));
    } finally {
      setBusy(false);
    }
  };

  const upsertCountry = async () => {
    if (!countryForm.country_code.trim() || !countryForm.country_name.trim()) {
      toast.error('Country code and name are required');
      return;
    }
    setBusy(true);
    try {
      await api.post('/private/trade-compliance/countries', {
        country_code: countryForm.country_code.trim().toUpperCase(),
        country_name: countryForm.country_name.trim(),
        risk_level: countryForm.risk_level,
        sanctions_programs: countryForm.sanctions_programs.split(',').map((s) => s.trim()).filter(Boolean),
        is_embargoed: countryForm.is_embargoed,
        requires_license: countryForm.requires_license,
      });
      toast.success('Country risk saved');
      setCountryOpen(false);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save country risk'));
    } finally {
      setBusy(false);
    }
  };

  const runLookup = async () => {
    if (!lookup.product_name.trim()) {
      toast.error('A product name is required');
      return;
    }
    setBusy(true);
    try {
      const res = await api.post('/private/trade-compliance/classifications/lookup', {
        product_name: lookup.product_name.trim(),
        destination_country: lookup.destination_country.trim().toUpperCase() || undefined,
      });
      setLookupResult(res.data);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Classification lookup failed'));
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    setBusy(true);
    try {
      const res = await api.get('/private/trade-compliance/screenings/export', {
        params: { limit: 500 },
        responseType: 'text',
      });
      const csv = typeof res.data === 'string' ? res.data : String(res.data ?? '');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `trade-compliance-screenings-${new Date().toISOString().slice(0, 10)}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success('Screening results exported');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Export failed'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <ShieldCheck className="h-6 w-6" />
            Trade Compliance & Export Control
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sanctions screening, export classification, licence lifecycle and country-risk governance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void load()} disabled={busy}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
          <Button variant="outline" onClick={() => void exportCsv()} disabled={busy}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
          <Button onClick={() => setScreenOpen(true)}>
            <Radar className="mr-2 h-4 w-4" />
            Screen a party
          </Button>
        </div>
      </div>

      {summary && summary.exposure.open_high_risk_screenings > 0 ? (
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Open sanctions exposure</AlertTitle>
          <AlertDescription>
            {summary.exposure.open_high_risk_screenings} screening result(s) require a disposition, and{' '}
            {summary.exposure.licenses_expiring_in_30_days} licence(s) expire within 30 days.
            {summary.exposure.blocked_countries.length
              ? ` Embargoed destinations: ${summary.exposure.blocked_countries.join(', ')}.`
              : ''}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Denied parties"
          value={summary?.lists.parties ?? 0}
          hint={`${summary?.lists.active ?? 0} active lists`}
          icon={ScrollText}
        />
        <StatCard
          label="Potential / confirmed"
          value={(summary?.screenings.potential_match ?? 0) + (summary?.screenings.confirmed_match ?? 0)}
          hint="Require a compliance disposition"
          tone="danger"
          icon={AlertTriangle}
        />
        <StatCard
          label="Approved licences"
          value={summary?.licenses.approved ?? 0}
          hint={`${summary?.licenses.expiring_soon ?? 0} expiring soon`}
          tone="warn"
          icon={FileBadge}
        />
        <StatCard
          label="Embargoed countries"
          value={summary?.countries.embargoed ?? 0}
          hint={`${summary?.countries.high_or_extreme ?? 0} high/extreme risk`}
          tone="danger"
          icon={Ban}
        />
      </div>

      <Tabs defaultValue="screenings">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="screenings">Screenings</TabsTrigger>
          <TabsTrigger value="parties">Denied parties</TabsTrigger>
          <TabsTrigger value="lists">Lists</TabsTrigger>
          <TabsTrigger value="classifications">Classifications</TabsTrigger>
          <TabsTrigger value="licenses">Licences</TabsTrigger>
          <TabsTrigger value="certificates">Certificates</TabsTrigger>
          <TabsTrigger value="countries">Country risk</TabsTrigger>
        </TabsList>

        {/* ----------------------------- SCREENINGS ----------------------------- */}
        <TabsContent value="screenings" className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Screening results</CardTitle>
                <CardDescription>
                  Every screening is persisted with its score, matched fields and resolution trail.
                </CardDescription>
              </div>
              <Select value={dispositionFilter} onValueChange={setDispositionFilter}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Disposition" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All dispositions</SelectItem>
                  {DISPOSITIONS.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d.replace(/_/g, ' ')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent>
              {filteredScreenings.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No screenings recorded yet. Use “Screen a party” to run the first check.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Party</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Disposition</TableHead>
                      <TableHead>Score</TableHead>
                      <TableHead>Match</TableHead>
                      <TableHead>Screened</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredScreenings.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-medium">{s.screened_name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {s.screened_entity_type}
                        </TableCell>
                        <TableCell>
                          <Badge className={dispositionBadge[s.disposition] ?? ''}>
                            {s.disposition.replace(/_/g, ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {s.match_score !== null && s.match_score !== undefined
                            ? `${Number(s.match_score).toFixed(1)}%`
                            : '—'}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {s.match_type ?? '—'}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatDate(s.created_at)}
                        </TableCell>
                        <TableCell className="space-x-2 text-right">
                          {s.disposition === 'potential_match' || s.disposition === 'pending' ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => void resolveScreening(s.id, 'confirmed_match')}
                              >
                                Confirm
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => void resolveScreening(s.id, 'false_positive')}
                              >
                                False positive
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={() => void resolveScreening(s.id, 'clear')}
                              >
                                Clear
                              </Button>
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {s.resolved_at ? `Resolved ${formatDate(s.resolved_at)}` : 'No action needed'}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* --------------------------- DENIED PARTIES --------------------------- */}
        <TabsContent value="parties" className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Denied parties</CardTitle>
                <CardDescription>
                  The population every screening is measured against.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    className="w-64 pl-8"
                    placeholder="Search name, alias or country"
                    value={partySearch}
                    onChange={(e) => setPartySearch(e.target.value)}
                  />
                </div>
                <Button onClick={() => setPartyOpen(true)}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add party
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>List</TableHead>
                    <TableHead>Aliases</TableHead>
                    <TableHead>Country</TableHead>
                    <TableHead>Address</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredParties.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{p.list_type}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {(p.aliases ?? []).join(', ') || '—'}
                      </TableCell>
                      <TableCell className="text-sm">{p.country ?? '—'}</TableCell>
                      <TableCell className="max-w-xs truncate text-sm text-muted-foreground">
                        {p.address ?? '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredParties.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                        No denied parties match the current filter.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ------------------------------- LISTS ------------------------------- */}
        <TabsContent value="lists">
          <Card>
            <CardHeader>
              <CardTitle>Screening lists</CardTitle>
              <CardDescription>
                The multilateral watchlists this organization screens against.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>List</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Records</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Last updated</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lists.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="font-medium">{l.list_name}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{l.list_type}</Badge>
                      </TableCell>
                      <TableCell className="tabular-nums">{l.record_count}</TableCell>
                      <TableCell>
                        <Badge className={l.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}>
                          {l.is_active ? 'active' : 'inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(l.last_updated)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* -------------------------- CLASSIFICATIONS -------------------------- */}
        <TabsContent value="classifications" className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Export classifications</CardTitle>
                <CardDescription>
                  ECCN / USML classification and the licence requirement it implies.
                </CardDescription>
              </div>
              <Button onClick={() => setClassificationOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Add classification
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Regime</TableHead>
                    <TableHead>ECCN</TableHead>
                    <TableHead>USML</TableHead>
                    <TableHead>Description</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {classifications.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.product_name}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{c.classification}</Badge>
                      </TableCell>
                      <TableCell className="tabular-nums">{c.eccn ?? '—'}</TableCell>
                      <TableCell>{c.usml_category ?? '—'}</TableCell>
                      <TableCell className="max-w-md truncate text-sm text-muted-foreground">
                        {c.description ?? '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                  {classifications.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                        No products classified yet.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Shipment eligibility lookup</CardTitle>
              <CardDescription>
                Resolve whether a product/destination pair needs a licence or is blocked outright.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-56 flex-1">
                  <Label>Product name</Label>
                  <Input
                    className="mt-1"
                    value={lookup.product_name}
                    onChange={(e) => setLookup({ ...lookup, product_name: e.target.value })}
                    placeholder="Exact product name as classified"
                  />
                </div>
                <div className="w-32">
                  <Label>Destination</Label>
                  <Input
                    className="mt-1"
                    value={lookup.destination_country}
                    onChange={(e) =>
                      setLookup({ ...lookup, destination_country: e.target.value.toUpperCase() })
                    }
                    placeholder="ISO-2"
                  />
                </div>
                <Button onClick={() => void runLookup()} disabled={busy}>
                  <Scale className="mr-2 h-4 w-4" />
                  Evaluate
                </Button>
              </div>
              {lookupResult ? (
                <div className="space-y-3 rounded-lg border p-4">
                  <div className="flex flex-wrap gap-2">
                    <Badge className={lookupResult.blocked ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}>
                      {lookupResult.blocked ? 'BLOCKED' : 'PERMITTED'}
                    </Badge>
                    <Badge variant="outline">
                      {lookupResult.license_required ? 'Licence required' : 'No licence required'}
                    </Badge>
                    <Badge variant="outline">Control weight {lookupResult.control_weight}</Badge>
                  </div>
                  <ul className="list-inside list-disc text-sm text-muted-foreground">
                    {(lookupResult.reasons ?? []).map((reason: string) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ----------------------------- LICENCES ----------------------------- */}
        <TabsContent value="licenses" className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Export licences</CardTitle>
                <CardDescription>
                  draft → submitted → under review → approved / denied, with a hard approval gate on a
                  valid end-use certificate.
                </CardDescription>
              </div>
              <Button onClick={() => setLicenseOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                New licence
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Expiry</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {licenses.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="font-mono text-sm">{l.license_number}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{l.license_type}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={
                            l.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : l.status === 'denied'
                                ? 'bg-red-100 text-red-800'
                                : l.status === 'expired' || l.status === 'revoked'
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-amber-100 text-amber-800'
                          }
                        >
                          {l.status.replace(/_/g, ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">{formatDate(l.expiry_date)}</TableCell>
                      <TableCell className="max-w-xs truncate text-sm text-muted-foreground">
                        {l.description}
                      </TableCell>
                      <TableCell className="space-x-1 text-right">
                        {l.status === 'draft' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void transitionLicense(l.id, 'submit')}
                          >
                            Submit
                          </Button>
                        ) : null}
                        {l.status === 'submitted' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void transitionLicense(l.id, 'review')}
                          >
                            Review
                          </Button>
                        ) : null}
                        {l.status === 'under_review' ? (
                          <>
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => void transitionLicense(l.id, 'approve')}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => void transitionLicense(l.id, 'deny')}
                            >
                              Deny
                            </Button>
                          </>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                  {licenses.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                        No export licences raised yet.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* --------------------------- CERTIFICATES --------------------------- */}
        <TabsContent value="certificates" className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>End-use certificates</CardTitle>
                <CardDescription>
                  A licence cannot be approved until a verified certificate exists.
                </CardDescription>
              </div>
              <Button onClick={() => setCertificateOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Register certificate
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Authority</TableHead>
                    <TableHead>Country</TableHead>
                    <TableHead>Expiry</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {certificates.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono text-sm">{c.certificate_number}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{c.type.replace(/_/g, ' ')}</Badge>
                      </TableCell>
                      <TableCell className="text-sm">{c.issuing_authority}</TableCell>
                      <TableCell className="text-sm">{c.issuing_country}</TableCell>
                      <TableCell className="text-sm">{formatDate(c.expiry_date)}</TableCell>
                      <TableCell>
                        <Badge
                          className={
                            c.status === 'valid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : c.status === 'expired' || c.status === 'revoked'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                          }
                        >
                          {c.status.replace(/_/g, ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="space-x-1 text-right">
                        {c.status === 'pending_verification' ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => void verifyCertificate(c.id, 'valid')}
                            >
                              Verify
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => void verifyCertificate(c.id, 'revoked')}
                            >
                              Revoke
                            </Button>
                          </>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                  {certificates.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                        No certificates registered yet.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* --------------------------- COUNTRY RISK --------------------------- */}
        <TabsContent value="countries" className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Country risk register</CardTitle>
                <CardDescription>
                  Embargoes block shipments outright; licence requirements force a controlled path.
                </CardDescription>
              </div>
              <Button onClick={() => setCountryOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Add country
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Country</TableHead>
                    <TableHead>Risk</TableHead>
                    <TableHead>Sanctions programmes</TableHead>
                    <TableHead>Licence required</TableHead>
                    <TableHead>Embargoed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {countries.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono text-sm">{c.country_code}</TableCell>
                      <TableCell className="font-medium">{c.country_name}</TableCell>
                      <TableCell>
                        <Badge className={riskBadge[c.risk_level] ?? ''}>{c.risk_level}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {(c.sanctions_programs ?? []).join(', ') || '—'}
                      </TableCell>
                      <TableCell>{c.requires_license ? 'Yes' : 'No'}</TableCell>
                      <TableCell>
                        {c.is_embargoed ? (
                          <XCircle className="h-4 w-4 text-red-600" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {countries.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                        No country risk records yet.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ------------------------------ SCREEN DIALOG ------------------------------ */}
      <Dialog open={screenOpen} onOpenChange={setScreenOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Screen a party</DialogTitle>
            <DialogDescription>
              The party is compared against every active denied-party record. The result, its score
              and the matched fields are persisted.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Legal name</Label>
              <Input
                className="mt-1"
                value={screenForm.name}
                onChange={(e) => setScreenForm({ ...screenForm, name: e.target.value })}
                placeholder="Exact registered name"
              />
            </div>
            <div>
              <Label>Aliases</Label>
              <Input
                className="mt-1"
                value={screenForm.aliases}
                onChange={(e) => setScreenForm({ ...screenForm, aliases: e.target.value })}
                placeholder="comma separated"
              />
            </div>
            <div>
              <Label>Country</Label>
              <Input
                className="mt-1"
                value={screenForm.country}
                onChange={(e) =>
                  setScreenForm({ ...screenForm, country: e.target.value.toUpperCase() })
                }
                placeholder="ISO-2"
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Address</Label>
              <Input
                className="mt-1"
                value={screenForm.address}
                onChange={(e) => setScreenForm({ ...screenForm, address: e.target.value })}
              />
            </div>
            <div>
              <Label>Registration / tax ID</Label>
              <Input
                className="mt-1"
                value={screenForm.id_numbers}
                onChange={(e) => setScreenForm({ ...screenForm, id_numbers: e.target.value })}
              />
            </div>
            <div>
              <Label>Entity type</Label>
              <Select
                value={screenForm.screened_entity_type}
                onValueChange={(v) => setScreenForm({ ...screenForm, screened_entity_type: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['supplier', 'customer', 'counterparty', 'employee', 'bank'].map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {screenMatches ? (
            <div className="space-y-2 rounded-lg border p-3">
              <p className="text-sm font-medium">
                {screenMatches.length === 0
                  ? 'No match above the reporting threshold'
                  : `${screenMatches.length} match(es) above the reporting threshold`}
              </p>
              {screenMatches.map((m) => (
                <div key={m.party_id} className="rounded border p-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{m.party_name}</span>
                    <span className="tabular-nums">{m.score.toFixed(1)}%</span>
                  </div>
                  <Progress value={m.score} className="mt-2" />
                  <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                    {m.matched_fields.map((f, idx) => (
                      <li key={`${f.field}-${idx}`}>
                        {f.field}: “{f.value}” ↔ “{f.matched_value}” ({Math.round(f.score * 100)}%)
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => setScreenOpen(false)}>
              Close
            </Button>
            <Button onClick={() => void runScreen()} disabled={busy}>
              <Radar className="mr-2 h-4 w-4" />
              Run screening
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------ PARTY DIALOG ------------------------------ */}
      <Dialog open={partyOpen} onOpenChange={setPartyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add denied party</DialogTitle>
            <DialogDescription>
              Records added here become part of the population every screening is measured against.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Name</Label>
              <Input
                className="mt-1"
                value={partyForm.name}
                onChange={(e) => setPartyForm({ ...partyForm, name: e.target.value })}
              />
            </div>
            <div>
              <Label>List</Label>
              <Select
                value={partyForm.list_type}
                onValueChange={(v) => setPartyForm({ ...partyForm, list_type: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LIST_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Country</Label>
              <Input
                className="mt-1"
                value={partyForm.country}
                onChange={(e) =>
                  setPartyForm({ ...partyForm, country: e.target.value.toUpperCase() })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Aliases</Label>
              <Input
                className="mt-1"
                value={partyForm.aliases}
                onChange={(e) => setPartyForm({ ...partyForm, aliases: e.target.value })}
                placeholder="comma separated"
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Address</Label>
              <Textarea
                className="mt-1"
                value={partyForm.address}
                onChange={(e) => setPartyForm({ ...partyForm, address: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Registration / tax ID</Label>
              <Input
                className="mt-1"
                value={partyForm.id_numbers}
                onChange={(e) => setPartyForm({ ...partyForm, id_numbers: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPartyOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void addParty()} disabled={busy}>
              Add party
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ----------------------------- LICENCE DIALOG ----------------------------- */}
      <Dialog open={licenseOpen} onOpenChange={setLicenseOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>New export licence</DialogTitle>
            <DialogDescription>
              The licence is created in draft. A valid end-use certificate is required before it can
              be approved.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Licence type</Label>
              <Select
                value={licenseForm.license_type}
                onValueChange={(v) => setLicenseForm({ ...licenseForm, license_type: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['SGL', 'AGL', 'DGL', 'TSL', 'OTHER'].map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>ECCN</Label>
              <Input
                className="mt-1"
                value={licenseForm.eccn}
                onChange={(e) => setLicenseForm({ ...licenseForm, eccn: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Description</Label>
              <Input
                className="mt-1"
                value={licenseForm.description}
                onChange={(e) => setLicenseForm({ ...licenseForm, description: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Commodity description</Label>
              <Input
                className="mt-1"
                value={licenseForm.commodity_description}
                onChange={(e) =>
                  setLicenseForm({ ...licenseForm, commodity_description: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Quantity</Label>
              <Input
                className="mt-1"
                value={licenseForm.quantity}
                onChange={(e) => setLicenseForm({ ...licenseForm, quantity: e.target.value })}
              />
            </div>
            <div>
              <Label>Value (USD)</Label>
              <Input
                className="mt-1"
                type="number"
                value={licenseForm.value_usd}
                onChange={(e) => setLicenseForm({ ...licenseForm, value_usd: e.target.value })}
              />
            </div>
            <div>
              <Label>Exporter</Label>
              <Input
                className="mt-1"
                value={licenseForm.exporter}
                onChange={(e) => setLicenseForm({ ...licenseForm, exporter: e.target.value })}
              />
            </div>
            <div>
              <Label>Ultimate consignee</Label>
              <Input
                className="mt-1"
                value={licenseForm.ultimate_consignee}
                onChange={(e) =>
                  setLicenseForm({ ...licenseForm, ultimate_consignee: e.target.value })
                }
              />
            </div>
            <div>
              <Label>End user</Label>
              <Input
                className="mt-1"
                value={licenseForm.end_user}
                onChange={(e) => setLicenseForm({ ...licenseForm, end_user: e.target.value })}
              />
            </div>
            <div>
              <Label>Issue date</Label>
              <Input
                className="mt-1"
                type="date"
                value={licenseForm.issue_date}
                onChange={(e) => setLicenseForm({ ...licenseForm, issue_date: e.target.value })}
              />
            </div>
            <div>
              <Label>Expiry date</Label>
              <Input
                className="mt-1"
                type="date"
                value={licenseForm.expiry_date}
                onChange={(e) => setLicenseForm({ ...licenseForm, expiry_date: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Conditions</Label>
              <Textarea
                className="mt-1"
                value={licenseForm.conditions}
                onChange={(e) => setLicenseForm({ ...licenseForm, conditions: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLicenseOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void createLicense()} disabled={busy}>
              Create draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------ CLASSIFICATION DIALOG ------------------------ */}
      <Dialog open={classificationOpen} onOpenChange={setClassificationOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add export classification</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Product name</Label>
              <Input
                className="mt-1"
                value={classificationForm.product_name}
                onChange={(e) =>
                  setClassificationForm({ ...classificationForm, product_name: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Regime</Label>
              <Select
                value={classificationForm.classification}
                onValueChange={(v) =>
                  setClassificationForm({ ...classificationForm, classification: v })
                }
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CLASSIFICATIONS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>ECCN</Label>
              <Input
                className="mt-1"
                value={classificationForm.eccn}
                onChange={(e) =>
                  setClassificationForm({ ...classificationForm, eccn: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Description</Label>
              <Textarea
                className="mt-1"
                value={classificationForm.description}
                onChange={(e) =>
                  setClassificationForm({ ...classificationForm, description: e.target.value })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClassificationOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void upsertClassification()} disabled={busy}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -------------------------- CERTIFICATE DIALOG -------------------------- */}
      <Dialog open={certificateOpen} onOpenChange={setCertificateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register end-use certificate</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Type</Label>
              <Select
                value={certificateForm.type}
                onValueChange={(v) => setCertificateForm({ ...certificateForm, type: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CERTIFICATE_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t.replace(/_/g, ' ')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Certificate number</Label>
              <Input
                className="mt-1"
                value={certificateForm.certificate_number}
                onChange={(e) =>
                  setCertificateForm({ ...certificateForm, certificate_number: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Issuing authority</Label>
              <Input
                className="mt-1"
                value={certificateForm.issuing_authority}
                onChange={(e) =>
                  setCertificateForm({ ...certificateForm, issuing_authority: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Issuing country</Label>
              <Input
                className="mt-1"
                value={certificateForm.issuing_country}
                onChange={(e) =>
                  setCertificateForm({ ...certificateForm, issuing_country: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Issue date</Label>
              <Input
                className="mt-1"
                type="date"
                value={certificateForm.issue_date}
                onChange={(e) =>
                  setCertificateForm({ ...certificateForm, issue_date: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Expiry date</Label>
              <Input
                className="mt-1"
                type="date"
                value={certificateForm.expiry_date}
                onChange={(e) =>
                  setCertificateForm({ ...certificateForm, expiry_date: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <Label>End user name</Label>
              <Input
                className="mt-1"
                value={certificateForm.end_user_name}
                onChange={(e) =>
                  setCertificateForm({ ...certificateForm, end_user_name: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <Label>End-use description</Label>
              <Textarea
                className="mt-1"
                value={certificateForm.end_use_description}
                onChange={(e) =>
                  setCertificateForm({ ...certificateForm, end_use_description: e.target.value })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCertificateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void createCertificate()} disabled={busy}>
              Register
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ----------------------------- COUNTRY DIALOG ----------------------------- */}
      <Dialog open={countryOpen} onOpenChange={setCountryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add country risk record</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>ISO code</Label>
              <Input
                className="mt-1"
                value={countryForm.country_code}
                onChange={(e) =>
                  setCountryForm({ ...countryForm, country_code: e.target.value.toUpperCase() })
                }
                placeholder="IR"
              />
            </div>
            <div>
              <Label>Country name</Label>
              <Input
                className="mt-1"
                value={countryForm.country_name}
                onChange={(e) =>
                  setCountryForm({ ...countryForm, country_name: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Risk level</Label>
              <Select
                value={countryForm.risk_level}
                onValueChange={(v) => setCountryForm({ ...countryForm, risk_level: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['low', 'medium', 'high', 'extreme', 'embargoed'].map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Sanctions programmes</Label>
              <Input
                className="mt-1"
                value={countryForm.sanctions_programs}
                onChange={(e) =>
                  setCountryForm({ ...countryForm, sanctions_programs: e.target.value })
                }
                placeholder="comma separated"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={countryForm.is_embargoed}
                onChange={(e) =>
                  setCountryForm({ ...countryForm, is_embargoed: e.target.checked })
                }
              />
              Embargoed
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={countryForm.requires_license}
                onChange={(e) =>
                  setCountryForm({ ...countryForm, requires_license: e.target.checked })
                }
              />
              Licence required
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCountryOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void upsertCountry()} disabled={busy}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
