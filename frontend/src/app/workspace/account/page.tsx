'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Award,
  FileText,
  MapPin,
  Plus,
  Edit,
  Trash2,
  Globe,
  Clock,
  AlertCircle,
  ExternalLink,
  ShieldAlert,
  Shield,
  Navigation,
} from '@/components/icons/lucide-fallback';
import { COUNTRY_CODES } from '@/lib/country-codes';
import { formatRoleLabel } from '@/lib/role-labels';
import type { UserLocation } from '@/lib/types';
import { apiGet, apiPost, apiPut, apiDelete, apiUpload, apiErrorMessage } from '@/lib/api';
import { Card, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs } from '@/components/ui/tabs';
import { Modal } from '@/components/ui/modal';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { notifyAccountKindChanged, useAccountKind } from '@/components/account-kind-provider';
import { getAvatarGradient, getFullImageUrl } from '@/lib/utils';
import {
  markSellerOnboardingNotificationsRead,
  SELLER_COMPANY_NOTIFICATION,
} from '@/lib/seller-onboarding';
import { useSearchParams, useRouter } from 'next/navigation';

const accountTabs = [
  { id: 'profile', label: 'User Profile' },
  { id: 'business', label: 'Business Identity' },
  { id: 'registrations', label: 'Tax & Registrations' },
  { id: 'locations', label: 'Office Locations' },
  { id: 'certifications', label: 'Certifications' },
  { id: 'documents', label: 'SCM Documents' },
  { id: 'team', label: 'Team' },
];

const BUSINESS_IDENTITY_DRAFT_KEY = 'indnet_business_identity_draft';
const COMPANY_INIT_DRAFT_KEY = 'indnet_company_init_draft';
const CONTINUE_TO_LISTING_KEY = 'indnet_after_company_registration';

/** Accept "company.com" and store a real URL; never duplicate a scheme. */
function normalizeWebsite(value: string): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) return raw;
  return `https://${raw.replace(/^\/+/, '')}`;
}

/** Split a stored "+91 98765 43210" into a dial code and local number. */
function splitPhone(value: string): { code: string; local: string } {
  const raw = String(value || '').trim();
  const match = [...COUNTRY_CODES]
    .filter((country) => country.code && raw.startsWith(country.code))
    .sort((a, b) => b.code.length - a.code.length)[0];
  if (match) {
    return { code: match.code, local: raw.slice(match.code.length).trim() };
  }
  if (raw.startsWith('+')) return { code: '+91', local: raw.slice(1).trim() };
  return { code: '+91', local: raw };
}

/** The profile stores one phone column, so the dial code joins the number. */
function combinePhone(code: string, local: string): string {
  const number = String(local || '').trim();
  if (!number) return '';
  if (number.startsWith('+')) return number;
  return `${code || '+91'} ${number}`.trim();
}

interface BusinessIdentityDraft {
  fields: Record<string, string>;
  latitude: string;
  longitude: string;
  logoUrl: string;
  associatedCompanies: any[];
}

export default function AccountPage() {
  const { user, updateUser } = useAuthStore();
  const { isPersonal } = useAccountKind();
  const searchParams = useSearchParams();
  const router = useRouter();
  
  // Tab and loading states
  const [activeTab, setActiveTab] = useState('profile');
  const [profile, setProfile] = useState<Record<string, any> | null>(null);
  const [profileSetup, setProfileSetup] = useState<any>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const businessIdentityFormRef = useRef<HTMLFormElement>(null);
  const [businessIdentityDraft, setBusinessIdentityDraft] =
    useState<Record<string, string> | null>(null);
  const [verificationSending, setVerificationSending] = useState(false);
  const profileRequired = searchParams.get('profile') === 'required';
  const profilePhone = splitPhone(profile?.phone || '');
  const shouldContinueToListing = () => {
    if (searchParams.get('next') === 'listing') return true;
    try {
      return sessionStorage.getItem(CONTINUE_TO_LISTING_KEY) === 'listing';
    } catch {
      return false;
    }
  };

  useEffect(() => {
    if (searchParams.get('tab') === 'business') {
      setActiveTab('business');
    }
    if (searchParams.get('next') === 'listing') {
      try {
        sessionStorage.setItem(CONTINUE_TO_LISTING_KEY, 'listing');
      } catch {
        // Continue with the query parameter even when storage is unavailable.
      }
    }
  }, [searchParams]);

  // Personal accounts only need their own profile and the registration tab.
  // Tax, locations, certifications, documents and team unlock with a company.
  const visibleAccountTabs = React.useMemo(
    () =>
      isPersonal
        ? accountTabs.filter(
            (tab) => tab.id === 'profile' || tab.id === 'business',
          )
        : accountTabs,
    [isPersonal],
  );

  useEffect(() => {
    if (!isPersonal) return;
    if (activeTab === 'profile' || activeTab === 'business') return;
    setActiveTab('business');
  }, [isPersonal, activeTab]);
  
  // Personal profile states
  const [avatarUrl, setAvatarUrl] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [userLocations, setUserLocations] = useState<UserLocation[]>([]);

  useEffect(() => {
    const savedCode = (user as any)?.country_code;
    if (savedCode) setCountryCode(savedCode);
  }, [user?.id, (user as any)?.country_code]);

  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant?: 'danger' | 'warning' | 'info';
    onConfirm: () => void | Promise<void>;
  } | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<UserLocation | null>(null);

  // User Location Form inputs controlled states
  const [userLocLabel, setUserLocLabel] = useState('');
  const [userLocAddress, setUserLocAddress] = useState('');
  const [userLocCity, setUserLocCity] = useState('');
  const [userLocState, setUserLocState] = useState('');
  const [userLocCountry, setUserLocCountry] = useState('India');
  const [userLocPinCode, setUserLocPinCode] = useState('');
  const [userLocLat, setUserLocLat] = useState('');
  const [userLocLng, setUserLocLng] = useState('');

  useEffect(() => {
    if (editingLocation) {
      setUserLocLabel(editingLocation.label || '');
      setUserLocAddress(editingLocation.address || '');
      setUserLocCity(editingLocation.city || '');
      setUserLocState(editingLocation.state || '');
      setUserLocCountry(editingLocation.country || 'India');
      setUserLocPinCode(editingLocation.pin_code || '');
      setUserLocLat(editingLocation.latitude !== undefined && editingLocation.latitude !== null ? String(editingLocation.latitude) : '');
      setUserLocLng(editingLocation.longitude !== undefined && editingLocation.longitude !== null ? String(editingLocation.longitude) : '');
    } else {
      setUserLocLabel('');
      setUserLocAddress('');
      setUserLocCity('');
      setUserLocState('');
      setUserLocCountry('India');
      setUserLocPinCode('');
      setUserLocLat('');
      setUserLocLng('');
    }
  }, [editingLocation]);

  // Coordinates and logo upload states
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoUploading, setLogoUploading] = useState(false);
  const [hasPickedFromUrl, setHasPickedFromUrl] = useState(false);

  // Associated multiple companies states
  const [associatedCompanies, setAssociatedCompanies] = useState<any[]>([]);
  const [associatedModalOpen, setAssociatedModalOpen] = useState(false);
  const [editingCompanyIndex, setEditingCompanyIndex] = useState<number | 'new' | null>(null);
  const [associatedName, setAssociatedName] = useState('');
  const [associatedLocationName, setAssociatedLocationName] = useState('');
  const [associatedLat, setAssociatedLat] = useState('');
  const [associatedLng, setAssociatedLng] = useState('');

  const isPremium = profile?.is_premium;
  const addressesCount = profile?.addresses?.length || 0;
  const canAddAddress = isPremium || addressesCount < 1;

  const associatedCount = associatedCompanies.length;
  const canAddAssociated = isPremium || associatedCount < 1;

  // Team management states
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [teamLoading, setTeamLoading] = useState(false);

  // Modals management state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState<'address' | 'certification' | 'document'>('address');
  const [editTarget, setEditTarget] = useState<any>(null); // if null, we are adding; else editing

  const loadTeamEcosystem = async () => {
    setTeamLoading(true);
    try {
      // `/auth/invitations` is admin-only, and this tab is open to every team
      // member. With Promise.all that 403 rejected the whole call and the users
      // and teams lists — which had succeeded — never rendered either.
      const [membersResult, teamsResult, invitationsResult] =
        await Promise.allSettled([
          apiGet<any[]>('/private/iam/users'),
          apiGet<any[]>('/private/iam/teams'),
          apiGet<any[]>('/auth/invitations'),
        ]);

      const failed: string[] = [];

      if (membersResult.status === 'fulfilled') {
        setTeamMembers(membersResult.value || []);
      } else {
        setTeamMembers([]);
        failed.push('members');
      }

      if (teamsResult.status === 'fulfilled') {
        setTeams(teamsResult.value || []);
      } else {
        setTeams([]);
        failed.push('teams');
      }

      if (invitationsResult.status === 'fulfilled') {
        setInvitations(invitationsResult.value || []);
      } else {
        // Not an error for members without the admin role: hide the section.
        setInvitations([]);
      }

      if (failed.length) {
        toast.error(`Failed to load team ${failed.join(' and ')}`);
      }
    } catch {
      toast.error('Failed to load team ecosystem');
    } finally {
      setTeamLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'team') {
      loadTeamEcosystem();
    }
  }, [activeTab]);

  // =============================================
  // DATA FETCHING & INITIALIZATION
  // =============================================

  // Fetch full company profile (including addresses, certs, documents, etc.)
  const fetchCompanyProfile = async () => {
    setProfileLoading(true);
    try {
      const [data, setup] = await Promise.all([
        apiGet<any>('/me/profile'),
        apiGet<any>('/me/profile/setup-status'),
      ]);
      setProfile(data);
      setProfileSetup(setup);
    } catch (error) {
      // If profile doesn't exist, we keep profile state as null to show initialization CTA
      setProfile(null);
      toast.error(apiErrorMessage(error, 'Could not load your business profile'));
    } finally {
      setProfileLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      setAvatarUrl(user.avatar_url || '');
      setCountryCode(user.country_code || '+91');
      setUserLocations(user.locations || []);
      fetchCompanyProfile();
    }
  }, [user]);

  useEffect(() => {
    if (profile) {
      if (!hasPickedFromUrl) {
        setLatitude(profile.latitude !== undefined && profile.latitude !== null ? String(profile.latitude) : '');
        setLongitude(profile.longitude !== undefined && profile.longitude !== null ? String(profile.longitude) : '');
        setLogoUrl(profile.logo_url || '');
        setAssociatedCompanies(profile.associated_companies || []);
      }
    }
  }, [profile, hasPickedFromUrl]);

  useEffect(() => {
    if (!businessIdentityDraft || profileLoading || activeTab !== 'business') return;
    const form = businessIdentityFormRef.current;
    if (!form) return;

    for (const [name, value] of Object.entries(businessIdentityDraft)) {
      const field = form.elements.namedItem(name) as HTMLInputElement | null;
      if (field && 'value' in field) field.value = value;
    }
    setBusinessIdentityDraft(null);
  }, [businessIdentityDraft, profileLoading, activeTab, profile]);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) {
      setActiveTab(tabParam);
    }

    const latParam = searchParams.get('lat');
    const lngParam = searchParams.get('lng');
    const indexParam = searchParams.get('companyIndex');
    const restoreDraft = searchParams.get('restoreDraft') === '1';

    if (indexParam && ((latParam && lngParam) || restoreDraft)) {
      // Clean query parameters from URL
      const url = new URL(window.location.href);
      url.searchParams.delete('lat');
      url.searchParams.delete('lng');
      url.searchParams.delete('companyIndex');
      url.searchParams.delete('restoreDraft');
      window.history.replaceState({}, '', url.pathname + url.search);

      // Restore temp form values from localStorage
      const tempFormStr = localStorage.getItem('temp_company_form');
      let tempForm: any = null;
      if (tempFormStr) {
        try {
          tempForm = JSON.parse(tempFormStr);
          localStorage.removeItem('temp_company_form');
        } catch {
          // ignore
        }
      }

      if (indexParam.startsWith('user-loc-')) {
        const tempUserLocFormStr = localStorage.getItem('temp_user_location_form');
        let tempUserLocForm: any = null;
        if (tempUserLocFormStr) {
          try {
            tempUserLocForm = JSON.parse(tempUserLocFormStr);
            localStorage.removeItem('temp_user_location_form');
          } catch {}
        }
        const indexId = indexParam.replace('user-loc-', '');
        const restoredLat = latParam || tempUserLocForm?.latitude || '';
        const restoredLng = lngParam || tempUserLocForm?.longitude || '';
        
        setUserLocLabel(tempUserLocForm?.label || '');
        setUserLocAddress(tempUserLocForm?.address || '');
        setUserLocCity(tempUserLocForm?.city || '');
        setUserLocState(tempUserLocForm?.state || '');
        setUserLocCountry(tempUserLocForm?.country || 'India');
        setUserLocPinCode(tempUserLocForm?.pin_code || '');
        setUserLocLat(restoredLat);
        setUserLocLng(restoredLng);
        
        setEditingLocation({
          id: indexId,
          label: tempUserLocForm?.label || '',
          address: tempUserLocForm?.address || '',
          city: tempUserLocForm?.city || '',
          state: tempUserLocForm?.state || '',
          country: tempUserLocForm?.country || 'India',
          pin_code: tempUserLocForm?.pin_code || '',
          latitude: restoredLat ? parseFloat(restoredLat) : undefined,
          longitude: restoredLng ? parseFloat(restoredLng) : undefined,
        });
        setLocationModalOpen(true);
        toast.success(
          latParam && lngParam
            ? `User location coordinates set to: ${latParam}, ${lngParam}`
            : 'Your location form details were restored.',
        );
      } else if (indexParam === 'init-profile') {
        let initDraft: Record<string, string> | null = null;
        try {
          const rawDraft = sessionStorage.getItem(COMPANY_INIT_DRAFT_KEY);
          if (rawDraft) initDraft = JSON.parse(rawDraft);
        } catch {
          toast.error('Could not restore the unsaved company details');
        }
        try {
          sessionStorage.removeItem(COMPANY_INIT_DRAFT_KEY);
        } catch {}
        if (initDraft) {
          setInitCompanyName(initDraft.companyName || '');
          setInitCompanyType(initDraft.companyType || '');
          setInitWebsite(initDraft.website || '');
          setInitPhone(initDraft.phone || '');
          setInitPhoneCode(initDraft.phoneCode || '+91');
          setInitEmail(initDraft.email || '');
          setInitCountry(initDraft.country || 'India');
          setInitFoundedYear(initDraft.foundedYear || '');
          setInitEmployeeCountRange(initDraft.employeeCountRange || '');
          setInitRevenueRange(initDraft.revenueRange || '');
          setInitEstablishmentNature(initDraft.establishmentNature || '');
          setInitOffersLogistics(initDraft.offersLogistics || '');
          setInitDescription(initDraft.description || '');
          setInitLogoUrl(initDraft.logoUrl || '');
        }
        setInitLatitude(latParam || initDraft?.latitude || '');
        setInitLongitude(lngParam || initDraft?.longitude || '');
        setActiveTab('business');
        toast.success(
          latParam && lngParam
            ? `Headquarters set to: ${latParam}, ${lngParam}. Your unsaved company details were restored.`
            : 'Your unsaved company details were restored.',
        );
      } else if (indexParam === 'profile') {
        let businessDraft: BusinessIdentityDraft | null = null;
        try {
          const rawDraft = sessionStorage.getItem(BUSINESS_IDENTITY_DRAFT_KEY);
          if (rawDraft) businessDraft = JSON.parse(rawDraft) as BusinessIdentityDraft;
        } catch {
          toast.error('Could not restore the unsaved Business Identity draft');
        }
        try {
          sessionStorage.removeItem(BUSINESS_IDENTITY_DRAFT_KEY);
        } catch {}

        if (businessDraft) {
          setBusinessIdentityDraft(businessDraft.fields || {});
          setLogoUrl(businessDraft.logoUrl || '');
          setAssociatedCompanies(businessDraft.associatedCompanies || []);
          setLatitude(businessDraft.latitude || '');
          setLongitude(businessDraft.longitude || '');
        }
        if (latParam && lngParam) {
          setLatitude(latParam);
          setLongitude(lngParam);
        }
        setHasPickedFromUrl(true);
        toast.success(
          latParam && lngParam
            ? `HQ location set to: ${latParam}, ${lngParam}. Your unsaved form details were restored.`
            : 'Your unsaved Business Identity details were restored.',
        );
      } else if (indexParam === 'new') {
        setAssociatedLat(latParam || tempForm?.latitude || '');
        setAssociatedLng(lngParam || tempForm?.longitude || '');
        if (tempForm) {
          setAssociatedName(tempForm.name || '');
          setAssociatedLocationName(tempForm.location_name || '');
        }
        setEditingCompanyIndex('new');
        setAssociatedModalOpen(true);
        toast.success(
          latParam && lngParam
            ? `New location set to: ${latParam}, ${lngParam}`
            : 'Your company location form details were restored.',
        );
      } else {
        const idx = parseInt(indexParam, 10);
        if (!isNaN(idx)) {
          setAssociatedLat(latParam || tempForm?.latitude || '');
          setAssociatedLng(lngParam || tempForm?.longitude || '');
          if (tempForm) {
            setAssociatedName(tempForm.name || '');
            setAssociatedLocationName(tempForm.location_name || '');
          }
          setEditingCompanyIndex(idx);
          setAssociatedModalOpen(true);
          toast.success(
            latParam && lngParam
              ? `Company #${idx + 1} coordinates set to: ${latParam}, ${lngParam}`
              : 'Your company location form details were restored.',
          );
        }
      }
    }
  }, [searchParams]);

  const handlePersonalProfileSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data: any = Object.fromEntries(fd);
    data.avatar_url = avatarUrl;
    data.country_code = countryCode;
    data.locations = userLocations;
    try { 
      const res = await apiPost<{ message: string; user: any }>('/auth/update-profile', data);
      if (res.user) {
        updateUser(res.user);
      }
      if (profileRequired) {
        router.replace('/workspace/account?tab=profile');
      }
      toast.success('Personal profile updated successfully'); 
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update personal profile'));
    }
  };

  const handleSendVerification = async () => {
    if (verificationSending) return;
    setVerificationSending(true);
    try {
      const result = await apiPost<{ message?: string; verified?: boolean }>(
        '/auth/resend-verification',
      );
      if (result?.verified) {
        if (user) updateUser({ ...(user as any), email_verified: true });
        toast.success('Email is already verified');
        return;
      }
      toast.success(result?.message || 'Verification link sent');
    } catch (error) {
      toast.error(
        apiErrorMessage(error, 'Could not send the verification link'),
      );
    } finally {
      setVerificationSending(false);
    }
  };

  const handleAddLocation = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const latStr = fd.get('loc_latitude') as string;
    const lngStr = fd.get('loc_longitude') as string;
    const loc: UserLocation = {
      id: editingLocation?.id || Math.random().toString(36).substring(2, 11),
      label: fd.get('loc_label') as string,
      address: fd.get('loc_address') as string,
      city: fd.get('loc_city') as string,
      state: fd.get('loc_state') as string,
      country: fd.get('loc_country') as string,
      pin_code: (fd.get('loc_pin_code') as string) || undefined,
      latitude: latStr ? parseFloat(latStr) : undefined,
      longitude: lngStr ? parseFloat(lngStr) : undefined,
    };
    const exists = userLocations.some(l => l.id === loc.id);
    if (exists) {
      setUserLocations(prev => prev.map(l => l.id === loc.id ? loc : l));
      toast.success('Location updated. Click "Update Personal Info" to save.');
    } else {
      setUserLocations(prev => [...prev, loc]);
      toast.success('Location added. Click "Update Personal Info" to save.');
    }
    setLocationModalOpen(false);
    setEditingLocation(null);
  };

  const handleDeleteLocation = (id: string) => {
    const location = userLocations.find((item) => item.id === id);
    setPendingConfirm({
      title: 'Remove this location?',
      message: `${location?.label || 'This delivery address'} will be removed from your personal profile. Click "Update Personal Info" afterwards to save the change.`,
      confirmLabel: 'Remove location',
      variant: 'danger',
      onConfirm: () => {
        setUserLocations((prev) => prev.filter((item) => item.id !== id));
        setPendingConfirm(null);
        toast.success('Location removed. Click "Update Personal Info" to save.');
      },
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('File size exceeds 2MB limit');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setAvatarUrl(event.target.result as string);
      }
    };
    reader.readAsDataURL(file);
  };

  // Initialize corporate company profile (also upgrades personal org to real company)
  const [initCompanyName, setInitCompanyName] = useState('');
  const [initCompanyType, setInitCompanyType] = useState('');
  const [initWebsite, setInitWebsite] = useState('');
  const [initPhone, setInitPhone] = useState('');
  const [initPhoneCode, setInitPhoneCode] = useState('+91');
  const [initEmail, setInitEmail] = useState('');
  const [initCountry, setInitCountry] = useState('India');
  const [initFoundedYear, setInitFoundedYear] = useState('');
  const [initEmployeeCountRange, setInitEmployeeCountRange] = useState('');
  const [initRevenueRange, setInitRevenueRange] = useState('');
  const [initEstablishmentNature, setInitEstablishmentNature] = useState('');
  const [initOffersLogistics, setInitOffersLogistics] = useState('');
  const [initDescription, setInitDescription] = useState('');
  const [initLogoUrl, setInitLogoUrl] = useState('');
  const [initLogoUploading, setInitLogoUploading] = useState(false);
  const [initLatitude, setInitLatitude] = useState('');
  const [initLongitude, setInitLongitude] = useState('');
  const [initLoading, setInitLoading] = useState(false);

  const handlePickInitCoordinates = () => {
    if (searchParams.get('next') === 'listing') {
      try {
        sessionStorage.setItem(CONTINUE_TO_LISTING_KEY, 'listing');
      } catch {
        // The current URL still carries the registration intent.
      }
    }
    try {
      sessionStorage.setItem(
        COMPANY_INIT_DRAFT_KEY,
        JSON.stringify({
          companyName: initCompanyName,
          companyType: initCompanyType,
          website: initWebsite,
          phone: initPhone,
          phoneCode: initPhoneCode,
          email: initEmail,
          country: initCountry,
          foundedYear: initFoundedYear,
          employeeCountRange: initEmployeeCountRange,
          revenueRange: initRevenueRange,
          establishmentNature: initEstablishmentNature,
          offersLogistics: initOffersLogistics,
          description: initDescription,
          logoUrl: initLogoUrl,
          latitude: initLatitude,
          longitude: initLongitude,
        }),
      );
    } catch {
      toast.error('Could not save a temporary draft for map selection');
      return;
    }
    router.push('/workspace/geo?mode=pick-coordinate&companyIndex=init-profile');
  };

  const companyRegistrationProblems = (values: {
    company_name?: string;
    email?: string;
    phone?: string;
    company_type?: string;
    establishment_nature?: string;
    founded_year?: string | number | null;
    employee_count_range?: string;
    revenue_range?: string;
    description?: string;
    logo_url?: string;
    latitude?: string | number | null;
    longitude?: string | number | null;
    offers_logistics?: boolean;
  }): string[] => {
    const problems: string[] = [];
    const text = (value: unknown) =>
      typeof value === 'string' ? value.trim() : '';
    if (!text(values.company_name)) problems.push('Company name');
    if (!text(values.email)) problems.push('Business email');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text(values.email))) {
      problems.push('a valid business email');
    }
    if (!text(values.phone)) problems.push('Business phone');
    else {
      const digits = text(values.phone).replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 15) {
        problems.push('a valid business phone number');
      }
    }
    if (!text(values.company_type)) problems.push('Company type');
    if (!text(values.establishment_nature)) {
      problems.push('Nature of establishment');
    }
    const currentYear = new Date().getFullYear();
    const foundedYear = Number(values.founded_year);
    if (
      values.founded_year === '' ||
      values.founded_year === null ||
      values.founded_year === undefined ||
      !Number.isFinite(foundedYear) ||
      foundedYear < 1800 ||
      foundedYear > currentYear
    ) {
      problems.push(`Founded year (1800–${currentYear})`);
    }
    if (!text(values.employee_count_range)) problems.push('Employee count range');
    if (!text(values.revenue_range)) problems.push('Annual revenue range');
    if (!text(values.logo_url)) problems.push('Company logo');
    const latitude = Number(values.latitude);
    if (
      values.latitude === '' ||
      values.latitude === null ||
      values.latitude === undefined ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      problems.push('Company latitude');
    }
    const longitude = Number(values.longitude);
    if (
      values.longitude === '' ||
      values.longitude === null ||
      values.longitude === undefined ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      problems.push('Company longitude');
    }
    if (!text(values.description)) problems.push('Company description');
    else if (text(values.description).length < 10) {
      problems.push('Company description (at least 10 characters)');
    }
    if (typeof values.offers_logistics !== 'boolean') {
      problems.push('Logistics services (Yes or No)');
    }
    return problems;
  };

  const handleInitializeProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const companyName = initCompanyName.trim();
    if (companyName.length < 2) {
      toast.error('Please enter a valid company name (at least 2 characters)');
      return;
    }
    const businessPhone = combinePhone(initPhoneCode, initPhone);
    const businessWebsite = normalizeWebsite(initWebsite);
    const offersLogistics =
      initOffersLogistics === 'true'
        ? true
        : initOffersLogistics === 'false'
          ? false
          : undefined;
    const problems = companyRegistrationProblems({
      company_name: companyName,
      email: initEmail,
      phone: businessPhone,
      company_type: initCompanyType,
      establishment_nature: initEstablishmentNature,
      founded_year: initFoundedYear,
      employee_count_range: initEmployeeCountRange,
      revenue_range: initRevenueRange,
      description: initDescription,
      logo_url: initLogoUrl,
      latitude: initLatitude,
      longitude: initLongitude,
      offers_logistics: offersLogistics,
    });
    if (problems.length) {
      toast.error(`Complete all required fields: ${problems.join(', ')}.`);
      return;
    }
    setInitLoading(true);
    try {
      // Create/update company profile with the full mandatory identity. The
      // backend promotes the organisation only after validating everything,
      // so a failed registration cannot leave a half-registered company.
      const data = await apiPut<any>('/me/profile', {
        company_name: companyName,
        company_type: initCompanyType,
        website: businessWebsite || undefined,
        phone: businessPhone,
        email: initEmail,
        country: initCountry,
        founded_year: parseInt(initFoundedYear, 10),
        employee_count_range: initEmployeeCountRange,
        revenue_range: initRevenueRange,
        establishment_nature: initEstablishmentNature,
        offers_logistics: offersLogistics,
        logo_url: initLogoUrl,
        latitude: parseFloat(initLatitude),
        longitude: parseFloat(initLongitude),
        description: initDescription,
      });
      setProfile(data);
      const setupStatus = await apiGet<any>('/me/profile/setup-status');
      setProfileSetup(setupStatus);
      
      // Step 3: Refresh user object
      const updatedUser = await apiGet<any>('/private/iam/users/me');
      if (updatedUser) {
        const newUserObj = {
          ...user,
          ...updatedUser,
          organization_name: updatedUser.organization?.name || updatedUser.organization_name,
        };
        updateUser(newUserObj as any);
      }
      
      // The account just became a company: unlock the company modules without
      // forcing a reload.
      notifyAccountKindChanged('company');
      if (setupStatus?.is_complete) {
        await markSellerOnboardingNotificationsRead([
          SELLER_COMPANY_NOTIFICATION,
        ]);
      }
      toast.success('Company profile created successfully! You can now connect with other companies.');
      if (setupStatus?.is_complete && shouldContinueToListing()) {
        try {
          sessionStorage.removeItem(CONTINUE_TO_LISTING_KEY);
        } catch {
          // Navigation can still continue without clearing the session marker.
        }
        router.replace('/workspace/products?onboarding=listing');
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to initialize business profile'));
    } finally {
      setInitLoading(false);
    }
  };

  // Save General Profile Details (Business Identity & Registrations)
  const handleSaveProfileDetails = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const rawData = Object.fromEntries(fd);
    
    const data: any = {
      ...rawData,
    };

    const phoneCode = String(rawData.phone_country_code || '+91');
    delete data.phone_country_code;
    if (rawData.phone !== undefined) {
      data.phone = combinePhone(phoneCode, String(rawData.phone));
    }
    if (data.website !== undefined) {
      data.website = normalizeWebsite(String(data.website));
    }

    if (latitude !== undefined) data.latitude = latitude ? parseFloat(latitude) : null;
    if (longitude !== undefined) data.longitude = longitude ? parseFloat(longitude) : null;
    if (logoUrl !== undefined) data.logo_url = logoUrl;
    if (associatedCompanies !== undefined) data.associated_companies = associatedCompanies;
    if ('offers_logistics' in data) {
      data.offers_logistics =
        data.offers_logistics === 'on' || data.offers_logistics === 'true';
    }

    // Convert founded_year properly
    if (data.founded_year !== undefined) {
      if (data.founded_year === '' || data.founded_year === null) {
        data.founded_year = null;
      } else {
        const parsed = parseInt(String(data.founded_year), 10);
        data.founded_year = isNaN(parsed) ? null : parsed;
      }
    }

    const problems = companyRegistrationProblems({
      company_name: rawData.company_name as string,
      email: rawData.email as string,
      phone: rawData.phone as string,
      company_type: rawData.company_type as string,
      establishment_nature: rawData.establishment_nature as string,
      founded_year: rawData.founded_year as string,
      employee_count_range: rawData.employee_count_range as string,
      revenue_range: rawData.revenue_range as string,
      description: rawData.description as string,
      logo_url: logoUrl,
      latitude,
      longitude,
      offers_logistics: data.offers_logistics,
    });
    if (problems.length) {
      toast.error(
        `Complete all required company details: ${problems.join(', ')}.`,
      );
      return;
    }

    try {
      const res = await apiPut<any>('/me/profile', data);
      setProfile(res);
      const setupStatus = await apiGet<any>('/me/profile/setup-status');
      setProfileSetup(setupStatus);
      setHasPickedFromUrl(false);
      // Re-resolve the account kind in case this save created the profile.
      notifyAccountKindChanged();
      if (setupStatus?.is_complete) {
        await markSellerOnboardingNotificationsRead([
          SELLER_COMPANY_NOTIFICATION,
        ]);
      }
      toast.success('Business credentials updated successfully');
      if (setupStatus?.is_complete && shouldContinueToListing()) {
        try {
          sessionStorage.removeItem(CONTINUE_TO_LISTING_KEY);
        } catch {
          // Navigation can still continue without clearing the session marker.
        }
        router.replace('/workspace/products?onboarding=listing');
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update business details'));
    }
  };

  const handleCompanyLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('File size exceeds 2MB limit');
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    setLogoUploading(true);
    try {
      const res = await apiUpload<{ logo_url: string }>('/me/profile/logo', formData);
      setLogoUrl(res.logo_url);
      toast.success('Company logo uploaded successfully');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to upload company logo'));
    } finally {
      setLogoUploading(false);
    }
  };

  const handleInitLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('File size exceeds 2MB limit');
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    setInitLogoUploading(true);
    try {
      const res = await apiUpload<{ logo_url: string }>('/me/profile/logo', formData);
      setInitLogoUrl(res.logo_url);
      toast.success('Company logo uploaded successfully');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to upload company logo'));
    } finally {
      setInitLogoUploading(false);
    }
  };

  const handleAssociatedCompanySubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!associatedName.trim()) {
      toast.error('Company Name is required');
      return;
    }
    const newCompany = {
      id: editingCompanyIndex === 'new' ? Math.random().toString(36).substring(2, 9) : associatedCompanies[editingCompanyIndex as number]?.id || Math.random().toString(36).substring(2, 9),
      name: associatedName,
      location_name: associatedLocationName,
      latitude: associatedLat ? parseFloat(associatedLat) : null,
      longitude: associatedLng ? parseFloat(associatedLng) : null,
    };

    if (editingCompanyIndex === 'new') {
      setAssociatedCompanies([...associatedCompanies, newCompany]);
      toast.success('Associated company added. Click Save Business Identity to save permanently.');
    } else {
      const updated = [...associatedCompanies];
      updated[editingCompanyIndex as number] = newCompany;
      setAssociatedCompanies(updated);
      toast.success('Associated company updated. Click Save Business Identity to save permanently.');
    }

    setAssociatedModalOpen(false);
    // Clear temp states
    setAssociatedName('');
    setAssociatedLocationName('');
    setAssociatedLat('');
    setAssociatedLng('');
    setEditingCompanyIndex(null);
  };

  const deleteAssociatedCompany = (index: number) => {
    const company = associatedCompanies[index];
    setPendingConfirm({
      title: 'Remove associated company?',
      message: `${company?.name || 'This branch'} will be removed from your business identity. Click "Save Business Identity" afterwards to persist the change.`,
      confirmLabel: 'Remove company',
      variant: 'danger',
      onConfirm: () => {
        setAssociatedCompanies((current) =>
          current.filter((_, itemIndex) => itemIndex !== index),
        );
        setPendingConfirm(null);
        toast.success(
          'Associated company removed. Click Save Business Identity to save permanently.',
        );
      },
    });
  };

  // =============================================
  // FORM HANDLERS & ACTIONS
  // =============================================

  // Open modal helper
  const openModal = (type: typeof modalType, target: any = null) => {
    setModalType(type);
    setEditTarget(target);
    setModalOpen(true);
  };

  // Delete handlers
  const handleDeleteResource = (type: typeof modalType, id: string) => {
    const noun =
      type === 'address' ? 'address' : type === 'certification' ? 'certification' : 'document';
    setPendingConfirm({
      title: `Delete this ${noun}?`,
      message:
        type === 'document'
          ? 'This document will be permanently removed from your company profile and the verification evidence attached to it.'
          : `This ${noun} will be permanently removed from your company profile. This cannot be undone.`,
      confirmLabel: `Delete ${noun}`,
      variant: 'danger',
      onConfirm: async () => {
        try {
          const endpoint =
            type === 'address'
              ? `/me/profile/addresses/${id}`
              : type === 'certification'
                ? `/me/profile/certifications/${id}`
                : `/me/profile/documents/${id}`;
          await apiDelete(endpoint);
          setPendingConfirm(null);
          toast.success(`${noun.charAt(0).toUpperCase() + noun.slice(1)} deleted successfully`);
          fetchCompanyProfile();
        } catch (error) {
          toast.error(apiErrorMessage(error, `Failed to delete ${noun}`));
        }
      },
    });
  };

  // Submit modal form (Add/Edit)
  const handleModalSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data: Record<string, any> = Object.fromEntries(fd);

    // Only address payloads carry is_primary. Sending it to certification /
    // document endpoints trips the API's whitelist validation.
    if (modalType === 'address') {
      data.is_primary = data.is_primary === 'on';
    } else {
      delete data.is_primary;
    }

    if (modalType === 'document' && data.file_size_mb) {
      data.file_size_mb = parseFloat(data.file_size_mb);
    }

    try {
      if (modalType === 'address') {
        if (editTarget) {
          await apiPut(`/me/profile/addresses/${editTarget.id}`, data);
          toast.success('Address updated');
        } else {
          await apiPost('/me/profile/addresses', data);
          toast.success('Address added');
        }
      } else if (modalType === 'certification') {
        if (editTarget) {
          await apiPut(`/me/profile/certifications/${editTarget.id}`, data);
          toast.success('Certification updated');
        } else {
          await apiPost('/me/profile/certifications', data);
          toast.success('Certification added');
        }
      } else if (modalType === 'document') {
        await apiPost('/me/profile/documents', data);
        toast.success('Document uploaded');
      }

      setModalOpen(false);
      fetchCompanyProfile();
    } catch {
      toast.error('Operation failed');
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900">Ecosystem profile</h2>
          <p className="text-sm text-slate-500 mt-0.5">Manage your corporate credentials, office hubs, certifications, and compliance logs.</p>
        </div>
        {profile && (
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Status:</span>
              <Badge variant={profile.verification_status === 'verified' ? 'success' : 'warning'}>
                {profile.verification_status?.toUpperCase() || 'UNVERIFIED'}
              </Badge>
            </div>
            <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
              <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Tier:</span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-none text-xs font-bold border ${
                profile.is_premium
                  ? 'bg-amber-50 border-amber-300 text-amber-700'
                  : 'bg-slate-50 border-slate-300 text-slate-600'
              }`}>
                <Shield className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                {profile.is_premium ? 'Premium Partner' : 'Free Account'}
              </span>
            </div>
          </div>
        )}
      </div>

      <Tabs tabs={visibleAccountTabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* 1. User Profile Tab */}
      {activeTab === 'profile' && (
        <div className="grid lg:grid-cols-2 gap-6">
          {profileRequired && (
            <div className="lg:col-span-2 border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <p className="font-bold">Complete your profile to continue</p>
              <p className="mt-1 leading-relaxed">
                Add your phone number, street address, city and country below.
                Once saved, return to the product or request and continue.
              </p>
            </div>
          )}
          <Card className="rounded-none border-slate-200">
            <CardTitle>Personal Profile</CardTitle>
            <form onSubmit={handlePersonalProfileSubmit} className="space-y-4 mt-4">
              <div className="flex items-center gap-4 py-2 border-b border-slate-100 pb-4">
                <div className={`flex h-16 w-16 items-center justify-center rounded-none overflow-hidden shrink-0 ${avatarUrl ? 'bg-white' : getAvatarGradient(user?.first_name, user?.last_name)} text-lg font-bold border border-slate-200 shadow-sm`}>
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <>{user?.first_name?.[0]}{user?.last_name?.[0]}</>
                  )}
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-bold text-slate-800">Avatar / Profile Picture</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer inline-flex items-center justify-center rounded-none bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors">
                      Upload File
                      <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                    </label>
                    {avatarUrl && (
                      <button type="button" onClick={() => setAvatarUrl('')} className="inline-flex items-center justify-center rounded-none border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors">
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400 font-medium">Supports JPG, PNG, GIF. Max size 2MB.</p>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Avatar Image URL</label>
                <input type="url" placeholder="https://example.com/avatar.png" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 text-xs outline-none focus:ring-1 focus:ring-slate-900 focus:border-slate-900" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">First Name</label>
                  <input type="text" name="first_name" defaultValue={user?.first_name || ''} required
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 text-xs outline-none focus:ring-1 focus:ring-slate-900 focus:border-slate-900" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Last Name</label>
                  <input type="text" name="last_name" defaultValue={user?.last_name || ''} required
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 text-xs outline-none focus:ring-1 focus:ring-slate-900 focus:border-slate-900" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number <span className="text-red-500">*</span></label>
                <div className="flex gap-0">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-[140px] shrink-0 px-2 py-2 rounded-none border border-r-0 border-slate-200 bg-slate-50 text-slate-800 text-xs outline-none focus:ring-1 focus:ring-slate-900 focus:border-slate-900 font-medium"
                  >
                    {COUNTRY_CODES.map((c, i) => (
                      <option key={`${c.iso}-${i}`} value={c.code}>
                        {c.flag} {c.code} {c.name}
                      </option>
                    ))}
                  </select>
                  <input type="tel" name="phone" defaultValue={(user as any)?.phone || ''}
                    placeholder="e.g. 9876543210" required
                    className="flex-1 px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 text-xs outline-none focus:ring-1 focus:ring-slate-900 focus:border-slate-900" />
                </div>
                <p className="text-[10px] text-slate-400 mt-1">Required for sending quote requests to suppliers.</p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
                <div className="flex items-center gap-2 border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  <span className="min-w-0 flex-1 truncate">{user?.email}</span>
                  <span
                    className={`shrink-0 border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                      (user as any)?.email_verified
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-amber-200 bg-amber-50 text-amber-700'
                    }`}
                  >
                    {(user as any)?.email_verified ? 'Verified' : 'Unverified'}
                  </span>
                  {!(user as any)?.email_verified && (
                    <button
                      type="button"
                      onClick={() => void handleSendVerification()}
                      disabled={verificationSending}
                      className="shrink-0 border border-amber-300 bg-white px-2 py-1 text-[10px] font-bold text-amber-900 transition-colors hover:bg-amber-100 disabled:cursor-wait disabled:opacity-60"
                    >
                      {verificationSending ? 'Sending…' : 'Send link'}
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[10px] text-slate-400">
                  Your email is your sign-in identity and cannot be edited here.
                  Send a verification link and open it to confirm the address.
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Address</label>
                <input type="text" name="address_line" defaultValue={(user as any)?.address_line || ''}
                  placeholder="Street, building, area" required
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 text-xs outline-none focus:ring-1 focus:ring-slate-900 focus:border-slate-900" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">City</label>
                  <input type="text" name="city" defaultValue={(user as any)?.city || ''}
                    required
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 text-xs outline-none focus:ring-1 focus:ring-slate-900 focus:border-slate-900" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Country</label>
                  <select name="country" defaultValue={(user as any)?.country || ''}
                    required
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 text-xs outline-none focus:ring-1 focus:ring-slate-900 focus:border-slate-900">
                    <option value="">Select country</option>
                    {(user as any)?.country && !COUNTRY_CODES.some((c) => c.name === (user as any)?.country) && (
                      <option value={(user as any).country}>{(user as any).country}</option>
                    )}
                    {COUNTRY_CODES.map((c) => (
                      <option key={`profile-${c.iso}`} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Department</label>
                <input type="text" name="department" defaultValue={(user as any)?.department || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 text-xs outline-none focus:ring-1 focus:ring-slate-900 focus:border-slate-900" />
              </div>
              <Button type="submit" className="rounded-none">Update Personal Info</Button>
            </form>
          </Card>

          {/* User Locations Section */}
          <Card className="rounded-none border-slate-200 lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-primary-600" />
                  Your Locations
                </CardTitle>
                <p className="text-[10px] text-slate-500 mt-0.5">Add your delivery or shipping addresses. Required before you can request quotes from suppliers.</p>
              </div>
              <Button
                type="button"
                onClick={() => { setEditingLocation(null); setLocationModalOpen(true); }}
                className="rounded-none text-xs font-bold gap-1 shrink-0"
                size="sm"
              >
                <Plus className="w-3.5 h-3.5" /> Add Location
              </Button>
            </div>

            {userLocations.length === 0 ? (
              <div className="mt-4 p-6 border border-dashed border-slate-300 bg-slate-50/50 text-center">
                <MapPin className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600">No locations added yet</p>
                <p className="text-[10px] text-slate-400 mt-1">Add at least one delivery address to request quotes from suppliers.</p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3 mt-4">
                {userLocations.map((loc) => (
                  <div key={loc.id} className="p-3 border border-slate-200 bg-white hover:border-slate-300 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-primary-600 shrink-0" />
                          <span className="text-xs font-bold text-slate-800 truncate">{loc.label}</span>
                        </div>
                        <p className="text-[10px] text-slate-600 mt-1 leading-relaxed pl-5">
                          {[loc.address, loc.city, loc.state, loc.pin_code, loc.country].filter(Boolean).join(', ')}
                        </p>
                        {loc.latitude && loc.longitude ? (
                          <div className="mt-2 text-[10px] text-slate-500 pl-5 flex items-center">
                            <button
                              type="button"
                              onClick={() => router.push(`/workspace/geo?lat=${loc.latitude}&lng=${loc.longitude}&name=${encodeURIComponent(loc.label)}`)}
                              className="inline-flex items-center gap-1 text-primary-600 hover:underline font-bold"
                              title="Click to view on Map"
                            >
                              <Globe className="w-3.5 h-3.5 shrink-0 text-primary-500" />
                              {Number(loc.latitude).toFixed(5)}°N, {Number(loc.longitude).toFixed(5)}°E (View on Map)
                            </button>
                          </div>
                        ) : (
                          <p className="mt-1.5 text-[9px] text-slate-400 italic pl-5">No coordinates set (Optional)</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => { setEditingLocation(loc); setLocationModalOpen(true); }}
                          className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                          title="Edit location"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLocation(loc.id)}
                          className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Delete location"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="rounded-none border-slate-200">
            <CardTitle>Session Identity</CardTitle>
            <div className="space-y-4 mt-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between border-b border-slate-200/60 pb-1.5">
                  <span className="text-slate-500 font-semibold">User ID</span>
                  <span className="font-mono text-slate-800 font-bold">{user?.id}</span>
                </div>
                <div className="flex justify-between border-b border-slate-200/60 pb-1.5">
                  <span className="text-slate-500 font-semibold">Primary Email Address</span>
                  <span className="text-slate-800 font-bold">{user?.email}</span>
                </div>
                <div className="flex justify-between border-b border-slate-200/60 pb-1.5">
                  <span className="text-slate-500 font-semibold">Assigned Organization ID</span>
                  <span className="font-mono text-slate-800 font-bold">{user?.organization_id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Ecosystem Security Role</span>
                  <span className="font-bold text-slate-800">{formatRoleLabel(user?.role)}</span>
                </div>
              </div>
              <div className="border border-slate-200 p-4 bg-amber-50/50 flex gap-3 text-slate-700">
                <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-slate-900">Security Credentials Notice</p>
                  <p className="text-[11px] leading-normal text-slate-600">Your security levels and key role access rights are determined by your organization administrator. To change email credentials or organizational ownership, please contact operations support.</p>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Corporate Profile Initializer CTA for other tabs */}
      {!profileLoading && !profileSetup?.exists && activeTab !== 'profile' && activeTab !== 'business' && (
        <Card className="p-8 text-center max-w-2xl mx-auto rounded-none border-slate-200">
          <Building2 className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-black text-slate-900">Business Profile Not Configured</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-2 leading-relaxed">
            Your organization has not initialized its central business identity yet. Please configure your Business Identity first to enable other sections like registrations, locations, certifications, and documents.
          </p>
          <Button onClick={() => setActiveTab('business')} className="mt-5 rounded-none font-bold bg-slate-900 text-white hover:bg-slate-800">
            Go to Business Identity
          </Button>
        </Card>
      )}

      {/* 2. Business Identity Tab - Profile Not Configured (Create Form) */}
      {!profileLoading && !profileSetup?.exists && activeTab === 'business' && (
        <Card className="rounded-none border-slate-200 max-w-4xl p-6 bg-white shadow-sm border">
          <div className="flex items-center gap-2.5 pb-4 mb-4 border-b border-slate-100">
            <Building2 className="w-6 h-6 text-slate-800" />
            <div>
              <CardTitle className="text-lg font-black text-slate-900">Create Company Profile</CardTitle>
              <p className="text-slate-500 text-[10px] mt-0.5">Initialize your corporate business identity on IndNetGlobal. This upgrades your account from personal to corporate.</p>
            </div>
          </div>
          <form onSubmit={handleInitializeProfile} className="space-y-4 text-xs">
            <p className="border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-5 text-slate-600">
              All fields marked * are mandatory. Your company is registered and
              company modules unlock only after every detail is provided.
            </p>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Company Name <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Acme Industrial Solutions"
                  value={initCompanyName}
                  onChange={(e) => setInitCompanyName(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Company Website</label>
                <input
                  type="text"
                  inputMode="url"
                  placeholder="company.com"
                  value={initWebsite}
                  onChange={(e) => setInitWebsite(e.target.value)}
                  onBlur={() =>
                    setInitWebsite((value) => normalizeWebsite(value))
                  }
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                />
                <p className="mt-1 text-[10px] text-slate-400">
                  https:// is added automatically if you leave it out.
                </p>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Company Type <span className="text-red-500">*</span></label>
                <select
                  required
                  value={initCompanyType}
                  onChange={(e) => setInitCompanyType(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                >
                  <option value="" disabled>Select company type</option>
                  <option value="manufacturer">Manufacturer</option>
                  <option value="oem">OEM Provider</option>
                  <option value="distributor">Distributor / Trading</option>
                  <option value="raw_materials">Raw Materials Supplier</option>
                  <option value="services">Service Provider</option>
                  <option value="logistics_partner">Logistics / Shipping Partner</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Business Email <span className="text-red-500">*</span></label>
                <input
                  type="email"
                  required
                  placeholder="info@company.com"
                  value={initEmail}
                  onChange={(e) => setInitEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Business Phone <span className="text-red-500">*</span></label>
                <div className="flex">
                  <select
                    value={initPhoneCode}
                    onChange={(e) => setInitPhoneCode(e.target.value)}
                    className="w-[118px] shrink-0 rounded-none border border-r-0 border-slate-200 bg-slate-50 px-2 py-2 text-xs text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                    aria-label="Business phone country code"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={`init-phone-${c.iso}`} value={c.code} title={c.name}>
                        {c.flag} {c.code}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    required
                    placeholder="98765 43210"
                    value={initPhone}
                    onChange={(e) => setInitPhone(e.target.value)}
                    className="min-w-0 flex-1 px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Logistics services <span className="text-red-500">*</span></label>
                <select
                  required
                  value={initOffersLogistics}
                  onChange={(e) => setInitOffersLogistics(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                >
                  <option value="" disabled>Do you ship for other companies?</option>
                  <option value="false">No — we only ship our own orders</option>
                  <option value="true">Yes — we ship orders for other companies</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nature of Establishment <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Private Limited, Partnership"
                  value={initEstablishmentNature}
                  onChange={(e) => setInitEstablishmentNature(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Founded Year <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  required
                  min={1800}
                  max={new Date().getFullYear()}
                  placeholder="e.g. 2015"
                  value={initFoundedYear}
                  onChange={(e) => setInitFoundedYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Employee Count Range <span className="text-red-500">*</span></label>
                <select
                  required
                  value={initEmployeeCountRange}
                  onChange={(e) => setInitEmployeeCountRange(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                >
                  <option value="" disabled>Select employee count</option>
                  <option value="<50">Under 50 Employees</option>
                  <option value="50-200">50 - 200 Employees</option>
                  <option value="200-500">200 - 500 Employees</option>
                  <option value="500-1000">500 - 1000 Employees</option>
                  <option value="1000_plus">1000+ Employees</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Country <span className="text-red-500">*</span></label>
                <select
                  required
                  value={initCountry}
                  onChange={(e) => setInitCountry(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                >
                  <option value="" disabled>Select country</option>
                  {initCountry && !COUNTRY_CODES.some((c) => c.name === initCountry) && (
                    <option value={initCountry}>{initCountry}</option>
                  )}
                  {COUNTRY_CODES.map((c) => (
                    <option key={`init-country-${c.iso}`} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Annual Revenue Range <span className="text-red-500">*</span></label>
                <select
                  required
                  value={initRevenueRange}
                  onChange={(e) => setInitRevenueRange(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                >
                  <option value="" disabled>Select revenue range</option>
                  <option value="<1_cr">Under 1 Crore (INR)</option>
                  <option value="1-10_cr">1 - 10 Crores (INR)</option>
                  <option value="10-50_cr">10 - 50 Crores (INR)</option>
                  <option value="50-100_cr">50 - 100 Crores (INR)</option>
                  <option value="100_cr_plus">Over 100 Crores (INR)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Company Latitude <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  required
                  step="any"
                  min={-90}
                  max={90}
                  placeholder="e.g. 19.0760"
                  value={initLatitude}
                  onChange={(e) => setInitLatitude(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white font-mono text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Company Longitude <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  required
                  step="any"
                  min={-180}
                  max={180}
                  placeholder="e.g. 72.8777"
                  value={initLongitude}
                  onChange={(e) => setInitLongitude(e.target.value)}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white font-mono text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] text-slate-400">
                Latitude and longitude of your headquarters. Pick them from the
                map or enter them manually.
              </p>
              <Button
                type="button"
                size="sm"
                onClick={handlePickInitCoordinates}
                className="rounded-none whitespace-nowrap bg-slate-800 text-white hover:bg-slate-700"
                leftIcon={<MapPin className="w-3.5 h-3.5" />}
              >
                Pick from Map
              </Button>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-4">
              <label className="block font-bold text-slate-700">Company Logo <span className="text-red-500">*</span></label>
              <div className="flex items-center gap-4 py-1">
                <div className="flex h-16 w-16 items-center justify-center overflow-hidden bg-slate-50 border border-slate-200 shrink-0">
                  {initLogoUrl ? (
                    <img src={getFullImageUrl(initLogoUrl)} alt="Company logo" className="w-full h-full object-contain p-1" />
                  ) : (
                    <Building2 className="w-8 h-8 text-slate-300" />
                  )}
                </div>
                <div className="space-y-1">
                  <label className="cursor-pointer inline-flex items-center justify-center rounded-none bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors">
                    {initLogoUploading ? 'Uploading...' : 'Upload Logo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={handleInitLogoUpload}
                      disabled={initLogoUploading}
                    />
                  </label>
                  <p className="text-[10px] text-slate-400 font-medium">PNG, JPEG, WEBP or GIF. Max size 2MB.</p>
                </div>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Company Description <span className="text-red-500">*</span></label>
              <textarea
                rows={4}
                required
                minLength={10}
                placeholder="Describe your company's focus, industrial capabilities, products, and specializations..."
                value={initDescription}
                onChange={(e) => setInitDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 resize-y"
              />
            </div>

            <div className="pt-2">
              <Button type="submit" disabled={initLoading} className="rounded-none font-bold bg-slate-900 text-white hover:bg-slate-800 px-6 py-2.5 text-xs">
                {initLoading ? 'Creating Company...' : 'Create Company Profile'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {profileLoading && activeTab !== 'profile' && (
        <div className="space-y-4">
          <div className="h-12 bg-slate-100 animate-pulse w-full"></div>
          <div className="h-44 bg-slate-100 animate-pulse w-full"></div>
        </div>
      )}

      {/* 2. Business Identity Tab */}
      {!profileLoading && profileSetup?.exists && profile && activeTab === 'business' && (
        <div className="max-w-4xl space-y-4">
        <Card className="rounded-none border-slate-200 bg-slate-50">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Company profile setup</CardTitle>
              <p className="mt-1 text-xs text-slate-600">
                {profileSetup?.is_complete
                  ? `Company registered · ${profileSetup.completion_percent ?? 0}% details complete · Verification: ${profileSetup.verification_status || 'unverified'}`
                  : `Registration incomplete · ${profileSetup?.completion_percent ?? 0}% details complete · Company modules stay locked until every required detail is saved.`}
              </p>
            </div>
            {profileSetup?.is_complete ? (
              <Badge variant="success">Registered</Badge>
            ) : (
              <Badge variant="warning">Incomplete</Badge>
            )}
          </div>
          {profileSetup?.missing_required?.length > 0 && (
            <p className="mt-3 text-xs text-amber-800">
              Required to register the company: {profileSetup.missing_required.join(', ')}.
            </p>
          )}
          {profileSetup?.recommended?.length > 0 && (
            <p className="mt-2 text-xs text-slate-600">
              Suggested next: {profileSetup.recommended.join(', ')}.
            </p>
          )}
          {profileSetup?.exists && profileSetup.is_complete && profileSetup.verification_status !== 'verified' && (
            <p className="mt-2 text-xs text-slate-600">
              Company profile access is available; verification is a separate review step.
            </p>
          )}
        </Card>
        <Card className="rounded-none border-slate-200 max-w-4xl">
          <CardTitle>Business Identity</CardTitle>
          <form ref={businessIdentityFormRef} onSubmit={handleSaveProfileDetails} className="space-y-4 mt-4 text-xs">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Company Name <span className="text-red-500">*</span></label>
                <input type="text" name="company_name" defaultValue={profile.company_name || ''} required
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Company Website</label>
                <input type="text" name="website" inputMode="url" placeholder="company.com" defaultValue={profile.website || ''}
                  onBlur={(e) => { e.currentTarget.value = normalizeWebsite(e.currentTarget.value); }}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                <p className="mt-1 text-[10px] text-slate-400">
                  https:// is added automatically if you leave it out.
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Business Email <span className="text-red-500">*</span></label>
                <input type="email" name="email" required placeholder="sales@company.com" defaultValue={profile.email || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Business Phone <span className="text-red-500">*</span></label>
                <div className="flex">
                  <select
                    name="phone_country_code"
                    defaultValue={profilePhone.code}
                    className="w-[118px] shrink-0 rounded-none border border-r-0 border-slate-200 bg-slate-50 px-2 py-2 text-xs text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
                    aria-label="Business phone country code"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={`profile-phone-${c.iso}`} value={c.code} title={c.name}>
                        {c.flag} {c.code}
                      </option>
                    ))}
                  </select>
                  <input type="tel" name="phone" required placeholder="98765 43210" defaultValue={profilePhone.local}
                    className="min-w-0 flex-1 px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Logistics services <span className="text-red-500">*</span></label>
                <label className="flex h-[34px] cursor-pointer items-center gap-2 border border-slate-200 bg-white px-3 text-[11px] text-slate-700">
                  <input type="hidden" name="offers_logistics" value="false" />
                  <input type="checkbox" name="offers_logistics" value="on" defaultChecked={!!profile.offers_logistics} className="rounded-none border-slate-300 text-slate-900 focus:ring-slate-900" />
                  We ship orders for other companies
                </label>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Company Type <span className="text-red-500">*</span></label>
                <select name="company_type" required defaultValue={profile.company_type || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900">
                  <option value="" disabled>Select company type</option>
                  <option value="manufacturer">Manufacturer</option>
                  <option value="oem">OEM Provider</option>
                  <option value="distributor">Distributor / Trading</option>
                  <option value="raw_materials">Raw Materials Supplier</option>
                  <option value="services">Service Provider</option>
                  <option value="logistics_partner">Logistics / Shipping Partner</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nature of Establishment <span className="text-red-500">*</span></label>
                <input type="text" name="establishment_nature" required placeholder="e.g. Private Limited, Partnership" defaultValue={profile.establishment_nature || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Founded Year <span className="text-red-500">*</span></label>
                <input type="number" name="founded_year" required min={1800} max={new Date().getFullYear()} placeholder="e.g. 2012" defaultValue={profile.founded_year || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Country <span className="text-red-500">*</span></label>
                <select name="country" required defaultValue={profile.country || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900">
                  <option value="" disabled>Select country</option>
                  {profile.country && !COUNTRY_CODES.some((c) => c.name === profile.country) && (
                    <option value={profile.country}>{profile.country}</option>
                  )}
                  {COUNTRY_CODES.map((c) => (
                    <option key={`profile-country-${c.iso}`} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Employee Count Range <span className="text-red-500">*</span></label>
                <select name="employee_count_range" required defaultValue={profile.employee_count_range || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900">
                  <option value="" disabled>Select employee count</option>
                  <option value="<50">Under 50 Employees</option>
                  <option value="50-200">50 - 200 Employees</option>
                  <option value="200-500">200 - 500 Employees</option>
                  <option value="500-1000">500 - 1000 Employees</option>
                  <option value="1000_plus">1000+ Employees</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Annual Revenue Range <span className="text-red-500">*</span></label>
                <select name="revenue_range" required defaultValue={profile.revenue_range || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900">
                  <option value="" disabled>Select revenue range</option>
                  <option value="<1_cr">Under 1 Crore (INR)</option>
                  <option value="1-10_cr">1 - 10 Crores (INR)</option>
                  <option value="10-50_cr">10 - 50 Crores (INR)</option>
                  <option value="50-100_cr">50 - 100 Crores (INR)</option>
                  <option value="100_cr_plus">Over 100 Crores (INR)</option>
                </select>
              </div>
            </div>

            {/* Logo Section */}
            <div className="space-y-2 border-b border-slate-100 pb-4 mb-2">
              <label className="block font-bold text-slate-700">Company Logo <span className="text-red-500">*</span></label>
              <div className="flex items-center gap-4 py-2">
                <div className="flex h-16 w-16 items-center justify-center rounded-none overflow-hidden shrink-0 bg-slate-50 border border-slate-200 shadow-sm">
                  {logoUrl ? (
                    <img src={getFullImageUrl(logoUrl)} alt="Company Logo" className="w-full h-full object-contain p-1" />
                  ) : (
                    <Building2 className="w-8 h-8 text-slate-300" />
                  )}
                </div>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer inline-flex items-center justify-center rounded-none bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors">
                      {logoUploading ? 'Uploading...' : 'Upload Logo'}
                      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={handleCompanyLogoUpload} disabled={logoUploading} />
                    </label>
                    {logoUrl && (
                      <button type="button" onClick={() => setLogoUrl('')} className="inline-flex items-center justify-center rounded-none border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors">
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400 font-medium">Supports JPG, PNG, SVG. Max size 2MB.</p>
                </div>
              </div>
            </div>

            {/* Coordinates Section */}
            <div className="border-b border-slate-100 pb-2 mb-2">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Company Latitude <span className="text-red-500">*</span></label>
                  <input type="number" step="any" required min={-90} max={90} placeholder="e.g. 19.0760" value={latitude} onChange={(e) => setLatitude(e.target.value)}
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Company Longitude <span className="text-red-500">*</span></label>
                  <input type="number" step="any" required min={-180} max={180} placeholder="e.g. 72.8777" value={longitude} onChange={(e) => setLongitude(e.target.value)}
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono" />
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const form = businessIdentityFormRef.current;
                  if (!form) return;
                  const fields = Object.fromEntries(
                    Array.from(new FormData(form).entries()).map(([name, value]) => [
                      name,
                      typeof value === 'string' ? value : '',
                    ]),
                  );
                  const draft: BusinessIdentityDraft = {
                    fields,
                    latitude,
                    longitude,
                    logoUrl,
                    associatedCompanies,
                  };
                  try {
                    sessionStorage.setItem(
                      BUSINESS_IDENTITY_DRAFT_KEY,
                      JSON.stringify(draft),
                    );
                  } catch {
                    toast.error('Could not save a temporary form draft for map selection');
                    return;
                  }
                  router.push('/workspace/geo?mode=pick-coordinate&companyIndex=profile');
                }}
                className="mt-3 rounded-none whitespace-nowrap bg-slate-800 text-white hover:bg-slate-700"
                leftIcon={<MapPin className="w-3.5 h-3.5" />}
              >
                Pick from Map
              </Button>
            </div>
            {latitude && longitude && (
              <div className="pb-4 mb-2">
                <button
                  type="button"
                  onClick={() => router.push(`/workspace/geo?lat=${latitude}&lng=${longitude}&name=${encodeURIComponent(profile?.company_name || 'HQ Location')}`)}
                  className="text-xs text-indigo-600 hover:underline font-bold flex items-center gap-1"
                >
                  <Globe className="w-3.5 h-3.5" /> View Headquarters Location on Main Map
                </button>
              </div>
            )}

            {/* Multiple Associated Companies Section */}
            <div className="space-y-4 border-b border-slate-100 pb-4 mb-2">
              <div className="flex justify-between items-center flex-wrap gap-2">
                <div>
                  <label className="block font-bold text-slate-700">Associated Companies / Sites</label>
                  <p className="text-[10px] text-slate-400 mt-0.5">Manage coordinates and locations for your factories, branch offices, and subsidiary companies.</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={!canAddAssociated}
                  onClick={() => {
                    setEditingCompanyIndex('new');
                    setAssociatedName('');
                    setAssociatedLocationName('');
                    setAssociatedLat('');
                    setAssociatedLng('');
                    setAssociatedModalOpen(true);
                  }}
                  className="rounded-none text-xs flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Add Company
                </Button>
              </div>

              {!canAddAssociated && (
                <div className="bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      <strong>Free tier limit reached:</strong> You have added 1 associated company branch. Upgrade to <strong>Premium</strong> to add multiple locations.
                    </span>
                  </div>
                  <Badge variant="warning" className="rounded-none shrink-0">Free Tier Limit</Badge>
                </div>
              )}

              {associatedCompanies.length === 0 ? (
                <div className="text-center py-6 border border-dashed border-slate-200 bg-slate-50/50 text-slate-400 text-xs">
                  No additional associated companies configured.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {associatedCompanies.map((comp: any, idx: number) => (
                    <div key={comp.id || idx} className="p-3 border border-slate-200 bg-white flex flex-col justify-between hover:border-slate-400 transition-colors">
                      <div>
                        <p className="font-bold text-slate-800 text-xs">{comp.name}</p>
                        {comp.location_name && (
                          <p className="text-[10px] text-slate-500 mt-0.5">{comp.location_name}</p>
                        )}
                        {comp.latitude && comp.longitude ? (
                          <button
                            type="button"
                            onClick={() => router.push(`/workspace/geo?lat=${comp.latitude}&lng=${comp.longitude}&name=${encodeURIComponent(comp.name)}`)}
                            className="mt-2 text-[10px] text-indigo-600 hover:underline font-mono font-bold flex items-center gap-1 leading-tight text-left"
                            title="Click to view on Main Map"
                          >
                            <Globe className="w-3 h-3 shrink-0" /> {Number(comp.latitude).toFixed(5)}°N, {Number(comp.longitude).toFixed(5)}°E (View on Map)
                          </button>
                        ) : (
                          <p className="text-[10px] text-slate-400 italic mt-2">No coordinates set</p>
                        )}
                      </div>

                      <div className="flex justify-end gap-2 border-t border-slate-100 pt-2 mt-3">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCompanyIndex(idx);
                            setAssociatedName(comp.name || '');
                            setAssociatedLocationName(comp.location_name || '');
                            setAssociatedLat(comp.latitude ? String(comp.latitude) : '');
                            setAssociatedLng(comp.longitude ? String(comp.longitude) : '');
                            setAssociatedModalOpen(true);
                          }}
                          className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-slate-200"
                          title="Edit"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteAssociatedCompany(idx)}
                          className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Corporate Banner Image URL</label>
              <input type="url" name="cover_image_url" placeholder="https://example.com/banner.png" defaultValue={profile.cover_image_url || ''}
                className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Company Description <span className="text-red-500">*</span></label>
              <textarea name="description" required minLength={10} rows={4} placeholder="Describe your industrial specializations, focus areas, and history..." defaultValue={profile.description || ''}
                className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 resize-y" />
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div>
                <p className="font-bold text-slate-700">Direct payments (online)</p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                  Product payments are collected by you, not by IndNetGlobal.
                  Buyers see these details when they choose to pay online.
                  Leave them blank for cash-on-delivery only. The platform
                  gateway is used for subscription plans only.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">UPI / Payment ID</label>
                  <input type="text" name="payment_upi_id" placeholder="business@upi" defaultValue={profile.payment_upi_id || ''}
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payment link</label>
                  <input type="url" name="payment_link" placeholder="https://your-payment-page.com" defaultValue={profile.payment_link || ''}
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Payment instructions</label>
                <textarea name="payment_notes" rows={2} placeholder="e.g. Pay via UPI, then share the reference number on chat." defaultValue={profile.payment_notes || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 resize-y" />
              </div>
            </div>

            <Button type="submit" className="rounded-none font-bold">Save Business Identity</Button>
          </form>
        </Card>
        </div>
      )}

      {/* 3. Tax & Registrations Tab */}
      {!profileLoading && profile && activeTab === 'registrations' && (
        <Card className="rounded-none border-slate-200 max-w-4xl">
          <CardTitle>Tax & Registrations Credentials</CardTitle>
          <form onSubmit={handleSaveProfileDetails} className="space-y-4 mt-4 text-xs">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Legal Entity Name (Registered Name)</label>
                <input type="text" name="legal_entity_name" defaultValue={profile.legal_entity_name || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Incorporation / Registration Number</label>
                <input type="text" name="registration_number" placeholder="e.g. U72200MH2012PLC123456" defaultValue={profile.registration_number || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">GSTIN / VAT Tax ID</label>
                <input type="text" name="gst_number" placeholder="27AAAAA0000A1Z5" defaultValue={profile.gst_number || profile.tax_id || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">PAN Number</label>
                <input type="text" name="pan_number" placeholder="ABCDE1234F" defaultValue={profile.pan_number || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono" />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">CIN Number (Corporate ID)</label>
                <input type="text" name="cin_number" defaultValue={profile.cin_number || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">MSME Udyam Number</label>
                <input type="text" name="msme_number" placeholder="UDYAM-XX-00-0000000" defaultValue={profile.msme_number || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Import Export Code (IEC Code)</label>
                <input type="text" name="iec_code" defaultValue={profile.iec_code || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono" />
              </div>
            </div>

            <Button type="submit" className="rounded-none font-bold">Save Registration Details</Button>
          </form>
        </Card>
      )}

      {/* 4. Office Locations Tab */}
      {!profileLoading && profile && activeTab === 'locations' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center flex-wrap gap-2">
            <h3 className="text-sm font-bold text-slate-900">Office Addresses & Hubs</h3>
            <Button size="sm" onClick={() => openModal('address')} disabled={!canAddAddress} className="rounded-none text-xs flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Add Address
            </Button>
          </div>

          {!canAddAddress && (
            <div className="bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Free tier limit reached:</strong> You have added 1 office address branch. Upgrade to <strong>Premium</strong> to add multiple office branches and factories.
                </span>
              </div>
              <Badge variant="warning" className="rounded-none shrink-0">Free Tier Limit</Badge>
            </div>
          )}

          {profile.addresses?.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-slate-300 bg-slate-50 text-slate-500 text-xs">
              <MapPin className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              No office locations or factory hubs configured.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {profile.addresses?.map((addr: any) => (
                <div key={addr.id} className="p-4 border border-slate-200 bg-white flex flex-col justify-between hover:border-slate-400 transition-colors">
                  <div>
                    <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                      <span className="capitalize text-[10px] font-extrabold tracking-wider bg-slate-100 text-slate-600 px-2 py-0.5 border border-slate-200">
                        {addr.address_type || 'Branch'}
                      </span>
                      {addr.is_primary && (
                        <Badge variant="success" className="text-[9px] py-0 px-1.5 rounded-none">Primary / HQ</Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-800 font-semibold">{addr.address_line_1}</p>
                    {addr.address_line_2 && <p className="text-xs text-slate-500 mt-0.5">{addr.address_line_2}</p>}
                    <p className="text-xs text-slate-500 mt-1">{addr.city}, {addr.state || ''} - {addr.pin_code || ''}</p>
                    <p className="text-xs text-slate-600 font-bold mt-1.5">{addr.country}</p>
                  </div>

                  <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 mt-4">
                    <button onClick={() => openModal('address', addr)} className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-slate-200" title="Edit">
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleDeleteResource('address', addr.id)} className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200" title="Delete">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Certifications Tab */}
      {!profileLoading && profile && activeTab === 'certifications' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-900">Quality Certifications</h3>
            <Button size="sm" onClick={() => openModal('certification')} className="rounded-none text-xs flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Add Certification
            </Button>
          </div>

          {profile.certifications?.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-slate-300 bg-slate-50 text-slate-500 text-xs">
              <Award className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              No corporate credentials or quality standards configured.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {profile.certifications?.map((cert: any) => (
                <div key={cert.id} className="p-4 border border-slate-200 bg-white flex flex-col justify-between hover:border-slate-400 transition-colors">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <Award className="w-5 h-5 text-indigo-600 shrink-0" />
                      <span className="font-bold text-slate-900 text-xs leading-tight">{cert.certification_type || cert.type}</span>
                    </div>
                    <div className="space-y-1.5 mt-3 text-xs text-slate-500">
                      <p>Number: <span className="font-mono text-slate-800 font-bold">{cert.certification_number || cert.number || 'N/A'}</span></p>
                      <p>Issued By: <span className="text-slate-800 font-bold">{cert.issuing_body || 'N/A'}</span></p>
                      <p className="flex items-center gap-1 text-[11px]"><Clock className="w-3.5 h-3.5" /> Expires: {cert.expiry_date ? new Date(cert.expiry_date).toLocaleDateString() : 'Never'}</p>
                    </div>

                    {cert.document_url && (
                      <a href={cert.document_url} target="_blank" rel="noopener noreferrer" className="text-[10px] text-indigo-600 hover:underline mt-3 inline-flex items-center gap-1 font-bold">
                        View Certificate <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 mt-4">
                    <button onClick={() => openModal('certification', cert)} className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-slate-200" title="Edit">
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleDeleteResource('certification', cert.id)} className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200" title="Delete">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 7. Documents Tab */}
      {!profileLoading && profile && activeTab === 'documents' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-900">SCM Brochures & Audits</h3>
            <Button size="sm" onClick={() => openModal('document')} className="rounded-none text-xs flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Upload Document
            </Button>
          </div>

          {profile.documents?.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-slate-300 bg-slate-50 text-slate-500 text-xs">
              <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              No corporate compliance files or brochures uploaded.
            </div>
          ) : (
            <div className="space-y-2">
              {profile.documents?.map((doc: any) => (
                <div key={doc.id} className="p-3.5 border border-slate-200 bg-white flex items-center justify-between hover:border-slate-400 transition-colors text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-5 h-5 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 truncate">{doc.document_name}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5 capitalize">{doc.document_type || 'Brochure'} &bull; {doc.file_size_mb ? `${doc.file_size_mb} MB` : 'N/A'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {doc.document_url && (
                      <a href={doc.document_url} target="_blank" rel="noopener noreferrer" className="p-1.5 text-indigo-600 hover:bg-indigo-50 border border-indigo-200" title="View Document">
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                    <button onClick={() => handleDeleteResource('document', doc.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200" title="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 8. Team Tab */}
      {activeTab === 'team' && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="rounded-none border-slate-200 p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Members</p>
              <p className="mt-1 text-2xl font-black text-slate-900">{teamMembers.length}</p>
            </Card>
            <Card className="rounded-none border-slate-200 p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Teams</p>
              <p className="mt-1 text-2xl font-black text-slate-900">{teams.length}</p>
            </Card>
            <Card className="rounded-none border-slate-200 p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pending Invitations</p>
              <p className="mt-1 text-2xl font-black text-slate-900">{invitations.length}</p>
            </Card>
          </div>
          
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="rounded-none border-slate-200">
              <CardTitle>Members & Access</CardTitle>
              <div className="mt-4 space-y-2">
                {teamLoading ? (
                  <Skeleton className="h-20 w-full rounded-none" />
                ) : (
                  teamMembers.map((member) => (
                    <div key={member.id} className="flex items-center gap-3 border border-slate-100 p-3 hover:border-slate-300 transition-colors">
                      <div className={`flex h-9 w-9 items-center justify-center rounded-full overflow-hidden text-xs font-bold border border-slate-200 shadow-sm shrink-0 ${member.avatar_url ? 'bg-white' : getAvatarGradient(member.first_name, member.last_name)}`}>
                        {member.avatar_url ? (
                          <img src={member.avatar_url} alt="Profile" className="w-full h-full object-cover" />
                        ) : (
                          <>{member.first_name?.charAt(0)}{member.last_name?.charAt(0)}</>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-800">{member.first_name} {member.last_name}{member.id === user?.id ? ' (You)' : ''}</p>
                        <p className="truncate text-xs text-slate-500">{member.email} · {formatRoleLabel(member.role)}</p>
                      </div>
                      <Badge variant={member.status === 'active' ? 'success' : 'warning'} className="text-[10px] py-0.5 px-2 capitalize rounded-none">
                        {member.status}
                      </Badge>
                    </div>
                  ))
                )}
              </div>
            </Card>
            
            <div className="space-y-6">
              <Card className="rounded-none border-slate-200">
                <CardTitle>Invite Member</CardTitle>
                <form onSubmit={async (e) => {
                  e.preventDefault(); 
                  const fd = new FormData(e.currentTarget);
                  const payload = Object.fromEntries(fd); 
                  if (!payload.team_id) delete payload.team_id;
                  try { 
                    await apiPost('/auth/invite', payload); 
                    toast.success('Invitation sent successfully'); 
                    e.currentTarget.reset(); 
                    loadTeamEcosystem(); 
                  } catch (error) { 
                    toast.error(apiErrorMessage(error, 'Failed to send invitation')); 
                  }
                }} className="mt-4 space-y-3 text-xs">
                  <input type="email" name="email" required placeholder="colleague@company.com" className="w-full rounded-none border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                  <select name="role" className="w-full rounded-none border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:ring-1 focus:ring-slate-900">
                    <option value="procurement_manager">Procurement Manager</option>
                    <option value="product_designer">Product Designer</option>
                    <option value="approver">Approver</option>
                    <option value="finance_viewer">Finance Viewer</option>
                    <option value="viewer">Viewer</option>
                    <option value="org_admin">Organization Admin</option>
                  </select>
                  <select name="team_id" className="w-full rounded-none border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:ring-1 focus:ring-slate-900">
                    <option value="">No team assignment</option>
                    {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                  </select>
                  <Button type="submit" className="rounded-none text-xs font-bold w-full sm:w-auto">Send Invitation</Button>
                </form>
              </Card>
              
              <Card className="rounded-none border-slate-200">
                <CardTitle>Create Team</CardTitle>
                <form onSubmit={async (e) => {
                  e.preventDefault(); 
                  const fd = new FormData(e.currentTarget);
                  try { 
                    await apiPost('/private/iam/teams', Object.fromEntries(fd)); 
                    toast.success('Team created successfully'); 
                    e.currentTarget.reset(); 
                    loadTeamEcosystem(); 
                  } catch (error) { 
                    toast.error(apiErrorMessage(error, 'Failed to create team')); 
                  }
                }} className="mt-4 space-y-3 text-xs">
                  <input type="text" name="name" required placeholder="Strategic Sourcing" className="w-full rounded-none border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                  <input type="text" name="description" placeholder="Team purpose and responsibility" className="w-full rounded-none border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                  <Button type="submit" className="rounded-none text-xs font-bold w-full sm:w-auto">Create Team</Button>
                </form>
              </Card>
            </div>
          </div>
          
          <Card className="rounded-none border-slate-200">
            <CardTitle>Pending Invitations</CardTitle>
            <div className="mt-4 space-y-2">
              {invitations.length === 0 ? (
                <p className="text-xs text-slate-500 italic">No pending invitations.</p>
              ) : (
                invitations.map((invite) => (
                  <div key={invite.id} className="flex flex-col gap-2 border border-slate-100 p-3 sm:flex-row sm:items-center justify-between text-xs hover:border-slate-300 transition-colors">
                    <div className="flex-1">
                      <p className="font-bold text-slate-800">{invite.email}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">{formatRoleLabel(invite.role)} · expires {new Date(invite.expires_at).toLocaleDateString()}</p>
                    </div>
                    <Button variant="outline" onClick={async () => { 
                      try { 
                        await apiDelete(`/auth/invitations/${invite.id}`); 
                        toast.success('Invitation revoked successfully'); 
                        loadTeamEcosystem(); 
                      } catch { 
                        toast.error('Failed to revoke invitation'); 
                      } 
                    }} className="rounded-none text-xs">Revoke</Button>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ============================================ */}
      {/* MODAL COMPONENTS */}
      {/* ============================================ */}

      {/* Dynamic Add/Edit Modals */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={`${editTarget ? 'Edit' : 'Add'} ${modalType.toUpperCase()}`}>
        <form onSubmit={handleModalSubmit} className="space-y-4 text-xs mt-3">
          
          {/* Form fields for ADDRESS */}
          {modalType === 'address' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Address Type</label>
                  <select name="address_type" defaultValue={editTarget?.address_type || 'headquarters'}
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900">
                    <option value="headquarters">Headquarters</option>
                    <option value="factory">Manufacturing Factory</option>
                    <option value="warehouse">Warehouse Hub</option>
                    <option value="branch">Branch Office</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" name="is_primary" defaultChecked={editTarget?.is_primary}
                      className="rounded border-slate-300 text-indigo-600 w-4.5 h-4.5 cursor-pointer" />
                    <span className="font-bold text-slate-700">Set as Primary Address</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Address Line 1</label>
                <input type="text" name="address_line_1" defaultValue={editTarget?.address_line_1 || ''} required
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Address Line 2 (Optional)</label>
                <input type="text" name="address_line_2" defaultValue={editTarget?.address_line_2 || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">City</label>
                  <input type="text" name="city" defaultValue={editTarget?.city || ''} required
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">State / Province</label>
                  <input type="text" name="state" defaultValue={editTarget?.state || ''} required
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">PIN / Postal Code</label>
                  <input type="text" name="pin_code" defaultValue={editTarget?.pin_code || ''} required
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono" />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Country</label>
                <select name="country" defaultValue={editTarget?.country || 'India'} required
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900">
                  {editTarget?.country && !COUNTRY_CODES.some((c) => c.name === editTarget?.country) && (
                    <option value={editTarget.country}>{editTarget.country}</option>
                  )}
                  {COUNTRY_CODES.map((c) => (
                    <option key={`edit-country-${c.iso}`} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Form fields for CERTIFICATIONS */}
          {modalType === 'certification' && (
            <div className="space-y-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Certification Name (Type)</label>
                <input type="text" name="certification_type" placeholder="e.g. ISO 9001:2015, WHO GMP" defaultValue={editTarget?.certification_type || ''} required
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Certification Number</label>
                <input type="text" name="certification_number" placeholder="QA-88291" defaultValue={editTarget?.certification_number || ''} required
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Issuing Body</label>
                  <input type="text" name="issuing_body" placeholder="e.g. SGS, TUV" defaultValue={editTarget?.issuing_body || ''} required
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Issued Date</label>
                  <input type="date" name="issued_date" defaultValue={editTarget?.issued_date ? editTarget.issued_date.split('T')[0] : ''} required
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Expiry Date</label>
                  <input type="date" name="expiry_date" defaultValue={editTarget?.expiry_date ? editTarget.expiry_date.split('T')[0] : ''} required
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Certificate Document URL</label>
                <input type="url" name="document_url" placeholder="https://example.com/certificate.pdf" defaultValue={editTarget?.document_url || ''}
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>
            </div>
          )}

          {/* Form fields for SCM DOCUMENTS */}
          {modalType === 'document' && (
            <div className="space-y-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Document Title</label>
                <input type="text" name="document_name" placeholder="e.g. Corporate Brochure 2026, Safety Audit Log" required
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Document Type</label>
                  <select name="document_type" defaultValue="brochure"
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900">
                    <option value="brochure">Product Brochure / Catalog</option>
                    <option value="audit_report">Factory Audit Report</option>
                    <option value="safety_compliance">Safety Compliance</option>
                    <option value="financial_statement">Financial Credential</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">File Size in MB (Optional)</label>
                  <input type="number" name="file_size_mb" step="0.1" placeholder="e.g. 2.4"
                    className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono" />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Document File URL</label>
                <input type="url" name="document_url" placeholder="https://example.com/brochure.pdf" required
                  className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900" />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3.5 mt-5">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)} className="rounded-none text-xs">
              Cancel
            </Button>
            <Button type="submit" className="rounded-none text-xs font-bold">
              Submit Details
            </Button>
          </div>
        </form>
      </Modal>

      {/* Associated Company Modal */}
      <Modal isOpen={associatedModalOpen} onClose={() => setAssociatedModalOpen(false)} title={`${editingCompanyIndex === 'new' ? 'Add' : 'Edit'} Associated Company`}>
        <form onSubmit={handleAssociatedCompanySubmit} className="space-y-4 text-xs mt-3">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Company / Site Name</label>
            <input
              type="text"
              required
              placeholder="e.g. Mumbai Manufacturing Unit, Tech Hub subsidiary"
              value={associatedName}
              onChange={(e) => setAssociatedName(e.target.value)}
              className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Location Details / Address</label>
            <input
              type="text"
              placeholder="e.g. Kurla Industrial Area, Mumbai, India"
              value={associatedLocationName}
              onChange={(e) => setAssociatedLocationName(e.target.value)}
              className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Latitude</label>
              <input
                type="number"
                step="any"
                placeholder="e.g. 19.0760"
                value={associatedLat}
                onChange={(e) => setAssociatedLat(e.target.value)}
                className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Longitude</label>
              <input
                type="number"
                step="any"
                placeholder="e.g. 72.8777"
                value={associatedLng}
                onChange={(e) => setAssociatedLng(e.target.value)}
                className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono"
              />
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => {
              localStorage.setItem('temp_company_form', JSON.stringify({
                name: associatedName,
                location_name: associatedLocationName,
                latitude: associatedLat,
                longitude: associatedLng,
              }));
              router.push(`/workspace/geo?mode=pick-coordinate&companyIndex=${editingCompanyIndex}`);
            }}
            className="w-auto rounded-none whitespace-nowrap bg-slate-800 text-white hover:bg-slate-700"
            leftIcon={<MapPin className="w-3.5 h-3.5" />}
          >
            Pick from Map
          </Button>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3.5 mt-5">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setAssociatedModalOpen(false);
                setEditingCompanyIndex(null);
              }}
              className="rounded-none text-xs"
            >
              Cancel
            </Button>
            <Button type="submit" className="rounded-none text-xs font-bold">
              Confirm Company Details
            </Button>
          </div>
        </form>
      </Modal>

      {/* User Location Add/Edit Modal */}
      <Modal
        isOpen={locationModalOpen}
        onClose={() => { setLocationModalOpen(false); setEditingLocation(null); }}
        title={editingLocation ? 'Edit Location' : 'Add New Location'}
      >
        <form onSubmit={handleAddLocation} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Location Label <span className="text-red-500">*</span></label>
            <input
              type="text"
              name="loc_label"
              required
              placeholder="e.g. Head Office, Warehouse, Factory"
              value={userLocLabel}
              onChange={(e) => setUserLocLabel(e.target.value)}
              className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Address Line <span className="text-red-500">*</span></label>
            <input
              type="text"
              name="loc_address"
              required
              placeholder="e.g. Plot No 45, MIDC Industrial Area"
              value={userLocAddress}
              onChange={(e) => setUserLocAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">City <span className="text-red-500">*</span></label>
              <input
                type="text"
                name="loc_city"
                required
                placeholder="e.g. Mumbai"
                value={userLocCity}
                onChange={(e) => setUserLocCity(e.target.value)}
                className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">State / Province <span className="text-red-500">*</span></label>
              <input
                type="text"
                name="loc_state"
                required
                placeholder="e.g. Maharashtra"
                value={userLocState}
                onChange={(e) => setUserLocState(e.target.value)}
                className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Country <span className="text-red-500">*</span></label>
              <select
                name="loc_country"
                required
                value={userLocCountry}
                onChange={(e) => setUserLocCountry(e.target.value)}
                className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
              >
                {userLocCountry && !COUNTRY_CODES.some((c) => c.name === userLocCountry) && (
                  <option value={userLocCountry}>{userLocCountry}</option>
                )}
                {COUNTRY_CODES.map((c) => (
                  <option key={`loc-${c.iso}`} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">PIN / ZIP Code</label>
              <input
                type="text"
                name="loc_pin_code"
                placeholder="e.g. 400001"
                value={userLocPinCode}
                onChange={(e) => setUserLocPinCode(e.target.value)}
                className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>
          </div>

          {/* Coordinates Section */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Latitude</label>
              <input
                type="number"
                step="any"
                name="loc_latitude"
                placeholder="e.g. 19.0760"
                value={userLocLat}
                onChange={(e) => setUserLocLat(e.target.value)}
                className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Longitude</label>
              <input
                type="number"
                step="any"
                name="loc_longitude"
                placeholder="e.g. 72.8777"
                value={userLocLng}
                onChange={(e) => setUserLocLng(e.target.value)}
                className="w-full px-3 py-2 rounded-none border border-slate-200 bg-white text-slate-800 outline-none focus:ring-1 focus:ring-slate-900 font-mono"
              />
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => {
              localStorage.setItem('temp_user_location_form', JSON.stringify({
                label: userLocLabel,
                address: userLocAddress,
                city: userLocCity,
                state: userLocState,
                country: userLocCountry,
                pin_code: userLocPinCode,
                latitude: userLocLat,
                longitude: userLocLng,
              }));
              const indexId = editingLocation?.id || 'new';
              router.push(`/workspace/geo?mode=pick-coordinate&companyIndex=user-loc-${indexId}`);
            }}
            className="w-auto rounded-none whitespace-nowrap bg-slate-800 text-white hover:bg-slate-700"
            leftIcon={<MapPin className="w-3.5 h-3.5" />}
          >
            Pick from Map
          </Button>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3.5 mt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => { setLocationModalOpen(false); setEditingLocation(null); }}
              className="rounded-none text-xs"
            >
              Cancel
            </Button>
            <Button type="submit" className="rounded-none text-xs font-bold">
              {editingLocation && userLocations.some(l => l.id === editingLocation.id) ? 'Update Location' : 'Add Location'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={!!pendingConfirm}
        onClose={() => setPendingConfirm(null)}
        onConfirm={() => void pendingConfirm?.onConfirm()}
        title={pendingConfirm?.title || 'Confirm action'}
        message={pendingConfirm?.message || ''}
        confirmLabel={pendingConfirm?.confirmLabel || 'Confirm'}
        variant={pendingConfirm?.variant || 'danger'}
      />
    </div>
  );
}
