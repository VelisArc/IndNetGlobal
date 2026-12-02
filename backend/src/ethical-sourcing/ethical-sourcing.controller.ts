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
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { EthicsActor, EthicalSourcingService } from './ethical-sourcing.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/ethical-sourcing')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class EthicalSourcingController {
  constructor(private readonly service: EthicalSourcingService) {}

  private actor(req: any): EthicsActor {
    return {
      id: req.user?.id,
      organization_id: req.user?.organization_id,
      role: req.user?.role,
    };
  }

  @Get('dashboard')
  @Roles(...READ_ROLES)
  dashboard(@Req() req: any) {
    return this.service.dashboard(req.user.organization_id);
  }

  // ---- Codes ---------------------------------------------------------------
  @Get('codes')
  @Roles(...READ_ROLES)
  codes(@Req() req: any) {
    return this.service.listCodes(req.user.organization_id);
  }

  @Post('codes')
  @Roles(...WRITE_ROLES)
  createCode(@Req() req: any, @Body() body: any) {
    return this.service.createCode(this.actor(req), body ?? {});
  }

  @Get('codes/:id')
  @Roles(...READ_ROLES)
  code(@Req() req: any, @Param('id') id: string) {
    return this.service.getCode(req.user.organization_id, id);
  }

  @Post('codes/:id/publish')
  @Roles(...WRITE_ROLES)
  publishCode(@Req() req: any, @Param('id') id: string) {
    return this.service.publishCode(this.actor(req), id);
  }

  @Post('codes/:id/clauses')
  @Roles(...WRITE_ROLES)
  addClause(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.service.addClause(this.actor(req), id, body ?? {});
  }

  // ---- Acknowledgements ----------------------------------------------------
  @Get('acknowledgements')
  @Roles(...READ_ROLES)
  acknowledgements(@Req() req: any, @Query('supplier_id') supplierId?: string) {
    return this.service.listAcknowledgements(req.user.organization_id, supplierId);
  }

  @Post('suppliers/:supplierId/acknowledgements')
  @Roles(...WRITE_ROLES)
  acknowledge(
    @Req() req: any,
    @Param('supplierId') supplierId: string,
    @Body() body: any,
  ) {
    return this.service.acknowledge(this.actor(req), supplierId, body ?? {});
  }

  // ---- Assessments ---------------------------------------------------------
  @Get('assessments')
  @Roles(...READ_ROLES)
  assessments(
    @Req() req: any,
    @Query('supplier_id') supplierId?: string,
    @Query('status') status?: string,
    @Query('risk_band') riskBand?: string,
  ) {
    return this.service.listAssessments(req.user.organization_id, {
      supplier_id: supplierId,
      status,
      risk_band: riskBand,
    });
  }

  @Post('assessments')
  @Roles(...WRITE_ROLES)
  createAssessment(@Req() req: any, @Body() body: any) {
    return this.service.createAssessment(this.actor(req), body ?? {});
  }

  @Get('assessments/:id')
  @Roles(...READ_ROLES)
  assessment(@Req() req: any, @Param('id') id: string) {
    return this.service.getAssessment(req.user.organization_id, id);
  }

  @Post('assessments/:id/submit')
  @Roles(...WRITE_ROLES)
  submitAssessment(@Req() req: any, @Param('id') id: string) {
    return this.service.submitAssessment(this.actor(req), id);
  }

  @Post('assessments/:id/finalize')
  @Roles(...WRITE_ROLES)
  finalizeAssessment(@Req() req: any, @Param('id') id: string) {
    return this.service.finalizeAssessment(this.actor(req), id);
  }

  // ---- Findings ------------------------------------------------------------
  @Get('findings')
  @Roles(...READ_ROLES)
  findings(
    @Req() req: any,
    @Query('supplier_id') supplierId?: string,
    @Query('status') status?: string,
    @Query('overdue') overdue?: string,
  ) {
    return this.service.listFindings(req.user.organization_id, {
      supplier_id: supplierId,
      status,
      overdueOnly: overdue === 'true' || overdue === '1',
    });
  }

  @Post('findings')
  @Roles(...WRITE_ROLES)
  raiseFinding(@Req() req: any, @Body() body: any) {
    return this.service.raiseFinding(this.actor(req), body ?? {});
  }

  @Post('findings/:id/advance')
  @Roles(...WRITE_ROLES)
  advanceFinding(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.service.advanceFinding(
      this.actor(req),
      id,
      String(body?.status ?? ''),
      body ?? {},
    );
  }

  // ---- Audits --------------------------------------------------------------
  @Get('audits')
  @Roles(...READ_ROLES)
  audits(@Req() req: any, @Query('supplier_id') supplierId?: string) {
    return this.service.listAudits(req.user.organization_id, supplierId);
  }

  @Post('audits')
  @Roles(...WRITE_ROLES)
  planAudit(@Req() req: any, @Body() body: any) {
    return this.service.planAudit(this.actor(req), body ?? {});
  }

  @Patch('audits/:id')
  @Roles(...WRITE_ROLES)
  advanceAudit(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.service.advanceAudit(
      this.actor(req),
      id,
      String(body?.status ?? ''),
      body?.conclusion,
    );
  }
}
