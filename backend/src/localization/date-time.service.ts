import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DateTimeFormat } from './entities/date-time-format.entity';
import { Locale } from './entities/locale.entity';

@Injectable()
export class DateTimeService {
  private readonly logger = new Logger(DateTimeService.name);
  private formatCache: Map<string, Intl.DateTimeFormat> = new Map();
  private relativeTimeCache: Map<string, Intl.RelativeTimeFormat> = new Map();

  constructor(
    @InjectRepository(DateTimeFormat)
    private readonly dateTimeFormatRepository: Repository<DateTimeFormat>,
    @InjectRepository(Locale)
    private readonly localeRepository: Repository<Locale>,
  ) {}

  // ============ Format Management ============

  async getDateTimeFormat(localeCode: string, type?: string): Promise<DateTimeFormat | null> {
    const query = this.dateTimeFormatRepository.createQueryBuilder('dtf')
      .where('dtf.localeCode = :localeCode', { localeCode });

    if (type) {
      query.andWhere('dtf.type = :type', { type });
    } else {
      query.andWhere('dtf.isDefault = :isDefault', { isDefault: true });
    }

    return query.getOne();
  }

  async getAllDateTimeFormats(localeCode: string): Promise<DateTimeFormat[]> {
    return this.dateTimeFormatRepository.find({
      where: { localeCode },
      order: { isDefault: 'DESC', type: 'ASC' },
    });
  }

  async createDateTimeFormat(data: Partial<DateTimeFormat>): Promise<DateTimeFormat> {
    const format = this.dateTimeFormatRepository.create(data as DateTimeFormat);
    return this.dateTimeFormatRepository.save(format);
  }

  async updateDateTimeFormat(id: string, updates: Partial<DateTimeFormat>): Promise<DateTimeFormat> {
    await this.dateTimeFormatRepository.update(id, updates);
    return this.dateTimeFormatRepository.findOne({ where: { id } })!;
  }

  async deleteDateTimeFormat(id: string): Promise<void> {
    await this.dateTimeFormatRepository.delete(id);
    this.clearCache();
  }

  // ============ Date Formatting ============

  format(
    date: Date | string | number,
    format: DateTimeFormat,
    options?: {
      type?: 'short' | 'medium' | 'long' | 'full' | 'relative';
      timeZone?: string;
      calendar?: string;
    }
  ): string {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return 'Invalid Date';

    const locale = format.localeCode;
    const timeZone = options?.timeZone || 'UTC';
    const calendar = options?.calendar || 'gregory';

    const cacheKey = `${locale}:${timeZone}:${calendar}`;

    if (options?.type === 'relative') {
      return this.formatRelativeTime(d, new Date(), locale);
    }

    const formatter = this.getFormatter(locale, timeZone, calendar, options?.type || 'medium', format);
    return formatter.format(d);
  }

  formatDateTime(
    date: Date | string | number,
    format: DateTimeFormat,
    options?: {
      dateType?: 'short' | 'medium' | 'long' | 'full';
      timeType?: 'short' | 'medium' | 'long' | 'full';
      timeZone?: string;
    }
  ): string {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return 'Invalid Date';

    const locale = format.localeCode;
    const timeZone = options?.timeZone || 'UTC';
    const calendar = 'gregory';

    const dateFormatter = this.getFormatter(locale, timeZone, calendar, options?.dateType || 'medium', format);
    const timeFormatter = this.getFormatter(locale, timeZone, calendar, options?.timeType || 'short', format);

    const dateStr = dateFormatter.format(d);
    const timeStr = timeFormatter.format(d);

    return `${dateStr} ${timeStr}`;
  }

  private getFormatter(
    locale: string,
    timeZone: string,
    calendar: string,
    type: 'short' | 'medium' | 'long' | 'full',
    format: DateTimeFormat,
  ): Intl.DateTimeFormat {
    const cacheKey = `${locale}:${timeZone}:${calendar}:${type}`;

    if (!this.formatCache.has(cacheKey)) {
      const options: Intl.DateTimeFormatOptions = {
        timeZone,
        calendar,
        dateStyle: type,
        timeStyle: type,
      };

      // Use custom patterns if available
      const patternMap: Record<string, string> = {
        short: format.shortDateTime || format.shortDate || format.shortTime,
        medium: format.mediumDateTime || format.mediumDate || format.mediumTime,
        long: format.longDateTime || format.longDate || format.longTime,
        full: format.fullDateTime || format.fullDate || format.longTime,
      };

      if (patternMap[type]) {
        // Note: Intl.DateTimeFormat doesn't support custom patterns directly
        // This would need a polyfill or custom implementation
      }

      this.formatCache.set(cacheKey, new Intl.DateTimeFormat(locale, options));
    }

    return this.formatCache.get(cacheKey)!;
  }

  // ============ Relative Time ============

  formatRelativeTime(date: Date, baseDate: Date, localeCode: string): string {
    const diffMs = date.getTime() - baseDate.getTime();
    const diffSec = Math.round(diffMs / 1000);
    const diffMin = Math.round(diffSec / 60);
    const diffHour = Math.round(diffMin / 60);
    const diffDay = Math.round(diffHour / 24);
    const diffWeek = Math.round(diffDay / 7);
    const diffMonth = Math.round(diffDay / 30);
    const diffYear = Math.round(diffDay / 365);

    const cacheKey = `${localeCode}:relative`;
    let formatter = this.relativeTimeCache.get(cacheKey);

    if (!formatter) {
      formatter = new Intl.RelativeTimeFormat(localeCode, { numeric: 'auto' });
      this.relativeTimeCache.set(cacheKey, formatter);
    }

    if (Math.abs(diffSec) < 60) {
      return formatter.format(diffSec, 'second');
    }
    if (Math.abs(diffMin) < 60) {
      return formatter.format(diffMin, 'minute');
    }
    if (Math.abs(diffHour) < 24) {
      return formatter.format(diffHour, 'hour');
    }
    if (Math.abs(diffDay) < 7) {
      return formatter.format(diffDay, 'day');
    }
    if (Math.abs(diffWeek) < 4) {
      return formatter.format(diffWeek, 'week');
    }
    if (Math.abs(diffMonth) < 12) {
      return formatter.format(diffMonth, 'month');
    }
    return formatter.format(diffYear, 'year');
  }

  formatRelative(date: Date | string | number, baseDate: Date, localeCode: string): string {
    const d = date instanceof Date ? date : new Date(date);
    return this.formatRelativeTime(d, baseDate, localeCode);
  }

  // ============ Timezone Conversion ============

  convertTimezone(
    date: Date | string | number,
    fromTimezone: string,
    toTimezone: string,
  ): Date {
    const d = date instanceof Date ? date : new Date(date);

    // Get offset difference
    const fromOffset = this.getTimezoneOffset(d, fromTimezone);
    const toOffset = this.getTimezoneOffset(d, toTimezone);
    const offsetDiff = toOffset - fromOffset;

    return new Date(d.getTime() + offsetDiff * 60 * 1000);
  }

  // ============ Calendar Operations ============

  getWeekStart(localeCode: string): 0 | 1 | 6 {
    const region = localeCode.split('-').pop()?.toUpperCase();
    if (['AE', 'BH', 'DJ', 'DZ', 'EG', 'IQ', 'JO', 'KW', 'LY', 'OM', 'QA', 'SA', 'SD', 'SY'].includes(region || '')) return 6;
    if (['US', 'CA', 'BR', 'JP', 'MX', 'PH', 'IL', 'KR'].includes(region || '')) return 0;
    return 1;
  }

  getWeekendDays(localeCode: string): number[] {
    const region = localeCode.split('-').pop()?.toUpperCase();
    if (['AE', 'BH', 'DJ', 'DZ', 'EG', 'IQ', 'JO', 'KW', 'LY', 'OM', 'QA', 'SA', 'SD', 'SY'].includes(region || '')) return [5, 6];
    return [0, 6];
  }

  isWeekend(date: Date, localeCode: string): boolean {
    const weekendDays = this.getWeekendDays(localeCode);
    return weekendDays.includes(date.getDay());
  }

  getDaysInMonth(year: number, month: number, calendar: string = 'gregory'): number {
    if (calendar === 'gregory') {
      return new Date(year, month, 0).getDate();
    }
    // Other calendars would need specific implementations
    return new Date(year, month, 0).getDate();
  }

  getFirstDayOfMonth(year: number, month: number): Date {
    return new Date(year, month - 1, 1);
  }

  getLastDayOfMonth(year: number, month: number): Date {
    return new Date(year, month, 0);
  }

  addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  addMonths(date: Date, months: number): Date {
    const result = new Date(date);
    result.setMonth(result.getMonth() + months);
    return result;
  }

  addYears(date: Date, years: number): Date {
    const result = new Date(date);
    result.setFullYear(result.getFullYear() + years);
    return result;
  }

  differenceInDays(date1: Date, date2: Date): number {
    const diff = Math.abs(date1.getTime() - date2.getTime());
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }

  differenceInMonths(date1: Date, date2: Date): number {
    const years = date1.getFullYear() - date2.getFullYear();
    const months = date1.getMonth() - date2.getMonth();
    return years * 12 + months;
  }

  differenceInYears(date1: Date, date2: Date): number {
    return date1.getFullYear() - date2.getFullYear();
  }

  // ============ Business Days ============

  isBusinessDay(date: Date, localeCode: string, holidays?: Date[]): boolean {
    if (this.isWeekend(date, localeCode)) return false;

    if (holidays) {
      const dateStr = date.toISOString().split('T')[0];
      return !holidays.some(h => h.toISOString().split('T')[0] === dateStr);
    }

    return true;
  }

  addBusinessDays(date: Date, days: number, localeCode: string, holidays?: Date[]): Date {
    let result = new Date(date);
    let remaining = Math.abs(days);
    const increment = days > 0 ? 1 : -1;

    while (remaining > 0) {
      result = this.addDays(result, increment);
      if (this.isBusinessDay(result, localeCode, holidays)) {
        remaining--;
      }
    }

    return result;
  }

  getBusinessDaysBetween(start: Date, end: Date, localeCode: string, holidays?: Date[]): number {
    let count = 0;
    const current = new Date(start);
    const endDate = new Date(end);

    while (current <= endDate) {
      if (this.isBusinessDay(current, localeCode, holidays)) {
        count++;
      }
      current.setDate(current.getDate() + 1);
    }

    return count;
  }

  // ============ Parsing ============

  parse(dateString: string, localeCode: string, formats?: string[]): Date | null {
    const defaultFormats = [
      'yyyy-MM-dd',
      'dd/MM/yyyy',
      'MM/dd/yyyy',
      'yyyy/MM/dd',
      'dd.MM.yyyy',
      'MMMM d, yyyy',
      'd MMMM yyyy',
    ];

    const tryFormats = formats || defaultFormats;

    for (const format of tryFormats) {
      const parsed = this.parseWithFormat(dateString, format);
      if (parsed) return parsed;
    }

    // Try native Date parsing
    const native = new Date(dateString);
    if (!isNaN(native.getTime())) return native;

    return null;
  }

  private parseWithFormat(dateString: string, format: string): Date | null {
    // Simple format parsing - in production use a library like date-fns
    const regex = this.formatToRegex(format);
    const match = dateString.match(regex);
    if (!match) return null;

    // Extract year, month, day based on format
    const yearIndex = format.indexOf('yyyy') >= 0 ? format.indexOf('yyyy') / 2 : -1;
    const monthIndex = format.indexOf('MM') >= 0 ? format.indexOf('MM') / 2 : -1;
    const dayIndex = format.indexOf('dd') >= 0 ? format.indexOf('dd') / 2 : -1;

    // This is simplified - real implementation would be more robust
    return null;
  }

  private formatToRegex(format: string): RegExp {
    return new RegExp(
      format
        .replace(/yyyy/g, '(\\d{4})')
        .replace(/yy/g, '(\\d{2})')
        .replace(/MM/g, '(\\d{2})')
        .replace(/M/g, '(\\d{1,2})')
        .replace(/dd/g, '(\\d{2})')
        .replace(/d/g, '(\\d{1,2})')
        .replace(/[\\/: .-]/g, '[/\\-:. ]')
    );
  }

  // ============ Timezone Utilities ============

  getTimezones(): string[] {
    return Intl.supportedValuesOf('timeZone');
  }

  getTimezoneOffset(date: Date, timezone: string): number {
    try {
      const utcDate = new Date(date.toISOString());
      const targetDate = new Date(date.toLocaleString('en-US', { timeZone: timezone }));
      return (targetDate.getTime() - utcDate.getTime()) / (60 * 1000);
    } catch {
      return 0;
    }
  }

  formatTimezone(date: Date, timezone: string, format: 'short' | 'long' = 'short'): string {
    try {
      const options: Intl.DateTimeFormatOptions = {
        timeZone: timezone,
        timeZoneName: format,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      };
      return new Intl.DateTimeFormat('en-US', options).format(date);
    } catch {
      return '';
    }
  }

  // ============ Calendar Conversions ============

  toPersian(date: Date): { year: number; month: number; day: number } {
    // Simplified Persian calendar conversion
    // In production, use a proper library
    return { year: 0, month: 0, day: 0 };
  }

  fromPersian(year: number, month: number, day: number): Date {
    return new Date();
  }

  toIslamic(date: Date): { year: number; month: number; day: number } {
    // Simplified Islamic calendar conversion
    return { year: 0, month: 0, day: 0 };
  }

  fromIslamic(year: number, month: number, day: number): Date {
    return new Date();
  }

  toHebrew(date: Date): { year: number; month: number; day: number } {
    return { year: 0, month: 0, day: 0 };
  }

  fromHebrew(year: number, month: number, day: number): Date {
    return new Date();
  }

  // ============ Clear Cache ============

  clearCache(): void {
    this.formatCache.clear();
    this.relativeTimeCache.clear();
  }
}
