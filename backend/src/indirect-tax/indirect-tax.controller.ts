import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { IndirectTaxService } from './indirect-tax.service';
import {
  CreateCertificateDto,
  CreateJurisdictionDto,
  CreateRateDto,
  DetermineTaxDto,
  PrepareFilingDto,
} from './dto';

@ApiTags('indirect-tax')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/indirect-tax')
export class IndirectTaxController {
  constructor(private readonly tax: IndirectTaxService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Indirect tax dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.tax.getDashboard(user.organization_id);
  }

  @Get('jurisdictions')
  @Roles('admin', 'owner', 'member', 'viewer')
  listJurisdictions(@CurrentUser() user: any) {
    return this.tax.listJurisdictions(user.organization_id);
  }

  @Post('jurisdictions')
  @Roles('admin', 'owner', 'member')
  createJurisdiction(
    @CurrentUser() user: any,
    @Body() dto: CreateJurisdictionDto,
  ) {
    return this.tax.createJurisdiction(user.sub, user.organization_id, dto);
  }

  @Get('rates')
  @Roles('admin', 'owner', 'member', 'viewer')
  listRates(@CurrentUser() user: any, @Query('jurisdictionId') jurisdictionId?: string) {
    return this.tax.listRates(user.organization_id, jurisdictionId);
  }

  @Post('rates')
  @Roles('admin', 'owner', 'member')
  createRate(@CurrentUser() user: any, @Body() dto: CreateRateDto) {
    return this.tax.createRate(user.sub, user.organization_id, dto);
  }

  @Get('certificates')
  @Roles('admin', 'owner', 'member', 'viewer')
  listCertificates(@CurrentUser() user: any, @Query('status') status?: string) {
    return this.tax.listCertificates(user.organization_id, status);
  }

  @Post('certificates')
  @Roles('admin', 'owner', 'member')
  createCertificate(
    @CurrentUser() user: any,
    @Body() dto: CreateCertificateDto,
  ) {
    return this.tax.createCertificate(user.sub, user.organization_id, dto);
  }

  @Post('certificates/:id/revoke')
  @Roles('admin', 'owner')
  revokeCertificate(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { notes?: string },
  ) {
    return this.tax.revokeCertificate(
      user.sub,
      user.organization_id,
      id,
      body?.notes,
    );
  }

  @Post('determine')
  @Roles('admin', 'owner', 'member')
  determine(@CurrentUser() user: any, @Body() dto: DetermineTaxDto) {
    return this.tax.determine(user.sub, user.organization_id, dto);
  }

  @Get('determinations')
  @Roles('admin', 'owner', 'member', 'viewer')
  listDeterminations(
    @CurrentUser() user: any,
    @Query('jurisdictionId') jurisdictionId?: string,
    @Query('direction') direction?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.tax.listDeterminations(user.organization_id, {
      jurisdictionId,
      direction,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('preview-invoice')
  @Roles('admin', 'owner', 'member', 'viewer')
  previewInvoice(@CurrentUser() user: any, @Body() body: any) {
    return this.tax.previewInvoice(user.organization_id, body);
  }

  @Get('filings')
  @Roles('admin', 'owner', 'member', 'viewer')
  listFilings(@CurrentUser() user: any, @Query('status') status?: string) {
    return this.tax.listFilings(user.organization_id, status);
  }

  @Post('filings/prepare')
  @Roles('admin', 'owner', 'member')
  prepareFiling(@CurrentUser() user: any, @Body() dto: PrepareFilingDto) {
    return this.tax.prepareFiling(user.sub, user.organization_id, dto);
  }

  @Post('filings/:id/file')
  @Roles('admin', 'owner')
  fileFiling(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tax.fileFiling(user.sub, user.organization_id, id);
  }

  @Post('filings/:id/pay')
  @Roles('admin', 'owner')
  payFiling(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tax.payFiling(user.sub, user.organization_id, id);
  }
}