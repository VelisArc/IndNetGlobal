import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { PlmService, PlmActor } from './plm.service';
import type { EcoActionStatus } from './entities';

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
];

@Controller('api/v1/private/plm')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PlmController {
  constructor(private readonly plmService: PlmService) {}

  private actor(req: any): PlmActor {
    return {
      id: req.user?.id,
      first_name: req.user?.first_name,
      last_name: req.user?.last_name,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.plmService.getSummary(req.user.organization_id);
  }

  @Get('revisions')
  @Roles(...READ_ROLES)
  revisions(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
  ) {
    return this.plmService.listRevisions(req.user.organization_id, {
      status,
      q,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('revisions')
  @Roles(...WRITE_ROLES)
  createRevision(@Req() req: any, @Body() body: any) {
    return this.plmService.createRevision(
      req.user.organization_id,
      body || {},
      this.actor(req),
    );
  }

  @Post('revisions/import-blueprint')
  @Roles(...WRITE_ROLES)
  importBlueprint(@Req() req: any, @Body() body: any) {
    return this.plmService.importBlueprint(
      req.user.organization_id,
      String(body?.blueprint_id || ''),
      this.actor(req),
    );
  }

  @Get('revisions/:id')
  @Roles(...READ_ROLES)
  revision(@Req() req: any, @Param('id') id: string) {
    return this.plmService.getRevision(req.user.organization_id, id);
  }

  @Put('revisions/:id')
  @Roles(...WRITE_ROLES)
  updateRevision(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.plmService.updateRevision(
      req.user.organization_id,
      id,
      body || {},
      this.actor(req),
    );
  }

  @Post('revisions/:id/transition')
  @Roles(...WRITE_ROLES)
  transitionRevision(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.plmService.transitionRevision(
      req.user.organization_id,
      id,
      String(body?.status || ''),
      this.actor(req),
    );
  }

  @Post('revisions/:id/lines')
  @Roles(...WRITE_ROLES)
  addLine(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.plmService.addLine(
      req.user.organization_id,
      id,
      body || {},
      this.actor(req),
    );
  }

  @Put('lines/:lineId')
  @Roles(...WRITE_ROLES)
  updateLine(@Req() req: any, @Param('lineId') id: string, @Body() body: any) {
    return this.plmService.updateLine(
      req.user.organization_id,
      id,
      body || {},
      this.actor(req),
    );
  }

  @Delete('lines/:lineId')
  @Roles(...WRITE_ROLES)
  removeLine(@Req() req: any, @Param('lineId') id: string) {
    return this.plmService.removeLine(
      req.user.organization_id,
      id,
      this.actor(req),
    );
  }

  @Post('revisions/:id/explode')
  @Roles(...READ_ROLES)
  explode(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.plmService.explode(req.user.organization_id, id, body || {});
  }

  @Get('revisions/:id/where-used')
  @Roles(...READ_ROLES)
  whereUsed(@Req() req: any, @Param('id') id: string) {
    return this.plmService.whereUsed(req.user.organization_id, id);
  }

  @Get('revisions/:id/compare')
  @Roles(...READ_ROLES)
  compare(
    @Req() req: any,
    @Param('id') id: string,
    @Query('to') to: string,
  ) {
    return this.plmService.compare(req.user.organization_id, id, to);
  }

  @Post('revisions/:id/eco-from-compare')
  @Roles(...WRITE_ROLES)
  ecoFromCompare(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.plmService.createEcoFromComparison(
      req.user.organization_id,
      id,
      String(body?.to || ''),
      body || {},
      this.actor(req),
    );
  }

  @Post('revisions/:id/rollup-cost')
  @Roles(...WRITE_ROLES)
  rollupCost(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.plmService.rollupCost(
      req.user.organization_id,
      id,
      body || {},
      this.actor(req),
    );
  }

  @Get('revisions/:id/cost-history')
  @Roles(...READ_ROLES)
  costHistory(@Req() req: any, @Param('id') id: string) {
    return this.plmService.costHistory(req.user.organization_id, id);
  }

  @Get('revisions/:id/csv')
  @Roles(...READ_ROLES)
  csv(
    @Req() req: any,
    @Param('id') id: string,
    @Query('quantity') quantity?: string,
  ) {
    return this.plmService.exportCsv(
      req.user.organization_id,
      id,
      quantity || 1,
    );
  }

  @Get('eco')
  @Roles(...READ_ROLES)
  ecos(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.plmService.listEcos(req.user.organization_id, {
      status,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('eco')
  @Roles(...WRITE_ROLES)
  createEco(@Req() req: any, @Body() body: any) {
    return this.plmService.createEco(
      req.user.organization_id,
      body || {},
      this.actor(req),
    );
  }

  @Get('eco/:id')
  @Roles(...READ_ROLES)
  eco(@Req() req: any, @Param('id') id: string) {
    return this.plmService.getEco(req.user.organization_id, id);
  }

  @Post('eco/:id/actions')
  @Roles(...WRITE_ROLES)
  addEcoAction(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.plmService.addEcoAction(
      req.user.organization_id,
      id,
      body || {},
      this.actor(req),
    );
  }

  @Post('eco/:id/transition')
  @Roles(...WRITE_ROLES)
  transitionEco(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.plmService.transitionEco(
      req.user.organization_id,
      id,
      String(body?.status || ''),
      this.actor(req),
    );
  }

  @Post('eco/:id/apply')
  @Roles(...WRITE_ROLES)
  applyEco(@Req() req: any, @Param('id') id: string) {
    return this.plmService.applyEco(
      req.user.organization_id,
      id,
      this.actor(req),
    );
  }

  @Post('eco/actions/:actionId/status')
  @Roles(...WRITE_ROLES)
  actionStatus(
    @Req() req: any,
    @Param('actionId') actionId: string,
    @Body() body: any,
  ) {
    return this.plmService.setActionStatus(
      req.user.organization_id,
      actionId,
      String(body?.status || '') as EcoActionStatus,
      this.actor(req),
    );
  }
}
