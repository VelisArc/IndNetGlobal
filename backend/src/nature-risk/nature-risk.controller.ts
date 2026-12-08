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
import { NatureRiskService } from './nature-risk.service';
import { TNPD_STATUS } from './entities/nature-risk-assessment.entity';
import { parsePagination, requireEnum } from '../utils/validation.util';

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

@Controller('api/v1/private/nature-risk')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class NatureRiskController {
  constructor(private readonly service: NatureRiskService) {}

  @Get('assessments')
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('tnpd_status') tnpdStatus?: string,
    @Query('primary_realm') primaryRealm?: string,
    @Query('overall_risk') overallRisk?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, { defaultLimit: 50, maxLimit: 200 });
    return this.service.list(req.user.organization_id, {
      tnpdStatus,
      primaryRealm,
      overallRisk,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('assessments')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.create(req.user, body);
  }

  @Get('assessments/:id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(req.user.organization_id, id);
  }

  @Post('assessments/:id/dependencies')
  @Roles(...WRITE_ROLES)
  addDependency(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.addDependency(req.user.organization_id, id, req.user, body);
  }

  @Post('assessments/:id/impacts')
  @Roles(...WRITE_ROLES)
  addImpact(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.addImpact(req.user.organization_id, id, req.user, body);
  }

  @Post('assessments/:id/metrics')
  @Roles(...WRITE_ROLES)
  addMetric(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.addMetric(req.user.organization_id, id, req.user, body);
  }

  @Post('assessments/:id/advance')
  @Roles(...WRITE_ROLES)
  advance(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { target: string },
  ) {
    const target = requireEnum(body?.target, 'target', TNPD_STATUS);
    return this.service.advance(
      req.user.organization_id,
      id,
      req.user,
      target,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }
}
