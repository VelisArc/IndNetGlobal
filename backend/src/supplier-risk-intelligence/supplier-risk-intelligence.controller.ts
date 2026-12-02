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
import { SupplierRiskIntelligenceService } from './supplier-risk-intelligence.service';
import {
  parseBoundedInt,
  parsePagination,
} from '../utils/validation.util';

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

@Controller('api/v1/private/supplier-risk-intelligence')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SupplierRiskIntelligenceController {
  constructor(
    private readonly riskService: SupplierRiskIntelligenceService,
  ) {}

  @Get('assessments')
  @Roles(...READ_ROLES)
  listAssessments(
    @Req() req: any,
    @Query('risk_level') riskLevel?: string,
    @Query('supplier_id') supplierId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.riskService.listAssessments(req.user.organization_id, {
      riskLevel,
      supplierId,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('assessments')
  @Roles(...WRITE_ROLES)
  createAssessment(@Req() req: any, @Body() body: any) {
    return this.riskService.createAssessment(req.user, body);
  }

  @Get('assessments/:id')
  @Roles(...READ_ROLES)
  getAssessment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.riskService.getAssessment(req.user.organization_id, id);
  }

  @Post('assessments/:id/compute')
  @Roles(...WRITE_ROLES)
  computeRiskScore(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.riskService.computeRiskScore(
      req.user.organization_id,
      id,
      req.user,
    );
  }

  @Post('assessments/:id/mitigations')
  @Roles(...WRITE_ROLES)
  addMitigation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.riskService.addMitigation(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.riskService.getSummary(req.user.organization_id);
  }

  @Get('high-risk-suppliers')
  @Roles(...READ_ROLES)
  getHighRiskSuppliers(@Req() req: any) {
    return this.riskService.getHighRiskSuppliers(req.user.organization_id);
  }

  @Post('assessments/:id/review')
  @Roles(...WRITE_ROLES)
  scheduleReview(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { next_review_date: string },
  ) {
    return this.riskService.scheduleReview(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Post('assessments/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveAssessment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.riskService.archiveAssessment(
      req.user.organization_id,
      id,
      req.user,
    );
  }
}
