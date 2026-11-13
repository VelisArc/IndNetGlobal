'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { 
  Building2, 
  ShieldCheck, 
  X, 
  Shield, 
  MessageSquare,
  UserCheck,
  UserPlus,
  Search,
  MapPin,
  Star,
  Check,
  FileText,
  Package,
  ClipboardCheck,
  Unplug
} from 'lucide-react';
import { apiDelete, apiGet, apiPut, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getStatusBadge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { useAccountKind } from '@/components/account-kind-provider';
import { Modal } from '@/components/ui/modal';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import {
  SourcingRequestModal,
  type SourcingOrgOption,
  type SourcingProductOption,
} from '@/components/sourcing-request-modal';
import { CompanyProfileRequiredModal } from '@/components/company-profile-required-modal';
import { EntityKindBadge } from '@/components/entity-kind-badge';
import {
  displayEntityName,
  organizationKind,
  organizationProfileHref,
} from '@/lib/entity';
import { getFullImageUrl } from '@/lib/utils';
import { REALTIME_CONNECTION_EVENT } from '@/lib/realtime';
import type { Product } from '@/lib/types';

interface Organization {
  id: string;
  name: string;
  type: string;
  verification_status: string;
  description?: string;
  trust_score?: number;
  city?: string;
  state?: string;
  country?: string;
  logo_url?: string;
}

interface Connection {
  id: string;
  sender_org_id: string;
  receiver_org_id: string;
  status: string;
  requested_by?: string | null;
  requested_by_name?: string | null;
  responded_by?: string | null;
  responded_by_name?: string | null;
  responded_at?: string | null;
  sender_organization?: Organization;
  receiver_organization?: Organization;
  created_at: string;
  partner_users?: any[]; // Enriched with representative users
}

interface SuggestedOrganization extends Organization {
  match_score: number;
  match_reasons: string[];
}

interface ProductConnectionRow {
  id: string;
  buyer_org_id: string;
  supplier_org_id: string;
  product_id: string;
  status: string;
  role: 'buyer' | 'supplier';
  requested_by_name?: string | null;
  created_at: string;
  buyer_organization?: Organization | null;
  supplier_organization?: Organization | null;
  product?: (Product & { organization?: Organization }) | null;
}

interface EcosystemInquiry {
  id: string;
  buyer_org_id: string;
  supplier_org_id: string | null;
  subject: string;
  product_name?: string | null;
  quantity?: number | null;
  unit?: string | null;
  status: string;
  metadata?: Record<string, any> | null;
  created_at: string;
  buyer_organization?: Organization | null;
  supplier_organization?: Organization | null;
  role: 'buyer' | 'supplier' | 'open';
  my_decision?: string | null;
}

const getProductImageUrl = (product?: Product | null) => {
  const imageUrl = product?.images?.find((image) => image.url)?.url || product?.images?.[0]?.url;
  return getFullImageUrl(imageUrl);
};

export default function ConnectionsPage() {
  const { user } = useAuthStore();
  const [connections, setConnections] = useState<Connection[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestedOrganization[]>([]);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);
  const [pendingDisconnect, setPendingDisconnect] = useState<{
    id: string;
    partnerName: string;
    mode: 'disconnect' | 'withdraw';
  } | null>(null);
  const [allOrganizations, setAllOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [registryLoading, setRegistryLoading] = useState(false);
  const [registryLoadingMore, setRegistryLoadingMore] = useState(false);
  const [registryPage, setRegistryPage] = useState(1);
  const [registryTotal, setRegistryTotal] = useState(0);
  const [registryTotalPages, setRegistryTotalPages] = useState(1);
  const [hasRegistrySearched, setHasRegistrySearched] = useState(false);
  // Account kind comes from the shared provider so the page, sidebar and route
  // gate cannot disagree about whether this is a personal workspace.
  const { isPersonal: isPersonalOrg } = useAccountKind();
  const [companyProfileGateOpen, setCompanyProfileGateOpen] = useState(false);
  const myOrgId = user?.organization_id || (typeof window !== 'undefined' ? localStorage.getItem('organization_id') : null);
  
  // Set default tab to directory (My Network) and registry (Discover) to the last section
  const searchParams = useSearchParams();
  const requestedTab = searchParams?.get('tab');
  const [activeTab, setActiveTab] = useState<'directory' | 'inbox' | 'products' | 'registry'>(
    () => {
      if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tab') === 'products') {
        return 'products';
      }
      return 'directory';
    },
  );

  // Notifications deep-link into the Product Ecosystem while the page may
  // already be mounted; react to query changes instead of only the first load.
  useEffect(() => {
    if (requestedTab === 'products') {
      setActiveTab('products');
    }
  }, [requestedTab]);

  // Personal accounts live in the Product Ecosystem: network invites and the
  // company registry need a company profile, so they only get that section.
  useEffect(() => {
    if (isPersonalOrg && activeTab !== 'products') {
      setActiveTab('products');
    }
  }, [isPersonalOrg, activeTab]);

  // ============================================================
  // Product Ecosystem (product connections + sourcing requests)
  // ============================================================
  const [productConnections, setProductConnections] = useState<ProductConnectionRow[]>([]);
  const [productConnectionsLoading, setProductConnectionsLoading] = useState(false);
  const [ecosystemRequests, setEcosystemRequests] = useState<{
    buyer: EcosystemInquiry[];
    supplier: EcosystemInquiry[];
    open: EcosystemInquiry[];
    open_pool_enabled: boolean;
  }>({ buyer: [], supplier: [], open: [], open_pool_enabled: false });
  const [ecosystemLoading, setEcosystemLoading] = useState(false);
  const [ecosystemFilter, setEcosystemFilter] = useState<'all' | 'buyer' | 'supplier' | 'open'>('all');
  const [ecosystemSearch, setEcosystemSearch] = useState('');
  const [productActionId, setProductActionId] = useState<string | null>(null);
  const [sourcingState, setSourcingState] = useState<{
    open: boolean;
    product?: SourcingProductOption | null;
    supplier?: SourcingOrgOption | null;
    mode?: 'seller' | 'network' | 'third_party' | 'open';
  }>({ open: false });
  const [decisionState, setDecisionState] = useState<{
    inquiry: EcosystemInquiry | null;
    decision: 'approved' | 'rejected';
  }>({ inquiry: null, decision: 'approved' });
  const [decisionFeedback, setDecisionFeedback] = useState('');
  const [decisionSending, setDecisionSending] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<EcosystemInquiry | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [assignState, setAssignState] = useState<EcosystemInquiry | null>(null);
  const [assignQuery, setAssignQuery] = useState('');
  const [assignResults, setAssignResults] = useState<Organization[]>([]);
  const [assignSearching, setAssignSearching] = useState(false);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const assignSearchSeq = useRef(0);

  // Search & Filters for Discover Registry tab
  const [registrySearchTerm, setRegistrySearchTerm] = useState('');
  const [registryTypeFilter, setRegistryTypeFilter] = useState('all');
  const [registryLocationFilter, setRegistryLocationFilter] = useState('all');
  const [registryCity, setRegistryCity] = useState('');
  const [registryState, setRegistryState] = useState('');
  const [registryVerified, setRegistryVerified] = useState('all');
  const [registrySort, setRegistrySort] = useState('verified');
  const [registryCountries, setRegistryCountries] = useState<string[]>([]);
  const appliedRegistryParams = useRef<Record<string, string>>({});

  // Search & Filters for Partner Directory tab
  const [directorySearchTerm, setDirectorySearchTerm] = useState('');
  const [directoryTypeFilter, setDirectoryTypeFilter] = useState('all');

  // Collapsible representative lists state (orgId -> boolean)
  const [expandedContacts, setExpandedContacts] = useState<Record<string, boolean>>({});

  const registryRequestSeq = useRef(0);

  const loadSuggestions = async () => {
    try {
      const data = await apiGet<SuggestedOrganization[]>(
        '/private/iam/connections/suggestions',
        { limit: 6 },
      );
      const unique = new Map<string, SuggestedOrganization>();
      (Array.isArray(data) ? data : []).forEach((org) => {
        if (org?.id) unique.set(org.id, org);
      });
      setSuggestions(Array.from(unique.values()));
    } catch {
      // Keep the previous strip: a transient failure should not blank the
      // partner suggestions while the rest of the page still works.
    }
  };

  const fetchConnectionsAndRegistry = async () => {
    setLoading(true);
    try {
      const storedOrgId = myOrgId;

      // Fetch active connections
      const connectionsData = await apiGet<Connection[]>('/private/iam/connections');

      // Load partner directory contacts for accepted connections
      const enrichedConnections = await Promise.all((connectionsData || []).map(async (conn) => {
        const partnerOrg = conn.sender_org_id === storedOrgId ? conn.receiver_organization : conn.sender_organization;
        if (partnerOrg && conn.status === 'accepted') {
          try {
            const directory = await apiGet<{ contacts: any[] }>(`/private/iam/connections/${partnerOrg.id}/contacts`);
            return {
              ...conn,
              partner_users: directory.contacts || []
            };
          } catch {
            return { ...conn, partner_users: [] };
          }
        }
        return { ...conn, partner_users: [] };
      }));

      setConnections(enrichedConnections);
      // Connection state decides which partners are still actionable, so the
      // suggestion strip must be reloaded whenever the network changes.
      void loadSuggestions();
    } catch {
      toast.error('Failed to load platform registry and B2B connections');
    } finally {
      setLoading(false);
    }
  };

  // Product Ecosystem: listing-level connections plus sourcing requests on
  // the buyer side, supplier side and the open verified-supplier pool.
  const loadProductEcosystem = async () => {
    setProductConnectionsLoading(true);
    setEcosystemLoading(true);
    try {
      const [connectionsResult, ecosystemResult] = await Promise.allSettled([
        apiGet<ProductConnectionRow[]>('/private/iam/product-connections'),
        apiGet<{
          buyer: EcosystemInquiry[];
          supplier: EcosystemInquiry[];
          open: EcosystemInquiry[];
          open_pool_enabled: boolean;
        }>('/inquiries/ecosystem'),
      ]);
      if (connectionsResult.status === 'fulfilled') {
        setProductConnections(Array.isArray(connectionsResult.value) ? connectionsResult.value : []);
      } else {
        setProductConnections([]);
      }
      if (ecosystemResult.status === 'fulfilled') {
        const data = ecosystemResult.value || ({} as any);
        setEcosystemRequests({
          buyer: Array.isArray(data.buyer) ? data.buyer : [],
          supplier: Array.isArray(data.supplier) ? data.supplier : [],
          open: Array.isArray(data.open) ? data.open : [],
          open_pool_enabled: Boolean(data.open_pool_enabled),
        });
      }
    } finally {
      setProductConnectionsLoading(false);
      setEcosystemLoading(false);
    }
  };

  // Search registry: loads discoverable and matching orgs across the ecosystem
  const searchRegistry = async (
    searchTerm?: string,
    typeOverride?: string,
    locOverride?: string,
    pageOverride?: number,
    overrides?: { city?: string; state?: string; verified?: string; sort?: string },
  ) => {
    const term = searchTerm !== undefined ? searchTerm : registrySearchTerm;
    const type = typeOverride !== undefined ? typeOverride : registryTypeFilter;
    const loc = locOverride !== undefined ? locOverride : registryLocationFilter;
    const pageToLoad = Math.max(pageOverride || 1, 1);

    const trimmed = (term || '').trim();
    if (pageToLoad === 1 && trimmed.length === 1) {
      toast.error('Enter at least 2 characters to search the registry');
      return;
    }

    const seq = ++registryRequestSeq.current;
    if (pageToLoad === 1) { setRegistryLoading(true); setRegistryLoadingMore(false); }
    else setRegistryLoadingMore(true);
    try {
      const params: Record<string, string> = {
        page: String(pageToLoad),
        limit: '24',
      };
      if (trimmed.length >= 2) params.q = trimmed;
      if (type && type !== 'all') params.type = type;
      if (loc && loc !== 'all') params.country = loc;
      const city = overrides?.city ?? registryCity;
      const state = overrides?.state ?? registryState;
      const verified = overrides?.verified ?? registryVerified;
      if (city.trim()) params.city = city.trim();
      if (state.trim()) params.state = state.trim();
      if (verified !== 'all') params.verified = verified;
      params.sort = overrides?.sort ?? registrySort;
      // Subsequent pages belong to the last submitted search, even when the
      // person has since edited a draft city/name without clicking Search.
      const requestParams = pageToLoad > 1
        ? { ...appliedRegistryParams.current, page: String(pageToLoad) }
        : params;
      const data = await apiGet<{
        organizations: Organization[];
        total: number;
        page: number;
        totalPages: number;
      }>('/public/organizations/directory', requestParams);
      // Ignore responses from superseded searches so a slow request cannot
      // overwrite newer results.
      if (seq === registryRequestSeq.current) {
        if (pageToLoad === 1) appliedRegistryParams.current = requestParams;
        const organizations = data.organizations || [];
        setAllOrganizations((previous) => {
          if (pageToLoad === 1) return organizations;
          const seen = new Set(previous.map((org) => org.id));
          return [
            ...previous,
            ...organizations.filter((org) => !seen.has(org.id)),
          ];
        });
        setRegistryPage(data.page || pageToLoad);
        setRegistryTotal(data.total || 0);
        setRegistryTotalPages(data.totalPages || 1);
        setHasRegistrySearched(true);
      }
    } catch {
      if (seq === registryRequestSeq.current) {
        toast.error('Failed to search organizations');
      }
    } finally {
      if (seq === registryRequestSeq.current) {
        setRegistryLoading(false);
        setRegistryLoadingMore(false);
      }
    }
  };

  const toggleContactsExpand = (orgId: string) => {
    setExpandedContacts((prev) => ({
      ...prev,
      [orgId]: !prev[orgId],
    }));
  };

  useEffect(() => {
    void fetchConnectionsAndRegistry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    void apiGet<{ countries: string[] }>('/public/organizations/directory/filters')
      .then(data => { if (active) setRegistryCountries(data.countries || []); })
      .catch(() => { /* Existing loaded country options remain available. */ });
    return () => { active = false; };
  }, []);

  // A partner (or platform moderation) can change a connection without this
  // user acting. Refresh the directory as soon as the gateway reports it so
  // pending invites and accepted partners never require a manual reload.
  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const handleConnectionUpdate = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        void fetchConnectionsAndRegistry();
        void loadProductEcosystem();
      }, 400);
    };
    window.addEventListener(REALTIME_CONNECTION_EVENT, handleConnectionUpdate);
    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      window.removeEventListener(
        REALTIME_CONNECTION_EVENT,
        handleConnectionUpdate,
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeTab === 'registry' && !hasRegistrySearched) {
      void searchRegistry(undefined, undefined, undefined, 1);
    }
  }, [activeTab, hasRegistrySearched]);

  useEffect(() => {
    if (activeTab === 'products') {
      void loadProductEcosystem();
    }
  }, [activeTab]);

  const canManageConnections = ['org_admin', 'workspace_owner', 'owner', 'super_admin'].includes(
    String(user?.role || '').toLowerCase(),
  );
  const requireConnectionAdmin = () => {
    if (!canManageConnections) {
      toast.error('Only an organisation admin can manage company connections.');
      return false;
    }
    return true;
  };

  const handleAcceptConnection = async (id: string) => {
    if (!requireConnectionAdmin()) return;
    try {
      await apiPut(`/private/iam/connections/${id}/accept`);
      toast.success('Connection request accepted!');
      fetchConnectionsAndRegistry();
    } catch {
      toast.error('Failed to accept connection request');
    }
  };

  const handleRejectConnection = async (id: string) => {
    if (!requireConnectionAdmin()) return;
    try {
      await apiPut(`/private/iam/connections/${id}/reject`);
      toast.success('Connection request rejected');
      fetchConnectionsAndRegistry();
    } catch {
      toast.error('Failed to reject connection request');
    }
  };

  const handleDisconnectConnection = (id: string, partnerName: string) => {
    if (!requireConnectionAdmin()) return;
    setPendingDisconnect({ id, partnerName, mode: 'disconnect' });
  };

  const handleWithdrawConnection = (id: string, partnerName: string) => {
    if (!requireConnectionAdmin()) return;
    setPendingDisconnect({ id, partnerName, mode: 'withdraw' });
  };

  const confirmDisconnectConnection = async () => {
    const target = pendingDisconnect;
    if (!target) return;
    setPendingDisconnect(null);
    setDisconnectingId(target.id);
    try {
      await apiDelete(`/private/iam/connections/${target.id}`);
      toast.success(
        target.mode === 'withdraw'
          ? `Connection request to ${target.partnerName} withdrawn`
          : `Disconnected from ${target.partnerName}`,
      );
      fetchConnectionsAndRegistry();
    } catch {
      toast.error(
        target.mode === 'withdraw'
          ? 'Failed to withdraw the request'
          : 'Failed to disconnect from partner',
      );
    } finally {
      setDisconnectingId(null);
    }
  };

  // ============================================================
  // Product Ecosystem actions
  // ============================================================

  const openSourcingForProduct = (
    product: SourcingProductOption | null,
    supplier?: Organization | null,
  ) => {
    const supplierOption: SourcingOrgOption | null = supplier
      ? {
          id: supplier.id,
          name: supplier.name,
          type: supplier.type,
          city: supplier.city,
          country: supplier.country,
          verification_status: supplier.verification_status,
          logo_url: supplier.logo_url,
        }
      : null;
    const isConnected = supplier
      ? acceptedConnections.some(
          (connection) =>
            connection.sender_organization?.id === supplier.id ||
            connection.receiver_organization?.id === supplier.id,
        )
      : false;
    const mode = product?.organization?.id
      ? 'seller'
      : supplierOption
        ? isConnected
          ? 'network'
          : 'third_party'
        : 'open';
    setSourcingState({
      open: true,
      product,
      supplier: supplierOption,
      mode,
    });
  };

  const respondProductConnection = async (row: ProductConnectionRow, accept: boolean) => {
    if (!requireConnectionAdmin()) return;
    setProductActionId(row.id);
    try {
      await apiPut(`/private/iam/product-connections/${row.id}/${accept ? 'accept' : 'reject'}`);
      toast.success(accept ? 'Product connection accepted' : 'Product connection declined');
      await loadProductEcosystem();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not update the product connection');
    } finally {
      setProductActionId(null);
    }
  };

  const removeProductConnection = async (row: ProductConnectionRow) => {
    setProductActionId(row.id);
    try {
      await apiDelete(`/private/iam/product-connections/${row.id}`);
      toast.success('Product connection removed');
      await loadProductEcosystem();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not remove the product connection');
    } finally {
      setProductActionId(null);
    }
  };

  const claimSourcingRequest = async (inquiry: EcosystemInquiry) => {
    setClaimingId(inquiry.id);
    try {
      await apiPost(`/inquiries/${inquiry.id}/claim`, {});
      toast.success('Request claimed. It is now in your supplier inbox.');
      await loadProductEcosystem();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not claim this request');
    } finally {
      setClaimingId(null);
    }
  };

  useEffect(() => {
    if (!assignState) return;
    const query = assignQuery.trim();
    if (query.length < 2) {
      setAssignResults([]);
      return;
    }
    const seq = ++assignSearchSeq.current;
    const timer = setTimeout(async () => {
      setAssignSearching(true);
      try {
        const data = await apiGet<{ organizations: Organization[] }>('/public/organizations/directory', {
          q: query,
          limit: 10,
        });
        if (seq !== assignSearchSeq.current) return;
        setAssignResults(
          (data.organizations || []).filter(
            (org) =>
              org.id !== myOrgId &&
              String(org.type || '').toLowerCase() !== 'personal',
          ),
        );
      } catch {
        if (seq === assignSearchSeq.current) setAssignResults([]);
      } finally {
        if (seq === assignSearchSeq.current) setAssignSearching(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [assignQuery, assignState, myOrgId]);

  const cancelSourcingRequest = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiPost(`/inquiries/${cancelTarget.id}/cancel`, {});
      toast.success('Sourcing request cancelled');
      setCancelTarget(null);
      await loadProductEcosystem();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not cancel the request');
    } finally {
      setCancelling(false);
    }
  };

  const assignSupplierToRequest = async (inquiry: EcosystemInquiry, supplier: Organization) => {
    setAssigningId(supplier.id);
    try {
      await apiPut(`/inquiries/${inquiry.id}/assign`, { supplier_org_id: supplier.id });
      toast.success(`Request assigned to ${supplier.name}`);
      setAssignState(null);
      setAssignQuery('');
      setAssignResults([]);
      await loadProductEcosystem();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not assign the supplier');
    } finally {
      setAssigningId(null);
    }
  };

  const submitDecision = async (decision: 'approved' | 'rejected') => {
    const inquiry = decisionState.inquiry;
    if (!inquiry) return;
    setDecisionSending(true);
    try {
      await apiPost(`/inquiries/${inquiry.id}/decision`, {
        decision,
        feedback: decisionFeedback.trim() || undefined,
      });
      toast.success(
        decision === 'approved'
          ? 'Sourcing request approved'
          : 'Feedback sent to the supplier',
      );
      setDecisionState({ inquiry: null, decision: 'approved' });
      setDecisionFeedback('');
      await loadProductEcosystem();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not submit the decision');
    } finally {
      setDecisionSending(false);
    }
  };

  const handleSendConnectionInvite = async (receiverOrgId: string) => {
    if (isPersonalOrg) {
      setCompanyProfileGateOpen(true);
      return;
    }
    if (!requireConnectionAdmin()) return;
    try {
      await apiPost('/private/iam/connections', { receiver_org_id: receiverOrgId });
      toast.success('Connection invite sent successfully!');
      fetchConnectionsAndRegistry();
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to send connection invite';
      toast.error(msg);
    }
  };

  const getConnectionStatus = (orgId: string) => {
    const conn = connections.find(
      (c) => (c.sender_org_id === myOrgId && c.receiver_org_id === orgId) ||
             (c.sender_org_id === orgId && c.receiver_org_id === myOrgId)
    );
    if (!conn) return { status: 'not_connected', connectionId: null, senderOrgId: null };
    return { status: conn.status, connectionId: conn.id, senderOrgId: conn.sender_org_id };
  };

  const pendingReceived = connections.filter((c) => c.receiver_org_id === myOrgId && c.status === 'pending');
  const pendingSent = connections.filter((c) => c.sender_org_id === myOrgId && c.status === 'pending');
  const acceptedConnections = connections.filter((c) => c.status === 'accepted');

  const productEcosystemCount =
    productConnections.length +
    ecosystemRequests.buyer.length +
    ecosystemRequests.supplier.length +
    ecosystemRequests.open.length;

  const productEcosystemRows = useMemo(() => {
    const rows: EcosystemInquiry[] = [
      ...ecosystemRequests.buyer.map((inquiry) => ({ ...inquiry, role: 'buyer' as const })),
      ...ecosystemRequests.supplier.map((inquiry) => ({ ...inquiry, role: 'supplier' as const })),
      ...ecosystemRequests.open.map((inquiry) => ({ ...inquiry, role: 'open' as const })),
    ];
    return rows.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }, [ecosystemRequests]);

  const filteredEcosystemRows = useMemo(() => {
    const query = ecosystemSearch.trim().toLowerCase();
    return productEcosystemRows.filter((inquiry) => {
      if (ecosystemFilter !== 'all' && inquiry.role !== ecosystemFilter) return false;
      if (!query) return true;
      return [
        inquiry.product_name,
        inquiry.subject,
        inquiry.buyer_organization?.name,
        inquiry.supplier_organization?.name,
        inquiry.metadata?.route_mode,
        inquiry.metadata?.feedback,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [productEcosystemRows, ecosystemFilter, ecosystemSearch]);

  const sortedProductConnections = useMemo(
    () =>
      [...productConnections].sort((a, b) => {
        const rank = (status: string) => (status === 'pending' ? 0 : status === 'accepted' ? 1 : 2);
        return rank(a.status) - rank(b.status) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }),
    [productConnections],
  );

  const filteredProductConnections = useMemo(() => {
    const query = ecosystemSearch.trim().toLowerCase();
    if (!query) return sortedProductConnections;
    return sortedProductConnections.filter((row) =>
      [
        row.product?.name,
        row.buyer_organization?.name,
        row.supplier_organization?.name,
        row.requested_by_name,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [sortedProductConnections, ecosystemSearch]);

  const ecosystemStatus = (inquiry: EcosystemInquiry) => {
    const metadata = inquiry.metadata || {};
    if (metadata.decision === 'approved') {
      return { label: 'Approved', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' };
    }
    if (metadata.decision === 'rejected') {
      return { label: 'Changes requested', className: 'border-orange-200 bg-orange-50 text-orange-700' };
    }
    if (metadata.cancelled) {
      return { label: 'Cancelled', className: 'border-slate-200 bg-slate-100 text-slate-500' };
    }
    if (inquiry.role === 'open') {
      return { label: 'Open pool', className: 'border-amber-200 bg-amber-50 text-amber-700' };
    }
    if (inquiry.status === 'closed') {
      return { label: 'Closed', className: 'border-slate-200 bg-slate-100 text-slate-600' };
    }
    if (inquiry.status === 'responded') {
      return { label: 'Supplier responded', className: 'border-blue-200 bg-blue-50 text-blue-700' };
    }
    if (inquiry.status === 'viewed') {
      return { label: 'Viewed', className: 'border-slate-200 bg-slate-50 text-slate-600' };
    }
    return inquiry.supplier_org_id
      ? { label: 'Requested', className: 'border-slate-200 bg-slate-50 text-slate-600' }
      : { label: 'Waiting for supplier', className: 'border-amber-200 bg-amber-50 text-amber-700' };
  };

  const productConnectionStatus = (row: ProductConnectionRow) => {
    if (row.status === 'accepted') {
      return { label: 'Connected', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' };
    }
    if (row.status === 'rejected') {
      return { label: 'Declined', className: 'border-red-200 bg-red-50 text-red-600' };
    }
    return row.role === 'supplier'
      ? { label: 'Needs your approval', className: 'border-amber-200 bg-amber-50 text-amber-700' }
      : { label: 'Awaiting seller', className: 'border-slate-200 bg-slate-50 text-slate-600' };
  };

  const ecosystemProductImage = (inquiry: EcosystemInquiry) => {
    const metadata = inquiry.metadata || {};
    return getFullImageUrl(
      metadata.product_image ||
        metadata.supplier_product?.images?.find((image: any) => image?.url)?.url ||
        metadata.supplier_product?.images?.[0]?.url,
    );
  };

  const filteredRegistry = useMemo(() => {
    return allOrganizations.filter(org => org.id !== myOrgId);
  }, [allOrganizations, myOrgId]);

  const registryDisplayTotal = Math.max(
    registryTotal -
      (allOrganizations.some((org) => org.id === myOrgId) ? 1 : 0),
    0,
  );

  // Company-only sections stay out of a personal workspace: invites need a
  // company identity and the registry exists to build company relationships.
  const availableTabs = isPersonalOrg
    ? [{ id: 'products', label: 'Product Ecosystem', count: productEcosystemCount }]
    : [
        { id: 'directory', label: 'My Network', count: acceptedConnections.length },
        { id: 'inbox', label: 'Invites Inbox', count: pendingReceived.length + pendingSent.length },
        { id: 'products', label: 'Product Ecosystem', count: productEcosystemCount },
        { id: 'registry', label: 'Discover Registry', count: hasRegistrySearched ? registryDisplayTotal : null },
      ];

  const filteredPartners = acceptedConnections.filter(c => {
    const partner = c.sender_org_id === myOrgId ? c.receiver_organization : c.sender_organization;
    if (!partner) return false;

    const partnerName = partner.name || '';
    const matchesSearch = 
      partnerName.toLowerCase().includes(directorySearchTerm.toLowerCase()) ||
      (partner.description && partner.description.toLowerCase().includes(directorySearchTerm.toLowerCase()));
      
    const matchesType = directoryTypeFilter === 'all' || partner.type === directoryTypeFilter;

    return matchesSearch && matchesType;
  });

  const uniqueLocations = useMemo(() => {
    // The registry API filters on `country`; offering a city here sent a value
    // that could never match and produced an empty result list.
      const locations = allOrganizations
      .filter(org => org.id !== myOrgId && org.country)
      .map(org => org.country);
    return Array.from(new Set([...registryCountries, ...locations])).filter(Boolean).sort() as string[];
  }, [allOrganizations, myOrgId, registryCountries]);

  return (
    <div className="space-y-3">
      <Toaster position="top-right" />
      <ConfirmationDialog
        isOpen={!!pendingDisconnect}
        onClose={() => setPendingDisconnect(null)}
        onConfirm={() => void confirmDisconnectConnection()}
        title={
          pendingDisconnect?.mode === 'withdraw'
            ? `Withdraw request to ${pendingDisconnect?.partnerName || 'this partner'}?`
            : `Disconnect from ${pendingDisconnect?.partnerName || 'this partner'}?`
        }
        message={
          pendingDisconnect?.mode === 'withdraw'
            ? 'The company will no longer see your pending request. You can send a new one later.'
            : 'You will lose access to their directory contacts, shared documents and direct chat. The partner keeps their own copy of past messages.'
        }
        confirmLabel={pendingDisconnect?.mode === 'withdraw' ? 'Withdraw' : 'Disconnect'}
      />
      
      {/* Highly compact title and tabs row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200/80 pb-0.5">
        <div className="flex items-center gap-3 pb-2 md:pb-0">
          <h1 className="text-base font-bold tracking-tight text-text">
            Ecosystem Connection Network
          </h1>
        </div>

        {/* Tab buttons blended with layout background */}
        <div className="flex flex-wrap bg-transparent -mb-[1px]">
          {availableTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id as any);
              }}
              className={`px-3 py-2 text-[11px] font-bold transition-all duration-150 uppercase tracking-wider !rounded-none border-b-2 cursor-pointer ${
                activeTab === tab.id
                  ? 'border-slate-900 text-slate-900 bg-transparent'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100/40'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== null && (
                <span className="ml-1 text-[9px] font-normal text-slate-500">
                  ({tab.count})
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Panels */}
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
      ) : activeTab === 'directory' ? (
        /* TAB 1: established partners list (Default view) */
        <div className="space-y-3 bg-transparent">
          {/* Filters Bar blended with background */}
          <div className="py-1 flex flex-wrap gap-2 items-center bg-transparent">
            <div className="flex-1 min-w-[200px]">
              <div className="relative">
                <input 
                  value={directorySearchTerm}
                  onChange={(e) => setDirectorySearchTerm(e.target.value)}
                  placeholder="Search partner name or description..."
                  className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 hover:border-slate-400 bg-slate-100/60 focus:bg-white text-xs h-8 outline-none !rounded-none transition-colors"
                />
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">Type:</span>
              <select 
                value={directoryTypeFilter} 
                onChange={(e) => setDirectoryTypeFilter(e.target.value)}
                className="text-xs border border-slate-300 hover:border-slate-400 rounded-none px-2.5 py-1 bg-slate-100/60 focus:bg-white outline-none h-8 font-bold !rounded-none"
              >
                <option value="all">All Types</option>
                <option value="Supplier">Suppliers Only</option>
                <option value="Buyer">Buyers Only</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto border border-slate-200 bg-white/75 backdrop-blur-xs !rounded-none shadow-none">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                  <th className="p-2.5 pl-4">Company Name</th>
                  <th className="p-2.5">Type</th>
                  <th className="p-2.5">Compliance Status</th>
                  <th className="p-2.5">Trust Score</th>
                  <th className="p-2.5">Description</th>
                  <th className="p-2.5 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60">
                {filteredPartners.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500 italic font-medium">
                      No connected B2B partners match the filters.
                    </td>
                  </tr>
                ) : (
                  filteredPartners.map(conn => {
                    const partner = conn.sender_org_id === myOrgId ? conn.receiver_organization : conn.sender_organization;
                    if (!partner) return null;
                    const isExpanded = expandedContacts[partner.id];
                    const repsCount = conn.partner_users?.length || 0;
                    const partnerKind = organizationKind(partner);
                    const partnerHref = organizationProfileHref(partner, partner.id);
                    const partnerName = displayEntityName(partner.name, 'Partner');

                    return (
                      <React.Fragment key={conn.id}>
                        <tr className="border-b border-slate-200/80 hover:bg-white/80 transition-colors">
                          <td className="p-2.5 pl-4 font-bold text-slate-950">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs shrink-0 rounded-full overflow-hidden">
                                {partner.logo_url ? (
                                  <img src={getFullImageUrl(partner.logo_url)} alt="Logo" className="w-full h-full object-cover" />
                                ) : (
                                  <span>{(partner.name || '?')[0]}</span>
                                )}
                              </div>
                              <div className="flex flex-col">
                                <span className="flex items-center gap-1.5">
                                  {partnerHref ? (
                                    <Link href={partnerHref} target="_blank" rel="noopener noreferrer" className="hover:underline" title="View partner profile">
                                      {partnerName}
                                    </Link>
                                  ) : (
                                    partnerName
                                  )}
                                  <EntityKindBadge kind={partnerKind} />
                                </span>
                                {repsCount > 0 && (
                                  <button
                                    onClick={() => toggleContactsExpand(partner.id)}
                                    className="text-[10px] text-primary-600 hover:text-primary-700 hover:underline font-bold text-left mt-0.5 flex items-center gap-0.5 cursor-pointer"
                                  >
                                    {isExpanded ? 'Hide' : 'Show'} {repsCount} Representatives
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="p-2.5 font-semibold text-slate-600">
                            {partner.type}
                          </td>
                          <td className="p-2.5">
                            {React.cloneElement(getStatusBadge(partner.verification_status || 'unverified'), {
                              className: '!rounded-none uppercase tracking-wider text-[9px] px-2 py-0.5'
                            })}
                          </td>
                          <td className="p-2.5">
                            {typeof partner.trust_score === 'number' && partner.trust_score > 0 ? (
                              <span className="font-semibold text-warning-805 bg-warning-50 px-1.5 py-0.5 !rounded-none border border-warning-100/50 flex items-center gap-0.5 w-fit">
                                <Star className="w-3 h-3 fill-warning-400 stroke-none" /> {partner.trust_score.toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-semibold" title="No approved reviews yet">
                                Not rated
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 text-slate-500 max-w-xs truncate font-medium">
                            {partner.description || 'Verified connection relationship.'}
                          </td>
                          <td className="p-2.5">
                            <div className="flex items-center justify-center gap-2">
                              <Link href={`/workspace/chat?org=${partner.id}`}>
                                <Button size="sm" className="bg-slate-900 hover:bg-slate-800 text-white font-bold h-7 text-[10px] !rounded-none" leftIcon={<MessageSquare className="w-3 h-3" />}>
                                  Chat
                                </Button>
                              </Link>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={disconnectingId === conn.id}
                                className="border-red-200 text-red-600 hover:bg-red-50 font-bold h-7 text-[10px] !rounded-none"
                                onClick={() => handleDisconnectConnection(conn.id, partner.name)}
                                leftIcon={<Unplug className="w-3 h-3" />}
                              >
                                {disconnectingId === conn.id ? 'Removing…' : 'Disconnect'}
                              </Button>
                            </div>
                          </td>
                        </tr>

                        {/* Collapsible representative list details sub-row */}
                        {isExpanded && repsCount > 0 && (
                          <tr className="bg-slate-50/40 border-b border-slate-200/80">
                            <td colSpan={6} className="p-3 pl-12 pr-4">
                              <div className="border border-slate-200 rounded-none bg-white overflow-hidden shadow-none">
                                <div className="bg-slate-100/50 px-3 py-1.5 border-b border-slate-200 text-[10px] uppercase font-bold tracking-wider text-slate-400">
                                  Ecosystem Sourcing Contacts
                                </div>
                                <div className="divide-y divide-slate-150">
                                  {conn.partner_users!.map(employee => {
                                    const empName = `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.email;
                                    return (
                                      <div key={employee.id} className="p-2.5 flex items-center justify-between gap-4 hover:bg-slate-50/40">
                                        <div className="flex items-center gap-2 min-w-0">
                                          <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                          <div className="min-w-0">
                                            <span className="font-bold text-slate-900 text-[11px] block">{empName}</span>
                                            <span className="text-[10px] text-slate-400 block truncate">{employee.email}</span>
                                          </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                          <span className="text-[10px] bg-slate-100 border border-slate-200 text-slate-600 !rounded-none px-1.5 py-0.5 font-bold uppercase tracking-wider">
                                            {employee.role || 'Member'}
                                          </span>
                                          <Link href={`/workspace/chat?user=${employee.id}`}>
                                            <Button size="sm" className="bg-slate-900 hover:bg-slate-800 text-white font-bold h-6.5 text-[9px] px-2.5 !rounded-none" leftIcon={<MessageSquare className="w-2.5 h-2.5" />}>
                                              Direct Chat
                                            </Button>
                                          </Link>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'inbox' ? (
        /* TAB 2: Requests Inbox */
        <div className="space-y-4 bg-transparent animate-fadeIn">
          {/* Received Connection Requests */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 !rounded-none bg-warning-500" />
              Incoming Connection Requests ({pendingReceived.length})
            </h3>
            {pendingReceived.length === 0 ? (
              <p className="text-xs text-text-light italic bg-white/70 p-3 border border-slate-200 !rounded-none shadow-none">
                No pending incoming connection requests.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {pendingReceived.map((conn) => {
                  const org = conn.sender_organization;
                  if (!org) return null;
                  const orgKind = organizationKind(org);
                  const orgHref = organizationProfileHref(org, org.id);
                  return (
                    <Card key={conn.id} className="border-warning-200 bg-warning-50/20 !rounded-none shadow-none flex flex-col justify-between p-4 animate-fadeIn">
                      <div>
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 flex items-center justify-center bg-warning-100 border border-warning-200 text-warning-700 font-bold text-xs shrink-0 rounded-full overflow-hidden">
                            {org.logo_url ? (
                              <img src={getFullImageUrl(org.logo_url)} alt="Logo" className="w-full h-full object-cover" />
                            ) : (
                              <span>{org.name?.[0] || 'C'}</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="truncate text-xs font-extrabold text-slate-900">
                              {orgHref ? (
                                <Link href={orgHref} target="_blank" rel="noopener noreferrer" className="hover:underline" title="View partner profile">
                                  {displayEntityName(org.name, 'Partner')}
                                </Link>
                              ) : (
                                displayEntityName(org.name, 'Partner')
                              )}
                            </h4>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <p className="text-[10px] text-slate-500">{org.type || 'Company'}</p>
                              {conn.requested_by_name && (
                                <p className="text-[9px] text-slate-400">
                                  Requested by {conn.requested_by_name}
                                </p>
                              )}
                              <EntityKindBadge kind={orgKind} />
                            </div>
                            <div className="mt-1.5">
                              {React.cloneElement(getStatusBadge(org.verification_status || 'unverified'), {
                                className: '!rounded-none uppercase tracking-wider text-[9px] px-2 py-0.5'
                              })}
                            </div>
                          </div>
                        </div>
                        <p className="text-[10px] text-slate-500 leading-normal mt-3 bg-white/70 p-2 border border-slate-200 !rounded-none font-medium">
                          {org.description || 'This buyer/supplier wants to connect with your organization in the ecosystem network.'}
                        </p>
                      </div>

                      <div className="mt-4 flex gap-2 pt-2 border-t border-slate-100">
                        {canManageConnections ? (
                          <>
                            <Button 
                              size="sm" 
                              className="bg-emerald-600 hover:bg-emerald-700 text-white flex-1 text-xs justify-center font-bold !rounded-none h-8"
                              onClick={() => handleAcceptConnection(conn.id)}
                              leftIcon={<UserCheck className="w-3 h-3" />}
                            >
                              Accept
                            </Button>
                            <Button 
                              size="sm" 
                              variant="outline" 
                              className="border-danger-200 text-danger-650 hover:bg-danger-50 flex-1 text-xs justify-center font-bold !rounded-none h-8"
                              onClick={() => handleRejectConnection(conn.id)}
                              leftIcon={<X className="w-3 h-3" />}
                            >
                              Reject
                            </Button>
                          </>
                        ) : (
                          <p className="text-[10px] text-slate-400 font-semibold">
                            An organisation admin must accept this request.
                          </p>
                        )}
                      </div>
                      {orgHref && (
                        <Link
                          href={orgHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-slate-900 transition-colors"
                          title={`View ${org.name || 'company'} profile`}
                        >
                          View company profile
                        </Link>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sent Connection Requests */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 !rounded-none bg-slate-400" />
              Sent Connection Requests ({pendingSent.length})
            </h3>
            {pendingSent.length === 0 ? (
              <p className="text-xs text-text-light italic bg-white/70 p-3 border border-slate-200 !rounded-none shadow-none">
                No pending sent connection requests.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {pendingSent.map((conn) => {
                  const org = conn.receiver_organization;
                  if (!org) return null;
                  const orgKind = organizationKind(org);
                  const orgHref = organizationProfileHref(org, org.id);
                  return (
                    <Card key={conn.id} className="border-slate-200 bg-white/70 !rounded-none shadow-none flex flex-col justify-between p-4 animate-fadeIn">
                      <div>
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-500 font-bold text-xs shrink-0 rounded-full overflow-hidden">
                            {org.logo_url ? (
                              <img src={getFullImageUrl(org.logo_url)} alt="Logo" className="w-full h-full object-cover" />
                            ) : (
                              <span>{org.name?.[0] || 'C'}</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="truncate text-xs font-extrabold text-slate-900">
                              {orgHref ? (
                                <Link href={orgHref} target="_blank" rel="noopener noreferrer" className="hover:underline" title="View partner profile">
                                  {displayEntityName(org.name, 'Partner')}
                                </Link>
                              ) : (
                                displayEntityName(org.name, 'Partner')
                              )}
                            </h4>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <p className="text-[10px] text-slate-500">{org.type || 'Company'}</p>
                              {conn.requested_by_name && (
                                <p className="text-[9px] text-slate-400">
                                  Requested by {conn.requested_by_name}
                                </p>
                              )}
                              <EntityKindBadge kind={orgKind} />
                            </div>
                            <div className="mt-1.5">
                              {React.cloneElement(getStatusBadge(org.verification_status || 'unverified'), {
                                className: '!rounded-none uppercase tracking-wider text-[9px] px-2 py-0.5'
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                      
                      <div className="mt-4 flex items-center justify-between text-[10px] text-slate-550 border-t border-slate-100 pt-2.5 font-medium">
                        <span className="font-semibold">Sourcing Invite status:</span>
                        <span className="font-bold text-warning-700 bg-warning-50 px-2 py-0.5 !rounded-none border border-warning-200">
                          Awaiting Partner Action
                        </span>
                      </div>
                      {orgHref && (
                        <Link
                          href={orgHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-slate-900 transition-colors"
                          title={`View ${org.name || 'company'} profile`}
                        >
                          View company profile
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => handleWithdrawConnection(conn.id, org.name || 'this company')}
                        disabled={!canManageConnections || disconnectingId === conn.id}
                        title={
                          canManageConnections
                            ? 'Withdraw this pending connection request'
                            : 'Only an organisation admin can withdraw connection requests'
                        }
                        className="mt-2 block text-[10px] font-bold text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {disconnectingId === conn.id ? 'Withdrawing…' : 'Withdraw request'}
                      </button>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'products' ? (
        /* TAB 3: PRODUCT ECOSYSTEM — listing connections + sourcing requests */
        <div className="space-y-4 bg-transparent animate-fadeIn">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-200 bg-white px-3 py-2.5">
            <div>
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900">Product ecosystem</h3>
              <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                Listing-level connections and sourcing requests, open to company and personal accounts.
              </p>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={ecosystemSearch}
                  onChange={(event) => setEcosystemSearch(event.target.value)}
                  placeholder="Search product, buyer or supplier..."
                  className="h-8 w-full border border-slate-300 bg-slate-50 pl-8 pr-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white !rounded-none"
                />
              </div>
              <Button
                className="bg-slate-900 hover:bg-slate-800 text-white font-bold h-8 text-[11px] !rounded-none"
                onClick={() => setSourcingState({ open: true })}
                leftIcon={<Package className="w-3.5 h-3.5" />}
              >
                New sourcing request
              </Button>
            </div>
          </div>

          {/* Product connections */}
          <section className="border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
              <h4 className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <span className="h-1.5 w-1.5 bg-emerald-500" />
                Product connections ({productConnections.length})
              </h4>
              <span className="text-[10px] font-semibold text-slate-400">Listing-level · personal accounts supported</span>
            </div>
            {productConnectionsLoading ? (
              <div className="space-y-2 p-3">
                {[1, 2].map((item) => (
                  <Skeleton key={item} variant="text" className="h-10 w-full !rounded-none" />
                ))}
              </div>
            ) : filteredProductConnections.length === 0 ? (
              <div className="p-8 text-center">
                <Package className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-xs font-bold text-slate-700">
                  {ecosystemSearch.trim() ? 'No product connections match this search' : 'No product connections yet'}
                </p>
                <p className="mx-auto mt-1 max-w-md text-[11px] font-medium text-slate-500">
                  Open any marketplace listing and choose “Connect to Product”. It will appear here — not in My Network.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                      <th className="p-2.5 pl-4">Product</th>
                      <th className="p-2.5">Seller / Buyer</th>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5">Added</th>
                      <th className="p-2.5 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProductConnections.map((row) => {
                      const status = productConnectionStatus(row);
                      const partner = row.role === 'buyer' ? row.supplier_organization : row.buyer_organization;
                      const productName = row.product?.name || 'Product listing';
                      const image = getProductImageUrl(row.product);
                      return (
                        <tr key={row.id} className="hover:bg-slate-50/60">
                          <td className="p-2.5 pl-4">
                            <div className="flex items-center gap-2.5">
                              <div className="h-9 w-9 shrink-0 border border-slate-200 bg-slate-50">
                                {image ? (
                                  <img src={image} alt={productName} className="h-full w-full object-cover" />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center">
                                    <Package className="h-4 w-4 text-slate-400" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                {row.product_id ? (
                                  <Link href={`/product/${row.product_id}`} target="_blank" rel="noopener noreferrer" className="block max-w-[260px] truncate text-xs font-bold text-slate-900 hover:underline">
                                    {productName}
                                  </Link>
                                ) : (
                                  <span className="block max-w-[260px] truncate text-xs font-bold text-slate-900">{productName}</span>
                                )}
                                <span className="mt-0.5 block text-[10px] font-semibold text-slate-400">
                                  {row.role === 'buyer' ? 'You connected' : 'Buyer connected'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="p-2.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-800">{partner?.name || 'Unknown'}</span>
                              <EntityKindBadge kind={organizationKind(partner)} />
                            </div>
                            <span className="mt-0.5 block text-[10px] font-semibold text-slate-400">
                              {row.role === 'buyer' ? 'Seller' : 'Buyer'}{row.requested_by_name ? ` · ${row.requested_by_name}` : ''}
                            </span>
                          </td>
                          <td className="p-2.5">
                            <span className={`inline-flex border px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${status.className}`}>
                              {status.label}
                            </span>
                          </td>
                          <td className="p-2.5 text-[10px] font-semibold text-slate-500">
                            {new Date(row.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                          </td>
                          <td className="p-2.5">
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              {row.role === 'supplier' && row.status === 'pending' && (
                                <>
                                  <Button
                                    size="sm"
                                    disabled={productActionId === row.id || !canManageConnections}
                                    title={canManageConnections ? undefined : 'Only an organisation admin can accept product connections'}
                                    className="bg-slate-900 hover:bg-slate-800 text-white font-bold h-7 text-[10px] !rounded-none"
                                    onClick={() => void respondProductConnection(row, true)}
                                  >
                                    Accept
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={productActionId === row.id || !canManageConnections}
                                    title={canManageConnections ? undefined : 'Only an organisation admin can decline product connections'}
                                    className="border-red-200 text-red-600 hover:bg-red-50 font-bold h-7 text-[10px] !rounded-none"
                                    onClick={() => void respondProductConnection(row, false)}
                                  >
                                    Decline
                                  </Button>
                                </>
                              )}
                              {row.role === 'buyer' && row.status === 'accepted' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-slate-300 text-slate-800 hover:bg-slate-50 font-bold h-7 text-[10px] !rounded-none"
                                  onClick={() =>
                                    openSourcingForProduct(
                                      row.product
                                        ? { ...row.product, organization: row.product.organization || (partner as any) }
                                        : null,
                                      partner as Organization,
                                    )
                                  }
                                  leftIcon={<FileText className="w-3 h-3" />}
                                >
                                  Request sourcing
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={productActionId === row.id}
                                className="border-slate-300 text-slate-500 hover:bg-slate-50 font-bold h-7 text-[10px] !rounded-none"
                                onClick={() => void removeProductConnection(row)}
                                leftIcon={<Unplug className="w-3 h-3" />}
                              >
                                Remove
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Sourcing requests */}
          <section className="border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
              <h4 className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <span className="h-1.5 w-1.5 bg-blue-500" />
                Sourcing requests ({productEcosystemRows.length})
              </h4>
              <div className="flex border border-slate-200 bg-slate-50 p-0.5">
                {([
                  ['all', 'All'],
                  ['buyer', 'Buying'],
                  ['supplier', 'Supplying'],
                  ['open', 'Open pool'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setEcosystemFilter(id)}
                    className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                      ecosystemFilter === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {ecosystemLoading ? (
              <div className="space-y-2 p-3">
                {[1, 2, 3].map((item) => (
                  <Skeleton key={item} variant="text" className="h-10 w-full !rounded-none" />
                ))}
              </div>
            ) : filteredEcosystemRows.length === 0 ? (
              <div className="p-8 text-center">
                <ClipboardCheck className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-xs font-bold text-slate-700">
                  {ecosystemFilter === 'open' ? 'No open requests waiting for a supplier' : 'No sourcing requests yet'}
                </p>
                <p className="mx-auto mt-1 max-w-md text-[11px] font-medium text-slate-500">
                  Raise a request from a product listing, route it to your network, a third-party supplier, or open it to verified suppliers.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                      <th className="p-2.5 pl-4">Requirement</th>
                      <th className="p-2.5">Side</th>
                      <th className="p-2.5">Supplier / Buyer</th>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5">Raised</th>
                      <th className="p-2.5 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEcosystemRows.map((inquiry) => {
                      const status = ecosystemStatus(inquiry);
                      const metadata = inquiry.metadata || {};
                      const image = ecosystemProductImage(inquiry);
                      const counterpart =
                        inquiry.role === 'supplier'
                          ? inquiry.buyer_organization
                          : inquiry.role === 'buyer'
                            ? inquiry.supplier_organization
                            : null;
                      const feedback = String(metadata.feedback || '').trim();
                      return (
                        <tr key={`${inquiry.role}-${inquiry.id}`} className="hover:bg-slate-50/60">
                          <td className="p-2.5 pl-4">
                            <div className="flex items-center gap-2.5">
                              <div className="h-9 w-9 shrink-0 border border-slate-200 bg-slate-50">
                                {image ? (
                                  <img src={image} alt={inquiry.product_name || inquiry.subject} className="h-full w-full object-cover" />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center">
                                    <Package className="h-4 w-4 text-slate-400" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <span className="block max-w-[280px] truncate text-xs font-bold text-slate-900">
                                  {inquiry.product_name || inquiry.subject}
                                </span>
                                <span className="mt-0.5 block max-w-[280px] truncate text-[10px] font-semibold text-slate-400">
                                  {inquiry.subject}
                                  {inquiry.quantity ? ` · ${inquiry.quantity} ${inquiry.unit || 'units'}` : ''}
                                  {metadata.route_mode ? ` · ${String(metadata.route_mode).replace('_', ' ')}` : ''}
                                </span>
                                {feedback && (
                                  <span className="mt-0.5 block max-w-[280px] truncate text-[10px] font-semibold text-orange-600" title={feedback}>
                                    Feedback: {feedback}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="p-2.5">
                            <span className={`inline-flex border px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${
                              inquiry.role === 'buyer'
                                ? 'border-blue-200 bg-blue-50 text-blue-700'
                                : inquiry.role === 'supplier'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-amber-200 bg-amber-50 text-amber-700'
                            }`}>
                              {inquiry.role === 'buyer' ? 'Buying' : inquiry.role === 'supplier' ? 'Supplying' : 'Open pool'}
                            </span>
                          </td>
                          <td className="p-2.5">
                            {counterpart ? (
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-800">{counterpart.name}</span>
                                <EntityKindBadge kind={organizationKind(counterpart)} />
                              </div>
                            ) : (
                              <span className="text-[10px] font-semibold text-slate-400">
                                {inquiry.role === 'open' ? inquiry.buyer_organization?.name || 'Buyer' : 'Not assigned'}
                              </span>
                            )}
                            <span className="mt-0.5 block text-[10px] font-semibold text-slate-400">
                              {inquiry.role === 'supplier' ? 'Buyer' : inquiry.role === 'buyer' ? 'Supplier' : 'Buyer · unassigned'}
                            </span>
                          </td>
                          <td className="p-2.5">
                            <span className={`inline-flex border px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${status.className}`}>
                              {status.label}
                            </span>
                          </td>
                          <td className="p-2.5 text-[10px] font-semibold text-slate-500">
                            {new Date(inquiry.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                          </td>
                          <td className="p-2.5">
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              {inquiry.role === 'open' && (
                                <Button
                                  size="sm"
                                  disabled={claimingId === inquiry.id}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-7 text-[10px] !rounded-none"
                                  onClick={() => void claimSourcingRequest(inquiry)}
                                >
                                  {claimingId === inquiry.id ? 'Claiming…' : 'Claim request'}
                                </Button>
                              )}
                              {inquiry.role === 'buyer' && !inquiry.supplier_org_id && inquiry.status !== 'closed' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-slate-300 text-slate-800 hover:bg-slate-50 font-bold h-7 text-[10px] !rounded-none"
                                  onClick={() => {
                                    setAssignState(inquiry);
                                    setAssignQuery('');
                                    setAssignResults([]);
                                  }}
                                  leftIcon={<Search className="w-3 h-3" />}
                                >
                                  Find supplier
                                </Button>
                              )}
                              {inquiry.role === 'buyer' && inquiry.supplier_org_id && inquiry.status !== 'closed' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-slate-300 text-slate-800 hover:bg-slate-50 font-bold h-7 text-[10px] !rounded-none"
                                  onClick={() => {
                                    setDecisionState({ inquiry, decision: 'approved' });
                                    setDecisionFeedback(feedback);
                                  }}
                                  leftIcon={<Check className="w-3 h-3" />}
                                >
                                  Approve / feedback
                                </Button>
                              )}
                              {inquiry.role === 'buyer' && inquiry.status !== 'closed' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={cancelling && cancelTarget?.id === inquiry.id}
                                  className="border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600 font-bold h-7 text-[10px] !rounded-none"
                                  onClick={() => setCancelTarget(inquiry)}
                                  leftIcon={<X className="w-3 h-3" />}
                                >
                                  Cancel
                                </Button>
                              )}
                              {inquiry.role !== 'open' && (
                                <Link href={`/workspace/inquiries?as=${inquiry.role === 'supplier' ? 'supplier' : 'buyer'}&id=${inquiry.id}`}>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="border-slate-300 text-slate-600 hover:bg-slate-50 font-bold h-7 text-[10px] !rounded-none"
                                    leftIcon={<MessageSquare className="w-3 h-3" />}
                                  >
                                    {inquiry.role === 'supplier' ? 'Reply / quote' : 'Thread'}
                                  </Button>
                                </Link>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {ecosystemRequests.open_pool_enabled === false && ecosystemRequests.open.length === 0 && (
              <p className="border-t border-slate-100 px-3 py-2 text-[10px] font-semibold text-slate-400">
                Open-pool visibility is limited to verified company suppliers and active sellers with a public catalogue.
              </p>
            )}
          </section>
        </div>
      ) : (
        /* TAB 4: DISCOVER REGISTRY TAB (Moved to last position) */
        <div className="space-y-3 bg-transparent animate-fadeIn">
          {suggestions.length > 0 && (
            <div className="border border-slate-200 bg-white p-3">
              <div className="mb-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  Suggested partners
                </h3>
                <p className="text-[10px] text-slate-500">
                  Ranked by shared product categories, location, verification and trust.
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {suggestions.map((org) => {
                  const { status } = getConnectionStatus(org.id);
                  return (
                    <div
                      key={org.id}
                      className="flex flex-col gap-2 border border-slate-200 bg-slate-50/40 p-2.5"
                    >
                      <div className="flex items-start gap-2">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-300 bg-slate-100 text-[10px] font-bold text-slate-700">
                          {org.logo_url ? (
                            <img
                              src={getFullImageUrl(org.logo_url)}
                              alt="Logo"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span>{org.name?.[0] || 'C'}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <Link
                              href={organizationProfileHref(org, org.id) || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="truncate text-[11px] font-bold text-slate-900 hover:underline"
                              title={org.name}
                            >
                              {displayEntityName(org.name, 'Partner')}
                            </Link>
                            <EntityKindBadge kind={organizationKind(org)} />
                            {org.verification_status === 'verified' && (
                              <ShieldCheck className="h-3 w-3 shrink-0 text-blue-500" />
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500">
                            {org.type}
                            {org.city ? ` · ${org.city}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {(org.match_reasons || []).map((reason) => (
                          <span
                            key={reason}
                            className="border border-slate-200 bg-white px-1.5 py-0.5 text-[9px] font-semibold text-slate-600"
                          >
                            {reason}
                          </span>
                        ))}
                      </div>
                      {status === 'accepted' ? (
                        <span className="text-[10px] font-bold text-emerald-700">
                          Connected
                        </span>
                      ) : status === 'pending' ? (
                        <span className="text-[10px] font-bold text-amber-700">
                          Invite pending
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 w-full justify-center !rounded-none border-slate-300 text-[10px] font-bold"
                          disabled={!canManageConnections}
                          title={
                            canManageConnections
                              ? `Connect with ${org.name}`
                              : 'Only an organisation admin can send connection invites'
                          }
                          onClick={() => handleSendConnectionInvite(org.id)}
                          leftIcon={<UserPlus className="h-3 w-3" />}
                        >
                          Connect
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filters Bar blended with background */}
          <div className="py-1 flex flex-wrap gap-2 items-center bg-transparent">
            <div className="flex-1 min-w-[200px] relative">
              <input 
                value={registrySearchTerm}
                onChange={(e) => setRegistrySearchTerm(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') searchRegistry(undefined, undefined, undefined, 1); }}
                placeholder="Search company name or product to discover..."
                className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 hover:border-slate-400 bg-slate-100/60 focus:bg-white text-xs h-8 outline-none !rounded-none transition-colors"
              />
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            </div>
            <Button
              onClick={() => searchRegistry(undefined, undefined, undefined, 1)}
              className="px-3 py-1.5 bg-slate-900 text-white text-xs font-bold !rounded-none h-8 hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
              leftIcon={<Search className="w-3 h-3" />}
            >
              Search
            </Button>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">Type:</span>
                <select 
                  value={registryTypeFilter} 
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setRegistryTypeFilter(nextType);
                    void searchRegistry(registrySearchTerm, nextType, registryLocationFilter, 1);
                  }}
                  className="text-xs border border-slate-300 hover:border-slate-400 rounded-none px-2 py-1 bg-slate-100/60 focus:bg-white outline-none h-8 font-bold !rounded-none"
                >
                  <option value="all">All Ecosystem</option>
                  <option value="Supplier">Suppliers</option>
                  <option value="Buyer">Buyers</option>
                  <option value="Manufacturer">Manufacturers</option>
                  <option value="Distributor">Distributors</option>
                  <option value="Exporter">Exporters</option>
                  <option value="Importer">Importers</option>
                  <option value="ServiceProvider">Service Providers</option>
                  <option value="LogisticsPartner">Logistics Partners</option>
                  <option value="WarehouseOperator">Warehouse Operators</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">Location:</span>
                <select 
                  value={registryLocationFilter} 
                  onChange={(e) => {
                    const nextLoc = e.target.value;
                    setRegistryLocationFilter(nextLoc);
                    void searchRegistry(registrySearchTerm, registryTypeFilter, nextLoc, 1);
                  }}
                  className="text-xs border border-slate-300 hover:border-slate-400 rounded-none px-2 py-1 bg-slate-100/60 focus:bg-white outline-none h-8 font-bold !rounded-none max-w-[140px]"
                >
                  <option value="all">All Locations</option>
                  {uniqueLocations.map(loc => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </select>
              </div>
              <input aria-label="Filter by city" value={registryCity} onChange={(e) => setRegistryCity(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void searchRegistry(undefined, undefined, undefined, 1); }} placeholder="City" className="h-8 w-28 border border-slate-300 bg-slate-100/60 px-2 text-xs" />
              <input aria-label="Filter by state or region" value={registryState} onChange={(e) => setRegistryState(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void searchRegistry(undefined, undefined, undefined, 1); }} placeholder="State / region" className="h-8 w-32 border border-slate-300 bg-slate-100/60 px-2 text-xs" />
              <select aria-label="Verification filter" value={registryVerified} onChange={(e) => { setRegistryVerified(e.target.value); void searchRegistry(undefined, undefined, undefined, 1, { verified: e.target.value }); }} className="h-8 border border-slate-300 bg-slate-100/60 px-2 text-xs"><option value="all">All trust statuses</option><option value="true">Verified</option><option value="false">Unverified</option></select>
              <select aria-label="Sort companies" value={registrySort} onChange={(e) => { setRegistrySort(e.target.value); void searchRegistry(undefined, undefined, undefined, 1, { sort: e.target.value }); }} className="h-8 border border-slate-300 bg-slate-100/60 px-2 text-xs"><option value="verified">Verified first</option><option value="newest">Newest companies</option><option value="name">Company name</option></select>
              <button type="button" onClick={() => { setRegistrySearchTerm(''); setRegistryTypeFilter('all'); setRegistryLocationFilter('all'); setRegistryCity(''); setRegistryState(''); setRegistryVerified('all'); setRegistrySort('verified'); void searchRegistry('', 'all', 'all', 1, { city: '', state: '', verified: 'all', sort: 'verified' }); }} className="h-8 px-2 text-xs text-slate-600 underline">Clear filters</button>
            </div>
          </div>

          {/* Grid list of Registry Companies */}
          <div>
            {isPersonalOrg && (
              <div className="mb-4 p-3 bg-warning-50 border border-warning-200 !rounded-none text-xs text-warning-855 font-medium flex items-center gap-2 shadow-none">
                <Shield className="w-4 h-4 text-warning-600 shrink-0" />
                <span>You need to <strong>create your company profile</strong> before connecting with other companies. Go to <strong>Account &gt; Business Identity</strong> to set up your company.</span>
              </div>
            )}
            {registryLoading ? (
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
            ) : !hasRegistrySearched ? (
              <div className="text-center py-10 bg-white/75 backdrop-blur-xs !rounded-none border border-dashed border-slate-200 p-6 max-w-md mx-auto my-2 shadow-none">
                <Search className="w-8 h-8 text-text-light mx-auto mb-2.5 opacity-40" />
                <h3 className="text-xs font-bold text-text mb-1 uppercase tracking-wider">Search to discover companies</h3>
                <p className="text-[11px] text-text-muted max-w-xs mx-auto leading-relaxed">
                  Type a company name or product name and press Enter or click Search to discover registered organizations on the platform.
                </p>
              </div>
            ) : filteredRegistry.length === 0 ? (
              <div className="text-center py-10 bg-white/75 backdrop-blur-xs !rounded-none border border-dashed border-slate-200 p-6 max-w-md mx-auto my-2 shadow-none">
                <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2 opacity-40" />
                <p className="text-[11px] text-text-muted">No registered organizations found matching your search.</p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredRegistry.map(org => {
                  const { status, connectionId, senderOrgId } = getConnectionStatus(org.id);
                  const isIncoming = senderOrgId === org.id;
                  const profileHref = organizationProfileHref(org, org.id);

                  return (
                    <Card key={org.id} className="!rounded-none border-slate-200 bg-white/75 backdrop-blur-xs hover:border-slate-300 hover:bg-white transition-all duration-150 p-4 flex flex-col justify-between gap-4 shadow-none">
                      <div className="space-y-3">
                        <div className="flex items-start gap-3">
                          <Link
                            href={profileHref || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`View ${org.name} profile`}
                            className="w-8 h-8 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs shrink-0 rounded-full overflow-hidden transition-colors hover:border-slate-400"
                          >
                            {org.logo_url ? (
                              <img src={getFullImageUrl(org.logo_url)} alt="Logo" className="w-full h-full object-cover" />
                            ) : (
                              <span>{org.name[0]}</span>
                            )}
                          </Link>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="truncate text-xs font-bold text-slate-900" title={org.name}>
                                <Link href={profileHref || '#'} target="_blank" rel="noopener noreferrer" className="hover:underline" title={`View ${org.name} profile`}>
                                  {org.name}
                                </Link>
                              </h4>
                              {org.verification_status === 'verified' && (
                                <ShieldCheck className="w-3.5 h-3.5 text-blue-500 fill-blue-50" />
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className={`text-[9px] px-1.5 py-0.5 !rounded-none font-bold uppercase ${
                                org.type === 'Supplier' ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              }`}>
                                {org.type}
                              </span>
                              {org.city && (
                                <span className="text-[10px] text-slate-400 font-medium flex items-center gap-0.5">
                                  <MapPin className="w-2.5 h-2.5" /> {org.city}, {org.country}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed min-h-[32px]">
                          {org.description || 'Industrial business registered on the B2B logistics and supply chain catalog network.'}
                        </p>

                        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-600 bg-slate-50/80 p-1.5 px-2.5 border border-slate-200 !rounded-none">
                          {typeof org.trust_score === 'number' && org.trust_score > 0 ? (
                            <>
                              <Star className="w-3 h-3 fill-amber-500 stroke-none" />
                              <span>Trust Signal: <span className="font-extrabold text-slate-900">{org.trust_score.toFixed(1)}</span> / 100</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-3 h-3 text-slate-400" />
                              <span>No verified reviews yet</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Action section depending on connection state */}
                      <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          {status === 'accepted' ? (
                            <>
                              <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 border border-emerald-200 !rounded-none px-2 py-0.5 flex items-center gap-1">
                                <Check className="w-3.5 h-3.5" /> Connected
                              </span>
                              <Link href={`/workspace/chat?org=${org.id}`}>
                                <Button size="sm" className="bg-slate-900 hover:bg-slate-800 text-white font-bold h-7 text-[10px] !rounded-none" leftIcon={<MessageSquare className="w-3 h-3" />}>
                                  Chat
                                </Button>
                              </Link>
                            </>
                          ) : status === 'pending' ? (
                            isIncoming ? (
                              <div className="flex gap-1.5 w-full">
                                <Button 
                                  size="sm" 
                                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-7 text-[10px] !rounded-none" 
                                  disabled={!canManageConnections}
                                  title={canManageConnections ? undefined : 'Only an organisation admin can accept connection requests'}
                                  onClick={() => handleAcceptConnection(connectionId!)}
                                >
                                  Accept Request
                                </Button>
                                <Button 
                                  size="sm" 
                                  variant="outline" 
                                  className="flex-1 border-red-200 text-red-655 font-bold h-7 text-[10px] !rounded-none"
                                  disabled={!canManageConnections}
                                  title={canManageConnections ? undefined : 'Only an organisation admin can reject connection requests'}
                                  onClick={() => handleRejectConnection(connectionId!)}
                                >
                                  Reject
                                </Button>
                              </div>
                            ) : (
                              <span className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 !rounded-none px-2.5 py-1 w-full text-center font-bold">
                                Invite Sent - Pending
                              </span>
                            )
                          ) : (
                            <Button 
                              size="sm" 
                              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold h-7 text-[10px] justify-center !rounded-none"
                              disabled={!canManageConnections}
                              title={canManageConnections ? undefined : 'Only an organisation admin can send connection invites'}
                              onClick={() => handleSendConnectionInvite(org.id)}
                              leftIcon={<UserPlus className="w-3 h-3" />}
                            >
                              Send Connection Invite
                            </Button>
                          )}
                        </div>

                        {/* Sourcing Request Trigger (always available) */}
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full border-slate-300 text-text hover:bg-slate-50 font-bold h-7 text-[10px] justify-center !rounded-none"
                          onClick={() =>
                            setSourcingState({
                              open: true,
                              supplier: {
                                id: org.id,
                                name: org.name,
                                type: org.type,
                                city: org.city,
                                country: org.country,
                                verification_status: org.verification_status,
                                logo_url: org.logo_url,
                              },
                              mode: 'third_party',
                            })
                          }
                          leftIcon={<FileText className="w-3.5 h-3.5" />}
                        >
                          Send sourcing request
                        </Button>
                        {profileHref && (
                          <Link
                            href={profileHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full text-center text-[10px] font-bold text-slate-500 hover:text-slate-900 transition-colors py-0.5"
                            title={`View ${org.name} profile`}
                          >
                            View company profile
                          </Link>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
            {!registryLoading && hasRegistrySearched && registryPage < registryTotalPages && (
              <div className="flex flex-col items-center gap-1.5 pt-3">
                <Button
                  variant="outline"
                  size="sm"
                  className="!rounded-none border-slate-300 font-bold text-[11px]"
                  isLoading={registryLoadingMore}
                  onClick={() =>
                    searchRegistry(
                      undefined,
                      undefined,
                      undefined,
                      registryPage + 1,
                    )
                  }
                >
                  Load more companies
                </Button>
                <span className="text-[10px] text-slate-500">
                  Showing {filteredRegistry.length} of {registryDisplayTotal}{' '}
                  discoverable companies
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      <SourcingRequestModal
        isOpen={sourcingState.open}
        onClose={() => setSourcingState({ open: false })}
        onCreated={() => {
          void loadProductEcosystem();
          void fetchConnectionsAndRegistry();
        }}
        myOrgId={myOrgId}
        connectedOrgs={acceptedConnections
          .map((connection) =>
            connection.sender_org_id === myOrgId
              ? connection.receiver_organization
              : connection.sender_organization,
          )
          .filter((org): org is Organization => Boolean(org))}
        initialProduct={sourcingState.product || null}
        initialSupplier={sourcingState.supplier || null}
        initialMode={sourcingState.mode || (sourcingState.product ? 'seller' : 'open')}
      />

      {/* Buyer decision: approve the supplier response or send feedback */}
      <Modal
        isOpen={Boolean(decisionState.inquiry)}
        onClose={() => {
          setDecisionState({ inquiry: null, decision: 'approved' });
          setDecisionFeedback('');
        }}
        title="Approve sourcing response"
        size="md"
        className="!rounded-none"
      >
        <div className="space-y-4">
          <div className="border border-slate-200 bg-slate-50 p-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Requirement</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">
              {decisionState.inquiry?.product_name || decisionState.inquiry?.subject}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-slate-500">
              {decisionState.inquiry?.supplier_organization?.name
                ? `Supplier: ${decisionState.inquiry.supplier_organization.name}`
                : 'No supplier assigned yet'}
            </p>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              Feedback for the supplier
            </label>
            <textarea
              rows={4}
              value={decisionFeedback}
              onChange={(event) => setDecisionFeedback(event.target.value)}
              placeholder="Approve the quote, or explain the change needed in price, lead time, specification or documents."
              className="w-full resize-none border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 !rounded-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
            <Button
              type="button"
              variant="outline"
              className="!rounded-none"
              onClick={() => {
                setDecisionState({ inquiry: null, decision: 'approved' });
                setDecisionFeedback('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={decisionSending || !decisionState.inquiry?.supplier_org_id}
              className="bg-orange-500 hover:bg-orange-600 text-white font-bold !rounded-none"
              onClick={() => void submitDecision('rejected')}
            >
              Request changes
            </Button>
            <Button
              type="button"
              disabled={decisionSending || !decisionState.inquiry?.supplier_org_id}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold !rounded-none"
              onClick={() => void submitDecision('approved')}
            >
              Approve request
            </Button>
          </div>
        </div>
      </Modal>

      {/* Buyer assigns a supplier to an open sourcing request */}
      <Modal
        isOpen={Boolean(assignState)}
        onClose={() => {
          setAssignState(null);
          setAssignQuery('');
          setAssignResults([]);
        }}
        title="Find a supplier"
        size="lg"
        className="!rounded-none"
      >
        <div className="space-y-3">
          <div className="border border-slate-200 bg-slate-50 p-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Requirement</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">
              {assignState?.product_name || assignState?.subject}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-slate-500">
              The selected supplier will receive this request directly.
            </p>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={assignQuery}
              onChange={(event) => setAssignQuery(event.target.value)}
              placeholder="Search supplier by name or city..."
              className="h-9 w-full border border-slate-300 bg-white pl-9 pr-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 !rounded-none"
            />
          </div>
          <div className="max-h-72 overflow-y-auto border border-slate-200 bg-white">
            {assignSearching ? (
              <p className="p-4 text-xs font-semibold text-slate-500">Searching registry…</p>
            ) : assignQuery.trim().length < 2 ? (
              <p className="p-4 text-xs font-semibold text-slate-500">Type at least 2 characters to search verified suppliers.</p>
            ) : assignResults.length === 0 ? (
              <p className="p-4 text-xs font-semibold text-slate-500">No suppliers match this search.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {assignResults.map((org) => (
                  <li key={org.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-xs font-bold text-slate-900">
                        {org.name}
                        {org.verification_status === 'verified' && (
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        )}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] font-semibold text-slate-500">
                        {[org.type, org.city, org.country].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      disabled={assigningId === org.id}
                      className="bg-slate-900 hover:bg-slate-800 text-white font-bold h-7 text-[10px] !rounded-none"
                      onClick={() => assignState && void assignSupplierToRequest(assignState, org)}
                    >
                      {assigningId === org.id ? 'Assigning…' : 'Assign'}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmationDialog
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => void cancelSourcingRequest()}
        title="Cancel this sourcing request?"
        message="The request will close and, if a supplier is assigned, they will be notified. You can raise a new request any time."
        confirmLabel="Cancel request"
        isLoading={cancelling}
      />

      <CompanyProfileRequiredModal
        isOpen={companyProfileGateOpen}
        onClose={() => setCompanyProfileGateOpen(false)}
      />
    </div>
  );
}
