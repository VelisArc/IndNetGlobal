import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  UsePipes,
  UseInterceptors,
  ValidationPipe,
  ParseUUIDPipe,
  HttpException,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { ProcurementService } from './procurement.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role, SearchQueryDto } from '../auth/dto/login.dto';
import { FeatureFlagGuard } from '../platform-flags/feature-flag.guard';
import { RequiresFeatureFlag } from '../platform-flags/feature-flag.decorator';
import { Idempotent } from '../idempotency/idempotent.decorator';
import { IdempotencyInterceptor } from '../idempotency/interceptors/idempotency.interceptor';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import {
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';

@Controller('api/v1/private/procurement')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class ProcurementController {
  constructor(private readonly procurementService: ProcurementService) {}

  private retiredQuoteRequestWorkflow(): never {
    throw new HttpException(
      'Legacy quote request workflow has been retired. Use Product Inquiries and Supplier Quotes for sourcing.',
      HttpStatus.GONE,
    );
  }

  private getOrgId(@Req() req: any): string {
    return req.user.organization_id;
  }

  private getActorId(@Req() req: any): string {
    return req.user.id;
  }

  // ============================================================
  // Blueprints
  // ============================================================

  @Post('blueprints')
  @UseGuards(FeatureFlagGuard)
  @RequiresFeatureFlag('rfq_attachments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER)
  async createBlueprint(@Body() dto: any, @Req() req: any) {
    return this.procurementService.createBlueprint(
      this.getOrgId(req),
      dto,
      this.getActorId(req),
    );
  }

  @Get('blueprints')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async listBlueprints(@Req() req: any) {
    return this.procurementService.listBlueprints(this.getOrgId(req));
  }

  @Get('blueprints/:id')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getBlueprint(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.procurementService.getBlueprint(this.getOrgId(req), id);
  }

  @Put('blueprints/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updateBlueprint(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.procurementService.updateBlueprint(
      this.getOrgId(req),
      id,
      dto,
      this.getActorId(req),
    );
  }

  @Delete('blueprints/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async deleteBlueprint(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.procurementService.deleteBlueprint(
      this.getOrgId(req),
      id,
      this.getActorId(req),
    );
    return { success: true };
  }

  // ============================================================
  // BOM Items
  // ============================================================

  @Post('blueprints/:blueprintId/bom-items')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async addBomItem(
    @Param('blueprintId', ParseUUIDPipe) blueprintId: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.procurementService.addBomItem(
      this.getOrgId(req),
      blueprintId,
      dto,
      this.getActorId(req),
    );
  }

  @Get('blueprints/:blueprintId/bom-items')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async getBomItemsForBlueprint(
    @Param('blueprintId', ParseUUIDPipe) blueprintId: string,
    @Req() req: any,
  ) {
    return this.procurementService.getBomItems(this.getOrgId(req), blueprintId);
  }

  // Single BOM item lookup. The blueprint-scoped list route above remains the
  // canonical way to fetch all items; this route is item-id based, matching
  // DELETE and the supplier-matches routes below.
  @Get('bom-items/:bomItemId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async getBomItem(
    @Param('bomItemId', ParseUUIDPipe) bomItemId: string,
    @Req() req: any,
  ) {
    return this.procurementService.getBomItem(this.getOrgId(req), bomItemId);
  }

  @Delete('bom-items/:bomItemId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async deleteBomItem(
    @Param('bomItemId', ParseUUIDPipe) bomItemId: string,
    @Req() req: any,
  ) {
    await this.procurementService.deleteBomItem(
      this.getOrgId(req),
      bomItemId,
      this.getActorId(req),
    );
    return { success: true };
  }

  // ============================================================
  // Supplier Matching
  // ============================================================

  @Post('bom-items/:bomItemId/supplier-matches')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async addSupplierMatch(
    @Param('bomItemId', ParseUUIDPipe) bomItemId: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.procurementService.addSupplierMatch(
      this.getOrgId(req),
      bomItemId,
      dto,
      this.getActorId(req),
    );
  }

  @Get('bom-items/:bomItemId/supplier-matches')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async getSupplierMatches(
    @Param('bomItemId', ParseUUIDPipe) bomItemId: string,
    @Req() req: any,
  ) {
    return this.procurementService.getSupplierMatches(
      this.getOrgId(req),
      bomItemId,
    );
  }

  // ============================================================
  // Suppliers
  // ============================================================

  @Get('supplier-profile')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getSupplierProfile(@Req() req: any) {
    return this.procurementService.getSupplierProfile(this.getOrgId(req));
  }

  @Put('supplier-profile')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async upsertSupplierProfile(@Body() body: any, @Req() req: any) {
    if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
      throw new BadRequestException(
        'At least one supplier profile field is required',
      );
    }
    return this.procurementService.upsertSupplierProfile(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  @Get('suppliers')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async listSuppliers(@Req() req: any) {
    return this.procurementService.listSuppliers(this.getOrgId(req));
  }

  // ============================================================
  // Retired legacy quote request workflow
  // ============================================================

  @Post('quote-requests')
  @ApiExcludeEndpoint()
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createQuoteRequest(@Body() dto: any, @Req() req: any) {
    return this.retiredQuoteRequestWorkflow();
  }

  @Get('quote-requests')
  @ApiExcludeEndpoint()
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async listQuoteRequests(@Req() req: any) {
    return this.retiredQuoteRequestWorkflow();
  }

  @Post('quote-requests/:rfqId/send')
  @ApiExcludeEndpoint()
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async sendQuoteRequest(
    @Param('rfqId', ParseUUIDPipe) rfqId: string,
    @Body() body: { supplier_ids?: string[] },
    @Req() req: any,
  ) {
    return this.retiredQuoteRequestWorkflow();
  }

  // ============================================================
  // Quotes
  // ============================================================

  @Post('quotes')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async submitQuote(@Body() dto: any, @Req() req: any) {
    return this.procurementService.submitQuote(
      this.getOrgId(req),
      dto,
      this.getActorId(req),
    );
  }

  @Get('quote-requests/:rfqId/quotes')
  @ApiExcludeEndpoint()
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async listQuotesForRfq(
    @Param('rfqId', ParseUUIDPipe) rfqId: string,
    @Req() req: any,
  ) {
    return this.retiredQuoteRequestWorkflow();
  }

  @Get('quotes')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async listQuotes(@Req() req: any) {
    return this.procurementService.listQuotes(this.getOrgId(req));
  }

  @Get('quotes/:id')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getQuote(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.procurementService.getQuote(this.getOrgId(req), id);
  }

  @Get('quote-requests/:rfqId/compare')
  @ApiExcludeEndpoint()
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async compareQuotes(
    @Param('rfqId', ParseUUIDPipe) rfqId: string,
    @Req() req: any,
  ) {
    return this.retiredQuoteRequestWorkflow();
  }

  @Post('quotes/:id/accept')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async acceptQuote(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.procurementService.acceptQuote(
      this.getOrgId(req),
      id,
      this.getActorId(req),
    );
  }

  @Post('quotes/:id/reject')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async rejectQuote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
    @Req() req: any,
  ) {
    // Inline object bodies bypass the ValidationPipe; reject non-string
    // reasons before they reach the persistence layer.
    if (body?.reason !== undefined) {
      requireString(body.reason, 'reason', { max: 2000 });
    }
    return this.procurementService.rejectQuote(
      this.getOrgId(req),
      id,
      body.reason,
      this.getActorId(req),
    );
  }

  @Put('quotes/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async updateQuote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.procurementService.updateQuote(
      this.getOrgId(req),
      id,
      dto,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Approvals
  // ============================================================

  @Post('approvals')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async requestApproval(@Body() dto: any, @Req() req: any) {
    return this.procurementService.requestApproval(
      this.getOrgId(req),
      dto,
      this.getActorId(req),
    );
  }

  @Get('approvals')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async listApprovals(@Query('status') status: string, @Req() req: any) {
    return this.procurementService.listApprovals(this.getOrgId(req), status);
  }

  @Post('approvals/:id/decision')
  @Roles(Role.ORG_ADMIN, Role.APPROVER)
  async decideApproval(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    requireFields(dto, ['status']);
    return this.procurementService.decideApproval(
      this.getOrgId(req),
      id,
      dto,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Approval Policies
  // ============================================================

  @Post('approval-policies')
  @Roles(Role.ORG_ADMIN)
  async createApprovalPolicy(@Body() dto: any, @Req() req: any) {
    return this.procurementService.createApprovalPolicy(
      this.getOrgId(req),
      dto,
      this.getActorId(req),
    );
  }

  @Get('approval-policies')
  @Roles(Role.ORG_ADMIN)
  async getApprovalPolicies(@Req() req: any) {
    return this.procurementService.getApprovalPolicies(this.getOrgId(req));
  }

  // ============================================================
  // Purchase Orders
  // ============================================================

  /**
   * Raises a purchase order from an accepted quote.
   *
   * The route is idempotent: raising a PO twice from the same quote is a
   * duplicate commitment to a supplier, so a retried request with the same
   * `Idempotency-Key` replays the original order instead of raising a
   * second one.
   */
  @Post('purchase-orders/from-quote')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @Idempotent({ resourceType: 'purchase_order' })
  @UseInterceptors(IdempotencyInterceptor)
  async createPoFromQuote(@Body() dto: any, @Req() req: any) {
    return this.procurementService.createPoFromQuote(
      this.getOrgId(req),
      dto,
      this.getActorId(req),
    );
  }

  @Get('purchase-orders')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async listPos(@Req() req: any) {
    return this.procurementService.listPos(this.getOrgId(req));
  }

  @Get('purchase-orders/:id')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getPoDetails(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    // Suppliers may read POs addressed to them, in addition to buyers.
    return this.procurementService.getPoDetails(this.getOrgId(req), id, true);
  }

  @Put('purchase-orders/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updatePo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.procurementService.updatePo(
      this.getOrgId(req),
      id,
      dto,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Shipments
  // ============================================================

  @Post('shipments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createShipment(@Body() dto: any, @Req() req: any) {
    return this.procurementService.createShipment(
      this.getOrgId(req),
      dto,
      this.getActorId(req),
    );
  }

  @Post('shipments/:shipmentId/items')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async addShipmentItem(
    @Param('shipmentId', ParseUUIDPipe) shipmentId: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.procurementService.addShipmentItem(
      this.getOrgId(req),
      shipmentId,
      dto,
      this.getActorId(req),
    );
  }

  @Get('shipments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async getShipments(@Req() req: any, @Query('poId') poId?: string) {
    return this.procurementService.getShipments(this.getOrgId(req), poId);
  }

  // ============================================================
  // Deliveries
  // ============================================================

  @Post('deliveries')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async recordDelivery(@Body() dto: any, @Req() req: any) {
    return this.procurementService.recordDelivery(
      this.getOrgId(req),
      dto,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Budgets
  // ============================================================

  @Post('budgets')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createBudget(@Body() body: any, @Req() req: any) {
    return this.procurementService.createBudget(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  @Get('budgets')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async listBudgets(@Req() req: any) {
    return this.procurementService.listBudgets(this.getOrgId(req));
  }

  @Get('budgets/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async getBudget(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.procurementService.getBudget(this.getOrgId(req), id);
  }

  @Put('budgets/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updateBudget(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.procurementService.updateBudget(
      this.getOrgId(req),
      id,
      body,
      this.getActorId(req),
    );
  }

  @Post('budgets/check')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async checkBudget(
    @Body() body: { amount: number; cost_center_id?: string },
    @Req() req: any,
  ) {
    const amount = requireNumber(body?.amount, 'amount', {
      required: true,
      min: 0,
    });
    return this.procurementService.checkBudgetAvailability(
      this.getOrgId(req),
      amount,
      body?.cost_center_id,
    );
  }

  // ============================================================
  // Cost Centers
  // ============================================================

  @Post('cost-centers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createCostCenter(@Body() body: any, @Req() req: any) {
    return this.procurementService.createCostCenter(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  @Get('cost-centers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async listCostCenters(@Req() req: any) {
    return this.procurementService.listCostCenters(this.getOrgId(req));
  }

  // ============================================================
  // Blanket / Contract POs
  // ============================================================

  @Post('purchase-orders/blanket')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createBlanketPo(@Body() body: any, @Req() req: any) {
    return this.procurementService.createBlanketPo(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  @Post('purchase-orders/:blanketPoId/release')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async releaseBlanketPo(
    @Param('blanketPoId', ParseUUIDPipe) blanketPoId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.procurementService.releaseFromBlanket(
      this.getOrgId(req),
      blanketPoId,
      body,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Standing Supplier Rate Contracts
  // ============================================================

  @Get('contracts')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async listRateContracts(
    @Query('status') status: string,
    @Query('q') q: string,
    @Req() req: any,
  ) {
    return this.procurementService.listRateContracts(this.getOrgId(req), {
      status,
      q,
    });
  }

  @Post('contracts')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createRateContract(@Body() body: any, @Req() req: any) {
    return this.procurementService.createRateContract(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  @Get('contracts/summary')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async rateContractSummary(@Req() req: any) {
    return this.procurementService.getRateContractSummary(this.getOrgId(req));
  }

  @Get('contracts/:id')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getRateContract(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.procurementService.getRateContract(this.getOrgId(req), id);
  }

  @Patch('contracts/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updateRateContract(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.procurementService.updateRateContract(
      this.getOrgId(req),
      id,
      body,
      this.getActorId(req),
    );
  }

  @Post('contracts/:id/status')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updateRateContractStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: any },
    @Req() req: any,
  ) {
    return this.procurementService.updateRateContractStatus(
      this.getOrgId(req),
      id,
      body?.status,
      this.getActorId(req),
    );
  }

  @Post('contracts/:id/create-po')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createPoFromRateContract(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.procurementService.createPoFromRateContract(
      this.getOrgId(req),
      id,
      body,
      this.getActorId(req),
    );
  }

  // ============================================================
  // PO Lifecycle
  // ============================================================

  @Post('purchase-orders/:id/acknowledge')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async acknowledgePo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.procurementService.acknowledgePo(
      this.getOrgId(req),
      id,
      body,
      this.getActorId(req),
    );
  }

  @Post('purchase-orders/:id/cancel')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async cancelPo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    requireFields(body, ['reason']);
    return this.procurementService.cancelPo(
      this.getOrgId(req),
      id,
      body.reason,
      this.getActorId(req),
    );
  }

  @Post('purchase-orders/:id/close')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async closePo(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.procurementService.closePo(
      this.getOrgId(req),
      id,
      this.getActorId(req),
    );
  }

  @Post('purchase-orders/bulk-status')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async bulkUpdatePoStatus(
    @Body() body: { po_ids: string[]; status: string },
    @Req() req: any,
  ) {
    if (!Array.isArray(body?.po_ids) || body.po_ids.length === 0) {
      throw new BadRequestException('po_ids must be a non-empty array');
    }
    if (body.po_ids.length > 200) {
      throw new BadRequestException(
        'A maximum of 200 purchase orders is allowed',
      );
    }
    return this.procurementService.bulkUpdatePoStatus(
      this.getOrgId(req),
      body.po_ids,
      requireString(body?.status, 'status', { required: true, max: 40 }),
      this.getActorId(req),
    );
  }

  // ============================================================
  // 3-Way Match
  // ============================================================

  @Get('purchase-orders/:id/three-way-match')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async threeWayMatch(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.procurementService.performThreeWayMatch(
      this.getOrgId(req),
      id,
      this.getActorId(req),
    );
  }

  @Post('purchase-orders/from-replenishment')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createPoFromReplenishment(@Body() body: any, @Req() req: any) {
    return this.procurementService.createPoFromReplenishment(
      this.getOrgId(req),
      body,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Supplier Scorecard & Blacklist
  // ============================================================

  @Get('suppliers/:supplierId/scorecard')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async getSupplierScorecard(
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Req() req: any,
  ) {
    return this.procurementService.getSupplierScorecard(
      this.getOrgId(req),
      supplierId,
    );
  }

  @Get('suppliers/blacklist')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async listBlacklistedSuppliers(@Req() req: any) {
    return this.procurementService.listBlacklistedSuppliers(this.getOrgId(req));
  }

  @Post('suppliers/:supplierId/blacklist')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async blacklistSupplier(
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    return this.procurementService.blacklistSupplier(
      this.getOrgId(req),
      supplierId,
      body.reason,
      this.getActorId(req),
    );
  }

  @Delete('suppliers/:supplierId/blacklist')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async unblacklistSupplier(
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Req() req: any,
  ) {
    return this.procurementService.unblacklistSupplier(
      this.getOrgId(req),
      supplierId,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Approval Delegation & Escalation
  // ============================================================

  @Post('approvals/:id/delegate')
  @Roles(Role.ORG_ADMIN, Role.APPROVER)
  async delegateApproval(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { delegate_to_user_id: string },
    @Req() req: any,
  ) {
    requireFields(body, ['delegate_to_user_id']);
    requireUuid(body.delegate_to_user_id, 'delegate_to_user_id');
    return this.procurementService.delegateApproval(
      this.getOrgId(req),
      id,
      body.delegate_to_user_id,
      this.getActorId(req),
    );
  }

  @Post('approvals/:id/escalate')
  @Roles(Role.ORG_ADMIN, Role.APPROVER)
  async escalateApproval(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    requireFields(body, ['reason']);
    return this.procurementService.escalateApproval(
      this.getOrgId(req),
      id,
      body.reason,
      this.getActorId(req),
    );
  }

  // ============================================================
  // Retired bulk quote request workflow
  // ============================================================

  @Post('quote-requests/bulk')
  @ApiExcludeEndpoint()
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async bulkCreateQuoteRequests(
    @Body() body: { items: any[] },
    @Req() req: any,
  ) {
    return this.retiredQuoteRequestWorkflow();
  }
}
