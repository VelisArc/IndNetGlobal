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
import { ConflictMineralDueDiligenceService } from './conflict-mineral-due-diligence.service';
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
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/conflict-mineral-due-diligence')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ConflictMineralDueDiligenceController {
  constructor(private readonly diligenceService: ConflictMineralDueDiligenceService) {}

  @Get('records')
  @Roles(...READ_ROLES)
  listDiligence(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('mineral_type') mineralType?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.diligenceService.listDiligence(req.user.organization_id, {
      status,
      mineralType,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('records')
  @Roles(...WRITE_ROLES)
  createDiligence(@Req() req: any, @Body() body: any) {
    return this.diligenceService.createDiligence(req.user, body);
  }

  @Get('records/:id')
  @Roles(...READ_ROLES)
  getDiligence(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.diligenceService.getDiligence(req.user.organization_id, id);
  }

  @Post('records/:id')
  @Roles(...WRITE_ROLES)
  updateDiligence(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.diligenceService.updateDiligence(
      req.user,
      req.user.organization_id,
      id,
      body,
    );
  }

  @Post('records/:id/compute-risk')
  @Roles(...WRITE_ROLES)
  computeRiskScore(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.diligenceService.computeRiskScore(
      req.user,
      req.user.organization_id,
      id,
    );
  }

  @Post('records/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveDiligence(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.diligenceService.archiveDiligence(
      req.user,
      req.user.organization_id,
      id,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.diligenceService.getSummary(req.user.organization_id);
  }
}
