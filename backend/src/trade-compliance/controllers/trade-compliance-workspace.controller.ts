import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Put,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentOrganization } from '../../auth/decorators/current-organization.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import { TradeComplianceWorkspaceService } from '../services/trade-compliance-workspace.service';

@ApiTags('Trade Compliance Workspace')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/trade-compliance')
export class TradeComplianceWorkspaceController {
  constructor(private readonly workspace: TradeComplianceWorkspaceService) {}

  private requireOrganization(organizationId: string | undefined): string {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return organizationId;
  }

  @Get('dashboard/summary')
  @ApiOperation({ summary: 'Get organization scoped trade compliance metrics' })
  dashboard(@CurrentOrganization() organizationId: string) {
    return this.workspace.dashboardSummary(this.requireOrganization(organizationId));
  }

  @Get('screenings')
  listScreenings(
    @CurrentOrganization() organizationId: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
    @Query('screening_type') screeningType?: string,
    @Query('screened_entity_type') screenedEntityType?: string,
    @Query('result') result?: string,
  ) {
    return this.workspace.listScreenings(this.requireOrganization(organizationId), {
      limit, offset, screening_type: screeningType, screened_entity_type: screenedEntityType, result,
    });
  }

  @Post('screenings')
  createScreening(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: Record<string, any>,
  ) {
    return this.workspace.createScreening(this.requireOrganization(organizationId), user.id, body);
  }

  @Post('screenings/transaction')
  screenTransaction(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: { purchase_order_id?: string; shipment_id?: string },
  ) {
    return this.workspace.screenTransaction(this.requireOrganization(organizationId), user.id, body);
  }

  @Post('screenings/:id/review')
  reviewScreening(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: { matchIndex?: number; reviewStatus?: string; notes?: string },
  ) {
    return this.workspace.reviewScreening(this.requireOrganization(organizationId), user.id, id, body);
  }

  @Get('product-classifications')
  listClassifications(
    @CurrentOrganization() organizationId: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
    @Query('hs_code') hsCode?: string,
    @Query('eccn') eccn?: string,
  ) {
    return this.workspace.listClassifications(this.requireOrganization(organizationId), { limit, offset, hs_code: hsCode, eccn });
  }

  @Post('product-classifications')
  createClassification(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: Record<string, any>,
  ) {
    return this.workspace.createClassification(this.requireOrganization(organizationId), user.id, body);
  }

  @Get('export-licenses')
  listLicenses(
    @CurrentOrganization() organizationId: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
    @Query('license_type') licenseType?: string,
    @Query('status') status?: string,
    @Query('product_id') productId?: string,
  ) {
    return this.workspace.listLicenses(this.requireOrganization(organizationId), {
      limit, offset, license_type: licenseType, status, product_id: productId,
    });
  }

  @Post('export-licenses')
  createLicense(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: Record<string, any>,
  ) {
    return this.workspace.createLicense(this.requireOrganization(organizationId), user.id, body);
  }

  @Put('export-licenses/:id')
  updateLicense(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.workspace.updateLicense(this.requireOrganization(organizationId), user.id, id, body);
  }

  @Get('customs-entries')
  listCustomsEntries(
    @CurrentOrganization() organizationId: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
    @Query('entry_type') entryType?: string,
    @Query('status') status?: string,
  ) {
    return this.workspace.listCustomsEntries(this.requireOrganization(organizationId), { limit, offset, entry_type: entryType, status });
  }

  @Post('customs-entries')
  createCustomsEntry(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: Record<string, any>,
  ) {
    return this.workspace.createCustomsEntry(this.requireOrganization(organizationId), user.id, body);
  }

  @Put('customs-entries/:id')
  updateCustomsEntry(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: { status?: string },
  ) {
    return this.workspace.updateCustomsEntry(this.requireOrganization(organizationId), user.id, id, body);
  }

  @Get('rules-of-origin')
  listOriginRules(
    @CurrentOrganization() organizationId: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
    @Query('agreement') agreement?: string,
    @Query('rule_type') ruleType?: string,
  ) {
    return this.workspace.listOriginRules(this.requireOrganization(organizationId), { limit, offset, agreement, rule_type: ruleType });
  }

  @Post('rules-of-origin')
  createOriginRule(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: Record<string, any>,
  ) {
    return this.workspace.createOriginRule(this.requireOrganization(organizationId), user.id, body);
  }

  @Get('trade-agreements')
  listAgreements(
    @CurrentOrganization() organizationId: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
    @Query('partner_country') partnerCountry?: string,
    @Query('agreement_type') agreementType?: string,
  ) {
    return this.workspace.listAgreements(this.requireOrganization(organizationId), {
      limit, offset, partner_country: partnerCountry, agreement_type: agreementType,
    });
  }

  @Post('trade-agreements')
  createAgreement(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: Record<string, any>,
  ) {
    return this.workspace.createAgreement(this.requireOrganization(organizationId), user.id, body);
  }

  @Get('compliance-audits')
  listAudits(
    @CurrentOrganization() organizationId: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
    @Query('audit_type') auditType?: string,
    @Query('status') status?: string,
  ) {
    return this.workspace.listAudits(this.requireOrganization(organizationId), { limit, offset, audit_type: auditType, status });
  }

  @Post('compliance-audits')
  createAudit(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: Record<string, any>,
  ) {
    return this.workspace.createAudit(this.requireOrganization(organizationId), user.id, body);
  }

  @Put('compliance-audits/:id')
  updateAudit(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: { status?: string; finding?: string },
  ) {
    return this.workspace.updateAudit(this.requireOrganization(organizationId), user.id, id, body);
  }

  @Get('preference-claims')
  listPreferenceClaims(
    @CurrentOrganization() organizationId: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
    @Query('status') status?: string,
    @Query('trade_agreement_id') tradeAgreementId?: string,
  ) {
    return this.workspace.listPreferenceClaims(this.requireOrganization(organizationId), {
      limit, offset, status, trade_agreement_id: tradeAgreementId,
    });
  }

  @Post('preference-claims')
  createPreferenceClaim(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: Record<string, any>,
  ) {
    return this.workspace.createPreferenceClaim(this.requireOrganization(organizationId), user.id, body);
  }

  @Put('preference-claims/:id')
  updatePreferenceClaim(
    @CurrentOrganization() organizationId: string,
    @Param('id') id: string,
    @Body() body: { status?: string },
  ) {
    return this.workspace.updatePreferenceClaim(this.requireOrganization(organizationId), id, body);
  }
}
