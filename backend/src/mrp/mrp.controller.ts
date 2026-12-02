import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

import { MrpService } from './mrp.service';
import { MrpBom, MrpDemand, MrpItem, MrpPlannedOrder, MrpRun } from './entities';
import {
  CreateBomDto,
  CreateDemandDto,
  RunMrpDto,
  UpdateDemandStatusDto,
  UpsertItemDto,
} from './dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('MRP Planning')
@Controller('api/v1/private/mrp')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class MrpController {
  constructor(private readonly service: MrpService) {}

  // ===================== ITEM MASTER =====================

  @Get('items')
  @Roles('owner', 'admin', 'planner', 'procurement_manager', 'member', 'viewer')
  @ApiResponse({ status: 200, type: [MrpItem] })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'active', required: false })
  async listItems(
    @CurrentUser() user: User,
    @Query() query: { search?: string; active?: string },
  ) {
    return this.service.listItems(user.organization_id, {
      search: query.search,
      active: query.active === undefined ? undefined : query.active === 'true',
    });
  }

  @Post('items')
  @Roles('owner', 'admin', 'planner', 'procurement_manager')
  @ApiOperation({ summary: 'Create or update an MRP planning item' })
  async upsertItem(@CurrentUser() user: User, @Body() body: UpsertItemDto) {
    return this.service.upsertItem(user.organization_id, user.id, body);
  }

  // ===================== BILL OF MATERIALS =====================

  @Get('bom')
  @Roles('owner', 'admin', 'planner', 'procurement_manager', 'member', 'viewer')
  @ApiResponse({ status: 200, type: [MrpBom] })
  @ApiQuery({ name: 'parent', required: false })
  async listBom(@CurrentUser() user: User, @Query('parent') parent?: string) {
    return this.service.listBom(user.organization_id, parent);
  }

  @Post('bom')
  @Roles('owner', 'admin', 'planner', 'procurement_manager')
  @ApiOperation({ summary: 'Add a BOM line (circular structures are rejected)' })
  async createBom(@CurrentUser() user: User, @Body() body: CreateBomDto) {
    return this.service.createBom(user.organization_id, user.id, body);
  }

  @Delete('bom/:id')
  @Roles('owner', 'admin', 'planner', 'procurement_manager')
  async deactivateBom(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deactivateBom(user.organization_id, user.id, id);
  }

  // ===================== DEMANDS =====================

  @Get('demands')
  @Roles('owner', 'admin', 'planner', 'procurement_manager', 'member', 'viewer')
  @ApiResponse({ status: 200, type: [MrpDemand] })
  async listDemands(
    @CurrentUser() user: User,
    @Query() query: { status?: string; itemCode?: string },
  ) {
    return this.service.listDemands(user.organization_id, query);
  }

  @Post('demands')
  @Roles('owner', 'admin', 'planner', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Raise independent demand' })
  async createDemand(@CurrentUser() user: User, @Body() body: CreateDemandDto) {
    return this.service.createDemand(user.organization_id, user.id, body);
  }

  @Put('demands/:id/status')
  @Roles('owner', 'admin', 'planner', 'procurement_manager')
  async updateDemandStatus(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateDemandStatusDto,
  ) {
    return this.service.updateDemandStatus(user.organization_id, user.id, id, body);
  }

  // ===================== RUNS =====================

  @Post('runs')
  @Roles('owner', 'admin', 'planner', 'procurement_manager')
  @ApiOperation({ summary: 'Execute an MRP planning run' })
  @ApiResponse({ status: 201 })
  async run(@CurrentUser() user: User, @Body() body: RunMrpDto) {
    return this.service.runMrp(user.organization_id, user.id, body);
  }

  @Get('runs')
  @Roles('owner', 'admin', 'planner', 'procurement_manager', 'member', 'viewer')
  @ApiResponse({ status: 200, type: [MrpRun] })
  async listRuns(@CurrentUser() user: User, @Query('limit') limit?: string) {
    return this.service.listRuns(user.organization_id, limit ? Number(limit) : 25);
  }

  @Get('runs/:id')
  @Roles('owner', 'admin', 'planner', 'procurement_manager', 'member', 'viewer')
  async getRun(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getRun(user.organization_id, id);
  }

  @Get('events')
  @Roles('owner', 'admin', 'planner', 'procurement_manager', 'member', 'viewer')
  async listEvents(
    @CurrentUser() user: User,
    @Query('runId') runId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listEvents(user.organization_id, runId, limit ? Number(limit) : 100);
  }

  // ===================== PLANNED ORDERS =====================

  @Get('planned-orders')
  @Roles('owner', 'admin', 'planner', 'procurement_manager', 'member', 'viewer')
  @ApiResponse({ status: 200, type: [MrpPlannedOrder] })
  async listPlannedOrders(
    @CurrentUser() user: User,
    @Query() query: { status?: string; runId?: string; limit?: string },
  ) {
    return this.service.listPlannedOrders(user.organization_id, {
      status: query.status,
      runId: query.runId,
      limit: query.limit ? Number(query.limit) : 100,
    });
  }

  @Post('planned-orders/release')
  @Roles('owner', 'admin', 'planner', 'procurement_manager')
  @ApiOperation({ summary: 'Release planned orders into real purchase orders' })
  async release(@CurrentUser() user: User, @Body() body: {
    planned_order_ids: string[];
    supplierId?: string;
    supplierName?: string;
    currency?: string;
    notes?: string;
  }) {
    return this.service.releasePlannedOrders(user.organization_id, user.id, body.planned_order_ids ?? [], {
      supplierId: body.supplierId,
      supplierName: body.supplierName,
      currency: body.currency,
      notes: body.notes,
    });
  }

  @Put('planned-orders/:id/cancel')
  @Roles('owner', 'admin', 'planner', 'procurement_manager')
  async cancel(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string },
  ) {
    return this.service.cancelPlannedOrder(user.organization_id, user.id, id, body.reason ?? '');
  }

  // ===================== ANALYTICS =====================

  @Get('analytics')
  @Roles('owner', 'admin', 'planner', 'procurement_manager', 'member', 'viewer')
  @ApiOperation({ summary: 'MRP analytics: shortages, demand mix and planned value' })
  async analytics(@CurrentUser() user: User) {
    return this.service.analytics(user.organization_id);
  }
}
