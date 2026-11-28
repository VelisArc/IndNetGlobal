import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { LocalizationService } from '../services/localization.service';
import {
  LocaleStatus,
  ContentType,
  TranslationStatus,
  TranslationSource,
  PluralCategory,
  ProjectStatus,
  FileFormat,
} from '../entities/localization.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../auth/guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Localization')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/localization')
export class LocalizationController {
  constructor(private readonly localizationService: LocalizationService) {}

  // ============================================================
  // Locale Management
  // ============================================================

  @Post('locales')
  @Roles('owner', 'admin', 'localization_admin')
  @ApiOperation({ summary: 'Create locale' })
  async createLocale(
    @Body() dto: {
      code: string;
      name: string;
      nativeName?: string;
      parentCode?: string;
      description?: string;
      isDefault?: boolean;
      isRtl?: boolean;
      dateFormat?: any;
      numberFormat?: any;
      currencyFormat?: any;
      pluralRules?: any;
      calendar?: any;
      units?: any;
      addressFormat?: string[];
      nameFormat?: any;
      phoneFormat?: any;
      metadata?: Record<string, any>;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.createLocale(dto, user.id, req.organizationId);
  }

  @Get('locales')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_viewer')
  @ApiOperation({ summary: 'List locales' })
  @ApiQuery({ name: 'status', required: false, enum: LocaleStatus })
  async listLocales(
    @Query('status') status: LocaleStatus | undefined = undefined,
    @Req() req: any,
  ) {
    return this.localizationService.listLocales(req.organizationId, status);
  }

  @Get('locales/:id')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_viewer')
  @ApiOperation({ summary: 'Get locale details' })
  async getLocale(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.localizationService.getLocale(req.organizationId, id);
  }

  @Get('locales/code/:code')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_viewer')
  @ApiOperation({ summary: 'Get locale by code' })
  async getLocaleByCode(
    @Param('code') code: string,
    @Req() req: any,
  ) {
    return this.localizationService.getLocaleByCode(req.organizationId, code);
  }

  @Put('locales/:id')
  @Roles('owner', 'admin', 'localization_admin')
  @ApiOperation({ summary: 'Update locale' })
  async updateLocale(
    @Param('id') id: string,
    @Body() dto: any,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.updateLocale(req.organizationId, id, dto, user.id);
  }

  @Delete('locales/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete locale' })
  async deleteLocale(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.deleteLocale(req.organizationId, id, user.id);
  }

  // ============================================================
  // Translation Key Management
  // ============================================================

  @Post('keys')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager')
  @ApiOperation({ summary: 'Create translation key' })
  async createTranslationKey(
    @Body() dto: {
      key: string;
      namespace?: string;
      context?: string;
      contentType?: ContentType;
      description?: string;
      sourceText?: Record<string, string>;
      placeholders?: any[];
      constraints?: any;
      contextInfo?: any;
      isTranslatable?: boolean;
      isPlural?: boolean;
      pluralForms?: Record<PluralCategory, string>;
      priority?: number;
      tags?: string[];
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.createTranslationKey(dto, user.id, req.organizationId);
  }

  @Get('keys')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'List translation keys' })
  @ApiQuery({ name: 'localeId', required: false })
  @ApiQuery({ name: 'namespace', required: false })
  @ApiQuery({ name: 'context', required: false })
  @ApiQuery({ name: 'contentType', required: false, enum: ContentType })
  @ApiQuery({ name: 'status', required: false, enum: TranslationStatus })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'projectId', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTranslationKeys(
    @Query('projectId') projectId: string | undefined = undefined,
    @Query('localeId') localeId: string | undefined = undefined,
    @Query('namespace') namespace: string | undefined = undefined,
    @Query('context') context: string | undefined = undefined,
    @Query('contentType') contentType: ContentType | undefined = undefined,
    @Query('status') status: TranslationStatus | undefined = undefined,
    @Query('search') search: string | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Req() req: any,
  ) {
    return this.localizationService.listTranslationKeys(
      {
        organizationId: req.organizationId,
        projectId,
        localeId,
        namespace,
        context,
        contentType,
        status,
        search,
      },
      Number(page),
      Number(limit),
    );
  }

  @Get('keys/:id')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'Get translation key details' })
  async getTranslationKey(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.localizationService.getTranslationKey(req.organizationId, id);
  }

  @Post('keys/bulk')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager')
  @ApiOperation({ summary: 'Bulk create translation keys' })
  async bulkCreateTranslationKeys(
    @Body() dto: {
      keys: Array<{
        key: string;
        namespace?: string;
        context?: string;
        contentType?: ContentType;
        description?: string;
        sourceText?: Record<string, string>;
      }>;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.bulkCreateTranslationKeys(dto.keys, user.id, req.organizationId);
  }

  // ============================================================
  // Translation Management
  // ============================================================

  @Post('translations')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_translator')
  @ApiOperation({ summary: 'Create translation' })
  async createTranslation(
    @Body() dto: {
      translationKeyId: string;
      localeId: string;
      text: string;
      pluralForms?: Record<PluralCategory, string>;
      status?: TranslationStatus;
      source?: TranslationSource;
      contextData?: Record<string, any>;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.createTranslation(dto, user.id, req.organizationId);
  }

  @Get('translations')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'List translations' })
  @ApiQuery({ name: 'localeId', required: false })
  @ApiQuery({ name: 'projectId', required: false })
  @ApiQuery({ name: 'namespace', required: false })
  @ApiQuery({ name: 'context', required: false })
  @ApiQuery({ name: 'contentType', required: false, enum: ContentType })
  @ApiQuery({ name: 'status', required: false, enum: TranslationStatus })
  @ApiQuery({ name: 'translatorId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTranslations(
    @Query('projectId') projectId: string | undefined = undefined,
    @Query('localeId') localeId: string | undefined = undefined,
    @Query('namespace') namespace: string | undefined = undefined,
    @Query('context') context: string | undefined = undefined,
    @Query('contentType') contentType: ContentType | undefined = undefined,
    @Query('status') status: TranslationStatus | undefined = undefined,
    @Query('translatorId') translatorId: string | undefined = undefined,
    @Query('search') search: string | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Req() req: any,
  ) {
    return this.localizationService.listTranslations(
      {
        organizationId: req.organizationId,
        projectId,
        localeId,
        namespace,
        context,
        contentType,
        status,
        translatorId,
        search,
      },
      Number(page),
      Number(limit),
    );
  }

  @Get('translations/key/:keyId/locale/:localeId')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'Get translation by key and locale' })
  async getTranslationByKeyAndLocale(
    @Param('keyId') keyId: string,
    @Param('localeId') localeId: string,
    @Req() req: any,
  ) {
    return this.localizationService.getTranslationByKeyAndLocale(req.organizationId, keyId, localeId);
  }

  @Get('translations/:id')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'Get translation details' })
  async getTranslation(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.localizationService.getTranslation(req.organizationId, id);
  }

  @Put('translations/:id')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_translator')
  @ApiOperation({ summary: 'Update translation' })
  async updateTranslation(
    @Param('id') id: string,
    @Body() dto: {
      text?: string;
      pluralForms?: Record<PluralCategory, string>;
      status?: TranslationStatus;
      contextData?: Record<string, any>;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.updateTranslation(req.organizationId, id, dto, user.id);
  }

  @Post('translations/:id/approve')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_reviewer')
  @ApiOperation({ summary: 'Approve translation' })
  async approveTranslation(
    @Param('id') id: string,
    @Body() dto: { comments?: string },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.approveTranslation(req.organizationId, id, user.id, dto.comments);
  }

  @Post('translations/:id/reject')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_reviewer')
  @ApiOperation({ summary: 'Reject translation' })
  async rejectTranslation(
    @Param('id') id: string,
    @Body() dto: { comments: string },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.rejectTranslation(req.organizationId, id, user.id, dto.comments);
  }

  // ============================================================
  // Translation Memory
  // ============================================================

  @Get('memory')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'Search translation memory' })
  @ApiQuery({ name: 'sourceLocaleId', required: true })
  @ApiQuery({ name: 'targetLocaleId', required: true })
  @ApiQuery({ name: 'sourceText', required: true })
  @ApiQuery({ name: 'threshold', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async searchTranslationMemory(
    @Query('sourceLocaleId') sourceLocaleId: string,
    @Query('targetLocaleId') targetLocaleId: string,
    @Query('sourceText') sourceText: string,
    @Query('threshold') threshold = 70,
    @Query('limit') limit = 10,
    @Req() req: any,
  ) {
    return this.localizationService.searchTranslationMemory(
      req.organizationId,
      sourceLocaleId,
      targetLocaleId,
      sourceText,
      Number(threshold),
      Number(limit),
    );
  }

  @Get('memory/entries')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_viewer')
  @ApiOperation({ summary: 'List translation memory entries' })
  @ApiQuery({ name: 'sourceLocaleId', required: false })
  @ApiQuery({ name: 'targetLocaleId', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getTranslationMemoryEntries(
    @Query('sourceLocaleId') sourceLocaleId: string | undefined = undefined,
    @Query('targetLocaleId') targetLocaleId: string | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Req() req: any,
  ) {
    return this.localizationService.getTranslationMemoryEntries(
      req.organizationId,
      sourceLocaleId,
      targetLocaleId,
      Number(page),
      Number(limit),
    );
  }

  // ============================================================
  // Glossary Management
  // ============================================================

  @Post('glossaries')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager')
  @ApiOperation({ summary: 'Create glossary' })
  async createGlossary(
    @Body() dto: {
      name: string;
      description?: string;
      sourceLocaleId: string;
      targetLocaleIds?: string[];
      isCaseSensitive?: boolean;
      isTranslatable?: boolean;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.createGlossary(dto, user.id, req.organizationId);
  }

  @Post('glossaries/:id/entries')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager')
  @ApiOperation({ summary: 'Add glossary entry' })
  async addGlossaryEntry(
    @Param('id') id: string,
    @Body() dto: {
      sourceTerm: string;
      sourceDefinition?: string;
      translations: Record<string, { term: string; definition?: string; notes?: string; status: TranslationStatus }>;
      metadata?: any;
    },
    @Req() req: any,
  ) {
    return this.localizationService.addGlossaryEntry(id, dto, req.organizationId);
  }

  @Get('glossaries/:id/entries')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_translator', 'localization_viewer')
  @ApiOperation({ summary: 'Get glossary entries' })
  @ApiQuery({ name: 'targetLocaleId', required: false })
  async getGlossaryEntries(
    @Param('id') id: string,
    @Query('targetLocaleId') targetLocaleId: string | undefined = undefined,
    @Req() req: any,
  ) {
    return this.localizationService.getGlossaryEntries(req.organizationId, id, targetLocaleId);
  }

  // ============================================================
  // Translation Projects
  // ============================================================

  @Post('projects')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager')
  @ApiOperation({ summary: 'Create translation project' })
  async createTranslationProject(
    @Body() dto: {
      name: string;
      description?: string;
      sourceLocaleId: string;
      targetLocaleId: string;
      scope?: any;
      workflow?: any;
      startDate?: string;
      dueDate?: string;
      projectManagerId?: string;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.createTranslationProject(
      {
        ...dto,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
      },
      user.id,
      req.organizationId,
    );
  }

  @Get('projects')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_viewer')
  @ApiOperation({ summary: 'List translation projects' })
  @ApiQuery({ name: 'status', required: false, enum: ProjectStatus })
  async listTranslationProjects(
    @Query('status') status: ProjectStatus | undefined = undefined,
    @Req() req: any,
  ) {
    return this.localizationService.listTranslationProjects(req.organizationId, status);
  }

  @Get('dashboard')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_analyst', 'localization_viewer')
  @ApiOperation({ summary: 'Get localization workspace dashboard' })
  async getDashboard(@Req() req: any) {
    return this.localizationService.getDashboard(req.organizationId);
  }

  @Get('projects/:id')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_viewer')
  @ApiOperation({ summary: 'Get translation project details' })
  async getTranslationProject(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.localizationService.getTranslationProject(req.organizationId, id);
  }

  // ============================================================
  // Machine Translation
  // ============================================================

  @Post('machine-translation')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager')
  @ApiOperation({ summary: 'Create machine translation job' })
  async createMachineTranslationJob(
    @Body() dto: {
      projectId: string;
      sourceLocaleId: string;
      targetLocaleId: string;
      engine: string;
      engineConfig?: Record<string, any>;
      scope?: any;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.createMachineTranslationJob(dto, user.id, req.organizationId);
  }

  @Get('machine-translation/:id')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_viewer')
  @ApiOperation({ summary: 'Get machine translation job status' })
  async getMachineTranslationJob(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.localizationService.getMachineTranslationJob(req.organizationId, id);
  }

  // ============================================================
  // File Import/Export
  // ============================================================

  @Post('files/import')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager')
  @ApiOperation({ summary: 'Import localization file' })
  async importLocalizationFile(
    @Body() dto: {
      localeId: string;
      namespace: string;
      format: FileFormat;
      filePath: string;
      fileSizeBytes: number;
      content: string;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.localizationService.importLocalizationFile(dto, user.id, req.organizationId);
  }

  @Get('files/export')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_viewer')
  @ApiOperation({ summary: 'Export localization file' })
  @ApiQuery({ name: 'localeId', required: true })
  @ApiQuery({ name: 'namespace', required: true })
  @ApiQuery({ name: 'format', required: true, enum: FileFormat })
  async exportLocalizationFile(
    @Query('localeId') localeId: string,
    @Query('namespace') namespace: string,
    @Query('format') format: FileFormat,
    @Req() req: any,
  ) {
    return this.localizationService.exportLocalizationFile(req.organizationId, localeId, namespace, format);
  }

  // ============================================================
  // Quality Rules
  // ============================================================

  @Get('quality-rules')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_viewer')
  @ApiOperation({ summary: 'Get quality rules' })
  @ApiQuery({ name: 'localeId', required: false })
  async getQualityRules(
    @Query('localeId') localeId: string | undefined = undefined,
    @Req() req: any,
  ) {
    return this.localizationService.getQualityRules(req.organizationId, localeId);
  }

  // ============================================================
  // Analytics
  // ============================================================

  @Post('analytics/compute/:date')
  @Roles('owner', 'admin', 'localization_admin', 'localization_analyst')
  @ApiOperation({ summary: 'Compute daily analytics' })
  async computeDailyAnalytics(
    @Param('date') date: string,
    @Req() req: any,
  ) {
    return this.localizationService.computeDailyAnalytics(req.organizationId, new Date(date));
  }

  @Get('analytics')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_analyst')
  @ApiOperation({ summary: 'Get localization analytics' })
  @ApiQuery({ name: 'dateFrom', required: true })
  @ApiQuery({ name: 'dateTo', required: true })
  @ApiQuery({ name: 'localeId', required: false })
  async getAnalytics(
    @Query('dateFrom') dateFrom: string,
    @Query('dateTo') dateTo: string,
    @Query('localeId') localeId: string | undefined = undefined,
    @Req() req: any,
  ) {
    return this.localizationService.getAnalytics(req.organizationId, new Date(dateFrom), new Date(dateTo), localeId);
  }

  @Get('locales/:id/coverage')
  @Roles('owner', 'admin', 'localization_admin', 'localization_manager', 'localization_viewer')
  @ApiOperation({ summary: 'Get translation coverage for locale' })
  async getTranslationCoverage(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.localizationService.getTranslationCoverage(req.organizationId, id);
  }
}
