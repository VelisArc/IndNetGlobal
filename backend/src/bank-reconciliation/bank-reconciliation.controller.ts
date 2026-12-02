import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { BankReconciliationService } from './bank-reconciliation.service';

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

@Controller('api/v1/private/bank-reconciliation')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BankReconciliationController {
  constructor(private readonly reconciliationService: BankReconciliationService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.reconciliationService.getSummary(req.user.organization_id);
  }

  @Get('statements')
  @Roles(...READ_ROLES)
  listStatements(@Req() req: any) {
    return this.reconciliationService.listStatements(req.user.organization_id);
  }

  @Post('statements')
  @Roles(...WRITE_ROLES)
  importStatement(@Req() req: any, @Body() body: any) {
    return this.reconciliationService.importStatement(req.user, body);
  }

  @Get('statements/:id')
  @Roles(...READ_ROLES)
  statementDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.reconciliationService.getStatementDetail(
      req.user.organization_id,
      id,
    );
  }

  @Post('statements/:id/reconcile')
  @Roles(...WRITE_ROLES)
  autoReconcile(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.reconciliationService.autoReconcile(req.user, id);
  }

  @Get('rules')
  @Roles(...READ_ROLES)
  listRules(@Req() req: any) {
    return this.reconciliationService.listRules(req.user.organization_id);
  }

  @Post('rules')
  @Roles(...WRITE_ROLES)
  createRule(@Req() req: any, @Body() body: any) {
    return this.reconciliationService.createRule(req.user, body);
  }

  @Post('matches')
  @Roles(...WRITE_ROLES)
  manualMatch(@Req() req: any, @Body() body: any) {
    return this.reconciliationService.manualMatch(req.user, body);
  }

  @Get('report')
  @Roles(...READ_ROLES)
  report(
    @Req() req: any,
    @Query('statement_id') statementId?: string,
  ) {
    return this.reconciliationService.getReconciliationReport(
      req.user.organization_id,
      statementId,
    );
  }
}
