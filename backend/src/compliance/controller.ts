import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Req,
  Query,
} from '@nestjs/common';
import { ComplianceService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const complianceRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.APPROVER,
];

@Controller('api/v1/private/compliance')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ComplianceController {
  constructor(private readonly compliance: ComplianceService) {}

  @Get('consents')
  @Roles(...complianceRoles)
  async consents(@Req() req: any) {
    return this.compliance.listConsents(req.user.organization_id, req.user.id);
  }

  @Post('consents')
  @Roles(...complianceRoles)
  async grant(@Req() req: any, @Body() body: any) {
    return this.compliance.grantConsent(req.user.organization_id, req.user.id, body);
  }

  @Patch('consents/:id/withdraw')
  @Roles(...complianceRoles)
  async withdraw(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.compliance.withdrawConsent(id, req.user.organization_id, req.user.id);
  }

  @Get('dsrs')
  @Roles(...complianceRoles)
  async dsrs(@Req() req: any) {
    return this.compliance.listDsrs(req.user.organization_id);
  }

  @Post('dsrs')
  @Roles(...complianceRoles)
  async createDsr(@Req() req: any, @Body() body: any) {
    return this.compliance.createDsr(req.user.organization_id, req.user.id, body);
  }

  @Get('retention-policies')
  @Roles(...complianceRoles)
  async retention(@Req() req: any) {
    return this.compliance.listRetentionPolicies(req.user.organization_id);
  }

  @Post('retention-policies')
  @Roles(...complianceRoles)
  async createRetention(@Req() req: any, @Body() body: any) {
    return this.compliance.createRetentionPolicy(req.user.organization_id, req.user.id, body);
  }

  @Post('audit-log')
  @Roles(...complianceRoles)
  async log(@Req() req: any, @Body() body: any) {
    return this.compliance.logEvent(req.user.organization_id, {
      ...body,
      user_id: req.user.id,
    });
  }

  @Get('audit-log')
  @Roles(...complianceRoles)
  async auditLogs(@Req() req: any, @Query('limit') limit = '100') {
    return this.compliance.listAuditLogs(req.user.organization_id, parseInt(limit, 10));
  }
}
