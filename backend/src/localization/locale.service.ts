import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { Locale, LocaleStatus, TextDirection, PluralRules, CalendarConfig, NumberingSystemConfig } from './entities/locale.entity';

@Injectable()
export class LocaleService {
  private readonly logger = new Logger(LocaleService.name);

  constructor(
    @InjectRepository(Locale)
    private readonly localeRepository: Repository<Locale>,
  ) {}

  // ============ Locale CRUD ============

  async getAllLocales(activeOnly: boolean = true, organizationId?: string): Promise<Locale[]> {
    const where: FindOptionsWhere<Locale> = {
      ...(activeOnly ? { status: LocaleStatus.ACTIVE } : {}),
      ...(organizationId ? { organization_id: organizationId } : {}),
    };
    return this.localeRepository.find({
      where,
      order: { is_default: 'DESC', name: 'ASC' },
    });
  }

  async getLocaleByCode(code: string, organizationId?: string): Promise<Locale | null> {
    return this.localeRepository.findOne({ where: { code, ...(organizationId ? { organization_id: organizationId } : {}) } });
  }

  async getDefaultLocale(organizationId?: string): Promise<Locale | null> {
    return this.localeRepository.findOne({ where: { is_default: true, status: LocaleStatus.ACTIVE, ...(organizationId ? { organization_id: organizationId } : {}) } });
  }

  async createLocale(data: Partial<Locale>): Promise<Locale> {
    if (!data.organization_id || !data.code || !data.name) {
      throw new Error('Locale organization, code, and name are required');
    }
    const locale = this.localeRepository.create(data as Locale);
    return this.localeRepository.save(locale);
  }

  async updateLocale(code: string, updates: Partial<Locale>, organizationId?: string): Promise<Locale> {
    const criteria = { code, ...(organizationId ? { organization_id: organizationId } : {}) };
    await this.localeRepository.update(criteria, updates);
    const updated = await this.localeRepository.findOne({ where: criteria });
    if (!updated) throw new Error(`Locale ${code} not found`);
    return updated;
  }

  async deleteLocale(code: string, organizationId?: string): Promise<void> {
    await this.localeRepository.delete({ code, ...(organizationId ? { organization_id: organizationId } : {}) });
  }

  // ============ Pluralization Rules ============

  async getPluralRules(localeCode: string): Promise<PluralRules | null> {
    const locale = await this.getLocaleByCode(localeCode);
    return (locale?.plural_rules as PluralRules | undefined) || null;
  }

  async setPluralRules(localeCode: string, rules: PluralRules): Promise<void> {
    await this.localeRepository.update(localeCode, { plural_rules: rules });
  }

  // ============ Calendar Configuration ============

  async getCalendarConfig(localeCode: string): Promise<CalendarConfig | null> {
    const locale = await this.getLocaleByCode(localeCode);
    const configured = locale?.metadata?.calendar as CalendarConfig | undefined;
    return configured || (locale?.calendar_system ? { type: locale.calendar_system } : null);
  }

  async setCalendarConfig(localeCode: string, config: CalendarConfig): Promise<void> {
    const locale = await this.getLocaleByCode(localeCode);
    if (!locale) throw new Error(`Locale ${localeCode} not found`);
    locale.calendar_system = config.type;
    locale.metadata = { ...locale.metadata, calendar: config };
    await this.localeRepository.save(locale);
  }

  // ============ Numbering System ============

  async getNumberingSystem(localeCode: string): Promise<NumberingSystemConfig | null> {
    const locale = await this.getLocaleByCode(localeCode);
    return (locale?.metadata?.numberingSystem as NumberingSystemConfig | undefined) || null;
  }

  async setNumberingSystem(localeCode: string, config: NumberingSystemConfig): Promise<void> {
    const locale = await this.getLocaleByCode(localeCode);
    if (!locale) throw new Error(`Locale ${localeCode} not found`);
    locale.metadata = { ...locale.metadata, numberingSystem: config };
    await this.localeRepository.save(locale);
  }

  // ============ Text Direction ============

  getTextDirection(localeCode: string): TextDirection {
    const language = localeCode.toLowerCase().split('-')[0];
    const rtlLanguages = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'ha', 'he', 'khw', 'ks', 'ps', 'ur', 'yi']);
    return rtlLanguages.has(language) ? TextDirection.RTL : TextDirection.LTR;
  }

  isRTL(localeCode: string): boolean {
    return this.getTextDirection(localeCode) === TextDirection.RTL;
  }

  // ============ Locale Matching ============

  findBestMatch(requestedLocale: string, availableLocales: string[]): string {
    // Exact match
    if (availableLocales.includes(requestedLocale)) {
      return requestedLocale;
    }

    // Language only match (e.g., 'en-US' -> 'en')
    const language = requestedLocale.split('-')[0];
    const languageMatch = availableLocales.find(l => l.split('-')[0] === language);
    if (languageMatch) return languageMatch;

    // Fallback to default
    return availableLocales[0] || 'en';
  }

  parseLocale(code: string): { language: string; region?: string; script?: string } {
    const parts = code.split('-');
    return {
      language: parts[0],
      region: parts[1],
      script: parts[2],
    };
  }

  formatLocale(code: string): string {
    const parsed = this.parseLocale(code);
    if (parsed.region && parsed.script) {
      return `${parsed.language}-${parsed.script}-${parsed.region}`;
    }
    if (parsed.region) {
      return `${parsed.language}-${parsed.region}`;
    }
    if (parsed.script) {
      return `${parsed.language}-${parsed.script}`;
    }
    return parsed.language;
  }

  // ============ Locale Data ============

  async getLocaleData(localeCode: string, organizationId?: string): Promise<{
    code: string;
    name: string;
    nativeName: string;
    direction: string;
    pluralRules: any;
    calendar: any;
    numberingSystem: any;
  } | null> {
    const locale = await this.getLocaleByCode(localeCode, organizationId);
    if (!locale) return null;

    return {
      code: locale.code,
      name: locale.name,
      nativeName: locale.native_name,
      direction: locale.is_rtl ? TextDirection.RTL : TextDirection.LTR,
      pluralRules: locale.plural_rules,
      calendar: (locale.metadata?.calendar as CalendarConfig | undefined) || { type: locale.calendar_system || 'gregory' },
      numberingSystem: (locale.metadata?.numberingSystem as NumberingSystemConfig | undefined) || undefined,
    };
  }

  // ============ Locale Families ============

  getLocaleFamily(localeCode: string): string {
    const language = localeCode.split('-')[0];

    const families: Record<string, string> = {
      // Indo-European
      en: 'germanic',
      de: 'germanic',
      nl: 'germanic',
      af: 'germanic',
      fr: 'romance',
      es: 'romance',
      it: 'romance',
      pt: 'romance',
      ro: 'romance',
      hi: 'indo-aryan',
      bn: 'indo-aryan',
      gu: 'indo-aryan',
      mr: 'indo-aryan',
      pa: 'indo-aryan',
      or: 'indo-aryan',
      as: 'indo-aryan',
      ta: 'dravidian',
      te: 'dravidian',
      kn: 'dravidian',
      ml: 'dravidian',
      // Sino-Tibetan
      zh: 'sinitic',
      // Japonic
      ja: 'japonic',
      // Koreanic
      ko: 'koreanic',
      // Turkic
      tr: 'turkic',
      // Semitic
      ar: 'semitic',
      he: 'semitic',
    };

    return families[language] || 'other';
  }

  getRelatedLocales(localeCode: string, allLocales: string[]): string[] {
    const language = localeCode.split('-')[0];
    return allLocales.filter(l => l.startsWith(language + '-') || l === language);
  }

  // ============ Validation ============

  isValidLocale(code: string): boolean {
    try {
      new Intl.Locale(code);
      return true;
    } catch {
      return false;
    }
  }

  isSupportedLocale(code: string, supportedLocales: string[]): boolean {
    return supportedLocales.includes(code);
  }

  // ============ Standard Locale Data ============

  getStandardLocales(): Partial<Locale>[] {
    const locales: Array<[string, string, string, string?]> = [
      ['en', 'English', 'English'], ['en-US', 'English (United States)', 'English (United States)', 'en'],
      ['en-GB', 'English (United Kingdom)', 'English (United Kingdom)', 'en'], ['en-IN', 'English (India)', 'English (India)', 'en'],
      ['hi', 'Hindi', 'हिन्दी'], ['ta', 'Tamil', 'தமிழ்'], ['te', 'Telugu', 'తెలుగు'], ['bn', 'Bengali', 'বাংলা'],
      ['mr', 'Marathi', 'मराठी'], ['gu', 'Gujarati', 'ગુજરાતી'], ['kn', 'Kannada', 'ಕನ್ನಡ'], ['ml', 'Malayalam', 'മലയാളം'],
      ['pa', 'Punjabi', 'ਪੰਜਾਬੀ'], ['or', 'Odia', 'ଓଡ଼ିଆ'], ['as', 'Assamese', 'অসমীয়া'], ['zh', 'Chinese', '中文'],
      ['zh-CN', 'Chinese (Simplified)', '中文 (简体)', 'zh'], ['zh-TW', 'Chinese (Traditional)', '中文 (繁體)', 'zh'],
      ['ja', 'Japanese', '日本語'], ['ko', 'Korean', '한국어'], ['ar', 'Arabic', 'العربية'], ['he', 'Hebrew', 'עברית'],
      ['fr', 'French', 'Français'], ['es', 'Spanish', 'Español'], ['de', 'German', 'Deutsch'], ['pt', 'Portuguese', 'Português'],
      ['ru', 'Russian', 'Русский'], ['tr', 'Turkish', 'Türkçe'], ['vi', 'Vietnamese', 'Tiếng Việt'], ['th', 'Thai', 'ไทย'],
      ['id', 'Indonesian', 'Bahasa Indonesia'], ['ms', 'Malay', 'Bahasa Melayu'],
    ];
    return locales.map(([code, name, native_name, parent_code]) => ({
      code,
      name,
      native_name,
      status: 'active' as any,
      is_default: code === 'en',
      is_rtl: ['ar', 'he'].includes(code),
      metadata: parent_code ? { parent_code } : {},
    }));
  }

  async seedDefaultLocales(organizationId: string): Promise<void> {
    const standardLocales = this.getStandardLocales();

    for (const locale of standardLocales) {
      const existing = await this.localeRepository.findOne({ where: { code: locale.code, organization_id: organizationId } });
      if (!existing) {
        await this.localeRepository.save(this.localeRepository.create({ ...locale, organization_id: organizationId }));
        this.logger.log(`Seeded locale: ${locale.code}`);
      }
    }
  }
}
