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
  BadRequestException,
} from '@nestjs/common';
import { AutoReplenishmentService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import {
  CreateReorderPointDto,
  CreateAutoPoDto,
  ApproveAutoPoDto,
  RejectAutoPoDto,
  UpsertSupplierRankingDto,
  DemandForecastInputDto,
  BulkReorderPointDto,
} from './dto';

const arRoles = [Role.SUPER_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER];
// VIEWER covers both the inventory and logistics read-only personas.
const readRoles = [...arRoles, Role.VIEWER];

@Controller('api/v1/private/auto-replenishment')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AutoReplenishmentController {
  constructor(private readonly ar: AutoReplenishmentService) {}

  // ==================== REORDER POINTS ====================

  @Get('reorder-points')
  @Roles(...readRoles)
  async listReorderPoints(
    @Query('itemId') itemId?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.ar.listReorderPoints(itemId, isActive !== undefined ? isActive === 'true' : undefined);
  }

  @Get('reorder-points/:id')
  @Roles(...arRoles)
  async getReorderPoint(@Param('id', ParseUUIDPipe) id: string) {
    return this.ar.getReorderPoint(id);
  }

  @Post('reorder-points')
  @Roles(...arRoles)
  async createReorderPoint(@Body() data: CreateReorderPointDto) {
    return this.ar.createReorderPoint(data);
  }

  @Patch('reorder-points/:id')
  @Roles(...arRoles)
  async updateReorderPoint(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<CreateReorderPointDto>,
  ) {
    return this.ar.updateReorderPoint(id, data);
  }

  @Delete('reorder-points/:id')
  @Roles(...arRoles)
  async deleteReorderPoint(@Param('id', ParseUUIDPipe) id: string) {
    return this.ar.deleteReorderPoint(id);
  }

  @Post('reorder-points/bulk')
  @Roles(...arRoles)
  async bulkCreateReorderPoints(@Body() data: BulkReorderPointDto) {
    return this.ar.bulkCreateReorderPoints(data.items);
  }

  // ==================== AUTO PURCHASE ORDERS ====================

  @Get('auto-purchase-orders')
  @Roles(...readRoles)
  async listAutoPos(
    @Query('status') status?: string,
    @Query('supplierId') supplierId?: string,
  ) {
    return this.ar.listAutoPos(status, supplierId);
  }

  @Get('auto-purchase-orders/:id')
  @Roles(...readRoles)
  async getAutoPo(@Param('id', ParseUUIDPipe) id: string) {
    return this.ar.getAutoPo(id);
  }

  @Post('auto-purchase-orders')
  @Roles(...arRoles)
  async createAutoPo(@Body() data: CreateAutoPoDto) {
    return this.ar.createAutoPo(data);
  }

  @Post('auto-purchase-orders/:id/approve')
  @Roles(...arRoles)
  async approveAutoPo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: ApproveAutoPoDto,
  ) {
    return this.ar.approveAutoPo(id, data);
  }

  @Post('auto-purchase-orders/:id/reject')
  @Roles(...arRoles)
  async rejectAutoPo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: RejectAutoPoDto,
  ) {
    return this.ar.rejectAutoPo(id, data);
  }

  @Post('auto-purchase-orders/:id/cancel')
  @Roles(...arRoles)
  async cancelAutoPo(@Param('id', ParseUUIDPipe) id: string) {
    return this.ar.cancelAutoPo(id);
  }

  // ==================== SUPPLIER RANKINGS ====================

  @Get('supplier-rankings')
  @Roles(...readRoles)
  async listSupplierRankings(
    @Query('ranking') ranking?: string,
    @Query('minScore') minScore?: string,
    @Query('maxScore') maxScore?: string,
  ) {
    return this.ar.listSupplierRankings(ranking, minScore, maxScore);
  }

  @Get('supplier-rankings/:supplierId')
  @Roles(...readRoles)
  async getSupplierRanking(@Param('supplierId') supplierId: string) {
    return this.ar.getSupplierRanking(supplierId);
  }

  @Post('supplier-rankings')
  @Roles(...arRoles)
  async upsertSupplierRanking(@Body() data: UpsertSupplierRankingDto) {
    return this.ar.upsertSupplierRanking(data);
  }

  @Delete('supplier-rankings/:supplierId')
  @Roles(...arRoles)
  async deleteSupplierRanking(@Param('supplierId') supplierId: string) {
    return this.ar.deleteSupplierRanking(supplierId);
  }

  // ==================== REPLENISHMENT SUGGESTIONS ====================

  @Get('replenishment-suggestions')
  @Roles(...readRoles)
  async replenishmentSuggestions(
    @Query('urgency') urgency?: 'high' | 'medium' | 'low',
    @Query('minDaysOfSupply') minDaysOfSupply?: string,
    @Query('itemId') itemId?: string,
  ) {
    return this.ar.getReplenishmentSuggestions({
      urgency,
      minDaysOfSupply: minDaysOfSupply ? Number(minDaysOfSupply) : undefined,
      itemId,
    });
  }

  // ==================== DEMAND FORECASTING ====================

  @Post('demand-forecast')
  @Roles(...readRoles)
  async getDemandForecast(@Body() data: DemandForecastInputDto) {
    return this.ar.demandForecast(data);
  }

  @Post('demand-forecasts/bulk')
  @Roles(...readRoles)
  async getBulkDemandForecasts(@Body() data: { item_ids: string[]; horizon_months?: number }) {
    return this.ar.bulkDemandForecast(data.item_ids, data.horizon_months);
  }

  // ==================== DASHBOARD ====================

  @Get('dashboard')
  @Roles(...readRoles)
  async getReplenishmentDashboard() {
    return this.ar.getReplenishmentDashboard();
  }

  // ==================== POLICY ====================

  @Get('policy')
  @Roles(...arRoles)
  async getReplenishmentPolicy() {
    return this.ar.getReplenishmentPolicy();
  }

  @Patch('policy')
  @Roles(...arRoles)
  async updateReplenishmentPolicy(@Body() data: Partial<{
    auto_reorder_enabled?: boolean;
    season_aware?: boolean;
    lead_time_default_days?: number;
    min_order_value?: number;
  }>) {
    return this.ar.updateReplenishmentPolicy(data);
  }

  // ==================== AUTOMATION ====================

  @Post('run')
  @Roles(...arRoles)
  async runAutoReplenishment() {
    return this.ar.runAutoReplenishment();
  }

  @Get('history')
  @Roles(...readRoles)
  async getReplenishmentHistory(@Query('days') days?: string) {
    return this.ar.getReplenishmentHistory(days ? Number(days) : 30);
  }

  // ==================== BULK OPERATIONS ====================

  @Post('reorder-points/bulk-update')
  @Roles(...arRoles)
  async bulkUpdateReorderPoints(@Body() data: { updates: Array<{ id: string; data: Partial<{ min_quantity: number; max_quantity: number; reorder_quantity: number; lead_time_days: number; preferred_supplier_id: string; is_active: boolean; seasonality_adjustment: number; demand_forecast_months: number; }> }> }) {
    return this.ar.bulkUpdateReorderPoints(data.updates);
  }

  // ==================== SUPPLY CHAIN RISKS ====================

  @Get('supplier-risks')
  @Roles(...readRoles)
  async getSupplierRisks(
    @Query('days') days?: string,
    @Query('supplierId') supplierId?: string,
  ) {
    return this.ar.getSupplierRiskAssessment(
      days ? Number(days) : 30,
      supplierId,
    );
  }

  @Get('demand-supply-gap')
  @Roles(...readRoles)
  async getDemandSupplyGap(
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.ar.analyzeDemandSupplyGap(
      fromDate ? new Date(fromDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      toDate ? new Date(toDate) : new Date(),
    );
  }

  // ==================== PROCUREMENT INTELLIGENCE ====================

  @Get('procurement-intelligence')
  @Roles(...readRoles)
  async getProcurementIntelligence(
    @Query('days') days?: string,
  ) {
    return this.ar.getProcurementIntelligence(days ? Number(days) : 90);
  }

  // ==================== SUPPLIER PERFORMANCE ====================

  @Get('supplier-performance')
  @Roles(...readRoles)
  async listSupplierPerformance() {
    return this.ar.listSupplierPerformance();
  }

  // ==================== REPLENISHMENT ANALYSIS ====================

  @Get('replenishment-analysis/:itemId')
  @Roles(...readRoles)
  async getReplenishmentAnalysis(
    @Param('itemId') itemId: string,
  ) {
    return this.ar.getReplenishmentAnalysis(itemId);
  }
}

@Controller('api/v1/private/suppliers')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PrivateSuppliersController {
  constructor(private readonly ar: AutoReplenishmentService) {}

  @Get(':supplierId/performance')
  @Roles(...readRoles)
  async getSupplierPerformance(@Param('supplierId') supplierId: string) {
    return this.ar.getSupplierPerformance(supplierId);
  }
}