import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type LanguageCode = 'en' | 'hi' | 'es' | 'fr' | 'de' | 'zh-CN' | 'ar' | 'ja' | 'ko' | 'pt' | 'ru' | 'it';

export interface Language {
  code: LanguageCode;
  name: string;
  nativeName: string;
  isRTL: boolean;
  flag: string;
}

export const SUPPORTED_LANGUAGES: Language[] = [
  { code: 'en', name: 'English', nativeName: 'English', isRTL: false, flag: '🇺🇸' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', isRTL: false, flag: '🇮🇳' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', isRTL: false, flag: '🇪🇸' },
  { code: 'fr', name: 'French', nativeName: 'Français', isRTL: false, flag: '🇫🇷' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', isRTL: false, flag: '🇩🇪' },
  { code: 'zh-CN', name: 'Chinese (Simplified)', nativeName: '中文 (简体)', isRTL: false, flag: '🇨🇳' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', isRTL: true, flag: '🇸🇦' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', isRTL: false, flag: '🇯🇵' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', isRTL: false, flag: '🇰🇷' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', isRTL: false, flag: '🇵🇹' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', isRTL: false, flag: '🇷🇺' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', isRTL: false, flag: '🇮🇹' },
];

export interface TranslationOptions {
  count?: number;
  interpolations?: Record<string, string | number>;
  fallbackLanguage?: LanguageCode;
}

interface I18nState {
  currentLanguage: LanguageCode;
  fallbackLanguage: LanguageCode;
  translations: Partial<Record<LanguageCode, Record<string, Record<string, string>>>>;
  formattingPreferences: {
    dateFormat: string;
    timeFormat: '12h' | '24h';
    firstDayOfWeek: 0 | 1 | 6;
    numberFormat: {
      decimalSeparator: string;
      thousandsSeparator: string;
      decimalPlaces: number;
    };
    currency: {
      code: string;
      symbol?: string;
      symbolPosition: 'prefix' | 'suffix';
      decimalPlaces: number;
    };
  };
  setLanguage: (code: LanguageCode) => Promise<void>;
  translate: (key: string, namespace: string, options?: TranslationOptions) => string;
  translateBatch: (keys: string[], namespace: string, options?: TranslationOptions) => Record<string, string>;
  loadNamespace: (namespace: string) => Promise<void>;
  setFormattingPreferences: (prefs: Partial<I18nState['formattingPreferences']>) => void;
  formatDate: (date: Date) => string;
  formatNumber: (value: number, options?: { decimalPlaces?: number }) => string;
  formatCurrency: (value: number) => string;
}

const DEFAULT_FORMATTING = {
  dateFormat: 'YYYY-MM-DD',
  timeFormat: '24h' as const,
  firstDayOfWeek: 1 as const,
  numberFormat: {
    decimalSeparator: '.',
    thousandsSeparator: ',',
    decimalPlaces: 2,
  },
  currency: {
    code: 'INR',
    symbolPosition: 'prefix' as const,
    decimalPlaces: 2,
  },
};

const LANGUAGE_FORMATTING: Record<LanguageCode, Partial<I18nState['formattingPreferences']>> = {
  'en': { dateFormat: 'MM/DD/YYYY', currency: { code: 'USD', symbol: '$', symbolPosition: 'prefix', decimalPlaces: 2 } },
  'hi': { dateFormat: 'DD/MM/YYYY', currency: { code: 'INR', symbol: '₹', symbolPosition: 'prefix', decimalPlaces: 2 } },
  'es': { dateFormat: 'DD/MM/YYYY', currency: { code: 'EUR', symbol: '€', symbolPosition: 'suffix', decimalPlaces: 2 } },
  'fr': { dateFormat: 'DD/MM/YYYY', currency: { code: 'EUR', symbol: '€', symbolPosition: 'suffix', decimalPlaces: 2 } },
  'de': { dateFormat: 'DD.MM.YYYY', currency: { code: 'EUR', symbol: '€', symbolPosition: 'suffix', decimalPlaces: 2 } },
  'zh-CN': { dateFormat: 'YYYY/MM/DD', currency: { code: 'CNY', symbol: '¥', symbolPosition: 'prefix', decimalPlaces: 2 } },
  'ar': { dateFormat: 'DD/MM/YYYY', currency: { code: 'SAR', symbol: '﷼', symbolPosition: 'prefix', decimalPlaces: 2 } },
  'ja': { dateFormat: 'YYYY/MM/DD', currency: { code: 'JPY', symbol: '¥', symbolPosition: 'prefix', decimalPlaces: 0 } },
  'ko': { dateFormat: 'YYYY.MM.DD', currency: { code: 'KRW', symbol: '₩', symbolPosition: 'prefix', decimalPlaces: 0 } },
  'pt': { dateFormat: 'DD/MM/YYYY', currency: { code: 'BRL', symbol: 'R$', symbolPosition: 'prefix', decimalPlaces: 2 } },
  'ru': { dateFormat: 'DD.MM.YYYY', currency: { code: 'RUB', symbol: '₽', symbolPosition: 'suffix', decimalPlaces: 2 } },
  'it': { dateFormat: 'DD/MM/YYYY', currency: { code: 'EUR', symbol: '€', symbolPosition: 'suffix', decimalPlaces: 2 } },
};

export const useI18n = create<I18nState>()(
  persist(
    (set, get) => ({
      currentLanguage: 'en',
      fallbackLanguage: 'en',
      translations: {},
      formattingPreferences: DEFAULT_FORMATTING,

      setLanguage: async (code: LanguageCode) => {
        const { loadNamespace } = get();
        set({ currentLanguage: code });

        // Update formatting preferences based on language
        const langFormat = LANGUAGE_FORMATTING[code] || {};
        set(state => ({
          formattingPreferences: { ...state.formattingPreferences, ...langFormat },
        }));

        // Load common namespaces
        await Promise.all([
          loadNamespace('common'),
          loadNamespace('navigation'),
          loadNamespace('forms'),
          loadNamespace('errors'),
        ]);
      },

      translate: (key: string, namespace: string, options: TranslationOptions = {}) => {
        const { currentLanguage, fallbackLanguage, translations, formattingPreferences } = get();
        const lang = options.fallbackLanguage || currentLanguage;
        const fallback = options.fallbackLanguage || fallbackLanguage;

        const nsTranslations = translations[lang]?.[namespace];
        const fallbackTranslations = translations[fallback]?.[namespace];

        let translation = nsTranslations?.[key];

        // Handle pluralization
        if (options.count !== undefined && options.count !== 1) {
          const pluralKey = `${key}::plural`;
          const pluralForms = nsTranslations?.[pluralKey];
          if (pluralForms) {
            try {
              const forms = JSON.parse(pluralForms);
              if (options.count === 0 && forms.zero) translation = forms.zero;
              else if (options.count === 1 && forms.one) translation = forms.one;
              else if (forms.other) translation = forms.other;
            } catch {
              // Fall through to singular
            }
          }
        }

        // Fallback
        if (!translation && lang !== fallback) {
          translation = fallbackTranslations?.[key];
        }

        // Ultimate fallback
        if (!translation) {
          translation = key;
        }

        // Apply interpolations
        if (options.interpolations) {
          translation = translation.replace(/\{\{(\w+)\}\}/g, (match, key) => {
            return options.interpolations![key]?.toString() || match;
          });
        }

        return translation;
      },

      translateBatch: (keys: string[], namespace: string, options: TranslationOptions = {}) => {
        const result: Record<string, string> = {};
        for (const key of keys) {
          result[key] = get().translate(key, namespace, options);
        }
        return result;
      },

      loadNamespace: async (namespace: string) => {
        const { currentLanguage } = get();

        try {
          // In real implementation, fetch from API
          // const response = await api.get(`/private/i18n/namespace/${namespace}`, { params: { language: currentLanguage } });
          // const translations = response.data.translations;

          // Mock translations for demo
          const mockTranslations: Record<string, Record<string, string>> = {
            common: {
              'button.save': 'Save',
              'button.cancel': 'Cancel',
              'button.delete': 'Delete',
              'button.edit': 'Edit',
              'button.create': 'Create',
              'button.search': 'Search',
              'button.filter': 'Filter',
              'button.export': 'Export',
              'button.import': 'Import',
              'button.refresh': 'Refresh',
              'button.loading': 'Loading...',
              'button.submit': 'Submit',
              'button.confirm': 'Confirm',
              'button.close': 'Close',
              'status.active': 'Active',
              'status.inactive': 'Inactive',
              'status.pending': 'Pending',
              'status.completed': 'Completed',
              'status.failed': 'Failed',
              'confirm.delete': 'Are you sure you want to delete this item?',
              'confirm.unsaved_changes': 'You have unsaved changes. Are you sure you want to leave?',
            },
            navigation: {
              'nav.dashboard': 'Dashboard',
              'nav.catalog': 'Catalog',
              'nav.procurement': 'Procurement',
              'nav.orders': 'Orders',
              'nav.inventory': 'Inventory',
              'nav.suppliers': 'Suppliers',
              'nav.analytics': 'Analytics',
              'nav.reports': 'Reports',
              'nav.settings': 'Settings',
              'nav.profile': 'Profile',
              'nav.logout': 'Logout',
            },
            forms: {
              'form.required': 'This field is required',
              'form.invalid_email': 'Please enter a valid email address',
              'form.invalid_number': 'Please enter a valid number',
              'form.min_length': 'Must be at least {{min}} characters',
              'form.max_length': 'Must be no more than {{max}} characters',
              'form.pattern_mismatch': 'Invalid format',
            },
            errors: {
              'error.not_found': 'The requested resource was not found',
              'error.unauthorized': 'You are not authorized to perform this action',
              'error.forbidden': 'Access denied',
              'error.server_error': 'An unexpected error occurred. Please try again later.',
              'error.network_error': 'Network error. Please check your connection.',
              'error.validation_failed': 'Validation failed. Please check your input.',
            },
          };

          set(state => ({
            translations: {
              ...state.translations,
              [currentLanguage]: {
                ...state.translations[currentLanguage],
                [namespace]: mockTranslations[namespace] || {},
              },
            },
          }));
        } catch (error) {
          console.error(`Failed to load namespace ${namespace}:`, error);
        }
      },

      setFormattingPreferences: (prefs) => {
        set(state => ({
          formattingPreferences: {
            ...state.formattingPreferences,
            ...prefs,
            numberFormat: { ...state.formattingPreferences.numberFormat, ...prefs.numberFormat },
            currency: { ...state.formattingPreferences.currency, ...prefs.currency },
          },
        }));
      },

      formatDate: (date: Date) => {
        const { formattingPreferences } = get();
        const format = formattingPreferences.dateFormat;

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');

        return format
          .replace('YYYY', String(year))
          .replace('MM', month)
          .replace('DD', day);
      },

      formatNumber: (value: number, options?: { decimalPlaces?: number }) => {
        const { formattingPreferences } = get();
        const fmt = formattingPreferences.numberFormat;
        const decimalPlaces = options?.decimalPlaces ?? fmt.decimalPlaces ?? 2;
        const decimalSep = fmt.decimalSeparator || '.';
        const thousandsSep = fmt.thousandsSeparator || ',';

        const parts = value.toFixed(decimalPlaces).split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSep);
        return parts.join(decimalSep);
      },

      formatCurrency: (value: number) => {
        const { formattingPreferences } = get();
        const currency = formattingPreferences.currency;
        const code = currency.code || 'INR';
        const symbol = getCurrencySymbol(code);
        const position = currency.symbolPosition || 'prefix';
        const decimals = currency.decimalPlaces ?? 2;

        const formatted = get().formatNumber(value, { decimalPlaces: decimals });

        return position === 'prefix' ? `${symbol}${formatted}` : `${formatted}${symbol}`;
      },
    }),
    {
      name: 'i18n-storage',
      partialize: (state) => ({
        currentLanguage: state.currentLanguage,
        fallbackLanguage: state.fallbackLanguage,
        formattingPreferences: state.formattingPreferences,
      }),
    }
  )
);

function getCurrencySymbol(code: string): string {
  const symbols: Record<string, string> = {
    INR: '₹',
    USD: '$',
    EUR: '€',
    GBP: '£',
    JPY: '¥',
    CNY: '¥',
    KRW: '₩',
    BRL: 'R$',
    RUB: '₽',
    SAR: '﷼',
  };
  return symbols[code] || code + ' ';
}

// Hook for easy access to translations
export function useTranslation(namespace: string) {
  const { translate, translateBatch, currentLanguage, loadNamespace } = useI18n();

  return {
    t: (key: string, options?: TranslationOptions) => translate(key, namespace, options),
    tBatch: (keys: string[], options?: TranslationOptions) => translateBatch(keys, namespace, options),
    language: currentLanguage,
    loadNamespace: () => loadNamespace(namespace),
  };
}

// Hook for formatting
export function useFormatting() {
  const { formatDate, formatNumber, formatCurrency, formattingPreferences } = useI18n();

  return {
    formatDate,
    formatNumber,
    formatCurrency,
    preferences: formattingPreferences,
  };
}
