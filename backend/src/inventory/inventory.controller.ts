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
  Res,
  UseGuards,
  ParseUUIDPipe,
  BadRequestException,
} from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { InventoryReservationsService } from './inventory-reservations.service';
import { InventoryLotIssuesService } from './inventory-lot-issues.service';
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
  constructor(private readonly inventoryService: InventoryService,
    private readonly reservations: InventoryReservationsService,
    private readonly lotIssues: InventoryLotIssuesService) {}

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

  // Static routes MUST be registered before `items/:id`.
  @Get('items/low-stock')
  async getLowStock(@Req() req: any) {
    return this.inventoryService.getLowStockItems(
      undefined,
      this.getOrgId(req),
    );
  }

  @Get('items/export')
  async exportItems(
    @Query('warehouseId') warehouseId: string,
    @Query() query: any,
    @Req() req: any,
    @Res() res: any,
  ) {
    const result = await this.inventoryService.exportItemsCsv(
      this.getOrgId(req),
      warehouseId,
      {
        sku: query.sku,
        status: query.status,
        low_stock: query.lowStock === 'true',
      },
      this.getActorId(req),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader('X-Export-Count', String(result.count));
    res.setHeader('X-Export-Truncated', String(result.truncated));
    return res.send(result.content);
  }

  @Post('items/import/validate')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async validateItemsImport(@Body() body: any, @Req() req: any) {
    return this.inventoryService.validateItemsImport(
      this.getOrgId(req),
      body || {},
    );
  }

  @Post('items/import/commit')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async commitItemsImport(@Body() body: any, @Req() req: any) {
    return this.inventoryService.commitItemsImport(
      this.getOrgId(req),
      body || {},
      this.getActorId(req),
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

  @Get('movements/export')
  async exportMovements(
    @Query() query: any,
    @Req() req: any,
    @Res() res: any,
  ) {
    const result = await this.inventoryService.exportMovementsCsv(
      this.getOrgId(req),
      {
        warehouse_id: query.warehouseId,
        item_id: query.itemId,
        movement_type: query.type,
        start_date: optionalDate(query.startDate, 'startDate'),
        end_date: optionalDate(query.endDate, 'endDate'),
      },
      this.getActorId(req),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader('X-Export-Count', String(result.count));
    res.setHeader('X-Export-Truncated', String(result.truncated));
    return res.send(result.content);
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

  @Get('items/:itemId/lot-issues') @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  listLotIssues(@Param('itemId', ParseUUIDPipe) itemId: string, @Req() req: any, @Query('page') page?: string) {
    return this.lotIssues.list(this.getOrgId(req), itemId, parseBoundedInt(page, 1, 1, 100000));
  }
  @Get('items/:itemId/lots/:lotId/trace') @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  traceLot(@Param('itemId', ParseUUIDPipe) itemId: string, @Param('lotId', ParseUUIDPipe) lotId: string, @Req() req: any) {
    return this.lotIssues.trace(this.getOrgId(req), itemId, lotId);
  }
  @Get('items/:itemId/lots/:lotId/trace/:section') @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  traceLotPage(@Param('itemId', ParseUUIDPipe) itemId: string, @Param('lotId', ParseUUIDPipe) lotId: string,
    @Param('section') section: string, @Req() req: any, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.lotIssues.tracePage(this.getOrgId(req), itemId, lotId, section,
      parseBoundedInt(page, 1, 1, 100000), parseBoundedInt(limit, 100, 1, 100));
  }
  @Get('items/:itemId/reservations/:reservationId/fulfillments') @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  reservationFulfillments(@Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('reservationId', ParseUUIDPipe) reservationId: string, @Req() req: any, @Query('page') page?: string) {
    return this.lotIssues.fulfillments(this.getOrgId(req), itemId, reservationId, parseBoundedInt(page, 1, 1, 100000));
  }
  @Post('items/:itemId/reservations/:reservationId/fulfill') @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  fulfillUntracked(@Param('itemId', ParseUUIDPipe) itemId: string, @Param('reservationId', ParseUUIDPipe) reservationId: string,
    @Req() req: any, @Body() body: any) {
    return this.lotIssues.fulfillUntracked(this.getOrgId(req), itemId, reservationId, this.getActorId(req), body);
  }
  @Post('items/:itemId/lot-issues') @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  issueLot(@Param('itemId', ParseUUIDPipe) itemId: string, @Req() req: any, @Body() body: any) {
    return this.lotIssues.issue(this.getOrgId(req), itemId, this.getActorId(req), body);
  }
  @Post('items/:itemId/lot-disposals') @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  disposeLot(@Param('itemId', ParseUUIDPipe) itemId: string, @Req() req: any, @Body() body: any) {
    return this.lotIssues.dispose(this.getOrgId(req), itemId, this.getActorId(req), body);
  }
  @Post('items/:itemId/lot-issues/:issueId/reverse') @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  reverseLotIssue(@Param('itemId', ParseUUIDPipe) itemId: string, @Param('issueId', ParseUUIDPipe) issueId: string,
    @Req() req: any, @Body() body: any) {
    return this.lotIssues.reverse(this.getOrgId(req), itemId, issueId, this.getActorId(req), body.reason, body.physical_stock_confirmed);
  }

  // ============================================================
  // Stock Reservation
  // ============================================================

  @Get('items/:itemId/reservations')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async listReservations(@Param('itemId', ParseUUIDPipe) itemId: string, @Req() req: any,
    @Query('page') page?: string) {
    return this.reservations.list(this.getOrgId(req), itemId, Number(page) || 1);
  }

  @Get('items/:itemId/reservations/:id/releases')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async reservationReleases(@Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('id', ParseUUIDPipe) id: string, @Req() req: any, @Query('page') page?: string) {
    return this.reservations.releases(this.getOrgId(req), itemId, id, Number(page) || 1);
  }

  @Post('items/:itemId/reservations/claim-legacy')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async claimLegacyReservation(@Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: { quantity: number; reference: string; reference_type: string }, @Req() req: any) {
    requireFields(body, ['quantity', 'reference', 'reference_type']);
    return this.reservations.reserve(this.getOrgId(req), itemId,
      requireNumber(body.quantity, 'quantity', { min: 0.0001, required: true }),
      body.reference, body.reference_type, this.getActorId(req), true);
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
    return this.reservations.reserve(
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
    @Body() body: { quantity: number; reference: string; reference_type?: string; request_id?: string },
    @Req() req: any,
  ) {
    requireFields(body, ['quantity', 'reference']);
    const quantity = requireNumber(body.quantity, 'quantity', {
      min: 0.0001,
      required: true,
    });
    return this.reservations.release(
      this.getOrgId(req),
      itemId,
      quantity,
      requireString(body.reference, 'reference', {
        max: 200,
        required: true,
      }),
      this.getActorId(req),
        body.reference_type,
        body.request_id,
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

  @Post('transfers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createTransfer(@Body() body: any, @Req() req: any) {
    return this.inventoryService.createTransferOrder(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  @Get('transfers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async listTransfers(@Req() req: any, @Query('page') page?: string) {
    return this.inventoryService.listTransferOrders(this.getOrgId(req), Number(page) || 1);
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
