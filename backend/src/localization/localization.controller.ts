import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { LocalizationService } from './localization.service';
import { TranslationService } from './translation.service';
import { LocaleService } from './locale.service';
import { CurrencyService } from './currency.service';
import { DateTimeService } from './date-time.service';
import { NumberFormatService } from './number-format.service';
import {
  Locale,
  TextDirection,
} from './entities/locale.entity';
import { Translation, TranslationStatus, TranslationSource } from './entities/translation.entity';
import { Currency, CurrencyType } from './entities/currency.entity';
import { CurrencyRate, RateSource, RateType } from './entities/currency-rate.entity';
import { NumberFormat } from './entities/number-format.entity';
import { DateTimeFormat } from './entities/date-time-format.entity';
import { LocalizationSettings, TranslationMode, FallbackStrategy } from './entities/localization-settings.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}

@ApiTags('localization')
@ApiBearerAuth()
@Controller('api/v1/private/localization')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class LocalizationController {
  constructor(
    private readonly localizationService: LocalizationService,
    private readonly translationService: TranslationService,
    private readonly localeService: LocaleService,
    private readonly currencyService: CurrencyService,
    private readonly dateTimeService: DateTimeService,
    private readonly numberFormatService: NumberFormatService,
  ) {}

  private getActor(user: User): Actor {
    return {
      id: user.id,
      organization_id: user.organization_id,
      role: user.role,
      first_name: user.first_name,
      last_name: user.last_name,
    };
  }

  // ============ LOCALES ============

  @Get('locales')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'List supported locales' })
  @ApiQuery({ name: 'activeOnly', required: false, type: Boolean })
  async listLocales(@CurrentUser() user: User, @Query('activeOnly') activeOnly?: string) {
    return this.localeService.getAllLocales(activeOnly !== 'false', user.organization_id);
  }

  @Get('locales/default')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Get default locale' })
  async getDefaultLocale(@CurrentUser() user: User) {
    return this.localeService.getDefaultLocale(user.organization_id);
  }

  @Get('locales/:code')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Get locale details' })
  @ApiParam({ name: 'code', description: 'Locale code' })
  async getLocale(@CurrentUser() user: User, @Param('code') code: string) {
    return this.localeService.getLocaleByCode(code, user.organization_id);
  }

  @Get('locales/:code/data')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Get locale data for client' })
  @ApiParam({ name: 'code', description: 'Locale code' })
  async getLocaleData(@CurrentUser() user: User, @Param('code') code: string) {
    return this.localeService.getLocaleData(code, user.organization_id);
  }

  @Post('locales')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Create locale' })
  async createLocale(
    @CurrentUser() user: User,
    @Body() dto: Partial<Locale>
  ) {
    return this.localeService.createLocale({ ...dto, organization_id: user.organization_id });
  }

  @Put('locales/:code')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Update locale' })
  @ApiParam({ name: 'code', description: 'Locale code' })
  async updateLocale(
    @CurrentUser() user: User,
    @Param('code') code: string,
    @Body() dto: Partial<Locale>
  ) {
    return this.localeService.updateLocale(code, { ...dto, organization_id: user.organization_id }, user.organization_id);
  }

  @Delete('locales/:code')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Delete locale' })
  @ApiParam({ name: 'code', description: 'Locale code' })
  @HttpCode(HttpStatus.OK)
  async deleteLocale(@CurrentUser() user: User, @Param('code') code: string) {
    return this.localeService.deleteLocale(code, user.organization_id);
  }

  @Post('locales/seed')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Seed default locales' })
  @HttpCode(HttpStatus.OK)
  async seedLocales(@CurrentUser() user: User) {
    await this.localeService.seedDefaultLocales(user.organization_id);
    return { success: true };
  }

  @Get('locales/families')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Get locale families' })
  async getLocaleFamilies() {
    // This would return grouped locales by family
    return {};
  }

  // ============ TRANSLATIONS ============

  @Post('translate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'Translate a key' })
  async translate(
    @CurrentUser() user: User,
    @Body() dto: {
      key: string;
      localeCode?: string;
      params?: Record<string, any>;
      namespace?: string;
      defaultValue?: string;
      useFallback?: boolean;
    }
  ) {
    const defaultLocale = await this.localeService.getDefaultLocale(user.organization_id);
    return this.localizationService.translate({
      organizationId: user.organization_id,
      localeCode: dto.localeCode || defaultLocale?.code || 'en-IN',
      namespace: dto.namespace,
    }, dto.key, dto.params, {
      namespace: dto.namespace,
      defaultValue: dto.defaultValue,
      useFallback: dto.useFallback,
    });
  }

  @Post('translate/plural')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'Translate with pluralization' })
  async translatePlural(
    @CurrentUser() user: User,
    @Body() dto: {
      key: string;
      count: number;
      params?: Record<string, any>;
      namespace?: string;
    }
  ) {
    return this.localizationService.getPluralForm({
      organizationId: this.getActor(user).organization_id,
      localeCode: (await this.localeService.getDefaultLocale(user.organization_id))?.code || 'en-IN',
    }, dto.key, dto.count, dto.params);
  }

  @Get('translations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'List translations' })
  @ApiQuery({ name: 'localeCode', required: false })
  @ApiQuery({ name: 'namespace', required: false })
  @ApiQuery({ name: 'status', required: false, enum: TranslationStatus })
  @ApiQuery({ name: 'source', required: false, enum: TranslationSource })
  @ApiQuery({ name: 'translatedBy', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listTranslations(@Query() query: any) {
    return this.translationService.getTranslations({ ...query, organizationId: query.organizationId || undefined });
  }

  @Post('translations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_translator')
  @ApiOperation({ summary: 'Create translation' })
  async createTranslation(
    @CurrentUser() user: User,
    @Body() dto: {
      localeCode: string;
      namespace: string;
      key: string;
      value: string;
      context?: string;
      description?: string;
      placeholders?: any[];
      pluralForms?: any;
      source?: TranslationSource;
    }
  ) {
    return this.translationService.createTranslation({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      translatedBy: this.getActor(user).id,
    });
  }

  @Put('translations/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_translator')
  @ApiOperation({ summary: 'Update translation' })
  @ApiParam({ name: 'id', description: 'Translation ID' })
  async updateTranslation(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: {
      value?: string;
      context?: string;
      description?: string;
      placeholders?: any[];
      pluralForms?: any;
      status?: TranslationStatus;
    }
  ) {
    return this.translationService.updateTranslation(id, {
      ...dto,
      reviewedBy: dto.status === TranslationStatus.PENDING_REVIEW ? this.getActor(user).id : undefined,
      approvedBy: dto.status === TranslationStatus.APPROVED ? this.getActor(user).id : undefined,
    });
  }

  @Post('translations/:id/approve')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Approve translation' })
  @ApiParam({ name: 'id', description: 'Translation ID' })
  @HttpCode(HttpStatus.OK)
  async approveTranslation(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.translationService.approveTranslation(id, this.getActor(user).id);
  }

  @Post('translations/:id/reject')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Reject translation' })
  @ApiParam({ name: 'id', description: 'Translation ID' })
  @HttpCode(HttpStatus.OK)
  async rejectTranslation(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { reason: string },
  ) {
    return this.translationService.rejectTranslation(id, dto.reason);
  }

  @Delete('translations/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Delete translation' })
  @ApiParam({ name: 'id', description: 'Translation ID' })
  @HttpCode(HttpStatus.OK)
  async deleteTranslation(@Param('id') id: string) {
    return this.translationService.deleteTranslation(id);
  }

  @Post('translations/import')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Import translations' })
  async importTranslations(
    @CurrentUser() user: User,
    @Body() dto: {
      localeCode: string;
      translations: Array<{
        key: string;
        value: string;
        namespace?: string;
        context?: string;
        description?: string;
        placeholders?: any[];
        pluralForms?: any;
      }>;
      source?: TranslationSource;
      autoApprove?: boolean;
      overwrite?: boolean;
    }
  ) {
    return this.localizationService.importTranslations(
      this.getActor(user).organization_id,
      dto.localeCode,
      dto.translations,
      { source: dto.source, autoApprove: dto.autoApprove, overwrite: dto.overwrite },
    );
  }

  @Get('translations/export')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'Export translations' })
  @ApiQuery({ name: 'localeCode', required: true })
  @ApiQuery({ name: 'namespace', required: false })
  async exportTranslations(
    @CurrentUser() user: User,
    @Query('localeCode') localeCode: string,
    @Query('namespace') namespace?: string,
  ) {
    return this.localizationService.exportTranslations(
      this.getActor(user).organization_id,
      localeCode,
      namespace,
    );
  }

  @Get('translations/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Get translation statistics' })
  @ApiQuery({ name: 'localeCode', required: false })
  @ApiQuery({ name: 'namespace', required: false })
  async getTranslationStats(
    @CurrentUser() user: User,
    @Query('localeCode') localeCode?: string,
    @Query('namespace') namespace?: string,
  ) {
    return this.translationService.getTranslationStats({
      organizationId: this.getActor(user).organization_id,
      localeCode,
      namespace,
    });
  }

  @Post('translations/quality-check')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Run quality checks on translations' })
  async runQualityChecks(
    @CurrentUser() user: User,
    @Body() dto: { localeCode?: string; namespace?: string; status?: string },
  ) {
    return this.translationService.runQualityChecks(dto);
  }

  // ============ MACHINE TRANSLATION ============

  @Post('machine-translate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_translator')
  @ApiOperation({ summary: 'Machine translate text' })
  async machineTranslate(
    @CurrentUser() user: User,
    @Body() dto: {
      sourceLocale: string;
      targetLocale: string;
      text: string;
      context?: string;
      domain?: string;
    }
  ) {
    return this.translationService.translateWithMachine(dto);
  }

  @Post('machine-translate/batch')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_translator')
  @ApiOperation({ summary: 'Batch machine translate' })
  async batchMachineTranslate(
    @CurrentUser() user: User,
    @Body() dto: {
      requests: Array<{
        sourceLocale: string;
        targetLocale: string;
        text: string;
        context?: string;
        domain?: string;
      }>;
    }
  ) {
    return this.translationService.batchTranslate(dto.requests);
  }

  // ============ TRANSLATION JOBS ============

  @Post('translation-jobs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Create translation job' })
  async createTranslationJob(
    @CurrentUser() user: User,
    @Body() dto: {
      sourceLocale: string;
      targetLocales: string[];
      keys: string[];
      namespace: string;
      priority: 'low' | 'normal' | 'high' | 'urgent';
      assignedTo?: string;
    }
  ) {
    return this.translationService.createTranslationJob({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      status: 'pending',
    });
  }

  @Get('translation-jobs/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'Get translation job' })
  @ApiParam({ name: 'id', description: 'Job ID' })
  async getTranslationJob(@Param('id') id: string) {
    return this.translationService.getTranslationJob(id);
  }

  @Post('translation-jobs/:id/process')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Process translation job' })
  @ApiParam({ name: 'id', description: 'Job ID' })
  @HttpCode(HttpStatus.OK)
  async processTranslationJob(@Param('id') id: string) {
    return this.translationService.processTranslationJob(id);
  }

  // ============ CURRENCIES ============

  @Get('currencies')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer', 'finance_viewer')
  @ApiOperation({ summary: 'List currencies' })
  @ApiQuery({ name: 'activeOnly', required: false, type: Boolean })
  async listCurrencies(@Query('activeOnly') activeOnly?: string) {
    return this.currencyService.getAllCurrencies(activeOnly !== 'false');
  }

  @Get('currencies/base')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer', 'finance_viewer')
  @ApiOperation({ summary: 'Get base currency' })
  async getBaseCurrency() {
    return this.currencyService.getBaseCurrency();
  }

  @Get('currencies/:code')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer', 'finance_viewer')
  @ApiOperation({ summary: 'Get currency details' })
  @ApiParam({ name: 'code', description: 'Currency code' })
  async getCurrency(@Param('code') code: string) {
    return this.currencyService.getCurrency(code);
  }

  @Post('currencies')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'finance_manager')
  @ApiOperation({ summary: 'Create currency' })
  async createCurrency(
    @CurrentUser() user: User,
    @Body() dto: Partial<Currency>
  ) {
    return this.currencyService.createCurrency(dto);
  }

  @Put('currencies/:code')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'finance_manager')
  @ApiOperation({ summary: 'Update currency' })
  @ApiParam({ name: 'code', description: 'Currency code' })
  async updateCurrency(
    @CurrentUser() user: User,
    @Param('code') code: string,
    @Body() dto: Partial<Currency>
  ) {
    return this.currencyService.updateCurrency(code, dto);
  }

  @Delete('currencies/:code')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Delete currency' })
  @ApiParam({ name: 'code', description: 'Currency code' })
  @HttpCode(HttpStatus.OK)
  async deleteCurrency(@Param('code') code: string) {
    return this.currencyService.deleteCurrency(code);
  }

  @Put('currencies/base/:code')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'finance_manager')
  @ApiOperation({ summary: 'Set base currency' })
  @ApiParam({ name: 'code', description: 'Currency code' })
  @HttpCode(HttpStatus.OK)
  async setBaseCurrency(@Param('code') code: string) {
    return this.currencyService.setBaseCurrency(code);
  }

  // ============ EXCHANGE RATES ============

  @Get('exchange-rates')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer', 'finance_viewer', 'trader')
  @ApiOperation({ summary: 'Get exchange rate' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  @ApiQuery({ name: 'date', required: false })
  async getExchangeRate(
    @Query('from') fromCurrency: string,
    @Query('to') toCurrency: string,
    @Query('date') date?: string,
  ) {
    const rate = await this.currencyService.getExchangeRate(
      fromCurrency,
      toCurrency,
      date ? new Date(date) : undefined,
    );
    return { fromCurrency, toCurrency, rate: rate.toString(), date: date || new Date().toISOString() };
  }

  @Get('exchange-rates/all')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer', 'finance_viewer', 'trader')
  @ApiOperation({ summary: 'Get all exchange rates for base currency' })
  @ApiQuery({ name: 'base', required: false })
  @ApiQuery({ name: 'date', required: false })
  async getAllExchangeRates(
    @Query('base') baseCurrency?: string,
    @Query('date') date?: string,
  ) {
    const rates = await this.currencyService.getExchangeRates(
      baseCurrency || 'INR',
      date ? new Date(date) : undefined,
    );
    const result: Record<string, string> = {};
    for (const [code, rate] of Object.entries(rates)) {
      result[code] = rate.toString();
    }
    return { baseCurrency: baseCurrency || 'INR', rates: result, date: date || new Date().toISOString() };
  }

  @Get('exchange-rates/history')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer', 'finance_viewer', 'trader')
  @ApiOperation({ summary: 'Get exchange rate history' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  @ApiQuery({ name: 'fromDate', required: true })
  @ApiQuery({ name: 'toDate', required: true })
  async getRateHistory(
    @Query('from') fromCurrency: string,
    @Query('to') toCurrency: string,
    @Query('fromDate') fromDate: string,
    @Query('toDate') toDate: string,
  ) {
    return this.currencyService.getRateHistory(
      fromCurrency,
      toCurrency,
      new Date(fromDate),
      new Date(toDate),
    );
  }

  @Post('exchange-rates')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'finance_manager')
  @ApiOperation({ summary: 'Set exchange rate' })
  async setExchangeRate(
    @CurrentUser() user: User,
    @Body() dto: {
      fromCurrency: string;
      toCurrency: string;
      rate: string | number;
      date: string;
      source: RateSource;
      type?: RateType;
      spread?: number;
      commission?: number;
      isOfficial?: boolean;
    }
  ) {
    return this.currencyService.setExchangeRate({
      ...dto,
      date: new Date(dto.date),
    });
  }

  @Post('currencies/convert')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'finance_manager', 'trader')
  @ApiOperation({ summary: 'Convert currency' })
  async convertCurrency(
    @CurrentUser() user: User,
    @Body() dto: {
      amount: number;
      fromCurrency: string;
      toCurrency: string;
      date?: string;
    }
  ) {
    return this.currencyService.convert(
      dto.amount,
      dto.fromCurrency,
      dto.toCurrency,
      dto.date ? new Date(dto.date) : undefined,
    );
  }

  @Post('currencies/convert/batch')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'finance_manager', 'trader')
  @ApiOperation({ summary: 'Batch convert currencies' })
  async batchConvertCurrency(
    @CurrentUser() user: User,
    @Body() dto: {
      amounts: Array<{
        amount: number;
        fromCurrency: string;
        toCurrency: string;
      }>;
      date?: string;
    }
  ) {
    return this.currencyService.convertMultiple(dto.amounts, dto.date ? new Date(dto.date) : undefined);
  }

  @Post('currencies/format')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer', 'finance_viewer')
  @ApiOperation({ summary: 'Format currency amount' })
  async formatCurrency(
    @CurrentUser() user: User,
    @Body() dto: {
      value: number;
      currencyCode: string;
      localeCode?: string;
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
      useGrouping?: boolean;
      symbolDisplay?: 'symbol' | 'code' | 'name' | 'narrow';
    }
  ) {
    const formatted = await this.currencyService.formatCurrency({
      value: dto.value,
      currencyCode: dto.currencyCode,
      localeCode: dto.localeCode || 'en-IN',
      minimumFractionDigits: dto.minimumFractionDigits,
      maximumFractionDigits: dto.maximumFractionDigits,
      useGrouping: dto.useGrouping,
      symbolDisplay: dto.symbolDisplay,
    });
    return { formatted };
  }

  // ============ NUMBER FORMATTING ============

  @Post('numbers/format')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Format number' })
  async formatNumber(
    @CurrentUser() user: User,
    @Body() dto: {
      value: number;
      localeCode?: string;
      type?: 'decimal' | 'percent' | 'currency' | 'compact' | 'scientific';
      currencyCode?: string;
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
      useGrouping?: boolean;
      notation?: 'standard' | 'scientific' | 'engineering' | 'compact';
      compactDisplay?: 'short' | 'long';
    }
  ) {
    const formatted = await this.localizationService.formatNumber({
      organizationId: this.getActor(user).organization_id,
      localeCode: dto.localeCode || 'en-IN',
    }, dto.value, {
      type: dto.type,
      currencyCode: dto.currencyCode,
      minimumFractionDigits: dto.minimumFractionDigits,
      maximumFractionDigits: dto.maximumFractionDigits,
      useGrouping: dto.useGrouping,
      notation: dto.notation,
      compactDisplay: dto.compactDisplay,
    });
    return { formatted: formatted.formatted };
  }

  @Post('numbers/parse')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Parse formatted number' })
  async parseNumber(
    @Body() dto: {
      value: string;
      localeCode: string;
      format?: any;
    }
  ) {
    // This would need format info - simplified for now
    return { parsed: null };
  }

  // ============ DATE/TIME FORMATTING ============

  @Post('dates/format')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Format date' })
  async formatDate(
    @CurrentUser() user: User,
    @Body() dto: {
      date: string;
      localeCode?: string;
      type?: 'short' | 'medium' | 'long' | 'full' | 'relative';
      timeZone?: string;
      calendar?: string;
    }
  ) {
    const formatted = await this.localizationService.formatDate({
      organizationId: this.getActor(user).organization_id,
      localeCode: dto.localeCode || 'en-IN',
    }, new Date(dto.date), {
      type: dto.type,
      timeZone: dto.timeZone,
      calendar: dto.calendar,
    });
    return { formatted: formatted.formatted };
  }

  @Post('dates/format-datetime')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Format date and time' })
  async formatDateTime(
    @CurrentUser() user: User,
    @Body() dto: {
      date: string;
      localeCode?: string;
      dateType?: 'short' | 'medium' | 'long' | 'full';
      timeType?: 'short' | 'medium' | 'long' | 'full';
      timeZone?: string;
    }
  ) {
    const formatted = await this.localizationService.formatDateTime({
      organizationId: this.getActor(user).organization_id,
      localeCode: dto.localeCode || 'en-IN',
    }, new Date(dto.date), {
      dateType: dto.dateType,
      timeType: dto.timeType,
      timeZone: dto.timeZone,
    });
    return { formatted: formatted.formatted };
  }

  @Post('dates/relative')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Format relative time' })
  async formatRelativeTime(
    @CurrentUser() user: User,
    @Body() dto: {
      date: string;
      localeCode?: string;
      baseDate?: string;
    }
  ) {
    const defaultLocale = await this.localeService.getDefaultLocale(user.organization_id);
    const formatted = await this.localizationService.formatRelativeTime(
      { organizationId: user.organization_id, localeCode: dto.localeCode || defaultLocale?.code || 'en-IN' },
      new Date(dto.date),
      dto.baseDate ? new Date(dto.baseDate) : undefined,
    );
    return { formatted };
  }

  @Post('dates/convert-timezone')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Convert date between timezones' })
  async convertTimezone(
    @Body() dto: {
      date: string;
      fromTimezone: string;
      toTimezone: string;
    }
  ) {
    const converted = this.dateTimeService.convertTimezone(
      new Date(dto.date),
      dto.fromTimezone,
      dto.toTimezone,
    );
    return { converted: converted.toISOString() };
  }

  @Get('dates/timezones')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Get available timezones' })
  async getTimezones() {
    return this.dateTimeService.getTimezones();
  }

  // ============ ORGANIZATION SETTINGS ============

  @Get('settings')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_viewer')
  @ApiOperation({ summary: 'Get localization settings' })
  @ApiQuery({ name: 'localeCode', required: true })
  async getSettings(
    @CurrentUser() user: User,
    @Query('localeCode') localeCode: string,
  ) {
    return this.localizationService.getLocalizationSettings(
      this.getActor(user).organization_id,
      localeCode,
    );
  }

  @Put('settings')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Update localization settings' })
  async updateSettings(
    @CurrentUser() user: User,
    @Body() dto: {
      localeCode: string;
      isDefault?: boolean;
      isEnabled?: boolean;
      translationMode?: TranslationMode;
      fallbackStrategy?: FallbackStrategy;
      fallbackLocales?: string[];
      namespacePriorities?: string[];
      enablePluralization?: boolean;
      enableContext?: boolean;
      enablePlaceholders?: boolean;
      enableFormatting?: boolean;
      enableRTL?: boolean;
      enableNumberFormatting?: boolean;
      enableDateTimeFormatting?: boolean;
      enableCurrencyFormatting?: boolean;
      enableMachineTranslation?: boolean;
      machineTranslationProviders?: any[];
      machineTranslationConfidenceThreshold?: number;
      requireReviewForMachineTranslation?: boolean;
      autoApproveHighConfidence?: boolean;
      autoApproveThreshold?: number;
      glossary?: any[];
      customRules?: any[];
    }
  ) {
    // This would update the settings - implementation depends on settings repository
    return { success: true };
  }

  // ============ VALIDATION ============

  @Post('validate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_translator')
  @ApiOperation({ summary: 'Validate translation' })
  async validateTranslation(
    @CurrentUser() user: User,
    @Body() dto: {
      localeCode: string;
      key: string;
      value: string;
      namespace?: string;
    }
  ) {
    return this.localizationService.validateTranslation(
      this.getActor(user).organization_id,
      dto.localeCode,
      dto.key,
      dto.value,
      dto.namespace,
    );
  }
}
