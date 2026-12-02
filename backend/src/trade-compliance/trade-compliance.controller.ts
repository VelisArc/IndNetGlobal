import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

import { TradeComplianceService } from './trade-compliance.service';
import {
  EndUseCertificate,
  ExportClassification,
  ExportLicense,
  ScreeningListRecord,
} from './entities/trade-compliance.entity';
import { LicenseStatus, ScreeningDisposition, ScreeningList } from './entities/trade-compliance.entity';
import {
  BatchScreenDto,
  ClassifyLookupDto,
  CreateLicenseDto,
  LicenseDecisionDto,
  ResolveScreeningDto,
  ScreenPartyDto,
  ScreeningQueryDto,
  UpsertCertificateDto,
  UpsertClassificationDto,
  UpsertCountryRiskDto,
  UpsertDeniedPartyDto,
  UpsertScreeningListDto,
  UpdateLicenseDto,
  VerifyCertificateDto,
} from './dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Trade Compliance & Export Control')
@Controller('api/v1/private/trade-compliance')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class TradeComplianceController {
  constructor(private readonly service: TradeComplianceService) {}

  // ===================== SUMMARY =====================

  @Get('summary')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Trade compliance exposure dashboard' })
  async summary(@CurrentUser() user: User) {
    return this.service.summary(user.organization_id);
  }

  // ===================== SCREENING LISTS =====================

  @Get('lists')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'member', 'viewer')
  @ApiResponse({ status: 200, type: [ScreeningListRecord] })
  async listLists(@CurrentUser() user: User) {
    return this.service.listScreeningLists(user.organization_id);
  }

  @Post('lists')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  @ApiOperation({ summary: 'Create or update a sanctions screening list' })
  async upsertList(@CurrentUser() user: User, @Body() body: UpsertScreeningListDto) {
    return this.service.upsertScreeningList(user.organization_id, user.id, body);
  }

  // ===================== DENIED PARTIES =====================

  @Get('denied-parties')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'member', 'viewer')
  @ApiQuery({ name: 'list_type', enum: ScreeningList, required: false })
  @ApiQuery({ name: 'search', required: false })
  async listDeniedParties(
    @CurrentUser() user: User,
    @Query() query: { list_type?: ScreeningList; search?: string; limit?: number; offset?: number },
  ) {
    return this.service.listDeniedParties(user.organization_id, query);
  }

  @Post('denied-parties')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  @ApiOperation({ summary: 'Add a denied party to a screening list' })
  async createDeniedParty(@CurrentUser() user: User, @Body() body: UpsertDeniedPartyDto) {
    return this.service.createDeniedParty(user.organization_id, user.id, body);
  }

  @Post('denied-parties/bulk')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  @ApiOperation({ summary: 'Bulk import denied parties' })
  async bulkCreate(@CurrentUser() user: User, @Body() body: { parties: UpsertDeniedPartyDto[] }) {
    return this.service.bulkCreateDeniedParties(user.organization_id, user.id, body.parties ?? []);
  }

  @Put('denied-parties/:id')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  async updateDeniedParty(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<UpsertDeniedPartyDto>,
  ) {
    return this.service.updateDeniedParty(user.organization_id, user.id, id, body);
  }

  // ===================== SCREENING =====================

  @Post('screen')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Screen a party against the denied-party population' })
  async screen(@CurrentUser() user: User, @Body() body: ScreenPartyDto) {
    return this.service.screenParty(user.organization_id, user.id, body);
  }

  @Post('screen/batch')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  @ApiOperation({ summary: 'Screen many parties in a single batch' })
  async batchScreen(@CurrentUser() user: User, @Body() body: BatchScreenDto) {
    return this.service.batchScreen(user.organization_id, user.id, body);
  }

  @Get('screenings')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'member', 'viewer')
  @ApiQuery({ name: 'disposition', enum: ScreeningDisposition, required: false })
  @ApiQuery({ name: 'list_type', enum: ScreeningList, required: false })
  async listScreenings(@CurrentUser() user: User, @Query() query: ScreeningQueryDto) {
    return this.service.listScreenings(user.organization_id, query);
  }

  @Get('screenings/export')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  @ApiOperation({ summary: 'Export screening results as CSV' })
  async exportScreenings(@CurrentUser() user: User, @Query() query: ScreeningQueryDto) {
    return this.service.exportScreeningsCsv(user.organization_id, query);
  }

  @Get('screenings/:id')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'member', 'viewer')
  async getScreening(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getScreening(user.organization_id, id);
  }

  @Put('screenings/:id/resolve')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  @ApiOperation({ summary: 'Resolve a screening result with a disposition' })
  async resolveScreening(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ResolveScreeningDto,
  ) {
    return this.service.resolveScreening(user.organization_id, user.id, id, body);
  }

  // ===================== CLASSIFICATIONS =====================

  @Get('classifications')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'member', 'viewer')
  @ApiResponse({ status: 200, type: [ExportClassification] })
  async listClassifications(@CurrentUser() user: User) {
    return this.service.listClassifications(user.organization_id);
  }

  @Post('classifications')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  async upsertClassification(
    @CurrentUser() user: User,
    @Body() body: UpsertClassificationDto,
  ) {
    return this.service.upsertClassification(user.organization_id, user.id, body);
  }

  @Post('classifications/lookup')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'procurement_manager', 'member')
  @ApiOperation({ summary: 'Determine export-control outcome for a product/destination pair' })
  async classifyLookup(@CurrentUser() user: User, @Body() body: ClassifyLookupDto) {
    return this.service.classifyLookup(user.organization_id, body);
  }

  // ===================== LICENSES =====================

  @Get('licenses')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'member', 'viewer')
  @ApiQuery({ name: 'status', enum: LicenseStatus, required: false })
  async listLicenses(
    @CurrentUser() user: User,
    @Query() query: { status?: LicenseStatus; search?: string; page?: number; limit?: number },
  ) {
    return this.service.listLicenses(user.organization_id, query);
  }

  @Post('licenses')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  @ApiResponse({ status: 201, type: ExportLicense })
  async createLicense(@CurrentUser() user: User, @Body() body: CreateLicenseDto) {
    return this.service.createLicense(user.organization_id, user.id, body);
  }

  @Get('licenses/:id')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'member', 'viewer')
  async getLicense(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getLicense(user.organization_id, id);
  }

  @Put('licenses/:id')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  async updateLicense(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateLicenseDto,
  ) {
    return this.service.updateLicense(user.organization_id, user.id, id, body);
  }

  @Put('licenses/:id/submit')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  async submitLicense(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.transitionLicense(user.organization_id, user.id, id, LicenseStatus.SUBMITTED);
  }

  @Put('licenses/:id/review')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  async reviewLicense(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.transitionLicense(
      user.organization_id,
      user.id,
      id,
      LicenseStatus.UNDER_REVIEW,
    );
  }

  @Put('licenses/:id/approve')
  @Roles('owner', 'admin', 'compliance_manager')
  @ApiOperation({ summary: 'Approve an export license (requires a valid certificate and expiry date)' })
  async approveLicense(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: LicenseDecisionDto,
  ) {
    return this.service.transitionLicense(
      user.organization_id,
      user.id,
      id,
      LicenseStatus.APPROVED,
      body,
    );
  }

  @Put('licenses/:id/deny')
  @Roles('owner', 'admin', 'compliance_manager')
  async denyLicense(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: LicenseDecisionDto,
  ) {
    return this.service.transitionLicense(
      user.organization_id,
      user.id,
      id,
      LicenseStatus.DENIED,
      body,
    );
  }

  @Put('licenses/:id/revoke')
  @Roles('owner', 'admin', 'compliance_manager')
  async revokeLicense(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: LicenseDecisionDto,
  ) {
    return this.service.transitionLicense(
      user.organization_id,
      user.id,
      id,
      LicenseStatus.REVOKED,
      body,
    );
  }

  @Post('licenses/:id/certificates/:certificateId')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  @ApiOperation({ summary: 'Attach a valid end-use certificate to a license' })
  async attachCertificate(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('certificateId', ParseUUIDPipe) certificateId: string,
  ) {
    return this.service.attachCertificate(user.organization_id, user.id, id, certificateId);
  }

  // ===================== CERTIFICATES =====================

  @Get('certificates')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'member', 'viewer')
  @ApiResponse({ status: 200, type: [EndUseCertificate] })
  async listCertificates(@CurrentUser() user: User) {
    return this.service.listCertificates(user.organization_id);
  }

  @Post('certificates')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  async createCertificate(@CurrentUser() user: User, @Body() body: UpsertCertificateDto) {
    return this.service.createCertificate(user.organization_id, user.id, body);
  }

  @Put('certificates/:id/verify')
  @Roles('owner', 'admin', 'compliance_manager')
  async verifyCertificate(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: VerifyCertificateDto,
  ) {
    return this.service.verifyCertificate(user.organization_id, user.id, id, body);
  }

  // ===================== COUNTRY RISK =====================

  @Get('countries')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'member', 'viewer')
  async listCountries(@CurrentUser() user: User) {
    return this.service.listCountryRisk(user.organization_id);
  }

  @Post('countries')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  async upsertCountry(@CurrentUser() user: User, @Body() body: UpsertCountryRiskDto) {
    return this.service.upsertCountryRisk(user.organization_id, user.id, body);
  }

  @Get('countries/:code')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager', 'member', 'viewer')
  async getCountry(@CurrentUser() user: User, @Param('code') code: string) {
    return this.service.getCountryRisk(user.organization_id, code);
  }

  // ===================== AUDIT TRAIL =====================

  @Get('audit-trail')
  @Roles('owner', 'admin', 'compliance_officer', 'compliance_manager')
  @ApiQuery({ name: 'entity_type', required: false })
  @ApiQuery({ name: 'entity_id', required: false })
  async listAuditTrail(
    @CurrentUser() user: User,
    @Query() query: { entity_type?: string; entity_id?: string; limit?: number },
  ) {
    return this.service.listAuditTrail(user.organization_id, query);
  }
}
