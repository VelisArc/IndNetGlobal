import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('api/v1/private/inventory')
@UseGuards(JwtAuthGuard)
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  private getOrgId(@Req() req: any): string {
    return req.user.organization_id;
  }

  private getActorId(@Req() req: any): string {
    return req.user.id;
  }

  // ============================================================
  // Warehouse Operations
  // ============================================================

  @Post('warehouses')
  async createWarehouse(@Body() body: any, @Req() req: any) {
    return this.inventoryService.createWarehouse(
      { ...body, organization_id: this.getOrgId(req) },
      this.getActorId(req),
    );
  }

  @Get('warehouses')
  async getWarehouses(@Req() req: any) {
    return this.inventoryService.getWarehouses(this.getOrgId(req));
  }

  @Get('warehouses/:id')
  async getWarehouse(@Param('id', ParseUUIDPipe) id: string) {
    return this.inventoryService.getWarehouse(id);
  }

  @Put('warehouses/:id')
  async updateWarehouse(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.inventoryService.updateWarehouse(
      id,
      body,
      this.getActorId(req),
    );
  }

  @Delete('warehouses/:id')
  async deleteWarehouse(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.inventoryService.deleteWarehouse(id, this.getActorId(req));
    return { message: 'Warehouse deleted successfully' };
  }

  @Get('warehouses/:id/summary')
  async getWarehouseStockSummary(@Param('id', ParseUUIDPipe) id: string) {
    return this.inventoryService.getWarehouseStockSummary(id);
  }

  // ============================================================
  // Inventory Item Operations
  // ============================================================

  @Post('items')
  async addItem(@Body() body: any, @Req() req: any) {
    return this.inventoryService.addInventoryItem(body, this.getActorId(req));
  }

  @Get('items')
  async getItems(
    @Query('warehouseId') warehouseId: string,
    @Query() query: any,
  ) {
    return this.inventoryService.getInventoryItems(warehouseId, {
      sku: query.sku,
      status: query.status,
      product_id: query.productId,
      low_stock: query.lowStock === 'true',
    });
  }

  @Get('items/:id')
  async getItem(@Param('id', ParseUUIDPipe) id: string) {
    return this.inventoryService.getInventoryItemById(id);
  }

  @Put('items/:id')
  async updateItem(@Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.inventoryService.updateInventoryItem(id, body);
  }

  @Delete('items/:id')
  async deleteItem(@Param('id', ParseUUIDPipe) id: string) {
    await this.inventoryService.deleteInventoryItem(id);
    return { message: 'Inventory item deleted successfully' };
  }

  @Get('items/low-stock')
  async getLowStock(@Req() req: any) {
    return this.inventoryService.getLowStockItems(
      undefined,
      this.getOrgId(req),
    );
  }

  @Get('valuation/:warehouseId')
  async getValuation(@Param('warehouseId', ParseUUIDPipe) warehouseId: string) {
    return this.inventoryService.getStockValuation(warehouseId);
  }

  // ============================================================
  // Stock Movement Operations
  // ============================================================

  @Post('movements')
  async recordMovement(@Body() body: any, @Req() req: any) {
    return this.inventoryService.recordStockMovement(
      body,
      this.getActorId(req),
    );
  }

  @Get('movements')
  async getMovements(@Query() query: any) {
    return this.inventoryService.getStockMovements({
      warehouse_id: query.warehouseId,
      item_id: query.itemId,
      movement_type: query.type,
      reference: query.reference,
      start_date: query.startDate ? new Date(query.startDate) : undefined,
      end_date: query.endDate ? new Date(query.endDate) : undefined,
    });
  }

  // ============================================================
  // Stock Adjustment Operations
  // ============================================================

  @Post('adjustments')
  async createAdjustment(@Body() body: any, @Req() req: any) {
    return this.inventoryService.createStockAdjustment(
      body,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Lot/Batch Tracking
  // ============================================================

  @Post('lots')
  async createLot(@Body() body: any, @Req() req: any) {
    return this.inventoryService.createLot(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  @Get('items/:itemId/lots')
  async getLots(@Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.inventoryService.getLots(
      this.getOrgId({ user: {} } as any),
      itemId,
    );
  }

  @Get('lots/expiring')
  async getExpiringLots(@Req() req: any, @Query('days') days?: string) {
    return this.inventoryService.getExpiringLots(
      this.getOrgId(req),
      days ? parseInt(days, 10) : 30,
    );
  }

  // ============================================================
  // Stock Reservation
  // ============================================================

  @Post('items/:itemId/reserve')
  async reserve(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body()
    body: { quantity: number; reference: string; reference_type: string },
    @Req() req: any,
  ) {
    return this.inventoryService.reserveStock(
      this.getOrgId(req),
      itemId,
      body.quantity,
      body.reference,
      body.reference_type,
      this.getActorId(req),
    );
  }

  @Post('items/:itemId/release-reservation')
  async releaseReservation(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: { quantity: number; reference: string },
    @Req() req: any,
  ) {
    return this.inventoryService.releaseReservation(
      this.getOrgId(req),
      itemId,
      body.quantity,
      body.reference,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Cycle Count
  // ============================================================

  @Post('cycle-counts')
  async createCycleCount(@Body() body: any, @Req() req: any) {
    return this.inventoryService.createCycleCount(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Reorder, ABC, Aging, Turnover
  // ============================================================

  @Get('reorder-suggestions')
  async reorderSuggestions(@Req() req: any) {
    return this.inventoryService.getReorderSuggestions(this.getOrgId(req));
  }

  @Get('abc-analysis')
  async abcAnalysis(@Req() req: any, @Query('days') days?: string) {
    return this.inventoryService.performAbcAnalysis(
      this.getOrgId(req),
      days ? parseInt(days, 10) : 90,
    );
  }

  @Get('aging-report')
  async agingReport(@Req() req: any) {
    return this.inventoryService.getStockAgingReport(this.getOrgId(req));
  }

  @Get('turnover')
  async turnover(@Req() req: any, @Query('days') days?: string) {
    return this.inventoryService.getInventoryTurnover(
      this.getOrgId(req),
      days ? parseInt(days, 10) : 365,
    );
  }

  // ============================================================
  // Multi-warehouse Transfer
  // ============================================================

  @Post('transfers')
  async createTransfer(@Body() body: any, @Req() req: any) {
    return this.inventoryService.createTransferOrder(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  @Post('transfers/:transferId/receive')
  async receiveTransfer(
    @Param('transferId', ParseUUIDPipe) transferId: string,
    @Req() req: any,
  ) {
    return this.inventoryService.receiveTransferOrder(
      this.getOrgId(req),
      transferId,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Bulk
  // ============================================================

  @Post('items/bulk-update')
  async bulkUpdate(
    @Body() body: { item_ids: string[]; update: Record<string, any> },
    @Req() req: any,
  ) {
    return this.inventoryService.bulkUpdateItems(
      this.getOrgId(req),
      body.item_ids,
      body.update,
      this.getActorId(req),
    );
  }

  @Post('warehouses/:warehouseId/items/bulk')
  async bulkCreate(
    @Param('warehouseId', ParseUUIDPipe) warehouseId: string,
    @Body() body: { items: any[] },
    @Req() req: any,
  ) {
    return this.inventoryService.bulkCreateItems(
      this.getOrgId(req),
      warehouseId,
      body.items,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Stock Alerts
  // ============================================================

  @Get('alerts')
  async getAlerts(@Req() req: any) {
    return this.inventoryService.getStockAlerts(this.getOrgId(req));
  }
}
