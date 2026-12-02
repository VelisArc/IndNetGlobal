import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';

import { SupplierPortalService } from './supplier-portal.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

import {
  SupplierPortalUserRole,
  SupplierPortalUserStatus,
  RFQStatus,
  QuoteStatus,
  OrderAcknowledgmentStatus,
  ShipmentStatus,
  InvoiceStatus,
  PaymentStatus,
  DocumentType,
  NotificationType,
} from './entities';

@ApiTags('Supplier Portal')
@ApiBearerAuth()
@Controller('api/v1/private/supplier-portal')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SupplierPortalController {
  constructor(private readonly service: SupplierPortalService) {}

  // ==================== PORTAL USER MANAGEMENT ====================

  @Post('users/invite')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Invite a supplier portal user' })
  async invitePortalUser(
    @CurrentUser() user: User,
    @Body()
    data: {
      supplierProfileId: string;
      firstName: string;
      lastName: string;
      email: string;
      phone?: string;
      title?: string;
      department?: string;
      role: SupplierPortalUserRole;
      permissions?: any;
    },
  ) {
    return this.service.invitePortalUser(user.organization_id, user.id, data);
  }

  @Get('users')
  @Roles('owner', 'admin', 'procurement_manager', 'finance_viewer')
  @ApiOperation({ summary: 'List supplier portal users' })
  async getPortalUsers(
    @CurrentUser() user: User,
    @Query('supplierProfileId') supplierProfileId?: string,
    @Query('status') status?: SupplierPortalUserStatus,
    @Query('role') role?: SupplierPortalUserRole,
  ) {
    return this.service.getPortalUsers(user.organization_id, { supplierProfileId, status, role });
  }

  @Post('users/:id/activate')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Activate a portal user' })
  async activatePortalUser(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.activatePortalUser(user.organization_id, user.id, id);
  }

  // ==================== RFQ MANAGEMENT ====================

  @Post('rfqs')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create a new RFQ' })
  async createRFQ(
    @CurrentUser() user: User,
    @Body()
    data: {
      supplierProfileId: string;
      title: string;
      description?: string;
      lineItems: any;
      evaluationCriteria?: any;
      commercialTerms?: any;
      responseDeadline: Date;
      attachments?: any;
    },
  ) {
    return this.service.createRFQ(user.organization_id, user.id, data);
  }

  @Post('rfqs/:id/publish')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Publish an RFQ' })
  async publishRFQ(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.publishRFQ(user.organization_id, id, user.id);
  }

  @Get('rfqs')
  @Roles('owner', 'admin', 'procurement_manager', 'finance_viewer')
  @ApiOperation({ summary: 'List RFQs' })
  async getRFQs(
    @CurrentUser() user: User,
    @Query('supplierProfileId') supplierProfileId?: string,
    @Query('status') status?: RFQStatus,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.service.getRFQs(user.organization_id, {
      supplierProfileId,
      status,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  // ==================== QUOTE MANAGEMENT ====================

  @Post('quotes')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create a quote response' })
  async createQuote(
    @CurrentUser() user: User,
    @Body()
    data: {
      rfqId: string;
      supplierProfileId: string;
      lineItems: any;
      totals: any;
      commercialTerms: any;
      technicalCompliance?: any;
      validUntil: Date;
      attachments?: any;
    },
  ) {
    return this.service.createQuote(user.organization_id, user.id, data);
  }

  @Post('quotes/:id/submit')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Submit a quote' })
  async submitQuote(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.submitQuote(user.organization_id, id, user.id);
  }

  @Get('quotes')
  @Roles('owner', 'admin', 'procurement_manager', 'finance_viewer')
  @ApiOperation({ summary: 'List quotes' })
  async getQuotes(
    @CurrentUser() user: User,
    @Query('rfqId') rfqId?: string,
    @Query('supplierProfileId') supplierProfileId?: string,
    @Query('status') status?: QuoteStatus,
  ) {
    return this.service.getQuotes(user.organization_id, { rfqId, supplierProfileId, status });
  }

  // ==================== ORDER ACKNOWLEDGMENT ====================

  @Post('order-acknowledgments')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create order acknowledgment' })
  async createOrderAcknowledgment(
    @CurrentUser() user: User,
    @Body()
    data: {
      purchaseOrderId: string;
      supplierProfileId: string;
      lineItems: any;
      headerChanges?: any;
    },
  ) {
    return this.service.createOrderAcknowledgment(user.organization_id, user.id, data);
  }

  @Post('order-acknowledgments/:id/acknowledge')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Acknowledge/reject order' })
  async acknowledgeOrder(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      status: OrderAcknowledgmentStatus.ACKNOWLEDGED | OrderAcknowledgmentStatus.REJECTED | OrderAcknowledgmentStatus.PARTIAL;
      rejectionReason?: string;
    },
  ) {
    return this.service.acknowledgeOrder(user.organization_id, id, user.id, data.status, data.rejectionReason);
  }

  // ==================== SHIPMENT MANAGEMENT ====================

  @Post('shipments')
  @Roles('owner', 'admin', 'procurement_manager', 'logistics_manager')
  @ApiOperation({ summary: 'Create shipment' })
  async createShipment(
    @CurrentUser() user: User,
    @Body()
    data: {
      purchaseOrderId: string;
      supplierProfileId: string;
      acknowledgmentId?: string;
      lineItems: any;
      packaging?: any;
      shipDate: Date;
      estimatedDeliveryDate: Date;
      carrier?: any;
      origin?: any;
      destination?: any;
      documents?: any;
    },
  ) {
    return this.service.createShipment(user.organization_id, user.id, data);
  }

  @Put('shipments/:id/status')
  @Roles('owner', 'admin', 'procurement_manager', 'logistics_manager')
  @ApiOperation({ summary: 'Update shipment status' })
  async updateShipmentStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      status: ShipmentStatus;
      trackingData?: { trackingNumber?: string; trackingEvents?: any };
    },
  ) {
    return this.service.updateShipmentStatus(user.organization_id, id, user.id, data.status, data.trackingData);
  }

  // ==================== INVOICE MANAGEMENT ====================

  @Post('invoices')
  @Roles('owner', 'admin', 'finance_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Create invoice' })
  async createInvoice(
    @CurrentUser() user: User,
    @Body()
    data: {
      supplierProfileId: string;
      purchaseOrderId?: string;
      shipmentId?: string;
      invoiceDate: Date;
      dueDate: Date;
      currency: string;
      lineItems: any;
      totals: any;
      taxDetails?: any;
      paymentTerms?: any;
      attachments?: any;
    },
  ) {
    return this.service.createInvoice(user.organization_id, user.id, data);
  }

  @Post('invoices/:id/submit')
  @Roles('owner', 'admin', 'finance_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Submit invoice for processing' })
  async submitInvoice(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.submitInvoice(user.organization_id, id, user.id);
  }

  @Get('invoices')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'procurement_manager')
  @ApiOperation({ summary: 'List invoices' })
  async getInvoices(
    @CurrentUser() user: User,
    @Query('supplierProfileId') supplierProfileId?: string,
    @Query('status') status?: InvoiceStatus,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('overdue') overdue?: string,
  ) {
    return this.service.getInvoices(user.organization_id, {
      supplierProfileId,
      status,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
      overdue: overdue === 'true',
    });
  }

  // ==================== PAYMENT MANAGEMENT ====================

  @Post('payments')
  @Roles('owner', 'admin', 'finance_manager')
  @ApiOperation({ summary: 'Create payment' })
  async createPayment(
    @CurrentUser() user: User,
    @Body()
    data: {
      supplierProfileId: string;
      invoiceAllocations: any;
      totalAmount: number;
      currency: string;
      paymentDate: Date;
      paymentMethod: any;
      fees?: any;
    },
  ) {
    return this.service.createPayment(user.organization_id, user.id, data);
  }

  @Post('payments/:id/process')
  @Roles('owner', 'admin', 'finance_manager')
  @ApiOperation({ summary: 'Process payment' })
  async processPayment(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.processPayment(user.organization_id, id, user.id);
  }

  // ==================== DOCUMENT MANAGEMENT ====================

  @Post('documents')
  @Roles('owner', 'admin', 'procurement_manager', 'compliance_manager')
  @ApiOperation({ summary: 'Upload supplier document' })
  async uploadDocument(
    @CurrentUser() user: User,
    @Body()
    data: {
      supplierProfileId: string;
      name: string;
      documentType: DocumentType;
      description?: string;
      file: any;
      issuedDate?: Date;
      expiryDate?: Date;
      metadata?: any;
      requestedById?: string;
    },
  ) {
    return this.service.uploadDocument(user.organization_id, user.id, data);
  }

  @Get('documents')
  @Roles('owner', 'admin', 'procurement_manager', 'compliance_manager', 'finance_viewer')
  @ApiOperation({ summary: 'List supplier documents' })
  async getDocuments(
    @CurrentUser() user: User,
    @Query('supplierProfileId') supplierProfileId?: string,
    @Query('documentType') documentType?: DocumentType,
    @Query('status') status?: string,
  ) {
    return this.service.getDocuments(user.organization_id, { supplierProfileId, documentType, status });
  }

  // ==================== PERFORMANCE REVIEWS ====================

  @Post('performance-reviews')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create performance review' })
  async createPerformanceReview(
    @CurrentUser() user: User,
    @Body()
    data: {
      supplierProfileId: string;
      period: string;
      periodStart: Date;
      periodEnd: Date;
      scores: any;
      metrics?: any;
      qualitativeFeedback?: any;
      actionItems?: any;
    },
  ) {
    return this.service.createPerformanceReview(user.organization_id, user.id, data);
  }

  // ==================== SETTINGS ====================

  @Get('settings/:supplierProfileId')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Get portal settings for supplier' })
  async getSettings(@CurrentUser() user: User, @Param('supplierProfileId') supplierProfileId: string) {
    return this.service.getSettings(user.organization_id, supplierProfileId);
  }

  @Put('settings/:supplierProfileId')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Update portal settings for supplier' })
  async updateSettings(
    @CurrentUser() user: User,
    @Param('supplierProfileId') supplierProfileId: string,
    @Body() data: any,
  ) {
    return this.service.updateSettings(user.organization_id, user.id, supplierProfileId, data);
  }
}