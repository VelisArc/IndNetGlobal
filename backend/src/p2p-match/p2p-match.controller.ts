import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { P2PMatchService } from './services/p2p-match.service';
import {
  CreateSupplierInvoiceDto,
  RunMatchDto,
  ResolveExceptionDto,
  ApprovePaymentDto,
  SetToleranceDto,
  SupplierInvoiceResponseDto,
  P2PMatchResponseDto,
} from './dto';
import { InvoiceStatus } from './entities/supplier-invoice.entity';
import { MatchStatus } from './entities/p2p-match.entity';

@ApiTags('procure-to-pay')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/p2p')
export class P2PMatchController {
  constructor(private readonly p2p: P2PMatchService) {}

  @Post('invoices')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a supplier invoice' })
  @ApiResponse({ status: 201, type: SupplierInvoiceResponseDto })
  async createInvoice(
    @CurrentUser() user: any,
    @Body() dto: CreateSupplierInvoiceDto,
  ) {
    const invoice = await this.p2p.createInvoice({
      organizationId: user.organization_id,
      userId: user.sub,
      poId: dto.po_id,
      invoiceNumber: dto.invoice_number,
      supplierId: dto.supplier_id,
      supplierName: dto.supplier_name,
      totalAmount: dto.total_amount,
      currency: dto.currency,
      invoiceDate: dto.invoice_date ? new Date(dto.invoice_date) : undefined,
      dueDate: dto.due_date ? new Date(dto.due_date) : undefined,
      referenceDocument: dto.reference_document,
      notes: dto.notes,
      lineItems: dto.line_items.map((li) => ({
        id: li.id,
        poLineId: li.po_line_id,
        componentName: li.component_name,
        quantity: li.quantity,
        unitPrice: li.unit_price,
        totalPrice: li.total_price,
        receivedQuantity: li.received_quantity,
        invoicedQuantity: li.invoiced_quantity,
      })),
    });
    return SupplierInvoiceResponseDto.fromEntity(invoice);
  }

  @Get('invoices')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List supplier invoices' })
  async listInvoices(
    @CurrentUser() user: any,
    @Query('status') status?: InvoiceStatus | 'all',
    @Query('supplierId') supplierId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.p2p.getInvoices(user.organization_id, {
      status: (status || 'all') as InvoiceStatus | 'all',
      supplierId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Get('invoices/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a supplier invoice' })
  async getInvoice(@CurrentUser() user: any, @Param('id') id: string) {
    return this.p2p.getInvoiceById(user.organization_id, id);
  }

  @Post('invoices/:id/submit')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Submit invoice for matching' })
  async submit(@CurrentUser() user: any, @Param('id') id: string) {
    return this.p2p.submitForMatching(user.organization_id, id, user.sub);
  }

  @Post('invoices/:id/match')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Run three-way match on an invoice' })
  async runMatch(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: RunMatchDto,
  ) {
    return this.p2p.runThreeWayMatch(user.organization_id, user.sub, {
      invoiceId: id,
      quantityTolerancePct: dto.quantity_tolerance_pct,
      priceTolerancePct: dto.price_tolerance_pct,
      amountTolerance: dto.amount_tolerance,
    });
  }

  @Get('matches')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List three-way match records' })
  async listMatches(
    @CurrentUser() user: any,
    @Query('invoiceId') invoiceId?: string,
    @Query('matchStatus') matchStatus?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.p2p.getMatches(user.organization_id, {
      invoiceId,
      matchStatus: (matchStatus || 'all') as MatchStatus | 'all',
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Patch('matches/:id/resolve')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Resolve a match exception' })
  async resolveException(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: ResolveExceptionDto,
  ) {
    return this.p2p.resolveException(user.organization_id, user.sub, {
      matchId: id,
      matchStatus: dto.match_status,
      resolutionNotes: dto.resolution_notes,
    });
  }

  @Post('payments')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Approve a matched invoice for payment' })
  async approvePayment(
    @CurrentUser() user: any,
    @Body() dto: ApprovePaymentDto,
  ) {
    return this.p2p.approveForPayment(user.organization_id, user.sub, {
      invoiceId: dto.invoice_id,
      amount: dto.amount,
      currency: dto.currency,
      paymentReference: dto.payment_reference,
      notes: dto.notes,
    });
  }

  @Get('payments')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List payments' })
  async listPayments(
    @CurrentUser() user: any,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.p2p.getPayments(user.organization_id, parseInt(page, 10), parseInt(limit, 10));
  }

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'P2P dashboard stats' })
  async dashboard(@CurrentUser() user: any) {
    return this.p2p.getDashboardStats(user.organization_id);
  }

  @Post('tolerance-rules')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Set match tolerance rule' })
  async setTolerance(@CurrentUser() user: any, @Body() dto: SetToleranceDto) {
    return this.p2p.setToleranceRule(user.organization_id, user.sub, {
      organizationId: dto.organization_id,
      isDefault: dto.is_default,
      quantityTolerancePct: dto.quantity_tolerance_pct,
      priceTolerancePct: dto.price_tolerance_pct,
      amountTolerance: dto.amount_tolerance,
      enabled: dto.enabled,
    });
  }
}
