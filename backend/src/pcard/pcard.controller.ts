import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { PcardService } from './pcard.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/pcard')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PcardController {
  constructor(private readonly svc: PcardService) {}

  // ---------- Programs ----------

  @Post('programs')
  @Roles(...WRITE_ROLES)
  createProgram(@Req() req: any, @Body() body: any) {
    return this.svc.createProgram(req.user.organization_id, req.user.id, body);
  }

  @Get('programs')
  @Roles(...READ_ROLES)
  listPrograms(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listPrograms(req.user.organization_id, {
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('programs/:id')
  @Roles(...READ_ROLES)
  getProgram(@Req() req: any, @Param('id') id: string) {
    return this.svc.getProgramById(req.user.organization_id, id);
  }

  @Patch('programs/:id')
  @Roles(...WRITE_ROLES)
  updateProgram(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.updateProgram(req.user.organization_id, req.user.id, id, body);
  }

  // ---------- Cards ----------

  @Post('cards')
  @Roles(...WRITE_ROLES)
  createCard(@Req() req: any, @Body() body: any) {
    return this.svc.createCard(req.user.organization_id, req.user.id, body);
  }

  @Get('cards')
  @Roles(...READ_ROLES)
  listCards(
    @Req() req: any,
    @Query('program_id') program_id?: string,
    @Query('status') status?: string,
    @Query('holder_user_id') holder_user_id?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listCards(req.user.organization_id, {
      program_id,
      status,
      holder_user_id,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('cards/:id')
  @Roles(...READ_ROLES)
  getCard(@Req() req: any, @Param('id') id: string) {
    return this.svc.getCardById(req.user.organization_id, id);
  }

  @Patch('cards/:id')
  @Roles(...WRITE_ROLES)
  updateCard(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.updateCard(req.user.organization_id, req.user.id, id, body);
  }

  @Post('cards/:id/status')
  @Roles(...WRITE_ROLES)
  setCardStatus(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.setCardStatus(req.user.organization_id, req.user.id, id, body.status);
  }

  // ---------- Policy rules ----------

  @Get('rules')
  @Roles(...READ_ROLES)
  listRules(
    @Req() req: any,
    @Query('program_id') program_id?: string,
    @Query('active_only') active_only?: string,
  ) {
    return this.svc.listRules(req.user.organization_id, {
      program_id,
      active_only: active_only === 'true',
    });
  }

  @Post('rules')
  @Roles(...WRITE_ROLES)
  createRule(@Req() req: any, @Body() body: any) {
    return this.svc.createRule(req.user.organization_id, req.user.id, body);
  }

  @Patch('rules/:id')
  @Roles(...WRITE_ROLES)
  updateRule(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.updateRule(req.user.organization_id, req.user.id, id, body);
  }

  // ---------- Transactions ----------

  @Post('transactions/import')
  @Roles(...WRITE_ROLES)
  importTransactions(@Req() req: any, @Body() body: any) {
    return this.svc.importTransactions(req.user.organization_id, req.user.id, body);
  }

  @Get('transactions')
  @Roles(...READ_ROLES)
  listTransactions(
    @Req() req: any,
    @Query('card_id') card_id?: string,
    @Query('program_id') program_id?: string,
    @Query('status') status?: string,
    @Query('merchant_mcc') merchant_mcc?: string,
    @Query('matched') matched?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listTransactions(req.user.organization_id, {
      card_id,
      program_id,
      status,
      merchant_mcc,
      matched: matched === undefined ? undefined : matched === 'true',
      from,
      to,
      q,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('transactions/:id')
  @Roles(...READ_ROLES)
  getTransaction(@Req() req: any, @Param('id') id: string) {
    return this.svc.getTransactionById(req.user.organization_id, id);
  }

  @Post('transactions/:id/match')
  @Roles(...WRITE_ROLES)
  matchTransaction(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.matchTransaction(req.user.organization_id, req.user.id, id, body);
  }

  @Post('transactions/:id/dispute')
  @Roles(...WRITE_ROLES)
  disputeTransaction(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.disputeTransaction(
      req.user.organization_id,
      req.user.id,
      id,
      body?.reason,
    );
  }

  // ---------- Statements & reconciliation ----------

  @Get('statements')
  @Roles(...READ_ROLES)
  listStatements(
    @Req() req: any,
    @Query('card_id') card_id?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listStatements(req.user.organization_id, {
      card_id,
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Post('statements')
  @Roles(...WRITE_ROLES)
  generateStatement(@Req() req: any, @Body() body: any) {
    return this.svc.generateStatement(
      req.user.organization_id,
      req.user.id,
      body.card_id,
      { period_start: body.period_start, period_end: body.period_end },
    );
  }

  @Get('statements/:id')
  @Roles(...READ_ROLES)
  getStatement(@Req() req: any, @Param('id') id: string) {
    return this.svc.getStatementById(req.user.organization_id, id);
  }

  @Post('statements/:id/close')
  @Roles(...WRITE_ROLES)
  closeStatement(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.closeStatement(req.user.organization_id, req.user.id, id, body || {});
  }

  @Post('statements/:id/reconcile')
  @Roles(...WRITE_ROLES)
  reconcileStatement(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.reconcileStatement(
      req.user.organization_id,
      req.user.id,
      id,
      body?.notes,
    );
  }

  @Get('statements/:id/reconciliation')
  @Roles(...READ_ROLES)
  getReconciliation(@Req() req: any, @Param('id') id: string) {
    return this.svc.getReconciliation(req.user.organization_id, id);
  }

  // ---------- Violations ----------

  @Get('violations')
  @Roles(...READ_ROLES)
  listViolations(
    @Req() req: any,
    @Query('status') status?: any,
    @Query('severity') severity?: string,
    @Query('rule_type') rule_type?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listViolations(req.user.organization_id, {
      status,
      severity,
      rule_type,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Post('violations/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolveViolation(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.resolveViolation(req.user.organization_id, req.user.id, id, body);
  }

  // ---------- Analytics ----------

  @Get('analytics/overview')
  @Roles(...READ_ROLES)
  overview(@Req() req: any) {
    return this.svc.overview(req.user.organization_id);
  }

  @Get('analytics/categories')
  @Roles(...READ_ROLES)
  spendByCategory(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.svc.spendByCategory(req.user.organization_id, from, to);
  }

  @Get('analytics/merchants')
  @Roles(...READ_ROLES)
  topMerchants(@Req() req: any, @Query('limit') limit?: string) {
    return this.svc.topMerchants(
      req.user.organization_id,
      limit ? Number(limit) : 10,
    );
  }

  @Get('analytics/limit-utilization')
  @Roles(...READ_ROLES)
  limitUtilization(@Req() req: any) {
    return this.svc.limitUtilization(req.user.organization_id);
  }
}
