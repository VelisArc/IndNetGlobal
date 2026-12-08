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
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';

import { I18nLocalizationService } from './i18n-localization.service';
import {
  LocaleEntity,
  LocaleStatus,
  TranslationEntity,
  TranslationStatus,
  TranslationSource,
  TranslationKeyEntity,
  TranslationNamespaceEntity,
  TranslationProjectEntity,
  LocaleTranslationEntity,
  TranslationMemoryEntity,
  GlossaryEntity,
  GlossaryTermEntity,
} from './entities/i18n.entity';

function getOrganizationId(req: any): string {
  return req.user?.organization_id || req.user?.organizationId;
}

function getUserId(req: any): string {
  return req.user?.id || req.user?.sub;
}

@ApiTags('I18n Localization Platform')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard)
@Controller('api/v1/private/i18n-localization')
export class I18nLocalizationController {
  constructor(private readonly service: I18nLocalizationService) {}

  // ==================== LOCALE ENDPOINTS ====================

  @Post('locales')
  @ApiOperation({ summary: 'Create a new locale' })
  @ApiResponse({ status: 201, type: LocaleEntity })
  async createLocale(
    @Request() req: any,
    @Body()
    data: {
      code: string;
      name: string;
      nativeName?: string;
      fallbackCode?: string;
      formatting?: Record<string, any>;
      metadata?: Record<string, any>;
      isDefault?: boolean;
      isRtl?: boolean;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createLocale(organizationId, userId, data);
  }

  @Get('locales')
  @ApiOperation({ summary: 'List locales' })
  @ApiResponse({ status: 200, description: 'List of locales with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: LocaleStatus })
  @ApiQuery({ name: 'isDefault', required: false, type: Boolean })
  @ApiQuery({ name: 'q', required: false, type: String })
  async getLocales(@Request() req: any, @Query() query: any) {
    const organizationId = getOrganizationId(req);
    return this.service.getLocales(organizationId, query);
  }

  @Get('locales/:id')
  @ApiOperation({ summary: 'Get locale by ID' })
  @ApiResponse({ status: 200, type: LocaleEntity })
  async getLocale(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getLocale(organizationId, id);
  }

  @Put('locales/:id')
  @ApiOperation({ summary: 'Update locale' })
  @ApiResponse({ status: 200, type: LocaleEntity })
  async updateLocale(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: Partial<LocaleEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.updateLocale(organizationId, id, userId, data);
  }

  @Delete('locales/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete locale' })
  @ApiResponse({ status: 204 })
  async deleteLocale(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.deleteLocale(organizationId, id, userId);
  }

  // ==================== PROJECT ENDPOINTS ====================

  @Post('projects')
  @ApiOperation({ summary: 'Create a new translation project' })
  @ApiResponse({ status: 201, type: TranslationProjectEntity })
  async createProject(
    @Request() req: any,
    @Body()
    data: {
      name: string;
      description?: string;
      sourceLocales?: string[];
      targetLocales?: string[];
      settings?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createProject(organizationId, userId, data);
  }

  @Get('projects')
  @ApiOperation({ summary: 'List translation projects' })
  @ApiResponse({ status: 200, description: 'List of projects with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'q', required: false, type: String })
  async getProjects(@Request() req: any, @Query() query: any) {
    const organizationId = getOrganizationId(req);
    return this.service.getProjects(organizationId, query);
  }

  @Get('projects/:id')
  @ApiOperation({ summary: 'Get project by ID' })
  @ApiResponse({ status: 200, type: TranslationProjectEntity })
  async getProject(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getProject(organizationId, id);
  }

  @Get('projects/:id/stats')
  @ApiOperation({ summary: 'Get project statistics' })
  @ApiResponse({ status: 200, description: 'Project translation statistics' })
  async getProjectStats(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getProjectStats(organizationId, id);
  }

  // ==================== NAMESPACE ENDPOINTS ====================

  @Post('projects/:projectId/namespaces')
  @ApiOperation({ summary: 'Create a new namespace' })
  @ApiResponse({ status: 201, type: TranslationNamespaceEntity })
  async createNamespace(
    @Request() req: any,
    @Param('projectId') projectId: string,
    @Body()
    data: {
      name: string;
      description?: string;
      metadata?: Record<string, any>;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createNamespace(organizationId, userId, projectId, data);
  }

  @Get('projects/:projectId/namespaces')
  @ApiOperation({ summary: 'List namespaces for a project' })
  @ApiResponse({ status: 200, description: 'List of namespaces with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'q', required: false, type: String })
  async getNamespaces(@Request() req: any, @Param('projectId') projectId: string, @Query() query: any) {
    const organizationId = getOrganizationId(req);
    return this.service.getNamespaces(organizationId, projectId, query);
  }

  // ==================== TRANSLATION KEY ENDPOINTS ====================

  @Post('namespaces/:namespaceId/keys')
  @ApiOperation({ summary: 'Create a new translation key' })
  @ApiResponse({ status: 201, type: TranslationKeyEntity })
  async createKey(
    @Request() req: any,
    @Param('namespaceId') namespaceId: string,
    @Body()
    data: {
      key: string;
      description?: string;
      context?: string;
      metadata?: Record<string, any>;
      tags?: string[];
      isPlural?: boolean;
      pluralForms?: Record<string, any>;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createKey(organizationId, userId, namespaceId, data);
  }

  @Get('namespaces/:namespaceId/keys')
  @ApiOperation({ summary: 'List translation keys' })
  @ApiResponse({ status: 200, description: 'List of keys with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'isPlural', required: false, type: Boolean })
  @ApiQuery({ name: 'q', required: false, type: String })
  async getKeys(
    @Request() req: any,
    @Param('namespaceId') namespaceId: string,
    @Query() query: any,
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.getKeys(organizationId, namespaceId, query);
  }

  @Get('namespaces/:namespaceId/keys/:keyId')
  @ApiOperation({ summary: 'Get translation key by ID' })
  @ApiResponse({ status: 200, type: TranslationKeyEntity })
  async getKey(
    @Request() req: any,
    @Param('namespaceId') namespaceId: string,
    @Param('keyId') keyId: string,
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.getKey(organizationId, namespaceId, keyId);
  }

  // ==================== TRANSLATION ENDPOINTS ====================

  @Post('keys/:keyId/translations')
  @ApiOperation({ summary: 'Create a new translation' })
  @ApiResponse({ status: 201, type: TranslationEntity })
  async createTranslation(
    @Request() req: any,
    @Param('keyId') keyId: string,
    @Body() data: {
      localeId: string;
      value: string;
      status?: TranslationStatus;
      source?: TranslationSource;
      metadata?: Record<string, any>;
      context?: Record<string, any>;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createTranslation(organizationId, userId, keyId, data.localeId, data);
  }

  @Get('keys/:keyId/translations')
  @ApiOperation({ summary: 'Get translations for a key' })
  @ApiResponse({ status: 200, type: [TranslationEntity] })
  async getTranslations(@Request() req: any, @Param('keyId') keyId: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getTranslations(organizationId, keyId);
  }

  @Put('translations/:translationId')
  @ApiOperation({ summary: 'Update translation' })
  @ApiResponse({ status: 200, type: TranslationEntity })
  async updateTranslation(
    @Request() req: any,
    @Param('translationId') translationId: string,
    @Body() data: Partial<TranslationEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.updateTranslation(organizationId, translationId, userId, data);
  }

  @Post('translations/bulk')
  @ApiOperation({ summary: 'Bulk update translations' })
  @ApiResponse({ status: 200, type: [TranslationEntity] })
  async bulkUpdateTranslations(
    @Request() req: any,
    @Body() data: {
      translations: Array<{
        id: string;
        value?: string;
        status?: TranslationStatus;
        metadata?: Record<string, any>;
      }>;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.bulkUpdateTranslations(organizationId, userId, data.translations);
  }

  // ==================== TRANSLATION MEMORY ENDPOINTS ====================

  @Get('translation-memory/suggestions')
  @ApiOperation({ summary: 'Get translation memory suggestions' })
  @ApiResponse({ status: 200, type: [TranslationMemoryEntity] })
  @ApiQuery({ name: 'sourceLocale', required: true, type: String })
  @ApiQuery({ name: 'targetLocale', required: true, type: String })
  @ApiQuery({ name: 'sourceText', required: true, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getTranslationMemorySuggestions(
    @Request() req: any,
    @Query('sourceLocale') sourceLocale: string,
    @Query('targetLocale') targetLocale: string,
    @Query('sourceText') sourceText: string,
    @Query('limit') limit: number = 5,
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.getTranslationMemorySuggestions(organizationId, sourceLocale, targetLocale, sourceText, limit);
  }

  // ==================== GLOSSARY ENDPOINTS ====================

  @Post('glossaries')
  @ApiOperation({ summary: 'Create a new glossary' })
  @ApiResponse({ status: 201, type: GlossaryEntity })
  async createGlossary(
    @Request() req: any,
    @Body()
    data: {
      name: string;
      description?: string;
      locales?: string[];
      metadata?: Record<string, any>;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createGlossary(organizationId, userId, data);
  }

  @Get('glossaries')
  @ApiOperation({ summary: 'List glossaries' })
  @ApiResponse({ status: 200, description: 'List of glossaries with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'q', required: false, type: String })
  async getGlossaries(@Request() req: any, @Query() query: any) {
    const organizationId = getOrganizationId(req);
    return this.service.getGlossaries(organizationId, query);
  }

  @Post('glossaries/:glossaryId/terms')
  @ApiOperation({ summary: 'Add a term to glossary' })
  @ApiResponse({ status: 201, type: GlossaryTermEntity })
  async addGlossaryTerm(
    @Request() req: any,
    @Param('glossaryId') glossaryId: string,
    @Body()
    data: {
      sourceTerm: string;
      sourceLocale: string;
      translations: Record<string, string>;
      definition?: string;
      context?: string;
      metadata?: Record<string, any>;
      caseSensitive?: boolean;
      exactMatch?: boolean;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.addGlossaryTerm(organizationId, userId, glossaryId, data);
  }

  @Get('glossaries/:glossaryId/terms')
  @ApiOperation({ summary: 'List glossary terms' })
  @ApiResponse({ status: 200, description: 'List of terms with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sourceLocale', required: false, type: String })
  @ApiQuery({ name: 'q', required: false, type: String })
  async getGlossaryTerms(
    @Request() req: any,
    @Param('glossaryId') glossaryId: string,
    @Query() query: any,
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.getGlossaryTerms(organizationId, glossaryId, query);
  }

  // ==================== EXPORT/IMPORT ENDPOINTS ====================

  @Get('projects/:projectId/export')
  @ApiOperation({ summary: 'Export translations for a locale' })
  @ApiResponse({ status: 200, description: 'Translations in specified format' })
  @ApiQuery({ name: 'locale', required: true, type: String })
  @ApiQuery({ name: 'format', required: false, enum: ['json', 'csv', 'po', 'xliff'] })
  async exportTranslations(
    @Request() req: any,
    @Param('projectId') projectId: string,
    @Query('locale') locale: string,
    @Query('format') format: 'json' | 'csv' | 'po' | 'xliff' = 'json',
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.exportTranslations(organizationId, projectId, locale, format);
  }

  @Post('projects/:projectId/import')
  @ApiOperation({ summary: 'Import translations' })
  @ApiResponse({ status: 200, description: 'Import results' })
  async importTranslations(
    @Request() req: any,
    @Param('projectId') projectId: string,
    @Body() data: {
      locale: string;
      data: Record<string, any>;
      namespace?: string;
      overwrite?: boolean;
      status?: TranslationStatus;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.importTranslations(organizationId, userId, projectId, data.locale, data.data, {
      namespace: data.namespace,
      overwrite: data.overwrite,
      status: data.status,
    });
  }

  // ==================== TRANSLATION DELIVERY ENDPOINTS ====================

  @Get('projects/:projectId/translations')
  @ApiOperation({ summary: 'Get published translations for a locale' })
  @ApiResponse({ status: 200, description: 'Translations ready for delivery' })
  @ApiQuery({ name: 'locale', required: true, type: String })
  @ApiQuery({ name: 'namespace', required: false, type: String })
  async getTranslationsForLocale(
    @Request() req: any,
    @Param('projectId') projectId: string,
    @Query('locale') locale: string,
    @Query('namespace') namespace?: string,
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.getTranslationsForLocale(organizationId, projectId, locale, namespace);
  }
}