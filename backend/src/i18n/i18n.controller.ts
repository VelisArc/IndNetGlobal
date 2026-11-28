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
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { I18nService } from './i18n.service';
import { LanguageEntity } from './entities/language.entity';
import { TranslationEntity } from './entities/translation.entity';
import { LocalePreferenceEntity } from './entities/locale-preference.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('i18n')
@Controller('api/v1/private/i18n')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_editor', 'translator', 'viewer')
export class I18nController {
  constructor(private readonly i18nService: I18nService) {}

  private scopedOrganizationId(user: User, requested?: string): string {
    const organizationId = user.organization_id;
    if (user.role === 'owner' || user.role === 'super_admin') {
      return requested || organizationId;
    }
    if (!organizationId || (requested && requested !== organizationId)) {
      throw new ForbiddenException('Organization is outside the authenticated user scope');
    }
    return organizationId;
  }

  private scopedUserId(user: User, requested?: string): string | undefined {
    const mayManageUsers = ['owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin'].includes(user.role);
    if (requested && requested !== user.id && !mayManageUsers) {
      throw new ForbiddenException('You can only manage your own locale preference');
    }
    return requested || user.id;
  }

  // Translation endpoints
  @Get('translate')
  @ApiOperation({ summary: 'Translate a key' })
  @ApiQuery({ name: 'key', required: true })
  @ApiQuery({ name: 'namespace', required: true })
  @ApiQuery({ name: 'language', required: false })
  @ApiQuery({ name: 'count', required: false, type: Number })
  async translate(
    @Query('key') key: string,
    @Query('namespace') namespace: string,
    @Query('language') language?: string,
    @Query('count') count?: number,
  ) {
    const lang = language || 'en';
    const translation = await this.i18nService.translate(key, namespace, lang, { count });
    return { key, namespace, language: lang, translation };
  }

  @Post('translate/batch')
  @ApiOperation({ summary: 'Translate multiple keys at once' })
  async translateBatch(
    @Body() body: { keys: string[]; namespace: string; language?: string; count?: number },
  ) {
    const lang = body.language || 'en';
    const translations = await this.i18nService.translateRich(
      body.keys,
      body.namespace,
      lang,
      { count: body.count }
    );
    return { namespace: body.namespace, language: lang, translations };
  }

  @Get('namespace/:namespace')
  @ApiOperation({ summary: 'Get all translations for a namespace' })
  async getNamespace(@Param('namespace') namespace: string, @Query('language') language?: string) {
    const lang = language || 'en';
    const translations = await this.i18nService.getNamespaceTranslations(namespace, lang);
    return { namespace, language: lang, translations };
  }

  @Get('all')
  @ApiOperation({ summary: 'Get all translations for a language' })
  async getAll(@Query('language') language?: string) {
    const lang = language || 'en';
    const translations = await this.i18nService.getAllTranslations(lang);
    return { language: lang, translations };
  }

  // Language management
  @Get('languages')
  @ApiOperation({ summary: 'Get all languages' })
  async getLanguages(@Query('active') active?: string) {
    const activeOnly = active !== 'false';
    const languages = await this.i18nService.getLanguages(activeOnly);
    return { languages };
  }

  @Get('languages/:code')
  @ApiOperation({ summary: 'Get a specific language' })
  async getLanguage(@Param('code') code: string) {
    const language = await this.i18nService.getLanguage(code);
    if (!language) {
      return { language: null };
    }
    return { language };
  }

  @Post('languages')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Create a new language' })
  async createLanguage(@Body() data: Partial<LanguageEntity>) {
    const language = await this.i18nService.createLanguage(data);
    return { language };
  }

  @Put('languages/:code')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @ApiOperation({ summary: 'Update a language' })
  async updateLanguage(@Param('code') code: string, @Body() data: Partial<LanguageEntity>) {
    const language = await this.i18nService.updateLanguage(code, data);
    return { language };
  }

  @Delete('languages/:code')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a language' })
  async deleteLanguage(@Param('code') code: string) {
    await this.i18nService.deleteLanguage(code);
  }

  // Locale preferences
  @Get('locale-preference')
  @ApiOperation({ summary: 'Get locale preference for organization/user' })
  async getLocalePreference(
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
    @Query('userId') userId?: string,
  ) {
    const pref = await this.i18nService.getLocalePreference(
      this.scopedOrganizationId(user, organizationId),
      userId ? this.scopedUserId(user, userId) : this.scopedUserId(user),
    );
    return { preference: pref };
  }

  @Post('locale-preference')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_editor')
  @ApiOperation({ summary: 'Set locale preference' })
  async setLocalePreference(
    @CurrentUser() user: User,
    @Body() body: {
      organizationId: string;
      languageCode: string;
      userId?: string | null;
      formattingPreferences?: LocalePreferenceEntity['formatting_preferences'];
    },
  ) {
    const canManageUsers = ['owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin'].includes(user.role);
    const preferenceUserId = body.userId
      ? this.scopedUserId(user, body.userId)
      : canManageUsers
        ? undefined
        : user.id;
    const pref = await this.i18nService.setLocalePreference(
      this.scopedOrganizationId(user, body.organizationId),
      body.languageCode,
      preferenceUserId,
      body.formattingPreferences,
    );
    return { preference: pref };
  }

  @Get('effective-language')
  @ApiOperation({ summary: 'Get effective language for organization/user' })
  async getEffectiveLanguage(
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
    @Query('userId') userId?: string,
  ) {
    const language = await this.i18nService.getEffectiveLanguage(
      this.scopedOrganizationId(user, organizationId),
      userId ? this.scopedUserId(user, userId) : this.scopedUserId(user),
    );
    return { language };
  }

  // Import/Export
  @Get('export/:languageCode')
  @ApiOperation({ summary: 'Export translations for a language' })
  async exportLanguage(@Param('languageCode') languageCode: string) {
    const exports = await this.i18nService.exportLanguage(languageCode);
    return { language: languageCode, exports };
  }

  @Get('export')
  @ApiOperation({ summary: 'Export all translations' })
  async exportAll() {
    const exports = await this.i18nService.exportAllLanguages();
    return { exports };
  }

  @Post('import')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_editor', 'translator')
  @ApiOperation({ summary: 'Import translations' })
  async importTranslations(
    @Body() body: {
      languageCode: string;
      namespace: string;
      translations: Record<string, { value: string; context?: string; is_plural?: boolean; plural_forms?: Record<string, string> }>;
      source?: 'machine' | 'human' | 'imported';
      overwrite?: boolean;
    },
  ) {
    const result = await this.i18nService.importTranslations(
      body.languageCode,
      body.namespace,
      body.translations,
      { source: body.source, overwrite: body.overwrite },
    );
    return { result };
  }

  @Get('export/json/:languageCode')
  @ApiOperation({ summary: 'Export translations as JSON' })
  async exportJSON(@Param('languageCode') languageCode: string) {
    const json = await this.i18nService.exportToJSON(languageCode);
    return { language: languageCode, json: JSON.parse(json) };
  }

  @Get('export/csv/:languageCode')
  @ApiOperation({ summary: 'Export translations as CSV' })
  async exportCSV(@Param('languageCode') languageCode: string) {
    const csv = await this.i18nService.exportToCSV(languageCode);
    return { language: languageCode, csv };
  }

  @Post('import/csv')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin', 'localization_editor', 'translator')
  @ApiOperation({ summary: 'Import translations from CSV' })
  async importCSV(
    @Body() body: { languageCode: string; namespace: string; csvContent: string },
  ) {
    const result = await this.i18nService.importFromCSV(
      body.languageCode,
      body.namespace,
      body.csvContent,
    );
    return { result };
  }

  // Cache management
  @Post('cache/invalidate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Invalidate i18n cache' })
  async invalidateCache() {
    await this.i18nService.invalidateCache();
    return { success: true };
  }

  @Post('cache/refresh')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'localization_admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh i18n cache' })
  async refreshCache() {
    await this.i18nService.refreshCache();
    return { success: true };
  }

  // Formatting
  @Post('format/date')
  @ApiOperation({ summary: 'Format date according to locale' })
  async formatDate(
    @CurrentUser() user: User,
    @Body() body: { date: string; organizationId: string; userId?: string },
  ) {
    const date = new Date(body.date);
    const orgId = this.scopedOrganizationId(user, body.organizationId);
    const formatted = await this.i18nService.formatDate(date, orgId, body.userId ? this.scopedUserId(user, body.userId) : user.id);
    return { formatted };
  }

  @Post('format/number')
  @ApiOperation({ summary: 'Format number according to locale' })
  async formatNumber(
    @CurrentUser() user: User,
    @Body() body: { value: number; organizationId: string; userId?: string; decimalPlaces?: number },
  ) {
    const formatted = await this.i18nService.formatNumber(
      body.value,
      this.scopedOrganizationId(user, body.organizationId),
      body.userId ? this.scopedUserId(user, body.userId) : user.id,
      { decimalPlaces: body.decimalPlaces },
    );
    return { formatted };
  }

  @Post('format/currency')
  @ApiOperation({ summary: 'Format currency according to locale' })
  async formatCurrency(
    @CurrentUser() user: User,
    @Body() body: { value: number; organizationId: string; userId?: string },
  ) {
    const formatted = await this.i18nService.formatCurrency(
      body.value,
      this.scopedOrganizationId(user, body.organizationId),
      body.userId ? this.scopedUserId(user, body.userId) : user.id,
    );
    return { formatted };
  }
}
