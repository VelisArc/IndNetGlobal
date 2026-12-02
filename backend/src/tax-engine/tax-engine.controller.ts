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
import { TaxEngineService } from './tax-engine.service';
import {
  CreateTaxDocumentDto,
  CreateTaxExemptionDto,
  CreateTaxRateDto,
} from './dto';

@ApiTags('tax-engine')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/tax')
export class TaxEngineController {
  constructor(private readonly tax: TaxEngineService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Tax determination dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.tax.getDashboard(user.organization_id);
  }

  @Get('rates')
  @Roles('admin', 'owner', 'member', 'viewer')
  listRates(@CurrentUser() user: any, @Query('jurisdiction') jurisdiction?: string) {
    return this.tax.listRates(user.organization_id, { jurisdiction });
  }

  @Post('rates')
  @Roles('admin', 'owner')
  createRate(@CurrentUser() user: any, @Body() dto: CreateTaxRateDto) {
    return this.tax.createRate(user.sub, user.organization_id, dto);
  }

  @Post('rates/:id/retire')
  @Roles('admin', 'owner')
  retireRate(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tax.retireRate(user.sub, user.organization_id, id);
  }

  @Get('exemptions')
  @Roles('admin', 'owner', 'member', 'viewer')
  listExemptions(@CurrentUser() user: any, @Query('customerRef') customerRef?: string) {
    return this.tax.listExemptions(user.organization_id, customerRef);
  }

  @Post('exemptions')
  @Roles('admin', 'owner')
  createExemption(@CurrentUser() user: any, @Body() dto: CreateTaxExemptionDto) {
    return this.tax.createExemption(user.sub, user.organization_id, dto);
  }

  @Get('documents')
  @Roles('admin', 'owner', 'member', 'viewer')
  listDocuments(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.tax.listDocuments(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('documents')
  @Roles('admin', 'owner', 'member')
  createDocument(@CurrentUser() user: any, @Body() dto: CreateTaxDocumentDto) {
    return this.tax.createDocument(user.sub, user.organization_id, dto);
  }

  @Get('documents/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getDocument(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.tax.getDocument(user.organization_id, id);
  }

  @Post('documents/:id/finalize')
  @Roles('admin', 'owner', 'member')
  finalizeDocument(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tax.finalizeDocument(user.sub, user.organization_id, id);
  }

  @Post('documents/:id/recompute')
  @Roles('admin', 'owner', 'member')
  recomputeDocument(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tax.recomputeDocument(user.sub, user.organization_id, id);
  }

  @Post('documents/:id/void')
  @Roles('admin', 'owner')
  voidDocument(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.tax.voidDocument(user.sub, user.organization_id, id, body?.reason);
  }

  @Get('documents/:id/export')
  @Roles('admin', 'owner', 'member', 'viewer')
  exportDocument(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.tax.exportDocumentCsv(user.organization_id, id);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('documentId') documentId?: string) {
    return this.tax.listEvents(user.organization_id, documentId);
  }
}