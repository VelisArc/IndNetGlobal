import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { IPPortfolioService } from './ip-portfolio.service';
import {
  BulkIPAssetDto,
  CreateIPAgreementDto,
  CreateIPAssetDto,
  CreateIPDocumentDto,
  CreateMaintenanceFeeDto,
  IPAssetStatusDto,
  PayMaintenanceFeeDto,
  RoyaltyCalculationDto,
  TermCalculationDto,
  UpdateIPAssetDto,
} from './dto';

@ApiTags('ip-portfolio')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/ip-portfolio')
export class IPPortfolioController {
  constructor(private readonly portfolio: IPPortfolioService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'IP portfolio dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.portfolio.getDashboard(user.organization_id);
  }

  @Get('assets')
  @Roles('admin', 'owner', 'member', 'viewer')
  listAssets(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('country') country?: string,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.portfolio.listAssets(user.organization_id, {
      status,
      type,
      country,
      search,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('assets')
  @Roles('admin', 'owner', 'member')
  createAsset(@CurrentUser() user: any, @Body() dto: CreateIPAssetDto) {
    return this.portfolio.createAsset(user.sub, user.organization_id, dto);
  }

  @Post('assets/bulk')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Register a batch of IP assets atomically' })
  bulkCreate(@CurrentUser() user: any, @Body() dto: BulkIPAssetDto) {
    return this.portfolio.bulkCreate(user.sub, user.organization_id, dto);
  }

  @Get('assets/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getAsset(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.portfolio.getAsset(user.organization_id, id);
  }

  @Patch('assets/:id')
  @Roles('admin', 'owner', 'member')
  updateAsset(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateIPAssetDto,
  ) {
    return this.portfolio.updateAsset(user.sub, user.organization_id, id, dto);
  }

  @Post('assets/:id/status')
  @Roles('admin', 'owner', 'member')
  setAssetStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: IPAssetStatusDto,
  ) {
    return this.portfolio.setAssetStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
      dto.notes,
    );
  }

  @Post('assets/:id/term')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Compute patent expiry or trademark renewal dates' })
  calculateTerm(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TermCalculationDto,
  ) {
    return this.portfolio.calculateTerm(user.organization_id, id, dto);
  }

  @Get('expiring')
  @Roles('admin', 'owner', 'member', 'viewer')
  expiring(@CurrentUser() user: any, @Query('noticeDays') noticeDays = '90') {
    return this.portfolio.listExpiring(
      user.organization_id,
      parseInt(noticeDays, 10),
    );
  }

  @Get('fees')
  @Roles('admin', 'owner', 'member', 'viewer')
  listFees(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('assetId') assetId?: string,
    @Query('dueBefore') dueBefore?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.portfolio.listFees(user.organization_id, {
      status,
      assetId,
      dueBefore,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('fees')
  @Roles('admin', 'owner', 'member')
  createFee(@CurrentUser() user: any, @Body() dto: CreateMaintenanceFeeDto) {
    return this.portfolio.createFee(user.sub, user.organization_id, dto);
  }

  @Post('fees/refresh')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Recompute maintenance fee status from due dates' })
  refreshFees(@CurrentUser() user: any) {
    return this.portfolio.refreshFeeStatuses(user.organization_id);
  }

  @Post('fees/:id/pay')
  @Roles('admin', 'owner', 'member')
  payFee(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PayMaintenanceFeeDto,
  ) {
    return this.portfolio.payFee(user.sub, user.organization_id, id, dto);
  }

  @Get('documents')
  @Roles('admin', 'owner', 'member', 'viewer')
  listDocuments(
    @CurrentUser() user: any,
    @Query('assetId') assetId?: string,
    @Query('type') type?: string,
  ) {
    return this.portfolio.listDocuments(user.organization_id, { assetId, type });
  }

  @Post('documents')
  @Roles('admin', 'owner', 'member')
  createDocument(@CurrentUser() user: any, @Body() dto: CreateIPDocumentDto) {
    return this.portfolio.createDocument(user.sub, user.organization_id, dto);
  }

  @Get('agreements')
  @Roles('admin', 'owner', 'member', 'viewer')
  listAgreements(
    @CurrentUser() user: any,
    @Query('assetId') assetId?: string,
    @Query('status') status?: string,
    @Query('counterparty') counterparty?: string,
  ) {
    return this.portfolio.listAgreements(user.organization_id, {
      assetId,
      status,
      counterparty,
    });
  }

  @Get('agreements/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getAgreement(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.portfolio.getAgreement(user.organization_id, id);
  }

  @Post('agreements')
  @Roles('admin', 'owner', 'member')
  createAgreement(@CurrentUser() user: any, @Body() dto: CreateIPAgreementDto) {
    return this.portfolio.createAgreement(user.sub, user.organization_id, dto);
  }

  @Post('agreements/:id/terminate')
  @Roles('admin', 'owner', 'member')
  terminateAgreement(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('reason') reason?: string,
  ) {
    return this.portfolio.terminateAgreement(
      user.sub,
      user.organization_id,
      id,
      reason,
    );
  }

  @Post('agreements/:id/royalty')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Calculate a royalty obligation for an agreement' })
  calculateRoyalty(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RoyaltyCalculationDto,
  ) {
    return this.portfolio.calculateRoyaltyFor(user.organization_id, id, dto);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(
    @CurrentUser() user: any,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.portfolio.listEvents(user.organization_id, {
      entityType,
      entityId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  // ============================================================================
  // ADVANCED PORTFOLIO ENDPOINTS
  // ============================================================================

  @Get('export')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Export portfolio data as CSV or JSON' })
  exportPortfolio(
    @CurrentUser() user: any,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('format') format?: 'csv' | 'json',
  ) {
    return this.portfolio.exportPortfolio(user.organization_id, { type, status, format: format as any });
  }

  @Get('royalty-forecast')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Calculate royalty forecast for next N years' })
  getRoyaltyForecast(
    @CurrentUser() user: any,
    @Query('years') years = '3',
  ) {
    return this.portfolio.calculateRoyaltyForecast(user.organization_id, parseInt(years, 10));
  }

  @Get('compliance-report')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get compliance audit report' })
  getComplianceReport(@CurrentUser() user: any) {
    return this.portfolio.getComplianceReport(user.organization_id);
  }

  @Post('assets/batch-status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Batch update status of multiple IP assets' })
  batchUpdateStatus(
    @CurrentUser() user: any,
    @Body() body: { updates: Array<{ id: string; status: string; notes?: string }> },
  ) {
    return this.portfolio.batchUpdateStatus(user.sub, user.organization_id, body.updates);
  }

  @Post('share-token')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Generate shareable portfolio summary token' })
  generateShareToken(
    @CurrentUser() user: any,
    @Body('expiresInHours') expiresInHours?: number,
  ) {
    return this.portfolio.generateShareToken(
      user.organization_id,
      user.sub,
      expiresInHours || 72,
    );
  }
}
