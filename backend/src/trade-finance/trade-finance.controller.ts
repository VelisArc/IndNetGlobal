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
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const TF_READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

/** Commercial write access: raising, approving and documenting facilities. */
const TF_WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

/** Approval is an owner/admin decision. */
const TF_APPROVE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

/** Moving money (funding and repayment) additionally needs finance authority. */
const TF_FINANCE_ROLES = [...TF_WRITE_ROLES, Role.FINANCE_VIEWER];

import { TradeFinanceService } from './trade-finance.service';
import {
  TradeFinanceArrangement,
  TradeFinanceProductType,
  TradeFinanceStatus,
  TradeFinanceTransaction,
  TradeFinanceDocument,
  TradeFinanceFinancier,
  TradeFinanceCreditLimit,
} from './entities';

@ApiTags('Trade Finance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/trade-finance')
export class TradeFinanceController {
  constructor(private readonly tfService: TradeFinanceService) {}

  // ==================== ARRANGEMENT ENDPOINTS ====================

  @Post('arrangements')
  @Roles(...TF_WRITE_ROLES)
  @ApiOperation({ summary: 'Create a trade finance arrangement' })
  @ApiResponse({ status: 201, type: TradeFinanceArrangement })
  async createArrangement(
    @Request() req: any,
    @Body()
    data: {
      productType: TradeFinanceProductType;
      purchaseOrderId?: string;
      invoiceId?: string;
      supplierId?: string;
      financierId?: string;
      principalAmount: number;
      interestRate: number;
      discountRate?: number;
      feePercentage?: number;
      tenorDays: number;
      startDate?: string;
      collateralDetails?: Record<string, any>;
      covenants?: Record<string, any>;
      termsAndConditions?: string;
      isRecurring?: boolean;
      recurringConfig?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<TradeFinanceArrangement> {
    return this.tfService.createArrangement(req.user.organization_id, req.user.sub, {
      ...data,
      startDate: data.startDate ? new Date(data.startDate) : undefined,
    });
  }

  @Get('arrangements')
  @Roles(...TF_READ_ROLES)
  @ApiOperation({ summary: 'List trade finance arrangements' })
  @ApiResponse({ status: 200, description: 'Paginated arrangements' })
  @ApiQuery({ name: 'status', enum: TradeFinanceStatus, required: false })
  @ApiQuery({ name: 'productType', enum: TradeFinanceProductType, required: false })
  @ApiQuery({ name: 'supplierId', required: false })
  @ApiQuery({ name: 'financierId', required: false })
  @ApiQuery({ name: 'purchaseOrderId', required: false })
  @ApiQuery({ name: 'invoiceId', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async getArrangements(
    @Request() req: any,
    @Query() query: {
      status?: TradeFinanceStatus;
      productType?: TradeFinanceProductType;
      supplierId?: string;
      financierId?: string;
      purchaseOrderId?: string;
      invoiceId?: string;
      fromDate?: string;
      toDate?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: TradeFinanceArrangement[]; total: number }> {
    return this.tfService.getArrangements(req.user.organization_id, {
      ...query,
      fromDate: query.fromDate ? new Date(query.fromDate) : undefined,
      toDate: query.toDate ? new Date(query.toDate) : undefined,
    });
  }

  @Get('arrangements/:id')
  @Roles(...TF_READ_ROLES)
  @ApiOperation({ summary: 'Get trade finance arrangement by ID' })
  @ApiResponse({ status: 200, type: TradeFinanceArrangement })
  async getArrangement(@Request() req: any, @Param('id') id: string): Promise<TradeFinanceArrangement> {
    return this.tfService.getArrangementById(req.user.organization_id, id);
  }

  @Post('arrangements/:id/submit')
  @Roles(...TF_WRITE_ROLES)
  @ApiOperation({ summary: 'Submit arrangement for review' })
  @ApiResponse({ status: 200, type: TradeFinanceArrangement })
  async submitArrangement(@Request() req: any, @Param('id') id: string): Promise<TradeFinanceArrangement> {
    return this.tfService.submitArrangement(req.user.organization_id, id, req.user.sub);
  }

  @Post('arrangements/:id/approve')
  @Roles(...TF_APPROVE_ROLES)
  @ApiOperation({ summary: 'Approve arrangement' })
  @ApiResponse({ status: 200, type: TradeFinanceArrangement })
  async approveArrangement(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data?: { interestRate?: number; feePercentage?: number; conditions?: Record<string, any> },
  ): Promise<TradeFinanceArrangement> {
    return this.tfService.approveArrangement(req.user.organization_id, id, req.user.sub, data);
  }

  @Post('arrangements/:id/fund')
  @Roles(...TF_FINANCE_ROLES)
  @ApiOperation({ summary: 'Fund arrangement' })
  @ApiResponse({ status: 200, type: TradeFinanceArrangement })
  async fundArrangement(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: { fundedAmount: number; fundedDate?: string; transactionRef?: string },
  ): Promise<TradeFinanceArrangement> {
    return this.tfService.fundArrangement(req.user.organization_id, id, req.user.sub, {
      ...data,
      fundedDate: data.fundedDate ? new Date(data.fundedDate) : undefined,
    });
  }

  @Post('arrangements/:id/repay')
  @Roles(...TF_FINANCE_ROLES)
  @ApiOperation({ summary: 'Make repayment' })
  @ApiResponse({ status: 200, type: TradeFinanceArrangement })
  async repayArrangement(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: { amount: number; repaymentDate?: string; transactionRef?: string; scheduleIndex?: number },
  ): Promise<TradeFinanceArrangement> {
    return this.tfService.repayArrangement(req.user.organization_id, id, req.user.sub, {
      ...data,
      repaymentDate: data.repaymentDate ? new Date(data.repaymentDate) : undefined,
    });
  }

  @Post('arrangements/:id/reject')
  @Roles(...TF_APPROVE_ROLES)
  @ApiOperation({ summary: 'Reject arrangement' })
  @ApiResponse({ status: 200, type: TradeFinanceArrangement })
  async rejectArrangement(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: { reason: string },
  ): Promise<TradeFinanceArrangement> {
    return this.tfService.rejectArrangement(req.user.organization_id, id, req.user.sub, data.reason);
  }

  // ==================== FINANCIER ENDPOINTS ====================

  @Post('financiers')
  @Roles(...TF_APPROVE_ROLES)
  @ApiOperation({ summary: 'Create a financier' })
  @ApiResponse({ status: 201, type: TradeFinanceFinancier })
  async createFinancier(
    @Request() req: any,
    @Body()
    data: {
      name: string;
      description?: string;
      productTypes: TradeFinanceProductType[];
      minInterestRate?: number;
      maxInterestRate?: number;
      minFacilitySize?: number;
      maxFacilitySize?: number;
      minTenorDays?: number;
      maxTenorDays?: number;
      supportedCurrencies?: string[];
      supportedCountries?: string[];
      eligibilityCriteria?: Record<string, any>;
      requiredDocuments?: string[];
      apiEndpoint?: string;
      isPreferred?: boolean;
      priority?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<TradeFinanceFinancier> {
    return this.tfService.createFinancier(req.user.organization_id, req.user.sub, data);
  }

  @Get('financiers')
  @Roles(...TF_READ_ROLES)
  @ApiOperation({ summary: 'List financiers' })
  @ApiResponse({ status: 200, type: [TradeFinanceFinancier] })
  @ApiQuery({ name: 'productType', enum: TradeFinanceProductType, required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'isPreferred', type: Boolean, required: false })
  async getFinanciers(
    @Request() req: any,
    @Query('productType') productType?: TradeFinanceProductType,
    @Query('isActive') isActive?: boolean,
    @Query('isPreferred') isPreferred?: boolean,
  ): Promise<TradeFinanceFinancier[]> {
    return this.tfService.getFinanciers(req.user.organization_id, { productType, isActive, isPreferred });
  }

  @Get('financiers/match')
  @Roles(...TF_WRITE_ROLES)
  @ApiOperation({ summary: 'Match financiers for a financing request' })
  @ApiResponse({ status: 200, description: 'Ranked financier matches' })
  async matchFinanciers(
    @Request() req: any,
    @Query() query: {
      productType: TradeFinanceProductType;
      amount: number;
      tenorDays: number;
      supplierId?: string;
      currency?: string;
    },
  ): Promise<any[]> {
    return this.tfService.matchFinanciers(
      req.user.organization_id,
      query.productType,
      query.amount,
      query.tenorDays,
      query.supplierId,
      query.currency || 'INR',
    );
  }

  // ==================== CREDIT LIMIT ENDPOINTS ====================

  @Post('credit-limits')
  @Roles(...TF_APPROVE_ROLES)
  @ApiOperation({ summary: 'Set credit limit' })
  @ApiResponse({ status: 201, type: TradeFinanceCreditLimit })
  async setCreditLimit(
    @Request() req: any,
    @Body()
    data: {
      financierId: string;
      supplierId?: string;
      limitAmount: number;
      effectiveFrom: string;
      effectiveTo?: string;
      conditions?: Record<string, any>;
    },
  ): Promise<TradeFinanceCreditLimit> {
    return this.tfService.setCreditLimit(req.user.organization_id, req.user.sub, {
      ...data,
      effectiveFrom: new Date(data.effectiveFrom),
      effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : undefined,
    });
  }

  @Get('credit-limits')
  @Roles(...TF_READ_ROLES)
  @ApiOperation({ summary: 'List credit limits' })
  @ApiResponse({ status: 200, type: [TradeFinanceCreditLimit] })
  @ApiQuery({ name: 'financierId', required: false })
  @ApiQuery({ name: 'supplierId', required: false })
  @ApiQuery({ name: 'status', required: false })
  async getCreditLimits(
    @Request() req: any,
    @Query() query: { financierId?: string; supplierId?: string; status?: string },
  ): Promise<TradeFinanceCreditLimit[]> {
    return this.tfService.getCreditLimits(req.user.organization_id, query);
  }

  // ==================== DOCUMENT ENDPOINTS ====================

  @Post('arrangements/:arrangementId/documents')
  @Roles(...TF_WRITE_ROLES)
  @ApiOperation({ summary: 'Upload document' })
  @ApiResponse({ status: 201, type: TradeFinanceDocument })
  async uploadDocument(
    @Request() req: any,
    @Param('arrangementId') arrangementId: string,
    @Body()
    data: {
      documentType: TradeFinanceDocument['document_type'];
      fileName: string;
      filePath: string;
      fileSize: number;
      mimeType?: string;
      checksum?: string;
      expiresAt?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<TradeFinanceDocument> {
    return this.tfService.uploadDocument(req.user.organization_id, req.user.sub, arrangementId, {
      ...data,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
    });
  }

  @Put('documents/:id/verify')
  @Roles(...TF_WRITE_ROLES)
  @ApiOperation({ summary: 'Verify document' })
  @ApiResponse({ status: 200, type: TradeFinanceDocument })
  async verifyDocument(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: { status: 'verified' | 'rejected'; notes?: string },
  ): Promise<TradeFinanceDocument> {
    return this.tfService.verifyDocument(req.user.organization_id, id, req.user.sub, data.status, data.notes);
  }

  // ==================== TRANSACTION ENDPOINTS ====================

  @Get('transactions')
  @Roles(...TF_READ_ROLES)
  @ApiOperation({ summary: 'List transactions' })
  @ApiResponse({ status: 200, description: 'Paginated transactions' })
  @ApiQuery({ name: 'arrangementId', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async getTransactions(
    @Request() req: any,
    @Query() query: {
      arrangementId?: string;
      type?: string;
      status?: string;
      fromDate?: string;
      toDate?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: TradeFinanceTransaction[]; total: number }> {
    return this.tfService.getTransactions(req.user.organization_id, {
      ...query,
      fromDate: query.fromDate ? new Date(query.fromDate) : undefined,
      toDate: query.toDate ? new Date(query.toDate) : undefined,
    });
  }

  // ==================== ANALYTICS ====================

  @Get('analytics/portfolio')
  @Roles(...TF_FINANCE_ROLES)
  @ApiOperation({ summary: 'Get portfolio analytics' })
  async getPortfolioAnalytics(@Request() req: any): Promise<any> {
    return this.tfService.getPortfolioAnalytics(req.user.organization_id);
  }
}