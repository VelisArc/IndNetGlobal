import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between, DeepPartial } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Currency, CurrencyType, CurrencyFormatting } from './entities/currency.entity';
import { CurrencyRate, RateSource, RateType } from './entities/currency-rate.entity';
import { Locale } from './entities/locale.entity';
import { Decimal } from 'decimal.js';

@Injectable()
export class CurrencyService implements OnModuleInit {
  private readonly logger = new Logger(CurrencyService.name);
  private currencies: Map<string, Currency> = new Map();
  private baseCurrency: string = 'INR';
  private rateCache: Map<string, { rate: Decimal; timestamp: number }> = new Map();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  constructor(
    @InjectRepository(Currency)
    private readonly currencyRepository: Repository<Currency>,
    @InjectRepository(CurrencyRate)
    private readonly currencyRateRepository: Repository<CurrencyRate>,
    @InjectRepository(Locale)
    private readonly localeRepository: Repository<Locale>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    await this.loadCurrencies();
    await this.seedDefaultCurrencies();
    this.logger.log('Currency Service initialized');
  }

  private async loadCurrencies() {
    const currencies = await this.currencyRepository.find({
      where: { isActive: true },
      order: { priority: 'DESC' },
    });

    for (const currency of currencies) {
      this.currencies.set(currency.code, currency);
      if (currency.isBase) {
        this.baseCurrency = currency.code;
      }
    }

    this.logger.log(`Loaded ${this.currencies.size} currencies, base: ${this.baseCurrency}`);
  }

  private async seedDefaultCurrencies() {
    const defaultCurrencies: DeepPartial<Currency>[] = [
      {
        code: 'INR',
        name: 'Indian Rupee',
        nativeName: 'भारतीय रुपया',
        symbol: '₹',
        nativeSymbol: '₹',
        type: CurrencyType.FIAT,
        decimals: 2,
        isActive: true,
        isDefault: true,
        isBase: true,
        country: 'India',
        countryCode: 'IN',
        formatting: {
          pattern: '#,##,##0.00',
          negativePattern: '-#,##,##0.00',
          groupSeparator: ',',
          decimalSeparator: '.',
          currencySpacing: { currencySymbol: '', symbolCurrency: '' },
          symbolPosition: 'before',
          spaceBetween: false,
        },
        priority: 100,
      },
      {
        code: 'USD',
        name: 'US Dollar',
        nativeName: 'US Dollar',
        symbol: '$',
        nativeSymbol: '$',
        type: CurrencyType.FIAT,
        decimals: 2,
        isActive: true,
        country: 'United States',
        countryCode: 'US',
        formatting: {
          pattern: '$#,##0.00',
          negativePattern: '-$#,##0.00',
          groupSeparator: ',',
          decimalSeparator: '.',
          currencySpacing: { currencySymbol: '', symbolCurrency: '' },
          symbolPosition: 'before',
          spaceBetween: false,
        },
        priority: 90,
      },
      {
        code: 'EUR',
        name: 'Euro',
        nativeName: 'Euro',
        symbol: '€',
        nativeSymbol: '€',
        type: CurrencyType.FIAT,
        decimals: 2,
        isActive: true,
        country: 'European Union',
        countryCode: 'EU',
        formatting: {
          pattern: '#,##0.00 €',
          negativePattern: '-#,##0.00 €',
          groupSeparator: '.',
          decimalSeparator: ',',
          currencySpacing: { currencySymbol: ' ', symbolCurrency: '' },
          symbolPosition: 'after',
          spaceBetween: true,
        },
        priority: 80,
      },
      {
        code: 'GBP',
        name: 'British Pound',
        nativeName: 'British Pound',
        symbol: '£',
        nativeSymbol: '£',
        type: CurrencyType.FIAT,
        decimals: 2,
        isActive: true,
        country: 'United Kingdom',
        countryCode: 'GB',
        formatting: {
          pattern: '£#,##0.00',
          negativePattern: '-£#,##0.00',
          groupSeparator: ',',
          decimalSeparator: '.',
          currencySpacing: { currencySymbol: '', symbolCurrency: '' },
          symbolPosition: 'before',
          spaceBetween: false,
        },
        priority: 70,
      },
      {
        code: 'JPY',
        name: 'Japanese Yen',
        nativeName: '日本円',
        symbol: '¥',
        nativeSymbol: '¥',
        type: CurrencyType.FIAT,
        decimals: 0,
        isActive: true,
        country: 'Japan',
        countryCode: 'JP',
        formatting: {
          pattern: '¥#,##0',
          negativePattern: '-¥#,##0',
          groupSeparator: ',',
          decimalSeparator: '.',
          currencySpacing: { currencySymbol: '', symbolCurrency: '' },
          symbolPosition: 'before',
          spaceBetween: false,
        },
        priority: 60,
      },
      {
        code: 'CNY',
        name: 'Chinese Yuan',
        nativeName: '人民币',
        symbol: '¥',
        nativeSymbol: '¥',
        type: CurrencyType.FIAT,
        decimals: 2,
        isActive: true,
        country: 'China',
        countryCode: 'CN',
        formatting: {
          pattern: '¥#,##0.00',
          negativePattern: '-¥#,##0.00',
          groupSeparator: ',',
          decimalSeparator: '.',
          currencySpacing: { currencySymbol: '', symbolCurrency: '' },
          symbolPosition: 'before',
          spaceBetween: false,
        },
        priority: 50,
      },
      {
        code: 'AED',
        name: 'UAE Dirham',
        nativeName: 'درهم إماراتي',
        symbol: 'د.إ',
        nativeSymbol: 'د.إ',
        type: CurrencyType.FIAT,
        decimals: 2,
        isActive: true,
        country: 'United Arab Emirates',
        countryCode: 'AE',
        formatting: {
          pattern: '#,##0.00 د.إ',
          negativePattern: '-#,##0.00 د.إ',
          groupSeparator: ',',
          decimalSeparator: '.',
          currencySpacing: { currencySymbol: ' ', symbolCurrency: '' },
          symbolPosition: 'after',
          spaceBetween: true,
        },
        priority: 40,
      },
      {
        code: 'SGD',
        name: 'Singapore Dollar',
        nativeName: 'Singapore Dollar',
        symbol: 'S$',
        nativeSymbol: 'S$',
        type: CurrencyType.FIAT,
        decimals: 2,
        isActive: true,
        country: 'Singapore',
        countryCode: 'SG',
        formatting: {
          pattern: 'S$#,##0.00',
          negativePattern: '-S$#,##0.00',
          groupSeparator: ',',
          decimalSeparator: '.',
          currencySpacing: { currencySymbol: '', symbolCurrency: '' },
          symbolPosition: 'before',
          spaceBetween: false,
        },
        priority: 30,
      },
    ];

    for (const currencyData of defaultCurrencies) {
      const existing = await this.currencyRepository.findOne({ where: { code: currencyData.code } });
      if (!existing) {
        const currency = this.currencyRepository.create(currencyData);
        await this.currencyRepository.save(currency);
        this.logger.log(`Seeded currency: ${currencyData.code}`);
      }
    }
  }

  // ============ Currency CRUD ============

  async getCurrency(code: string): Promise<Currency | null> {
    return this.currencies.get(code) || this.currencyRepository.findOne({ where: { code } });
  }

  async getAllCurrencies(activeOnly: boolean = true): Promise<Currency[]> {
    if (activeOnly) {
      return Array.from(this.currencies.values());
    }
    return this.currencyRepository.find({ order: { priority: 'DESC' } });
  }

  async getBaseCurrency(): Promise<string> {
    return this.baseCurrency;
  }

  async setBaseCurrency(code: string): Promise<void> {
    const currency = await this.getCurrency(code);
    if (!currency) throw new Error(`Currency ${code} not found`);

    // Update base currency
    await this.currencyRepository.update({ isBase: true }, { isBase: false });
    await this.currencyRepository.update(code, { isBase: true });
    this.baseCurrency = code;
    this.currencies.forEach(c => c.isBase = false);
    currency.isBase = true;
  }

  async createCurrency(data: Partial<Currency>): Promise<Currency> {
    const currency = this.currencyRepository.create(data as Currency);
    const saved = await this.currencyRepository.save(currency);
    this.currencies.set(saved.code, saved);
    return saved;
  }

  async updateCurrency(code: string, updates: Partial<Currency>): Promise<Currency> {
    await this.currencyRepository.update(code, updates);
    const currency = await this.getCurrency(code);
    if (currency) this.currencies.set(code, currency);
    return currency!;
  }

  async deleteCurrency(code: string): Promise<void> {
    await this.currencyRepository.delete(code);
    this.currencies.delete(code);
  }

  // ============ Exchange Rates ============

  async getExchangeRate(
    fromCurrency: string,
    toCurrency: string,
    date?: Date,
  ): Promise<Decimal> {
    if (fromCurrency === toCurrency) return new Decimal(1);

    const cacheKey = `${fromCurrency}:${toCurrency}:${date?.toISOString() || 'latest'}`;
    const cached = this.rateCache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return cached.rate;
    }

    const rate = await this.fetchRate(fromCurrency, toCurrency, date);

    this.rateCache.set(cacheKey, { rate, timestamp: Date.now() });
    return rate;
  }

  private async fetchRate(
    fromCurrency: string,
    toCurrency: string,
    date?: Date,
  ): Promise<Decimal> {
    // Try direct rate
    const query = this.currencyRateRepository.createQueryBuilder('r')
      .where('r.fromCurrencyCode = :fromCurrency', { fromCurrency })
      .andWhere('r.toCurrencyCode = :toCurrency', { toCurrency })
      .andWhere('r.isActive = :isActive', { isActive: true });

    if (date) {
      query.andWhere('r.date = :date', { date });
    } else {
      query.andWhere('r.date = (SELECT MAX(date) FROM currency_rates WHERE fromCurrencyCode = :fromCurrency AND toCurrencyCode = :toCurrency AND isActive = true)', {
        fromCurrency,
        toCurrency,
      });
    }

    query.orderBy('r.date', 'DESC').limit(1);

    const rate = await query.getOne();

    if (rate) {
      return new Decimal(rate.rate);
    }

    // Try inverse rate
    const inverseQuery = this.currencyRateRepository.createQueryBuilder('r')
      .where('r.fromCurrencyCode = :toCurrency', { toCurrency })
      .andWhere('r.toCurrencyCode = :fromCurrency', { fromCurrency })
      .andWhere('r.isActive = :isActive', { isActive: true });

    if (date) {
      inverseQuery.andWhere('r.date = :date', { date });
    } else {
      inverseQuery.andWhere('r.date = (SELECT MAX(date) FROM currency_rates WHERE fromCurrencyCode = :toCurrency AND toCurrencyCode = :fromCurrency AND isActive = true)', {
        toCurrency,
        fromCurrency,
      });
    }

    inverseQuery.orderBy('r.date', 'DESC').limit(1);

    const inverseRate = await inverseQuery.getOne();

    if (inverseRate) {
      return new Decimal(1).dividedBy(new Decimal(inverseRate.rate));
    }

    // Try via base currency
    if (fromCurrency !== this.baseCurrency && toCurrency !== this.baseCurrency) {
      const fromBase = await this.fetchRate(fromCurrency, this.baseCurrency, date);
      const toBase = await this.fetchRate(toCurrency, this.baseCurrency, date);

      if (fromBase && toBase && !fromBase.isZero()) {
        return toBase.dividedBy(fromBase);
      }
    }

    throw new Error(`No exchange rate found for ${fromCurrency} -> ${toCurrency}`);
  }

  async getExchangeRates(baseCurrency: string, date?: Date): Promise<Record<string, Decimal>> {
    const currencies = await this.getAllCurrencies();
    const rates: Record<string, Decimal> = {};

    for (const currency of currencies) {
      if (currency.code === baseCurrency) {
        rates[currency.code] = new Decimal(1);
        continue;
      }

      try {
        rates[currency.code] = await this.getExchangeRate(baseCurrency, currency.code, date);
      } catch {
        rates[currency.code] = new Decimal(0);
      }
    }

    return rates;
  }

  async setExchangeRate(data: {
    fromCurrency: string;
    toCurrency: string;
    rate: string | number | Decimal;
    date: Date;
    source: RateSource;
    type?: RateType;
    spread?: number;
    commission?: number;
    isOfficial?: boolean;
  }): Promise<CurrencyRate> {
    const rate = this.currencyRateRepository.create({
      id: `rate-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      fromCurrencyCode: data.fromCurrency,
      toCurrencyCode: data.toCurrency,
      rate: data.rate.toString(),
      inverseRate: new Decimal(1).dividedBy(new Decimal(data.rate)).toString(),
      date: data.date,
      source: data.source,
      type: data.type || RateType.SPOT,
      spread: data.spread?.toString(),
      commission: data.commission?.toString(),
      isOfficial: data.isOfficial || false,
      isActive: true,
    });

    const saved = await this.currencyRateRepository.save(rate);

    // Invalidate cache
    this.invalidateRateCache(data.fromCurrency, data.toCurrency);

    this.eventEmitter.emit('currency.rate.updated', {
      fromCurrency: data.fromCurrency,
      toCurrency: data.toCurrency,
      rate: data.rate,
    });

    return saved;
  }

  async getRateHistory(
    fromCurrency: string,
    toCurrency: string,
    fromDate: Date,
    toDate: Date,
  ): Promise<CurrencyRate[]> {
    return this.currencyRateRepository.find({
      where: {
        fromCurrencyCode: fromCurrency,
        toCurrencyCode: toCurrency,
        date: Between(fromDate, toDate),
        isActive: true,
      },
      order: { date: 'ASC' },
    });
  }

  private invalidateRateCache(fromCurrency: string, toCurrency: string): void {
    for (const key of this.rateCache.keys()) {
      if (key.startsWith(`${fromCurrency}:${toCurrency}:`) || key.startsWith(`${toCurrency}:${fromCurrency}:`)) {
        this.rateCache.delete(key);
      }
    }
  }

  // ============ Currency Formatting ============

  format(
    value: number,
    currency: Currency,
    locale: Locale,
    options?: {
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
      useGrouping?: boolean;
      symbolDisplay?: 'symbol' | 'code' | 'name' | 'narrow';
    }
  ): string {
    const formatting = currency.formatting || this.getDefaultFormatting(currency);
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

    // Format number
    const absValue = Math.abs(value);
    const formattedNumber = this.formatNumber(absValue, formatting, decimals, useGrouping);

    // Apply sign
    const sign = value < 0 ? '-' : '';
    const negativePattern = formatting.negativePattern || '-' + formatting.pattern;
    const pattern = value < 0 ? negativePattern : formatting.pattern;

    // Replace placeholders
    let formatted = pattern
      .replace('#,##0.00', formattedNumber)
      .replace('#,##0', formattedNumber)
      .replace('0.00', formattedNumber)
      .replace('0', formattedNumber);

    // Handle symbol positioning
    if (formatting.symbolPosition === 'before') {
      formatted = formatted.replace(currency.code, symbol);
    } else {
      formatted = formatted.replace(currency.code, symbol);
    }

    // Add spacing
    if (formatting.spaceBetween && formatted.includes(symbol)) {
      formatted = formatted.replace(symbol, symbol + formatting.currencySpacing.symbolCurrency);
    }

    // Add sign
    if (value < 0) {
      formatted = formatting.negativePattern
        ? formatting.negativePattern.replace('#,##0.00', formattedNumber).replace(currency.code, symbol)
        : sign + formatted;
    }

    return formatted;
  }

  formatCurrency(request: {
    value: number;
    currencyCode: string;
    localeCode?: string;
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    useGrouping?: boolean;
    symbolDisplay?: 'symbol' | 'code' | 'name' | 'narrow';
  }): string {
    const currencyDisplay: Intl.NumberFormatOptions['currencyDisplay'] =
      request.symbolDisplay === 'narrow' ? 'narrowSymbol' : request.symbolDisplay || 'symbol';
    return new Intl.NumberFormat(request.localeCode || 'en-IN', {
      style: 'currency',
      currency: request.currencyCode,
      currencyDisplay,
      minimumFractionDigits: request.minimumFractionDigits,
      maximumFractionDigits: request.maximumFractionDigits,
      useGrouping: request.useGrouping ?? true,
    }).format(request.value);
  }

  private formatNumber(
    value: number,
    formatting: CurrencyFormatting,
    decimals: number,
    useGrouping: boolean,
  ): string {
    const parts = value.toFixed(decimals).split('.');
    let integerPart = parts[0];
    const decimalPart = parts[1] || '';

    // Add grouping
    if (useGrouping && formatting.groupSeparator) {
      const regex = new RegExp(`(\\d)(?=(\\d{${formatting.groupSize || 3}})+(?!\\d))`, 'g');
      integerPart = integerPart.replace(regex, `$1${formatting.groupSeparator}`);
    }

    return integerPart + (decimalPart ? formatting.decimalSeparator + decimalPart : '');
  }

  private getDefaultFormatting(currency: Currency): CurrencyFormatting {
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

  // ============ Conversion ============

  async convert(
    amount: number,
    fromCurrency: string,
    toCurrency: string,
    date?: Date,
  ): Promise<{ convertedAmount: number; rate: Decimal; date: Date }> {
    const rate = await this.getExchangeRate(fromCurrency, toCurrency, date);
    const convertedAmount = new Decimal(amount).mul(rate).toNumber();

    return {
      convertedAmount,
      rate,
      date: date || new Date(),
    };
  }

  async convertMultiple(
    amounts: Array<{ amount: number; fromCurrency: string; toCurrency: string }>,
    date?: Date,
  ): Promise<Array<{ originalAmount: number; convertedAmount: number; fromCurrency: string; toCurrency: string; rate: Decimal }>> {
    const results = [];

    for (const item of amounts) {
      const { convertedAmount, rate } = await this.convert(
        item.amount,
        item.fromCurrency,
        item.toCurrency,
        date,
      );

      results.push({
        originalAmount: item.amount,
        convertedAmount,
        fromCurrency: item.fromCurrency,
        toCurrency: item.toCurrency,
        rate,
      });
    }

    return results;
  }

  // ============ Utilities ============

  getSymbol(currencyCode: string): string {
    const currency = this.currencies.get(currencyCode);
    return currency?.symbol || currencyCode;
  }

  getDecimals(currencyCode: string): number {
    const currency = this.currencies.get(currencyCode);
    return currency?.decimals || 2;
  }

  isValidCurrency(code: string): boolean {
    return this.currencies.has(code);
  }

  getCurrencyList(): Array<{ code: string; name: string; symbol: string; country: string }> {
    return Array.from(this.currencies.values()).map(c => ({
      code: c.code,
      name: c.name,
      symbol: c.symbol,
      country: c.country || '',
    }));
  }

  // ============ Scheduled Updates ============

  @Cron(CronExpression.EVERY_HOUR)
  async updateExchangeRates() {
    // This would integrate with external rate providers
    this.logger.debug('Updating exchange rates from providers');
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldRates() {
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    await this.currencyRateRepository.delete({
      date: LessThan(ninetyDaysAgo),
      isOfficial: false,
    });
    this.logger.log('Cleaned up old exchange rates');
  }
}
