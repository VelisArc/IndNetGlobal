import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NumberFormat, CompactNotation, ScientificNotation } from './entities/number-format.entity';
import { Locale } from './entities/locale.entity';
import { Currency, type CurrencyFormatting } from './entities/currency.entity';

@Injectable()
export class NumberFormatService {
  private readonly logger = new Logger(NumberFormatService.name);
  private formatterCache: Map<string, Intl.NumberFormat> = new Map();
  private compactFormatterCache: Map<string, Intl.NumberFormat> = new Map();

  constructor(
    @InjectRepository(NumberFormat)
    private readonly numberFormatRepository: Repository<NumberFormat>,
    @InjectRepository(Locale)
    private readonly localeRepository: Repository<Locale>,
  ) {}

  // ============ Format Management ============

  async getNumberFormat(localeCode: string, type: string = 'decimal'): Promise<NumberFormat | null> {
    return this.numberFormatRepository.findOne({
      where: { localeCode, type, isDefault: true },
    });
  }

  async getAllNumberFormats(localeCode: string): Promise<NumberFormat[]> {
    return this.numberFormatRepository.find({
      where: { localeCode },
      order: { isDefault: 'DESC', type: 'ASC' },
    });
  }

  async createNumberFormat(data: Partial<NumberFormat>): Promise<NumberFormat> {
    const format = this.numberFormatRepository.create(data as NumberFormat);
    return this.numberFormatRepository.save(format);
  }

  async updateNumberFormat(id: string, updates: Partial<NumberFormat>): Promise<NumberFormat> {
    await this.numberFormatRepository.update(id, updates);
    return this.numberFormatRepository.findOne({ where: { id } })!;
  }

  async deleteNumberFormat(id: string): Promise<void> {
    await this.numberFormatRepository.delete(id);
    this.clearCache();
  }

  // ============ Number Formatting ============

  format(
    value: number,
    format: NumberFormat,
    options?: {
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
      useGrouping?: boolean;
      notation?: 'standard' | 'scientific' | 'engineering' | 'compact';
      compactDisplay?: 'short' | 'long';
      currencyCode?: string;
      currency?: Currency;
      signDisplay?: 'auto' | 'never' | 'always' | 'exceptZero';
    }
  ): string {
    if (!Number.isFinite(value)) {
      return this.formatSpecialValue(value, format);
    }

    const locale = format.localeCode;
    const notation = options?.notation || 'standard';

    if (notation === 'compact') {
      return this.formatCompact(value, locale, format, options);
    }

    if (notation === 'scientific' || notation === 'engineering') {
      return this.formatScientific(value, locale, format, options);
    }

    // Standard formatting
    const formatter = this.getFormatter(locale, format, options);
    return formatter.format(value);
  }

  private formatSpecialValue(value: number, format: NumberFormat): string {
    if (value === Infinity) return format.infinitySymbol || '∞';
    if (value === -Infinity) return (format.negativePrefix || '-') + (format.infinitySymbol || '∞');
    if (isNaN(value)) return format.nanSymbol || 'NaN';
    return '0';
  }

  private getFormatter(
    locale: string,
    format: NumberFormat,
    options?: any,
  ): Intl.NumberFormat {
    const cacheKey = `${locale}:${format.type}:${format.groupSeparator}:${format.decimalSeparator}:${format.groupSize}:${options?.minimumFractionDigits}:${options?.maximumFractionDigits}:${options?.useGrouping}:${options?.notation}`;

    if (!this.formatterCache.has(cacheKey)) {
      const opts: Intl.NumberFormatOptions = {
        localeMatcher: 'best fit',
        style: options?.currencyCode ? 'currency' : 'decimal',
        currency: options?.currencyCode,
        currencyDisplay: 'symbol',
        minimumFractionDigits: options?.minimumFractionDigits ?? format.minDecimalPlaces,
        maximumFractionDigits: options?.maximumFractionDigits ?? format.maxDecimalPlaces,
        useGrouping: options?.useGrouping ?? format.useGrouping,
        minimumIntegerDigits: 1,
        signDisplay: options?.signDisplay || 'auto',
        notation: options?.notation || 'standard',
        compactDisplay: options?.compactDisplay || 'short',
      };

      if (!options?.currencyCode) {
        delete opts.style;
        delete opts.currency;
        delete opts.currencyDisplay;
      }

      this.formatterCache.set(cacheKey, new Intl.NumberFormat(locale, opts));
    }

    return this.formatterCache.get(cacheKey)!;
  }

  // ============ Compact Notation ============

  formatCompact(
    value: number,
    locale: string,
    format: NumberFormat,
    options?: {
      compactDisplay?: 'short' | 'long';
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
    }
  ): string {
    if (!format.compactNotation?.enabled) {
      return this.format(value, format, { ...options, notation: 'standard' });
    }

    const thresholds = format.compactNotation.thresholds || [1e3, 1e6, 1e9, 1e12, 1e15];
    const suffixes = format.compactNotation.suffixes || ['K', 'M', 'B', 'T', 'Q'];
    const short = format.compactNotation.short !== false;

    const absValue = Math.abs(value);
    let index = -1;

    for (let i = thresholds.length - 1; i >= 0; i--) {
      if (absValue >= thresholds[i]) {
        index = i;
        break;
      }
    }

    if (index === -1) {
      return this.format(value, format, { ...options, notation: 'standard' });
    }

    const divisor = thresholds[index];
    const compactValue = value / divisor;
    const suffix = short ? suffixes[index] : suffixes[index].toLowerCase();

    const formattedValue = this.format(compactValue, format, {
      ...options,
      notation: 'standard',
      minimumFractionDigits: options?.minimumFractionDigits ?? 1,
      maximumFractionDigits: options?.maximumFractionDigits ?? 1,
    });

    return `${formattedValue}${suffix}`;
  }

  // ============ Scientific Notation ============

  formatScientific(
    value: number,
    locale: string,
    format: NumberFormat,
    options?: {
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
    }
  ): string {
    if (!format.scientificNotation?.enabled) {
      return this.format(value, format, { ...options, notation: 'standard' });
    }

    const minExp = format.scientificNotation.minExponent || -6;
    const maxExp = format.scientificNotation.maxExponent || 6;
    const mantissaDigits = format.scientificNotation.mantissaDigits || 2;

    const absValue = Math.abs(value);
    if (absValue === 0) return '0E+0';

    const exponent = Math.floor(Math.log10(absValue));
    const mantissa = value / Math.pow(10, exponent);

    if (exponent < minExp || exponent > maxExp) {
      // Use scientific notation
      const formattedMantissa = this.format(mantissa, format, {
        ...options,
        notation: 'standard',
        minimumFractionDigits: options?.minimumFractionDigits ?? mantissaDigits,
        maximumFractionDigits: options?.maximumFractionDigits ?? mantissaDigits,
      });

      const expSign = exponent >= 0 ? '+' : '';
      return `${formattedMantissa}E${expSign}${exponent}`;
    }

    return this.format(value, format, { ...options, notation: 'standard' });
  }

  // ============ Currency Formatting ============

  formatCurrency(
    value: number,
    currency: Currency,
    locale: string,
    options?: {
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
      useGrouping?: boolean;
      symbolDisplay?: 'symbol' | 'code' | 'name' | 'narrow';
    }
  ): string {
    const formatting = currency.formatting || this.getDefaultCurrencyFormatting(currency);
    const decimals = options?.minimumFractionDigits !== undefined
      ? options.minimumFractionDigits
      : options?.maximumFractionDigits !== undefined
        ? options.maximumFractionDigits
        : currency.decimals;

    const useGrouping = options?.useGrouping ?? true;
    const symbolDisplay = options?.symbolDisplay || 'symbol';

    // Get symbol
    let symbol = '';
    switch (symbolDisplay) {
      case 'symbol':
        symbol = currency.symbol || currency.code;
        break;
      case 'code':
        symbol = currency.code;
        break;
      case 'name':
        symbol = currency.name;
        break;
      case 'narrow':
        symbol = currency.nativeSymbol || currency.symbol || currency.code;
        break;
    }

    // Format the number part
    const absValue = Math.abs(value);
    const formattedNumber = this.formatNumberWithFormatting(absValue, formatting, decimals, useGrouping);

    // Apply pattern
    const isNegative = value < 0;
    const pattern = isNegative ? (formatting.negativePattern || '-' + formatting.pattern) : formatting.pattern;

    let formatted = pattern
      .replace('#,##0.00', formattedNumber)
      .replace('#,##0', formattedNumber)
      .replace('0.00', formattedNumber)
      .replace('0', formattedNumber);

    // Replace currency placeholder
    const currencyPlaceholder = currency.code;
    if (formatting.symbolPosition === 'before') {
      formatted = formatted.replace(currencyPlaceholder, symbol);
    } else {
      formatted = formatted.replace(currencyPlaceholder, symbol);
    }

    // Add spacing
    if (formatting.spaceBetween && formatted.includes(symbol)) {
      formatted = formatted.replace(symbol, symbol + formatting.currencySpacing.symbolCurrency);
    }

    return formatted;
  }

  private formatNumberWithFormatting(
    value: number,
    formatting: CurrencyFormatting,
    decimals: number,
    useGrouping: boolean,
  ): string {
    const parts = value.toFixed(decimals).split('.');
    let integerPart = parts[0];
    const decimalPart = parts[1] || '';

    if (useGrouping && formatting.groupSeparator) {
      const groupSize = formatting.groupSize || 3;
      const regex = new RegExp(`(\\d)(?=(\\d{${groupSize}})+(?!\\d))`, 'g');
      integerPart = integerPart.replace(regex, `$1${formatting.groupSeparator}`);
    }

    return integerPart + (decimalPart ? formatting.decimalSeparator + decimalPart : '');
  }

  private getDefaultCurrencyFormatting(currency: Currency): CurrencyFormatting {
    return {
      pattern: '#,##0.00',
      negativePattern: '-#,##0.00',
      groupSeparator: ',',
      decimalSeparator: '.',
      currencySpacing: { currencySymbol: '', symbolCurrency: '' },
      symbolPosition: 'before',
      spaceBetween: false,
    };
  }

  // ============ Percentage Formatting ============

  formatPercent(
    value: number,
    locale: string,
    options?: {
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
      useGrouping?: boolean;
    }
  ): string {
    const format = this.getPercentFormat(locale);
    return this.format(value * 100, format, { ...options, notation: 'standard' }) + '%';
  }

  private getPercentFormat(locale: string): NumberFormat {
    return {
      id: '',
      localeCode: locale,
      type: 'percent',
      name: 'Percent',
      isDefault: true,
      groupSeparator: ',',
      decimalSeparator: '.',
      percentSymbol: '%',
      perMilleSymbol: '‰',
      infinitySymbol: '∞',
      nanSymbol: 'NaN',
      groupSize: 3,
      decimalPlaces: 2,
      minDecimalPlaces: 0,
      maxDecimalPlaces: 2,
      useGrouping: true,
      positivePrefix: '',
      positiveSuffix: '%',
      negativePrefix: '-',
      negativeSuffix: '%',
    } as NumberFormat;
  }

  // ============ Unit Formatting ============

  formatUnit(
    value: number,
    unit: string,
    locale: string,
    options?: {
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
      useGrouping?: boolean;
    }
  ): string {
    const formatter = new Intl.NumberFormat(locale, {
      style: 'unit',
      unit,
      unitDisplay: 'short',
      minimumFractionDigits: options?.minimumFractionDigits,
      maximumFractionDigits: options?.maximumFractionDigits,
      useGrouping: options?.useGrouping,
    });

    return formatter.format(value);
  }

  // ============ Byte Formatting ============

  formatBytes(
    bytes: number,
    locale: string,
    options?: {
      binary?: boolean; // true for 1024, false for 1000
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
    }
  ): string {
    const binary = options?.binary ?? true;
    const base = binary ? 1024 : 1000;
    const units = binary
      ? ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB']
      : ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB'];

    if (bytes === 0) return '0 B';

    const absBytes = Math.abs(bytes);
    const index = Math.min(Math.floor(Math.log(absBytes) / Math.log(base)), units.length - 1);
    const value = absBytes / Math.pow(base, index);

    const formatted = this.format(value, this.getBytesFormat(locale), {
      ...options,
      notation: 'standard',
      minimumFractionDigits: options?.minimumFractionDigits ?? (index === 0 ? 0 : 1),
      maximumFractionDigits: options?.maximumFractionDigits ?? (index === 0 ? 0 : 1),
    });

    return `${formatted} ${units[index]}`;
  }

  private getBytesFormat(locale: string): NumberFormat {
    return {
      id: '',
      localeCode: locale,
      type: 'bytes',
      name: 'Bytes',
      isDefault: true,
      groupSeparator: ',',
      decimalSeparator: '.',
      groupSize: 3,
      decimalPlaces: 1,
      minDecimalPlaces: 0,
      maxDecimalPlaces: 1,
      useGrouping: true,
    } as NumberFormat;
  }

  // ============ Duration Formatting ============

  formatDuration(
    milliseconds: number,
    locale: string,
    options?: {
      style?: 'long' | 'short' | 'narrow' | 'digital';
      units?: ('hours' | 'minutes' | 'seconds' | 'milliseconds')[];
    }
  ): string {
    const style = options?.style || 'short';
    const units = options?.units || ['hours', 'minutes', 'seconds'];
    const sign = milliseconds < 0 ? '-' : '';
    let remaining = Math.abs(milliseconds);

    if (style === 'digital') {
      const hours = Math.floor(remaining / 3_600_000);
      remaining %= 3_600_000;
      const minutes = Math.floor(remaining / 60_000);
      remaining %= 60_000;
      const seconds = Math.floor(remaining / 1_000);
      const millis = Math.floor(remaining % 1_000);
      const time = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
      return sign + (units.includes('milliseconds') ? `${time}.${String(millis).padStart(3, '0')}` : time);
    }

    const unitMilliseconds: Record<NonNullable<typeof units>[number], number> = {
      hours: 3_600_000,
      minutes: 60_000,
      seconds: 1_000,
      milliseconds: 1,
    };
    const intlUnits: Record<NonNullable<typeof units>[number], Intl.NumberFormatOptions['unit']> = {
      hours: 'hour',
      minutes: 'minute',
      seconds: 'second',
      milliseconds: 'millisecond',
    };
    const parts: string[] = [];
    for (const unit of units) {
      const amount = Math.floor(remaining / unitMilliseconds[unit]);
      remaining %= unitMilliseconds[unit];
      if (amount === 0 && parts.length === 0 && unit !== units[units.length - 1]) continue;
      const formatted = new Intl.NumberFormat(locale, {
        style: 'unit',
        unit: intlUnits[unit],
        unitDisplay: style,
        maximumFractionDigits: 0,
      }).format(amount);
      parts.push(formatted);
    }
    return sign + (parts.length ? new Intl.ListFormat(locale, { style: 'long', type: 'unit' }).format(parts) : '');
  }

  // ============ Coordinate Formatting ============

  formatCoordinates(
    latitude: number,
    longitude: number,
    locale: string,
    format: 'decimal' | 'dms' = 'decimal',
  ): string {
    if (format === 'dms') {
      return this.formatDMS(latitude, longitude);
    }

    const latFormatted = this.format(Math.abs(latitude), this.getCoordinateFormat(locale), {
      minimumFractionDigits: 6,
      maximumFractionDigits: 6,
    });
    const lngFormatted = this.format(Math.abs(longitude), this.getCoordinateFormat(locale), {
      minimumFractionDigits: 6,
      maximumFractionDigits: 6,
    });

    const latDir = latitude >= 0 ? 'N' : 'S';
    const lngDir = longitude >= 0 ? 'E' : 'W';

    return `${latFormatted}°${latDir}, ${lngFormatted}°${lngDir}`;
  }

  private formatDMS(lat: number, lng: number): string {
    const latAbs = Math.abs(lat);
    const lngAbs = Math.abs(lng);

    const latDeg = Math.floor(latAbs);
    const latMin = Math.floor((latAbs - latDeg) * 60);
    const latSec = Math.round((latAbs - latDeg - latMin / 60) * 3600);

    const lngDeg = Math.floor(lngAbs);
    const lngMin = Math.floor((lngAbs - lngDeg) * 60);
    const lngSec = Math.round((lngAbs - lngDeg - lngMin / 60) * 3600);

    const latDir = lat >= 0 ? 'N' : 'S';
    const lngDir = lng >= 0 ? 'E' : 'W';

    return `${latDeg}°${latMin}'${latSec}"${latDir}, ${lngDeg}°${lngMin}'${lngSec}"${lngDir}`;
  }

  private getCoordinateFormat(locale: string): NumberFormat {
    return {
      id: '',
      localeCode: locale,
      type: 'coordinate',
      name: 'Coordinate',
      isDefault: true,
      groupSeparator: '',
      decimalSeparator: '.',
      groupSize: 3,
      decimalPlaces: 6,
      minDecimalPlaces: 6,
      maxDecimalPlaces: 6,
      useGrouping: false,
    } as NumberFormat;
  }

  // ============ Utilities ============

  parse(value: string, locale: string, format?: NumberFormat): number | null {
    try {
      // Remove grouping separators
      const cleanValue = value.replace(new RegExp(`[${format?.groupSeparator || ','}]`, 'g'), '');

      // Handle decimal separator
      const decimalSep = format?.decimalSeparator || '.';
      const normalized = cleanValue.replace(new RegExp(`\\${decimalSep}`, 'g'), '.');

      // Remove currency symbols and other non-numeric characters
      const numeric = normalized.replace(/[^\d.-]/g, '');

      const parsed = parseFloat(numeric);
      return isNaN(parsed) ? null : parsed;
    } catch {
      return null;
    }
  }

  round(value: number, decimals: number, mode: 'round' | 'floor' | 'ceil' | 'trunc' = 'round'): number {
    const factor = Math.pow(10, decimals);
    switch (mode) {
      case 'round': return Math.round(value * factor) / factor;
      case 'floor': return Math.floor(value * factor) / factor;
      case 'ceil': return Math.ceil(value * factor) / factor;
      case 'trunc': return Math.trunc(value * factor) / factor;
    }
  }

  clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }

  // ============ Clear Cache ============

  clearCache(): void {
    this.formatterCache.clear();
    this.compactFormatterCache.clear();
  }
}
