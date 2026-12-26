'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Star, Package, Shield, Building2, Share2, Heart, Send, Globe, MapPin, Mail, Phone, AlertTriangle, UserCircle, ShoppingBag, Hourglass } from 'lucide-react';
import { apiErrorMessage, apiDelete, apiGet, apiPost } from '@/lib/api';
import { submitInquiry } from '@/lib/submit-inquiry';
import { useAuthStore } from '@/stores/auth-store';
import { useFavorites } from '@/stores/favorites-store';
import { Avatar } from '@/components/ui/avatar';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { PublicHeader } from '@/components/public-header';
import { PublicFooter } from '@/components/public-footer';
import { CompanyProfileRequiredModal } from '@/components/company-profile-required-modal';
import { SourcingRequestModal } from '@/components/sourcing-request-modal';
import { EntityKindBadge } from '@/components/entity-kind-badge';
import { companyProfileHref, displayEntityName } from '@/lib/entity';
import { Toaster, toast } from 'sonner';
import type { Product } from '@/lib/types';
import { getFullImageUrl, formatProductPrice, formatDecimal } from '@/lib/utils';
import { COUNTRY_NAME_OPTIONS } from '@/lib/country-codes';
import { ProductImage } from '@/components/product-image';

function makeOrderRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export default function ProductDetailPage() {
  const params = useParams();
  const pathname = usePathname() || '';
  // Pages rewrites deep links to the static /product-route shell. Keep the
  // original pathname or query ID so `/product/:id` survives the rewrite.
  const pathnameId = pathname.match(/^\/product\/([^/]+)\/?$/)?.[1];
  const [queryId, setQueryId] = useState('');
  useEffect(() => {
    const idFromQuery = new URLSearchParams(window.location.search).get('id');
    if (idFromQuery) setQueryId(idFromQuery);
  }, []);
  const productId = String((params as { id?: string })?.id || pathnameId || queryId || '');
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('specs');
  const [selectedImage, setSelectedImage] = useState(0);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const favorites = useFavorites();
  const [quoteSending, setQuoteSending] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<string>('not_connected');
  const [connectionId, setConnectionId] = useState<string>('');
  const [connectionLoading, setConnectionLoading] = useState(true);
  const [connectionActionLoading, setConnectionActionLoading] = useState(false);
  const [supplierProfile, setSupplierProfile] = useState<any>(null);
  const { user } = useAuthStore();
  const [profileGateOpen, setProfileGateOpen] = useState(false);
  const [companyProfileGateOpen, setCompanyProfileGateOpen] = useState(false);
  const [sourcingOpen, setSourcingOpen] = useState(false);
  const [buyOpen, setBuyOpen] = useState(false);
  const [buySending, setBuySending] = useState(false);
  const [buyConflict, setBuyConflict] = useState(false);
  const pendingOrderIds = useRef<Record<string, string>>({});
  const [buyQuantity, setBuyQuantity] = useState<number | string>(1);
  const [buyVariantId, setBuyVariantId] = useState('');
  const [buyMethod, setBuyMethod] = useState<'online' | 'cod'>('cod');
  const [buyNotes, setBuyNotes] = useState('');
  const [buyShipping, setBuyShipping] = useState({
    name: '',
    phone: '',
    address_line_1: '',
    city: '',
    state: '',
    country: '',
    pin_code: '',
  });
  const org = product?.organization as any;

  // Check if user profile is complete for quoting (phone + locations)
  const isProfileComplete = (): boolean => {
    if (!user) return false;
    const hasPhone = user.phone && user.phone.trim().length > 0 && user.country_code && user.country_code.trim().length > 0;
    const profileAddress = user as any;
    const hasLocations =
      (user.locations && user.locations.length > 0) ||
      Boolean(profileAddress.address_line && profileAddress.city);
    return !!(hasPhone && hasLocations);
  };

  const handleRequestQuote = () => {
    if (!user) {
      toast.error('Please log in to request a quote.');
      router.push('/login');
      return;
    }
    const sellerOrgId = product?.organization_id || (product?.organization as any)?.id;
    if (sellerOrgId && user.organization_id === String(sellerOrgId)) {
      toast.error('You cannot request a quote on your own listing.');
      return;
    }
    if (!isProfileComplete()) {
      setProfileGateOpen(true);
      return;
    }
    setQuoteOpen(true);
  };

  // Product-side entry into the sourcing workflow: the listing and its seller
  // arrive pre-filled, while the buyer can still reroute the request to their
  // network, another registry supplier, or the open verified-supplier pool.
  const handleSourcingRequest = () => {
    if (!product) return;
    if (!user) {
      toast.error('Please log in to raise a sourcing request.');
      router.push('/login');
      return;
    }
    if (buySellerId && user.organization_id === String(buySellerId)) {
      toast.error('You cannot raise a sourcing request for your own listing.');
      return;
    }
    if (!user.organization_id) {
      setCompanyProfileGateOpen(true);
      return;
    }
    setSourcingOpen(true);
  };

  // Mirrors the server's quantity-tier resolution so the checkout total shown
  // here always matches what the seller will invoice.
  const resolveBuyUnitPrice = (): number => {
    if (!product) return 0;
    if (product.has_variants || product.variants?.length)
      return Number(product.variants?.find(v => v.id === buyVariantId)?.price || 0);
    const tiers = (product.price_tiers || [])
      .filter((tier) => tier.is_active !== false && Number(tier.unit_price) > 0)
      .sort((a, b) => Number(b.min_quantity) - Number(a.min_quantity));
    const quantity = Math.max(1, Number(buyQuantity) || 1);
    const matching = tiers.find(
      (tier) =>
        quantity >= Number(tier.min_quantity) &&
        (!tier.max_quantity || quantity <= Number(tier.max_quantity)),
    );
    if (matching) return Number(matching.unit_price);
    return Number(product.base_price || 0);
  };

  const openBuyModal = () => {
    if (!product) return;
    if (!user) {
      toast.error('Please log in to buy this product.');
      router.push('/login');
      return;
    }
    const sellerOrgId = product.organization_id || product.organization?.id;
    if (sellerOrgId && sellerOrgId === user.organization_id) {
      toast.error('This is your own listing.');
      return;
    }
    if (!(Number(product.base_price) > 0)) {
      toast.error('This listing is quote-only. Request a quote instead.');
      return;
    }
    const location = user.locations?.[0];
    const profile = user as any;
    setBuyQuantity(Math.max(1, Number(product.moq || 1)));
    setBuyConflict(false);
    setBuyVariantId(product.variants?.find(v => v.is_active !== false &&
      Number(v.stock_quantity ?? v.stock ?? 0) >= Math.max(1, Number(product.moq || 1)))?.id || '');
    setBuyMethod('cod');
    setBuyNotes('');
    setBuyShipping({
      name: `${user.first_name || ''} ${user.last_name || ''}`.trim(),
      phone: `${user.country_code || ''}${user.phone || ''}`.trim(),
      address_line_1: location?.address || profile.address_line || '',
      city: location?.city || profile.city || '',
      state: location?.state || '',
      country: location?.country || profile.country || '',
      pin_code: location?.pin_code || '',
    });
    setBuyOpen(true);
  };

  const submitBuy = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!product) return;
    const quantity = Math.floor(Number(buyQuantity));
    const minimum = Math.max(1, Number(product.moq || 1));
    if (!Number.isInteger(quantity) || quantity < minimum) {
      toast.error(`Enter at least ${minimum} ${product.moq_unit || 'units'}`);
      return;
    }
    if (product.has_variants || product.variants?.length) {
      const variant = product.variants?.find(v => v.id === buyVariantId && v.is_active !== false);
      if (!variant || quantity > Number(variant.stock_quantity ?? variant.stock ?? 0)) {
        toast.error('Select a variant with enough available stock.');
        return;
      }
    }
    if (
      !buyShipping.name.trim() ||
      !buyShipping.phone.trim() ||
      !buyShipping.address_line_1.trim() ||
      !buyShipping.city.trim() ||
      !buyShipping.country.trim()
    ) {
      toast.error('Add a delivery name, phone, address, city and country');
      return;
    }
    setBuySending(true);
    setBuyConflict(false);
    const requestKey = `marketplace-order:${user?.id}:${product.id}`;
    let requestId = pendingOrderIds.current[requestKey];
    try { requestId ||= sessionStorage.getItem(requestKey) || ''; } catch {}
    requestId ||= makeOrderRequestId();
    pendingOrderIds.current[requestKey] = requestId;
    try { sessionStorage.setItem(requestKey, requestId); } catch {}
    try {
      const result = await apiPost<{
        order: { id: string };
        shipping_quote_required?: boolean;
        seller_payment?: {
          upi_id?: string | null;
          link?: string | null;
          notes?: string | null;
        } | null;
      }>('/private/marketplace/orders', {
        product_id: product.id,
        variant_id: buyVariantId || undefined,
        client_request_id: requestId,
        quantity,
        payment_method: buyMethod,
        shipping_address: buyShipping,
        notes: buyNotes.trim() || undefined,
      });
      delete pendingOrderIds.current[requestKey];
      try { sessionStorage.removeItem(requestKey); } catch {}

      if (result.shipping_quote_required) {
        toast.success(
          'Order placed. The seller will request a logistics partner and share the shipping quote. You can pay after the quote is accepted.',
        );
      } else if (buyMethod === 'online') {
        toast.success(
          'Order placed. Pay the seller directly using the payment details on the order; they will confirm receipt.',
        );
      } else {
        toast.success('Order placed. Pay in cash when it is delivered.');
      }
      setBuyOpen(false);
      router.push('/workspace/purchases');
    } catch (error) {
      if ((error as { response?: { status?: number; data?: { message?: string } } })?.response?.status === 409 &&
        String((error as any).response?.data?.message || '').includes('request ID')) setBuyConflict(true);
      toast.error(apiErrorMessage(error, 'Could not place the order'));
    } finally {
      setBuySending(false);
    }
  };

  const buySellerId = product?.organization_id || product?.organization?.id;
  const isOwnListing = Boolean(
    user?.organization_id &&
      buySellerId &&
      user.organization_id === String(buySellerId),
  );
  const canBuyProduct =
    Boolean(product) &&
    (product?.has_variants || product?.variants?.length
      ? (product.variants || []).some(v => v.is_active !== false && Number(v.price) > 0 &&
        Number(v.stock_quantity ?? v.stock ?? 0) >= Math.max(1, Number(product.moq || 1)))
      : Number(product?.base_price || 0) > 0) &&
    (!user || !buySellerId || user.organization_id !== buySellerId);

  useEffect(() => {
    // Sequence guard: navigating product A → B reuses this component, so a
    // slow A response must never overwrite B, and A must not stay visible
    // without a spinner while B loads.
    let cancelled = false;
    const fetchProduct = async () => {
      try {
        const data = await apiGet<Product>(`/public/catalog/products/${encodeURIComponent(productId)}`);
        if (cancelled) return;
        setProduct(data);
        const orgId = data.organization_id || data.organization?.id;
        if (orgId) {
          const isAuthenticated = (() => {
            try {
              return !!localStorage.getItem('access_token');
            } catch {
              return false;
            }
          })();
          const [profileData, connRes] = await Promise.all([
            apiGet<any>(`/orgs/${orgId}`).catch(() => null),
            // Private connection status must never be requested for guests:
            // a 401 here used to bounce public visitors to /login. Product
            // connections are listing-level so personal accounts can use them
            // without creating a company-to-company relationship.
            isAuthenticated
              ? apiGet<{ status: string }>(`/private/iam/product-connections/status/${productId}`).catch(() => ({ status: 'not_connected' }))
              : Promise.resolve({ status: 'not_connected' }),
          ]);
          if (cancelled) return;
          if (profileData) setSupplierProfile(profileData);
          setConnectionStatus(connRes?.status || 'not_connected');
          setConnectionId(String((connRes as any)?.connection?.id || ''));
        }
      } catch {
        if (!cancelled) toast.error('Product not found');
      } finally {
        if (!cancelled) {
          setLoading(false);
          setConnectionLoading(false);
        }
      }
    };
    if (productId) {
      setLoading(true);
      setProduct(null);
      setSupplierProfile(null);
      setConnectionStatus('not_connected');
      setConnectionId('');
      fetchProduct();
    } else setLoading(false);
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const isFav = favorites.ready && product ? favorites.ids.includes(product.id) : false;

  const toggleFav = async () => {
    if (!product) return;
    try {
      const added = await favorites.toggle(product.id);
      toast.success(added ? 'Added to Favorite Products' : 'Removed from favorites', {
        description: added && !favorites.signedIn ? 'Saved in this browser. Sign in to sync to your account.' : undefined,
        action: added && favorites.signedIn
          ? { label: 'View favorites', onClick: () => router.push('/workspace/favorites') }
          : undefined,
      });
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not update favorites. Please try again.'));
    }
  };

  const handleConnect = async () => {
    if (!product) return;
    if (!user) {
      toast.error('Please log in to connect with this product.');
      router.push('/login');
      return;
    }
    const orgId = product.organization_id || product.organization?.id;
    if (!orgId) return;
    // Never let a seller connect to (or request approval from) their own listing.
    if (user.organization_id && user.organization_id === String(orgId)) {
      toast.error('This is your own listing — no connection request is needed.');
      return;
    }
    if (!user.organization_id) {
      setCompanyProfileGateOpen(true);
      return;
    }
    setConnectionActionLoading(true);
    try {
      // Listing-level connection: any signed-in member (including a personal
      // account) can send it. My Network stays reserved for direct company
      // relationships, so this never creates an organisation connection.
      const res = await apiPost<{ id?: string; status: string }>(
        '/private/iam/product-connections',
        { product_id: product.id },
      );
      setConnectionStatus(res?.status === 'accepted' ? 'accepted' : 'pending');
      setConnectionId(String(res?.id || ''));
      toast.success('Product connection request sent. Awaiting seller approval.');
    } catch (error: any) {
      const httpStatus = error?.response?.status;
      const message = String(error?.response?.data?.message || '');
      // Duplicate requests are the common case after a double click or a
      // stale page: reconcile the button with the real server state instead of
      // reporting a failure and leaving "Connect" clickable.
      if (httpStatus === 409) {
        if (/already connected/i.test(message)) {
          setConnectionStatus('accepted');
          toast.info('You are already connected to this product.');
        } else {
          setConnectionStatus('pending');
          toast.info('A product connection request is already pending.');
        }
        return;
      }
      toast.error(apiErrorMessage(error, 'Failed to send product connection request'));
    } finally {
      setConnectionActionLoading(false);
    }
  };

  const handleWithdrawConnect = async () => {
    if (!connectionId) return;
    setConnectionActionLoading(true);
    try {
      await apiDelete(`/private/iam/product-connections/${connectionId}`);
      setConnectionStatus('not_connected');
      setConnectionId('');
      toast.success('Connection request withdrawn.');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to withdraw the request'));
    } finally {
      setConnectionActionLoading(false);
    }
  };

  const handleViewCompanyProfile = () => {    if (!product) return;
    if (!user) {
      toast.error('Please log in to view company profiles.');
      router.push('/login');
      return;
    }
    // Viewing another company's public profile does not depend on the viewer
    // owning a company profile: personal accounts can browse companies too.
    const companyId = product.organization?.id || product.organization_id;
    const href = companyProfileHref(companyId ? String(companyId) : null);
    if (!href) {
      toast.error('Company profile is not available for this listing.');
      return;
    }
    // Profiles always open in a separate tab so the product page (and any
    // in-progress work on it) is left untouched.
    window.open(href, '_blank', 'noopener,noreferrer');
  };

  const resolvedLocations = useMemo(() => {
    if (!product || !product.locations || product.locations.length === 0 || !supplierProfile) {
      return [];
    }

    const list: { id: string; name: string; type: string; details: string; latitude?: number; longitude?: number }[] = [];

    // 1. Check virtual/actual HQ
    const displayAddresses = [...(supplierProfile.addresses || [])];
    const hasHq = displayAddresses.some(
      (a: any) => a.is_primary || a.address_type?.toLowerCase() === 'headquarters' || a.type?.toLowerCase() === 'primary'
    );
    
    let hqVirtualItem: any = null;
    if (!hasHq && supplierProfile.latitude && supplierProfile.longitude) {
      hqVirtualItem = {
        id: 'hq-virtual',
        name: 'Headquarters',
        type: 'Headquarters',
        details: `${supplierProfile.city || 'Primary Location'}${supplierProfile.country ? `, ${supplierProfile.country}` : ''}`,
        latitude: parseFloat(supplierProfile.latitude),
        longitude: parseFloat(supplierProfile.longitude),
      };
    }

    product.locations.forEach((locId) => {
      // Is it virtual HQ?
      if (locId === 'hq-virtual' && hqVirtualItem) {
        list.push(hqVirtualItem);
        return;
      }
      
      // Is it one of the profile addresses?
      const addr = displayAddresses.find((a: any) => a.id === locId);
      if (addr) {
        list.push({
          id: addr.id,
          name: `${addr.address_type || 'Branch'} - ${addr.city || ''}`,
          type: addr.address_type || 'Branch',
          details: `${addr.address_line_1 || ''}${addr.city ? `, ${addr.city}` : ''}`,
          latitude: addr.latitude ? parseFloat(addr.latitude) : undefined,
          longitude: addr.longitude ? parseFloat(addr.longitude) : undefined,
        });
        return;
      }

      // Is it one of the associated companies?
      if (supplierProfile.associated_companies) {
        const comp = supplierProfile.associated_companies.find((c: any) => c.id === locId);
        if (comp) {
          list.push({
            id: comp.id,
            name: comp.name,
            type: 'Associated Branch Site',
            details: comp.location_name || 'Branch Site Location',
            latitude: comp.latitude ? parseFloat(comp.latitude) : undefined,
            longitude: comp.longitude ? parseFloat(comp.longitude) : undefined,
          });
        }
      }
    });

    return list;
  }, [product, supplierProfile]);

  const supplierLocations = useMemo(() => {
    const list: { id: string; name: string; type: string; details: string; latitude?: number; longitude?: number }[] = [];

    if (!supplierProfile) {
      if (product?.organization) {
        const org = product.organization as any;
        if (org.address || org.city || org.country) {
          list.push({
            id: 'hq-virtual',
            name: 'Headquarters',
            type: 'Headquarters',
            details: [org.address, org.city, org.state, org.country].filter(Boolean).join(', '),
            latitude: org.latitude ? parseFloat(org.latitude) : undefined,
            longitude: org.longitude ? parseFloat(org.longitude) : undefined,
          });
        }
      }
      return list;
    }

    const displayAddresses = [...(supplierProfile.addresses || [])];
    const hasHq = displayAddresses.some(
      (a: any) => a.is_primary || a.address_type?.toLowerCase() === 'headquarters' || a.type?.toLowerCase() === 'primary'
    );
    
    let hqVirtualItem: any = null;
    if (!hasHq && supplierProfile.latitude && supplierProfile.longitude) {
      hqVirtualItem = {
        id: 'hq-virtual',
        name: 'Headquarters',
        type: 'Headquarters',
        details: [supplierProfile.address, supplierProfile.city, supplierProfile.state, supplierProfile.country].filter(Boolean).join(', ') || `${supplierProfile.city || 'Primary Location'}${supplierProfile.country ? `, ${supplierProfile.country}` : ''}`,
        latitude: parseFloat(supplierProfile.latitude),
        longitude: parseFloat(supplierProfile.longitude),
      };
      list.push(hqVirtualItem);
    }

    displayAddresses.forEach((addr: any) => {
      list.push({
        id: addr.id,
        name: `${addr.address_type || 'Branch'} - ${addr.city || ''}`,
        type: addr.address_type || 'Branch',
        details: `${addr.address_line_1 || ''}${addr.address_line_2 ? `, ${addr.address_line_2}` : ''}${addr.city ? `, ${addr.city}` : ''}${addr.state ? `, ${addr.state}` : ''}${addr.pin_code ? ` - ${addr.pin_code}` : ''}${addr.country ? `, ${addr.country}` : ''}`,
        latitude: addr.latitude ? parseFloat(addr.latitude) : undefined,
        longitude: addr.longitude ? parseFloat(addr.longitude) : undefined,
      });
    });

    if (supplierProfile.associated_companies) {
      supplierProfile.associated_companies.forEach((comp: any) => {
        list.push({
          id: comp.id,
          name: comp.name,
          type: 'Associated Branch Site',
          details: comp.location_name || 'Branch Site Location',
          latitude: comp.latitude ? parseFloat(comp.latitude) : undefined,
          longitude: comp.longitude ? parseFloat(comp.longitude) : undefined,
        });
      });
    }

    return list;
  }, [product, supplierProfile]);

  const dynamicTabs = useMemo(() => {
    return [
      { id: 'specs', label: 'Specifications' },
      { id: 'variants', label: 'Variants' },
      { id: 'reviews', label: 'Reviews' },
      { id: 'quote', label: 'Request Quote' },
      { id: 'locations', label: 'Address & Locations' },
    ];
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-muted">
        <PublicHeader />
        <div className="page-shell py-6">
          <div className="grid lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-6">
              <Skeleton variant="card" className="h-96" />
              <Skeleton variant="card" className="h-48" />
            </div>
            <div className="space-y-4"><Skeleton variant="card" className="h-64" /><Skeleton variant="card" className="h-32" /></div>
          </div>
        </div>
        <PublicFooter />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex min-h-screen flex-col bg-surface-muted">
        <PublicHeader />
        <main className="page-shell flex flex-1 items-center justify-center py-12">
          <div className="max-w-md text-center">
            <Package className="mx-auto mb-4 h-12 w-12 text-text-light" />
            <h1 className="mb-2 text-xl font-bold text-text">Product not found</h1>
            <p className="mb-5 text-sm text-text-muted">This product may have been removed or the link may be incorrect.</p>
            <Link href="/search" className="inline-flex items-center gap-2 bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700">
              <ArrowLeft className="h-4 w-4" /> Browse products
            </Link>
          </div>
        </main>
        <PublicFooter />
      </div>
    );
  }

  const shippingMode =
    (product as any).shipping_mode === 'third_party' ? 'third_party' : 'self';
  const shippingFee =
    shippingMode === 'self' ? Number((product as any).shipping_fee || 0) : 0;
  const shippingNotes = String((product as any).shipping_notes || '');
  // Product payments are settled directly with the seller, never by the
  // platform gateway. Only show the online option when the seller publishes
  // their own UPI id or payment link.
  const rawPaymentLink = String((supplierProfile as any)?.payment_link || '').trim();
  const sellerPayment = {
    upi_id: String((supplierProfile as any)?.payment_upi_id || '').trim(),
    link: /^https?:\/\//i.test(rawPaymentLink) ? rawPaymentLink : '',
    notes: String((supplierProfile as any)?.payment_notes || '').trim(),
  };
  const hasSellerPayment = Boolean(sellerPayment.upi_id || sellerPayment.link);
  const buySubtotal =
    resolveBuyUnitPrice() * Math.max(1, Number(buyQuantity) || 1);

  return (
    <div className="min-h-screen bg-surface-muted">
      <Toaster position="top-right" />
      <PublicHeader />

      <div className="page-shell py-6">
        <Link href="/search" className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-primary-600 mb-4">
          <ArrowLeft className="w-4 h-4" /> Back to search
        </Link>

        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            <Card className="p-0 overflow-hidden">
              <div className="aspect-[16/9] bg-surface-muted flex items-center justify-center">
                {product.images && product.images.length > 0 ? (
                  <ProductImage src={product.images[selectedImage]?.url} fallbackSrc={(product.organization as any)?.logo_url} alt={product.name} className="w-full h-full object-contain p-6" />
                ) : (
                  <Package className="w-20 h-20 text-text-light" />
                )}
              </div>
              {product.images && product.images.length > 1 && (
                <div className="flex gap-2 p-4 border-t border-border">
                  {product.images.map((img, i) => (
                    <button key={i} onClick={() => setSelectedImage(i)}
                      className={`w-16 h-16 rounded-lg overflow-hidden border-2 ${i === selectedImage ? 'border-primary-500' : 'border-transparent'} bg-surface-muted`}>
                      <img src={img.url} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <h1 className="text-3xl font-extrabold text-text font-display tracking-tight leading-tight">{product.name}</h1>
                    {product.listing_type === 'service' ? (
                      <span className="border border-slate-300 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                        Service
                      </span>
                    ) : null}
                    {getStatusBadge(product.status || 'active')}
                  </div>
                  <div className="flex items-center gap-2 mt-2 bg-slate-50 border border-slate-200 px-2 py-1 rounded text-xs text-text-muted w-fit font-mono">
                    <span>Listing ID: {product.id}</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(product.id);
                        toast.success('Product ID copied to clipboard');
                      }}
                      className="text-primary-650 hover:text-primary-700 hover:underline font-bold text-[10px] font-sans"
                    >
                      Copy
                    </button>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap mt-2">
                    {product.brand && <Badge variant="info">{product.brand.name}</Badge>}
                    {(product as any).is_premium && (
                      <Badge variant="primary"><Shield className="w-3 h-3 mr-1" /> Premium</Badge>
                    )}
                  </div>
                </div>
                <button onClick={() => navigator.clipboard?.writeText(window.location.href)}
                  className="p-2 text-text-light hover:text-text hover:bg-surface-hover rounded-lg transition-colors" title="Copy link">
                  <Share2 className="w-5 h-5" />
                </button>
              </div>

              {product.description && (
                <p className="text-sm text-text-muted leading-relaxed mb-5 mt-3">{product.description}</p>
              )}

              <Tabs tabs={dynamicTabs} activeTab={activeTab} onChange={setActiveTab} />

              <div className="mt-5">
                {activeTab === 'specs' && (
                  <div className="grid grid-cols-2 gap-4">
                    {[
                      { label: 'Min Order Qty', value: `${product.moq || product.min_order_quantity || 'N/A'} ${product.moq_unit || ''}`.trim() },
                      { label: 'Base Price', value: product.base_price ? formatProductPrice(product.base_price, product.currency) : 'Request quote' },
                      { label: 'Lead Time', value: product.lead_time_days ? `${product.lead_time_days} days` : 'N/A' },
                      { label: 'Origin Country', value: product.origin_country || 'N/A' },
                      { label: 'HS Code', value: (product as any).hs_code || 'N/A' },
                      { label: 'Weight', value: (product as any).weight ? `${(product as any).weight} ${(product as any).weight_unit || 'kg'}` : 'N/A' },
                      { label: 'Category', value: product.category?.name || 'N/A' },
                      {
                        label: 'Shipping',
                        value:
                          shippingMode === 'third_party'
                            ? 'Logistics partner quote'
                            : shippingFee > 0
                              ? formatProductPrice(shippingFee, product.currency || 'INR')
                              : 'Free / self-ship',
                      },
                      {
                        label: 'Fulfilment',
                        value:
                          shippingMode === 'third_party'
                            ? 'Third-party courier'
                            : 'Seller dispatches',
                      },
                    ].map((spec) => (
                      <div key={spec.label} className="flex justify-between p-3 bg-surface-muted rounded-md">
                        <span className="text-sm text-text-muted">{spec.label}</span>
                        <span className="text-sm font-medium text-text">{spec.value}</span>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'locations' && (
                  <div className="grid sm:grid-cols-2 gap-4">
                    {supplierLocations.map((loc: any) => {
                      const isProductStocked = !product.locations || product.locations.includes(loc.id);
                      return (
                        <div key={loc.id} className="p-4 bg-surface-muted rounded-lg border border-border relative flex flex-col justify-between">
                          <div>
                            <div className="flex justify-between items-start gap-4">
                              <span className="text-[9px] font-semibold text-primary-700 bg-primary-50 px-1.5 py-0.2 rounded border border-primary-100 uppercase tracking-wider">
                                {loc.type}
                              </span>
                              {product.locations && (
                                <Badge variant={isProductStocked ? 'success' : 'default'} className="text-[9px] uppercase font-bold rounded-none">
                                  {isProductStocked ? 'In Stock' : 'Not Stocked Here'}
                                </Badge>
                              )}
                            </div>
                            <p className="font-bold text-text text-sm flex items-center gap-1.5 pr-14 mt-2">
                              <MapPin className="w-4 h-4 text-primary-600 shrink-0" />
                              {loc.name}
                            </p>
                            <p className="text-xs text-text-muted mt-2 pl-5.5 leading-relaxed">{loc.details}</p>
                          </div>
                          {loc.latitude && loc.longitude && (
                            <div className="mt-3.5 pt-2.5 border-t border-border-light pl-5.5">
                              <Link
                                href={`/workspace/geo?lat=${loc.latitude}&lng=${loc.longitude}&name=${encodeURIComponent(product.name + ' - ' + loc.name)}`}
                                className="inline-flex items-center gap-1 text-xs text-indigo-650 hover:underline font-bold"
                              >
                                <Globe className="w-3.5 h-3.5 shrink-0" /> Locate on GIS Map
                              </Link>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeTab === 'variants' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {product.variants?.filter(v => v.is_active !== false).map((v) => (
                      <div key={v.id} className="p-4 border border-border rounded-lg flex justify-between items-center">
                        <div>
                          <p className="font-medium text-text">{v.name || 'Variant'}</p>
                          <p className="text-sm text-text-muted">{v.sku || 'No SKU'} · {v.stock_quantity ?? v.stock ?? 0} available</p>
                        </div>
                        <span className="text-sm font-semibold">{v.price ? formatProductPrice(v.price, product.currency) : '-'}</span>
                      </div>
                    ))}
                  </div>
                )}
                {activeTab === 'reviews' && (
                  <p className="text-text-muted text-sm py-8 text-center">No reviews yet for this product.</p>
                )}
                {activeTab === 'quote' && (
                  <div>
                    {(!user || !isProfileComplete()) ? (
                      <div className="py-8 text-center space-y-3">
                        <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
                        <h3 className="text-base font-extrabold text-text font-display">Complete Your Profile First</h3>
                        <p className="text-sm text-text-muted max-w-md mx-auto">
                          To send a quote request, you need to add your <strong>phone number</strong> (with country code) and at least one <strong>delivery location</strong> to your profile.
                        </p>
                        <Button
                          onClick={() => router.push('/workspace/account?tab=profile')}
                          className="mt-2"
                          leftIcon={<MapPin className="w-4 h-4" />}
                        >
                          Go to Profile Settings
                        </Button>
                      </div>
                    ) : (
                  <form onSubmit={async (e) => {
                    e.preventDefault(); setQuoteSending(true);
                    const formElement = e.currentTarget;
                    const fd = new FormData(formElement);
                    const quantityVal = fd.get('quantity') ? Number(fd.get('quantity')) : undefined;
                    const messageVal = fd.get('message') as string;
                    try {
                      await submitInquiry({
                        supplier_org_id: product.organization_id || product.organization?.id,
                        subject: `Quote Request for ${product.name}`,
                        message: messageVal,
                        product_name: product.name,
                        quantity: quantityVal,
                        unit: product.moq_unit || 'units'
                      });
                      toast.success('Quote request sent!');
                      formElement.reset();
                    }
                    catch (error) { toast.error(apiErrorMessage(error, 'Failed to send the quote request')); } finally { setQuoteSending(false); }
                  }} className="space-y-4 py-4 max-w-lg mx-auto">
                    <Input label="Quantity Required" name="quantity" type="number" min={product.moq || product.min_order_quantity || 1} required placeholder="e.g., 1000" />
                    <Textarea label="Your Requirements" name="message" placeholder="Describe what you need..." showCount maxLength={1000} />
                    <Button type="submit" className="w-full" isLoading={quoteSending}>Send Quote Request</Button>
                  </form>
                    )}
                  </div>
                )}
              </div>
            </Card>
          </div>

          <div className="space-y-3">
            {org ? (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Building2 className="w-5 h-5 text-primary-600" />
                    Supplier Profile
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  {/* Supplier identity header */}
                  <div className="flex items-start gap-3">
                    <Avatar
                      src={getFullImageUrl(supplierProfile?.logo_url || org?.logo_url) || undefined}
                      initials={org.name?.[0] || 'S'}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-text truncate text-sm">{displayEntityName(org.name, 'Company')}</h4>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <EntityKindBadge kind="company" />
                        {getStatusBadge(org.verification_status || 'unverified')}
                        <span className="text-[10px] text-text-muted capitalize bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
                          {org.type || 'Supplier'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Company Description */}
                  {org.description && (
                    <p className="text-xs text-text-muted leading-relaxed line-clamp-3 italic pt-1 border-t border-slate-100">
                      &ldquo;{org.description}&rdquo;
                    </p>
                  )}

                  {/* Public details list */}
                  <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                    {/* Location */}
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-medium text-text-muted">Location</p>
                        <p className="text-text mt-0.5">
                          {[
                            org.address,
                            org.city,
                            org.state,
                            org.country || product.origin_country
                          ].filter(Boolean).join(', ') || 'Location details not filled'}
                        </p>
                      </div>
                    </div>

                    {/* Website */}
                    {org.website && (
                      <div className="flex items-start gap-2">
                        <Globe className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-medium text-text-muted">Website</p>
                          <a href={org.website.startsWith('http') ? org.website : `https://${org.website}`}
                            target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:text-primary-700 hover:underline mt-0.5 block break-all">
                            {org.website}
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Contact Email */}
                    {org.email && (
                      <div className="flex items-start gap-2">
                        <Mail className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-medium text-text-muted">Email</p>
                          <a href={`mailto:${org.email}`} className="text-primary-600 hover:text-primary-700 hover:underline mt-0.5 block break-all">
                            {org.email}
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Contact Phone */}
                    {org.phone && (
                      <div className="flex items-start gap-2">
                        <Phone className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-medium text-text-muted">Phone</p>
                          <p className="text-text mt-0.5">{org.phone}</p>
                        </div>
                      </div>
                    )}

                    {/* Branch locations count indicator */}
                    {resolvedLocations.length > 0 && (
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-medium text-text-muted">Available At</p>
                          <button
                            onClick={() => setActiveTab('locations')}
                            className="text-primary-600 hover:text-primary-700 hover:underline text-xs font-bold text-left mt-0.5"
                          >
                            {resolvedLocations.length} branch location{resolvedLocations.length > 1 ? 's' : ''} (Click to view)
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Registration / Tax ID */}
                    {(org.registration_number || org.tax_id) && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {org.registration_number && (
                          <div>
                            <p className="font-medium text-text-muted">Reg No.</p>
                            <p className="text-text mt-0.5 font-mono text-[10px]">{org.registration_number}</p>
                          </div>
                        )}
                        {org.tax_id && (
                          <div>
                            <p className="font-medium text-text-muted">Tax ID / GSTIN</p>
                            <p className="text-text mt-0.5 font-mono text-[10px]">{org.tax_id}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Trust Score & MOQ summary */}
                  <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-[11px]">
                    <div className="bg-slate-50 p-2 rounded border border-slate-200">
                      <span className="text-text-muted block font-medium">Min Order Qty</span>
                      <span className="font-semibold text-text mt-0.5 block">
                        {product.moq || product.min_order_quantity || 'N/A'} {product.moq_unit || ''}
                      </span>
                    </div>
                    <div className="bg-slate-50 p-2 rounded border border-slate-200">
                      <span className="text-text-muted block font-medium">Trust Score</span>
                      <span className="font-semibold text-text mt-0.5 flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 text-warning-500 fill-current shrink-0" />
                        {org?.trust_score != null
                          ? formatDecimal(org.trust_score)
                          : formatDecimal((product as any).supplier_trust_score)}
                      </span>
                    </div>
                  </div>

                  {/* Link to complete profile */}
                  <div className="pt-2">
                    <Button variant="outline" size="sm" className="w-full" onClick={handleViewCompanyProfile}>
                      View Complete Company Profile
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-primary-600" />
                    Supplier Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between py-2 border-b border-border">
                    <span className="text-text-muted">Min Order Qty</span>
                    <span className="font-medium text-text">{product.moq || product.min_order_quantity || 'N/A'} {product.moq_unit || ''}</span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-border">
                    <span className="text-text-muted">Lead Time</span>
                    <span className="font-medium text-text">{product.lead_time_days ? `${product.lead_time_days} days` : 'N/A'}</span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-border">
                    <span className="text-text-muted">Origin</span>
                    <span className="font-medium text-text">{product.origin_country || 'N/A'}</span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-text-muted">Trust Score</span>
                    <span className="flex items-center gap-1 font-medium text-text">
                      <Star className="w-4 h-4 text-warning-500 fill-current" />
                      {formatDecimal((product as any).supplier_trust_score)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="space-y-3">
              {canBuyProduct && product.listing_type !== 'service' && (
                <Button
                  className="w-full bg-slate-900 text-white hover:bg-slate-800"
                  size="lg"
                  onClick={openBuyModal}
                  leftIcon={<ShoppingBag className="w-4 h-4" />}
                >
                  Buy Now
                </Button>
              )}

              {!isOwnListing && (
                <>
                {connectionLoading ? (
                    <Button
                      className="w-full"
                      variant="secondary"
                      size="lg"
                      disabled
                      leftIcon={<Hourglass className="w-4 h-4 text-slate-500" />}
                    >
                      Checking connection…
                    </Button>
                  ) : connectionStatus === 'accepted' ? (
                    <Button
                      className="w-full bg-emerald-600 text-white hover:bg-emerald-700 cursor-default"
                      size="lg"
                      disabled
                      leftIcon={<Shield className="w-4 h-4" />}
                    >
                      Product Connected
                    </Button>
                  ) : connectionStatus === 'pending' ? (
                    <Button
                      className="w-full"
                      variant="secondary"
                      size="lg"
                      disabled
                      leftIcon={<Hourglass className="w-4 h-4 text-slate-500" />}
                    >
                      Seller Approval Pending
                    </Button>
                  ) : (
                    <Button
                      className="w-full"
                      size="lg"
                      onClick={handleConnect}
                      isLoading={connectionActionLoading}
                      leftIcon={<Send className="w-4 h-4" />}
                    >
                      Connect to Product
                    </Button>
                  )}
                  {!connectionLoading && connectionStatus === 'pending' && (
                    <div className="space-y-1.5">
                      <p className="text-center text-xs text-slate-500">
                        Waiting for the seller to approve this product connection.
                      </p>
                      {connectionId && (
                        <button
                          type="button"
                          onClick={() => void handleWithdrawConnect()}
                          disabled={connectionActionLoading}
                          className="mx-auto block text-xs font-semibold text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {connectionActionLoading ? 'Withdrawing…' : 'Withdraw request'}
                        </button>
                      )}
                    </div>
                  )}

              {connectionStatus === 'accepted' && (
                <Link href="/workspace/connections?tab=products" className="block">
                  <Button className="w-full" variant="outline" size="lg" leftIcon={<Package className="w-4 h-4" />}>
                    Open in Product Ecosystem
                  </Button>
                </Link>
              )}

              <Button className="w-full" variant="outline" size="lg" onClick={handleRequestQuote}
                leftIcon={<Package className="w-4 h-4" />}>Request Quote</Button>
                </>
              )}

              {isOwnListing && (
                <p className="border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-center text-xs font-semibold text-slate-600">
                  This is your own listing. Manage it from your catalog.
                </p>
              )}
              {!isOwnListing && (
                <Button
                  className="w-full border-slate-300 text-slate-800 hover:bg-slate-50"
                  variant="outline"
                  size="lg"
                  onClick={handleSourcingRequest}
                  leftIcon={<Send className="w-4 h-4" />}
                >
                  Request sourcing
                </Button>
              )}
              <Button className="w-full" variant="ghost" size="sm" onClick={() => void toggleFav()}
                disabled={!favorites.ready || favorites.saving}
                leftIcon={<Heart className={`w-4 h-4 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />}>
                {isFav ? 'Saved to Favorites' : 'Save to Favorites'}
              </Button>
              {favorites.status === 'error' && <button type="button" className="text-xs text-red-700 underline" onClick={() => void favorites.retry()}>Retry loading favorites</button>}
              {isFav && favorites.signedIn && <Link href="/workspace/favorites" className="block text-center text-xs font-semibold text-blue-700 hover:underline">View Favorite Products</Link>}
            </div>

            {product.organization?.verification_status === 'verified' && (
              <Card className="bg-primary-50 border-primary-200">
                <div className="flex items-start gap-3">
                  <Shield className="w-5 h-5 text-primary-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-primary-800 text-sm">Verified Supplier</p>
                    <p className="text-xs text-primary-600 mt-1">This supplier&apos;s profile has been verified by our team.</p>
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>

      <Modal
        isOpen={buyOpen}
        onClose={() => setBuyOpen(false)}
        title={`Buy ${product.name}`}
      >
        <form onSubmit={submitBuy} className="space-y-3">
          {buyConflict && <div role="alert" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p>This request was already used. Check your purchases before starting a separate order.</p>
            <div className="mt-2 flex gap-3">
              <Link href="/workspace/purchases" className="underline">View purchases</Link>
              <button type="button" className="underline" onClick={() => {
                const key = `marketplace-order:${user?.id}:${product.id}`;
                delete pendingOrderIds.current[key];
                try { sessionStorage.removeItem(key); } catch {}
                setBuyConflict(false);
              }}>Start a separate order</button>
            </div>
          </div>}
          {(product.has_variants || !!product.variants?.length) && <label className="block text-sm">Variant
            <select required value={buyVariantId} onChange={event => setBuyVariantId(event.target.value)}
              className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2">
              <option value="">Select a variant</option>
              {(product.variants || []).filter(v => v.is_active !== false).map(v =>
                <option key={v.id} value={v.id} disabled={Number(v.stock_quantity ?? v.stock ?? 0) < Math.max(1, Number(product.moq || 1))}>
                  {v.name} · {formatProductPrice(Number(v.price || 0), product.currency)} · {v.stock_quantity ?? v.stock ?? 0} available
                </option>)}
            </select>
          </label>}
          <div className="grid grid-cols-2 gap-3">
            <Input
              label={`Quantity (min ${Math.max(1, Number(product.moq || 1))})`}
              name="quantity"
              type="number"
              min={Math.max(1, Number(product.moq || 1))}
              required
              value={buyQuantity}
              onChange={(event) => setBuyQuantity(event.target.value)}
            />
            <div>
              <label className="mb-1 block text-xs font-medium text-text">
                Payment
              </label>
              <select
                value={buyMethod}
                onChange={(event) =>
                  setBuyMethod(event.target.value === 'online' ? 'online' : 'cod')
                }
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-text outline-none focus:border-primary-500"
              >
                <option value="cod">Cash on delivery</option>
                {hasSellerPayment && (
                  <option value="online">Pay the seller directly</option>
                )}
              </select>
            </div>
          </div>

          {buyMethod === 'online' && (
            <div className="space-y-1 border border-border bg-surface-muted px-3 py-2 text-xs leading-relaxed text-text-muted">
              <p className="font-medium text-text">
                Pay {String((product.organization as any)?.name || 'the seller')} directly
              </p>
              {sellerPayment.upi_id && (
                <p>
                  UPI ID:{' '}
                  <span className="font-mono font-medium text-text">
                    {sellerPayment.upi_id}
                  </span>
                </p>
              )}
              {sellerPayment.link && (
                <p>
                  Payment link:{' '}
                  <a
                    href={sellerPayment.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-primary-600 underline"
                  >
                    Open payment link
                  </a>
                </p>
              )}
              {sellerPayment.notes && <p>{sellerPayment.notes}</p>}
              <p>
                Place the order first, then pay with these details. The seller
                marks the order paid after receiving the amount.
              </p>
            </div>
          )}

          <Input
            label="Delivery name"
            required
            value={buyShipping.name}
            onChange={(event) =>
              setBuyShipping((current) => ({
                ...current,
                name: event.target.value,
              }))
            }
          />
          <Input
            label="Phone"
            type="tel"
            required
            value={buyShipping.phone}
            onChange={(event) =>
              setBuyShipping((current) => ({
                ...current,
                phone: event.target.value,
              }))
            }
          />
          <Input
            label="Address"
            required
            value={buyShipping.address_line_1}
            onChange={(event) =>
              setBuyShipping((current) => ({
                ...current,
                address_line_1: event.target.value,
              }))
            }
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="City"
              required
              value={buyShipping.city}
              onChange={(event) =>
                setBuyShipping((current) => ({
                  ...current,
                  city: event.target.value,
                }))
              }
            />
            <Input
              label="State"
              value={buyShipping.state}
              onChange={(event) =>
                setBuyShipping((current) => ({
                  ...current,
                  state: event.target.value,
                }))
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-text">
                Country
              </label>
              <select
                required
                value={buyShipping.country}
                onChange={(event) =>
                  setBuyShipping((current) => ({
                    ...current,
                    country: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-border bg-white px-3.5 py-3 text-base outline-none hover:border-border-dark focus:border-primary-400 focus-visible:outline-2 focus-visible:outline-primary-500"
              >
                <option value="">Select country</option>
                {COUNTRY_NAME_OPTIONS.map((country) => (
                  <option key={`checkout-country-${country.value}`} value={country.value}>
                    {country.label}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="PIN code"
              value={buyShipping.pin_code}
              onChange={(event) =>
                setBuyShipping((current) => ({
                  ...current,
                  pin_code: event.target.value,
                }))
              }
            />
          </div>

          <Textarea
            label="Delivery notes (optional)"
            value={buyNotes}
            onChange={(event) => setBuyNotes(event.target.value)}
            placeholder="Landmark, preferred delivery window, GST details..."
            maxLength={500}
          />

          <div className="space-y-1 border-t border-border pt-3 text-sm">
            <div className="flex items-center justify-between text-text-muted">
              <span>Unit price</span>
              <span>
                {formatProductPrice(
                  resolveBuyUnitPrice(),
                  product.currency || 'INR',
                )}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-text-muted">
              <span>Shipping</span>
              <span>
                {shippingMode === 'third_party'
                  ? 'Quoted by logistics partner'
                  : shippingFee > 0
                    ? formatProductPrice(shippingFee, product.currency || 'INR')
                    : 'Free'}
              </span>
            </div>
            {shippingMode === 'third_party' && (
              <p className="mt-1.5 border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] leading-relaxed text-amber-800">
                After you order, the seller asks a shipping company to collect
                it. The courier quotes freight by distance; you pay the final
                total once the quote is accepted.
              </p>
            )}
            {shippingNotes && (
              <p className="mt-1.5 text-[11px] leading-relaxed text-text-muted">
                {shippingNotes}
              </p>
            )}
            <div className="flex items-center justify-between font-bold text-text">
              <span>
                {shippingMode === 'third_party'
                  ? 'Payable after shipping quote'
                  : 'Order total'}
              </span>
              <span>
                {formatProductPrice(
                  shippingMode === 'third_party'
                    ? buySubtotal
                    : buySubtotal + shippingFee,
                  product.currency || 'INR',
                )}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setBuyOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={buySending}
              leftIcon={<ShoppingBag className="w-4 h-4" />}
            >
              {shippingMode === 'third_party' || buyMethod === 'online'
                ? 'Place order'
                : 'Place order (pay on delivery)'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={quoteOpen} onClose={() => setQuoteOpen(false)} title={`Request Quote - ${product.name}`}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!isProfileComplete()) { setQuoteOpen(false); setProfileGateOpen(true); return; }
          setQuoteSending(true);
          const formElement = e.currentTarget;
          const fd = new FormData(formElement);
          const quantityVal = fd.get('quantity') ? Number(fd.get('quantity')) : undefined;
          const deliveryLocationVal = fd.get('delivery_location') as string;
          const messageVal = fd.get('message') as string;

          let formattedMessage = messageVal || '';
          if (deliveryLocationVal) {
            formattedMessage += `\nDelivery Location: ${deliveryLocationVal}`;
          }

          try {
            await submitInquiry({
              supplier_org_id: product.organization_id || product.organization?.id,
              subject: `Quote Request for ${product.name}`,
              message: formattedMessage,
              product_name: product.name,
              quantity: quantityVal,
              unit: product.moq_unit || 'units'
            });
            toast.success('Quote request sent! Suppliers will respond shortly.');
            setQuoteOpen(false);
            formElement.reset();
          }
          catch (error) { toast.error(apiErrorMessage(error, 'Failed to send the quote request')); } finally { setQuoteSending(false); }
        }} className="space-y-4">
          <Input label="Quantity Needed" name="quantity" type="number" required min={1} placeholder="e.g., 500" />
          <Input label="Delivery Location" name="delivery_location" placeholder="City, Country" />
          <Textarea label="Additional Requirements" name="message" placeholder="Specifications, quality requirements, timeline..." showCount maxLength={2000} />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setQuoteOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={quoteSending}>Submit Quote Request</Button>
          </div>
        </form>
      </Modal>

      {/* Profile Incomplete Gate Modal */}
      <Modal isOpen={profileGateOpen} onClose={() => setProfileGateOpen(false)} title="Profile Incomplete">
        <div className="text-center py-4 space-y-4">
          <div className="mx-auto w-16 h-16 rounded-full bg-amber-50 border-2 border-amber-200 flex items-center justify-center">
            <UserCircle className="w-9 h-9 text-amber-500" />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-extrabold text-text font-display tracking-tight">Complete Your Profile Details</h3>
            <p className="text-sm text-text-muted leading-relaxed max-w-sm mx-auto">
              Before sending a quote request, please complete your profile by adding your <strong>phone number</strong> with country code and at least one <strong>delivery location</strong>.
            </p>
            <p className="text-xs text-text-light">
              Once your profile is complete, come back here and submit your request.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-2">
            <Button
              className="w-full"
              size="lg"
              onClick={() => {
                setProfileGateOpen(false);
                router.push('/workspace/account?tab=profile');
              }}
              leftIcon={<MapPin className="w-4 h-4" />}
            >
              Enter Profile Settings
            </Button>
            <button
              type="button"
              onClick={() => setProfileGateOpen(false)}
              className="text-xs text-text-muted hover:text-text transition-colors py-1"
            >
              Cancel
            </button>
          </div>
        </div>
        </Modal>

        <CompanyProfileRequiredModal
          isOpen={companyProfileGateOpen}
          onClose={() => setCompanyProfileGateOpen(false)}
        />

        <SourcingRequestModal
          isOpen={sourcingOpen}
          onClose={() => setSourcingOpen(false)}
          onCreated={() => {
            // The request now lives in the Product Ecosystem on both sides.
            setSourcingOpen(false);
          }}
          myOrgId={user?.organization_id || null}
          connectedOrgs={[]}
          initialProduct={
            product
              ? ({
                  id: product.id,
                  name: product.name,
                  sku: (product as any).sku || null,
                  currency: product.currency || null,
                  base_price: product.base_price || null,
                  moq: (product as any).moq || null,
                  moq_unit: (product as any).moq_unit || null,
                  organization_id: (product.organization_id ||
                    (product.organization as any)?.id ||
                    null) as string | null,
                  organization: product.organization
                    ? {
                        id: String((product.organization as any).id),
                        name: String((product.organization as any).name || ''),
                        logo_url:
                          ((product.organization as any).logo_url as string) || null,
                      }
                    : null,
                  images: (product.images || []).map((image: any) => ({ url: image?.url || null })),
                } as any)
              : null
          }
          initialSupplier={
            product?.organization
              ? ({
                  id: String((product.organization as any).id),
                  name: String((product.organization as any).name || 'Product seller'),
                  type: String((product.organization as any).type || 'Company'),
                  verification_status:
                    ((product.organization as any).verification_status as string) || undefined,
                  logo_url:
                    ((product.organization as any).logo_url as string) || undefined,
                } as any)
              : null
          }
          initialMode="seller"
        />

        <PublicFooter />
      </div>
  );
}
