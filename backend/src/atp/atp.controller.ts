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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AtpService } from './atp.service';
import {
  CreateDemandDto,
  UpdateDemandDto,
  CreateSupplyDto,
  UpdateSupplyDto,
  CreateSnapshotDto,
  UpdatePolicyDto,
  CalculateAtpDto,
  PromiseDemandDto,
  ListQuery,
} from './dto';

function parseList(query: any): ListQuery {
  return {
    page: query.page ? parseInt(String(query.page), 10) : undefined,
    limit: query.limit ? parseInt(String(query.limit), 10) : undefined,
    itemId: query.itemId,
    warehouseId: query.warehouseId,
    demandType: query.demandType,
    supplyType: query.supplyType,
    from: query.from,
    to: query.to,
  };
}

@ApiTags('available-to-promise')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/atp')
export class AtpController {
  constructor(private readonly atp: AtpService) {}

  /* ---------- Demands ---------- */

  @Get('demands')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List ATP demands' })
  listDemands(@CurrentUser() user: any, @Query() query: any) {
    return this.atp.listDemands(user.organization_id, parseList(query));
  }

  @Get('demands/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an ATP demand' })
  getDemand(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.atp.getDemand(user.organization_id, id);
  }

  @Post('demands')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create an ATP demand' })
  createDemand(@CurrentUser() user: any, @Body() dto: CreateDemandDto) {
    return this.atp.createDemand({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Patch('demands/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an ATP demand' })
  updateDemand(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDemandDto,
  ) {
    return this.atp.updateDemand({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  @Delete('demands/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete an ATP demand' })
  deleteDemand(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.atp.deleteDemand({ id: user.sub, organization_id: user.organization_id }, id);
  }

  /* ---------- Supplies ---------- */

  @Get('supplies')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List ATP supplies' })
  listSupplies(@CurrentUser() user: any, @Query() query: any) {
    return this.atp.listSupplies(user.organization_id, parseList(query));
  }

  @Get('supplies/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an ATP supply' })
  getSupply(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.atp.getSupply(user.organization_id, id);
  }

  @Post('supplies')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create an ATP supply' })
  createSupply(@CurrentUser() user: any, @Body() dto: CreateSupplyDto) {
    return this.atp.createSupply({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Patch('supplies/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an ATP supply' })
  updateSupply(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplyDto,
  ) {
    return this.atp.updateSupply({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  @Delete('supplies/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete an ATP supply' })
  deleteSupply(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.atp.deleteSupply({ id: user.sub, organization_id: user.organization_id }, id);
  }

  /* ---------- ATP Calculation ---------- */

  @Post('calculate')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Calculate ATP/CTP for an item' })
  calculateAtp(@CurrentUser() user: any, @Body() dto: CalculateAtpDto) {
    return this.atp.calculateAtp({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('snapshots/latest')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get latest ATP snapshot for an item' })
  getLatestSnapshot(
    @CurrentUser() user: any,
    @Query('itemId') itemId: string,
    @Query('warehouseId') warehouseId?: string,
    @Query('horizon') horizon?: 'daily' | 'weekly' | 'monthly',
  ) {
    return this.atp.getLatestSnapshot(user.organization_id, itemId, warehouseId, horizon);
  }

  @Get('snapshots')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List ATP snapshots' })
  listSnapshots(@CurrentUser() user: any, @Query() query: any) {
    return this.atp.listSnapshots(user.organization_id, parseList(query));
  }

  @Post('promise')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Promise a demand against supply (pegging)' })
  promiseDemand(@CurrentUser() user: any, @Body() dto: PromiseDemandDto) {
    return this.atp.promiseDemand({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('promises')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List ATP promises' })
  listPromises(@CurrentUser() user: any, @Query() query: any) {
    return this.atp.listPromises(user.organization_id, parseList(query));
  }

  /* ---------- Policies ---------- */

  @Get('policy')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get ATP policy for an item/warehouse' })
  getPolicy(
    @CurrentUser() user: any,
    @Query('itemId') itemId?: string,
    @Query('warehouseId') warehouseId?: string,
  ) {
    return this.atp.getPolicy(user.organization_id, itemId, warehouseId);
  }

  @Get('policies')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List all ATP policies' })
  listPolicies(@CurrentUser() user: any) {
    return this.atp.listPolicies(user.organization_id);
  }

  @Post('policy')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Upsert ATP policy' })
  upsertPolicy(@CurrentUser() user: any, @Body() dto: UpdatePolicyDto) {
    return this.atp.upsertPolicy({ id: user.sub, organization_id: user.organization_id }, dto);
  }
}