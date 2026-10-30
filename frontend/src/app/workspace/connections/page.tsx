'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import Link from 'next/link';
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
  DollarSign,
  Truck,
  CalendarDays,
  Landmark,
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
import { Modal } from '@/components/ui/modal';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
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

interface DeliveryLocationOption {
  id: string;
  label: string;
  details: string;
  source: 'profile' | 'associated' | 'virtual_hq';
  raw?: any;
}

const unitOptions = ['units', 'pcs', 'kg', 'tons', 'liters', 'meters', 'boxes', 'sets', 'rolls'];
const incotermOptions = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'DAP', 'DDP'];
const paymentTermOptions = ['Advance', '50% Advance / 50% Before Dispatch', 'Net 7', 'Net 15', 'Net 30', 'LC at Sight', 'Against Proforma Invoice'];
const freightModeOptions = ['Road', 'Rail', 'Air', 'Sea', 'Courier', 'Buyer Pickup', 'Supplier Managed'];

const formatLocationDetails = (addr: any) =>
  [
    addr.address_line_1,
    addr.address_line_2,
    addr.city,
    addr.state,
    addr.pin_code,
    addr.country,
  ]
    .filter(Boolean)
    .join(', ');

const formatMoney = (currency: string, value: number) => {
  if (!Number.isFinite(value) || value <= 0) return `${currency} 0`;
  return `${currency} ${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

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
  } | null>(null);
  const [allOrganizations, setAllOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [registryLoading, setRegistryLoading] = useState(false);
  const [registryLoadingMore, setRegistryLoadingMore] = useState(false);
  const [registryPage, setRegistryPage] = useState(1);
  const [registryTotal, setRegistryTotal] = useState(0);
  const [registryTotalPages, setRegistryTotalPages] = useState(1);
  const [hasRegistrySearched, setHasRegistrySearched] = useState(false);
  const [isPersonalOrg, setIsPersonalOrg] = useState(false);
  const [companyProfileGateOpen, setCompanyProfileGateOpen] = useState(false);
  const myOrgId = user?.organization_id || (typeof window !== 'undefined' ? localStorage.getItem('organization_id') : null);
  
  // Set default tab to directory (My Network) and registry (Discover) to the last section
  const [activeTab, setActiveTab] = useState<'directory' | 'inbox' | 'registry'>('directory');

  // Search & Filters for Discover Registry tab
  const [registrySearchTerm, setRegistrySearchTerm] = useState('');
  const [registryTypeFilter, setRegistryTypeFilter] = useState('all');
  const [registryLocationFilter, setRegistryLocationFilter] = useState('all');

  // Search & Filters for Partner Directory tab
  const [directorySearchTerm, setDirectorySearchTerm] = useState('');
  const [directoryTypeFilter, setDirectoryTypeFilter] = useState('all');

  // Collapsible representative lists state (orgId -> boolean)
  const [expandedContacts, setExpandedContacts] = useState<Record<string, boolean>>({});

  // Send Product Request Modal State
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [selectedOrgForRequest, setSelectedOrgForRequest] = useState<Organization | null>(null);
  const [myProfile, setMyProfile] = useState<any>(null);
  const [partnerProducts, setPartnerProducts] = useState<Product[]>([]);
  const [isProductPickerOpen, setIsProductPickerOpen] = useState(false);
  const [productPickerSearch, setProductPickerSearch] = useState('');
  const [requestDataLoading, setRequestDataLoading] = useState(false);
  const [requestSubject, setRequestSubject] = useState('');
  const [requestSupplierProductId, setRequestSupplierProductId] = useState('');
  const [requestReferenceNote, setRequestReferenceNote] = useState('');
  const [requestProductName, setRequestProductName] = useState('');
  const [requestQuantity, setRequestQuantity] = useState<number>(100);
  const [requestUnit, setRequestUnit] = useState('units');
  const [requestCurrency, setRequestCurrency] = useState('INR');
  const [requestFreightMode, setRequestFreightMode] = useState('Road');
  const [requestIncoterm, setRequestIncoterm] = useState('DAP');
  const [requestPaymentTerms, setRequestPaymentTerms] = useState('Net 30');
  const [requestNeedByDate, setRequestNeedByDate] = useState('');
  const [requestQuoteValidUntil, setRequestQuoteValidUntil] = useState('');
  const [requestDeliveryMode, setRequestDeliveryMode] = useState<'profile' | 'other'>('profile');
  const [requestDeliveryLocationId, setRequestDeliveryLocationId] = useState('');
  const [requestOtherAddress1, setRequestOtherAddress1] = useState('');
  const [requestOtherAddress2, setRequestOtherAddress2] = useState('');
  const [requestOtherCity, setRequestOtherCity] = useState('');
  const [requestOtherState, setRequestOtherState] = useState('');
  const [requestOtherPinCode, setRequestOtherPinCode] = useState('');
  const [requestOtherCountry, setRequestOtherCountry] = useState('India');
  const [requestCompliance, setRequestCompliance] = useState('GST invoice, test certificate / COA, e-way bill where applicable');
  const [requestPackaging, setRequestPackaging] = useState('Standard export-safe packaging; supplier to mention packing type and dimensions');
  const [requestInspection, setRequestInspection] = useState('Pre-dispatch inspection with photos and batch/lot traceability');
  const [requestAttachmentsLink, setRequestAttachmentsLink] = useState('');
  const [requestMessage, setRequestMessage] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);
  const registryRequestSeq = useRef(0);
  const requestModalSeq = useRef(0);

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

      // A saved company profile is authoritative, even if the legacy org type
      // was never upgraded from "personal".
      try {
        const setup = await apiGet<any>('/me/profile/setup-status');
        setIsPersonalOrg(setup?.exists === false);
      } catch {
        // A transient failure must not lock the user out of connecting; the
        // backend remains the authority on whether the org is personal.
      }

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

  // Search registry: loads discoverable and matching orgs across the ecosystem
  const searchRegistry = async (
    searchTerm?: string,
    typeOverride?: string,
    locOverride?: string,
    pageOverride?: number,
  ) => {
    const term = searchTerm !== undefined ? searchTerm : registrySearchTerm;
    const type = typeOverride !== undefined ? typeOverride : registryTypeFilter;
    const loc = locOverride !== undefined ? locOverride : registryLocationFilter;
    const pageToLoad = Math.max(pageOverride || 1, 1);

    const trimmed = (term || '').trim();
    if (trimmed.length === 1) {
      toast.error('Enter at least 2 characters to search the registry');
      return;
    }

    const seq = ++registryRequestSeq.current;
    if (pageToLoad === 1) setRegistryLoading(true);
    else setRegistryLoadingMore(true);
    try {
      const params: Record<string, string> = {
        page: String(pageToLoad),
        limit: '24',
      };
      if (trimmed.length >= 2) params.q = trimmed;
      if (type && type !== 'all') params.type = type;
      if (loc && loc !== 'all') params.country = loc;
      const data = await apiGet<{
        organizations: Organization[];
        total: number;
        page: number;
        totalPages: number;
      }>('/public/organizations/directory', params);
      // Ignore responses from superseded searches so a slow request cannot
      // overwrite newer results.
      if (seq === registryRequestSeq.current) {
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

  // A partner (or platform moderation) can change a connection without this
  // user acting. Refresh the directory as soon as the gateway reports it so
  // pending invites and accepted partners never require a manual reload.
  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const handleConnectionUpdate = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        void fetchConnectionsAndRegistry();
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
    setPendingDisconnect({ id, partnerName });
  };

  const confirmDisconnectConnection = async () => {
    const target = pendingDisconnect;
    if (!target) return;
    setPendingDisconnect(null);
    setDisconnectingId(target.id);
    try {
      await apiDelete(`/private/iam/connections/${target.id}`);
      toast.success(`Disconnected from ${target.partnerName}`);
      fetchConnectionsAndRegistry();
    } catch {
      toast.error('Failed to disconnect from partner');
    } finally {
      setDisconnectingId(null);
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

  const clearRequestForm = () => {
    setRequestSubject('');
    setRequestSupplierProductId('');
    setRequestReferenceNote('');
    setRequestProductName('');
    setRequestQuantity(100);
    setRequestUnit('units');
    setRequestCurrency('INR');
    setRequestFreightMode('Road');
    setRequestIncoterm('DAP');
    setRequestPaymentTerms('Net 30');
    setRequestNeedByDate('');
    setRequestQuoteValidUntil('');
    setRequestDeliveryMode('profile');
    setRequestDeliveryLocationId('');
    setRequestOtherAddress1('');
    setRequestOtherAddress2('');
    setRequestOtherCity('');
    setRequestOtherState('');
    setRequestOtherPinCode('');
    setRequestOtherCountry('India');
    setRequestCompliance('GST invoice, test certificate / COA, e-way bill where applicable');
    setRequestPackaging('Standard export-safe packaging; supplier to mention packing type and dimensions');
    setRequestInspection('Pre-dispatch inspection with photos and batch/lot traceability');
    setRequestAttachmentsLink('');
    setRequestMessage('');
    setIsProductPickerOpen(false);
    setProductPickerSearch('');
  };

  const handleSupplierProductSelect = (productId: string) => {
    setRequestSupplierProductId(productId);
    const product = partnerProducts.find((item) => item.id === productId);
    if (!product) return;
    setRequestProductName(product.name);
    setRequestCurrency(product.currency || 'INR');
    if (product.moq || product.min_order_quantity) {
      setRequestQuantity(Number(product.moq || product.min_order_quantity));
    }
    if (product.moq_unit) {
      setRequestUnit(product.moq_unit);
    }
    setIsProductPickerOpen(false);
  };

  const getDeliverySummary = () => {
    if (requestDeliveryMode === 'profile') {
      return selectedDeliveryLocation?.details || 'Company profile delivery location not selected';
    }
    return [
      requestOtherAddress1,
      requestOtherAddress2,
      requestOtherCity,
      requestOtherState,
      requestOtherPinCode,
      requestOtherCountry,
    ].filter(Boolean).join(', ');
  };

  const buildSourcingBrief = () => {
    const deliverySummary = getDeliverySummary();
    const listedUnitPrice = Number(selectedSupplierProduct?.base_price || 0);
    const listedSubtotal = listedUnitPrice * (Number(requestQuantity) || 0);
    const commercialLines = [
      `Listed currency: ${requestCurrency}`,
      listedUnitPrice ? `Supplier catalog listed unit price: ${formatMoney(requestCurrency, listedUnitPrice)}` : '',
      listedSubtotal ? `Catalog line reference subtotal: ${formatMoney(requestCurrency, listedSubtotal)}` : '',
      `Incoterm: ${requestIncoterm}`,
      `Payment terms: ${requestPaymentTerms}`,
    ].filter(Boolean);

    return [
      'B2B SOURCING REQUEST',
      '',
      'PRODUCT SELECTION',
      `Supplier product: ${selectedSupplierProduct?.name || requestProductName}`,
      selectedSupplierProduct?.sku ? `Supplier SKU: ${selectedSupplierProduct.sku}` : '',
      requestReferenceNote ? `Buyer internal reference / BOM note: ${requestReferenceNote}` : '',
      `Requested quantity: ${requestQuantity} ${requestUnit}`,
      '',
      'COMMERCIAL TERMS',
      ...commercialLines,
      '',
      'DELIVERY & LOGISTICS',
      `Delivery location source: ${requestDeliveryMode === 'profile' ? 'Company profile location' : 'Other delivery location'}`,
      `Delivery location: ${deliverySummary || 'Not provided'}`,
      `Freight mode: ${requestFreightMode}`,
      requestNeedByDate ? `Required delivery date: ${requestNeedByDate}` : '',
      requestQuoteValidUntil ? `Quote valid until requested: ${requestQuoteValidUntil}` : '',
      '',
      'COMPLIANCE & EXECUTION',
      `Compliance documents required: ${requestCompliance}`,
      `Packaging requirements: ${requestPackaging}`,
      `Inspection / quality requirements: ${requestInspection}`,
      requestAttachmentsLink ? `Reference documents / drawing link: ${requestAttachmentsLink}` : '',
      '',
      'ADDITIONAL SOURCING SPECIFICATIONS',
      requestMessage || 'No additional notes provided.',
    ].filter((line) => line !== '').join('\n');
  };

  const handleSendProductRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrgForRequest) return;
    if (isPersonalOrg) {
      setCompanyProfileGateOpen(true);
      return;
    }
    if (partnerProducts.length > 0 && !selectedSupplierProduct) {
      toast.error('Select a product from the connected company catalog first');
      setIsProductPickerOpen(true);
      return;
    }
    
    setSendingRequest(true);
    try {
      const selectedImageUrl = getProductImageUrl(selectedSupplierProduct);
      const listedUnitPrice = Number(selectedSupplierProduct?.base_price || 0);
      const listedSubtotal = listedUnitPrice * (Number(requestQuantity) || 0);
      const message = buildSourcingBrief();
      await apiPost('/inquiries', {
        supplier_org_id: selectedOrgForRequest.id,
        subject: requestSubject,
        product_name: requestProductName,
        quantity: requestQuantity,
        unit: requestUnit,
        message,
        metadata: {
          request_type: 'b2b_sourcing_request',
          supplier_product_id: requestSupplierProductId || null,
          supplier_product: selectedSupplierProduct || null,
          product_id: selectedSupplierProduct?.id || null,
          product_price: listedUnitPrice || null,
          product_currency: selectedSupplierProduct?.currency || requestCurrency,
          product_image: selectedImageUrl || null,
          buyer_reference_note: requestReferenceNote || null,
          currency: requestCurrency,
          catalog_unit_price: listedUnitPrice || null,
          catalog_reference_subtotal: listedSubtotal || null,
          freight_mode: requestFreightMode,
          incoterm: requestIncoterm,
          payment_terms: requestPaymentTerms,
          required_delivery_date: requestNeedByDate || null,
          quote_valid_until: requestQuoteValidUntil || null,
          delivery_mode: requestDeliveryMode,
          delivery_location_id: requestDeliveryLocationId || null,
          delivery_location: requestDeliveryMode === 'profile' ? selectedDeliveryLocation || null : {
            address_line_1: requestOtherAddress1,
            address_line_2: requestOtherAddress2,
            city: requestOtherCity,
            state: requestOtherState,
            pin_code: requestOtherPinCode,
            country: requestOtherCountry,
          },
          compliance_documents: requestCompliance,
          packaging_requirements: requestPackaging,
          inspection_requirements: requestInspection,
          reference_documents_url: requestAttachmentsLink || null,
        },
      });
      toast.success(`Product request sent to ${selectedOrgForRequest.name} successfully!`);
      setIsRequestModalOpen(false);
      setSelectedOrgForRequest(null);
      clearRequestForm();
    } catch {
      toast.error('Failed to submit product request');
    } finally {
      setSendingRequest(false);
    }
  };

  const openRequestModal = async (org: Organization) => {
    if (isPersonalOrg) {
      setCompanyProfileGateOpen(true);
      return;
    }
    clearRequestForm();
    setSelectedOrgForRequest(org);
    setIsRequestModalOpen(true);
    setRequestSubject(`Product Request to ${org.name}`);
    setPartnerProducts([]);
    setMyProfile(null);
    setRequestDataLoading(true);
    // Tag this load so a slower previous partner's response can never populate
    // the form for the company the user is now asking.
    const seq = ++requestModalSeq.current;
    try {
      const [supplierProductsResult, profileResult] = await Promise.allSettled([
        apiGet<{ products: Product[] }>('/public/catalog/products', { orgId: org.id, limit: 100 }),
        apiGet<any>('/me/profile'),
      ]);
      if (seq !== requestModalSeq.current) return;

      if (supplierProductsResult.status === 'fulfilled') {
        const products = supplierProductsResult.value.products || [];
        setPartnerProducts(products);
      } else {
        setPartnerProducts([]);
      }

      if (profileResult.status === 'fulfilled') {
        const profile = profileResult.value || null;
        setMyProfile(profile);
        const addresses = Array.isArray(profile?.addresses) ? profile.addresses : [];
        if (addresses.length > 0) {
          const primary = addresses.find((addr: any) => addr.is_primary) || addresses[0];
          setRequestDeliveryMode('profile');
          setRequestDeliveryLocationId(primary.id);
        }
      } else {
        setMyProfile(null);
      }
    } finally {
      if (seq === requestModalSeq.current) setRequestDataLoading(false);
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

  const filteredRegistry = useMemo(() => {
    return allOrganizations.filter(org => org.id !== myOrgId);
  }, [allOrganizations, myOrgId]);

  const registryDisplayTotal = Math.max(
    registryTotal -
      (allOrganizations.some((org) => org.id === myOrgId) ? 1 : 0),
    0,
  );

  const deliveryLocationOptions = useMemo<DeliveryLocationOption[]>(() => {
    if (!myProfile) return [];
    const options: DeliveryLocationOption[] = [];

    if (Array.isArray(myProfile.addresses)) {
      myProfile.addresses.forEach((addr: any) => {
        options.push({
          id: addr.id,
          label: `${addr.is_primary ? 'Primary / HQ' : addr.address_type || 'Branch'} - ${addr.city || addr.country || 'Location'}`,
          details: formatLocationDetails(addr),
          source: 'profile',
          raw: addr,
        });
      });
    }

    if (Array.isArray(myProfile.associated_companies)) {
      myProfile.associated_companies.forEach((company: any) => {
        options.push({
          id: company.id,
          label: `${company.name || 'Associated Company'} - ${company.city || company.country || 'Site'}`,
          details: [
            company.address_line_1,
            company.city,
            company.state,
            company.pin_code,
            company.country,
          ].filter(Boolean).join(', '),
          source: 'associated',
          raw: company,
        });
      });
    }

    if (options.length === 0 && (myProfile.city || myProfile.country)) {
      options.push({
        id: 'profile-hq',
        label: 'Business Identity HQ',
        details: [myProfile.city, myProfile.state, myProfile.country].filter(Boolean).join(', '),
        source: 'virtual_hq',
        raw: myProfile,
      });
    }

    return options;
  }, [myProfile]);

  const selectedSupplierProduct = partnerProducts.find((product) => product.id === requestSupplierProductId);
  const filteredPartnerProducts = useMemo(() => {
    const query = productPickerSearch.trim().toLowerCase();
    if (!query) return partnerProducts;
    return partnerProducts.filter((product) =>
      [
        product.name,
        product.sku,
        product.category?.name,
        product.description,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [partnerProducts, productPickerSearch]);
  const selectedDeliveryLocation = deliveryLocationOptions.find((location) => location.id === requestDeliveryLocationId);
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
    return Array.from(new Set(locations)).filter(Boolean) as string[];
  }, [allOrganizations, myOrgId]);

  return (
    <div className="space-y-3">
      <Toaster position="top-right" />
      <ConfirmationDialog
        isOpen={!!pendingDisconnect}
        onClose={() => setPendingDisconnect(null)}
        onConfirm={() => void confirmDisconnectConnection()}
        title={`Disconnect from ${pendingDisconnect?.partnerName || 'this partner'}?`}
        message="You will lose access to their directory contacts, shared documents and direct chat. The partner keeps their own copy of past messages."
        confirmLabel="Disconnect"
      />
      
      {/* Highly compact title and tabs row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200/80 pb-0.5">
        <div className="flex items-center gap-3 pb-2 md:pb-0">
          <h1 className="text-base font-bold tracking-tight text-text">
            Ecosystem Connection Network
          </h1>
        </div>

        {/* Tab buttons blended with layout background */}
        <div className="flex bg-transparent -mb-[1px]">
          {[
            { id: 'directory', label: 'My Network', count: acceptedConnections.length },
            { id: 'inbox', label: 'Invites Inbox', count: pendingReceived.length + pendingSent.length },
            { id: 'registry', label: 'Discover Registry', count: hasRegistrySearched ? registryDisplayTotal : null },
          ].map((tab) => (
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
                                className="border-slate-300 text-text hover:bg-slate-50 font-bold h-7 text-[10px] !rounded-none"
                                onClick={() => openRequestModal(partner)}
                                leftIcon={<FileText className="w-3 h-3" />}
                              >
                                Request Product
                              </Button>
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
              <span className="w-1.5 h-1.5 !rounded-none bg-warning-500 animate-pulse" />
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
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TAB 3: DISCOVER REGISTRY TAB (Moved to last position) */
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
                              <span className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 !rounded-none px-2.5 py-1 w-full text-center font-bold animate-pulse">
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
                          onClick={() => openRequestModal(org)}
                          leftIcon={<FileText className="w-3.5 h-3.5" />}
                        >
                          Send Product Request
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

      {/* Sourcing Product Request Workspace */}
      <Modal
        isOpen={isRequestModalOpen}
        onClose={() => {
          setIsRequestModalOpen(false);
          setSelectedOrgForRequest(null);
          clearRequestForm();
        }}
        title={`B2B Sourcing Request - ${selectedOrgForRequest?.name || 'Partner'}`}
        size="xl"
        className="!my-0 !max-w-[1180px] !rounded-none !p-0 sm:!my-6"
      >
        <form onSubmit={handleSendProductRequest} className="flex h-[100dvh] min-h-0 flex-col bg-white sm:h-auto sm:max-h-[88vh]">
          <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[280px_1fr] lg:overflow-hidden">
            <aside className="hidden min-h-0 overflow-y-auto border-r border-slate-200 bg-slate-50/80 p-4 lg:block">
              <div className="space-y-4">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400">Partner</p>
                  <h3 className="mt-1 text-base font-extrabold text-slate-950">{selectedOrgForRequest?.name}</h3>
                  <p className="mt-1 text-xs font-medium text-slate-500">{selectedOrgForRequest?.type || 'Connected company'}</p>
                </div>

                <div className="border border-slate-200 bg-white p-3">
                  <div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <Package className="h-3.5 w-3.5" />
                    Product Link
                  </div>
                  <div className="flex gap-2">
                    <div className="h-12 w-12 shrink-0 border border-slate-200 bg-slate-50">
                      {getProductImageUrl(selectedSupplierProduct) ? (
                        <img src={getProductImageUrl(selectedSupplierProduct)} alt={selectedSupplierProduct?.name || 'Selected product'} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Package className="h-4 w-4 text-slate-400" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-xs font-bold text-slate-900">{selectedSupplierProduct?.name || requestProductName || 'Product not selected'}</p>
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                        {requestReferenceNote || 'Select from connected company catalog'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="border border-slate-200 bg-white p-3">
                  <div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <DollarSign className="h-3.5 w-3.5" />
                    Catalog Snapshot
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Listed unit</span>
                      <span className="font-bold text-slate-900">{formatMoney(requestCurrency, Number(selectedSupplierProduct?.base_price || 0))}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Quantity</span>
                      <span className="font-bold text-slate-900">{requestQuantity} {requestUnit}</span>
                    </div>
                    <div className="mt-2 border-t border-slate-200 pt-2 flex justify-between gap-3">
                      <span className="font-extrabold text-slate-700">Reference subtotal</span>
                      <span className="font-extrabold text-slate-950">{formatMoney(requestCurrency, Number(selectedSupplierProduct?.base_price || 0) * (Number(requestQuantity) || 0))}</span>
                    </div>
                  </div>
                </div>

                <div className="border border-slate-200 bg-white p-3">
                  <div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <Truck className="h-3.5 w-3.5" />
                    Delivery
                  </div>
                  <p className="text-xs font-semibold text-slate-800">{getDeliverySummary() || 'Delivery location pending'}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{requestIncoterm} / {requestFreightMode}</p>
                </div>
              </div>
            </aside>

            <div className="min-h-0 p-3 sm:p-4 lg:overflow-y-auto">
              {requestDataLoading ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {[1, 2, 3, 4].map((item) => (
                    <div key={item} className="border border-slate-200 bg-slate-50 p-4">
                      <Skeleton variant="text" className="h-3 w-1/2 !rounded-none" />
                      <Skeleton variant="text" className="mt-3 h-8 w-full !rounded-none" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  <section className="border border-slate-200 bg-white p-4">
                    <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                      <ClipboardCheck className="h-4 w-4 text-slate-500" />
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">Request Identity</h4>
                    </div>
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Request Subject</label>
                    <input
                      type="text"
                      required
                      value={requestSubject}
                      onChange={(e) => setRequestSubject(e.target.value)}
                      placeholder="Target quote request for high-density components"
                      className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                    />
                  </section>

                  <section className="border border-slate-200 bg-white p-4">
                    <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                      <Package className="h-4 w-4 text-slate-500" />
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">Product Selection Between Companies</h4>
                    </div>
                    <div className="space-y-3">
                      <div className="flex flex-col gap-2 border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Connected Company Product</label>
                          <p className="mt-1 text-xs font-semibold text-slate-600">
                            Pick from {selectedOrgForRequest?.name || 'partner'} catalog in a separate selector.
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          className="!rounded-none text-xs font-extrabold"
                          onClick={() => setIsProductPickerOpen(true)}
                          disabled={requestDataLoading || partnerProducts.length === 0}
                          leftIcon={<Package className="h-3.5 w-3.5" />}
                        >
                          {selectedSupplierProduct ? 'Change Product' : 'Select Product'}
                        </Button>
                      </div>

                      {partnerProducts.length === 0 ? (
                        <div className="border border-dashed border-slate-300 bg-white p-4 text-xs font-semibold text-slate-500">
                          This connected company has no public catalog products yet. You can enter the product requirement manually.
                        </div>
                      ) : selectedSupplierProduct ? (
                        <div className="grid gap-3 border border-slate-200 bg-white p-3 sm:grid-cols-[72px_1fr_auto]">
                          <div className="h-16 w-16 border border-slate-200 bg-slate-50">
                            {getProductImageUrl(selectedSupplierProduct) ? (
                              <img src={getProductImageUrl(selectedSupplierProduct)} alt={selectedSupplierProduct.name} className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center">
                                <Package className="h-6 w-6 text-slate-400" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Selected Partner Product</p>
                            <h5 className="mt-1 text-sm font-extrabold text-slate-950">{selectedSupplierProduct.name}</h5>
                            <p className="mt-1 text-xs font-semibold text-slate-500">
                              {selectedSupplierProduct.sku ? `SKU: ${selectedSupplierProduct.sku}` : 'No SKU'}
                              {selectedSupplierProduct.moq ? ` | MOQ: ${selectedSupplierProduct.moq} ${selectedSupplierProduct.moq_unit || requestUnit}` : ''}
                            </p>
                          </div>
                          <div className="text-left sm:text-right">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Listed Price</p>
                            <p className="mt-1 text-sm font-extrabold text-slate-950">{selectedSupplierProduct.currency || 'INR'}</p>
                            <p className="mt-1 text-xs font-bold text-slate-600">{formatMoney(selectedSupplierProduct.currency || 'INR', Number(selectedSupplierProduct.base_price || 0))}</p>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsProductPickerOpen(true)}
                          className="flex min-h-[92px] w-full items-center justify-center border border-dashed border-slate-300 bg-white text-xs font-extrabold text-slate-600 transition-colors hover:border-slate-900 hover:text-slate-950"
                        >
                          Open catalog selector to attach a product
                        </button>
                      )}

                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Product / Material Name</label>
                        <input
                          type="text"
                          required
                          value={requestProductName}
                          onChange={(e) => setRequestProductName(e.target.value)}
                          placeholder="Enter product, material, part number, grade, or service requirement"
                          className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Internal Reference / BOM Note</label>
                        <input
                          type="text"
                          value={requestReferenceNote}
                          onChange={(e) => setRequestReferenceNote(e.target.value)}
                          placeholder="Optional: internal BOM code, project name, drawing reference, or purchase plan"
                          className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                        />
                      </div>
                    </div>
                  </section>

                  <section className="border border-slate-200 bg-white p-4">
                    <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                      <DollarSign className="h-4 w-4 text-slate-500" />
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">Quantity & Seller Quote Context</h4>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Quantity</label>
                        <input
                          type="number"
                          required
                          min="1"
                          value={requestQuantity}
                          onChange={(e) => setRequestQuantity(parseInt(e.target.value) || 0)}
                          className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Unit</label>
                        <select
                          value={requestUnit}
                          onChange={(e) => setRequestUnit(e.target.value)}
                          className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                        >
                          {unitOptions.map((unit) => (
                            <option key={unit} value={unit}>{unit}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Listed Currency</label>
                        <div className="flex h-[34px] items-center border border-slate-200 bg-slate-50 px-3 text-xs font-extrabold text-slate-900">
                          {requestCurrency}
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Payment Terms</label>
                        <select
                          value={requestPaymentTerms}
                          onChange={(e) => setRequestPaymentTerms(e.target.value)}
                          className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                        >
                          {paymentTermOptions.map((term) => (
                            <option key={term} value={term}>{term}</option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2 lg:col-span-4 border border-slate-100 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600">
                        Pricing, tax, freight and delivery charges will be submitted by the seller in the quote proposal.
                      </div>
                    </div>
                  </section>

                  <section className="border border-slate-200 bg-white p-4">
                    <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                      <Truck className="h-4 w-4 text-slate-500" />
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">Delivery, Shipping & Location</h4>
                    </div>
                    <div className="grid gap-3 lg:grid-cols-3">
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Incoterm</label>
                        <select
                          value={requestIncoterm}
                          onChange={(e) => setRequestIncoterm(e.target.value)}
                          className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                        >
                          {incotermOptions.map((term) => (
                            <option key={term} value={term}>{term}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Freight Mode</label>
                        <select
                          value={requestFreightMode}
                          onChange={(e) => setRequestFreightMode(e.target.value)}
                          className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                        >
                          {freightModeOptions.map((mode) => (
                            <option key={mode} value={mode}>{mode}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Need By Date</label>
                        <input
                          type="date"
                          value={requestNeedByDate}
                          onChange={(e) => setRequestNeedByDate(e.target.value)}
                          className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                        />
                      </div>
                    </div>

                    <div className="mt-4 grid gap-3 lg:grid-cols-[220px_1fr]">
                      <div className="space-y-2">
                        <label className="flex cursor-pointer items-center gap-2 border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800">
                          <input
                            type="radio"
                            checked={requestDeliveryMode === 'profile'}
                            onChange={() => setRequestDeliveryMode('profile')}
                          />
                          Company profile location
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800">
                          <input
                            type="radio"
                            checked={requestDeliveryMode === 'other'}
                            onChange={() => setRequestDeliveryMode('other')}
                          />
                          Other delivery location
                        </label>
                      </div>

                      {requestDeliveryMode === 'profile' ? (
                        <div>
                          <label className="mb-1 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                            <Landmark className="h-3.5 w-3.5" />
                            Select From Business Identity Locations
                          </label>
                          <select
                            value={requestDeliveryLocationId}
                            onChange={(e) => setRequestDeliveryLocationId(e.target.value)}
                            required={requestDeliveryMode === 'profile'}
                            className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                          >
                            <option value="">Select delivery branch / hub</option>
                            {deliveryLocationOptions.map((location) => (
                              <option key={location.id} value={location.id}>
                                {location.label} - {location.details}
                              </option>
                            ))}
                          </select>
                          <p className="mt-2 border border-slate-100 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600">
                            {selectedDeliveryLocation?.details || 'Add office locations in Account > Business Identity to reuse them here.'}
                          </p>
                        </div>
                      ) : (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <input required={requestDeliveryMode === 'other'} value={requestOtherAddress1} onChange={(e) => setRequestOtherAddress1(e.target.value)} placeholder="Address line 1" className="border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:border-slate-900 !rounded-none" />
                          <input value={requestOtherAddress2} onChange={(e) => setRequestOtherAddress2(e.target.value)} placeholder="Address line 2 / warehouse gate" className="border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:border-slate-900 !rounded-none" />
                          <input required={requestDeliveryMode === 'other'} value={requestOtherCity} onChange={(e) => setRequestOtherCity(e.target.value)} placeholder="City" className="border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:border-slate-900 !rounded-none" />
                          <input value={requestOtherState} onChange={(e) => setRequestOtherState(e.target.value)} placeholder="State" className="border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:border-slate-900 !rounded-none" />
                          <input value={requestOtherPinCode} onChange={(e) => setRequestOtherPinCode(e.target.value)} placeholder="PIN / postal code" className="border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:border-slate-900 !rounded-none" />
                          <input required={requestDeliveryMode === 'other'} value={requestOtherCountry} onChange={(e) => setRequestOtherCountry(e.target.value)} placeholder="Country" className="border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:border-slate-900 !rounded-none" />
                        </div>
                      )}
                    </div>
                  </section>

                  <section className="border border-slate-200 bg-white p-4">
                    <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                      <CalendarDays className="h-4 w-4 text-slate-500" />
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">Compliance, Packaging & Execution</h4>
                    </div>
                    <div className="grid gap-3 lg:grid-cols-2">
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Quote Valid Until</label>
                        <input
                          type="date"
                          value={requestQuoteValidUntil}
                          onChange={(e) => setRequestQuoteValidUntil(e.target.value)}
                          className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Reference Drawings / Document Link</label>
                        <input
                          type="url"
                          value={requestAttachmentsLink}
                          onChange={(e) => setRequestAttachmentsLink(e.target.value)}
                          placeholder="https://..."
                          className="w-full border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Compliance Documents</label>
                        <textarea rows={3} value={requestCompliance} onChange={(e) => setRequestCompliance(e.target.value)} className="w-full resize-none border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-850 outline-none focus:border-slate-900 !rounded-none" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Packaging Requirements</label>
                        <textarea rows={3} value={requestPackaging} onChange={(e) => setRequestPackaging(e.target.value)} className="w-full resize-none border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-850 outline-none focus:border-slate-900 !rounded-none" />
                      </div>
                      <div className="lg:col-span-2">
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Inspection / Quality Requirements</label>
                        <textarea rows={3} value={requestInspection} onChange={(e) => setRequestInspection(e.target.value)} className="w-full resize-none border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-850 outline-none focus:border-slate-900 !rounded-none" />
                      </div>
                      <div className="lg:col-span-2">
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Technical Specifications / Additional Message</label>
                        <textarea
                          required
                          rows={5}
                          value={requestMessage}
                          onChange={(e) => setRequestMessage(e.target.value)}
                          placeholder="Mention grade, drawing tolerance, brand preference, replacement part number, lead time expectation, certificate requirements, warranty, installation, or supplier response instructions."
                          className="w-full resize-none border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
                        />
                      </div>
                    </div>
                  </section>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-[11px] font-semibold text-slate-500">
              This request will be saved as a structured inquiry with product, quantity, payment preference and delivery metadata.
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="!rounded-none"
                onClick={() => {
                  setIsRequestModalOpen(false);
                  setSelectedOrgForRequest(null);
                  clearRequestForm();
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={sendingRequest || requestDataLoading}
                className="bg-slate-900 hover:bg-slate-800 text-white font-bold !rounded-none"
              >
                {sendingRequest ? 'Sending Request...' : 'Submit Sourcing Request'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isProductPickerOpen}
        onClose={() => setIsProductPickerOpen(false)}
        title={`Select Product - ${selectedOrgForRequest?.name || 'Connected Company'}`}
        size="xl"
        className="!max-w-[980px] !rounded-none"
      >
        <div className="space-y-4">
          <div className="flex flex-col gap-3 border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-extrabold text-slate-950">Connected Company Catalog</p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                Select one listed product. Buyer-side products are not shown here.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={productPickerSearch}
                onChange={(e) => setProductPickerSearch(e.target.value)}
                placeholder="Search product, SKU, category..."
                className="h-9 w-full border border-slate-300 bg-white pl-8 pr-3 text-xs font-semibold text-slate-850 outline-none focus:border-slate-900 !rounded-none"
              />
            </div>
          </div>

          {partnerProducts.length === 0 ? (
            <div className="border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
              <Package className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-extrabold text-slate-900">No catalog products listed</p>
              <p className="mt-1 text-xs font-semibold text-slate-500">Ask the connected company to list products before using catalog selection.</p>
            </div>
          ) : filteredPartnerProducts.length === 0 ? (
            <div className="border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs font-semibold text-slate-500">
              No products match your search.
            </div>
          ) : (
            <div className="grid max-h-[60vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {filteredPartnerProducts.map((product) => {
                const imageUrl = getProductImageUrl(product);
                const selected = requestSupplierProductId === product.id;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleSupplierProductSelect(product.id)}
                    className={`flex min-h-[132px] flex-col border p-3 text-left transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-950 text-white'
                        : 'border-slate-200 bg-white hover:border-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex gap-3">
                      <div className={`h-16 w-16 shrink-0 border ${selected ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-slate-50'}`}>
                        {imageUrl ? (
                          <img src={imageUrl} alt={product.name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Package className={`h-6 w-6 ${selected ? 'text-slate-300' : 'text-slate-400'}`} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`line-clamp-2 text-sm font-extrabold ${selected ? 'text-white' : 'text-slate-950'}`}>{product.name}</p>
                        <p className={`mt-1 truncate text-[11px] font-semibold ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                          {product.sku || product.category?.name || 'Catalog item'}
                        </p>
                      </div>
                    </div>
                    <div className={`mt-3 grid grid-cols-2 gap-2 border-t pt-2 text-[10px] font-bold ${selected ? 'border-slate-700 text-slate-200' : 'border-slate-100 text-slate-600'}`}>
                      <span>Price: <strong className={selected ? 'text-white' : 'text-slate-950'}>{formatMoney(product.currency || 'INR', Number(product.base_price || 0))}</strong></span>
                      <span className="text-right">MOQ: <strong className={selected ? 'text-white' : 'text-slate-950'}>{product.moq || product.min_order_quantity || 1} {product.moq_unit || 'pcs'}</strong></span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      <CompanyProfileRequiredModal
        isOpen={companyProfileGateOpen}
        onClose={() => setCompanyProfileGateOpen(false)}
      />
    </div>
  );
}
