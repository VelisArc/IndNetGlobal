import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CashPoolingService } from './cash-pooling.service';
import {
  AddPoolAccountDto,
  ApproveSweepDto,
  CreateCashPoolDto,
  CreateLiquidityForecastDto,
  CreateSweepInstructionDto,
  ExecuteSweepDto,
  ListPoolDto,
  PoolStatusDto,
  SnapshotLiquidityDto,
  UpdateCashPoolDto,
  UpdatePoolAccountDto,
} from './dto';

@ApiTags('cash-pooling-liquidity')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/cash-pooling')
export class CashPoolingController {
  constructor(private readonly cashPooling: CashPoolingService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Cash pooling dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.cashPooling.getDashboard(user.organization_id);
  }

  @Get('pools')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List cash pools' })
  listPools(@CurrentUser() user: any, @Query() query: ListPoolDto) {
    return this.cashPooling.listPools(user.organization_id, query);
  }

  @Post('pools')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a cash pool' })
  createPool(@CurrentUser() user: any, @Body() dto: CreateCashPoolDto) {
    return this.cashPooling.createPool(user.sub, user.organization_id, dto);
  }

  @Get('pools/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a cash pool' })
  getPool(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cashPooling.getPool(user.organization_id, id);
  }

  @Patch('pools/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update a cash pool' })
  updatePool(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCashPoolDto,
  ) {
    return this.cashPooling.updatePool(user.sub, user.organization_id, id, dto);
  }

  @Post('pools/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Set pool status' })
  setPoolStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PoolStatusDto,
  ) {
    return this.cashPooling.setPoolStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Get('pools/:id/accounts')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List pool accounts' })
  listPoolAccounts(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) poolId: string) {
    return this.cashPooling.listPoolAccounts(user.organization_id, poolId);
  }

  @Post('pools/:id/accounts')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Add an account to a pool' })
  addPoolAccount(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) poolId: string,
    @Body() dto: AddPoolAccountDto,
  ) {
    return this.cashPooling.addPoolAccount(user.sub, user.organization_id, poolId, dto);
  }

  @Patch('accounts/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update a pool account' })
  updatePoolAccount(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePoolAccountDto,
  ) {
    return this.cashPooling.updatePoolAccount(user.sub, user.organization_id, id, dto);
  }

  @Get('sweeps')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List sweep instructions' })
  listSweeps(@CurrentUser() user: any, @Query('poolId') poolId?: string) {
    return this.cashPooling.listSweeps(user.organization_id, poolId);
  }

  @Post('sweeps')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a sweep instruction' })
  createSweep(@CurrentUser() user: any, @Body() dto: CreateSweepInstructionDto) {
    return this.cashPooling.createSweep(user.sub, user.organization_id, dto);
  }

  @Post('sweeps/:id/approve')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Approve or reject a sweep' })
  approveSweep(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveSweepDto,
  ) {
    return this.cashPooling.approveSweep(user.sub, user.organization_id, id, dto.status, dto.reference);
  }

  @Post('sweeps/:id/execute')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Execute an approved sweep' })
  executeSweep(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExecuteSweepDto,
  ) {
    return this.cashPooling.executeSweep(user.sub, user.organization_id, id, dto);
  }

  @Get('executions')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List sweep executions' })
  listExecutions(@CurrentUser() user: any, @Query('poolId') poolId?: string) {
    return this.cashPooling.listExecutions(user.organization_id, poolId);
  }

  @Post('liquidity/snapshot')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Snapshot liquidity positions' })
  snapshotLiquidity(@CurrentUser() user: any, @Body() dto: SnapshotLiquidityDto) {
    return this.cashPooling.snapshotLiquidity(user.organization_id, dto);
  }

  @Get('liquidity')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List liquidity positions' })
  listLiquidity(@CurrentUser() user: any, @Query('currency') currency?: string) {
    return this.cashPooling.listLiquidity(user.organization_id, currency);
  }

  @Post('liquidity/forecast')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a liquidity forecast' })
  createForecast(@CurrentUser() user: any, @Body() dto: CreateLiquidityForecastDto) {
    return this.cashPooling.createForecast(user.organization_id, dto);
  }

  @Get('liquidity/forecast')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List liquidity forecasts' })
  listForecasts(@CurrentUser() user: any, @Query('currency') currency?: string) {
    return this.cashPooling.listForecasts(user.organization_id, currency);
  }

  @Post('sweeps/compute-candidates')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Compute sweep candidates for a pool' })
  computeSweepCandidates(@CurrentUser() user: any, @Query('poolId') poolId: string) {
    return this.cashPooling.computeSweepCandidates(user.organization_id, poolId);
  }
}
