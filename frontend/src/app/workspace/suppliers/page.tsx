'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BarChart3, Building2, Globe2, Search, Star, Users } from '@/components/icons/lucide-fallback';
import { apiGet, apiPut } from '@/lib/api';
import { logger } from '@/lib/logger';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal } from '@/components/ui/modal';
import { Toaster, toast } from 'sonner';
import { COUNTRY_OPTIONS } from '@/lib/catalog-options';
import { formatDecimal, getFullImageUrl } from '@/lib/utils';
import { EntityKindBadge } from '@/components/entity-kind-badge';
import {
  displayEntityName,
  organizationKind,
  organizationProfileHref,
} from '@/lib/entity';
import { useAuthStore } from '@/stores/auth-store';

const MANAGED_NETWORK_ROLES = [
  'org_admin',
  'workspace_owner',
  'procurement_manager',
  'approver',
  'finance_viewer',
  'owner',
  'super_admin',
];
const SCORECARD_ROLES = [
  'org_admin',
  'workspace_owner',
  'procurement_manager',
  'finance_viewer',
  'owner',
  'super_admin',
];
const CONNECTION_MANAGER_ROLES = ['org_admin', 'workspace_owner', 'owner', 'super_admin'];

interface Supplier {
  id: string;
  org_id?: string;
  company_name?: string;
  description?: string;
  company_type?: string;
  trust_score?: number;
  verification_status?: string;
  is_verified?: boolean;
  region?: string;
  location?: string;
  main_products?: string[];
  certifications_count?: number;
  product_count?: number;
  organization?: { id?: string; state?: string; country?: string; type?: string; logo_url?: string };
  logo_url?: string;
}

interface SupplierScorecard {
  supplier_id: string;
  supplier_name: string;
  components_supplied: number;
  avg_reliability_score: number;
  avg_delivery_score: number;
  avg_quality_score: number;
  avg_response_score: number;
  overall_score: number;
  history: Array<{
    id: string;
    reliability: number;
    quality: number;
    delivery: number;
    role?: string;
    status?: string;
  }>;
}

export default function SuppliersPage() {
  const { user } = useAuthStore();
  const role = String(user?.role || '').toLowerCase();
  const canViewManaged = MANAGED_NETWORK_ROLES.includes(role);
  const canViewScorecard = SCORECARD_ROLES.includes(role);
  const canManageConnections = CONNECTION_MANAGER_ROLES.includes(role);
  const [activeTab, setActiveTab] = useState('discover');
  const [discovered, setDiscovered] = useState<Supplier[]>([]);
  const [managed, setManaged] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('');
  const [verification, setVerification] = useState('');
  const [connections, setConnections] = useState<any[]>([]);
  const [myOrgId, setMyOrgId] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [scorecardSupplier, setScorecardSupplier] = useState<Supplier | null>(null);
  const [scorecard, setScorecard] = useState<SupplierScorecard | null>(null);
  const [scorecardLoading, setScorecardLoading] = useState(false);

  const fetchSuppliers = async () => {
    if (!query || query.trim().length < 2) {
      setDiscovered([]);
      return;
    }
    setLoading(true);
    setHasSearched(true);
    try {
      const params: Record<string, string> = {};
      if (query) params.q = query;
      if (location) params.location = location;
      if (verification) params.verification_status = verification;
      const [publicResult, privateResult] = await Promise.all([
        apiGet<{ suppliers: Supplier[] }>('/suppliers', params),
        // The private supplier book is role-gated on the server; skip the call
        // for roles that would always receive a 403 (it previously blanked the
        // managed list and looked like an empty network).
        canViewManaged
          ? apiGet<Supplier[]>('/private/procurement/suppliers').catch(() => [])
          : Promise.resolve([]),
      ]);
      // Your own company is never a sourcing target: keep it out of both the
      // public discovery results and the private supplier book.
      const ownOrgId = user?.organization_id || null;
      const isOwnCompany = (supplier: Supplier) =>
        Boolean(
          ownOrgId &&
            (supplier.org_id === ownOrgId ||
              supplier.id === ownOrgId ||
              supplier.organization?.id === ownOrgId),
        );
      setDiscovered(
        (publicResult.suppliers || []).filter((supplier) => !isOwnCompany(supplier)),
      );
      setManaged(
        (Array.isArray(privateResult) ? privateResult : []).filter(
          (supplier) => !isOwnCompany(supplier),
        ),
      );
    } catch {
      toast.error('Failed to load supplier ecosystem');
    } finally {
      setLoading(false);
    }
  };

  const fetchConnections = async () => {
    setLoading(true);
    try {
      const data = await apiGet<any[]>('/private/iam/connections');
      setConnections(data || []);
      if (typeof window !== 'undefined') {
        setMyOrgId(localStorage.getItem('organization_id'));
      }
    } catch (err) {
      logger.error('Failed to load connections', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptConnection = async (id: string) => {
    try {
      await apiPut(`/private/iam/connections/${id}/accept`);
      toast.success('Connection request accepted!');
      fetchConnections();
    } catch {
      toast.error('Failed to accept connection request');
    }
  };

  const handleRejectConnection = async (id: string) => {
    try {
      await apiPut(`/private/iam/connections/${id}/reject`);
      toast.success('Connection request rejected');
      fetchConnections();
    } catch {
      toast.error('Failed to reject connection request');
    }
  };

  const openScorecard = async (supplier: Supplier) => {
    if (!canViewScorecard) {
      toast.error('Your role does not have access to supplier scorecards');
      return;
    }
    setScorecardSupplier(supplier);
    setScorecard(null);
    setScorecardLoading(true);
    try {
      const data = await apiGet<SupplierScorecard>(
        `/private/procurement/suppliers/${supplier.id}/scorecard`,
      );
      setScorecard(data);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || 'Failed to load supplier scorecard',
      );
      setScorecardSupplier(null);
    } finally {
      setScorecardLoading(false);
    }
  };

  useEffect(() => {
    // Don't auto-load all suppliers — search-first approach for scalability
    fetchConnections();
  }, []);

  const visibleManaged = useMemo(() => {
    const term = query.toLowerCase();
    return managed.filter((supplier) => `${supplier.company_name || ''} ${supplier.description || ''}`.toLowerCase().includes(term));
  }, [managed, query]);

  const supplierName = (supplier: Supplier) => supplier.company_name || supplier.description || 'Supplier Company';
  const supplierLocation = (supplier: Supplier) => supplier.location || supplier.region || [supplier.organization?.state, supplier.organization?.country].filter(Boolean).join(', ') || 'Location not published';
  const supplierHref = (supplier: Supplier) => organizationProfileHref(supplier.organization, supplier.org_id || supplier.id) || '/search';

  const renderStatusBadge = (status: string) => {
    const badge = getStatusBadge(status);
    return React.cloneElement(badge, {
      className: `${badge.props.className || ''} !rounded-none uppercase tracking-wider text-[9px] px-2 py-0.5`
    });
  };

  return (
    <div className="space-y-3">
      <Toaster position="top-right" />
      
      {/* Highly compact title, global search and tabs row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200/80 pb-0.5">
        <div className="flex items-center gap-3 pb-2 md:pb-0">
          <h1 className="text-base font-bold tracking-tight text-text">
            Sourcing & Supplier Network
          </h1>
          <Link href="/search?type=suppliers">
            <button className="!rounded-none h-6 px-2 text-[10px] font-bold border border-slate-300 bg-white hover:bg-slate-50 text-text flex items-center gap-1.5 transition-colors cursor-pointer">
              <Globe2 className="h-3 w-3 text-slate-500" />
              <span>Global Search</span>
            </button>
          </Link>
        </div>

        {/* Tab buttons blended with layout background */}
        <div className="flex bg-transparent -mb-[1px]">
          {[
            { id: 'discover', label: 'Find Companies', count: discovered.length },
            ...(canViewManaged
              ? [{ id: 'managed', label: 'Managed Network', count: managed.length }]
              : []),
            { id: 'connections', label: 'B2B Connections', count: connections.length },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === 'connections') {
                  fetchConnections();
                }
              }}
              className={`px-3 py-2 text-[11px] font-bold transition-all duration-150 uppercase tracking-wider !rounded-none border-b-2 cursor-pointer ${
                activeTab === tab.id
                  ? 'border-slate-900 text-slate-900 bg-transparent'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100/40'
              }`}
            >
              <span>{tab.label}</span>
              <span className="ml-1 text-[9px] font-normal text-slate-500">
                ({tab.count})
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Compact filter bar directly on background */}
      <div className="bg-transparent py-1">
        {activeTab === 'discover' && (
          <div className="flex flex-wrap gap-2 items-center">
            <div className="flex-1 min-w-[200px]">
              <Input 
                value={query} 
                onChange={(event) => setQuery(event.target.value)} 
                leftIcon={<Search className="h-3.5 w-3.5" />} 
                placeholder="Search company name, keyword or capability..." 
                className="!rounded-none border-slate-300 hover:border-slate-400 bg-slate-100/60 focus:bg-white text-xs h-8"
              />
            </div>
            <div className="w-[12rem]">
              <Select
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                placeholder="Any Location (Country)"
                options={COUNTRY_OPTIONS}
                className="!rounded-none border-slate-300 hover:border-slate-400 bg-slate-100/60 focus:bg-white text-xs h-8"
              />
            </div>
            <div className="w-[12rem]">
              <Select
                value={verification}
                onChange={(event) => setVerification(event.target.value)}
                placeholder="Any Status"
                options={[
                  { value: 'verified', label: 'Verified only' },
                  { value: 'pending', label: 'Pending verification' },
                ]}
                className="!rounded-none border-slate-300 hover:border-slate-400 bg-slate-100/60 focus:bg-white text-xs h-8"
              />
            </div>
            <Button 
              onClick={fetchSuppliers} 
              size="sm"
              leftIcon={<Search className="h-3.5 w-3.5" />}
              className="!rounded-none h-8 px-4 font-bold bg-slate-900 hover:bg-slate-800 text-white"
            >
              Search
            </Button>
          </div>
        )}

        {activeTab === 'managed' && (
          <div className="max-w-md">
            <Input 
              value={query} 
              onChange={(event) => setQuery(event.target.value)} 
              leftIcon={<Search className="h-3.5 w-3.5" />} 
              placeholder="Filter network suppliers by name or description..." 
              className="!rounded-none border-slate-300 hover:border-slate-400 bg-slate-100/60 focus:bg-white text-xs h-8"
            />
          </div>
        )}
      </div>      {/* Grids and Lists sit directly on background */}
      <div>
        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="!rounded-none p-4 border border-slate-200 bg-white/70 shadow-none">
                <div className="flex items-center gap-3">
                  <Skeleton variant="circle" className="h-8 w-8 rounded-full shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton variant="text" className="w-1/2 h-3 !rounded-none" />
                    <Skeleton variant="text" className="w-3/4 h-2.5 !rounded-none" />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : activeTab === 'discover' ? (
          !hasSearched ? (
            <div className="text-center py-10 bg-white/75 backdrop-blur-xs !rounded-none border border-dashed border-slate-200 p-6 max-w-md mx-auto my-2 shadow-none">
              <Building2 className="h-8 w-8 text-text-light mx-auto mb-2.5 opacity-40" />
              <h3 className="text-xs font-bold text-text mb-1 uppercase tracking-wider">Explore Public Suppliers</h3>
              <p className="text-[11px] text-text-muted max-w-xs mx-auto leading-relaxed">
                Enter a product name or company keyword in the bar above to query our system's live verified business network database.
              </p>
            </div>
          ) : discovered.length === 0 ? (
            <EmptyState 
              icon={<Building2 className="h-6 w-6 text-text-light" />} 
              title="No companies match query" 
              description="Try a broader search term, or verify that the country filter matches your needs." 
              className="!rounded-none border border-slate-200 bg-white/70 shadow-none"
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {discovered.map((supplier) => (
                <Card 
                  key={supplier.id} 
                  className="!rounded-none flex flex-col justify-between p-4 bg-white/75 backdrop-blur-xs border border-slate-200 hover:border-slate-300 hover:bg-white transition-all duration-150 shadow-none"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs shrink-0 rounded-full overflow-hidden">
                          {supplier.logo_url || supplier.organization?.logo_url ? (
                            <img src={supplier.logo_url || supplier.organization?.logo_url} alt="Logo" className="w-full h-full object-cover" />
                          ) : (
                            <span>{supplierName(supplier)[0]}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-semibold text-text text-sm truncate">{supplierName(supplier)}</h3>
                          <p className="text-[9px] text-text-light font-medium tracking-wide uppercase">{supplier.company_type || supplier.organization?.type || 'Supplier'}</p>
                          <div className="mt-1"><EntityKindBadge kind="company" /></div>
                        </div>
                      </div>
                      <div className="shrink-0 scale-90">
                        {renderStatusBadge(supplier.verification_status || (supplier.is_verified ? 'verified' : 'unverified'))}
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-text-muted line-clamp-2 leading-relaxed min-h-[2.5rem]">
                      {supplier.description || 'Verified manufacturer/distributor listing in the ecosystem directory.'}
                    </p>
                  </div>
 
                  <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1 text-[11px] text-text-muted">
                    <div className="flex items-center gap-1 max-w-[110px] min-w-0">
                      <span className="text-[12px] filter grayscale shrink-0">📍</span>
                      <span className="truncate font-medium text-text">{supplierLocation(supplier)}</span>
                    </div>
                    <div className="flex items-center gap-1 font-semibold text-text bg-warning-50/70 px-1.5 py-0.5 !rounded-none border border-warning-100/50 shrink-0">
                      <Star className="h-3 w-3 fill-warning-400 text-warning-400" />
                      <span>{formatDecimal(supplier.trust_score)}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 font-medium">
                      <span className="text-text-light">📦</span>
                      <span className="text-text">{supplier.product_count || supplier.main_products?.length || 0} items</span>
                    </div>
                  </div>
 
                  <div className="mt-3 flex items-center justify-between pt-1">
                    <Link href={supplierHref(supplier)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-primary-600 hover:text-primary-700 transition-colors">
                      Inspect Profile & Inquire <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          )
        ) : activeTab === 'managed' ? (
          visibleManaged.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6 text-text-light" />}
              title="No workspace suppliers found"
              description="Use the Find Companies tab to query the supplier network, send connection requests, or receive quotes."
              className="!rounded-none border border-slate-200 bg-white/70 shadow-none"
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visibleManaged.map((supplier) => (
                <Card 
                  key={supplier.id} 
                  className="!rounded-none flex flex-col justify-between p-4 bg-white/75 backdrop-blur-xs border border-slate-200 hover:border-slate-300 hover:bg-white transition-all duration-150 shadow-none"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs shrink-0 rounded-full overflow-hidden">
                          {supplier.logo_url || supplier.organization?.logo_url ? (
                            <img src={supplier.logo_url || supplier.organization?.logo_url} alt="Logo" className="w-full h-full object-cover" />
                          ) : (
                            <span>{supplierName(supplier)[0]}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-semibold text-text text-sm truncate">{supplierName(supplier)}</h3>
                          <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <EntityKindBadge kind="company" />
                            {renderStatusBadge(supplier.verification_status || 'unverified')}
                            <Badge variant="primary" className="!rounded-none text-[8px] px-1 py-0.5 font-bold uppercase">Workspace</Badge>
                          </div>
                        </div>
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-text-muted line-clamp-2 leading-relaxed min-h-[2.5rem]">
                      {supplier.description || 'Active supplier connected with workspace operations and inquiries.'}
                    </p>
                  </div>
 
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-text-muted">
                    <div className="flex items-center gap-1 max-w-[120px] min-w-0">
                      <span>📍</span>
                      <span className="truncate font-medium text-text">{supplierLocation(supplier)}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      {canViewScorecard && (
                        <button
                          type="button"
                          onClick={() => openScorecard(supplier)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-slate-900"
                        >
                          <BarChart3 className="h-3 w-3" /> Scorecard
                        </button>
                      )}
                      <Link href={supplierHref(supplier)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-primary-600 hover:text-primary-700">
                        Open Profile <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-4 bg-transparent">
            
            {/* Received Requests */}
            <div className="space-y-3">
              <h2 className="text-xs font-bold text-text uppercase tracking-wider flex items-center gap-2 border-b border-slate-200 pb-1.5">
                <span className="w-1.5 h-1.5 !rounded-none bg-warning-500" />
                Received Connection Requests ({connections.filter((c) => c.receiver_org_id === myOrgId && c.status === 'pending').length})
              </h2>
              
              {connections.filter((c) => c.receiver_org_id === myOrgId && c.status === 'pending').length === 0 ? (
                <p className="text-xs text-text-light italic bg-white/70 p-3 border border-slate-200 !rounded-none shadow-none">
                  No pending incoming connections.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {connections
                    .filter((c) => c.receiver_org_id === myOrgId && c.status === 'pending')
                    .map((conn) => {
                      const org = conn.sender_organization || {};
                      const orgHref = organizationProfileHref(org, org.id);
                      return (
                        <Card key={conn.id} className="p-3 border-warning-200 bg-warning-50/20 !rounded-none shadow-none">
                          <div className="flex items-center gap-2.5">
                            <Link
                              href={orgHref || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`View ${org.name || 'company'} profile`}
                              className="w-8 h-8 flex items-center justify-center bg-warning-100 border border-warning-200 text-warning-700 font-bold text-xs shrink-0 rounded-full overflow-hidden transition-colors hover:border-warning-400"
                            >
                              {org.logo_url ? (
                                <img src={org.logo_url} alt="Logo" className="w-full h-full object-cover" />
                              ) : (
                                <span>{org.name?.[0] || 'C'}</span>
                              )}
                            </Link>
                            <div className="min-w-0 flex-1">
                              <h3 className="truncate font-semibold text-text text-xs">
                                <Link href={orgHref || '#'} target="_blank" rel="noopener noreferrer" className="hover:underline" title={`View ${org.name || 'company'} profile`}>
                                  {org.name || 'Company'}
                                </Link>
                              </h3>
                              <p className="text-[10px] text-text-muted">{org.type || 'Company'}</p>
                              {conn.requested_by_name && (
                                <p className="text-[9px] text-text-light">
                                  Requested by {conn.requested_by_name}
                                </p>
                              )}
                            </div>
                            <div className="scale-75 shrink-0">
                              {renderStatusBadge(org.verification_status || 'unverified')}
                            </div>
                          </div>
                          <div className="mt-3 flex gap-1.5">
                            {canManageConnections ? (
                              <>
                                <Button
                                  size="sm"
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] py-1 flex-1 font-bold h-7 !rounded-none"
                                  onClick={() => handleAcceptConnection(conn.id)}
                                >
                                  Accept
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-danger-200 text-danger-600 hover:bg-danger-50 hover:text-danger-700 text-[10px] py-1 flex-1 font-bold h-7 !rounded-none"
                                  onClick={() => handleRejectConnection(conn.id)}
                                >
                                  Reject
                                </Button>
                              </>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-semibold">
                                An organisation admin must accept this request.
                              </span>
                            )}
                          </div>
                          {orgHref && (
                            <Link
                              href={orgHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-text-muted hover:text-text transition-colors"
                              title={`View ${org.name || 'company'} profile`}
                            >
                              View company profile <ArrowRight className="h-3 w-3" />
                            </Link>
                          )}
                        </Card>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Sent Requests */}
            <div className="space-y-3 pt-2">
              <h2 className="text-xs font-bold text-text uppercase tracking-wider border-b border-slate-200 pb-1.5">
                Sent Connection Requests ({connections.filter((c) => c.sender_org_id === myOrgId && c.status === 'pending').length})
              </h2>
              
              {connections.filter((c) => c.sender_org_id === myOrgId && c.status === 'pending').length === 0 ? (
                <p className="text-xs text-text-light italic bg-white/70 p-3 border border-slate-200 !rounded-none shadow-none">
                  No pending sent connection requests.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {connections
                    .filter((c) => c.sender_org_id === myOrgId && c.status === 'pending')
                    .map((conn) => {
                      const org = conn.receiver_organization || {};
                      const orgHref = organizationProfileHref(org, org.id);
                      return (
                        <Card key={conn.id} className="p-3 !rounded-none border border-slate-200 bg-white/70 shadow-none">
                          <div className="flex items-center gap-2.5">
                            <Link
                              href={orgHref || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`View ${org.name || 'company'} profile`}
                              className="w-8 h-8 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs shrink-0 rounded-full overflow-hidden transition-colors hover:border-slate-400"
                            >
                              {org.logo_url ? (
                                <img src={org.logo_url} alt="Logo" className="w-full h-full object-cover" />
                              ) : (
                                <span>{org.name?.[0] || 'C'}</span>
                              )}
                            </Link>
                            <div className="min-w-0 flex-1">
                              <h3 className="truncate font-semibold text-text text-xs">
                                <Link href={orgHref || '#'} target="_blank" rel="noopener noreferrer" className="hover:underline" title={`View ${org.name || 'company'} profile`}>
                                  {org.name || 'Company'}
                                </Link>
                              </h3>
                              <p className="text-[10px] text-text-muted">{org.type || 'Company'}</p>
                              {conn.requested_by_name && (
                                <p className="text-[9px] text-text-light">
                                  Requested by {conn.requested_by_name}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="mt-3 flex items-center justify-between text-[10px] text-text-muted border-t border-slate-100 pt-2">
                            <span>Status:</span>
                            <span className="font-semibold text-warning-600 bg-warning-50 px-2 py-0.5 !rounded-none border border-warning-200">
                              Pending Approval
                            </span>
                          </div>
                          {orgHref && (
                            <Link
                              href={orgHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-text-muted hover:text-text transition-colors"
                              title={`View ${org.name || 'company'} profile`}
                            >
                              View company profile <ArrowRight className="h-3 w-3" />
                            </Link>
                          )}
                        </Card>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Connected Network */}
            <div className="space-y-3 pt-2">
              <h2 className="text-xs font-bold text-text uppercase tracking-wider border-b border-slate-200 pb-1.5">
                Connected Partner Network ({connections.filter((c) => c.status === 'accepted').length})
              </h2>
              
              {connections.filter((c) => c.status === 'accepted').length === 0 ? (
                <p className="text-xs text-text-light italic bg-white/70 p-3 border border-slate-200 !rounded-none shadow-none">
                  No active B2B partner network connections. Connect with other workspaces to collaborate.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {connections
                    .filter((c) => c.status === 'accepted')
                    .map((conn) => {
                      const partner = conn.sender_org_id === myOrgId ? conn.receiver_organization : conn.sender_organization;
                      if (!partner) return null;
                      const partnerKind = organizationKind(partner);
                      const partnerHref = organizationProfileHref(partner, partner.id);
                      return (
                        <Card key={conn.id} className="p-3 !rounded-none bg-white/70 border border-slate-200 hover:border-slate-300 hover:bg-white transition-all flex flex-col justify-between min-h-[110px] shadow-none">
                          <div>
                            <div className="flex items-center gap-2.5">
                              <Link
                                href={partnerHref || '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`View ${displayEntityName(partner.name, 'partner')} profile`}
                                className="w-8 h-8 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs shrink-0 rounded-full overflow-hidden transition-colors hover:border-slate-400"
                              >
                                {partner.logo_url ? (
                                  <img src={getFullImageUrl(partner.logo_url)} alt="Logo" className="w-full h-full object-cover" />
                                ) : (
                                  <span>{partner.name?.[0] || 'C'}</span>
                                )}
                              </Link>
                              <div className="min-w-0 flex-1">
                                <h3 className="truncate font-semibold text-text text-xs">
                                  <Link href={partnerHref || '#'} target="_blank" rel="noopener noreferrer" className="hover:underline" title={`View ${displayEntityName(partner.name, 'partner')} profile`}>
                                    {displayEntityName(partner.name, 'Partner')}
                                  </Link>
                                </h3>
                                <div className="mt-0.5 flex items-center gap-1.5">
                                  <p className="text-[10px] text-text-light font-medium tracking-wide uppercase">{partner.type || 'Company'}</p>
                                  <EntityKindBadge kind={partnerKind} />
                                </div>
                              </div>
                            </div>
                            <p className="mt-2 text-[11px] text-text-muted line-clamp-2 leading-relaxed">
                              {partner.description || 'Workspace verified ecosystem connection partner.'}
                            </p>
                          </div>
                          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                            <span className="text-[9px] bg-primary-50 text-primary-700 px-2 py-0.5 !rounded-none border border-primary-200 font-bold uppercase tracking-wider">Connected Partner</span>
                            <Link href={partnerHref || '#'} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-bold text-primary-600 hover:text-primary-700">
                              Open Profile <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>
                        </Card>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Guide footer completely integrated into background */}
      <div className="border-t border-slate-200/60 pt-4 mt-6 bg-transparent">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['1. Live Discovery', 'Query and evaluate companies by location, capability, and status.'],
            ['2. Inspect Signals', 'Qualify products, inspect trust scores, and compliance metrics.'],
            ['3. Connect & Link', 'Send product inquiries or link suppliers to BOM elements.'],
            ['4. Private Operation', 'Track quotes, orders, deliveries, and scorecards privately.'],
          ].map(([title, description]) => (
            <div key={title} className="space-y-0.5">
              <p className="text-[10px] font-black text-slate-800 uppercase tracking-wider">{title}</p>
              <p className="text-[10px] leading-normal text-text-muted">{description}</p>
            </div>
          ))}
        </div>
      </div>

      <Modal
        isOpen={!!scorecardSupplier}
        onClose={() => {
          setScorecardSupplier(null);
          setScorecard(null);
        }}
        title={`Supplier Scorecard${scorecardSupplier ? ` — ${supplierName(scorecardSupplier)}` : ''}`}
        size="lg"
      >
        {scorecardLoading ? (
          <div className="space-y-3">
            <Skeleton variant="text" className="w-1/3" />
            <Skeleton variant="text" className="w-full" />
            <Skeleton variant="text" className="w-5/6" />
          </div>
        ) : scorecard ? (
          <div className="space-y-5">
            <div className="flex items-end justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Overall score</p>
                <p className="text-3xl font-black text-text">
                  {scorecard.overall_score.toFixed(2)}
                  <span className="ml-1 text-sm font-semibold text-text-muted">/ 5</span>
                </p>
              </div>
              <div className="text-right text-[11px] text-text-muted">
                <p><span className="font-bold text-text">{scorecard.components_supplied}</span> linked components</p>
                <p className="mt-0.5">Scoped to your organisation's BOM matches</p>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                ['Reliability', scorecard.avg_reliability_score],
                ['Delivery', scorecard.avg_delivery_score],
                ['Quality', scorecard.avg_quality_score],
                ['Response', scorecard.avg_response_score],
              ].map(([label, raw]) => {
                const value = Number(raw) || 0;
                return (
                  <div key={String(label)}>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-text">{label}</span>
                      <span className="font-bold text-text-muted">{value.toFixed(2)} / 5</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 border border-slate-200">
                      <div
                        className="h-full bg-primary-600"
                        style={{ width: `${Math.min(100, (value / 5) * 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {scorecard.history?.length > 0 ? (
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-text">Recent component matches</h4>
                <div className="overflow-x-auto border border-slate-200">
                  <table className="w-full text-[11px]">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-2 py-1.5 text-left font-semibold text-text-muted">Role</th>
                        <th className="px-2 py-1.5 text-right font-semibold text-text-muted">Reliability</th>
                        <th className="px-2 py-1.5 text-right font-semibold text-text-muted">Quality</th>
                        <th className="px-2 py-1.5 text-right font-semibold text-text-muted">Delivery</th>
                        <th className="px-2 py-1.5 text-left font-semibold text-text-muted">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scorecard.history.map((row) => (
                        <tr key={row.id} className="border-t border-slate-100">
                          <td className="px-2 py-1.5 text-text">{row.role || '—'}</td>
                          <td className="px-2 py-1.5 text-right text-text">{Number(row.reliability) || 0}</td>
                          <td className="px-2 py-1.5 text-right text-text">{Number(row.quality) || 0}</td>
                          <td className="px-2 py-1.5 text-right text-text">{Number(row.delivery) || 0}</td>
                          <td className="px-2 py-1.5">
                            {row.status ? React.cloneElement(getStatusBadge(row.status), {
                              className: '!rounded-none uppercase tracking-wider text-[9px] px-1.5 py-0.5',
                            }) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <p className="border border-slate-200 bg-slate-50 p-3 text-[11px] text-text-muted">
                No BOM matches yet. Link this supplier to blueprint items to build scorecard history.
              </p>
            )}

            <div className="flex justify-end border-t border-slate-200 pt-3">
              <Link href={supplierHref(scorecardSupplier!)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700">
                Open full profile <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
