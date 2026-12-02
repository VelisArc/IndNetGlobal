'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Shield,
  FileText,
  Calculator,
  Calendar,
  Search,
  RefreshCw,
  Plus,
  Edit,
  Download,
  Upload,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal, ModalBody, ModalHeader } from '@/components/ui/modal';
import { SkeletonTable } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from '@tanstack/react-table';

// ---------------------------------------------------------------- types

const DOCUMENT_TYPES = ['e-invoice', 'e-waybill', 'invoice', 'bill', 'credit-note', 'debit-note'] as const;
type DocumentType = (typeof DOCUMENT_TYPES)[number];

const FILING_TYPES = ['gstr-1', 'gstr-2', 'gstr-3b', 'gstr-4', 'irop', 'mat'] as const;
type FilingType = ( typeof FILING_TYPES)[number];

const FULFILLMENT_STATUSES = ['not_fileable', 'pending', 'filed', 'error', 'success'] as const;
type FilingStatus = (typeof FULFILLMENT_STATUSES)[number];

interface ComplianceProfile {
  organization_id: string;
  name?: string | null;
  gstin?: string | null;
  is_gsp?: boolean;
  gsp_name?: string | null;
  business_description?: string | null;
  registration_date?: string | null;
}

interface Document {
  id: string;
  organization_id: string;
  doc_type: DocumentType;
  doc_number?: string | null;
  invoice_id?: string | null;
  consignment_id?: string | null;
  status: FilingStatus;
  filed_by?: string | null;
  filed_at?: string | null;
  error_message?: string | null;
  created_at: string;
}

interface Filing {
  id: string;
  organization_id: string;
  form: FilingType;
  period: string;
  status: FilingStatus;
  due_date?: string | null;
  filed_at?: string | null;
  error_message?: string | null;
  created_at: string;
}

interface GSTSplit {
  taxable_value: number;
  gst_rate: number;
  cess_rate: number;
  igst: number;
  cgst: number;
  sgst: number;
  total_tax: number;
}

// ---------------------------------------------------------------- constants

const TYPE_BADGE_TONE: Record<DocumentType, 'default' | 'primary' | 'secondary' | 'success' | 'destructive' | 'outline'> = {
  'e-invoice': 'primary',
  'e-waybill': 'secondary',
  invoice: 'outline',
  bill: 'outline',
  'credit-note': 'destructive',
  'debit-note': 'destructive',
};

const STATUS_BADGE_TONE: Record<FilingStatus, 'default' | 'primary' | 'secondary' | 'success' | 'destructive' | 'outline'> = {
  not_fileable: 'outline',
  pending: 'outline',
  filed: 'success',
  error: 'destructive',
  success: 'success',
};

const FORMAT_DATE = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const money = (value: unknown): string => {
  const amount = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount);
};

// ---------------------------------------------------------------- page

export default function CompliancePage() {
  const [summary, setSummary] = useState<{
    pending_filings: number;
    overdues: number;
    e_invoices: number;
    e_waybills: number;
  } | null>(null);
  const [profile, setProfile] = useState<ComplianceProfile | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [filings, setFilings] = useState<Filing[]>([]);
  const [gstSplit, setGstSplit] = useState<GSTSplit | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'profile' | 'documents' | 'calculators' | 'filings'>('dashboard');
  const [search, setSearch] = useState('');
  const [docTypeFilter, setDocTypeFilter] = useState('');
  const [docStatusFilter, setDocStatusFilter] = useState('');

  const [filingModalOpen, setFilingModalOpen] = useState(false);
  const [editingFiling, setEditingFiling] = useState<Filing | null>(null);
  const [filingForm, setFilingForm] = useState({
    form: 'gstr-1' as FilingType,
    period: '',
    due_date: '',
  });

  const [gstCalcOpen, setGstCalcOpen] = useState(false);
  const [gstForm, setGstForm] = useState({ taxable_value: '', gst_rate: '18', cess_rate: '0' });

  const loadAll = useCallback(async () => {
    try {
      const [summaryRes, profileRes, docsRes, filingsRes] = await Promise.all([
        apiGet<{ pending_filings: number; overdues: number; e_invoices: number; e_waybills: number }>('/private/compliance/summary'),
        apiGet<ComplianceProfile>('/private/compliance/profile'),
        apiGet<Document[]>('/private/compliance/documents'),
        apiGet<Filing[]>('/private/compliance/filings'),
      ]);
      setSummary(summaryRes || null);
      setProfile(profileRes || null);
      setDocuments(Array.isArray(docsRes) ? docsRes : []);
      setFilings(Array.isArray(filingsRes) ? filingsRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load compliance data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Profile handling
  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPatch('/private/compliance/profile', profile || {});
      toast.success('Profile updated successfully');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not update profile'));
    }
  };

  // Filing handling
  const handleFilingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/private/compliance/filings', filingForm);
      toast.success('Filing created successfully');
      setFilingModalOpen(false);
      setEditingFiling(null);
      setFilingForm({ form: 'gstr-1', period: '', due_date: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create filing'));
    }
  };

  // GST Calculator
  const handleGstCalc = () => {
    const params = new URLSearchParams();
    params.set('taxable_value', gstForm.taxable_value || '0');
    params.set('gst_rate', gstForm.gst_rate || '18');
    params.set('cess_rate', gstForm.cess_rate || '0');
    apiGet<GSTSplit>(`/private/compliance/gst-split?${params.toString()}`)
      .then(setGstSplit)
      .catch(err => {
        toast.error(apiErrorMessage(err, 'GST calculation failed'));
        setGstSplit(null);
      });
  };

  // Filtered data
  const filteredDocuments = useMemo(() => {
    return documents.filter(d => {
      const matchesSearch = d.doc_number?.toLowerCase().includes(search.toLowerCase()) ||
                           d.id?.toLowerCase().includes(search.toLowerCase());
      const matchesType = !docTypeFilter || d.doc_type === docTypeFilter;
      const matchesStatus = !docStatusFilter || d.status === docStatusFilter;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [documents, search, docTypeFilter, docStatusFilter]);

  // Columns
  const docColumns: ColumnDef<Document>[] = useMemo(() => [
    {
      accessorKey: 'doc_type',
      header: 'Type',
      cell: ({ getValue }) => {
        const type = getValue<DocumentType>();
        return <Badge variant={TYPE_BADGE_TONE[type] || 'outline'}>{type.replace('-', ' ')}</Badge>;
      },
    },
    {
      accessorKey: 'doc_number',
      header: 'Document Number',
      cell: ({ getValue }) => <span className="font-mono text-xs text-slate-600">{getValue<string | null>() || '-'}</span>,
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => {
        const status = getValue<FilingStatus>();
        return <Badge variant={STATUS_BADGE_TONE[status] || 'outline'}>{status}</Badge>;
      },
    },
    {
      accessorKey: 'filed_at',
      header: 'Filed At',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{FORMAT_DATE(getValue<string | null>())}</span>,
    },
  ], []);

  const filingColumns: ColumnDef<Filing>[] = useMemo(() => [
    {
      accessorKey: 'form',
      header: 'Form',
      cell: ({ getValue }) => {
        const form = getValue<FilingType>();
        return <span className="font-medium text-slate-900">{form.replace('-', ' ').toUpperCase()}</span>;
      },
    },
    {
      accessorKey: 'period',
      header: 'Period',
      cell: ({ getValue }) => <span className="font-mono text-xs text-slate-600">{getValue<string>()}</span>,
    },
    {
      accessorKey: 'due_date',
      header: 'Due Date',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{FORMAT_DATE(getValue<string | null>())}</span>,
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => {
        const status = getValue<FilingStatus>();
        return <Badge variant={STATUS_BADGE_TONE[status] || 'outline'}>{status}</Badge>;
      },
    },
  ], []);

  const docTable = useReactTable({
    data: filteredDocuments,
    columns: docColumns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const filingTable = useReactTable({
    data: filings,
    columns: filingColumns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // Loading state
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Compliance Management</h1>
        </div>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  // Empty state
  if (activeTab === 'dashboard') {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Compliance Management</h1>
        <p className="text-sm text-slate-500">
          Manage GST compliance, e-invoices, e-way bills, and tax filings for Indian operations.
        </p>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Pending Filings', value: summary?.pending_filings ?? 0, icon: Calendar },
            { label: 'Overdue Filings', value: summary?.overdues ?? 0, icon: Shield },
            { label: 'E-Invoices', value: summary?.e_invoices ?? 0, icon: FileText },
            { label: 'E-Way Bills', value: summary?.e_waybills ?? 0, icon: FileText },
          ].map((kpi) => (
            <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{kpi.label}</p>
                <kpi.icon className="h-4 w-4 text-slate-300" />
              </div>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
            </Card>
          ))}
        </div>

        <Card className="!rounded-none border-slate-200 bg-white shadow-none">
          <div className="p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Quick Actions</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <Button variant="outline" onClick={() => setActiveTab('profile')}>
                Edit Profile
              </Button>
              <Button variant="outline" onClick={() => setActiveTab('calculators')}>
                GST Calculator
              </Button>
              <Button variant="outline" onClick={() => setActiveTab('documents')}>
                View Documents
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 capitalize">
          {activeTab.replace('-', ' ')}
        </h1>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      {activeTab === 'profile' && profile && (
        <Card className="!rounded-none border-slate-200 bg-white shadow-none">
          <form onSubmit={handleProfileUpdate} className="p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Organization Name"
                name="name"
                value={profile.name || ''}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                required
              />
              <Input
                label="GSTIN"
                name="gstin"
                value={profile.gstin || ''}
                onChange={(e) => setProfile({ ...profile, gstin: e.target.value })}
                required
                placeholder="27AABCDEFG1Z"
              />
            </div>
            <Input
              label="Business Description"
              name="business_description"
              value={profile.business_description || ''}
              onChange={(e) => setProfile({ ...profile, business_description: e.target.value })}
              multiline
              rows={3}
            />
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button type="submit" variant="primary">
                Update Profile
              </Button>
            </div>
          </form>
        </Card>
      )}

      {activeTab === 'documents' && (
        <>
          <div className="flex gap-3">
            <div className="flex-1 min-w-64">
              <Input
                placeholder="Search by document number..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>
            <Select
              placeholder="Filter by type..."
              value={docTypeFilter}
              onChange={(e) => setDocTypeFilter(e.target.value)}
            >
              <option value="">All Types</option>
              {(['e-invoice', 'e-waybill', 'invoice', 'bill', 'credit-note', 'debit-note'] as DocumentType[]).map(type => (
                <option key={type} value={type}>
                  {type.replace('-', ' ')}
                </option>
              ))}
            </Select>
            <Select
              placeholder="Filter by status..."
              value={docStatusFilter}
              onChange={(e) => setDocStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              {(['not_fileable', 'pending', 'filed', 'error', 'success'] as FilingStatus[]).map(status => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </Select>
          </div>

          <Card className="!rounded-none border-slate-200 bg-white shadow-none">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">Type</th>
                    <th className="px-3 py-2 text-left">Document Number</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Filed At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDocuments.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                        No documents found
                      </td>
                    </tr>
                  ) : (
                    docTable.getRowModel().getRows().map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50">
                        {docTable.getAllColumns().map((column) => (
                          <td key={column.id} className="px-3 py-2">
                            {flexRender(column.columnDef, row.getCellContext())}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {activeTab === 'calculators' && (
        <Card className="!rounded-none border-slate-200 bg-white shadow-none">
          <div className="p-4 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">GST Calculator</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label="Taxable Value (₹)"
                name="taxable_value"
                value={gstForm.taxable_value}
                onChange={(e) => setGstForm({ ...gstForm, taxable_value: e.target.value })}
                type="number"
                placeholder="0.00"
              />
              <Input
                label="GST Rate (%)"
                name="gst_rate"
                value={gstForm.gst_rate}
                onChange={(e) => setGstForm({ ...gstForm, gst_rate: e.target.value })}
                type="number"
                placeholder="18"
              />
              <Input
                label="CESS Rate (%)"
                name="cess_rate"
                value={gstForm.cess_rate}
                onChange={(e) => setGstForm({ ...gstForm, cess_rate: e.target.value })}
                type="number"
                placeholder="0"
              />
            </div>
            <Button onClick={handleGstCalc} variant="primary">
              Calculate
            </Button>

            {gstSplit && (
              <div className="mt-4 p-4 bg-slate-50 rounded-lg">
                <h4 className="text-sm font-bold text-slate-900 mb-2">Calculation Results</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <p className="text-xs text-slate-500">Taxable Value</p>
                    <p className="font-medium text-slate-900">{money(gstSplit.taxable_value)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Total Tax</p>
                    <p className="font-medium text-slate-900">{money(gstSplit.total_tax)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">IGST</p>
                    <p className="font-medium text-slate-900">{money(gstSplit.igst)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">CGST + SGST</p>
                    <p className="font-medium text-slate-900">
                      {money(gstSplit.cgst)} + {money(gstSplit.sgst)}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {activeTab === 'filings' && (
        <Card className="!rounded-none border-slate-200 bg-white shadow-none">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-3 py-2 text-left">Form</th>
                  <th className="px-3 py-2 text-left">Period</th>
                  <th className="px-3 py-2 text-left">Due Date</th>
                  <th className="px-3 py-2 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filings.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                      No filings found
                    </td>
                  </tr>
                ) : (
                  filingTable.getRowModel().getRows().map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      {filingTable.getAllColumns().map((column) => (
                        <td key={column.id} className="px-3 py-2">
                          {flexRender(column.columnDef, row.getCellContext())}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Toaster position="top-right" />
    </div>
  );
}