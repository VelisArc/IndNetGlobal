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
import { BiodiversityImpactService } from './biodiversity-impact.service';
import { parsePagination } from '../utils/validation.util';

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

@Controller('api/v1/private/biodiversity-impact')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BiodiversityImpactController {
  constructor(private readonly service: BiodiversityImpactService) {}

  @Get('assessments')
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('biome') biome?: string,
    @Query('risk_rating') riskRating?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, { defaultLimit: 50, maxLimit: 200 });
    return this.service.list(req.user.organization_id, {
      status,
      biome,
      riskRating,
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

  @Post('assessments/:id/impact-factors')
  @Roles(...WRITE_ROLES)
  addImpactFactor(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.addImpactFactor(req.user.organization_id, id, req.user, body);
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

  @Post('assessments/:id/mitigations')
  @Roles(...WRITE_ROLES)
  addMitigation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.addMitigation(req.user.organization_id, id, req.user, body);
  }

  @Post('assessments/:id/recompute')
  @Roles(...WRITE_ROLES)
  recompute(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.recompute(req.user.organization_id, id, req.user);
  }

  @Post('assessments/:id/advance')
  @Roles(...WRITE_ROLES)
  advance(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { target: 'assessment' | 'mitigation' | 'monitoring' | 'archived' },
  ) {
    return this.service.transition(
      req.user.organization_id,
      id,
      req.user,
      body?.target,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }
}
