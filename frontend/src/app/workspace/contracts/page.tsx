'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Badge,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Label,
  Textarea,
  DatePicker,
  Alert,
  AlertDescription,
  Progress,
  Tooltip,
  TooltipProvider,
  TooltipTrigger,
  TooltipContent,
  Avatar,
  Separator,
  ScrollArea,
} from '@/components/ui';
import {
  Plus,
  Search,
  Filter,
  Download,
  Eye,
  Edit,
  Trash2,
  FileText,
  Signature,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Calendar,
  DollarSign,
  Shield,
  RefreshCw,
  BarChart2,
  Settings,
  Copy,
  Mail,
  Bell,
  History,
  MoreHorizontal,
} from 'lucide-react';
import { format, parseISO, isBefore, addDays, differenceInDays } from 'date-fns';
import { useAuthStore } from '@/stores/auth-store';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/utils';

const CONTRACT_TYPES = [
  'purchase_agreement',
  'supply_agreement',
  'service_agreement',
  'master_services_agreement',
  'statement_of_work',
  'non_disclosure_agreement',
  'partnership_agreement',
  'licensing_agreement',
  'maintenance_agreement',
  'consulting_agreement',
  'distribution_agreement',
  'franchise_agreement',
  'joint_venture_agreement',
  'custom',
] as const;

const CONTRACT_STATUSES = [
  'draft',
  'under_review',
  'pending_approval',
  'approved',
  'pending_signature',
  'partially_signed',
  'executed',
  'active',
  'expired',
  'terminated',
  'renewed',
  'archived',
  'cancelled',
] as const;

const RISK_LEVELS = ['low', 'medium', 'high', 'critical'] as const;

const STATUS_COLORS: Record<string, 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning'> = {
  draft: 'secondary',
  under_review: 'warning',
  pending_approval: 'warning',
  approved: 'success',
  pending_signature: 'warning',
  partially_signed: 'warning',
  executed: 'success',
  active: 'default',
  expired: 'destructive',
  terminated: 'destructive',
  renewed: 'success',
  archived: 'outline',
  cancelled: 'destructive',
};

const RISK_COLORS: Record<string, 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning'> = {
  low: 'success',
  medium: 'warning',
  high: 'destructive',
  critical: 'destructive',
};

function formatType(type: string) {
  return type.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function formatStatus(status: string) {
  return status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function getDaysUntilExpiry(expirationDate: string | null) {
  if (!expirationDate) return null;
  const exp = parseISO(expirationDate);
  const now = new Date();
  return differenceInDays(exp, now);
}

export default function ContractsPage() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const [contracts, setContracts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [stats, setStats] = useState<any>(null);
  const [selectedContract, setSelectedContract] = useState<any>(null);
  const [detailTab, setDetailTab] = useState('overview');
  const [detailTabData, setDetailTabData] = useState<Record<string, any>>({});
  const [detailTabLoading, setDetailTabLoading] = useState('');
  const [detailTabError, setDetailTabError] = useState('');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showDetailDialog, setShowDetailDialog] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    type: 'purchase_agreement',
    status: 'draft',
    riskLevel: 'medium',
    value: '',
    currency: 'USD',
    effectiveDate: '',
    expirationDate: '',
    renewalType: 'no_renewal',
    renewalNoticeDays: 30,
    supplierId: '',
    ownerId: user?.id,
    parties: [
      {
        role: 'buyer',
        organizationName: user?.organization_name || '',
        legalEntityName: '',
        address: { line1: '', city: '', state: '', postalCode: '', country: 'India' },
        contactPerson: { name: '', title: '', email: '', phone: '' },
      },
      {
        role: 'seller',
        organizationName: '',
        legalEntityName: '',
        address: { line1: '', city: '', state: '', postalCode: '', country: 'India' },
        contactPerson: { name: '', title: '', email: '', phone: '' },
      },
    ],
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState('list');

  const fetchContracts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
        sortBy,
        sortOrder,
      });
      if (search) params.append('search', search);
      if (statusFilter) params.append('status', statusFilter);
      if (typeFilter) params.append('type', typeFilter);
      if (riskFilter) params.append('riskLevel', riskFilter);

      const response = await api.get(`/contract-management/contracts?${params}`);
      setContracts(response.data.data);
      setTotal(response.data.total);
    } catch (error) {
      console.error('Failed to fetch contracts:', error);
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter, typeFilter, riskFilter, sortBy, sortOrder]);

  const fetchStats = useCallback(async () => {
    try {
      const response = await api.get('/contract-management/contracts/stats');
      setStats(response.data);
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  }, []);

  useEffect(() => {
    fetchContracts();
    fetchStats();
  }, [fetchContracts, fetchStats]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});

    try {
      const payload = {
        ...formData,
        value: formData.value ? parseFloat(formData.value) : undefined,
        renewalNoticeDays: Number(formData.renewalNoticeDays) || 30,
        effectiveDate: formData.effectiveDate ? new Date(formData.effectiveDate).toISOString() : undefined,
        expirationDate: formData.expirationDate ? new Date(formData.expirationDate).toISOString() : undefined,
        parties: formData.parties.filter(p => p.organizationName && p.legalEntityName),
      };

      await api.post('/contract-management/contracts', payload);
      setShowCreateDialog(false);
      fetchContracts();
      fetchStats();
      resetForm();
    } catch (error: any) {
      if (error.response?.data?.message) {
        setFormErrors({ general: error.response.data.message });
      } else if (error.response?.data?.errors) {
        const errors: Record<string, string> = {};
        error.response.data.errors.forEach((err: any) => {
          errors[err.field] = err.message;
        });
        setFormErrors(errors);
      } else {
        setFormErrors({ general: 'Failed to create contract' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      title: '',
      description: '',
      type: 'purchase_agreement',
      status: 'draft',
      riskLevel: 'medium',
      value: '',
      currency: 'USD',
      effectiveDate: '',
      expirationDate: '',
      renewalType: 'no_renewal',
      renewalNoticeDays: 30,
      supplierId: '',
      ownerId: user?.id,
      parties: [
        {
          role: 'buyer',
          organizationName: user?.organization_name || '',
          legalEntityName: '',
          address: { line1: '', city: '', state: '', postalCode: '', country: 'India' },
          contactPerson: { name: '', title: '', email: '', phone: '' },
        },
        {
          role: 'seller',
          organizationName: '',
          legalEntityName: '',
          address: { line1: '', city: '', state: '', postalCode: '', country: 'India' },
          contactPerson: { name: '', title: '', email: '', phone: '' },
        },
      ],
    });
  };

  const handleView = async (contract: any) => {
    setSelectedContract(contract);
    setDetailTab('overview');
    setDetailTabData({});
    setDetailTabError('');
    setShowDetailDialog(true);
    try {
      const response = await api.get(`/contract-management/contracts/${contract.id}`);
      setSelectedContract(response.data?.data || response.data || contract);
    } catch (error) {
      console.error('Failed to fetch contract details:', error);
    }
  };

  const fetchContractTab = async (tab: string, contractId: string) => {
    if (tab === 'overview' || Object.prototype.hasOwnProperty.call(detailTabData, tab)) return;
    setDetailTabLoading(tab);
    setDetailTabError('');
    try {
      const endpoints: Record<string, string> = {
        versions: `/contract-management/contracts/${contractId}/versions`,
        approvals: `/contract-management/contracts/${contractId}/approvals`,
        obligations: `/contract-management/contracts/${contractId}/obligations`,
        documents: `/contract-management/contracts/${contractId}/documents`,
        signatures: `/contract-management/contracts/${contractId}/signatures`,
        amendments: `/contract-management/contracts/${contractId}/amendments`,
        analytics: '/contract-management/contracts/analytics',
      };
      const response = await api.get(endpoints[tab]);
      setDetailTabData((current) => ({ ...current, [tab]: response.data?.data ?? response.data }));
    } catch (error) {
      setDetailTabError((error as any)?.response?.data?.message || `Failed to load ${tab}.`);
    } finally {
      setDetailTabLoading('');
    }
  };

  const contractTabRows = (tab: string): any[] => {
    const value = detailTabData[tab];
    if (Array.isArray(value)) return value;
    return Array.isArray(value?.data) ? value.data : [];
  };

  const openContractTab = (tab: string) => {
    setDetailTab(tab);
    if (selectedContract) void fetchContractTab(tab, selectedContract.id);
  };

  const versions = contractTabRows('versions');
  const approvals = contractTabRows('approvals');
  const obligations = contractTabRows('obligations');
  const documents = contractTabRows('documents');
  const signatures = contractTabRows('signatures');
  const amendments = contractTabRows('amendments');

  const handleEdit = (contract: any) => {
    router.push(`/workspace/contracts/${contract.id}/edit`);
  };

  const handleDelete = async (contract: any) => {
    if (!confirm(`Are you sure you want to archive "${contract.title}"?`)) return;
    try {
      await api.delete(`/contract-management/contracts/${contract.id}`);
      fetchContracts();
      fetchStats();
    } catch (error) {
      console.error('Failed to archive contract:', error);
      alert('Failed to archive contract');
    }
  };

  const handleInitiateSignature = async (contract: any) => {
    router.push(`/workspace/contracts/${contract.id}/sign`);
  };

  const handleRenew = (contract: any) => {
    router.push(`/workspace/contracts/${contract.id}/renew`);
  };

  const handleComplianceCheck = async (contract: any) => {
    try {
      const response = await api.post(`/contract-management/contracts/${contract.id}/compliance-check`);
      alert(JSON.stringify(response.data, null, 2));
    } catch (error) {
      console.error('Compliance check failed:', error);
    }
  };

  const handleExport = async () => {
    try {
      const response = await api.get('/contract-management/contracts/export', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `contracts-${format(new Date(), 'yyyy-MM-dd')}.json`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Export failed:', error);
    }
  };

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const getSortIcon = (field: string) => {
    if (sortBy !== field) return <ChevronDown className="w-4 h-4 text-muted-foreground" />;
    return sortOrder === 'asc' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Contract Management</h1>
          <p className="text-muted-foreground mt-1">
            Manage contracts, approvals, obligations, signatures, and renewals
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExport} disabled={loading}>
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>
          <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
            <DialogTrigger asChild>
              <Button onClick={() => { resetForm(); setShowCreateDialog(true); }}>
                <Plus className="w-4 h-4 mr-2" />
                New Contract
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Create New Contract</DialogTitle>
                <DialogDescription>Fill in the contract details to create a new contract</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-6 p-4">
                {formErrors.general && (
                  <Alert variant="destructive">
                    <AlertDescription>{formErrors.general}</AlertDescription>
                  </Alert>
                )}

                <Tabs defaultValue="basic" className="space-y-4">
                  <TabsList>
                    <TabsTrigger value="basic">Basic Info</TabsTrigger>
                    <TabsTrigger value="parties">Parties</TabsTrigger>
                    <TabsTrigger value="terms">Terms & Conditions</TabsTrigger>
                    <TabsTrigger value="financial">Financial</TabsTrigger>
                  </TabsList>

                  <TabsContent value="basic" className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="title">Title *</Label>
                        <Input
                          id="title"
                          value={formData.title}
                          onChange={e => setFormData({ ...formData, title: e.target.value })}
                          placeholder="Enter contract title"
                          error={formErrors.title}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="type">Contract Type *</Label>
                        <Select
                          value={formData.type}
                          onValueChange={value => setFormData({ ...formData, type: value })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                          <SelectContent>
                            {CONTRACT_TYPES.map(type => (
                              <SelectItem key={type} value={type}>{formatType(type)}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="status">Status</Label>
                        <Select
                          value={formData.status}
                          onValueChange={value => setFormData({ ...formData, status: value })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                          <SelectContent>
                            {CONTRACT_STATUSES.map(status => (
                              <SelectItem key={status} value={status}>{formatStatus(status)}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="riskLevel">Risk Level</Label>
                        <Select
                          value={formData.riskLevel}
                          onValueChange={value => setFormData({ ...formData, riskLevel: value })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select risk level" />
                          </SelectTrigger>
                          <SelectContent>
                            {RISK_LEVELS.map(risk => (
                              <SelectItem key={risk} value={risk}>
                                {risk.charAt(0).toUpperCase() + risk.slice(1)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="value">Contract Value</Label>
                        <Input
                          id="value"
                          type="number"
                          step="0.01"
                          value={formData.value}
                          onChange={e => setFormData({ ...formData, value: e.target.value })}
                          placeholder="0.00"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="currency">Currency</Label>
                        <Select
                          value={formData.currency}
                          onValueChange={value => setFormData({ ...formData, currency: value })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select currency" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="USD">USD</SelectItem>
                            <SelectItem value="INR">INR</SelectItem>
                            <SelectItem value="EUR">EUR</SelectItem>
                            <SelectItem value="GBP">GBP</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="effectiveDate">Effective Date</Label>
                        <Input
                          id="effectiveDate"
                          type="date"
                          value={formData.effectiveDate}
                          onChange={e => setFormData({ ...formData, effectiveDate: e.target.value })}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="expirationDate">Expiration Date</Label>
                        <Input
                          id="expirationDate"
                          type="date"
                          value={formData.expirationDate}
                          onChange={e => setFormData({ ...formData, expirationDate: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="description">Description</Label>
                      <Textarea
                        id="description"
                        value={formData.description}
                        onChange={e => setFormData({ ...formData, description: e.target.value })}
                        placeholder="Contract description..."
                        rows={3}
                      />
                    </div>
                  </TabsContent>

                  <TabsContent value="parties" className="space-y-4">
                    {formData.parties.map((party, index) => (
                      <Card key={index} className="space-y-4 p-4">
                        <div className="flex items-center justify-between">
                          <h4 className="font-medium">{party.role.charAt(0).toUpperCase() + party.role.slice(1)} Party</h4>
                          {formData.parties.length > 2 && (
                            <Button variant="ghost" size="icon" onClick={() => {
                              const newParties = [...formData.parties];
                              newParties.splice(index, 1);
                              setFormData({ ...formData, parties: newParties });
                            }}>
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor={`orgName-${index}`}>Organization Name *</Label>
                            <Input
                              id={`orgName-${index}`}
                              value={party.organizationName}
                              onChange={e => {
                                const newParties = [...formData.parties];
                                newParties[index] = { ...newParties[index], organizationName: e.target.value };
                                setFormData({ ...formData, parties: newParties });
                              }}
                              placeholder="Organization name"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`legalName-${index}`}>Legal Entity Name *</Label>
                            <Input
                              id={`legalName-${index}`}
                              value={party.legalEntityName}
                              onChange={e => {
                                const newParties = [...formData.parties];
                                newParties[index] = { ...newParties[index], legalEntityName: e.target.value };
                                setFormData({ ...formData, parties: newParties });
                              }}
                              placeholder="Legal entity name"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`contactName-${index}`}>Contact Person Name</Label>
                            <Input
                              id={`contactName-${index}`}
                              value={party.contactPerson.name}
                              onChange={e => {
                                const newParties = [...formData.parties];
                                newParties[index] = {
                                  ...newParties[index],
                                  contactPerson: { ...newParties[index].contactPerson, name: e.target.value },
                                };
                                setFormData({ ...formData, parties: newParties });
                              }}
                              placeholder="Contact name"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`contactEmail-${index}`}>Contact Email</Label>
                            <Input
                              id={`contactEmail-${index}`}
                              type="email"
                              value={party.contactPerson.email}
                              onChange={e => {
                                const newParties = [...formData.parties];
                                newParties[index] = {
                                  ...newParties[index],
                                  contactPerson: { ...newParties[index].contactPerson, email: e.target.value },
                                };
                                setFormData({ ...formData, parties: newParties });
                              }}
                              placeholder="contact@company.com"
                            />
                          </div>
                          <div className="space-y-2 md:col-span-2">
                            <Label htmlFor={`address-${index}`}>Address</Label>
                            <Input
                              id={`address-${index}`}
                              value={party.address.line1}
                              onChange={e => {
                                const newParties = [...formData.parties];
                                newParties[index] = {
                                  ...newParties[index],
                                  address: { ...newParties[index].address, line1: e.target.value },
                                };
                                setFormData({ ...formData, parties: newParties });
                              }}
                              placeholder="Street address"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`city-${index}`}>City</Label>
                            <Input
                              id={`city-${index}`}
                              value={party.address.city}
                              onChange={e => {
                                const newParties = [...formData.parties];
                                newParties[index] = {
                                  ...newParties[index],
                                  address: { ...newParties[index].address, city: e.target.value },
                                };
                                setFormData({ ...formData, parties: newParties });
                              }}
                              placeholder="City"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`state-${index}`}>State</Label>
                            <Input
                              id={`state-${index}`}
                              value={party.address.state}
                              onChange={e => {
                                const newParties = [...formData.parties];
                                newParties[index] = {
                                  ...newParties[index],
                                  address: { ...newParties[index].address, state: e.target.value },
                                };
                                setFormData({ ...formData, parties: newParties });
                              }}
                              placeholder="State"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`postal-${index}`}>Postal Code</Label>
                            <Input
                              id={`postal-${index}`}
                              value={party.address.postalCode}
                              onChange={e => {
                                const newParties = [...formData.parties];
                                newParties[index] = {
                                  ...newParties[index],
                                  address: { ...newParties[index].address, postalCode: e.target.value },
                                };
                                setFormData({ ...formData, parties: newParties });
                              }}
                              placeholder="Postal code"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`country-${index}`}>Country</Label>
                            <Input
                              id={`country-${index}`}
                              value={party.address.country}
                              onChange={e => {
                                const newParties = [...formData.parties];
                                newParties[index] = {
                                  ...newParties[index],
                                  address: { ...newParties[index].address, country: e.target.value },
                                };
                                setFormData({ ...formData, parties: newParties });
                              }}
                              placeholder="Country"
                            />
                          </div>
                        </div>
                      </Card>
                    ))}
                    <Button variant="outline" onClick={() => {
                      setFormData({
                        ...formData,
                        parties: [
                          ...formData.parties,
                          {
                            role: formData.parties.length % 2 === 0 ? 'buyer' : 'seller',
                            organizationName: '',
                            legalEntityName: '',
                            address: { line1: '', city: '', state: '', postalCode: '', country: 'India' },
                            contactPerson: { name: '', title: '', email: '', phone: '' },
                          },
                        ],
                      });
                    }}>
                      <Plus className="w-4 h-4 mr-2" />
                      Add Party
                    </Button>
                  </TabsContent>

                  <TabsContent value="terms" className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="renewalType">Renewal Type</Label>
                      <Select
                        value={formData.renewalType}
                        onValueChange={value => setFormData({ ...formData, renewalType: value })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select renewal type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="auto_renew">Auto Renew</SelectItem>
                          <SelectItem value="manual_renew">Manual Renew</SelectItem>
                          <SelectItem value="no_renewal">No Renewal</SelectItem>
                          <SelectItem value="evergreen">Evergreen</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="renewalNoticeDays">Renewal Notice (days)</Label>
                      <Input
                        id="renewalNoticeDays"
                        type="number"
                        value={formData.renewalNoticeDays}
                        onChange={e => setFormData({ ...formData, renewalNoticeDays: parseInt(e.target.value) || 30 })}
                        min="1"
                        max="365"
                      />
                    </div>
                  </TabsContent>

                  <TabsContent value="financial" className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                      Financial terms, payment schedules, and milestones can be configured after contract creation
                      in the contract detail view.
                    </p>
                  </TabsContent>

                </Tabs>

                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button type="button" variant="outline" onClick={() => setShowCreateDialog(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      'Create Contract'
                    )}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Contracts</p>
                  <p className="text-2xl font-bold">{stats.totalContracts}</p>
                </div>
                <div className="p-2 bg-blue-100 rounded-lg">
                  <FileText className="w-5 h-5 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Active</p>
                  <p className="text-2xl font-bold text-green-600">{stats.activeContracts}</p>
                </div>
                <div className="p-2 bg-green-100 rounded-lg">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Pending Approval</p>
                  <p className="text-2xl font-bold text-yellow-600">{stats.pendingApproval}</p>
                </div>
                <div className="p-2 bg-yellow-100 rounded-lg">
                  <Clock className="w-5 h-5 text-yellow-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Pending Signature</p>
                  <p className="text-2xl font-bold text-orange-600">{stats.pendingSignature}</p>
                </div>
                <div className="p-2 bg-orange-100 rounded-lg">
                  <Signature className="w-5 h-5 text-orange-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Expiring Soon</p>
                  <p className="text-2xl font-bold text-red-600">{stats.expiringSoon}</p>
                </div>
                <div className="p-2 bg-red-100 rounded-lg">
                  <AlertTriangle className="w-5 h-5 text-red-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Value</p>
                  <p className="text-2xl font-bold">{formatINR(stats.totalValue)}</p>
                </div>
                <div className="p-2 bg-purple-100 rounded-lg">
                  <DollarSign className="w-5 h-5 text-purple-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Draft</p>
                  <p className="text-2xl font-bold">{stats.draftContracts}</p>
                </div>
                <div className="p-2 bg-gray-100 rounded-lg">
                  <FileText className="w-5 h-5 text-gray-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Expired</p>
                  <p className="text-2xl font-bold text-red-600">{stats.expired}</p>
                </div>
                <div className="p-2 bg-red-100 rounded-lg">
                  <XCircle className="w-5 h-5 text-red-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search contracts..."
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1); }}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={value => { setStatusFilter(value); setPage(1); }}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Statuses</SelectItem>
                {CONTRACT_STATUSES.map(status => (
                  <SelectItem key={status} value={status}>{formatStatus(status)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={value => { setTypeFilter(value); setPage(1); }}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Types</SelectItem>
                {CONTRACT_TYPES.map(type => (
                  <SelectItem key={type} value={type}>{formatType(type)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={riskFilter} onValueChange={value => { setRiskFilter(value); setPage(1); }}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Risk Level" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Risk Levels</SelectItem>
                {RISK_LEVELS.map(risk => (
                  <SelectItem key={risk} value={risk}>
                    {risk.charAt(0).toUpperCase() + risk.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => { setSearch(''); setStatusFilter(''); setTypeFilter(''); setRiskFilter(''); setPage(1); }}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Clear
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Contracts Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-muted-foreground" />
              <p className="mt-2 text-muted-foreground">Loading contracts...</p>
            </div>
          ) : contracts.length === 0 ? (
            <div className="p-8 text-center">
              <FileText className="w-12 h-12 mx-auto text-muted-foreground/50" />
              <h3 className="mt-2 text-lg font-medium">No contracts found</h3>
              <p className="text-muted-foreground">Create your first contract to get started</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="cursor-pointer" onClick={() => handleSort('contractNumber')}>
                        Contract # {getSortIcon('contractNumber')}
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort('title')}>
                        Title {getSortIcon('title')}
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort('type')}>
                        Type {getSortIcon('type')}
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort('status')}>
                        Status {getSortIcon('status')}
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort('riskLevel')}>
                        Risk {getSortIcon('riskLevel')}
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort('value')}>
                        Value {getSortIcon('value')}
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort('expirationDate')}>
                        Expires {getSortIcon('expirationDate')}
                      </TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contracts.map(contract => {
                      const daysUntilExpiry = getDaysUntilExpiry(contract.expirationDate);
                      const isExpiringSoon = daysUntilExpiry !== null && daysUntilExpiry <= 30 && daysUntilExpiry >= 0;
                      const isExpired = daysUntilExpiry !== null && daysUntilExpiry < 0;

                      return (
                        <TableRow key={contract.id} className="hover:bg-muted/50">
                          <TableCell className="font-mono text-sm">{contract.contractNumber}</TableCell>
                          <TableCell>
                            <div>
                              <p className="font-medium">{contract.title}</p>
                              {contract.supplier && (
                                <p className="text-sm text-muted-foreground">{contract.supplier.name}</p>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{formatType(contract.type)}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={STATUS_COLORS[contract.status] || 'default'}>
                              {formatStatus(contract.status)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={RISK_COLORS[contract.riskLevel] || 'default'}>
                              <Shield className="w-3 h-3 mr-1" />
                              {contract.riskLevel.charAt(0).toUpperCase() + contract.riskLevel.slice(1)}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono">
                            {contract.value ? formatINR(contract.value) : '-'}
                          </TableCell>
                          <TableCell>
                            {contract.expirationDate ? (
                              <span className={isExpired ? 'text-destructive' : isExpiringSoon ? 'text-warning' : ''}>
                                {format(parseISO(contract.expirationDate), 'MMM d, yyyy')}
                                {isExpiringSoon && (
                                  <span className="ml-2 text-xs text-warning font-medium">
                                    ({daysUntilExpiry} days)
                                  </span>
                                )}
                                {isExpired && (
                                  <span className="ml-2 text-xs text-destructive font-medium">
                                    (Expired)
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8">
                                  <MoreHorizontal className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleView(contract)}>
                                  <Eye className="w-4 h-4 mr-2" />
                                  View Details
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleEdit(contract)}>
                                  <Edit className="w-4 h-4 mr-2" />
                                  Edit
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {['pending_signature', 'partially_signed'].includes(contract.status) && (
                                  <DropdownMenuItem onClick={() => handleInitiateSignature(contract)}>
                                    <Signature className="w-4 h-4 mr-2" />
                                    Initiate Signature
                                  </DropdownMenuItem>
                                )}
                                {['active', 'executed'].includes(contract.status) && contract.expirationDate && (
                                  <DropdownMenuItem onClick={() => handleRenew(contract)}>
                                    <RefreshCw className="w-4 h-4 mr-2" />
                                    Renew Contract
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuItem onClick={() => handleComplianceCheck(contract)}>
                                  <Shield className="w-4 h-4 mr-2" />
                                  Compliance Check
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => handleDelete(contract)}
                                  className="text-destructive focus:text-destructive"
                                >
                                  <Trash2 className="w-4 h-4 mr-2" />
                                  Archive
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              {total > limit && (
                <div className="flex items-center justify-between p-4 border-t">
                  <p className="text-sm text-muted-foreground">
                    Showing {(page - 1) * limit + 1} to {Math.min(page * limit, total)} of {total} contracts
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.min(Math.ceil(total / limit), p + 1))}
                      disabled={page >= Math.ceil(total / limit)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Detail Dialog */}
      <Dialog open={showDetailDialog} onOpenChange={setShowDetailDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          {selectedContract && (
            <>
              <DialogHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <DialogTitle>{selectedContract.title}</DialogTitle>
                    <DialogDescription>{selectedContract.contractNumber} • {formatType(selectedContract.type)}</DialogDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={STATUS_COLORS[selectedContract.status] || 'default'}>
                      {formatStatus(selectedContract.status)}
                    </Badge>
                    <Badge variant={RISK_COLORS[selectedContract.riskLevel] || 'default'}>
                      <Shield className="w-3 h-3 mr-1" />
                      {selectedContract.riskLevel.charAt(0).toUpperCase() + selectedContract.riskLevel.slice(1)}
                    </Badge>
                  </div>
                </div>
              </DialogHeader>

              <Tabs value={detailTab} onValueChange={openContractTab} className="space-y-4">
                <TabsList>
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="versions">Versions</TabsTrigger>
                  <TabsTrigger value="approvals">Approvals</TabsTrigger>
                  <TabsTrigger value="obligations">Obligations</TabsTrigger>
                  <TabsTrigger value="documents">Documents</TabsTrigger>
                  <TabsTrigger value="signatures">Signatures</TabsTrigger>
                  <TabsTrigger value="amendments">Amendments</TabsTrigger>
                  <TabsTrigger value="analytics">Analytics</TabsTrigger>
                </TabsList>

                <TabsContent value="overview" className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Card>
                      <CardContent className="p-4">
                        <p className="text-sm text-muted-foreground">Contract Value</p>
                        <p className="text-2xl font-bold">{selectedContract.value ? formatINR(selectedContract.value) : 'N/A'}</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <p className="text-sm text-muted-foreground">Currency</p>
                        <p className="text-2xl font-bold">{selectedContract.currency}</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <p className="text-sm text-muted-foreground">Effective Date</p>
                        <p className="text-lg font-medium">{selectedContract.effectiveDate ? format(parseISO(selectedContract.effectiveDate), 'MMM d, yyyy') : 'N/A'}</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <p className="text-sm text-muted-foreground">Expiration Date</p>
                        <p className="text-lg font-medium">
                          {selectedContract.expirationDate ? format(parseISO(selectedContract.expirationDate), 'MMM d, yyyy') : 'N/A'}
                          {selectedContract.expirationDate && getDaysUntilExpiry(selectedContract.expirationDate)! <= 30 && getDaysUntilExpiry(selectedContract.expirationDate)! >= 0 && (
                            <span className="ml-2 text-xs text-warning">({getDaysUntilExpiry(selectedContract.expirationDate)} days)</span>
                          )}
                        </p>
                      </CardContent>
                    </Card>
                  </div>

                  <Card>
                    <CardHeader>
                      <CardTitle>Parties</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {selectedContract.parties?.map((party: any, index: number) => (
                        <div key={index} className="border-b last:border-0 py-3">
                          <p className="font-medium">{party.role.charAt(0).toUpperCase() + party.role.slice(1)}: {party.organizationName}</p>
                          <p className="text-sm text-muted-foreground">{party.legalEntityName}</p>
                          <p className="text-sm text-muted-foreground">{party.contactPerson.name} - {party.contactPerson.email}</p>
                          <p className="text-sm text-muted-foreground">{party.address.line1}, {party.address.city}, {party.address.state} {party.address.postalCode}, {party.address.country}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Key Terms</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {selectedContract.paymentTerms && (
                        <div>
                          <p className="font-medium">Payment Terms</p>
                          <pre className="text-sm text-muted-foreground bg-muted p-2 rounded mt-1 overflow-x-auto">
                            {JSON.stringify(selectedContract.paymentTerms, null, 2)}
                          </pre>
                        </div>
                      )}
                      {selectedContract.sla && (
                        <div>
                          <p className="font-medium">SLA</p>
                          <pre className="text-sm text-muted-foreground bg-muted p-2 rounded mt-1 overflow-x-auto">
                            {JSON.stringify(selectedContract.sla, null, 2)}
                          </pre>
                        </div>
                      )}
                      {selectedContract.terms && (
                        <div>
                          <p className="font-medium">Legal Terms</p>
                          <pre className="text-sm text-muted-foreground bg-muted p-2 rounded mt-1 overflow-x-auto">
                            {JSON.stringify(selectedContract.terms, null, 2)}
                          </pre>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {selectedContract.aiAnalysis && (
                    <Card className="border-blue-200 bg-blue-50">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Shield className="w-4 h-4" />
                          AI Risk Analysis
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <div className="flex items-center gap-4">
                          <div className="text-center p-3 bg-white rounded-lg">
                            <p className="text-2xl font-bold text-blue-600">{selectedContract.aiAnalysis.riskScore || 'N/A'}</p>
                            <p className="text-xs text-muted-foreground">Risk Score</p>
                          </div>
                          {selectedContract.aiAnalysis.summary && (
                            <p className="text-sm flex-1">{selectedContract.aiAnalysis.summary}</p>
                          )}
                        </div>
                        {selectedContract.aiAnalysis.keyRisks?.length > 0 && (
                          <div>
                            <p className="font-medium">Key Risks</p>
                            <ul className="list-disc list-inside text-sm text-muted-foreground mt-1 space-y-1">
                              {selectedContract.aiAnalysis.keyRisks.map((risk: any, i: number) => (
                                <li key={i}>{risk.category}: {risk.description} ({risk.severity})</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {selectedContract.aiAnalysis.missingClauses?.length > 0 && (
                          <div>
                            <p className="font-medium">Missing Clauses</p>
                            <ul className="list-disc list-inside text-sm text-muted-foreground mt-1">
                              {selectedContract.aiAnalysis.missingClauses.map((clause: string, i: number) => (
                                <li key={i}>{clause}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  )}
                </TabsContent>

                <TabsContent value="versions" className="space-y-4">
                  {detailTabLoading === 'versions' ? <p className="text-sm text-muted-foreground">Loading versions…</p> : detailTabError ? <p role="alert" className="text-sm text-destructive">{detailTabError}</p> : versions.length ? versions.map((version: any) => (
                    <Card key={version.id}>
                      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div>
                          <p className="font-medium">Version {version.versionNumber ?? '—'} {version.isMajorVersion ? '(major)' : ''}</p>
                          <p className="text-sm text-muted-foreground">{version.changeSummary || version.description || 'No change summary recorded.'}</p>
                          {version.createdAt && <p className="mt-1 text-xs text-muted-foreground">Created {format(parseISO(version.createdAt), 'MMM d, yyyy p')}</p>}
                        </div>
                        <Badge variant="outline">{formatStatus(version.status || 'draft')}</Badge>
                      </CardContent>
                    </Card>
                  )) : <p className="text-sm text-muted-foreground">No contract versions have been recorded.</p>}
                </TabsContent>

                <TabsContent value="approvals" className="space-y-4">
                  {detailTabLoading === 'approvals' ? <p className="text-sm text-muted-foreground">Loading approvals…</p> : detailTabError ? <p role="alert" className="text-sm text-destructive">{detailTabError}</p> : approvals.length ? approvals.map((approval: any) => (
                    <Card key={approval.id}>
                      <CardContent className="flex flex-wrap items-start justify-between gap-3 p-4">
                        <div>
                          <p className="font-medium">{formatStatus(approval.type || approval.level || 'Approval')} {approval.level ? `· Level ${approval.level}` : ''}</p>
                          <p className="text-sm text-muted-foreground">{approval.comments || approval.metadata?.comments || 'No approval comments.'}</p>
                          {approval.createdAt && <p className="mt-1 text-xs text-muted-foreground">Requested {format(parseISO(approval.createdAt), 'MMM d, yyyy p')}</p>}
                        </div>
                        <Badge variant={approval.status === 'approved' ? 'default' : approval.status === 'rejected' ? 'destructive' : 'outline'}>{formatStatus(approval.status || 'pending')}</Badge>
                      </CardContent>
                    </Card>
                  )) : <p className="text-sm text-muted-foreground">No approval workflows have been created.</p>}
                </TabsContent>

                <TabsContent value="obligations" className="space-y-4">
                  {detailTabLoading === 'obligations' ? <p className="text-sm text-muted-foreground">Loading obligations…</p> : detailTabError ? <p role="alert" className="text-sm text-destructive">{detailTabError}</p> : obligations.length ? obligations.map((obligation: any) => (
                    <Card key={obligation.id}>
                      <CardContent className="flex flex-wrap items-start justify-between gap-3 p-4">
                        <div>
                          <p className="font-medium">{obligation.title}</p>
                          <p className="text-sm text-muted-foreground">{formatStatus(obligation.type || 'custom')} · Due {obligation.dueDate ? format(parseISO(obligation.dueDate), 'MMM d, yyyy') : 'not set'}</p>
                          {obligation.description && <p className="mt-1 text-sm">{obligation.description}</p>}
                          <p className="mt-1 text-xs text-muted-foreground">Progress: {obligation.metadata?.progress ?? 0}%{obligation.responsibleUser?.email ? ` · ${obligation.responsibleUser.email}` : ''}</p>
                        </div>
                        <Badge variant={obligation.status === 'completed' ? 'default' : obligation.status === 'overdue' ? 'destructive' : 'outline'}>{formatStatus(obligation.status || 'pending')}</Badge>
                      </CardContent>
                    </Card>
                  )) : <p className="text-sm text-muted-foreground">No obligations have been recorded.</p>}
                </TabsContent>

                <TabsContent value="documents" className="space-y-4">
                  {detailTabLoading === 'documents' ? <p className="text-sm text-muted-foreground">Loading documents…</p> : detailTabError ? <p role="alert" className="text-sm text-destructive">{detailTabError}</p> : documents.length ? documents.map((document: any) => (
                    <Card key={document.id}>
                      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div>
                          <p className="font-medium">{document.title}</p>
                          <p className="text-sm text-muted-foreground">{document.fileName || 'File'} · {formatStatus(document.type || 'other')} · Version {document.version || 1}</p>
                        </div>
                        <Badge variant="outline">{formatStatus(document.status || 'draft')}</Badge>
                      </CardContent>
                    </Card>
                  )) : <p className="text-sm text-muted-foreground">No contract documents have been attached.</p>}
                </TabsContent>

                <TabsContent value="signatures" className="space-y-4">
                  {detailTabLoading === 'signatures' ? <p className="text-sm text-muted-foreground">Loading signatures…</p> : detailTabError ? <p role="alert" className="text-sm text-destructive">{detailTabError}</p> : signatures.length ? signatures.map((signature: any) => (
                    <Card key={signature.id}>
                      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div>
                          <p className="font-medium">{signature.signerName}</p>
                          <p className="text-sm text-muted-foreground">{signature.signerEmail} · {formatStatus(signature.provider || 'internal')}</p>
                          {signature.signedAt && <p className="mt-1 text-xs text-muted-foreground">Signed {format(parseISO(signature.signedAt), 'MMM d, yyyy p')}</p>}
                        </div>
                        <Badge variant={signature.status === 'signed' ? 'default' : signature.status === 'declined' ? 'destructive' : 'outline'}>{formatStatus(signature.status || 'pending')}</Badge>
                      </CardContent>
                    </Card>
                  )) : <p className="text-sm text-muted-foreground">No signature requests have been sent.</p>}
                </TabsContent>

                <TabsContent value="amendments" className="space-y-4">
                  {detailTabLoading === 'amendments' ? <p className="text-sm text-muted-foreground">Loading amendments…</p> : detailTabError ? <p role="alert" className="text-sm text-destructive">{detailTabError}</p> : amendments.length ? amendments.map((amendment: any) => (
                    <Card key={amendment.id}>
                      <CardContent className="flex flex-wrap items-start justify-between gap-3 p-4">
                        <div>
                          <p className="font-medium">{amendment.amendmentNumber} · {amendment.title}</p>
                          <p className="text-sm text-muted-foreground">{amendment.changesSummary || amendment.reason || 'No change summary recorded.'}</p>
                          {amendment.effectiveDate && <p className="mt-1 text-xs text-muted-foreground">Effective {format(parseISO(amendment.effectiveDate), 'MMM d, yyyy')}</p>}
                        </div>
                        <Badge variant="outline">{formatStatus(amendment.status || 'draft')}</Badge>
                      </CardContent>
                    </Card>
                  )) : <p className="text-sm text-muted-foreground">No amendments have been recorded.</p>}
                </TabsContent>

                <TabsContent value="analytics" className="space-y-4">
                  {detailTabLoading === 'analytics' ? <p className="text-sm text-muted-foreground">Loading contract analytics…</p> : detailTabError ? <p role="alert" className="text-sm text-destructive">{detailTabError}</p> : detailTabData.analytics ? (
                    <Card><CardHeader><CardTitle>Workspace Contract Analytics</CardTitle></CardHeader><CardContent>
                      <pre className="max-h-96 overflow-auto rounded bg-muted p-4 text-xs">{JSON.stringify(detailTabData.analytics, null, 2)}</pre>
                    </CardContent></Card>
                  ) : <p className="text-sm text-muted-foreground">No analytics data is available.</p>}
                </TabsContent>
              </Tabs>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
