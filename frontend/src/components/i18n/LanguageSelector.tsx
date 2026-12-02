'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Locale, SUPPORTED_LOCALES, getLocaleConfig, getTranslation, formatNumber, formatCurrency, formatDate, formatTime, formatDateTime, formatRelativeTime, pluralize, DEFAULT_LOCALE, FALLBACK_LOCALE } from '@/lib/i18n';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip } from '@/components/ui/tooltip';
import { Globe, ChevronDown, Check } from 'lucide-react';

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (value: number, currency?: string, options?: Intl.NumberFormatOptions) => string;
  formatDate: (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatTime: (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatDateTime: (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatRelativeTime: (date: Date | string | number) => string;
  pluralize: (count: number, singular: string, plural?: string) => string;
  isRTL: boolean;
  localeConfig: ReturnType<typeof getLocaleConfig>;
  availableLocales: ReturnType<typeof getLocaleConfig>[];
}

const I18nContext = createContext<I18nContextType | null>(null);

export function I18nProvider({ children, defaultLocale = DEFAULT_LOCALE }: { children: ReactNode; defaultLocale?: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('indnet-locale') as Locale) || defaultLocale;
    }
    return defaultLocale;
  });

  const localeConfig = getLocaleConfig(locale);
  const [availableLocales] = useState(SUPPORTED_LOCALES);

  useEffect(() => {
    localStorage.setItem('indnet-locale', locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = localeConfig.rtl ? 'rtl' : 'ltr';
  }, [locale, localeConfig.rtl]);

  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale);
  }, []);

  const t = useCallback((key: string, params?: Record<string, string | number>): string => {
    let translation = getTranslation(locale, key);

    if (params) {
      Object.entries(params).forEach(([paramKey, paramValue]) => {
        translation = translation.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramValue));
      });
    }

    return translation;
  }, [locale]);

  const value: I18nContextType = {
    locale,
    setLocale,
    t,
    formatNumber: (value, options) => formatNumber(locale, value, options),
    formatCurrency: (value, currency, options) => formatCurrency(locale, value, currency, options),
    formatDate: (date, options) => formatDate(locale, date, options),
    formatTime: (date, options) => formatTime(locale, date, options),
    formatDateTime: (date, options) => formatDateTime(locale, date, options),
    formatRelativeTime: (date) => formatRelativeTime(locale, date),
    pluralize: (count, singular, plural) => pluralize(locale, count, singular, plural),
    isRTL: localeConfig.rtl,
    localeConfig,
    availableLocales,
  };

  return (
    <I18nContext.Provider value={value}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextType {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return context;
}

export function LanguageSelector({ variant = 'dropdown' }: { variant?: 'dropdown' | 'select' | 'buttons' } = {}) {
  const { locale, setLocale, availableLocales, localeConfig } = useI18n();

  if (variant === 'select') {
    return (
      <Select value={locale} onValueChange={setLocale}>
        <SelectTrigger className="w-[180px]">
          <SelectValue placeholder="Language" />
        </SelectTrigger>
        <SelectContent>
          {availableLocales.map((loc) => (
            <SelectItem key={loc.code} value={loc.code}>
              <span className="flex items-center gap-2">
                <span>{loc.flag}</span>
                <span>{loc.nativeName}</span>
                {loc.code === locale && <Check className="h-3.5 w-3.5 text-slate-900 ml-auto" />}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (variant === 'buttons') {
    return (
      <div className="flex items-center gap-1" role="group" aria-label="Language selection">
        {availableLocales.map((loc) => (
          <Button
            key={loc.code}
            variant={locale === loc.code ? 'default' : 'outline'}
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => setLocale(loc.code)}
            aria-pressed={locale === loc.code}
            aria-label={loc.nativeName}
          >
            <span className="text-lg">{loc.flag}</span>
          </Button>
        ))}
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Globe className="h-4 w-4" />
          <span>{localeConfig.flag} {localeConfig.nativeName}</span>
          <ChevronDown className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {availableLocales.map((loc) => (
          <DropdownMenuItem
            key={loc.code}
            onClick={() => setLocale(loc.code)}
            className="flex items-center gap-2"
          >
            <span className="text-lg">{loc.flag}</span>
            <span className="flex-1">{loc.nativeName}</span>
            {loc.code === locale && <Check className="h-4 w-4 text-slate-900" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TranslatedText({ key, params, fallback }: { key: string; params?: Record<string, string | number>; fallback?: string }) {
  const { t } = useI18n();
  const translation = t(key, params);
  return <>{translation !== key ? translation : (fallback || key)}</>;
}

export function FormattedNumber({ value, options }: { value: number; options?: Intl.NumberFormatOptions }) {
  const { formatNumber } = useI18n();
  return <>{formatNumber(value, options)}</>;
}

export function FormattedCurrency({ value, currency, options }: { value: number; currency?: string; options?: Intl.NumberFormatOptions }) {
  const { formatCurrency } = useI18n();
  return <>{formatCurrency(value, currency, options)}</>;
}

export function FormattedDate({ date, options }: { date: Date | string | number; options?: Intl.DateTimeFormatOptions }) {
  const { formatDate } = useI18n();
  return <>{formatDate(date, options)}</>;
}

export function FormattedTime({ date, options }: { date: Date | string | number; options?: Intl.DateTimeFormatOptions }) {
  const { formatTime } = useI18n();
  return <>{formatTime(date, options)}</>;
}

export function FormattedDateTime({ date, options }: { date: Date | string | number; options?: Intl.DateTimeFormatOptions }) {
  const { formatDateTime } = useI18n();
  return <>{formatDateTime(date, options)}</>;
}

export function FormattedRelativeTime({ date }: { date: Date | string | number }) {
  const { formatRelativeTime } = useI18n();
  return <>{formatRelativeTime(date)}</>;
}

export function Pluralized({ count, singular, plural }: { count: number; singular: string; plural?: string }) {
  const { pluralize } = useI18n();
  return <>{pluralize(count, singular, plural)}</>;
}

export function RTLProvider({ children }: { children: ReactNode }) {
  const { isRTL } = useI18n();
  return <div dir={isRTL ? 'rtl' : 'ltr'}>{children}</div>;
}