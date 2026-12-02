'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BellRing, CheckCircle2 } from '@/components/icons/lucide-fallback';
import { apiGet, apiPost } from '@/lib/api';
import {
  SELLER_COMPANY_NOTIFICATION,
  SELLER_LISTING_NOTIFICATION,
} from '@/lib/seller-onboarding';

type OnboardingStep = 'company' | 'listing' | null;

interface OnboardingNotification {
  id: string;
  type: string;
  is_read: boolean;
}

const COMPANY_HREF = '/workspace/account?tab=business&next=listing';
const LISTING_HREF = '/workspace/products?onboarding=listing';

export function SellerOnboardingNotice({
  userId,
  isPersonal,
  isAccountKindLoading,
}: {
  userId?: string;
  isPersonal: boolean;
  isAccountKindLoading: boolean;
}) {
  const [step, setStep] = useState<OnboardingStep>(null);
  const creatingTypes = useRef(new Set<string>());

  useEffect(() => {
    if (!userId || isAccountKindLoading) return;
    let active = true;

    const syncOnboarding = async () => {
      let nextStep: OnboardingStep;
      if (isPersonal) {
        nextStep = 'company';
      } else {
        const setup = await apiGet<any>('/me/profile/setup-status');
        if (!setup?.exists || !setup?.is_complete) {
          nextStep = 'company';
        } else {
          const response = await apiGet<any>('/public/catalog/admin/products');
          const listings = Array.isArray(response)
            ? response
            : Array.isArray(response?.products)
              ? response.products
              : [];
          nextStep = listings.length ? null : 'listing';
        }
      }

      if (!active) return;
      setStep(nextStep);

      const notifications = await apiGet<OnboardingNotification[]>(
        '/private/notifications',
      ).catch(() => []);
      const items = Array.isArray(notifications) ? notifications : [];

      const markRead = (type: string) => {
        for (const notification of items) {
          if (notification.type === type && !notification.is_read) {
            void apiPost(
              '/private/notifications/' + notification.id + '/read',
              {},
            ).catch(() => {});
          }
        }
      };

      const createOnce = async (
        type: string,
        title: string,
        body: string,
        action: string,
      ) => {
        if (items.some((notification) => notification.type === type)) return;
        if (creatingTypes.current.has(type)) return;
        creatingTypes.current.add(type);
        try {
          await apiPost('/private/notifications', {
            type,
            title,
            body,
            priority: 'normal',
            action_data: { action },
          });
        } catch {
          // The persistent dashboard card remains available if notification
          // delivery is temporarily unavailable.
        } finally {
          creatingTypes.current.delete(type);
        }
      };

      if (nextStep === 'company') {
        markRead(SELLER_LISTING_NOTIFICATION);
        await createOnce(
          SELLER_COMPANY_NOTIFICATION,
          'Register your business and start selling',
          'Complete Business Identity to unlock seller tools. After registration, you will go straight to the guided product or service listing.',
          COMPANY_HREF,
        );
      } else if (nextStep === 'listing') {
        markRead(SELLER_COMPANY_NOTIFICATION);
        await createOnce(
          SELLER_LISTING_NOTIFICATION,
          'List your first product or service',
          'Your company is ready. Add a listing with guided steps for its details, pricing, and publishing.',
          LISTING_HREF,
        );
      } else {
        markRead(SELLER_COMPANY_NOTIFICATION);
        markRead(SELLER_LISTING_NOTIFICATION);
      }
    };

    void syncOnboarding().catch(() => {
      if (active) setStep(null);
    });

    return () => {
      active = false;
    };
  }, [userId, isPersonal, isAccountKindLoading]);

  if (!step) return null;

  const companyStep = step === 'company';
  const target = companyStep ? COMPANY_HREF : LISTING_HREF;

  return (
    <section
      role="status"
      className="flex flex-col gap-4 border border-amber-200 border-l-4 border-l-amber-500 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-amber-200 bg-white text-amber-700">
          <BellRing className="h-5 w-5" />
        </div>
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-amber-800">
            Seller setup · action needed
          </p>
          <h2 className="mt-1 text-sm font-black text-slate-900">
            {companyStep
              ? 'Register your business to list products or services'
              : 'Your company is ready. List your first product or service'}
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
            {companyStep
              ? 'Complete your Business Identity once. We’ll then take you straight to a guided listing form.'
              : 'Follow the guided steps to add the listing details, pricing, and publishing options.'}
          </p>
          <ol className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[11px] font-semibold">
            <li className="flex items-center gap-1.5 text-slate-700">
              {companyStep ? (
                <span className="flex h-4 w-4 items-center justify-center border border-amber-500 text-[9px] text-amber-800">1</span>
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              )}
              Register your business
            </li>
            <li className="flex items-center gap-1.5 text-slate-700">
              {companyStep ? (
                <span className="flex h-4 w-4 items-center justify-center border border-slate-300 text-[9px] text-slate-500">2</span>
              ) : (
                <span className="flex h-4 w-4 items-center justify-center border border-amber-500 text-[9px] text-amber-800">2</span>
              )}
              List a product or service
            </li>
          </ol>
        </div>
      </div>
      <Link
        href={target}
        prefetch={false}
        className="inline-flex shrink-0 items-center justify-center gap-2 border border-slate-900 bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-800"
      >
        {companyStep ? 'Register business' : 'Start listing'}
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </section>
  );
}
