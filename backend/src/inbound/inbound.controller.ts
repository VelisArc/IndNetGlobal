import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { PageDto } from '../stock-control/dto';
import { InboundService } from './inbound.service';
import { InboundReturnsService } from './inbound-returns.service';
import { ReceiptLotAllocationService } from './receipt-lot-allocation.service';
import {
  AcknowledgeReturnDto,
  BulkImportPayloadDto,
  InboundPlanImportDto,
  CancelInboundDto,
  CancelReturnDto,
  CloseReturnDto,
  CreateInboundDto,
  CreateReturnCreditNoteDto,
  CreateReturnDto,
  DispatchReturnDto,
  InboundQueryDto,
  ItemQueryDto,
  ReceiveInboundDto,
  RecoverReturnDto,
  AllocateReceiptLotDto,
  RevokeReceiptLotDto,
  ReturnQueryDto,
  SourceQueryDto,
  UpdateInboundDto,
  UpdateReturnDto,
} from './dto';
const READ = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];
const WRITE = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];
@Controller('api/v1/private/inbound')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...READ)
export class InboundController {
  constructor(
    private readonly inbound: InboundService,
    private readonly returns: InboundReturnsService,
    private readonly lotAllocations: ReceiptLotAllocationService,
  ) {}
  @Get('warehouses') warehouses(@Req() req: any) {
    return this.inbound.warehouses(req.user);
  }
  @Get('items') items(@Req() req: any, @Query() q: ItemQueryDto) {
    return this.inbound.items(req.user, q);
  }
  @Get('items/:id') item(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inbound.itemReference(req.user, id);
  }
  @Get('purchase-orders') @Roles(...WRITE) orders(
    @Req() req: any,
    @Query() q: SourceQueryDto,
  ) {
    return this.inbound.purchaseOrders(req.user, q);
  }
  @Get('purchase-orders/:id/lines') @Roles(...WRITE) lines(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inbound.orderLines(req.user, id);
  }
  @Get('summary') summary(@Req() req: any) {
    return this.inbound.summary(req.user);
  }
  @Get('plans/export') async exportPlans(
    @Req() req: any,
    @Query() q: InboundQueryDto,
    @Res() res: any,
  ) {
    const result = await this.inbound.exportPlansCsv(req.user, q);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader('X-Export-Count', String(result.count));
    res.setHeader('X-Export-Truncated', String(result.truncated));
    return res.send(result.content);
  }
  @Post('plans/import/validate') @Roles(...WRITE) validatePlansImport(
    @Req() req: any,
    @Body() dto: BulkImportPayloadDto,
  ) {
    return this.inbound.validatePlansImport(req.user, dto);
  }
  @Post('plans/import/commit') @Roles(...WRITE) commitPlansImport(
    @Req() req: any,
    @Body() dto: InboundPlanImportDto,
  ) {
    return this.inbound.commitPlansImport(req.user, dto);
  }
  @Get('plans') list(@Req() req: any, @Query() q: InboundQueryDto) {
    return this.inbound.list(req.user, q);
  }
  @Post('plans') @Roles(...WRITE) create(
    @Req() req: any,
    @Body() dto: CreateInboundDto,
  ) {
    return this.inbound.create(req.user, dto);
  }
  @Get('plans/:id') detail(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inbound.detail(req.user, id);
  }
  @Patch('plans/:id') @Roles(...WRITE) update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInboundDto,
  ) {
    return this.inbound.update(req.user, id, dto);
  }
  @Post('plans/:id/receive') @Roles(...WRITE) receive(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReceiveInboundDto,
  ) {
    return this.inbound.receive(req.user, id, dto);
  }
  @Post('plans/:id/cancel') @Roles(...WRITE) cancel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelInboundDto,
  ) {
    return this.inbound.cancel(req.user, id, dto);
  }
  @Post('plans/:id/quality-task') @Roles(...WRITE) quality(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inbound.qualityTask(req.user, id);
  }
  @Get('plans/:id/receipts') receipts(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageDto,
  ) {
    return this.inbound.receipts(req.user, id, q.page);
  }
  @Get('plans/:id/returns') planReturns(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.listForPlan(req.user, id);
  }
  @Get('receipts/:id/lot-allocations') receiptLotHistory(
    @Req() req: any, @Param('id', ParseUUIDPipe) id: string,
  ) { return this.lotAllocations.history(req.user, id); }
  @Post('receipts/:id/lot-allocations') @Roles(...WRITE) allocateReceiptLot(
    @Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AllocateReceiptLotDto,
  ) { return this.lotAllocations.allocate(req.user, id, dto); }
  @Post('receipts/:id/lot-allocations/revoke') @Roles(...WRITE) revokeReceiptLot(
    @Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RevokeReceiptLotDto,
  ) { return this.lotAllocations.revoke(req.user, id, dto.allocation_id, dto.reason); }
  @Get('plans/:id/events') events(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageDto,
  ) {
    return this.inbound.events(req.user, id, q.page);
  }

  // ============================================================
  // Supplier Returns & Receipt Reversals (RMA)
  // ============================================================

  @Get('returns/summary') returnsSummary(@Req() req: any) {
    return this.returns.summary(req.user);
  }
  @Get('returns/export') async exportReturns(
    @Req() req: any,
    @Query() q: ReturnQueryDto,
    @Res() res: any,
  ) {
    const result = await this.returns.exportCsv(req.user, q);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader('X-Export-Count', String(result.count));
    res.setHeader('X-Export-Truncated', String(result.truncated));
    return res.send(result.content);
  }
  @Get('returns') listReturns(@Req() req: any, @Query() q: ReturnQueryDto) {
    return this.returns.list(req.user, q);
  }
  @Post('returns') @Roles(...WRITE) createReturn(
    @Req() req: any,
    @Body() dto: CreateReturnDto,
  ) {
    return this.returns.create(req.user, dto);
  }
  @Get('returns/:id') returnDetail(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.detail(req.user, id);
  }
  @Patch('returns/:id') @Roles(...WRITE) updateReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReturnDto,
  ) {
    return this.returns.update(req.user, id, dto);
  }
  @Post('returns/:id/dispatch') @Roles(...WRITE) dispatchReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DispatchReturnDto,
  ) {
    return this.returns.dispatch(req.user, id, dto);
  }
  @Post('returns/:id/acknowledge') @Roles(...WRITE) acknowledgeReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcknowledgeReturnDto,
  ) {
    return this.returns.acknowledge(req.user, id, dto);
  }
  @Post('returns/:id/credit-note') @Roles(...WRITE) returnCreditNote(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateReturnCreditNoteDto,
  ) {
    return this.returns.linkOrCreateCreditNote(req.user, id, dto);
  }
  @Post('returns/:id/close') @Roles(...WRITE) closeReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseReturnDto,
  ) {
    return this.returns.close(req.user, id, dto);
  }
  @Post('returns/:id/cancel') @Roles(...WRITE) cancelReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelReturnDto,
  ) {
    return this.returns.cancel(req.user, id, dto);
  }

  @Post('returns/:id/recover') @Roles(...WRITE) recoverReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecoverReturnDto,
  ) {
    return this.returns.recover(req.user, id, dto);
  }
  @Post('returns/:id/task') @Roles(...WRITE) returnTask(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.followUpTask(req.user, id);
  }
  @Get('returns/:id/events') returnEvents(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageDto,
  ) {
    return this.returns.events(req.user, id, q.page);
  }
}
