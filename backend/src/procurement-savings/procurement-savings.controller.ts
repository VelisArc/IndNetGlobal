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
import { ProcurementSavingsService } from './procurement-savings.service';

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

@Controller('api/v1/private/procurement-savings')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ProcurementSavingsController {
  constructor(private readonly service: ProcurementSavingsService) {}

  // ------------------------------------------------------------------
  // Summary
  // ------------------------------------------------------------------
  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------------
  // Initiatives
  // ------------------------------------------------------------------
  @Get('initiatives')
  @Roles(...READ_ROLES)
  listInitiatives(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('savings_type') savingsType?: string,
    @Query('priority') priority?: string,
    @Query('q') q?: string,
    @Query('owner_id') ownerId?: string,
  ) {
    return this.service.listInitiatives(req.user.organization_id, {
      status,
      category,
      savings_type: savingsType,
      priority,
      q,
      owner_id: ownerId,
    });
  }

  @Post('initiatives')
  @Roles(...WRITE_ROLES)
  createInitiative(@Req() req: any, @Body() body: any) {
    return this.service.createInitiative(req.user, body);
  }

  @Get('initiatives/:id')
  @Roles(...READ_ROLES)
  getInitiative(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getInitiative(req.user.organization_id, id);
  }

  @Get('initiatives/:id/progress')
  @Roles(...READ_ROLES)
  getInitiativeProgress(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getInitiativeProgress(req.user.organization_id, id);
  }

  @Patch('initiatives/:id')
  @Roles(...WRITE_ROLES)
  updateInitiative(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.updateInitiative(req.user, id, body);
  }

  @Delete('initiatives/:id')
  @Roles(...WRITE_ROLES)
  deleteInitiative(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteInitiative(req.user, id);
  }

  // ------------------------------------------------------------------
  // Realizations
  // ------------------------------------------------------------------
  @Get('realizations')
  @Roles(...READ_ROLES)
  listRealizations(@Req() req: any, @Query('initiative_id') initiativeId?: string) {
    return this.service.listRealizations(req.user.organization_id, initiativeId);
  }

  @Post('realizations')
  @Roles(...WRITE_ROLES)
  createRealization(@Req() req: any, @Body() body: any) {
    return this.service.createRealization(req.user, body);
  }

  @Patch('realizations/:id/verify')
  @Roles(...WRITE_ROLES)
  verifyRealization(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.verifyRealization(req.user, id, body || {});
  }

  @Delete('realizations/:id')
  @Roles(...WRITE_ROLES)
  deleteRealization(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteRealization(req.user, id);
  }

  // ------------------------------------------------------------------
  // Should-cost studies
  // ------------------------------------------------------------------
  @Get('should-cost')
  @Roles(...READ_ROLES)
  listShouldCost(@Req() req: any, @Query('status') status?: string, @Query('q') q?: string) {
    return this.service.listShouldCostStudies(req.user.organization_id, { status, q });
  }

  @Post('should-cost')
  @Roles(...WRITE_ROLES)
  createShouldCost(@Req() req: any, @Body() body: any) {
    return this.service.createShouldCostStudy(req.user, body);
  }

  @Get('should-cost/:id')
  @Roles(...READ_ROLES)
  getShouldCost(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getShouldCostStudy(req.user.organization_id, id);
  }

  @Patch('should-cost/:id')
  @Roles(...WRITE_ROLES)
  updateShouldCost(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.updateShouldCostStudy(req.user, id, body);
  }

  @Delete('should-cost/:id')
  @Roles(...WRITE_ROLES)
  deleteShouldCost(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteShouldCostStudy(req.user, id);
  }
}
