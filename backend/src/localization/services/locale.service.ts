import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Locale } from '../entities/locale.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { LocaleStatus, LocaleType } from '../entities/locale.entity';

export interface LocaleResolutionResult {
  locale: Locale;
  fallback_chain: Locale[];
  exact_match: boolean;
}

export interface NumberFormatOptions {
  style?: 'decimal' | 'currency' | 'percent' | 'unit';
  currency?: string;
  unit?: string;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  minimumIntegerDigits?: number;
  useGrouping?: boolean;
  notation?: 'standard' | 'scientific' | 'engineering' | 'compact';
  compactDisplay?: 'short' | 'long';
}

export interface DateTimeFormatOptions {
  dateStyle?: 'full' | 'long' | 'medium' | 'short';
  timeStyle?: 'full' | 'long' | 'medium' | 'short';
  calendar?: string;
  hour12?: boolean;
  timeZone?: string;
}

@Injectable()
export class LocaleService {
  private readonly logger = new Logger(LocaleService.name);
  private localeCache = new Map<string, Locale>();
  private formatterCache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();

  constructor(
    @InjectRepository(Locale)
    private readonly localeRepo: Repository<Locale>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== Locale Resolution ====================

  async resolveLocale(
    organizationId: string,
    acceptLanguage: string,
    fallbackLocaleId?: string,
  ): Promise<LocaleResolutionResult> {
    // Parse Accept-Language header
    const preferences = this.parseAcceptLanguage(acceptLanguage);

    // Try exact matches first
    for (const { code, quality } of preferences) {
      const locale = await this.getLocaleByCode(organizationId, code);
      if (locale && locale.status === LocaleStatus.ACTIVE) {
        const fallbackChain = await this.getFallbackChain(locale);
        return { locale, fallback_chain: fallbackChain, exact_match: true };
      }
    }

    // Try partial matches (e.g., 'en-US' -> 'en')
    for (const { code } of preferences) {
      const baseCode = code.split('-')[0];
      const locale = await this.getLocaleByCode(organizationId, baseCode);
      if (locale && locale.status === LocaleStatus.ACTIVE) {
        const fallbackChain = await this.getFallbackChain(locale);
        return { locale, fallback_chain: fallbackChain, exact_match: false };
      }
    }

    // Use default locale
    const defaultLocale = await this.getDefaultLocale(organizationId);
    if (defaultLocale) {
      const fallbackChain = await this.getFallbackChain(defaultLocale);
      return { locale: defaultLocale, fallback_chain: fallbackChain, exact_match: false };
    }

    // Last resort: first active locale
    const anyLocale = await this.localeRepo.findOne({
      where: { organization_id: organizationId, status: LocaleStatus.ACTIVE },
      order: { is_default: 'DESC', code: 'ASC' },
    });

    if (anyLocale) {
      const fallbackChain = await this.getFallbackChain(anyLocale);
      return { locale: anyLocale, fallback_chain: fallbackChain, exact_match: false };
    }

    throw new Error('No active locales found for organization');
  }

  async getLocaleByCode(organizationId: string, code: string): Promise<Locale | null> {
    const cacheKey = `${organizationId}:${code}`;
    if (this.localeCache.has(cacheKey)) {
      return this.localeCache.get(cacheKey)!;
    }

    const locale = await this.localeRepo.findOne({
      where: { organization_id: organizationId, code },
    });

    if (locale) {
      this.localeCache.set(cacheKey, locale);
    }
    return locale;
  }

  async getDefaultLocale(organizationId: string): Promise<Locale | null> {
    const cacheKey = `${organizationId}:default`;
    if (this.localeCache.has(cacheKey)) {
      return this.localeCache.get(cacheKey)!;
    }

    const locale = await this.localeRepo.findOne({
      where: { organization_id: organizationId, is_default: true, status: LocaleStatus.ACTIVE },
    });

    if (locale) {
      this.localeCache.set(cacheKey, locale);
    }
    return locale;
  }

  private parseAcceptLanguage(header: string): Array<{ code: string; quality: number }> {
    if (!header) return [];

    return header
      .split(',')
      .map(part => {
        const [code, q] = part.trim().split(';');
        const quality = q ? parseFloat(q.replace('q=', '')) : 1;
        return { code: code.trim(), quality };
      })
      .sort((a, b) => b.quality - a.quality);
  }

  private async getFallbackChain(locale: Locale): Promise<Locale[]> {
    const chain: Locale[] = [locale];

    if (locale.parent_locale_ids?.length) {
      for (const parentId of locale.parent_locale_ids) {
        const parent = await this.localeRepo.findOneBy({ id: parentId });
        if (parent && parent.status === LocaleStatus.ACTIVE) {
          chain.push(parent);
        }
      }
    }

    // Add default locale if not already in chain
    const defaultLocale = await this.getDefaultLocale(locale.organization_id);
    if (defaultLocale && !chain.some(l => l.id === defaultLocale.id)) {
      chain.push(defaultLocale);
    }

    return chain;
  }

  // ==================== Number Formatting ====================

  formatNumber(locale: Locale, value: number, options: NumberFormatOptions = {}): string {
    const localeCode = this.getLocaleCode(locale);
    const cacheKey = `${localeCode}:number:${JSON.stringify(options)}`;

    let formatter = this.formatterCache.get(cacheKey) as Intl.NumberFormat | undefined;
    if (!formatter) {
      const formatOptions: Intl.NumberFormatOptions = {
        style: options.style || 'decimal',
        currency: options.currency || locale.currency_code,
        currencyDisplay: 'symbol',
        unit: options.unit,
        minimumFractionDigits: options.minimumFractionDigits ?? 0,
        maximumFractionDigits: options.maximumFractionDigits ?? (options.style === 'currency' ? 2 : 3),
        minimumIntegerDigits: options.minimumIntegerDigits ?? 1,
        useGrouping: options.useGrouping ?? true,
        notation: options.notation || 'standard',
        compactDisplay: options.compactDisplay,
      };

      formatter = new Intl.NumberFormat(localeCode, formatOptions);
      this.formatterCache.set(cacheKey, formatter);
    }

    let formatted = formatter.format(value);

    // Apply custom separators if specified
    if (locale.decimal_separator && locale.decimal_separator !== '.') {
      formatted = formatted.replace(/\./g, '§DECIMAL§').replace(/,/g, locale.thousand_separator || ',').replace(/§DECIMAL§/g, locale.decimal_separator);
    } else if (locale.thousand_separator && locale.thousand_separator !== ',') {
      formatted = formatted.replace(/,/g, locale.thousand_separator);
    }

    // Apply currency format if needed
    if (options.style === 'currency' && locale.currency_format) {
      // Custom currency formatting would go here
    }

    return formatted;
  }

  formatCurrency(locale: Locale, value: number, currency?: string, options: NumberFormatOptions = {}): string {
    return this.formatNumber(locale, value, {
      ...options,
      style: 'currency',
      currency: currency || locale.currency_code,
    });
  }

  formatPercent(locale: Locale, value: number, options: NumberFormatOptions = {}): string {
    return this.formatNumber(locale, value, {
      ...options,
      style: 'percent',
    });
  }

  // ==================== Date/Time Formatting ====================

  formatDate(locale: Locale, date: Date, options: DateTimeFormatOptions = {}): string {
    const localeCode = this.getLocaleCode(locale);
    const cacheKey = `${localeCode}:date:${JSON.stringify(options)}`;

    let formatter = this.formatterCache.get(cacheKey) as Intl.DateTimeFormat | undefined;
    if (!formatter) {
      const formatOptions: Intl.DateTimeFormatOptions = {
        dateStyle: options.dateStyle || 'medium',
        timeStyle: options.timeStyle,
        calendar: options.calendar || locale.calendar_system || 'gregory',
        hour12: options.hour12 ?? false,
        timeZone: options.timeZone || locale.timezone,
      };

      formatter = new Intl.DateTimeFormat(localeCode, formatOptions);
      this.formatterCache.set(cacheKey, formatter);
    }

    return formatter.format(date);
  }

  formatTime(locale: Locale, date: Date, options: DateTimeFormatOptions = {}): string {
    return this.formatDate(locale, date, { ...options, dateStyle: undefined, timeStyle: options.timeStyle || 'short' });
  }

  formatDateTime(locale: Locale, date: Date, options: DateTimeFormatOptions = {}): string {
    return this.formatDate(locale, date, { ...options, dateStyle: options.dateStyle || 'short', timeStyle: options.timeStyle || 'short' });
  }

  // ==================== Relative Time Formatting ====================

  formatRelativeTime(locale: Locale, value: number, unit: Intl.RelativeTimeFormatUnit): string {
    const localeCode = this.getLocaleCode(locale);
    const formatter = new Intl.RelativeTimeFormat(localeCode, { numeric: 'auto' });
    return formatter.format(value, unit);
  }

  formatRelativeTimeFromNow(locale: Locale, date: Date): string {
    const diffMs = date.getTime() - Date.now();
    const absDiffMs = Math.abs(diffMs);

    if (absDiffMs < 60000) {
      const seconds = Math.round(diffMs / 1000);
      return this.formatRelativeTime(locale, seconds, 'second');
    } else if (absDiffMs < 3600000) {
      const minutes = Math.round(diffMs / 60000);
      return this.formatRelativeTime(locale, minutes, 'minute');
    } else if (absDiffMs < 86400000) {
      const hours = Math.round(diffMs / 3600000);
      return this.formatRelativeTime(locale, hours, 'hour');
    } else if (absDiffMs < 604800000) {
      const days = Math.round(diffMs / 86400000);
      return this.formatRelativeTime(locale, days, 'day');
    } else if (absDiffMs < 2592000000) {
      const weeks = Math.round(diffMs / 604800000);
      return this.formatRelativeTime(locale, weeks, 'week');
    } else if (absDiffMs < 31536000000) {
      const months = Math.round(diffMs / 2592000000);
      return this.formatRelativeTime(locale, months, 'month');
    } else {
      const years = Math.round(diffMs / 31536000000);
      return this.formatRelativeTime(locale, years, 'year');
    }
  }

  // ==================== List Formatting ====================

  formatList(locale: Locale, items: string[], style: 'standard' | 'or' | 'unit' = 'standard'): string {
    const localeCode = this.getLocaleCode(locale);
    const type: Intl.ListFormatType = style === 'or' ? 'disjunction' : style === 'unit' ? 'unit' : 'conjunction';
    const formatter = new Intl.ListFormat(localeCode, { style: 'long', type });
    return formatter.format(items);
  }

  // ==================== Pluralization ====================

  getPluralCategory(locale: Locale, count: number): string {
    // Use CLDR plural rules if available
    if (locale.plural_rules) {
      // This would use a proper CLDR plural rules implementation
      // For now, use Intl.PluralRules
    }

    try {
      const localeCode = this.getLocaleCode(locale);
      const pr = new Intl.PluralRules(localeCode);
      return pr.select(count);
    } catch {
      // Fallback to simple English rules
      if (count === 0) return 'zero';
      if (count === 1) return 'one';
      return 'other';
    }
  }

  // ==================== ICU MessageFormat Support ====================

  formatICUMessage(locale: Locale, message: string, args: Record<string, any>): string {
    // This would use a proper ICU MessageFormat implementation
    // For now, simple placeholder replacement
    let formatted = message;

    for (const [key, value] of Object.entries(args)) {
      const regex = new RegExp(`\\{\\s*${key}\\s*\\}`, 'g');
      formatted = formatted.replace(regex, String(value));
    }

    // Handle plural/select formats (simplified)
    // {count, plural, one {# item} other {# items}}
    const pluralRegex = /\{(\w+),\s*plural\s*,\s*([^}]+)\}/g;
    formatted = formatted.replace(pluralRegex, (match, varName, pluralForms) => {
      const count = args[varName];
      if (typeof count !== 'number') return match;

      const forms = this.parsePluralForms(pluralForms);
      const category = this.getPluralCategory(locale, count);
      const form = forms[category] || forms.other || forms['=0'] || '';
      return form.replace(/#/g, String(count));
    });

    return formatted;
  }

  private parsePluralForms(forms: string): Record<string, string> {
    const result: Record<string, string> = {};
    // Simplified parsing: "one {# item} other {# items}"
    const pattern = /(\w+)\s*\{([^}]+)\}/g;
    let match;
    while ((match = pattern.exec(forms)) !== null) {
      result[match[1]] = match[2].trim();
    }
    return result;
  }

  // ==================== RTL Support ====================

  isRTL(locale: Locale): boolean {
    return locale.is_rtl;
  }

  getDirection(locale: Locale): 'ltr' | 'rtl' {
    return locale.is_rtl ? 'rtl' : 'ltr';
  }

  // ==================== Locale Code Normalization ====================

  private getLocaleCode(locale: Locale): string {
    // Convert our locale code to BCP 47 format
    // e.g., 'zh-CN' -> 'zh-CN', 'en' -> 'en'
    return locale.code.replace(/_/g, '-');
  }

  normalizeLocaleCode(code: string): string {
    // Normalize locale code to standard format
    return code.toLowerCase().replace(/_/g, '-');
  }

  // ==================== Locale Information ====================

  getLocaleInfo(locale: Locale): {
    code: string;
    name: string;
    native_name: string;
    is_rtl: boolean;
    currency_code: string;
    timezone: string;
    date_format: string;
    time_format: string;
    number_format: string;
  } {
    return {
      code: locale.code,
      name: locale.name,
      native_name: locale.native_name || locale.name,
      is_rtl: locale.is_rtl,
      currency_code: locale.currency_code || 'USD',
      timezone: locale.timezone || 'UTC',
      date_format: locale.date_format || 'YYYY-MM-DD',
      time_format: locale.time_format || 'HH:mm',
      number_format: locale.number_format || '1,234.56',
    };
  }

  // ==================== Currency Helpers ====================

  getCurrencyInfo(locale: Locale): {
    code: string;
    symbol: string;
    name: string;
    decimal_digits: number;
    rounding: number;
  } {
    const currencyCode = locale.currency_code || 'USD';

    // Common currency info
    const currencies: Record<string, any> = {
      USD: { code: 'USD', symbol: '$', name: 'US Dollar', decimal_digits: 2, rounding: 0.01 },
      EUR: { code: 'EUR', symbol: '€', name: 'Euro', decimal_digits: 2, rounding: 0.01 },
      GBP: { code: 'GBP', symbol: '£', name: 'British Pound', decimal_digits: 2, rounding: 0.01 },
      JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimal_digits: 0, rounding: 1 },
      CNY: { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', decimal_digits: 2, rounding: 0.01 },
      INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimal_digits: 2, rounding: 0.01 },
    };

    return currencies[currencyCode] || { code: currencyCode, symbol: currencyCode, name: currencyCode, decimal_digits: 2, rounding: 0.01 };
  }

  // ==================== Measurement System ====================

  getMeasurementSystem(locale: Locale): 'metric' | 'imperial' | 'us_customary' {
    // Most countries use metric
    const imperialCountries = ['US', 'LR', 'MM'];
    const usCustomaryCountries = ['US'];

    if (imperialCountries.includes(locale.region_code || '')) return 'imperial';
    if (usCustomaryCountries.includes(locale.region_code || '')) return 'us_customary';
    return 'metric';
  }

  // ==================== Cache Management ====================

  clearCache(): void {
    this.localeCache.clear();
    this.formatterCache.clear();
  }

  invalidateLocale(organizationId: string, localeCode: string): void {
    this.localeCache.delete(`${organizationId}:${localeCode}`);
    this.localeCache.delete(`${organizationId}:default`);
    // Clear related formatters
    for (const key of this.formatterCache.keys()) {
      if (key.startsWith(`${localeCode}:`)) {
        this.formatterCache.delete(key);
      }
    }
  }
}
