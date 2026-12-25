'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Landmark,
  Package,
  Search,
  Send,
  Store,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiPost } from '@/lib/api';
import { submitInquiry } from '@/lib/submit-inquiry';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { getFullImageUrl } from '@/lib/utils';
import { COUNTRY_NAME_OPTIONS } from '@/lib/country-codes';

export interface SourcingProductOption {
  id: string;
  name: string;
  sku?: string | null;
  description?: string | null;
  currency?: string | null;
  base_price?: number | string | null;
  moq?: number | null;
  moq_unit?: string | null;
  organization_id?: string | null;
  organization?: { id: string; name?: string; logo_url?: string | null } | null;
  category?: { name?: string } | null;
  images?: Array<{ url?: string | null }> | null;
}

export interface SourcingOrgOption {
  id: string;
  name: string;
  type?: string;
  city?: string;
  country?: string;
  verification_status?: string;
  logo_url?: string;
  description?: string;
}

interface SourcingRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
  myOrgId: string | null;
  connectedOrgs: SourcingOrgOption[];
  initialProduct?: SourcingProductOption | null;
  initialSupplier?: SourcingOrgOption | null;
  initialMode?: 'seller' | 'network' | 'third_party' | 'open';
}

type RouteMode = 'seller' | 'network' | 'third_party' | 'open';

const unitOptions = ['units', 'pcs', 'kg', 'tons', 'liters', 'meters', 'boxes', 'sets', 'rolls'];
const incotermOptions = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'DAP', 'DDP'];
const paymentTermOptions = ['Advance', '50% Advance / 50% Before Dispatch', 'Net 7', 'Net 15', 'Net 30', 'LC at Sight', 'Against Proforma Invoice'];
const freightModeOptions = ['Road', 'Rail', 'Air', 'Sea', 'Courier', 'Buyer Pickup', 'Supplier Managed'];

const formatMoney = (currency: string, value: number) => {
  if (!Number.isFinite(value) || value <= 0) return `${currency} 0`;
  return `${currency} ${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const productImage = (product?: SourcingProductOption | null) => {
  const url = product?.images?.find((image) => image.url)?.url || product?.images?.[0]?.url;
  return getFullImageUrl(url);
};

const formatAddress = (address: any) =>
  [
    address?.address_line_1,
    address?.address_line_2,
    address?.city,
    address?.state,
    address?.pin_code,
    address?.country,
  ]
    .filter(Boolean)
    .join(', ');

const routeLabels: Record<RouteMode, string> = {
  seller: 'Product seller',
  network: 'My network',
  third_party: 'Registry supplier',
  open: 'Open supplier pool',
};

export function SourcingRequestModal({
  isOpen,
  onClose,
  onCreated,
  myOrgId,
  connectedOrgs,
  initialProduct = null,
  initialSupplier = null,
  initialMode = 'seller',
}: SourcingRequestModalProps) {
  const [mode, setMode] = useState<RouteMode>(initialMode);
  const [product, setProduct] = useState<SourcingProductOption | null>(initialProduct);
  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState<SourcingProductOption[]>([]);
  const [productSearching, setProductSearching] = useState(false);
  const [showProductPicker, setShowProductPicker] = useState(false);

  const [networkOrgId, setNetworkOrgId] = useState(initialSupplier?.id || '');
  const [registryQuery, setRegistryQuery] = useState(initialSupplier && initialMode === 'third_party' ? initialSupplier.name : '');
  const [registryResults, setRegistryResults] = useState<SourcingOrgOption[]>([]);
  const [registrySearching, setRegistrySearching] = useState(false);
  const [supplierOrg, setSupplierOrg] = useState<SourcingOrgOption | null>(
    initialMode === 'third_party' ? initialSupplier : null,
  );

  const [subject, setSubject] = useState('');
  const [productName, setProductName] = useState(initialProduct?.name || '');
  const [quantity, setQuantity] = useState<number>(initialProduct?.moq || 100);
  const [unit, setUnit] = useState(initialProduct?.moq_unit || 'units');
  const [currency, setCurrency] = useState(initialProduct?.currency || 'INR');
  const [referenceNote, setReferenceNote] = useState('');
  const [needByDate, setNeedByDate] = useState('');
  const [incoterm, setIncoterm] = useState('DAP');
  const [freightMode, setFreightMode] = useState('Road');
  const [paymentTerms, setPaymentTerms] = useState('Net 30');
  const [message, setMessage] = useState('');
  const [compliance, setCompliance] = useState('GST invoice, test certificate / COA, e-way bill where applicable');
  const [packaging, setPackaging] = useState('Standard export-safe packaging; supplier to mention packing type and dimensions');
  const [inspection, setInspection] = useState('Pre-dispatch inspection with photos and batch/lot traceability');
  const [attachmentsLink, setAttachmentsLink] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [profile, setProfile] = useState<any>(null);
  const [deliveryAddressId, setDeliveryAddressId] = useState('');
  const [deliveryOther, setDeliveryOther] = useState({
    address_line_1: '',
    address_line_2: '',
    city: '',
    state: '',
    pin_code: '',
    country: 'India',
  });
  const [sending, setSending] = useState(false);

  const productSearchSeq = useRef(0);
  const registrySearchSeq = useRef(0);

  const addresses: any[] = Array.isArray(profile?.addresses) ? profile.addresses : [];
  const deliveryOptions = useMemo(
    () =>
      addresses.map((address) => ({
        id: address.id,
        label: `${address.is_primary ? 'Primary / HQ' : address.address_type || 'Branch'} — ${address.city || address.country || 'Location'}`,
        details: formatAddress(address),
        raw: address,
      })),
    [addresses],
  );

  const reset = () => {
    setMode(initialMode);
    setProduct(initialProduct);
    setProductQuery('');
    setProductResults([]);
    setShowProductPicker(!initialProduct);
    setNetworkOrgId(initialSupplier?.id || '');
    setSupplierOrg(initialMode === 'third_party' ? initialSupplier : null);
    setRegistryQuery(initialSupplier && initialMode === 'third_party' ? initialSupplier.name : '');
    setRegistryResults([]);
    setSubject(initialProduct ? `Sourcing request — ${initialProduct.name}` : '');
    setProductName(initialProduct?.name || '');
    setQuantity(initialProduct?.moq || 100);
    setUnit(initialProduct?.moq_unit || 'units');
    setCurrency(initialProduct?.currency || 'INR');
    setReferenceNote('');
    setNeedByDate('');
    setIncoterm('DAP');
    setFreightMode('Road');
    setPaymentTerms('Net 30');
    setMessage('');
    setCompliance('GST invoice, test certificate / COA, e-way bill where applicable');
    setPackaging('Standard export-safe packaging; supplier to mention packing type and dimensions');
    setInspection('Pre-dispatch inspection with photos and batch/lot traceability');
    setAttachmentsLink('');
    setAdvancedOpen(false);
    setDeliveryAddressId('');
    setDeliveryOther({ address_line_1: '', address_line_2: '', city: '', state: '', pin_code: '', country: 'India' });
    setSending(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    reset();
    let cancelled = false;
    apiGet<any>('/me/profile')
      .then((data) => {
        if (cancelled) return;
        setProfile(data || null);
        const primary = Array.isArray(data?.addresses)
          ? data.addresses.find((address: any) => address.is_primary) || data.addresses[0]
          : null;
        if (primary?.id) setDeliveryAddressId(primary.id);
      })
      .catch(() => {
        if (!cancelled) setProfile(null);
      });
    return () => {
      cancelled = true;
    };
    // Reset only when the dialog opens, not on every render of the parents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Keep the requirement name and subject in step with a picked listing.
  useEffect(() => {
    if (!product) return;
    setProductName(product.name);
    setCurrency(product.currency || 'INR');
    if (product.moq) setQuantity(Number(product.moq));
    if (product.moq_unit) setUnit(product.moq_unit);
    setSubject((current) =>
      current && !current.startsWith('Sourcing request') ? current : `Sourcing request — ${product.name}`,
    );
  }, [product]);

  useEffect(() => {
    if (!isOpen || !showProductPicker) return;
    const query = productQuery.trim();
    if (query.length === 1) return;
    const seq = ++productSearchSeq.current;
    const timer = setTimeout(async () => {
      setProductSearching(true);
      try {
        const data = await apiGet<{ products: SourcingProductOption[] }>('/public/catalog/products', {
          q: query || undefined,
          limit: 12,
        });
        if (seq !== productSearchSeq.current) return;
        setProductResults(
          (data.products || []).filter(
            (item) => !myOrgId || item.organization_id !== myOrgId,
          ),
        );
      } catch {
        if (seq === productSearchSeq.current) setProductResults([]);
      } finally {
        if (seq === productSearchSeq.current) setProductSearching(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [productQuery, showProductPicker, isOpen, myOrgId]);

  useEffect(() => {
    if (!isOpen || mode !== 'third_party') return;
    const query = registryQuery.trim();
    if (query.length < 2) {
      setRegistryResults([]);
      return;
    }
    const seq = ++registrySearchSeq.current;
    const timer = setTimeout(async () => {
      setRegistrySearching(true);
      try {
        const data = await apiGet<{ organizations: SourcingOrgOption[] }>('/public/organizations/directory', {
          q: query,
          limit: 10,
        });
        if (seq !== registrySearchSeq.current) return;
        setRegistryResults(
          (data.organizations || []).filter(
            (org) => org.id !== myOrgId && String(org.type || '').toLowerCase() !== 'personal',
          ),
        );
      } catch {
        if (seq === registrySearchSeq.current) setRegistryResults([]);
      } finally {
        if (seq === registrySearchSeq.current) setRegistrySearching(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [registryQuery, mode, isOpen, myOrgId]);

  const sellerOrg = product?.organization
    ? {
        id: product.organization.id,
        name: product.organization.name || 'Product seller',
        type: 'Seller',
        verification_status: 'verified',
      }
    : mode === 'seller' && initialSupplier
      ? initialSupplier
      : null;

  const networkOrg = connectedOrgs.find((org) => org.id === networkOrgId) || null;

  const resolvedSupplier =
    mode === 'seller' ? sellerOrg : mode === 'network' ? networkOrg : mode === 'third_party' ? supplierOrg : null;

  const deliverySummary =
    deliveryAddressId && deliveryOptions.find((option) => option.id === deliveryAddressId)
      ? deliveryOptions.find((option) => option.id === deliveryAddressId)!.details
      : formatAddress(deliveryOther);

  const routeReady =
    mode === 'open'
      ? true
      : mode === 'seller'
        ? Boolean(sellerOrg)
        : mode === 'network'
          ? Boolean(networkOrg)
          : Boolean(supplierOrg);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!productName.trim()) {
      toast.error('Enter the product or material requirement');
      return;
    }
    if (!message.trim()) {
      toast.error('Add the requirement details the supplier should quote');
      return;
    }
    if (!routeReady) {
      toast.error('Select a supplier, or route this request to the open pool');
      return;
    }
    if (!deliverySummary) {
      toast.error('Add the delivery location for this request');
      return;
    }

    const supplierId = resolvedSupplier?.id || null;
    const listedPrice = Number(product?.base_price || 0);
    const imageUrl = productImage(product);
    const metadata = {
      request_type: 'b2b_sourcing_request',
      route_mode: mode,
      supplier_product_id: product?.id || null,
      product_id: product?.id || null,
      supplier_product: product || null,
      product_price: listedPrice || null,
      product_currency: product?.currency || currency,
      product_image: imageUrl || null,
      buyer_reference_note: referenceNote || null,
      currency,
      catalog_unit_price: listedPrice || null,
      catalog_reference_subtotal: listedPrice ? listedPrice * (Number(quantity) || 0) : null,
      freight_mode: freightMode,
      incoterm,
      payment_terms: paymentTerms,
      required_delivery_date: needByDate || null,
      delivery_mode: deliveryAddressId ? 'profile' : 'other',
      delivery_location_id: deliveryAddressId || null,
      delivery_location: deliveryAddressId
        ? deliveryOptions.find((option) => option.id === deliveryAddressId)?.raw || null
        : deliveryOther,
      compliance_documents: compliance,
      packaging_requirements: packaging,
      inspection_requirements: inspection,
      reference_documents_url: attachmentsLink || null,
      open_to_pool: mode === 'open',
    };

    setSending(true);
    try {
      await submitInquiry({
        supplier_org_id: supplierId,
        subject: subject.trim() || `Sourcing request — ${productName.trim()}`,
        product_name: productName.trim(),
        quantity,
        unit,
        message: [
          'PRODUCT SOURCING REQUEST',
          `Requirement: ${productName.trim()}`,
          product ? `Marketplace listing: ${product.name}${product.sku ? ` (SKU ${product.sku})` : ''}` : '',
          referenceNote ? `Buyer reference: ${referenceNote}` : '',
          `Quantity: ${quantity} ${unit}`,
          `Supplier routing: ${routeLabels[mode]}${resolvedSupplier ? ` — ${resolvedSupplier.name}` : ''}`,
          `Delivery: ${deliverySummary}`,
          '',
          message.trim(),
        ]
          .filter((line) => line !== '')
          .join('\n'),
        metadata,
      });
      toast.success(
        supplierId
          ? `Sourcing request sent to ${resolvedSupplier?.name}`
          : 'Sourcing request published to verified suppliers',
      );
      onCreated();
      onClose();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || 'Failed to submit the sourcing request',
      );
    } finally {
      setSending(false);
    }
  };

  const routeOptions: Array<{
    id: RouteMode;
    title: string;
    description: string;
    icon: React.ElementType;
    disabled?: boolean;
  }> = [
    {
      id: 'seller',
      title: 'Product seller',
      description: product?.organization?.name
        ? `Send directly to ${product.organization.name}`
        : 'Attach a marketplace listing first',
      icon: Store,
      disabled: !sellerOrg,
    },
    {
      id: 'network',
      title: 'My network',
      description: connectedOrgs.length
        ? 'Pick a connected company'
        : 'No connected companies yet',
      icon: Users,
      disabled: connectedOrgs.length === 0,
    },
    {
      id: 'third_party',
      title: 'Find a supplier',
      description: 'Search the registry for any supplier',
      icon: Search,
    },
    {
      id: 'open',
      title: 'Open supplier pool',
      description: 'Let a verified supplier claim this request',
      icon: BadgeCheck,
    },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="New sourcing request"
      size="xl"
      className="!my-2 !max-w-[1120px] !rounded-none !p-0 sm:!my-6"
      headerClassName="px-5 pb-4 pt-5 sm:px-6"
    >
      <form onSubmit={submit} className="flex max-h-[calc(100dvh-11rem)] min-h-0 flex-col bg-white sm:max-h-[88vh]">
        {/* Summary strip */}
        <div className="grid shrink-0 gap-px border-b border-slate-200 bg-slate-200 sm:grid-cols-3">
          <div className="bg-slate-50 px-5 py-4">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-slate-400">01 · Requirement</p>
            <p className="mt-1 truncate text-xs font-bold text-slate-900">{productName || 'Product or material'}</p>
          </div>
          <div className="bg-slate-50 px-5 py-4">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-slate-400">02 · Supplier</p>
            <p className="mt-1 truncate text-xs font-bold text-slate-900">
              {resolvedSupplier ? resolvedSupplier.name : 'Open to verified suppliers'}
            </p>
          </div>
          <div className="bg-slate-50 px-5 py-4">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-slate-400">03 · Delivery</p>
            <p className="mt-1 truncate text-xs font-bold text-slate-900">{deliverySummary || 'Location pending'}</p>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[1fr_340px]">
            <div className="space-y-4">
              {/* Product */}
              <section className="border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
                  <h4 className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                    <Package className="h-3.5 w-3.5 text-slate-500" /> Product or material
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowProductPicker((value) => !value)}
                    className="text-[10px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-900"
                  >
                    {product ? 'Change listing' : showProductPicker ? 'Hide catalog' : 'Attach listing'}
                  </button>
                </div>
                <div className="space-y-4 p-5">
                  {product ? (
                    <div className="flex gap-3 border border-slate-200 bg-slate-50 p-3">
                      <div className="h-14 w-14 shrink-0 border border-slate-200 bg-white">
                        {productImage(product) ? (
                          <img src={productImage(product)} alt={product.name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Package className="h-5 w-5 text-slate-400" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-extrabold text-slate-950">{product.name}</p>
                        <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-500">
                          {product.sku ? `SKU ${product.sku} · ` : ''}
                          {product.organization?.name || 'Marketplace listing'}
                        </p>
                        <p className="mt-1 text-[11px] font-bold text-slate-700">
                          {formatMoney(product.currency || 'INR', Number(product.base_price || 0))}
                          {product.moq ? ` · MOQ ${product.moq} ${product.moq_unit || 'pcs'}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setProduct(null);
                          setShowProductPicker(true);
                        }}
                        className="self-start text-[10px] font-bold uppercase tracking-wider text-slate-500 hover:text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                  ) : null}

                  {showProductPicker && (
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          value={productQuery}
                          onChange={(event) => setProductQuery(event.target.value)}
                          placeholder="Search marketplace products, SKU or seller..."
                          className="h-9 w-full border border-slate-300 bg-white pl-9 pr-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900"
                        />
                      </div>
                      <div className="max-h-52 overflow-y-auto border border-slate-200 bg-white">
                        {productSearching ? (
                          <p className="p-3 text-xs font-semibold text-slate-500">Searching catalog…</p>
                        ) : productResults.length === 0 ? (
                          <p className="p-3 text-xs font-semibold text-slate-500">
                            {productQuery.trim() ? 'No matching listings. You can still enter the requirement manually.' : 'Type to search public listings.'}
                          </p>
                        ) : (
                          <ul className="divide-y divide-slate-100">
                            {productResults.map((option) => (
                              <li key={option.id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProduct(option);
                                    setShowProductPicker(false);
                                  }}
                                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50"
                                >
                                  <div className="h-9 w-9 shrink-0 border border-slate-200 bg-slate-50">
                                    {productImage(option) ? (
                                      <img src={productImage(option)} alt={option.name} className="h-full w-full object-cover" />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center">
                                        <Package className="h-4 w-4 text-slate-400" />
                                      </div>
                                    )}
                                  </div>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-xs font-bold text-slate-900">{option.name}</span>
                                    <span className="block truncate text-[10px] font-semibold text-slate-500">
                                      {option.organization?.name || 'Seller'} · {formatMoney(option.currency || 'INR', Number(option.base_price || 0))}
                                    </span>
                                  </span>
                                  <Check className="h-3.5 w-3.5 text-slate-400" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Requirement name *
                      </label>
                      <input
                        required
                        value={productName}
                        onChange={(event) => setProductName(event.target.value)}
                        placeholder="Product, material, part number, grade or service"
                        className="h-9 w-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Quantity *</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={quantity}
                        onChange={(event) => setQuantity(parseInt(event.target.value) || 1)}
                        className="h-9 w-full border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Unit</label>
                      <select
                        value={unit}
                        onChange={(event) => setUnit(event.target.value)}
                        className="h-9 w-full border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                      >
                        {unitOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </section>

              {/* Supplier routing */}
              <section className="border border-slate-200 bg-white">
                <div className="border-b border-slate-100 px-5 py-3">
                  <h4 className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                    <Building2 className="h-3.5 w-3.5 text-slate-500" /> Who should quote this?
                  </h4>
                </div>
                <div className="space-y-4 p-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {routeOptions.map((option) => {
                      const Icon = option.icon;
                      const active = mode === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          disabled={option.disabled}
                          onClick={() => setMode(option.id)}
                          className={`flex items-start gap-3 border p-4 text-left transition-colors ${
                            active
                              ? 'border-slate-900 bg-slate-950 text-white'
                              : option.disabled
                                ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
                                : 'border-slate-200 bg-white text-slate-900 hover:border-slate-500'
                          }`}
                        >
                          <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-emerald-300' : 'text-slate-500'}`} />
                          <span className="min-w-0">
                            <span className="block text-xs font-extrabold">{option.title}</span>
                            <span className={`mt-0.5 block text-[10px] font-semibold ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                              {option.description}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {mode === 'network' && (
                    <select
                      value={networkOrgId}
                      onChange={(event) => setNetworkOrgId(event.target.value)}
                      className="h-9 w-full border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                    >
                      <option value="">Select a connected company</option>
                      {connectedOrgs.map((org) => (
                        <option key={org.id} value={org.id}>{org.name}</option>
                      ))}
                    </select>
                  )}

                  {mode === 'third_party' && (
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          value={supplierOrg ? supplierOrg.name : registryQuery}
                          onChange={(event) => {
                            setSupplierOrg(null);
                            setRegistryQuery(event.target.value);
                          }}
                          placeholder="Search supplier name or city..."
                          className="h-9 w-full border border-slate-300 bg-white pl-9 pr-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900"
                        />
                      </div>
                      {!supplierOrg && (
                        <div className="max-h-44 overflow-y-auto border border-slate-200 bg-white">
                          {registrySearching ? (
                            <p className="p-3 text-xs font-semibold text-slate-500">Searching registry…</p>
                          ) : registryQuery.trim().length < 2 ? (
                            <p className="p-3 text-xs font-semibold text-slate-500">Type at least 2 characters.</p>
                          ) : registryResults.length === 0 ? (
                            <p className="p-3 text-xs font-semibold text-slate-500">No suppliers found. Try a different name.</p>
                          ) : (
                            <ul className="divide-y divide-slate-100">
                              {registryResults.map((org) => (
                                <li key={org.id}>
                                  <button
                                    type="button"
                                    onClick={() => setSupplierOrg(org)}
                                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-slate-50"
                                  >
                                    <span className="min-w-0">
                                      <span className="block truncate text-xs font-bold text-slate-900">{org.name}</span>
                                      <span className="block truncate text-[10px] font-semibold text-slate-500">
                                        {[org.type, org.city, org.country].filter(Boolean).join(' · ')}
                                      </span>
                                    </span>
                                    {org.verification_status === 'verified' && (
                                      <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                                    )}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                      {supplierOrg && (
                        <div className="flex items-center justify-between border border-emerald-200 bg-emerald-50 px-3 py-2">
                          <span className="text-xs font-bold text-emerald-800">{supplierOrg.name}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSupplierOrg(null);
                              setRegistryQuery(supplierOrg.name);
                            }}
                            className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 hover:text-emerald-900"
                          >
                            Change
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {mode === 'open' && (
                    <p className="border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600">
                      This request will be visible to verified suppliers. The first supplier to claim it will quote; you can still approve, ask for changes or reject the final response.
                    </p>
                  )}

                  <div className="border-t border-slate-100 pt-3">
                    <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Buyer reference / BOM note</label>
                    <input
                      value={referenceNote}
                      onChange={(event) => setReferenceNote(event.target.value)}
                      placeholder="Optional: BOM code, project, drawing or purchase plan reference"
                      className="h-9 w-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900"
                    />
                  </div>
                </div>
              </section>

              {/* Requirement details */}
              <section className="border border-slate-200 bg-white">
                <div className="border-b border-slate-100 px-5 py-3">
                  <h4 className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                    <ClipboardListIcon /> Requirement details *
                  </h4>
                </div>
                <div className="space-y-4 p-5">
                  <textarea
                    required
                    rows={4}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder="Grade, tolerance, brand preference, replacement part number, lead time, certificate or warranty expectations."
                    className="w-full resize-none border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen((value) => !value)}
                    className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 hover:text-slate-900"
                  >
                    {advancedOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    Commercial, compliance & logistics
                  </button>
                  {advancedOpen && (
                    <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Incoterm</label>
                        <select value={incoterm} onChange={(event) => setIncoterm(event.target.value)} className="h-9 w-full border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-slate-900">
                          {incotermOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Freight mode</label>
                        <select value={freightMode} onChange={(event) => setFreightMode(event.target.value)} className="h-9 w-full border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-slate-900">
                          {freightModeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Payment terms</label>
                        <select value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} className="h-9 w-full border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-slate-900">
                          {paymentTermOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Need by date</label>
                        <input type="date" value={needByDate} onChange={(event) => setNeedByDate(event.target.value)} className="h-9 w-full border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-slate-900" />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Compliance documents</label>
                        <textarea rows={2} value={compliance} onChange={(event) => setCompliance(event.target.value)} className="w-full resize-none border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900" />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Packaging requirements</label>
                        <textarea rows={2} value={packaging} onChange={(event) => setPackaging(event.target.value)} className="w-full resize-none border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900" />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Inspection / quality requirements</label>
                        <textarea rows={2} value={inspection} onChange={(event) => setInspection(event.target.value)} className="w-full resize-none border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900" />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Drawing / document link</label>
                        <input type="url" value={attachmentsLink} onChange={(event) => setAttachmentsLink(event.target.value)} placeholder="https://..." className="h-9 w-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900" />
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Delivery rail */}
            <aside className="space-y-4">
              <section className="border border-slate-200 bg-white">
                <div className="border-b border-slate-100 px-5 py-3">
                  <h4 className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                    <Landmark className="h-3.5 w-3.5 text-slate-500" /> Delivery location *
                  </h4>
                </div>
                <div className="space-y-3 p-5">
                  {deliveryOptions.length > 0 ? (
                    <>
                      <select
                        value={deliveryAddressId}
                        onChange={(event) => setDeliveryAddressId(event.target.value)}
                        className="h-9 w-full border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                      >
                        <option value="">Use another address</option>
                        {deliveryOptions.map((option) => (
                          <option key={option.id} value={option.id}>{option.label}</option>
                        ))}
                      </select>
                      {deliveryAddressId && (
                        <p className="border border-slate-100 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600">
                          {deliveryOptions.find((option) => option.id === deliveryAddressId)?.details}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-[11px] font-semibold text-slate-500">
                      No saved office address. Enter the delivery address below.
                    </p>
                  )}

                  {!deliveryAddressId && (
                    <div className="space-y-2">
                      <input required value={deliveryOther.address_line_1} onChange={(event) => setDeliveryOther({ ...deliveryOther, address_line_1: event.target.value })} placeholder="Address line 1" className="h-9 w-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900" />
                      <input value={deliveryOther.address_line_2} onChange={(event) => setDeliveryOther({ ...deliveryOther, address_line_2: event.target.value })} placeholder="Address line 2 / warehouse gate" className="h-9 w-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900" />
                      <div className="grid grid-cols-2 gap-2">
                        <input required value={deliveryOther.city} onChange={(event) => setDeliveryOther({ ...deliveryOther, city: event.target.value })} placeholder="City" className="h-9 w-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900" />
                        <input value={deliveryOther.state} onChange={(event) => setDeliveryOther({ ...deliveryOther, state: event.target.value })} placeholder="State" className="h-9 w-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900" />
                        <input value={deliveryOther.pin_code} onChange={(event) => setDeliveryOther({ ...deliveryOther, pin_code: event.target.value })} placeholder="PIN / postal code" className="h-9 w-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900" />
                        <select required value={deliveryOther.country} onChange={(event) => setDeliveryOther({ ...deliveryOther, country: event.target.value })} aria-label="Delivery country" className="h-9 w-full border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900">
                          {COUNTRY_NAME_OPTIONS.map((country) => (
                            <option key={`sourcing-country-${country.value}`} value={country.value}>{country.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section className="border border-slate-200 bg-slate-50 p-5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Routing preview</p>
                <p className="mt-2 text-xs font-extrabold text-slate-900">
                  {resolvedSupplier ? resolvedSupplier.name : 'Verified supplier pool'}
                </p>
                <p className="mt-1 text-[11px] font-semibold text-slate-500">
                  {routeLabels[mode]}
                  {product ? ` · ${formatMoney(currency, Number(product.base_price || 0) * (Number(quantity) || 0))} reference` : ''}
                </p>
                <p className="mt-3 border-t border-slate-200 pt-3 text-[10px] font-semibold leading-relaxed text-slate-500">
                  Pricing, freight and taxes are quoted by the supplier. This request is saved as a structured sourcing inquiry for both sides.
                </p>
              </section>
            </aside>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
            <span className={`h-1.5 w-1.5 ${resolvedSupplier ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            {resolvedSupplier ? `Direct request to ${resolvedSupplier.name}` : 'Request will be published to the open pool'}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="!rounded-none" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={sending} className="bg-slate-900 hover:bg-slate-800 text-white font-bold !rounded-none" leftIcon={<Send className="h-3.5 w-3.5" />}>
              {sending ? 'Sending…' : 'Submit sourcing request'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function ClipboardListIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5 text-slate-500" aria-hidden="true">
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" strokeLinecap="round" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M9 12h6M9 16h4" strokeLinecap="round" />
    </svg>
  );
}
