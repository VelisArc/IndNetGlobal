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
import { BudgetsService } from './budgets.service';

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
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/budgets')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BudgetsController {
  constructor(private readonly budgetsService: BudgetsService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  async summary(@Req() req: any) {
    const result = await this.budgetsService.getSummary(req.user.organization_id);
    const raised = await this.budgetsService.evaluateBreaches(
      req.user.organization_id,
      req.user,
    );
    return { ...result, alerts_raised: raised };
  }

  @Get('breakdown')
  @Roles(...READ_ROLES)
  breakdown(
    @Req() req: any,
    @Query('dimension') dimension?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.budgetsService.getBreakdown(req.user.organization_id, {
      dimension,
      from,
      to,
    });
  }

  @Post('snapshots')
  @Roles(...WRITE_ROLES)
  snapshot(@Req() req: any) {
    return this.budgetsService.snapshotBudgets(req.user);
  }

  @Get()
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('scope_type') scopeType?: string,
    @Query('period_type') periodType?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.budgetsService.listBudgets(req.user.organization_id, {
      status,
      scope_type: scopeType,
      period_type: periodType,
      q,
      page,
      limit,
    });
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.budgetsService.createBudget(req.user, body);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.budgetsService.getBudget(req.user.organization_id, id);
  }

  @Get(':id/snapshots')
  @Roles(...READ_ROLES)
  snapshots(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.budgetsService.listSnapshots(req.user.organization_id, id);
  }

  @Patch(':id')
  @Roles(...WRITE_ROLES)
  update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.budgetsService.updateBudget(req.user, id, body);
  }

  @Post(':id/close')
  @Roles(...WRITE_ROLES)
  close(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.budgetsService.closeBudget(req.user, id);
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  async remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.budgetsService.deleteBudget(req.user, id);
    return { deleted: true };
  }
}