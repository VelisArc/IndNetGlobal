'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  ClipboardList,
  FileText,
  Award,
  ShieldCheck,
  Activity,
  Plus,
  RefreshCw,
  Target,
  Wallet,
} from 'lucide-react';
import { apiGet, apiPost, apiPatch, apiDelete, apiErrorMessage } from '@/lib/api';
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

type Tab = 'partners' | 'deals' | 'mdf' | 'certifications' | 'leads';
type Action =
  | 'partner'
  | 'partner_status'
  | 'deal'
  | 'deal_status'
  | 'mdf_program'
  | 'mdf_program_status'
  | 'mdf_claim'
  | 'mdf_claim_status'
  | 'certification'
  | 'certification_status'
  | 'lead'
  | 'lead_status'
  | 'assign_lead';

const TIERS = ['bronze', 'silver', 'gold', 'platinum'];
const STATUSES = ['prospect', 'active', 'suspended', 'terminated'];
const CLASSIFICATIONS = [
  'reseller',
  'distributor',
  'system_integrator',
  'value_added_reseller',
  'referral_partner',
  'consultant',
];
const DEAL_STATUSES = [
  'registered',
  'accepted',
  'rejected',
  'in_pipeline',
  'won',
  'lost',
  'expired',
];
const MDF_STATUSES = ['draft', 'active', 'suspended', 'closed'];
const CLAIM_STATUSES = [
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'paid',
  'clawed_back',
];
const CERT_STATUSES = ['pending', 'certified', 'expired', 'revoked'];
const LEAD_STATUSES = ['new', 'assigned', 'contacted', 'qualified', 'converted', 'rejected'];

const today = () => new Date().toISOString().slice(0, 10);
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const tone = (status: string): any => {
  if (['active', 'valid', 'won', 'certified', 'completed', 'approved', 'paid'].includes(status)) return 'default';
  if (['draft', 'in_progress', 'assigned', 'normal', 'new', 'submitted', 'under_review', 'pending'].includes(status)) return 'secondary';
  if (['suspended', 'high', 'expired'].includes(status)) return 'outline';
  if (['terminated', 'lost', 'rejected', 'revoked', 'clawed_back', 'critical'].includes(status)) return 'destructive';
  return 'outline';
};

interface Form {
  [key: string]: string;
}

const emptyForm = (): Form => ({
  partnerCode: '',
  name: '',
  classification: 'reseller',
  tier: 'bronze',
  status: 'prospect',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  address: '',
  city: '',
  state: '',
  postalCode: '',
  country: '',
  website: '',
  notes: '',
  dealName: '',
  partnerId: '',
  accountName: '',
  contactNameD: '',
  contactEmailD: '',
  estimatedValue: '0',
  estimatedMarginPct: '0',
  protectionExpiresOn: today(),
  expectedCloseOn: today(),
  products: '',
  notesD: '',
  programCode: '',
  programName: '',
  description: '',
  totalBudget: '0',
  startsOn: today(),
  endsOn: today(),
  mdfStatus: 'draft',
  eligibleTiers: '',
  eligibleClassifications: '',
  allowedActivities: '',
  maxClaimPerPartner: '',
  claimProgramId: '',
  claimPartnerId: '',
  activityName: '',
  activityDescription: '',
  activityDate: today(),
  claimAmount: '0',
  supportingEvidence: '',
  reviewNotes: '',
  certPartnerId: '',
  certificationName: '',
  certificationType: '',
  certStatus: 'pending',
  certifiedOn: today(),
  expiresOn: today(),
  certificateNumber: '',
  evidenceUrl: '',
  certNotes: '',
  leadSource: '',
  leadPartnerId: '',
  leadAccountName: '',
  leadContactName: '',
  leadContactEmail: '',
  leadIndustry: '',
  leadEstimatedValue: '',
  leadStatus: 'new',
  leadNotes: '',
});

export default function PrmPage() {
  const [partners, setPartners] = useState<any[]>([]);
  const [deals, setDeals] = useState<any[]>([]);
  const [programs, setPrograms] = useState<any[]>([]);
  const [claims, setClaims] = useState<any[]>([]);
  const [certifications, setCertifications] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [partnerTotal, setPartnerTotal] = useState(0);
  const [dealTotal, setDealTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('partners');
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, d, prg, c, cert, l] = await Promise.all([
        apiGet<any>('/private/prm/partners?limit=100'),
        apiGet<any>('/private/prm/deals?limit=100'),
        apiGet<any>('/private/prm/mdf-programs?limit=100'),
        apiGet<any>('/private/prm/mdf-claims?limit=100'),
        apiGet<any>('/private/prm/certifications?limit=100'),
        apiGet<any>('/private/prm/leads?limit=100'),
      ]);
      setPartners(p?.items || []);
      setPartnerTotal(p?.total || 0);
      setDeals(d?.items || []);
      setDealTotal(d?.total || 0);
      setPrograms(prg?.items || []);
      setClaims(c?.items || []);
      setCertifications(cert?.items || []);
      setLeads(l?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load PRM data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const open = (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSaving(false);
    if (id) {
      const item =
        partners.find((x) => x.id === id) ||
        deals.find((x) => x.id === id) ||
        programs.find((x) => x.id === id) ||
        claims.find((x) => x.id === id) ||
        certifications.find((x) => x.id === id) ||
        leads.find((x) => x.id === id);
      setSelected(item);
    }
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'partner':
          await apiPost('/private/prm/partners', {
            partnerCode: form.partnerCode,
            name: form.name,
            classification: form.classification,
            tier: form.tier,
            status: form.status,
            contactName: form.contactName || undefined,
            contactEmail: form.contactEmail || undefined,
            contactPhone: form.contactPhone || undefined,
            address: form.address || undefined,
            city: form.city || undefined,
            state: form.state || undefined,
            postalCode: form.postalCode || undefined,
            country: form.country || undefined,
            website: form.website || undefined,
            notes: form.notes || undefined,
          });
          break;
        case 'partner_status':
          await apiPatch(`/private/prm/partners/${targetId}/status`, {
            status: form.status,
          });
          break;
        case 'deal': {
          const protection =
            form.protectionExpiresOn && form.protectionExpiresOn > today()
              ? form.protectionExpiresOn
              : undefined;
          await apiPost('/private/prm/deals', {
            partnerId: form.partnerId,
            dealName: form.dealName,
            accountName: form.accountName || undefined,
            contactName: form.contactNameD || undefined,
            contactEmail: form.contactEmailD || undefined,
            estimatedValue: Number(form.estimatedValue || 0),
            estimatedMarginPct: Number(form.estimatedMarginPct || 0),
            protectionExpiresOn: protection,
            expectedCloseOn: form.expectedCloseOn || undefined,
            products: form.products || undefined,
            notes: form.notesD || undefined,
          });
          break;
        }
        case 'deal_status':
          await apiPatch(`/private/prm/deals/${targetId}/status`, {
            status: form.status,
            actualValue: form.estimatedValue || undefined,
          });
          break;
        case 'mdf_program':
          await apiPost('/private/prm/mdf-programs', {
            programCode: form.programCode,
            name: form.programName,
            description: form.description || undefined,
            totalBudget: Number(form.totalBudget || 0),
            startsOn: form.startsOn || undefined,
            endsOn: form.endsOn || undefined,
            status: form.mdfStatus,
            eligibleTiers: form.eligibleTiers || undefined,
            eligibleClassifications: form.eligibleClassifications || undefined,
            allowedActivities: form.allowedActivities || undefined,
            maxClaimPerPartner: form.maxClaimPerPartner || undefined,
          });
          break;
        case 'mdf_program_status':
          await apiPatch(`/private/prm/mdf-programs/${targetId}/status`, {
            status: form.mdfStatus,
          });
          break;
        case 'mdf_claim':
          await apiPost('/private/prm/mdf-claims', {
            partnerId: form.claimPartnerId,
            programId: form.claimProgramId,
            activityName: form.activityName,
            activityDescription: form.activityDescription || undefined,
            activityDate: form.activityDate || undefined,
            claimAmount: Number(form.claimAmount || 0),
            supportingEvidence: form.supportingEvidence || undefined,
          });
          break;
        case 'mdf_claim_status':
          await apiPatch(`/private/prm/mdf-claims/${targetId}/status`, {
            status: form.status,
            reviewNotes: form.reviewNotes || undefined,
          });
          break;
        case 'certification':
          await apiPost('/private/prm/certifications', {
            partnerId: form.certPartnerId,
            certificationName: form.certificationName,
            certificationType: form.certificationType || undefined,
            status: form.certStatus,
            certifiedOn: form.certifiedOn || undefined,
            expiresOn: form.expiresOn || undefined,
            certificateNumber: form.certificateNumber || undefined,
            evidenceUrl: form.evidenceUrl || undefined,
            notes: form.certNotes || undefined,
          });
          break;
        case 'certification_status':
          await apiPatch(`/private/prm/certifications/${targetId}/status`, {
            status: form.certStatus,
          });
          break;
        case 'lead':
          await apiPost('/private/prm/leads', {
            partnerId: form.leadPartnerId || undefined,
            source: form.leadSource,
            accountName: form.leadAccountName || undefined,
            contactName: form.leadContactName || undefined,
            contactEmail: form.leadContactEmail || undefined,
            industry: form.leadIndustry || undefined,
            estimatedValue: form.leadEstimatedValue || undefined,
            status: form.leadStatus,
            notes: form.leadNotes || undefined,
          });
          break;
        case 'lead_status':
          await apiPatch(`/private/prm/leads/${targetId}/status`, {
            status: form.leadStatus,
          });
          break;
        case 'assign_lead':
          await apiPost(`/private/prm/leads/${targetId}/assign`, {
            partnerId: form.leadPartnerId,
          });
          break;
      }
      toast.success('Action completed');
      setAction(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Action failed'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (endpoint: string) => {
    if (!confirm('Are you sure you want to delete this record?')) return;
    setSaving(true);
    try {
      await apiDelete(endpoint);
      toast.success('Deleted');
      setAction(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Delete failed'));
    } finally {
      setSaving(false);
    }
  };

  const field = (
    key: string,
    label: string,
    type: 'text' | 'number' | 'select' | 'textarea' = 'text',
    options: string[] = [],
  ) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="text-muted-foreground">{label}</span>
      {type === 'select' ? (
        <Select value={form[key]} onValueChange={(value) => setForm({ ...form, [key]: value })}>
          <option value="">— select —</option>
          {options.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </Select>
      ) : type === 'textarea' ? (
        <Textarea
          value={form[key]}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      ) : (
        <Input
          type={type}
          value={form[key]}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      )}
    </label>
  );

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'partner':
        return (
          <>
            {field('partnerCode', 'Partner Code')}
            {field('name', 'Partner Name')}
            {field('classification', 'Classification', 'select', CLASSIFICATIONS)}
            {field('tier', 'Tier', 'select', TIERS)}
            {field('status', 'Status', 'select', STATUSES)}
            {field('contactName', 'Contact Name')}
            {field('contactEmail', 'Contact Email', 'text')}
            {field('contactPhone', 'Contact Phone')}
            {field('address', 'Address')}
            {field('city', 'City')}
            {field('state', 'State')}
            {field('postalCode', 'Postal Code')}
            {field('country', 'Country')}
            {field('website', 'Website')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'partner_status':
        return field('status', 'New status', 'select', STATUSES);
      case 'deal':
        return (
          <>
            {field('partnerId', 'Partner ID (UUID)')}
            {field('dealName', 'Deal Name')}
            {field('accountName', 'Account Name')}
            {field('contactNameD', 'Contact Name')}
            {field('contactEmailD', 'Contact Email')}
            {field('estimatedValue', 'Estimated Value', 'number')}
            {field('estimatedMarginPct', 'Estimated Margin %', 'number')}
            {field('protectionExpiresOn', 'Protection Expiry (YYYY-MM-DD)')}
            {field('expectedCloseOn', 'Expected Close (YYYY-MM-DD)')}
            {field('products', 'Products')}
            {field('notesD', 'Notes', 'textarea')}
          </>
        );
      case 'deal_status':
        return field('status', 'New status', 'select', DEAL_STATUSES);
      case 'mdf_program':
        return (
          <>
            {field('programCode', 'Program Code')}
            {field('programName', 'Program Name')}
            {field('description', 'Description', 'textarea')}
            {field('totalBudget', 'Total Budget', 'number')}
            {field('startsOn', 'Starts On (YYYY-MM-DD)')}
            {field('endsOn', 'Ends On (YYYY-MM-DD)')}
            {field('mdfStatus', 'Status', 'select', MDF_STATUSES)}
            {field('eligibleTiers', 'Eligible Tiers (CSV)')}
            {field('eligibleClassifications', 'Eligible Classifications (CSV)')}
            {field('allowedActivities', 'Allowed Activities (CSV)')}
            {field('maxClaimPerPartner', 'Max Claim Per Partner', 'number')}
          </>
        );
      case 'mdf_program_status':
        return field('mdfStatus', 'New status', 'select', MDF_STATUSES);
      case 'mdf_claim':
        return (
          <>
            {field('claimPartnerId', 'Partner ID (UUID)')}
            {field('claimProgramId', 'Program ID (UUID)')}
            {field('activityName', 'Activity Name')}
            {field('activityDescription', 'Activity Description', 'textarea')}
            {field('activityDate', 'Activity Date (YYYY-MM-DD)')}
            {field('claimAmount', 'Claim Amount', 'number')}
            {field('supportingEvidence', 'Supporting Evidence URL')}
          </>
        );
      case 'mdf_claim_status':
        return (
          <>
            {field('status', 'New status', 'select', CLAIM_STATUSES)}
            {field('reviewNotes', 'Review Notes', 'textarea')}
          </>
        );
      case 'certification':
        return (
          <>
            {field('certPartnerId', 'Partner ID (UUID)')}
            {field('certificationName', 'Certification Name')}
            {field('certificationType', 'Certification Type')}
            {field('certStatus', 'Status', 'select', CERT_STATUSES)}
            {field('certifiedOn', 'Certified On (YYYY-MM-DD)')}
            {field('expiresOn', 'Expires On (YYYY-MM-DD)')}
            {field('certificateNumber', 'Certificate Number')}
            {field('evidenceUrl', 'Evidence URL')}
            {field('certNotes', 'Notes', 'textarea')}
          </>
        );
      case 'certification_status':
        return field('certStatus', 'New status', 'select', CERT_STATUSES);
      case 'lead':
        return (
          <>
            {field('leadPartnerId', 'Partner ID (UUID, optional)')}
            {field('leadSource', 'Lead Source')}
            {field('leadAccountName', 'Account Name')}
            {field('leadContactName', 'Contact Name')}
            {field('leadContactEmail', 'Contact Email')}
            {field('leadIndustry', 'Industry')}
            {field('leadEstimatedValue', 'Estimated Value', 'number')}
            {field('leadStatus', 'Status', 'select', LEAD_STATUSES)}
            {field('leadNotes', 'Notes', 'textarea')}
          </>
        );
      case 'lead_status':
        return field('leadStatus', 'New status', 'select', LEAD_STATUSES);
      case 'assign_lead':
        return field('leadPartnerId', 'Assign to Partner ID (UUID)');
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    partner: 'Register Partner',
    partner_status: 'Change Partner Status',
    deal: 'Register Deal',
    deal_status: 'Change Deal Status',
    mdf_program: 'Create MDF Program',
    mdf_program_status: 'Change MDF Program Status',
    mdf_claim: 'Submit MDF Claim',
    mdf_claim_status: 'Change MDF Claim Status',
    certification: 'Create Certification',
    certification_status: 'Change Certification Status',
    lead: 'Create Lead Distribution',
    lead_status: 'Change Lead Status',
    assign_lead: 'Assign Lead to Partner',
  };

  const table = (headers: string[], rows: React.ReactNode[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-muted-foreground">
            {headers.map((header) => (
              <th className="p-2 text-left font-medium" key={header}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={headers.length}>
                <EmptyState title="No records yet" description="Create a record to get started." />
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr className="border-b last:border-0" key={index}>
                {row}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  if (loading) {
    return (
      <div className="p-6">
        <Toaster />
        <div className="flex items-center gap-2 text-muted-foreground">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-48" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Partner Relationship Management</h1>
          <p className="text-sm text-muted-foreground">
            Channel partner directory, deal registration, MDF programs, certifications and lead distribution.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Partners</p>
          <p className="text-xl font-semibold">{partnerTotal}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Deal Registrations</p>
          <p className="text-xl font-semibold">{dealTotal}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Active Deals</p>
          <p className="text-xl font-semibold">{deals.filter((d) => d.status === 'registered').length}</p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          { id: 'partners', label: 'Partners', icon: <Users className="h-4 w-4" /> },
          { id: 'deals', label: 'Deal Registrations', icon: <ClipboardList className="h-4 w-4" /> },
          { id: 'mdf', label: 'MDF Programs & Claims', icon: <Wallet className="h-4 w-4" /> },
          { id: 'certifications', label: 'Certifications', icon: <Award className="h-4 w-4" /> },
          { id: 'leads', label: 'Lead Distribution', icon: <Target className="h-4 w-4" /> },
        ] as const).map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={tab === item.id ? 'default' : 'outline'}
            onClick={() => setTab(item.id)}
          >
            {item.icon}
            <span className="ml-2">{item.label}</span>
          </Button>
        ))}
      </div>

      <Card className="p-4">
        {tab === 'partners' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('partner')}>
                <Plus className="mr-2 h-3 w-3" /> Register Partner
              </Button>
            </div>
            {table(
              ['Code', 'Name', 'Classification', 'Tier', 'Status', 'Score', 'Actions'],
              partners.map((row) => [
                <td className="p-2 font-mono" key="code">{row.partnerCode}</td>,
                <td className="p-2" key="name">{row.name}</td>,
                <td className="p-2" key="classification">{row.classification}</td>,
                <td className="p-2" key="tier">
                  <Badge variant={tone(row.tier)}>{row.tier}</Badge>
                </td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="score">{num(row.score)}</td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => void open('partner_status', row.id)}>
                      {row.status === 'active' ? 'Suspend' : 'Activate'}
                    </Button>
                    <Button size="sm" onClick={() => void open('partner', row.id)}>Edit</Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => remove(`/private/prm/partners/${row.id}`)}
                    >
                      Delete
                    </Button>
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'deals' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('deal')}>
                <Plus className="mr-2 h-3 w-3" /> Register Deal
              </Button>
            </div>
            {table(
              ['Code', 'Partner', 'Account', 'Status', 'Est. Value', 'Protection', 'Actions'],
              deals.map((row) => [
                <td className="p-2 font-mono" key="code">{row.dealCode}</td>,
                <td className="p-2" key="partner">{row.partnerId?.slice(0, 8) || '—'}</td>,
                <td className="p-2" key="account">{row.accountName || '—'}</td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="value">{num(row.estimatedValue)}</td>,
                <td className="p-2" key="protection">{row.protectionExpiresOn || '—'}</td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => void open('deal_status', row.id)}>
                      {row.status === 'registered' ? 'Accept/Reject' : 'Close'}
                    </Button>
                    <Button size="sm" onClick={() => void open('deal', row.id)}>Edit</Button>
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'mdf' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" onClick={() => void open('mdf_program')}>
                <Plus className="mr-2 h-3 w-3" /> New MDF Program
              </Button>
              <Button size="sm" onClick={() => void open('mdf_claim')}>
                <Plus className="mr-2 h-3 w-3" /> Submit MDF Claim
              </Button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="p-3">
                <p className="mb-2 text-xs text-muted-foreground">MDF Programs</p>
                {table(
                  ['Code', 'Name', 'Budget', 'Spent', 'Status', 'Actions'],
                  programs.map((row) => [
                    <td className="p-2 font-mono" key="code">{row.programCode}</td>,
                    <td className="p-2" key="name">{row.name}</td>,
                    <td className="p-2" key="budget">{num(row.totalBudget)}</td>,
                    <td className="p-2" key="spent">{num(row.spentBudget)}</td>,
                    <td className="p-2" key="status">
                      <Badge variant={tone(row.status)}>{row.status}</Badge>
                    </td>,
                    <td className="p-2" key="actions">
                      <Button size="sm" variant="outline" onClick={() => void open('mdf_program_status', row.id)}>
                        {row.status === 'active' ? 'Suspend' : 'Activate'}
                      </Button>
                    </td>,
                  ]),
                )}
              </Card>
              <Card className="p-3">
                <p className="mb-2 text-xs text-muted-foreground">MDF Claims</p>
                {table(
                  ['Code', 'Partner', 'Program', 'Amount', 'Status', 'Actions'],
                  claims.map((row) => [
                    <td className="p-2 font-mono" key="code">{row.claimCode}</td>,
                    <td className="p-2" key="partner">{row.partnerId?.slice(0, 8) || '—'}</td>,
                    <td className="p-2" key="program">{row.programId?.slice(0, 8) || '—'}</td>,
                    <td className="p-2" key="amount">{num(row.claimAmount)}</td>,
                    <td className="p-2" key="status">
                      <Badge variant={tone(row.status)}>{row.status}</Badge>
                    </td>,
                    <td className="p-2" key="actions">
                      <Button size="sm" variant="outline" onClick={() => void open('mdf_claim_status', row.id)}>
                        Review
                      </Button>
                    </td>,
                  ]),
                )}
              </Card>
            </div>
          </div>
        )}

        {tab === 'certifications' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('certification')}>
                <Plus className="mr-2 h-3 w-3" /> Issue Certification
              </Button>
            </div>
            {table(
              ['Partner', 'Certification', 'Type', 'Status', 'Expires', 'Actions'],
              certifications.map((row) => [
                <td className="p-2" key="partner">{row.partnerId?.slice(0, 8) || '—'}</td>,
                <td className="p-2" key="name">{row.certificationName}</td>,
                <td className="p-2" key="type">{row.certificationType || '—'}</td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="expires">{row.expiresOn || '—'}</td>,
                <td className="p-2" key="actions">
                  <Button size="sm" variant="outline" onClick={() => void open('certification_status', row.id)}>
                    Change Status
                  </Button>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'leads' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" onClick={() => void open('lead')}>
                <Plus className="mr-2 h-3 w-3" /> Create Lead
              </Button>
            </div>
            {table(
              ['Code', 'Source', 'Account', 'Status', 'Partner', 'Actions'],
              leads.map((row) => [
                <td className="p-2 font-mono" key="code">{row.leadCode}</td>,
                <td className="p-2" key="source">{row.source}</td>,
                <td className="p-2" key="account">{row.accountName || '—'}</td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="partner">{row.partnerId?.slice(0, 8) || '—'}</td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    {!row.partnerId && (
                      <Button size="sm" variant="outline" onClick={() => void open('assign_lead', row.id)}>
                        Assign
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => void open('lead_status', row.id)}>
                      Change Status
                    </Button>
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}
      </Card>

      <Modal
        isOpen={action !== null}
        onClose={() => setAction(null)}
        title={action ? modalTitle[action] : ''}
      >
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">{modalFields()}</div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAction(null)}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={saving}>
              {saving ? 'Saving…' : 'Submit'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
