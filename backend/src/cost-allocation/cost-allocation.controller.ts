import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { CostAllocationService } from './cost-allocation.service';
import type {
  BudgetDto,
  CreatePoolDto,
  CreateRuleDto,
  CreateRunDto,
} from './cost-allocation.service';

const READ_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.APPROVER, Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.PLATFORM_FINANCE,
];

@ApiTags('Cost Allocation')
@ApiBearerAuth()
@Controller('api/v1/private/cost-allocation')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CostAllocationController {
  constructor(private readonly service: CostAllocationService) {}

  @Get('stats')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Cost allocation dashboard statistics' })
  stats(@Req() req: any) {
    return this.service.getStats(req.user.organization_id);
  }

  @Post('pools')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a cost pool' })
  createPool(@Req() req: any, @Body() dto: CreatePoolDto) {
    return this.service.createPool(req.user.organization_id, dto, req.user.id);
  }

  @Get('pools')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List cost pools' })
  listPools(
    @Req() req: any,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('status') status?: string,
  ) {
    return this.service.listPools(req.user.organization_id, Number(page), Number(limit), status);
  }

  @Get('pools/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a cost pool' })
  getPool(@Req() req: any, @Param('id') id: string) {
    return this.service.getPool(req.user.organization_id, id);
  }

  @Post('rules')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create an allocation rule' })
  createRule(@Req() req: any, @Body() dto: CreateRuleDto) {
    return this.service.createRule(req.user.organization_id, dto, req.user.id);
  }

  @Get('rules')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List allocation rules' })
  listRules(@Req() req: any, @Query('pool_id') poolId?: string) {
    return this.service.listRules(req.user.organization_id, poolId);
  }

  @Post('runs/preview')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Preview an allocation without persisting it' })
  preview(@Req() req: any, @Body() dto: CreateRunDto) {
    return this.service.previewRun(req.user.organization_id, dto);
  }

  @Post('runs')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a draft allocation run' })
  createRun(@Req() req: any, @Body() dto: CreateRunDto) {
    return this.service.createRun(req.user.organization_id, dto, req.user.id);
  }

  @Get('runs')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List allocation runs' })
  listRuns(
    @Req() req: any,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('status') status?: string,
  ) {
    return this.service.listRuns(req.user.organization_id, Number(page), Number(limit), status);
  }

  @Get('runs/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get an allocation run' })
  getRun(@Req() req: any, @Param('id') id: string) {
    return this.service.getRun(req.user.organization_id, id);
  }

  @Get('runs/:id/lines')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List the allocation lines of a run' })
  getLines(@Req() req: any, @Param('id') id: string) {
    return this.service.getRunLines(req.user.organization_id, id);
  }

  @Get('runs/:id/timeline')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get the immutable event timeline of a run' })
  getTimeline(@Req() req: any, @Param('id') id: string) {
    return this.service.getRunTimeline(req.user.organization_id, id);
  }

  @Post('runs/:id/approve')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Approve a draft allocation run' })
  approve(@Req() req: any, @Param('id') id: string) {
    return this.service.approveRun(req.user.organization_id, id, req.user.id);
  }

  @Post('runs/:id/post')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Post an approved run to cost-centre budgets' })
  post(@Req() req: any, @Param('id') id: string) {
    return this.service.postRun(req.user.organization_id, id, req.user.id);
  }

  @Post('runs/:id/void')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Void an unposted allocation run' })
  void(@Req() req: any, @Param('id') id: string) {
    return this.service.voidRun(req.user.organization_id, id, req.user.id);
  }

  @Get('budgets')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List cost-centre budgets' })
  listBudgets(@Req() req: any, @Query('period') period?: string) {
    return this.service.listBudgets(req.user.organization_id, period);
  }

  @Get('budgets/variance')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Budget-versus-actual variance with risk bands' })
  variance(@Req() req: any, @Query('period') period?: string) {
    return this.service.getBudgetVariance(req.user.organization_id, period);
  }

  @Post('budgets')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create or update a cost-centre budget' })
  upsertBudget(@Req() req: any, @Body() dto: BudgetDto) {
    return this.service.upsertBudget(req.user.organization_id, dto, req.user.id);
  }
}
