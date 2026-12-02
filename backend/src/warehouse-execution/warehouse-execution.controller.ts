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
import { WarehouseExecutionService } from './warehouse-execution.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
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

@Controller('api/v1/private/wms')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WarehouseExecutionController {
  constructor(private readonly service: WarehouseExecutionService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  // Locations
  @Get('locations')
  @Roles(...READ_ROLES)
  listLocations(
    @Req() req: any,
    @Query('warehouse_id') warehouseId?: string,
    @Query('zone') zone?: string,
    @Query('status') status?: string,
    @Query('velocity_class') velocityClass?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listLocations(req.user.organization_id, {
      warehouse_id: warehouseId,
      zone,
      status,
      velocity_class: velocityClass,
      q,
    });
  }

  @Post('locations')
  @Roles(...WRITE_ROLES)
  createLocation(@Req() req: any, @Body() body: any) {
    return this.service.createLocation(req.user, body);
  }

  @Post('locations/bulk')
  @Roles(...WRITE_ROLES)
  bulkLocations(@Req() req: any, @Body() body: { rows?: any[] }) {
    return this.service.bulkCreateLocations(req.user, body?.rows);
  }

  @Post('locations/:id')
  @Roles(...WRITE_ROLES)
  updateLocation(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateLocation(req.user, id, body);
  }

  @Post('slotting/suggest')
  @Roles(...WRITE_ROLES)
  suggestSlotting(@Req() req: any, @Body() body: any) {
    return this.service.suggestSlotting(req.user, body);
  }

  @Post('slotting/rules')
  @Roles(...WRITE_ROLES)
  createRule(@Req() req: any, @Body() body: any) {
    return this.service.createSlottingRule(req.user, body);
  }

  @Get('slotting/rules')
  @Roles(...READ_ROLES)
  listRules(@Req() req: any) {
    return this.service.listSlottingRules(req.user.organization_id);
  }

  // Waves and picking
  @Get('waves')
  @Roles(...READ_ROLES)
  listWaves(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listWaves(req.user.organization_id, { status, priority, q });
  }

  @Post('waves')
  @Roles(...WRITE_ROLES)
  createWave(@Req() req: any, @Body() body: any) {
    return this.service.createWave(req.user, body);
  }

  @Get('waves/export.csv')
  @Roles(...READ_ROLES)
  exportWaves(@Req() req: any, @Query('status') status?: string) {
    return this.service.exportWavesCsv(req.user.organization_id, status);
  }

  @Get('waves/:id')
  @Roles(...READ_ROLES)
  waveDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getWaveDetail(req.user.organization_id, id);
  }

  @Post('waves/:id/picks')
  @Roles(...WRITE_ROLES)
  addPick(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.addPickTask(req.user, id, body);
  }

  @Post('waves/:id/release')
  @Roles(...WRITE_ROLES)
  releaseWave(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.releaseWave(req.user, id, body || {});
  }

  @Post('waves/:id/assign')
  @Roles(...WRITE_ROLES)
  assignPickers(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.assignWavePickers(req.user, id, body);
  }

  @Post('picks/:id/record')
  @Roles(...WRITE_ROLES)
  recordPick(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.recordPick(req.user, id, body);
  }

  // Packing
  @Get('packs')
  @Roles(...READ_ROLES)
  listPacks(@Req() req: any, @Query('status') status?: string) {
    return this.service.listPackTasks(req.user.organization_id, status as any);
  }

  @Post('packs')
  @Roles(...WRITE_ROLES)
  createPack(@Req() req: any, @Body() body: any) {
    return this.service.createPackTask(req.user, body);
  }

  @Post('packs/:id/transition')
  @Roles(...WRITE_ROLES)
  transitionPack(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: { status: string }) {
    return this.service.transitionPack(req.user, id, body?.status);
  }

  // Putaway
  @Get('putaways')
  @Roles(...READ_ROLES)
  listPutaways(@Req() req: any, @Query('status') status?: string) {
    return this.service.listPutaways(req.user.organization_id, status);
  }

  @Post('putaways/suggest')
  @Roles(...WRITE_ROLES)
  suggestPutaway(@Req() req: any, @Body() body: any) {
    return this.service.suggestPutaway(req.user, body);
  }

  @Post('putaways/:id/complete')
  @Roles(...WRITE_ROLES)
  completePutaway(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.completePutaway(req.user, id, body || {});
  }

  // Cycle counts
  @Get('counts')
  @Roles(...READ_ROLES)
  listCounts(@Req() req: any, @Query('status') status?: string) {
    return this.service.listCounts(req.user.organization_id, status);
  }

  @Post('counts/generate')
  @Roles(...WRITE_ROLES)
  generateCounts(@Req() req: any, @Body() body: any) {
    return this.service.generateCycleCounts(req.user, body || {});
  }

  @Post('counts/:id/start')
  @Roles(...WRITE_ROLES)
  startCount(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.startCount(req.user, id, body);
  }

  @Post('counts/:id/submit')
  @Roles(...WRITE_ROLES)
  submitCount(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.submitCount(req.user, id, body);
  }

  // Stock
  @Get('stock')
  @Roles(...READ_ROLES)
  listStock(
    @Req() req: any,
    @Query('location_id') locationId?: string,
    @Query('sku') sku?: string,
  ) {
    return this.service.listStock(req.user.organization_id, locationId, sku);
  }

  @Post('stock/adjust')
  @Roles(...WRITE_ROLES)
  adjustStock(@Req() req: any, @Body() body: any) {
    return this.service.adjustStock(req.user, body);
  }

  // Dock appointments
  @Get('appointments')
  @Roles(...READ_ROLES)
  listAppointments(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('direction') direction?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.listAppointments(req.user.organization_id, { status, direction, from, to });
  }

  @Post('appointments')
  @Roles(...WRITE_ROLES)
  createAppointment(@Req() req: any, @Body() body: any) {
    return this.service.createAppointment(req.user, body);
  }

  @Post('appointments/:id/transition')
  @Roles(...WRITE_ROLES)
  transitionAppointment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.service.transitionAppointment(req.user, id, body?.status);
  }
}
