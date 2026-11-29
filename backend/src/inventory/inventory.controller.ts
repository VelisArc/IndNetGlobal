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
  BadRequestException,
} from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { optionalDate, parseBoundedInt } from '../utils/validation.util';
import {
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

@Controller('api/v1/private/inventory')
@UseGuards(JwtAuthGuard, RolesGuard)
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
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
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
  async getWarehouse(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.inventoryService.getWarehouse(id, this.getOrgId(req));
  }

  @Put('warehouses/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updateWarehouse(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.inventoryService.updateWarehouse(
      id,
      body,
      this.getActorId(req),
      this.getOrgId(req),
    );
  }

  @Delete('warehouses/:id')
  @Roles(Role.ORG_ADMIN)
  async deleteWarehouse(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.inventoryService.deleteWarehouse(
      id,
      this.getActorId(req),
      this.getOrgId(req),
    );
    return { message: 'Warehouse deleted successfully' };
  }

  @Get('warehouses/:id/summary')
  async getWarehouseStockSummary(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.inventoryService.getWarehouseStockSummary(
      id,
      this.getOrgId(req),
    );
  }

  // ============================================================
  // Inventory Item Operations
  // ============================================================

  @Post('items')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async addItem(@Body() body: any, @Req() req: any) {
    return this.inventoryService.addInventoryItem(
      body,
      this.getActorId(req),
      this.getOrgId(req),
    );
  }

  @Get('items')
  @ApiQuery({
    name: 'warehouseId',
    required: false,
    type: String,
    description:
      'Restrict to one warehouse. Omit to list items across every warehouse in the workspace.',
  })
  async getItems(
    @Query('warehouseId') warehouseId: string,
    @Query() query: any,
    @Req() req: any,
  ) {
    return this.inventoryService.getInventoryItems(
      warehouseId,
      {
        sku: query.sku,
        status: query.status,
        product_id: query.productId,
        low_stock: query.lowStock === 'true',
      },
      this.getOrgId(req),
    );
  }

  // Static route MUST be registered before `items/:id`.
  @Get('items/low-stock')
  async getLowStock(@Req() req: any) {
    return this.inventoryService.getLowStockItems(
      undefined,
      this.getOrgId(req),
    );
  }

  @Get('items/:id')
  async getItem(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.inventoryService.getInventoryItemById(id, this.getOrgId(req));
  }

  @Put('items/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updateItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.inventoryService.updateInventoryItem(
      id,
      body,
      this.getOrgId(req),
    );
  }

  @Delete('items/:id')
  @Roles(Role.ORG_ADMIN)
  async deleteItem(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    await this.inventoryService.deleteInventoryItem(id, this.getOrgId(req));
    return { message: 'Inventory item deleted successfully' };
  }

  @Get('valuation-report')
  async getValuationReport(@Req() req: any) {
    return this.inventoryService.getValuationReport(this.getOrgId(req));
  }

  @Get('valuation/:warehouseId')
  async getValuation(
    @Param('warehouseId', ParseUUIDPipe) warehouseId: string,
    @Req() req: any,
  ) {
    return this.inventoryService.getStockValuation(
      warehouseId,
      this.getOrgId(req),
    );
  }

  // ============================================================
  // Stock Movement Operations
  // ============================================================

  @Post('movements')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async recordMovement(@Body() body: any, @Req() req: any) {
    return this.inventoryService.recordStockMovement(
      body,
      this.getActorId(req),
      this.getOrgId(req),
    );
  }

  @Get('movements')
  async getMovements(@Query() query: any, @Req() req: any) {
    return this.inventoryService.getStockMovements(
      {
        warehouse_id: query.warehouseId,
        item_id: query.itemId,
        movement_type: query.type,
        reference: query.reference,
        start_date: optionalDate(query.startDate, 'startDate'),
        end_date: optionalDate(query.endDate, 'endDate'),
      },
      this.getOrgId(req),
    );
  }

  // ============================================================
  // Stock Adjustment Operations
  // ============================================================

  @Post('adjustments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createAdjustment(@Body() body: any, @Req() req: any) {
    return this.inventoryService.createStockAdjustment(
      body,
      this.getActorId(req),
      this.getOrgId(req),
    );
  }

  // ============================================================
  // Lot/Batch Tracking
  // ============================================================

  @Get('lots')
  async listAllLots(@Req() req: any) {
    return this.inventoryService.listAllLots(this.getOrgId(req));
  }

  @Post('lots')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createLot(@Body() body: any, @Req() req: any) {
    return this.inventoryService.createLot(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  @Get('lots/expiring')
  async getExpiringLots(@Req() req: any, @Query('days') days?: string) {
    return this.inventoryService.getExpiringLots(
      this.getOrgId(req),
      parseBoundedInt(days, 30, 1, 3650),
    );
  }

  @Get('items/:itemId/lots')
  async getLots(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Req() req: any,
  ) {
    return this.inventoryService.getLots(this.getOrgId(req), itemId);
  }

  // ============================================================
  // Stock Reservation
  // ============================================================

  @Get('reservations')
  async listReservations(@Req() req: any) {
    return this.inventoryService.listReservedItems(this.getOrgId(req));
  }

  @Post('items/:itemId/reserve')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async reserve(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body()
    body: { quantity: number; reference: string; reference_type: string },
    @Req() req: any,
  ) {
    requireFields(body, ['quantity', 'reference', 'reference_type']);
    const quantity = requireNumber(body.quantity, 'quantity', {
      min: 0.0001,
      required: true,
    });
    return this.inventoryService.reserveStock(
      this.getOrgId(req),
      itemId,
      quantity,
      requireString(body.reference, 'reference', {
        max: 200,
        required: true,
      }),
      requireString(body.reference_type, 'reference_type', {
        max: 50,
        required: true,
      }),
      this.getActorId(req),
    );
  }

  @Post('items/:itemId/release-reservation')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async releaseReservation(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: { quantity: number; reference: string },
    @Req() req: any,
  ) {
    requireFields(body, ['quantity', 'reference']);
    const quantity = requireNumber(body.quantity, 'quantity', {
      min: 0.0001,
      required: true,
    });
    return this.inventoryService.releaseReservation(
      this.getOrgId(req),
      itemId,
      quantity,
      requireString(body.reference, 'reference', {
        max: 200,
        required: true,
      }),
      this.getActorId(req),
    );
  }

  // ============================================================
  // Cycle Count
  // ============================================================

  @Post('cycle-counts')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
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
      parseBoundedInt(days, 90, 1, 3650),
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
      parseBoundedInt(days, 365, 1, 3650),
    );
  }

  // ============================================================
  // Multi-warehouse Transfer
  // ============================================================

  @Get('transfers')
  async listTransfers(@Req() req: any) {
    return this.inventoryService.listTransferOrders(this.getOrgId(req));
  }

  @Post('transfers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createTransfer(@Body() body: any, @Req() req: any) {
    return this.inventoryService.createTransferOrder(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  @Post('transfers/:transferId/receive')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async receiveTransfer(
    // Transfer ids are human-readable (TR-<timestamp>), not UUIDs.
    @Param('transferId') transferId: string,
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
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async bulkUpdate(
    @Body() body: { item_ids: string[]; update: Record<string, any> },
    @Req() req: any,
  ) {
    if (!Array.isArray(body?.item_ids) || body.item_ids.length === 0) {
      throw new BadRequestException('item_ids must be a non-empty array');
    }
    if (body.item_ids.length > 500) {
      throw new BadRequestException('A maximum of 500 items is allowed');
    }
    if (
      !body?.update ||
      typeof body.update !== 'object' ||
      Array.isArray(body.update) ||
      Object.keys(body.update).length === 0
    ) {
      throw new BadRequestException('update must be a non-empty object');
    }
    return this.inventoryService.bulkUpdateItems(
      this.getOrgId(req),
      body.item_ids,
      body.update,
      this.getActorId(req),
    );
  }

  @Post('warehouses/:warehouseId/items/bulk')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async bulkCreate(
    @Param('warehouseId', ParseUUIDPipe) warehouseId: string,
    @Body() body: { items: any[] },
    @Req() req: any,
  ) {
    requireFields(body, ['items']);
    if (!Array.isArray(body.items)) {
      throw new BadRequestException('items must be an array');
    }
    if (body.items.length > 500) {
      throw new BadRequestException('A maximum of 500 items is allowed');
    }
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
