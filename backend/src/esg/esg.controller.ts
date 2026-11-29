import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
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
import { EsgService } from './esg.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

// Sustainability disclosure is written by the procurement and approver roles
// that own supplier data; finance and design observers only read it.
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/esg')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class EsgController {
  constructor(private readonly esgService: EsgService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(
    @Req() req: any,
    @Query('revenue_proxy') revenueProxy?: string,
  ) {
    return this.esgService.getSummary(
      req.user.organization_id,
      Number(revenueProxy) > 0 ? Number(revenueProxy) : undefined,
    );
  }

  @Get('emission-factors')
  @Roles(...READ_ROLES)
  emissionFactors() {
    return this.esgService.listEmissionFactors();
  }

  @Get('emissions')
  @Roles(...READ_ROLES)
  listEmissions(
    @Req() req: any,
    @Query('scope') scope?: string,
    @Query('mode') mode?: string,
    @Query('period') period?: string,
  ) {
    return this.esgService.listEmissions(req.user.organization_id, {
      scope,
      mode,
      period,
    });
  }

  @Post('emissions')
  @Roles(...WRITE_ROLES)
  recordEmission(@Req() req: any, @Body() body: any) {
    return this.esgService.recordEmission(req.user, body);
  }

  @Post('emissions/freight')
  @Roles(...WRITE_ROLES)
  recordFreightEmission(@Req() req: any, @Body() body: any) {
    return this.esgService.recordFreightEmission(req.user, body);
  }

  @Delete('emissions/:id')
  @Roles(...WRITE_ROLES)
  deleteEmission(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.esgService.deleteEmission(req.user, id);
  }

  @Get('assessments')
  @Roles(...READ_ROLES)
  listAssessments(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('q') q?: string,
  ) {
    return this.esgService.listAssessments(req.user.organization_id, {
      status,
      q,
    });
  }

  @Post('assessments')
  @Roles(...WRITE_ROLES)
  createAssessment(@Req() req: any, @Body() body: any) {
    return this.esgService.createAssessment(req.user, body);
  }

  @Patch('assessments/:id')
  @Roles(...WRITE_ROLES)
  updateAssessment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.esgService.updateAssessment(req.user, id, body);
  }

  @Post('assessments/:id/approve')
  @Roles(...WRITE_ROLES)
  approveAssessment(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.esgService.approveAssessment(req.user, id);
  }

  @Post('assessments/:id/certifications/verify')
  @Roles(...WRITE_ROLES)
  verifyCertification(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { certification_index: number; verified: boolean; valid_until?: string },
  ) {
    return this.esgService.verifyCertification(req.user, id, body || {});
  }

  @Get('targets')
  @Roles(...READ_ROLES)
  listTargets(@Req() req: any) {
    return this.esgService.listTargets(req.user.organization_id);
  }

  @Post('targets')
  @Roles(...WRITE_ROLES)
  createTarget(@Req() req: any, @Body() body: any) {
    return this.esgService.createTarget(req.user, body);
  }

  @Patch('targets/:id')
  @Roles(...WRITE_ROLES)
  updateTarget(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.esgService.updateTarget(req.user, id, body);
  }

  @Post('targets/:id/refresh')
  @Roles(...WRITE_ROLES)
  refreshTarget(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.esgService.refreshTarget(req.user, id);
  }

  @Post('targets/refresh-all')
  @Roles(...WRITE_ROLES)
  refreshAllTargets(@Req() req: any) {
    return this.esgService.refreshAllTargets(req.user);
  }

  @Get('report')
  @Roles(...READ_ROLES)
  report(@Req() req: any) {
    return this.esgService.getEsgReport(req.user.organization_id);
  }
}