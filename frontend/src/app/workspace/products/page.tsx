'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Boxes,
  Eye,
  ImageIcon,
  Pencil,
  Package,
  Plus,
  Search,
  Trash2,
  Coins,
  Layers,
  Globe,
  Clock3,
  Hash,
  Copy,
  Check,
  Tag,
  Building,
  Sparkles,
  Info,
  Star
} from 'lucide-react';
import { apiDelete, apiErrorMessage, apiGet, apiPost, apiPut, apiUpload } from '@/lib/api';
import { logger } from '@/lib/logger';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import type { Blueprint, Category, Product } from '@/lib/types';
import { Toaster, toast } from 'sonner';
import { COUNTRY_OPTIONS, CURRENCY_OPTIONS, UNIT_OPTIONS } from '@/lib/catalog-options';
import { formatProductPrice } from '@/lib/utils';
import { ProductImage } from '@/components/product-image';
import {
  markSellerOnboardingNotificationsRead,
  SELLER_LISTING_NOTIFICATION,
} from '@/lib/seller-onboarding';
import { CompanyProfileRequiredModal } from '@/components/company-profile-required-modal';
import { ProductPriceTiers } from '@/components/product-price-tiers';
import { ProductVariants } from '@/components/product-variants';

interface CatalogProduct extends Product {
  base_price?: number;
  currency?: string;
  moq?: number;
  moq_unit?: string;
  visibility?: string;
  hs_code?: string;
  tags?: string[];
  shipping_mode?: 'self' | 'third_party';
  shipping_fee?: number;
  shipping_notes?: string | null;
}

interface ProductListingForm {
  name: string;
  listing_type: 'product' | 'service';
  sku: string;
  description: string;
  category_id: string;
  base_price: string;
  currency: string;
  moq: string;
  moq_unit: string;
  lead_time_days: string;
  origin_country: string;
  hs_code: string;
  visibility: string;
  status: string;
  tags: string;
  locations: string[];
  shipping_mode: 'self' | 'third_party';
  shipping_fee: string;
  shipping_notes: string;
}

interface BlueprintForm {
  name: string;
  description: string;
  estimated_cost: string;
  target_completion_date: string;
  tags: string;
  assembly_workflow: string;
  qc_checkpoints: string;
  packaging_info: string;
}

const emptyListing: ProductListingForm = {
  name: '', listing_type: 'product', sku: '', description: '', category_id: '', base_price: '', currency: 'INR',
  moq: '', moq_unit: 'pcs', lead_time_days: '', origin_country: 'India', hs_code: '',
  visibility: 'public', status: 'active', tags: '', locations: [],
  shipping_mode: 'self', shipping_fee: '', shipping_notes: '',
};

const emptyBlueprint: BlueprintForm = {
  name: '', description: '', estimated_cost: '', target_completion_date: '', tags: '',
  assembly_workflow: '', qc_checkpoints: '', packaging_info: '',
};

function flattenCategories(items: Category[]): Category[] {
  return items.flatMap((item) => [item, ...(item.children ? flattenCategories(item.children) : [])]);
}

export default function ProductsPage() {
  const [activeTab, setActiveTab] = useState('catalog');
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [blueprints, setBlueprints] = useState<Blueprint[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showListing, setShowListing] = useState(false);
  const [listingStep, setListingStep] = useState(0);
  const [profileSetup, setProfileSetup] = useState<any>(null);
  const [onboardingRequested, setOnboardingRequested] = useState(false);
  const [companyProfileRequiredOpen, setCompanyProfileRequiredOpen] = useState(false);
  const [showBlueprint, setShowBlueprint] = useState(false);
  const [showCategory, setShowCategory] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'product' | 'blueprint' | 'category'; id: string } | null>(null);
  const [listingForm, setListingForm] = useState<ProductListingForm>(emptyListing);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [listingImage, setListingImage] = useState<File | null>(null);
  const [listingImagePreview, setListingImagePreview] = useState('');
  const [blueprintForm, setBlueprintForm] = useState<BlueprintForm>(emptyBlueprint);
  const [query, setQuery] = useState('');
  const [profile, setProfile] = useState<any>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pricingProduct, setPricingProduct] = useState<{ id: string; name: string } | null>(null);
  const [variantProduct, setVariantProduct] = useState<{ id: string; name: string; focusVariantId?: string } | null>(null);

  const triggerCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success('Copied to clipboard');
    setTimeout(() => {
      setCopiedId(null);
    }, 1500);
  };

  // Deep links from the assistant and notifications use ?tab=blueprints so a
  // BOM recommendation lands on the BOM assembly list, not the catalog.
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab && ['catalog', 'blueprints', 'categories'].includes(tab)) {
      setActiveTab(tab);
    }
    if (new URLSearchParams(window.location.search).get('onboarding') === 'listing') {
      setOnboardingRequested(true);
    }
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [
        catalogResult,
        bpResult,
        categoryTreeResult,
        profileResult,
        profileSetupResult,
      ] = await Promise.allSettled([
        apiGet<any>('/public/catalog/admin/products'),
        apiGet<Blueprint[]>('/private/procurement/blueprints'),
        apiGet<Category[]>('/public/catalog/admin/categories'),
        apiGet<any>('/me/profile'),
        apiGet<any>('/me/profile/setup-status'),
      ]);

      if (catalogResult.status === 'fulfilled') {
        const value = catalogResult.value;
        setCatalogProducts(Array.isArray(value) ? value : (value?.products || []));
      } else {
        logger.error('Failed to load catalog products:', catalogResult.reason);
        setCatalogProducts([]);
      }

      if (bpResult.status === 'fulfilled') {
        setBlueprints(bpResult.value || []);
      } else {
        logger.error('Failed to load blueprints:', bpResult.reason);
        setBlueprints([]);
      }

      if (categoryTreeResult.status === 'fulfilled') {
        setCategories(flattenCategories(categoryTreeResult.value || []));
      } else {
        logger.error('Failed to load categories:', categoryTreeResult.reason);
        setCategories([]);
        toast.error('Failed to load category list');
      }

      if (profileResult.status === 'fulfilled') {
        setProfile(profileResult.value || null);
      } else {
        logger.error('Failed to load company profile:', profileResult.reason);
        setProfile(null);
      }

      if (profileSetupResult.status === 'fulfilled') {
        setProfileSetup(profileSetupResult.value || null);
      } else {
        logger.error('Failed to load company profile setup status:', profileSetupResult.reason);
        setProfileSetup(null);
      }
    } catch (err) {
      logger.error('Unexpected error loading product ecosystem:', err);
      toast.error('Failed to load product ecosystem');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const params = new URLSearchParams(window.location.search);
    const productId = params.get('variantProduct');
    if (productId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(productId))
      setVariantProduct({ id: productId, name: 'Catalog product', focusVariantId: params.get('variant') || undefined });
  }, []);

  const locationOptions = useMemo(() => {
    if (!profile) return [];
    const list: { id: string; name: string; type: string; details: string }[] = [];
    
    const displayAddresses = [...(profile.addresses || [])];
    const hasHq = displayAddresses.some(
      (a: any) => a.is_primary || a.address_type?.toLowerCase() === 'headquarters' || a.type?.toLowerCase() === 'primary'
    );
    
    if (!hasHq && profile.latitude && profile.longitude) {
      list.push({
        id: 'hq-virtual',
        name: 'Headquarters',
        type: 'Headquarters',
        details: `${profile.city || 'Primary Location'}${profile.country ? `, ${profile.country}` : ''}`,
      });
    }

    displayAddresses.forEach((addr: any) => {
      list.push({
        id: addr.id,
        name: `${addr.address_type || 'Branch'} - ${addr.city || ''}`,
        type: addr.address_type || 'Branch',
        details: `${addr.address_line_1 || ''}${addr.city ? `, ${addr.city}` : ''}`,
      });
    });

    if (profile.associated_companies && profile.associated_companies.length > 0) {
      profile.associated_companies.forEach((comp: any) => {
        list.push({
          id: comp.id,
          name: comp.name,
          type: 'Associated Branch Site',
          details: comp.location_name || 'Branch Site Location',
        });
      });
    }

    return list;
  }, [profile]);

  const handleLocationToggle = (locationId: string) => {
    setListingForm((current) => {
      const currentLocs = current.locations || [];
      const updatedLocs = currentLocs.includes(locationId)
        ? currentLocs.filter((id) => id !== locationId)
        : [...currentLocs, locationId];
      return { ...current, locations: updatedLocs };
    });
  };

  const updateListing = (key: keyof ProductListingForm, value: any) => {
    setListingForm((current) => ({ ...current, [key]: value }));
  };

  const updateBlueprint = (key: keyof BlueprintForm, value: string) => {
    setBlueprintForm((current) => ({ ...current, [key]: value }));
  };

  const validateListingStep = (step: number): boolean => {
    if (step === 0) {
      if (!listingForm.name.trim()) {
        toast.error('Add a name for your product or service.');
        return false;
      }
      if (!listingForm.category_id) {
        toast.error('Choose a category for your listing.');
        return false;
      }
      if (!listingForm.description.trim()) {
        toast.error('Add a short description for buyers.');
        return false;
      }
    }

    if (step === 1) {
      const price = Number(listingForm.base_price);
      if (
        listingForm.base_price.trim() === '' ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        toast.error('Enter a valid base price.');
        return false;
      }
      if (!listingForm.origin_country) {
        toast.error('Choose the country where this listing is offered.');
        return false;
      }
    }

    return true;
  };

  const createListing = async (event: React.FormEvent) => {
    event.preventDefault();
    if (listingStep < 2) {
      if (validateListingStep(listingStep)) {
        setListingStep((current) => current + 1);
      }
      return;
    }
    if (!validateListingStep(0)) {
      setListingStep(0);
      return;
    }
    if (!validateListingStep(1)) {
      setListingStep(1);
      return;
    }

    try {
      const payload = {
        name: listingForm.name,
        listing_type: listingForm.listing_type,
        sku: listingForm.sku || undefined,
        description: listingForm.description || undefined,
        category_id: listingForm.category_id || undefined,
        base_price: Number(listingForm.base_price || 0),
        currency: listingForm.currency,
        moq: Number(listingForm.moq || 0),
        moq_unit: listingForm.moq_unit,
        lead_time_days: Number(listingForm.lead_time_days || 0),
        origin_country: listingForm.origin_country || undefined,
        hs_code: listingForm.hs_code || undefined,
        visibility: listingForm.visibility,
        status: listingForm.status,
        tags: listingForm.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        locations: listingForm.locations || [],
        shipping_mode: listingForm.shipping_mode,
        shipping_fee:
          listingForm.shipping_mode === 'self'
            ? Number(listingForm.shipping_fee || 0)
            : 0,
        shipping_notes: listingForm.shipping_notes || undefined,
      };
      const product = editingProductId
        ? await apiPut<CatalogProduct>(`/public/catalog/admin/products/${editingProductId}`, payload)
        : await apiPost<CatalogProduct>('/public/catalog/admin/products', payload);
      if (listingImage) {
        const formData = new FormData();
        formData.append('file', listingImage);
        await apiUpload(`/public/catalog/admin/products/${product.id}/images/upload`, formData);
      }
      toast.success(editingProductId ? 'Product listing updated' : 'Marketplace product listed');
      if (!editingProductId) {
        void markSellerOnboardingNotificationsRead([
          SELLER_LISTING_NOTIFICATION,
        ]);
      }
      setListingForm(emptyListing);
      setEditingProductId(null);
      setListingImage(null);
      setListingImagePreview('');
      setShowListing(false);
      setListingStep(0);
      loadData();
    } catch (error) {
      toast.error(
        apiErrorMessage(
          error,
          'Failed to list product. Check SKU and required fields.',
        ),
      );
    }
  };

  const openNewListing = () => {
    if (!profileSetup?.exists || !profileSetup?.is_complete) {
      setCompanyProfileRequiredOpen(true);
      return;
    }
    setEditingProductId(null);
    setListingForm(emptyListing);
    setListingImage(null);
    setListingImagePreview('');
    setListingStep(0);
    setShowListing(true);
  };

  useEffect(() => {
    if (!onboardingRequested || loading) return;
    setOnboardingRequested(false);
    const url = new URL(window.location.href);
    url.searchParams.delete('onboarding');
    window.history.replaceState(
      {},
      '',
      url.pathname + url.search + url.hash,
    );

    if (!profileSetup?.exists || !profileSetup?.is_complete) {
      setCompanyProfileRequiredOpen(true);
      return;
    }

    setEditingProductId(null);
    setListingForm(emptyListing);
    setListingImage(null);
    setListingImagePreview('');
    setListingStep(0);
    setShowListing(true);
    toast.info('Follow the steps to list your product or service.');
  }, [onboardingRequested, loading, profileSetup]);

  const openEditListing = (product: CatalogProduct) => {
    setEditingProductId(product.id);
    setListingStep(0);
    setListingForm({
      name: product.name || '',
      listing_type: product.listing_type === 'service' ? 'service' : 'product',
      sku: product.sku || '',
      description: product.description || '',
      category_id: product.category_id || '',
      base_price: String(product.base_price || ''),
      currency: product.currency || 'INR',
      moq: String(product.moq || ''),
      moq_unit: product.moq_unit || 'pcs',
      lead_time_days: String(product.lead_time_days || ''),
      origin_country: product.origin_country || 'India',
      hs_code: product.hs_code || '',
      visibility: product.visibility || 'public',
      status: product.status || 'draft',
      tags: product.tags?.join(', ') || '',
      locations: (product as any).locations || [],
      shipping_mode:
        (product as any).shipping_mode === 'third_party'
          ? 'third_party'
          : 'self',
      shipping_fee: String((product as any).shipping_fee ?? ''),
      shipping_notes: (product as any).shipping_notes || '',
    });
    setListingImage(null);
    setListingImagePreview(product.images?.[0]?.url || '');
    setShowListing(true);
  };

  const selectListingImage = (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Only JPG, PNG and WebP images are allowed');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Image must be smaller than 10 MB');
      return;
    }
    setListingImage(file);
    setListingImagePreview((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const createCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const payload = { name: categoryName.trim(), description: `${categoryName.trim()} products and supplies` };
      const category = editingCategoryId
        ? await apiPut<Category>(`/public/catalog/admin/categories/${editingCategoryId}`, payload)
        : await apiPost<Category>('/public/catalog/admin/categories', payload);
      toast.success(editingCategoryId ? 'Category updated' : 'Category created');
      setCategoryName('');
      setEditingCategoryId(null);
      setShowCategory(false);
      if (showListing) setListingForm((current) => ({ ...current, category_id: category.id }));
      loadData();
    } catch {
      toast.error('Failed to create category');
    }
  };

  const createBlueprint = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await apiPost('/private/procurement/blueprints', {
        name: blueprintForm.name,
        description: blueprintForm.description || undefined,
        estimated_cost: Number(blueprintForm.estimated_cost || 0),
        target_completion_date: blueprintForm.target_completion_date || undefined,
        tags: blueprintForm.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        assembly_workflow: blueprintForm.assembly_workflow || undefined,
        qc_checkpoints: blueprintForm.qc_checkpoints || undefined,
        packaging_info: blueprintForm.packaging_info || undefined,
      });
      toast.success('Private BOM blueprint created');
      setBlueprintForm(emptyBlueprint);
      setShowBlueprint(false);
      loadData();
    } catch {
      toast.error('Failed to create blueprint');
    }
  };

  const deleteItem = async () => {
    if (!deleteTarget) return;
    try {
      const url = deleteTarget.type === 'product'
        ? `/public/catalog/admin/products/${deleteTarget.id}`
        : deleteTarget.type === 'category'
          ? `/public/catalog/admin/categories/${deleteTarget.id}`
          : `/private/procurement/blueprints/${deleteTarget.id}`;
      await apiDelete(url);
      toast.success(deleteTarget.type === 'product' ? 'Product removed' : deleteTarget.type === 'category' ? 'Category deleted' : 'Blueprint deleted');
      setDeleteTarget(null);
      loadData();
    } catch {
      toast.error('Failed to delete item');
    }
  };

  const filteredProducts = useMemo(() => {
    const term = query.toLowerCase();
    return catalogProducts.filter((product) => `${product.name} ${product.sku || ''} ${product.origin_country || ''}`.toLowerCase().includes(term));
  }, [catalogProducts, query]);

  const filteredBlueprints = useMemo(() => {
    const term = query.toLowerCase();
    return blueprints.filter((bp) => `${bp.name} ${bp.description || ''}`.toLowerCase().includes(term));
  }, [blueprints, query]);

  return (
    <div className="space-y-3">
      <Toaster position="top-right" />
      
      {/* Highly compact title, action buttons, and tabs row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200/80 pb-0.5 bg-transparent">
        <div className="flex flex-wrap items-center gap-3 pb-2 md:pb-0">
          <h1 className="text-base font-bold tracking-tight text-text">
            Products & BOM
          </h1>
          <div className="flex items-center gap-1.5">
            <Link href="/search">
              <button className="!rounded-none h-6 px-2 text-[10px] font-bold border border-slate-300 bg-white hover:bg-slate-50 text-text flex items-center gap-1 transition-colors cursor-pointer">
                <Search className="h-3 w-3 text-slate-500" />
                <span>Find Products</span>
              </button>
            </Link>
            {activeTab === 'catalog' ? (
              <button 
                onClick={openNewListing} 
                className="!rounded-none h-6 px-2 text-[10px] font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>List Product</span>
              </button>
            ) : activeTab === 'blueprints' ? (
              <button 
                onClick={() => setShowBlueprint(true)} 
                className="!rounded-none h-6 px-2 text-[10px] font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Create Blueprint</span>
              </button>
            ) : (
              <button
                onClick={() => { setEditingCategoryId(null); setCategoryName(''); setShowCategory(true); }}
                className="!rounded-none h-6 px-2 text-[10px] font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Add Category</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab buttons blended with layout background */}
        <div className="flex bg-transparent -mb-[1px]">
          {[
            { id: 'catalog', label: 'Marketplace Catalog', count: catalogProducts.length },
            { id: 'blueprints', label: 'Private BOM Blueprints', count: blueprints.length },
            { id: 'categories', label: 'Product Categories', count: categories.length },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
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
      {activeTab !== 'categories' && <div className="bg-transparent py-1">
        <div className="max-w-md">
          <Input 
            value={query} 
            onChange={(event) => setQuery(event.target.value)} 
            leftIcon={<Search className="h-3.5 w-3.5 text-slate-400" />} 
            placeholder="Search products, SKU, category..." 
            className="!rounded-none border-slate-300 hover:border-slate-400 bg-slate-100/60 focus:bg-white text-xs h-8"
          />
        </div>
      </div>}

      {/* Main content lists directly on page background */}
      <div className="bg-transparent">
        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="!rounded-none p-4 border border-slate-200 bg-white/70 shadow-none">
                <div className="flex items-center gap-3">
                  <Skeleton variant="circle" className="h-8 w-8 !rounded-none shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton variant="text" className="w-1/2 h-3 !rounded-none" />
                    <Skeleton variant="text" className="w-3/4 h-2.5 !rounded-none" />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : activeTab === 'categories' ? (
          categories.length === 0 ? (
            <EmptyState icon={<Layers className="h-10 w-10 text-slate-300" />} title="No product categories yet" description="Create company categories to group your listings and make your catalog easier to browse." action={{ label: 'Create Category', onClick: () => { setEditingCategoryId(null); setCategoryName(''); setShowCategory(true); } }} className="!rounded-none border border-slate-200 bg-white/70 shadow-none" />
          ) : (
            <div className="divide-y divide-slate-200 border-y border-slate-200">
              {categories.map((category) => (
                <div key={category.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800">{category.name}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{category.description || 'Company product category'} · {catalogProducts.filter((product) => product.category_id === category.id).length} products</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" className="!rounded-none" onClick={() => { setEditingCategoryId(category.id); setCategoryName(category.name); setShowCategory(true); }}><Pencil className="mr-1 h-3 w-3" /> Edit</Button>
                    <Button size="sm" variant="outline" className="!rounded-none text-red-700" onClick={() => setDeleteTarget({ type: 'category', id: category.id })}><Trash2 className="mr-1 h-3 w-3" /> Delete</Button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : activeTab === 'catalog' ? (
          filteredProducts.length === 0 ? (
            <EmptyState 
              icon={<Package className="h-12 w-12 text-slate-355" />} 
              title="No products listed in catalog" 
              description="List your verified products with pricing, MOQ, lead times, HS codes, and branch office availability." 
              action={{ label: 'List New Product', onClick: openNewListing }} 
              className="!rounded-none border border-slate-200 bg-white/70 shadow-none"
            />
          ) : (
            <div className="workspace-product-list divide-y divide-slate-200/60 bg-transparent">
              {filteredProducts.map((product) => (
                <div 
                  key={product.id} 
                  className="flex flex-col gap-4 py-4 md:flex-row md:items-center bg-transparent border-b border-slate-200/60"
                >
                  <div className="flex items-center gap-3.5 md:w-[28%] min-w-0 bg-transparent">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden !rounded-none border border-slate-200 bg-white/80 shadow-none">
                      {product.images?.[0]?.url ? (
                        <ProductImage src={product.images[0].url} fallbackSrc={(product.organization as any)?.logo_url} alt={product.name} className="h-full w-full object-cover" />
                      ) : (
                        <ImageIcon className="h-5 w-5 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5 bg-transparent">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate font-bold text-slate-850 leading-tight text-sm">{product.name}</h3>
                        {product.listing_type === 'service' ? (
                          <span className="shrink-0 border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[9px] font-medium text-slate-600">
                            Service
                          </span>
                        ) : null}
                        {React.cloneElement(getStatusBadge(product.status), {
                          className: '!rounded-none uppercase tracking-wider text-[9px] px-2 py-0.5'
                        })}
                      </div>
                      <p className="truncate text-xs text-slate-500 leading-normal">{product.description || 'No description added'}</p>
                      
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pt-0.5 bg-transparent">
                        <button
                          type="button"
                          onClick={() => triggerCopy(product.sku || '', `sku-${product.id}`)}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-slate-900 cursor-pointer"
                        >
                          {copiedId === `sku-${product.id}` ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" />
                              <span className="text-emerald-600 font-extrabold">SKU Copied</span>
                            </>
                          ) : (
                            <>
                              <span>SKU: {product.sku || 'Not assigned'}</span>
                              <Copy className="h-2.5 w-2.5" />
                            </>
                          )}
                        </button>
                        
                        <span className="text-slate-300 text-[10px] font-bold">•</span>
                        
                        <button
                          type="button"
                          onClick={() => triggerCopy(product.id, `id-${product.id}`)}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-slate-900 cursor-pointer"
                        >
                          {copiedId === `id-${product.id}` ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" />
                              <span className="text-emerald-600 font-extrabold">ID Copied</span>
                            </>
                          ) : (
                            <>
                              <span className="font-mono">ID: {product.id.slice(0, 8)}...</span>
                              <Copy className="h-2.5 w-2.5" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Specifications matrix grid */}
                  <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3.5 text-xs sm:grid-cols-3 md:grid-cols-6 lg:border-l lg:border-slate-150 lg:pl-5 bg-transparent">
                    {/* Price */}
                    <div className="min-w-0 space-y-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 leading-none">
                        <Coins className="h-3.5 w-3.5 text-slate-500 shrink-0" /> Price
                      </p>
                      <p className="font-extrabold text-slate-800 truncate">{formatProductPrice(product.base_price || 0, product.currency)}</p>
                    </div>

                    {/* MOQ */}
                    <div className="min-w-0 space-y-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 leading-none">
                        <Layers className="h-3.5 w-3.5 text-slate-500 shrink-0" /> MOQ
                      </p>
                      <p className="font-extrabold text-slate-800 truncate">{product.moq || 0} {product.moq_unit || 'pcs'}</p>
                    </div>

                    {/* Category */}
                    <div className="min-w-0 space-y-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 leading-none">
                        <Tag className="h-3.5 w-3.5 text-slate-500 shrink-0" /> Category
                      </p>
                      <p className="font-bold text-slate-700 truncate">{product.category?.name || 'Uncategorized'}</p>
                    </div>

                    {/* Origin */}
                    <div className="min-w-0 space-y-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 leading-none">
                        <Globe className="h-3.5 w-3.5 text-slate-500 shrink-0" /> Origin
                      </p>
                      <p className="font-bold text-slate-700 truncate">{product.origin_country || 'Not specified'}</p>
                    </div>

                    {/* Lead Time */}
                    <div className="min-w-0 space-y-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 leading-none">
                        <Clock3 className="h-3.5 w-3.5 text-slate-500 shrink-0" /> Lead
                      </p>
                      <p className="font-bold text-slate-700 truncate">{product.lead_time_days || 0} days</p>
                    </div>

                    {/* HS Code */}
                    <div className="min-w-0 space-y-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 leading-none">
                        <Hash className="h-3.5 w-3.5 text-slate-400 shrink-0" /> HS Code
                      </p>
                      <p className="font-bold text-slate-700 truncate">{product.hs_code || 'Not added'}</p>
                    </div>

                    {/* Shipping */}
                    <div className="min-w-0 space-y-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 leading-none">
                        <Sparkles className="h-3.5 w-3.5 text-slate-400 shrink-0" /> Shipping
                      </p>
                      <p className="font-bold text-slate-700 truncate">
                        {product.shipping_mode === 'third_party'
                          ? 'Partner quote'
                          : Number(product.shipping_fee || 0) > 0
                            ? formatProductPrice(Number(product.shipping_fee), product.currency)
                            : 'Free / self-ship'}
                      </p>
                    </div>
                  </div>

                  {/* Actions and Tags Section */}
                  <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5 md:border-l md:border-t-0 md:pl-4 md:pt-0 shrink-0 bg-transparent">
                    <div className="hidden max-w-28 flex-wrap gap-1 xl:flex">
                      {(product.tags || []).slice(0, 2).map((tag) => (
                        <span key={tag} className="!rounded-none bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[0.62rem] font-bold text-slate-600 tracking-wide">
                          {tag}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" title="Manage variants"
                        onClick={() => setVariantProduct({ id: product.id, name: product.name })}
                        className="p-2 text-slate-500 hover:bg-slate-100">
                        <Layers className="h-4 w-4" />
                      </button>
                      <button type="button" title="Manage quantity pricing"
                        onClick={() => setPricingProduct({ id: product.id, name: product.name })}
                        className="p-2 text-slate-500 hover:bg-slate-100">
                        <Coins className="h-4 w-4" />
                      </button>
                      <Link 
                        title="Public Sourcing View" 
                        href={`/product/${product.id}`} 
                        className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 !rounded-none transition-colors"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      <button 
                        title="Edit Catalog product" 
                        onClick={() => openEditListing(product)} 
                        className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 !rounded-none transition-colors cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button 
                        title="Remove from Catalog" 
                        onClick={() => setDeleteTarget({ type: 'product', id: product.id })} 
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 !rounded-none transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : filteredBlueprints.length === 0 ? (
          <EmptyState 
            icon={<Boxes className="h-12 w-12 text-slate-355" />} 
            title="No private BOM blueprints" 
            description="Create blueprint assemblies to plan internal product bills, estimate component pricing, map suppliers, and secure supply workflows." 
            action={{ label: 'Create Blueprint', onClick: () => setShowBlueprint(true) }} 
            className="!rounded-none border border-slate-200 bg-white/70 shadow-none"
          />
        ) : (
          <div className="workspace-product-list divide-y divide-slate-200/60 bg-transparent">
            {filteredBlueprints.map((bp) => (
              <div
                key={bp.id}
                className="flex flex-col gap-4 py-4 md:flex-row md:items-center justify-between bg-transparent border-b border-slate-200/60"
              >
                <div className="min-w-0 flex-1 space-y-1 bg-transparent">
                  <div className="flex items-start gap-2.5 bg-transparent">
                    <h3 className="font-bold text-slate-805 truncate text-sm">{bp.name}</h3>
                    {React.cloneElement(getStatusBadge(bp.status), {
                      className: '!rounded-none uppercase tracking-wider text-[9px] px-2 py-0.5'
                    })}
                  </div>
                  <p className="text-xs text-slate-500 leading-normal max-w-xl bg-transparent">{bp.description || 'No description added'}</p>
                </div>
                
                <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs md:w-[35%] shrink-0 bg-transparent">
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide leading-none">BOM items</p>
                    <p className="font-extrabold text-slate-700 mt-1 flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 !rounded-none bg-slate-500"></span>
                      {bp.bom_items?.length || 0} component{bp.bom_items?.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide leading-none">Estimated cost</p>
                    <p className="font-extrabold text-slate-800 mt-1">INR {Number(bp.estimated_cost || 0).toLocaleString()}</p>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0 border-t border-slate-100 pt-2.5 md:border-l md:border-t-0 md:pl-4 md:pt-0 bg-transparent">
                  <Link href={`/workspace/products/${bp.id}`} className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 hover:underline">
                    Open BOM Assembly 
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  
                  <button 
                    onClick={() => setDeleteTarget({ type: 'blueprint', id: bp.id })} 
                    className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 !rounded-none transition-colors cursor-pointer"
                    title="Delete Blueprint"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {pricingProduct && <ProductPriceTiers productId={pricingProduct.id} name={pricingProduct.name}
        onClose={() => setPricingProduct(null)} />}
      {variantProduct && <ProductVariants productId={variantProduct.id} name={variantProduct.name} focusVariantId={variantProduct.focusVariantId}
        onClose={() => setVariantProduct(null)} />}
      <Modal
        isOpen={showListing}
        onClose={() => {
          setShowListing(false);
          setListingStep(0);
        }}
        title={editingProductId ? 'Edit Marketplace Listing' : 'Create Marketplace Listing'}
        size="lg"
        className="!rounded-none"
      >
        <form onSubmit={createListing} noValidate className="space-y-5">
          <div className="grid grid-cols-3 gap-2" aria-label="Listing steps">
            {['Describe', 'Pricing', 'Publish'].map((label, index) => (
              <div
                key={label}
                className={
                  listingStep === index
                    ? 'border-b-2 border-slate-900 pb-2 text-xs font-bold text-slate-900'
                    : listingStep > index
                      ? 'border-b-2 border-emerald-600 pb-2 text-xs font-semibold text-emerald-700'
                      : 'border-b-2 border-slate-200 pb-2 text-xs font-semibold text-slate-400'
                }
              >
                {index + 1}. {label}
              </div>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            Step {listingStep + 1} of 3 ·{' '}
            {listingStep === 0
              ? 'Tell buyers what you offer.'
              : listingStep === 1
                ? 'Set pricing and order expectations.'
                : 'Choose how the listing appears and is fulfilled.'}
          </p>

          {listingStep === 0 && (
            <>
          <div><p className="text-xs font-bold uppercase tracking-wider text-slate-700">Identity</p><p className="text-xs text-text-muted">What buyers will search and recognize.</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={listingForm.listing_type === 'service' ? 'Service name' : 'Product name'}
              required
              value={listingForm.name}
              onChange={(e) => updateListing('name', e.target.value)}
              placeholder={listingForm.listing_type === 'service' ? 'Industrial equipment inspection' : 'Industrial Control Panel'}
              className="!rounded-none"
            />
            <Input label="SKU" value={listingForm.sku} onChange={(e) => updateListing('sku', e.target.value)} placeholder="ICP-2026-001" className="!rounded-none" />
            <Select
              label="Listing type"
              value={listingForm.listing_type}
              onChange={(e) => updateListing('listing_type', e.target.value as 'product' | 'service')}
              options={[
                { value: 'product', label: 'Physical product' },
                { value: 'service', label: 'Professional service' },
              ]}
              className="!rounded-none"
            />
            <div>
              <Select label="Category" required value={listingForm.category_id} onChange={(e) => updateListing('category_id', e.target.value)} placeholder="Select industry category" options={categories.map((c) => ({ value: c.id, label: c.name }))} className="!rounded-none" />
              <button type="button" onClick={() => setShowCategory(true)} className="mt-1.5 text-xs font-semibold text-slate-700 hover:text-slate-800 cursor-pointer">+ Create custom category</button>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-text">
                {listingForm.listing_type === 'service' ? 'Service cover image' : 'Primary product image'}
              </label>
              <label className="flex cursor-pointer items-center gap-3 !rounded-none border border-dashed border-border bg-surface-muted px-3 py-3 transition hover:border-primary-400 select-none">
                {listingImagePreview ? <img src={listingImagePreview} alt="Product preview" className="h-12 w-12 !rounded-none object-cover" /> : <ImageIcon className="h-6 w-6 text-text-light" />}
                <span className="text-xs text-text-muted"><strong className="text-slate-900">Upload image</strong><br />JPG, PNG or WebP, maximum 10 MB</span>
                <input type="file" className="hidden" accept="image/jpeg,image/png,image/webp" onChange={(event) => selectListingImage(event.target.files?.[0])} />
              </label>
              <p className="mt-1 text-[0.7rem] text-text-light">Stored in private product storage and removed when the product is deleted.</p>
            </div>
          </div>
          <Textarea
            label="Description"
            required
            value={listingForm.description}
            onChange={(e) => updateListing('description', e.target.value)}
            placeholder={
              listingForm.listing_type === 'service'
                ? 'Describe the service, expertise, coverage, and buyer outcome.'
                : 'Explain product use, capability, material, and buyer value.'
            }
            className="!rounded-none"
          />
            </>
          )}

          {listingStep === 1 && (
            <>
          <div><p className="text-xs font-bold uppercase tracking-wider text-slate-700">Commercial Terms</p><p className="text-xs text-text-muted">Pricing and order expectations shown to buyers.</p></div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Base Price" type="number" required value={listingForm.base_price} onChange={(e) => updateListing('base_price', e.target.value)} placeholder="25000" className="!rounded-none" />
            <Select label="Currency" value={listingForm.currency} onChange={(e) => updateListing('currency', e.target.value)} options={CURRENCY_OPTIONS} className="!rounded-none" />
            {listingForm.listing_type === 'product' && (
              <>
                <Input label="Minimum Order Qty" type="number" value={listingForm.moq} onChange={(e) => updateListing('moq', e.target.value)} placeholder="10" className="!rounded-none" />
                <Select label="MOQ Unit" value={listingForm.moq_unit} onChange={(e) => updateListing('moq_unit', e.target.value)} options={UNIT_OPTIONS} className="!rounded-none" />
              </>
            )}
            <Input
              label={listingForm.listing_type === 'service' ? 'Service lead time (days)' : 'Lead time (days)'}
              type="number"
              value={listingForm.lead_time_days}
              onChange={(e) => updateListing('lead_time_days', e.target.value)}
              placeholder="14"
              className="!rounded-none"
            />
            <Select
              label={listingForm.listing_type === 'service' ? 'Service country' : 'Origin country'}
              required
              value={listingForm.origin_country}
              onChange={(e) => updateListing('origin_country', e.target.value)}
              placeholder="Select country"
              options={COUNTRY_OPTIONS}
              className="!rounded-none"
            />
          </div>
            </>
          )}

          {listingStep === 2 && (
            <>
          <div><p className="text-xs font-bold uppercase tracking-wider text-slate-700">Trade & Publishing</p><p className="text-xs text-text-muted">Control discoverability and export-ready metadata.</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            {listingForm.listing_type === 'product' && (
              <Input label="HS Code" value={listingForm.hs_code} onChange={(e) => updateListing('hs_code', e.target.value)} placeholder="8537.10" className="!rounded-none" />
            )}
            <Input label="Tags" value={listingForm.tags} onChange={(e) => updateListing('tags', e.target.value)} placeholder="electrical, control panel, OEM" className="!rounded-none" />
            <Select label="Visibility" value={listingForm.visibility} onChange={(e) => updateListing('visibility', e.target.value)} options={[{ value: 'public', label: 'Public marketplace' }, { value: 'restricted', label: 'Restricted' }, { value: 'private', label: 'Private' }]} className="!rounded-none" />
            <Select label="Status" value={listingForm.status} onChange={(e) => updateListing('status', e.target.value)} options={[{ value: 'active', label: 'Active' }, { value: 'draft', label: 'Draft' }]} className="!rounded-none" />
          </div>

          {listingForm.listing_type === 'product' && (
            <>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-700">Shipping &amp; Fulfilment</p>
            <p className="text-xs text-text-muted">Decide who dispatches this product. Buyers see the charge and the dispatch route before paying.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                value: 'self' as const,
                title: 'We ship it ourselves',
                body: 'Your team packs and dispatches the order directly to the buyer. You may add a flat shipping fee.',
              },
              {
                value: 'third_party' as const,
                title: 'Use a logistics partner',
                body: 'After an order arrives, ask a registered shipping company to collect and deliver it. They quote the distance-based charge.',
              },
            ].map((option) => (
              <label
                key={option.value}
                className={`flex cursor-pointer items-start gap-2.5 border p-3 transition-colors ${
                  listingForm.shipping_mode === option.value
                    ? 'border-slate-500 bg-slate-50'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="shipping_mode"
                  value={option.value}
                  checked={listingForm.shipping_mode === option.value}
                  onChange={() => updateListing('shipping_mode', option.value)}
                  className="mt-0.5 shrink-0"
                />
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-800">{option.title}</span>
                  <span className="mt-0.5 block text-[10px] leading-relaxed text-slate-500">{option.body}</span>
                </span>
              </label>
            ))}
          </div>
          {listingForm.shipping_mode === 'self' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Flat shipping fee"
                type="number"
                min={0}
                value={listingForm.shipping_fee}
                onChange={(event) => updateListing('shipping_fee', event.target.value)}
                placeholder="0 for free shipping"
                className="!rounded-none"
              />
              <div className="flex items-end">
                <p className="text-[10px] leading-relaxed text-slate-500">
                  Added once per order, not per unit. Leave 0 to advertise free shipping.
                </p>
              </div>
            </div>
          ) : (
            <div className="border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
              Add a <strong>Logistics / Shipping Partner</strong> from <Link href="/workspace/purchases?tab=shipping" className="font-bold underline">My Purchases → Shipping desk</Link> once an order arrives. The courier quotes freight by pickup-to-delivery distance; the buyer pays the final total.
            </div>
          )}
          <Textarea
            label="Shipping notes for buyers"
            value={listingForm.shipping_notes}
            onChange={(event) => updateListing('shipping_notes', event.target.value)}
            placeholder="Dispatch days, packaging, pickup terms, freight inclusions…"
            className="!rounded-none"
          />
            </>
          )}

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
              {listingForm.listing_type === 'service' ? 'Service Locations' : 'Branch Locations Availability'}
            </p>
            <p className="text-xs text-text-muted">
              {listingForm.listing_type === 'service'
                ? 'Select the offices or regions where buyers can request this service.'
                : 'Select the offices, warehouses, or factories where this product is available for procurement or inspection.'}
            </p>
          </div>
          {locationOptions.length === 0 ? (
            <div className="!rounded-none border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              No office locations or branches configured in your company profile. Go to <Link href="/workspace/account" className="font-bold underline hover:text-amber-900">Account Settings</Link> to add your offices and associated sites.
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 max-h-56 overflow-y-auto p-2 border border-border-light !rounded-none bg-surface-muted/30">
              {locationOptions.map((option) => {
                const isChecked = (listingForm.locations || []).includes(option.id);
                return (
                  <label
                    key={option.id}
                    className={`flex items-start gap-2.5 p-2.5 border !rounded-none cursor-pointer transition hover:bg-white select-none ${
                      isChecked
                        ? 'border-slate-400 bg-slate-100/50'
                        : 'border-border bg-white/70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 rounded-none border-border text-slate-900 focus:ring-slate-900 shrink-0"
                      checked={isChecked}
                      onChange={() => handleLocationToggle(option.id)}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{option.name}</p>
                      <p className="text-[10px] text-slate-500 truncate mt-0.5">{option.details}</p>
                      <span className="inline-block mt-1 text-[8.5px] font-semibold text-slate-700 bg-slate-100 px-1 py-0.2 !rounded-none capitalize">
                        {option.type}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          )}

            </>
          )}

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              className="!rounded-none"
              onClick={() => {
                setShowListing(false);
                setListingStep(0);
              }}
            >
              Cancel
            </Button>
            {listingStep > 0 && (
              <Button
                type="button"
                variant="outline"
                className="!rounded-none"
                onClick={() => setListingStep((current) => current - 1)}
              >
                Back
              </Button>
            )}
            <Button
              type="submit"
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold !rounded-none"
            >
              {listingStep < 2
                ? 'Continue'
                : editingProductId
                  ? 'Save Changes'
                  : 'Publish Listing'}
            </Button>
          </div>
        </form>
      </Modal>

      <CompanyProfileRequiredModal
        isOpen={companyProfileRequiredOpen}
        onClose={() => setCompanyProfileRequiredOpen(false)}
        title="Register your business to list"
        missingRequired={['Business Identity']}
      />

      <Modal isOpen={showCategory} onClose={() => { setShowCategory(false); setEditingCategoryId(null); }} title={editingCategoryId ? 'Edit Product Category' : 'Create Product Category'} size="sm" className="!rounded-none">
        <form onSubmit={createCategory} className="space-y-4">
          <p className="text-sm text-text-muted">These categories belong to your company and help buyers find products in your catalog.</p>
          <Input label="Category Name" required value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="e.g., Precision Robotics" className="!rounded-none" />
          <div className="flex justify-end gap-3"><Button type="button" variant="outline" className="!rounded-none" onClick={() => { setShowCategory(false); setEditingCategoryId(null); }}>Cancel</Button><Button type="submit" className="bg-slate-900 hover:bg-slate-800 text-white font-bold !rounded-none">{editingCategoryId ? 'Save Category' : 'Create Category'}</Button></div>
        </form>
      </Modal>

      <Modal isOpen={showBlueprint} onClose={() => setShowBlueprint(false)} title="Create Private BOM Blueprint" size="lg" className="!rounded-none">
        <form onSubmit={createBlueprint} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Blueprint Name" required value={blueprintForm.name} onChange={(e) => updateBlueprint('name', e.target.value)} placeholder="Control Panel Alpha" className="!rounded-none" />
            <Input label="Estimated Cost" type="number" value={blueprintForm.estimated_cost} onChange={(e) => updateBlueprint('estimated_cost', e.target.value)} placeholder="500000" className="!rounded-none" />
            <Input label="Target Completion Date" type="date" value={blueprintForm.target_completion_date} onChange={(e) => updateBlueprint('target_completion_date', e.target.value)} className="!rounded-none" />
            <Input label="Tags" value={blueprintForm.tags} onChange={(e) => updateBlueprint('tags', e.target.value)} placeholder="electrical, export, q3" className="!rounded-none" />
          </div>
          <Textarea label="Description" value={blueprintForm.description} onChange={(e) => updateBlueprint('description', e.target.value)} placeholder="Internal product plan and sourcing objective." className="!rounded-none" />
          <Textarea label="Assembly Workflow" value={blueprintForm.assembly_workflow} onChange={(e) => updateBlueprint('assembly_workflow', e.target.value)} placeholder="Describe major assembly stages." className="!rounded-none" />
          <Textarea label="Quality Checkpoints" value={blueprintForm.qc_checkpoints} onChange={(e) => updateBlueprint('qc_checkpoints', e.target.value)} placeholder="List inspection and testing checkpoints." className="!rounded-none" />
          <Textarea label="Packaging Information" value={blueprintForm.packaging_info} onChange={(e) => updateBlueprint('packaging_info', e.target.value)} placeholder="Packaging, labeling and dispatch requirements." className="!rounded-none" />
          <div className="flex justify-end gap-3"><Button type="button" variant="outline" className="!rounded-none" onClick={() => setShowBlueprint(false)}>Cancel</Button><Button type="submit" className="bg-slate-900 hover:bg-slate-800 text-white font-bold !rounded-none">Create Blueprint</Button></div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={deleteItem}
        title={deleteTarget?.type === 'product' ? 'Remove Product Listing' : deleteTarget?.type === 'category' ? 'Delete Product Category' : 'Delete Blueprint'}
        message={deleteTarget?.type === 'category' ? 'Categories with products or subcategories cannot be deleted until those items are moved.' : 'This action cannot be undone.'}
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
