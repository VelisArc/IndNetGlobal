'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { 
  ArrowLeft, Award, Clock, Globe, MessageSquare, Package, Send, Shield, Star, 
  Mail, Phone, MapPin, Factory, ShieldCheck, FileCheck, CheckCircle2, AlertCircle, 
  Download, User, Info, Building2, Landmark, HelpCircle, Briefcase 
} from 'lucide-react';
import { apiGet, apiPost } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Avatar } from '@/components/ui/avatar';
import { PublicHeader } from '@/components/public-header';
import { PublicFooter } from '@/components/public-footer';
import { Toaster, toast } from 'sonner';
import type { CompanyProfile } from '@/lib/types';
import { formatDecimal, getFullImageUrl } from '@/lib/utils';

export function SupplierProfileView({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const [supplier, setSupplier] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [isPersonal, setIsPersonal] = useState(false);
  const [organization, setOrganization] = useState<any>(null);
  
  const dynamicTabs = useMemo(() => {
    const tabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'products', label: 'Products' },
      { id: 'certifications', label: 'Certifications & Docs' },
      { id: 'reviews', label: 'Reviews' },
      { id: 'contact', label: 'Contact & Addresses' },
    ];
    if (supplier?.org_users?.length > 0) {
      tabs.push({ id: 'team', label: 'Team Representatives' });
    }
    return tabs;
  }, [supplier?.org_users?.length]);

  // Inquiry form states
  const [inquirySubject, setInquirySubject] = useState('');
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [inquirySending, setInquirySending] = useState(false);
  
  // Products states
  const [supplierProducts, setSupplierProducts] = useState<any[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  
  // Review submission states
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSending, setReviewSending] = useState(false);

  const fetchSupplier = async () => {
    try {
      // A 404 here is an expected outcome: personal accounts and organisations
      // without a published company profile legitimately have none. Silence it
      // so handled misses do not surface as console errors.
      const [profileRes, orgRes] = await Promise.allSettled([
        apiGet<any>(`/orgs/${organizationId}`, undefined, { silentStatuses: [404] }),
        apiGet<any>(`/public/organizations/${organizationId}`)
      ]);

      let profileData = null;
      let orgData = null;

      if (profileRes.status === 'fulfilled') {
        profileData = profileRes.value;
      }
      if (orgRes.status === 'fulfilled') {
        orgData = orgRes.value;
      }

      setOrganization(orgData);

      // A persisted company profile takes precedence over a stale legacy
      // organization type. Some older accounts still have type="personal".
      if (!profileData && orgData?.type === 'personal') {
        setIsPersonal(true);
        if (orgData && orgData.users && orgData.users.length > 0) {
          const userObj = orgData.users[0];
          setSupplier({
            company_name: `${userObj.first_name} ${userObj.last_name}`,
            email: userObj.email,
            phone: userObj.phone,
            logo_url: userObj.avatar_url,
            city: userObj.city,
            country: userObj.country,
            verification_status: 'unverified',
            description: `Personal User Profile for ${userObj.first_name} ${userObj.last_name}`,
            contacts: orgData.users.map((u: any) => ({
              id: u.id,
              first_name: u.first_name,
              last_name: u.last_name,
              email: u.email,
              phone: u.phone,
              designation: u.role ? u.role.split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'User Profile',
              department: u.department || 'Operations',
              is_registered_user: true
            }))
          });
        } else {
          toast.error('Supplier profile not registered');
          router.push('/search');
        }
      } else if (!profileData) {
        // The organisation exists but has no public company profile. Never
        // dereference a null profile (this used to throw and blank the page).
        setIsPersonal(false);
        toast.error('Supplier profile not published yet');
        router.push('/search');
      } else {
        setIsPersonal(false);
        if (orgData) {
          profileData.org_users = orgData.users || [];
        }
        setSupplier(profileData);
      }
    } catch {
      toast.error('Supplier details could not be loaded');
      router.push('/search');
    } finally {
      setLoading(false);
    }
  };

  const fetchProducts = async () => {
    setProductsLoading(true);
    try {
      const data = await apiGet<{ products: any[] }>('/public/catalog/products', { orgId: organizationId, limit: 24 });
      setSupplierProducts(data.products ?? []);
    } catch {
      setSupplierProducts([]);
    } finally {
      setProductsLoading(false);
    }
  };

  useEffect(() => {
    if (organizationId) {
      fetchSupplier();
      fetchProducts();
    }
  }, [organizationId]);

  const sendInquiry = async () => {
    if (!inquirySubject.trim() || !inquiryMessage.trim()) {
      toast.error('Please fill in both subject and message');
      return;
    }
    setInquirySending(true);
    try {
      await apiPost('/inquiries', {
        supplier_org_id: organizationId,
        subject: inquirySubject,
        message: inquiryMessage,
      });
      toast.success('Inquiry sent successfully');
      setInquirySubject('');
      setInquiryMessage('');
    } catch {
      toast.error('Failed to send inquiry');
    } finally {
      setInquirySending(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.info('Sign in to submit a review');
      router.push('/login');
      return;
    }
    if (!reviewTitle.trim() || !reviewComment.trim()) {
      toast.error('Please fill out all review fields');
      return;
    }
    setReviewSending(true);
    try {
      await apiPost(`/orgs/${organizationId}/review`, {
        title: reviewTitle,
        rating: reviewRating,
        comment: reviewComment,
      });
      toast.success('Review submitted for moderation');
      setReviewTitle('');
      setReviewComment('');
      setReviewRating(5);
      fetchSupplier(); // reload reviews
    } catch {
      toast.error('Failed to submit review');
    } finally {
      setReviewSending(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-muted animate-pulse">
        <PublicHeader />
        <div className="w-full h-44 bg-slate-200"></div>
        <div className="page-shell py-6 -mt-16 relative z-10">
          <div className="grid lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-4">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-96 w-full" />
            </div>
            <div className="space-y-4">
              <Skeleton className="h-44 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          </div>
        </div>
        <PublicFooter />
      </div>
    );
  }

  if (!supplier) return null;

  if (isPersonal) {
    const primaryUser = organization?.users?.[0] || supplier;
    const name = primaryUser ? `${primaryUser.first_name} ${primaryUser.last_name}` : 'User Profile';
    const userRole = primaryUser?.role ? primaryUser.role.split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'Representative';

    return (
      <div className="min-h-screen bg-surface-muted flex flex-col justify-between">
        <div>
          <Toaster position="top-right" />
          <PublicHeader />

          {/* Premium Cover Banner / Graphic Overlay */}
          <div className="relative w-full h-48 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-b border-slate-200 overflow-hidden">
            <div className="absolute inset-0 opacity-10 bg-[linear-gradient(to_right,#808080_1px,transparent_1px),linear-gradient(to_bottom,#808080_1px,transparent_1px)] bg-[size:24px_24px]"></div>
          </div>

          <div className="page-shell max-w-4xl py-6 -mt-16 relative z-10">
            {/* User Profile Main Card */}
            <Card className="p-8 border border-slate-200 rounded-none bg-white shadow-md relative overflow-hidden">
              <div className="absolute top-0 right-0 h-44 w-44 bg-indigo-50/30 rounded-full blur-2xl -mr-16 -mt-16 pointer-events-none" />
              <div className="absolute bottom-0 left-0 h-44 w-44 bg-blue-50/20 rounded-full blur-3xl -ml-16 -mb-16 pointer-events-none" />

              <div className="flex flex-col md:flex-row items-center md:items-start gap-8 relative z-10">
                <Avatar
                  src={primaryUser.avatar_url ? getFullImageUrl(primaryUser.avatar_url) : undefined}
                  initials={((primaryUser.first_name?.[0] || '') + (primaryUser.last_name?.[0] || '')).toUpperCase() || 'U'}
                  size="xl"
                  className="ring-4 ring-white shadow-lg shrink-0 h-28 w-28 rounded-full overflow-hidden"
                />

                <div className="flex-grow text-center md:text-left min-w-0">
                  <div className="flex flex-col md:flex-row md:items-center gap-3 justify-center md:justify-start">
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight leading-none">
                      {name}
                    </h1>
                    <Badge variant="success" className="rounded-none self-center md:self-auto uppercase tracking-wider text-[9px] px-2 py-0.5 font-bold">
                      Verified Profile
                    </Badge>
                  </div>

                  <p className="text-primary-700 font-extrabold text-sm mt-2 flex items-center gap-1.5 justify-center md:justify-start">
                    <Briefcase className="w-4 h-4 text-primary-600" /> {userRole}
                    {primaryUser.department && (
                      <span className="text-slate-500 font-medium">({primaryUser.department} Department)</span>
                    )}
                  </p>

                  <div className="mt-4 max-w-2xl text-slate-500 text-sm leading-relaxed mx-auto md:mx-0">
                    This is the certified IndNet SCM User Profile. As a verified organization representative, this user manages procurement requests, B2B connections, and collaboration networks on behalf of their organization.
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4 mt-8 pt-6 border-t border-slate-100 max-w-2xl mx-auto md:mx-0">
                    <div className="p-4 bg-slate-50 border border-slate-200 text-xs text-left hover:bg-slate-100/50 transition-colors">
                      <span className="text-slate-500 block font-semibold uppercase tracking-wider text-[9px]">Email Address</span>
                      <a href={`mailto:${primaryUser.email}`} className="text-indigo-650 hover:underline font-bold block mt-1.5 break-all text-sm">
                        {primaryUser.email}
                      </a>
                    </div>
                    
                    <div className="p-4 bg-slate-50 border border-slate-200 text-xs text-left hover:bg-slate-100/50 transition-colors">
                      <span className="text-slate-500 block font-semibold uppercase tracking-wider text-[9px]">Phone / Mobile</span>
                      <span className="text-slate-800 font-extrabold block mt-1.5 font-mono text-sm">
                        {primaryUser.phone || 'Not Disclosed'}
                      </span>
                    </div>

                    <div className="p-4 bg-slate-50 border border-slate-200 text-xs text-left hover:bg-slate-100/50 transition-colors">
                      <span className="text-slate-500 block font-semibold uppercase tracking-wider text-[9px]">Organization Context</span>
                      <span className="text-slate-800 font-extrabold block mt-1.5 text-sm">
                        {organization?.name || 'Personal Account'}
                      </span>
                    </div>

                    <div className="p-4 bg-slate-50 border border-slate-200 text-xs text-left hover:bg-slate-100/50 transition-colors">
                      <span className="text-slate-500 block font-semibold uppercase tracking-wider text-[9px]">Location</span>
                      <span className="text-slate-800 font-extrabold block mt-1.5 flex items-center gap-1 text-sm">
                        <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                        {[primaryUser.city || organization?.city, primaryUser.country || organization?.country].filter(Boolean).join(', ') || 'Global Partner'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-8 flex justify-center md:justify-start gap-3">
                    <Button
                      onClick={() => router.push('/search')}
                      variant="outline"
                      leftIcon={<ArrowLeft className="w-4 h-4" />}
                      className="rounded-none border-slate-300 font-bold hover:bg-slate-50 text-xs px-4"
                    >
                      Go Back
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
        <PublicFooter />
      </div>
    );
  }

  const formatEmployeeCount = (val: string) => {
    if (val === '<50') return 'Under 50 Employees';
    if (val === '50-200') return '50 - 200 Employees';
    if (val === '200-500') return '200 - 500 Employees';
    if (val === '500-1000') return '500 - 1000 Employees';
    if (val === '1000_plus') return '1000+ Employees';
    return val;
  };

  const formatRevenueRange = (val: string) => {
    if (val === '<1_cr') return 'Under 1 Crore (INR)';
    if (val === '1-10_cr') return '1 - 10 Crores (INR)';
    if (val === '10-50_cr') return '10 - 50 Crores (INR)';
    if (val === '50-100_cr') return '50 - 100 Crores (INR)';
    if (val === '100_cr_plus') return 'Over 100 Crores (INR)';
    return val;
  };

  // Safe mapping helper
  const natureOfBusiness = supplier.establishment_nature || 'Supplier';
  const companyType = supplier.company_type || 'Supplier';
  const yearEstablished = supplier.founded_year || supplier.year_established || 'N/A';
  const employeeCount = formatEmployeeCount(supplier.employee_count_range || supplier.employee_count || 'N/A');
  const annualRevenue = formatRevenueRange(supplier.revenue_range || supplier.annual_revenue || 'N/A');
  const legalName = supplier.legal_entity_name || supplier.company_name;

  return (
    <div className="min-h-screen bg-surface-muted">
      <Toaster position="top-right" />
      <PublicHeader />

      {/* Hero Banner / Cover Section */}
      <div className="relative w-full h-48 bg-slate-900 overflow-hidden border-b border-slate-200">
        {supplier.cover_image_url ? (
          <img src={getFullImageUrl(supplier.cover_image_url)} alt="" className="w-full h-full object-cover opacity-60" />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-between px-8">
            <div className="hidden md:block text-slate-500 opacity-20"><Landmark className="w-44 h-44" /></div>
            <div className="hidden md:block text-slate-500 opacity-20"><Factory className="w-44 h-44" /></div>
          </div>
        )}
      </div>

      {/* Main Container */}
      <div className="page-shell py-6 -mt-14 relative z-10">
        {/* Company Quick Identity Card */}
        <Card className="mb-6 p-5 border border-slate-200 shadow-sm rounded-none bg-white">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
            <div className="flex items-start gap-4">
              <Avatar
                src={getFullImageUrl(supplier.logo_url) || undefined}
                initials={supplier.company_name?.[0] || 'S'}
                size="xl"
                className="ring-4 ring-white shadow shrink-0 rounded-full overflow-hidden"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <h1 className="text-2xl font-black text-slate-900 tracking-tight">{supplier.company_name}</h1>
                  {getStatusBadge(supplier.verification_status || 'unverified')}
                  {supplier.is_premium && (
                    <Badge variant="warning" className="rounded-none"><Shield className="w-3 h-3 mr-1" /> Premium Partner</Badge>
                  )}
                </div>
                
                <p className="text-slate-500 text-sm mt-1 font-medium flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-slate-400" /> {natureOfBusiness} &bull; {companyType}
                </p>

                <div className="flex items-center gap-5 mt-3 flex-wrap text-xs text-slate-400">
                  <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Est. {yearEstablished}</span>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> 
                    {[supplier.addresses?.find((a: any) => a.is_primary)?.city || supplier.city, supplier.addresses?.find((a: any) => a.is_primary)?.country || supplier.country].filter(Boolean).join(', ') || 'Global'}
                  </span>
                  {supplier.latitude && supplier.longitude && (
                    <Link
                      href={`/workspace/geo?lat=${supplier.latitude}&lng=${supplier.longitude}&name=${encodeURIComponent(supplier.company_name)}`}
                      className="flex items-center gap-1 text-indigo-650 hover:underline font-bold"
                    >
                      <Globe className="w-3.5 h-3.5" /> Locate HQ on Map
                    </Link>
                  )}
                </div>
              </div>
            </div>

            {/* Trust and Rating Summary */}
            <div className="flex items-center gap-4 border-t md:border-t-0 pt-4 md:pt-0 border-slate-100 shrink-0">
              <div className="bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center gap-3 rounded-none">
                <div className="h-10 w-10 bg-amber-50 rounded-full flex items-center justify-center shrink-0 border border-amber-200">
                  <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 uppercase font-semibold">Trust Score</p>
                  <p className="text-base font-bold text-slate-800 mt-0.5">
                    {formatDecimal(supplier.trust_score, 1, '0.0')} <span className="text-xs text-slate-400 font-normal">/ 100</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Card>

        <div className="grid lg:grid-cols-3 gap-5">
          {/* Left Main Section */}
          <div className="lg:col-span-2 space-y-5">
            <Card className="rounded-none border border-slate-200 bg-white">
              <Tabs tabs={dynamicTabs} activeTab={activeTab} onChange={setActiveTab} />

              <div className="p-5 mt-2">
                
                {/* 1. Overview Tab */}
                {activeTab === 'overview' && (
                  <div className="space-y-6">
                    {/* Description */}
                    {supplier.description && (
                      <div className="bg-slate-50 border-l-4 border-primary-500 p-4">
                        <h4 className="font-bold text-slate-900 text-sm mb-1">About the Company</h4>
                        <p className="text-slate-600 text-sm leading-relaxed">{supplier.description}</p>
                      </div>
                    )}

                    {/* Registrations */}
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                        <Landmark className="w-4.5 h-4.5 text-primary-600" /> Registrations & Tax Details
                      </h3>
                      <div className="grid sm:grid-cols-2 gap-3.5">
                        {[
                          { label: 'Legal Entity Name', value: legalName },
                          { label: 'Registration Number', value: supplier.registration_number },
                          { label: 'GSTIN / Tax ID', value: supplier.gst_number || supplier.tax_id },
                          { label: 'PAN Number', value: supplier.pan_number },
                          { label: 'CIN Number', value: supplier.cin_number },
                          { label: 'MSME Udyam Number', value: supplier.msme_number },
                          { label: 'IEC Code (Import/Export)', value: supplier.iec_code },
                        ].map((reg) => (
                          <div key={reg.label} className="p-3 bg-white border border-slate-200 text-xs">
                            <span className="text-slate-400 block font-medium">{reg.label}</span>
                            <span className="text-slate-800 font-bold block mt-1 font-mono">{reg.value || 'Not Disclosed'}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Scale & Scale Specs */}
                    <div className="grid sm:grid-cols-2 gap-5">
                      {/* Scale Grid */}
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                          <Info className="w-4.5 h-4.5 text-primary-600" /> Organization Scale
                        </h3>
                        <div className="space-y-2 text-xs">
                          {[
                            { label: 'Establishment Nature', value: natureOfBusiness },
                            { label: 'Company Type', value: companyType },
                            { label: 'Year Established', value: yearEstablished },
                            { label: 'Employee Count Range', value: employeeCount },
                            { label: 'Annual Revenue Range', value: annualRevenue },
                          ].map((item) => (
                            <div key={item.label} className="flex justify-between py-2 border-b border-slate-100">
                              <span className="text-slate-500 font-medium">{item.label}</span>
                              <span className="font-bold text-slate-800">{item.value}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* MOQ capabilities */}
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                          <Package className="w-4.5 h-4.5 text-primary-600" /> Order MOQ Scope
                        </h3>
                        {supplier.moq_capability ? (
                          <div className="bg-slate-50 p-4 border border-slate-200 space-y-3 text-xs">
                            <div className="flex justify-between">
                              <span className="text-slate-500 font-medium">Minimum MOQ</span>
                              <span className="font-bold text-slate-800">{supplier.moq_capability.min_moq} {supplier.moq_capability.moq_unit || ''}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 font-medium">Maximum MOQ</span>
                              <span className="font-bold text-slate-800">{supplier.moq_capability.max_moq} {supplier.moq_capability.moq_unit || ''}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 font-medium">Scope Unit</span>
                              <span className="font-bold text-slate-800 capitalize">{supplier.moq_capability.moq_unit || 'Units'}</span>
                            </div>
                          </div>
                        ) : (
                          <div className="bg-slate-50 p-4 border border-slate-200 text-xs text-slate-500 italic">
                            MOQ capabilities details have not been explicitly listed. Contact supplier for custom requirements.
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Infrastructure Capacity */}
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                        <Factory className="w-4.5 h-4.5 text-primary-600" /> Infrastructure & Industrial Facility
                      </h3>
                      {supplier.infrastructure_details ? (
                        <div className="grid sm:grid-cols-3 gap-3">
                          <div className="bg-white border border-slate-200 p-3 text-center">
                            <span className="text-slate-400 text-[10px] block font-medium uppercase">Factories</span>
                            <span className="text-lg font-black text-slate-800 block mt-1">{supplier.infrastructure_details.factory_count || '0'}</span>
                          </div>
                          <div className="bg-white border border-slate-200 p-3 text-center">
                            <span className="text-slate-400 text-[10px] block font-medium uppercase">Warehouses</span>
                            <span className="text-lg font-black text-slate-800 block mt-1">{supplier.infrastructure_details.warehouse_count || '0'}</span>
                          </div>
                          <div className="bg-white border border-slate-200 p-3 text-center">
                            <span className="text-slate-400 text-[10px] block font-medium uppercase">Factory Area</span>
                            <span className="text-lg font-black text-slate-800 block mt-1">
                              {supplier.infrastructure_details.total_area_sqft ? `${Number(supplier.infrastructure_details.total_area_sqft).toLocaleString()} sqft` : 'N/A'}
                            </span>
                          </div>
                          <div className="bg-white border border-slate-200 p-3 flex items-center justify-between sm:col-span-3 text-xs">
                            <span className="text-slate-500 font-medium">In-House R&D Facility</span>
                            <Badge variant={supplier.infrastructure_details.r_and_d_facility ? 'success' : 'default'} className="rounded-none">
                              {supplier.infrastructure_details.r_and_d_facility ? 'Active' : 'Not Present'}
                            </Badge>
                          </div>
                          <div className="bg-white border border-slate-200 p-3 flex items-center justify-between sm:col-span-3 text-xs">
                            <span className="text-slate-500 font-medium">Quality Control Lab</span>
                            <Badge variant={supplier.infrastructure_details.quality_control_lab ? 'success' : 'default'} className="rounded-none">
                              {supplier.infrastructure_details.quality_control_lab ? 'Active' : 'Not Present'}
                            </Badge>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-slate-50 p-4 border border-slate-200 text-xs text-slate-500 italic">
                          Infrastructure capacity details not disclosed by supplier.
                        </div>
                      )}
                    </div>

                    {/* Capabilities */}
                    {supplier.capabilities && supplier.capabilities.length > 0 && (
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                          <ShieldCheck className="w-4.5 h-4.5 text-primary-600" /> Capabilities & Specializations
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          {supplier.capabilities.map((cap: any, i: number) => (
                            <Badge key={i} variant="primary" className="rounded-none text-xs px-2.5 py-1">
                              {typeof cap === 'string' ? cap : cap.name || 'Capability'}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 2. Products Tab */}
                {activeTab === 'products' && (
                  <div>
                    {productsLoading ? (
                      <div className="workspace-product-list grid sm:grid-cols-2 gap-4">
                        {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 w-full" />)}
                      </div>
                    ) : supplierProducts.length === 0 ? (
                      <div className="text-center py-12">
                        <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                        <p className="text-slate-500 text-sm">No products listed by this supplier yet.</p>
                      </div>
                    ) : (
                      <div className="grid sm:grid-cols-2 gap-4">
                        {supplierProducts.map((p: any) => (
                          <Link key={p.id} href={`/product/${p.id}`}>
                            <Card hover padding={false} className="flex gap-3.5 p-3 rounded-none border border-slate-200 bg-white h-full justify-between items-stretch">
                              <div className="flex gap-3">
                                <div className="w-16 h-16 bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                                  {p.images?.[0]?.url ? (
                                    <img src={p.images[0].url} alt={p.name} className="w-full h-full object-contain" />
                                  ) : (
                                    <Package className="w-6 h-6 text-slate-300" />
                                  )}
                                </div>
                                <div className="min-w-0 flex flex-col justify-between">
                                  <div>
                                    <p className="font-bold text-slate-900 text-xs line-clamp-2 leading-tight">{p.name}</p>
                                    <p className="text-[10px] text-slate-400 mt-1 truncate">MOQ: {p.moq || p.min_order_quantity || 'N/A'} {p.moq_unit || ''}</p>
                                    <div className="flex items-center gap-1.5 mt-1 text-[9px] text-slate-550 font-mono">
                                      <span className="truncate max-w-[120px]">ID: {p.id}</span>
                                      <button
                                        onClick={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          navigator.clipboard.writeText(p.id);
                                          toast.success('Product ID copied to clipboard');
                                        }}
                                        className="text-primary-600 hover:text-primary-700 hover:underline font-bold font-sans text-[8px] uppercase shrink-0"
                                      >
                                        Copy
                                      </button>
                                    </div>
                                    {(() => {
                                      const locIds = p.locations || [];
                                      if (locIds.length === 0) return null;
                                      const names: string[] = [];
                                      const displayAddresses = [...(supplier.addresses || [])];
                                      locIds.forEach((locId: string) => {
                                        if (locId === 'hq-virtual') {
                                          names.push('HQ');
                                          return;
                                        }
                                        const addr = displayAddresses.find((a: any) => a.id === locId);
                                        if (addr) {
                                          names.push(addr.city || addr.address_type || 'Branch');
                                          return;
                                        }
                                        if (supplier.associated_companies) {
                                          const comp = supplier.associated_companies.find((c: any) => c.id === locId);
                                          if (comp) {
                                            names.push(comp.name);
                                          }
                                        }
                                      });
                                      if (names.length === 0) return null;
                                      return (
                                        <p className="text-[9.5px] text-primary-700 font-bold mt-1.5 flex items-center gap-1">
                                          <MapPin className="w-3 h-3 shrink-0 text-primary-600" />
                                          Stocked: {names.join(', ')}
                                        </p>
                                      );
                                    })()}
                                  </div>
                                </div>
                              </div>
                            </Card>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 3. Certifications & Docs Tab */}
                {activeTab === 'certifications' && (
                  <div className="space-y-6">
                    {/* Certifications list */}
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                        <Award className="w-4.5 h-4.5 text-primary-600" /> Quality Certifications
                      </h3>
                      {supplier.certifications && supplier.certifications.length > 0 ? (
                        <div className="grid sm:grid-cols-2 gap-3.5">
                          {supplier.certifications.map((cert: any) => (
                            <div key={cert.id} className="flex items-start gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-none">
                              <Award className="w-5 h-5 text-success-600 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <p className="font-bold text-slate-800 text-sm truncate">{cert.type || cert.certification_type}</p>
                                <p className="text-xs text-slate-500 mt-1 font-mono">No: {cert.number || cert.certification_number || 'N/A'}</p>
                                <p className="text-[10px] text-slate-400 mt-1">
                                  Issued by {cert.issuing_body || 'Accredited Body'}
                                </p>
                                {cert.document_url && (
                                  <a href={cert.document_url} target="_blank" rel="noopener noreferrer" className="text-[10px] text-primary-600 hover:underline mt-2 inline-flex items-center gap-1 font-semibold">
                                    <Download className="w-3 h-3" /> View Certificate Document
                                  </a>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="bg-slate-50 p-4 border border-slate-200 text-xs text-slate-500 italic">
                          No certifications listed.
                        </div>
                      )}
                    </div>

                    {/* Public Documents list */}
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                        <FileCheck className="w-4.5 h-4.5 text-primary-600" /> Public SCM Brochures & Audits
                      </h3>
                      {supplier.documents && supplier.documents.length > 0 ? (
                        <div className="space-y-2">
                          {supplier.documents.map((doc: any) => (
                            <div key={doc.id} className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-none text-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <FileCheck className="w-4.5 h-4.5 text-slate-400 shrink-0" />
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-800 truncate">{doc.document_name || 'SCM Document'}</p>
                                  <p className="text-[10px] text-slate-400 mt-0.5 capitalize">{doc.document_type} &bull; {formatDecimal(doc.file_size_mb, 1) === 'N/A' ? 'N/A' : `${formatDecimal(doc.file_size_mb, 1)} MB`}</p>
                                </div>
                              </div>
                              {doc.document_url && (
                                <a href={doc.document_url} target="_blank" rel="noopener noreferrer">
                                  <Button variant="outline" size="sm" className="rounded-none shrink-0" leftIcon={<Download className="w-3.5 h-3.5" />}>
                                    Download
                                  </Button>
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="bg-slate-50 p-4 border border-slate-200 text-xs text-slate-500 italic">
                          No public documents available for download.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 4. Reviews Tab */}
                {activeTab === 'reviews' && (
                  <div className="space-y-6">
                    {/* Reviews list */}
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm mb-4 border-b border-slate-100 pb-2">
                        Customer Reviews & Ratings ({supplier.reviews?.length || 0})
                      </h3>
                      {supplier.reviews && supplier.reviews.length > 0 ? (
                        <div className="space-y-3.5">
                          {supplier.reviews.map((review: any) => (
                            <div key={review.id} className="p-4 bg-slate-50 border border-slate-200 rounded-none text-xs">
                              <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
                                <div className="flex items-center gap-2">
                                  <div className="flex shrink-0">
                                    {Array.from({ length: 5 }).map((_, i) => (
                                      <Star
                                        key={i}
                                        className={`w-3.5 h-3.5 ${i < review.rating ? 'text-amber-500 fill-current' : 'text-slate-300'}`}
                                      />
                                    ))}
                                  </div>
                                  <span className="font-bold text-slate-800">{review.title || 'Review'}</span>
                                </div>
                                <span className="text-[10px] text-slate-400 font-medium">
                                  {review.created_at ? new Date(review.created_at).toLocaleDateString() : ''}
                                </span>
                              </div>
                              <p className="text-slate-600 leading-relaxed mb-2">{review.comment}</p>
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-400 pt-1 border-t border-slate-100/50">
                                <User className="w-3 h-3 text-slate-300" /> Reviewed by <span className="font-semibold text-slate-500">{review.reviewer_name || 'Anonymous Buyer'}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="bg-slate-50 p-6 border border-slate-200 text-center text-xs text-slate-500 italic rounded-none">
                          No reviews submitted yet for this supplier organization.
                        </div>
                      )}
                    </div>

                    {/* Add Review Form */}
                    <div className="border-t border-slate-200 pt-5">
                      <h4 className="font-bold text-slate-900 text-sm mb-3">Submit a Review</h4>
                      {!isAuthenticated && (
                        <p className="mb-3 text-xs text-slate-500">
                          Please{' '}
                          <Link href="/login" className="font-semibold text-primary-600 hover:underline">
                            sign in
                          </Link>{' '}
                          to submit a review. New reviews are moderated before they are published.
                        </p>
                      )}
                      <form onSubmit={handleReviewSubmit} className="space-y-4 max-w-lg">
                        <div>
                          <label className="block text-xs font-semibold text-slate-500 mb-1">Rating</label>
                          <div className="flex gap-1.5 items-center">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <button key={i} type="button" onClick={() => setReviewRating(i + 1)} className="p-0.5 focus:outline-none">
                                <Star className={`w-6 h-6 ${i < reviewRating ? 'text-amber-500 fill-amber-500' : 'text-slate-300'}`} />
                              </button>
                            ))}
                            <span className="text-xs text-slate-400 font-semibold ml-2">({reviewRating} / 5 stars)</span>
                          </div>
                        </div>
                        
                        <Input
                          label="Review Title"
                          placeholder="e.g. Excellent material quality and timeline delivery"
                          value={reviewTitle}
                          onChange={(e) => setReviewTitle(e.target.value)}
                          required
                          className="text-xs"
                        />

                        <Textarea
                          label="Your Comments"
                          placeholder="Please provide detailed feedback on material quality, lead times, communication, pricing, etc."
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          required
                          maxLength={1000}
                          showCount
                          className="text-xs"
                        />

                        <Button type="submit" isLoading={reviewSending} disabled={!isAuthenticated} className="rounded-none w-full sm:w-auto" leftIcon={<CheckCircle2 className="w-4 h-4" />}>
                          Submit Public Review
                        </Button>
                      </form>
                    </div>
                  </div>
                )}

                {/* 5. Contact & Addresses Tab */}
                 {activeTab === 'contact' && (() => {
                   const displayAddresses = [...(supplier.addresses || [])];
                   const hasHq = displayAddresses.some(
                     (a: any) => a.is_primary || a.address_type?.toLowerCase() === 'headquarters' || a.type?.toLowerCase() === 'primary'
                   );
                   if (!hasHq && supplier.latitude && supplier.longitude) {
                     displayAddresses.unshift({
                       id: 'hq-virtual',
                       address_type: 'Headquarters',
                       address_line_1: 'Main Corporate Headquarters',
                       city: supplier.city || 'Primary Location',
                       state: supplier.state || '',
                       country: supplier.country || 'India',
                       pin_code: supplier.pin_code || '',
                       latitude: parseFloat(supplier.latitude),
                       longitude: parseFloat(supplier.longitude),
                       is_primary: true,
                     });
                   }

                    const orgUserContacts = (supplier.org_users || []).map((u: any) => ({
                      id: `org-u-${u.id}`,
                      first_name: u.first_name,
                      last_name: u.last_name,
                      email: u.email,
                      phone: u.phone,
                      mobile: u.phone,
                      designation: u.role ? u.role.split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'Registered Representative',
                      department: u.department || '',
                      is_org_user: true
                    }));
                    const allContacts = (() => {
                      const seen = new Set<string>();
                      return [...(supplier.contacts || []), ...orgUserContacts].filter((c: any) => {
                        const key = c.email || c.id;
                        if (seen.has(key)) return false;
                        seen.add(key);
                        return true;
                      });
                    })();

                   return (
                    <div className="space-y-6">
                      {/* Office Locations & Hubs */}
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                          <MapPin className="w-4.5 h-4.5 text-primary-600" /> Office Locations & Hubs
                        </h3>
                        {displayAddresses.length > 0 ? (
                          <div className="grid sm:grid-cols-2 gap-3.5">
                            {displayAddresses.map((addr: any) => (
                              <div key={addr.id} className="p-4 bg-white border border-slate-200 rounded-none relative">
                                <span className="absolute top-3.5 right-3.5 capitalize px-1.5 py-0.2 bg-slate-100 border border-slate-200 text-slate-500 rounded text-[9px] font-semibold">
                                  {addr.address_type || addr.type || 'branch'}
                                </span>
                                <p className="font-bold text-slate-800 text-sm capitalize">
                                  {addr.city || 'Office Location'}
                                </p>
                                <p className="text-xs text-slate-500 leading-relaxed mt-2">
                                  {addr.address_line_1}
                                  {addr.address_line_2 && `, ${addr.address_line_2}`}
                                </p>
                                <p className="text-xs text-slate-500 mt-1">
                                  {addr.city}, {addr.state} - {addr.pin_code}
                                </p>
                                <p className="text-xs font-semibold text-slate-600 mt-1.5">
                                  {addr.country}
                                </p>
                                {addr.is_primary && (
                                  <Badge variant="success" className="rounded-none mt-2.5 text-[8.5px] py-0 px-1.5">Headquarters</Badge>
                                )}
                                {addr.latitude && addr.longitude && (
                                  <div className="mt-3.5 pt-2.5 border-t border-slate-100">
                                    <Link
                                      href={`/workspace/geo?lat=${addr.latitude}&lng=${addr.longitude}&name=${encodeURIComponent(supplier.company_name + ' - ' + (addr.city || 'Office'))}`}
                                      className="inline-flex items-center gap-1 text-xs text-indigo-650 hover:underline font-bold"
                                    >
                                      <Globe className="w-3.5 h-3.5 shrink-0" /> {Number(addr.latitude).toFixed(5)}°N, {Number(addr.longitude).toFixed(5)}°E (Locate on Map)
                                    </Link>
                                  </div>
                                )}
                                {(() => {
                                  const targetId = addr.id || (addr.is_primary ? 'hq-virtual' : '');
                                  const branchProducts = supplierProducts.filter((p: any) =>
                                    p.locations?.includes(targetId)
                                  );
                                  if (branchProducts.length === 0) return null;
                                  return (
                                    <div className="mt-3 pt-3 border-t border-slate-100">
                                      <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Products stocked here:</p>
                                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                                        {branchProducts.map((p: any) => (
                                          <Link key={p.id} href={`/product/${p.id}`}>
                                            <Badge variant="primary" className="rounded-none text-[9.5px] py-0.5 px-2 hover:bg-primary-100 cursor-pointer">
                                              {p.name}
                                            </Badge>
                                          </Link>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })()}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="bg-slate-50 p-4 border border-slate-200 text-xs text-slate-500 italic">
                            Location addresses details not populated.
                          </div>
                        )}
                      </div>

                      {/* Associated Branches / Sub-Companies */}
                      {supplier.associated_companies && supplier.associated_companies.length > 0 && (
                        <div className="mt-6 border-t border-slate-100 pt-5">
                          <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                            <Globe className="w-4.5 h-4.5 text-primary-600" /> Associated Branch Sites & Subsidiaries
                          </h3>
                          <div className="grid sm:grid-cols-2 gap-3.5">
                            {supplier.associated_companies.map((comp: any) => (
                              <div key={comp.id} className="p-4 bg-white border border-slate-200 rounded-none relative">
                                <span className="absolute top-3.5 right-3.5 px-1.5 py-0.2 bg-indigo-50 border border-indigo-100 text-indigo-650 rounded text-[9px] font-semibold uppercase">
                                  Branch Site
                                </span>
                                <p className="font-bold text-slate-800 text-sm">
                                  {comp.name}
                                </p>
                                {comp.location_name && (
                                  <p className="text-xs text-slate-500 leading-relaxed mt-2">
                                    <span className="font-medium text-slate-400">Location:</span> {comp.location_name}
                                  </p>
                                )}
                                {comp.latitude && comp.longitude ? (
                                  <Link
                                    href={`/workspace/geo?lat=${comp.latitude}&lng=${comp.longitude}&name=${encodeURIComponent(comp.name)}`}
                                    className="inline-flex items-center gap-1 mt-3 text-xs text-indigo-650 hover:underline font-bold"
                                  >
                                    <Globe className="w-3.5 h-3.5 shrink-0" /> {Number(comp.latitude).toFixed(5)}°N, {Number(comp.longitude).toFixed(5)}°E (Locate on Map)
                                  </Link>
                                ) : (
                                  <p className="text-[10px] text-slate-400 italic mt-3">No coordinates set</p>
                                )}
                                {(() => {
                                  const branchProducts = supplierProducts.filter((p: any) =>
                                    p.locations?.includes(comp.id)
                                  );
                                  if (branchProducts.length === 0) return null;
                                  return (
                                    <div className="mt-3 pt-3 border-t border-slate-100">
                                      <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Products stocked here:</p>
                                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                                        {branchProducts.map((p: any) => (
                                          <Link key={p.id} href={`/product/${p.id}`}>
                                            <Badge variant="primary" className="rounded-none text-[9.5px] py-0.5 px-2 hover:bg-primary-100 cursor-pointer">
                                              {p.name}
                                            </Badge>
                                          </Link>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })()}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Contacts Directory */}
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                          <User className="w-4.5 h-4.5 text-primary-600" /> SCM Directory & Contacts
                        </h3>
                        {allContacts.length > 0 ? (
                          <div className="grid sm:grid-cols-2 gap-3.5">
                            {allContacts.map((contact: any) => (
                              <div key={contact.id} className="p-4 bg-slate-50 border border-slate-200 rounded-none relative">
                                {contact.is_org_user && (
                                  <Badge variant="primary" className="rounded-none absolute top-3.5 right-3.5 text-[8.5px] py-0 px-1.5 font-bold">
                                    Verified Profile
                                  </Badge>
                                )}
                                <p className="font-bold text-slate-800 text-sm">{contact.first_name} {contact.last_name}</p>
                                {contact.designation && (
                                  <p className="text-xs text-slate-500 font-medium mt-0.5">{contact.designation} {contact.department ? `(${contact.department})` : ''}</p>
                                )}
                                <div className="space-y-1 mt-3.5 text-xs text-slate-500">
                                  <a href={`mailto:${contact.email}`} className="flex items-center gap-1.5 text-primary-600 hover:underline">
                                    <Mail className="w-3.5 h-3.5 text-slate-400" /> {contact.email}
                                  </a>
                                  {contact.phone && (
                                    <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-slate-400" /> {contact.phone}</p>
                                  )}
                                  {contact.mobile && !contact.is_org_user && (
                                    <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-slate-400" /> Mob: {contact.mobile}</p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="bg-slate-50 p-4 border border-slate-200 text-xs text-slate-500 italic">
                            No contact directory listed by the supplier.
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* 6. Team Tab */}
                {activeTab === 'team' && (
                  <div className="space-y-6">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                        <User className="w-4.5 h-4.5 text-primary-600" /> Organization Team Representatives
                      </h3>
                      {supplier.org_users && supplier.org_users.length > 0 ? (
                        <div className="grid sm:grid-cols-2 gap-4">
                          {supplier.org_users.map((u: any) => {
                            const userRole = u.role ? u.role.split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'Representative';
                            return (
                              <div key={u.id} className="p-4 bg-slate-50 border border-slate-200 rounded-none flex items-start gap-4 hover:shadow-sm transition-all">
                                <Avatar
                                  src={u.avatar_url ? getFullImageUrl(u.avatar_url) : undefined}
                                  initials={((u.first_name?.[0] || '') + (u.last_name?.[0] || '')).toUpperCase() || 'U'}
                                  size="md"
                                  className="ring-2 ring-indigo-100 shrink-0 rounded-full overflow-hidden"
                                />
                                <div className="min-w-0 flex-grow">
                                  <p className="font-bold text-slate-800 text-sm">{u.first_name} {u.last_name}</p>
                                  <p className="text-xs text-primary-600 font-semibold mt-0.5">{userRole}</p>
                                  {u.department && (
                                    <p className="text-[10px] text-slate-500 font-medium">{u.department} Department</p>
                                  )}
                                  
                                  <div className="space-y-1.5 mt-3 text-xs text-slate-500 border-t border-slate-200/60 pt-2">
                                    <a href={`mailto:${u.email}`} className="flex items-center gap-1.5 text-indigo-650 hover:underline">
                                      <Mail className="w-3.5 h-3.5 text-slate-400" /> {u.email}
                                    </a>
                                    {u.phone && (
                                      <p className="flex items-center gap-1.5 text-slate-600"><Phone className="w-3.5 h-3.5 text-slate-400" /> {u.phone}</p>
                                    )}
                                    {(u.city || u.country) && (
                                      <p className="flex items-center gap-1.5 text-slate-600"><MapPin className="w-3.5 h-3.5 text-slate-400" /> {[u.city, u.country].filter(Boolean).join(', ')}</p>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="bg-slate-50 p-4 border border-slate-200 text-xs text-slate-500 italic">
                          No team representatives listed by the organization.
                        </div>
                      )}
                    </div>
                  </div>
                )}

              </div>
            </Card>
          </div>

          {/* Right Sidebar Section */}
          <div className="space-y-4">
            {/* Contact Card */}
            <Card className="rounded-none border border-slate-200 bg-white">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-primary-600" /> Contact Hub
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                {supplier.website && (
                  <div className="flex items-start gap-2 border-b border-slate-100 pb-3">
                    <Globe className="w-4 h-4 text-slate-400 mt-0.5" />
                    <div>
                      <p className="font-semibold text-slate-500">Official Website</p>
                      <a href={supplier.website.startsWith('http') ? supplier.website : `https://${supplier.website}`} target="_blank" rel="noopener noreferrer"
                        className="text-primary-600 hover:text-primary-700 hover:underline mt-0.5 block break-all font-medium">
                        {supplier.website}
                      </a>
                    </div>
                  </div>
                )}

                {supplier.email && (
                  <div className="flex items-start gap-2 border-b border-slate-100 pb-3">
                    <Mail className="w-4 h-4 text-slate-400 mt-0.5" />
                    <div>
                      <p className="font-semibold text-slate-500">Public Inquiry Email</p>
                      <a href={`mailto:${supplier.email}`} className="text-primary-600 hover:text-primary-700 hover:underline mt-0.5 block break-all font-medium">
                        {supplier.email}
                      </a>
                    </div>
                  </div>
                )}

                {supplier.phone && (
                  <div className="flex items-start gap-2 border-b border-slate-100 pb-3">
                    <Phone className="w-4 h-4 text-slate-400 mt-0.5" />
                    <div>
                      <p className="font-semibold text-slate-500">Direct SCM Hotline</p>
                      <p className="text-slate-800 font-bold mt-0.5 font-mono">{supplier.phone}</p>
                    </div>
                  </div>
                )}

                {/* Social links */}
                {supplier.social_links && Object.values(supplier.social_links).some(Boolean) && (
                  <div>
                    <p className="font-semibold text-slate-500 mb-2">Social Channels</p>
                    <div className="flex gap-2">
                      {supplier.social_links.linkedin && (
                        <a href={supplier.social_links.linkedin} target="_blank" rel="noopener noreferrer" className="h-7 w-7 bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 hover:text-primary-600" title="LinkedIn">
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                            <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.779-1.75-1.75s.784-1.75 1.75-1.75 1.75.779 1.75 1.75-.784 1.75-1.75 1.75zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
                          </svg>
                        </a>
                      )}
                      {supplier.social_links.twitter && (
                        <a href={supplier.social_links.twitter} target="_blank" rel="noopener noreferrer" className="h-7 w-7 bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 hover:text-primary-600" title="Twitter">
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                            <path d="M24 4.557c-.883.392-1.832.656-2.828.775 1.017-.609 1.798-1.574 2.165-2.724-.951.564-2.005.974-3.127 1.195-.897-.957-2.178-1.555-3.594-1.555-3.179 0-5.515 2.966-4.797 6.045-4.091-.205-7.719-2.165-10.148-5.144-1.29 2.213-.669 5.108 1.523 6.574-.806-.026-1.566-.247-2.229-.616-.054 2.281 1.581 4.415 3.949 4.89-.693.188-1.452.232-2.224.084.626 1.956 2.444 3.379 4.6 3.419-2.07 1.623-4.678 2.348-7.29 2.04 2.179 1.397 4.768 2.212 7.548 2.212 9.142 0 14.307-7.721 13.995-14.646.962-.695 1.797-1.562 2.457-2.549z"/>
                          </svg>
                        </a>
                      )}
                      {supplier.social_links.facebook && (
                        <a href={supplier.social_links.facebook} target="_blank" rel="noopener noreferrer" className="h-7 w-7 bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 hover:text-primary-600" title="Facebook">
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                            <path d="M9 8h-3v4h3v12h5v-12h3.642l.358-4h-4v-1.667c0-.955.192-1.333 1.115-1.333h2.885v-5h-3.808c-3.596 0-5.192 1.583-5.192 4.615v3.385z"/>
                          </svg>
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Quick Inquiry Card */}
            <Card className="rounded-none border border-slate-200 bg-white">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Send className="w-4 h-4 text-primary-600" /> Send Product Inquiry
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <Input
                    label="Subject"
                    placeholder="e.g. Bulk copper sheet sourcing request"
                    value={inquirySubject}
                    onChange={(e) => setInquirySubject(e.target.value)}
                    leftIcon={<MessageSquare className="w-4 h-4" />}
                    className="text-xs"
                  />
                  <Textarea
                    label="Requirements Details"
                    placeholder="Provide details on quantity, packaging, specifications, and delivery timelines..."
                    value={inquiryMessage}
                    onChange={(e) => setInquiryMessage(e.target.value)}
                    showCount
                    maxLength={1000}
                    className="text-xs min-h-[96px]"
                  />
                  <Button
                    className="w-full rounded-none"
                    onClick={sendInquiry}
                    isLoading={inquirySending}
                    leftIcon={<Send className="w-4 h-4" />}
                  >
                    Transmit Inquiry
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <PublicFooter />
    </div>
  );
}
