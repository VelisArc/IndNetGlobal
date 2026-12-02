import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { FinancialManagementService } from './financial-management.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/financial-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FinancialManagementController {
  constructor(private readonly fm: FinancialManagementService) {}

  // ------------------------------------------------------------ FX Rates
  @Get('fx-rates')
  @Roles(...READ_ROLES)
  listFxRates(
    @Req() req: any,
    @Query('base_currency') baseCurrency?: string,
    @Query('target_currency') targetCurrency?: string,
    @Query('source') source?: string,
  ) {
    return this.fm.listFxRates(req.user.organization_id, {
      base_currency: baseCurrency,
      target_currency: targetCurrency,
      source,
    });
  }

  @Post('fx-rates')
  @Roles(...WRITE_ROLES)
  setFxRate(@Req() req: any, @Body() body: any) {
    return this.fm.setFxRate(req.user, body);
  }

  @Post('fx-rates/convert')
  @Roles(...READ_ROLES)
  convertCurrency(@Req() req: any, @Body() body: any) {
    return this.fm.convertCurrency(req.user.organization_id, body);
  }

  // ------------------------------------------------------------ Tax Rules
  @Get('tax-rules')
  @Roles(...READ_ROLES)
  listTaxRules(
    @Req() req: any,
    @Query('tax_type') taxType?: string,
    @Query('status') status?: string,
  ) {
    return this.fm.listTaxRules(req.user.organization_id, { tax_type: taxType, status });
  }

  @Post('tax-rules')
  @Roles(...WRITE_ROLES)
  createTaxRule(@Req() req: any, @Body() body: any) {
    return this.fm.createTaxRule(req.user, body);
  }

  @Post('tax-rules/calculate')
  @Roles(...READ_ROLES)
  calculateTax(@Req() req: any, @Body() body: any) {
    return this.fm.calculateTax(req.user.organization_id, body);
  }

  // ------------------------------------------------------------ Dunning Rules
  @Get('dunning-rules')
  @Roles(...READ_ROLES)
  listDunningRules(@Req() req: any) {
    return this.fm.listDunningRules(req.user.organization_id);
  }

  @Post('dunning-rules')
  @Roles(...WRITE_ROLES)
  createDunningRule(@Req() req: any, @Body() body: any) {
    return this.fm.createDunningRule(req.user, body);
  }

  @Post('dunning-rules/evaluate')
  @Roles(...READ_ROLES)
  evaluateDunning(@Req() req: any, @Body() body: any) {
    return this.fm.evaluateDunning(req.user.organization_id, body);
  }

  // ------------------------------------------------------------ Accounts
  @Get('accounts')
  @Roles(...READ_ROLES)
  listAccounts(@Req() req: any) {
    return this.fm.listAccounts(req.user.organization_id);
  }

  @Post('accounts')
  @Roles(...WRITE_ROLES)
  createAccount(@Req() req: any, @Body() body: any) {
    return this.fm.createAccount(req.user, body);
  }

  @Post('accounts/:id/convert-balance')
  @Roles(...READ_ROLES)
  convertAccountBalance(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) accountId: string,
    @Body() body: { target_currency: string; as_of_date?: string },
  ) {
    return this.fm.convertAccountBalance(req.user.organization_id, accountId, body);
  }

  // ------------------------------------------------------------ Aging
  @Get('aging-buckets')
  @Roles(...READ_ROLES)
  listAgingBuckets(
    @Req() req: any,
    @Query('aging_type') agingType?: string,
    @Query('as_of_date') asOfDate?: string,
  ) {
    return this.fm.listAgingBuckets(req.user.organization_id, {
      aging_type: agingType,
      as_of_date: asOfDate,
    });
  }

  @Post('aging-report')
  @Roles(...READ_ROLES)
  generateAgingReport(@Req() req: any, @Body() body: any) {
    return this.fm.generateAgingReport(req.user, body);
  }
}
