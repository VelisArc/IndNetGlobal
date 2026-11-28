import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CPQService } from '../services/cpq.service';
import {
  QuoteStatus,
  ConfigurationStatus,
  PricingMethod,
  DiscountType,
  ApprovalStatus,
  TemplateType,
} from '../entities/cpq.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../auth/guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Advanced CPQ')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/cpq')
export class CPQController {
  constructor(private readonly cpqService: CPQService) {}

  // ============================================================
  // CPQ Product Management
  // ============================================================

  @Post('products')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager')
  @ApiOperation({ summary: 'Create a CPQ product' })
  async createCPQProduct(
    @Body() dto: {
      code: string;
      name: string;
      description?: string;
      productId?: string;
      templateType?: 'product' | 'bundle' | 'service' | 'subscription' | 'master';
      isConfigurable?: boolean;
      isBundle?: boolean;
      configurationModel?: any;
      pricingModel?: any;
      discountRules?: any[];
      bundleComponents?: any[];
      compatibleProducts?: string[];
      incompatibleProducts?: string[];
      requiredProducts?: string[];
      substituteProducts?: any[];
      upsellProducts?: any[];
      crossSellProducts?: any[];
      salesAssets?: any;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.createCPQProduct(dto, user.id, req.organizationId);
  }

  @Get('products')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep', 'viewer')
  @ApiOperation({ summary: 'List CPQ products' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'templateType', required: false, enum: TemplateType })
  @ApiQuery({ name: 'isConfigurable', required: false, type: Boolean })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listCPQProducts(
    @Query('status') status: string | undefined = undefined,
    @Query('templateType') templateType: string | undefined = undefined,
    @Query('isConfigurable') isConfigurable: boolean | undefined = undefined,
    @Query('search') search: string | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Req() req: any,
  ) {
    const parsedPage = Number(page);
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedPage) || parsedPage < 1 || !Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new BadRequestException('page must be positive and limit must be between 1 and 100');
    }
    const configurable = isConfigurable === undefined ? undefined : isConfigurable === true || String(isConfigurable) === 'true';
    return this.cpqService.listCPQProducts(req.organizationId, { status, templateType, isConfigurable: configurable, search }, parsedPage, parsedLimit);
  }

  @Get('products/:id')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep', 'viewer')
  @ApiOperation({ summary: 'Get CPQ product by ID' })
  async getCPQProduct(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.cpqService.getCPQProduct(req.organizationId, id);
  }

  @Get('products/code/:code')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep', 'viewer')
  @ApiOperation({ summary: 'Get CPQ product by code' })
  async getCPQProductByCode(
    @Param('code') code: string,
    @Req() req: any,
  ) {
    return this.cpqService.getCPQProductByCode(req.organizationId, code);
  }

  @Put('products/:id')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager')
  @ApiOperation({ summary: 'Update CPQ product' })
  async updateCPQProduct(
    @Param('id') id: string,
    @Body() dto: any,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.updateCPQProduct(req.organizationId, id, dto, user.id);
  }

  // ============================================================
  // Configuration Validation
  // ============================================================

  @Post('products/:id/validate')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep')
  @ApiOperation({ summary: 'Validate product configuration' })
  async validateConfiguration(
    @Param('id') id: string,
    @Body() dto: { configuration: Record<string, any> },
    @Req() req: any,
  ) {
    return this.cpqService.validateConfiguration(req.organizationId, id, dto.configuration || {});
  }

  // ============================================================
  // Pricing Engine
  // ============================================================

  @Post('products/:id/price')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep')
  @ApiOperation({ summary: 'Calculate price for configuration' })
  async calculatePrice(
    @Param('id') id: string,
    @Body() dto: {
      configuration: Record<string, any>;
      quantity?: number;
      priceBookId?: string;
      promotionCode?: string;
    },
    @Req() req: any,
  ) {
    if (dto.quantity !== undefined && (!Number.isFinite(dto.quantity) || dto.quantity <= 0)) {
      throw new BadRequestException('quantity must be a positive number');
    }
    return this.cpqService.calculatePrice(
      req.organizationId,
      id,
      dto.configuration,
      dto.quantity || 1,
      dto.priceBookId,
      dto.promotionCode,
    );
  }

  // ============================================================
  // Quote Management
  // ============================================================

  @Post('quotes')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep')
  @ApiOperation({ summary: 'Create a quote' })
  async createQuote(
    @Body() dto: {
      name: string;
      description?: string;
      accountId?: string;
      contactId?: string;
      opportunityId?: string;
      ownerId?: string;
      currency?: string;
      validUntil: string;
      billingAddress?: any;
      shippingAddress?: any;
      paymentTerms?: any;
      deliveryTerms?: any;
      termsConditions?: string;
      customerNotes?: string;
      internalNotes?: string;
      lines: Array<{
        productId: string;
        quantity: number;
        unitOfMeasure?: string;
        configuration?: Record<string, any>;
        deliverySchedule?: any;
      }>;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    const validUntil = new Date(dto.validUntil);
    if (!dto.name?.trim() || !Number.isFinite(validUntil.getTime()) || !Array.isArray(dto.lines) || dto.lines.length === 0) {
      throw new BadRequestException('name, validUntil, and at least one quote line are required');
    }
    if (dto.currency !== undefined && !/^[A-Za-z]{3}$/.test(dto.currency)) {
      throw new BadRequestException('currency must be a three-letter ISO currency code');
    }
    if (dto.lines.some((line) => !line.productId || !Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0)) {
      throw new BadRequestException('Each quote line requires a productId and positive quantity');
    }
    return this.cpqService.createQuote(
      {
        ...dto,
        validUntil,
      },
      user.id,
      req.organizationId,
    );
  }

  @Get('quotes')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep', 'viewer')
  @ApiOperation({ summary: 'List quotes' })
  @ApiQuery({ name: 'status', required: false, enum: QuoteStatus })
  @ApiQuery({ name: 'accountId', required: false })
  @ApiQuery({ name: 'ownerId', required: false })
  @ApiQuery({ name: 'dateFrom', required: false })
  @ApiQuery({ name: 'dateTo', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listQuotes(
    @Query('status') status: QuoteStatus | undefined = undefined,
    @Query('accountId') accountId: string | undefined = undefined,
    @Query('ownerId') ownerId: string | undefined = undefined,
    @Query('dateFrom') dateFrom: string | undefined = undefined,
    @Query('dateTo') dateTo: string | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Req() req: any,
  ) {
    return this.cpqService.listQuotes(req.organizationId, {
      status,
      accountId,
      ownerId,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
    }, Number(page), Number(limit));
  }

  @Get('quotes/:id')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep', 'viewer')
  @ApiOperation({ summary: 'Get quote details' })
  async getQuote(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.cpqService.getQuote(req.organizationId, id);
  }

  @Put('quotes/:id')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep')
  @ApiOperation({ summary: 'Update quote' })
  async updateQuote(
    @Param('id') id: string,
    @Body() dto: {
      name?: string;
      description?: string;
      validUntil?: string;
      billingAddress?: any;
      shippingAddress?: any;
      paymentTerms?: any;
      deliveryTerms?: any;
      termsConditions?: string;
      customerNotes?: string;
      internalNotes?: string;
      status?: QuoteStatus;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.updateQuote(req.organizationId, id, {
      ...dto,
      validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
    }, user.id);
  }

  @Post('quotes/:id/lines')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep')
  @ApiOperation({ summary: 'Add line to quote' })
  async addQuoteLine(
    @Param('id') id: string,
    @Body() dto: {
      productId: string;
      quantity: number;
      unitOfMeasure?: string;
      configuration?: Record<string, any>;
      deliverySchedule?: any;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.addQuoteLine(req.organizationId, id, dto, user.id);
  }

  @Delete('quotes/:id/lines/:lineId')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove line from quote' })
  async removeQuoteLine(
    @Param('id') id: string,
    @Param('lineId') lineId: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.removeQuoteLine(req.organizationId, id, lineId, user.id);
  }

  @Put('quotes/:id/lines/:lineId/recalculate')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep')
  @ApiOperation({ summary: 'Recalculate quote line' })
  async recalculateQuoteLine(
    @Param('id') id: string,
    @Param('lineId') lineId: string,
    @Body() dto: { configuration?: Record<string, any>; quantity?: number },
    @Req() req: any,
  ) {
    return this.cpqService.recalculateQuoteLine(req.organizationId, id, lineId, dto.configuration, dto.quantity);
  }

  // ============================================================
  // Quote Actions
  // ============================================================

  @Post('quotes/:id/submit')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep')
  @ApiOperation({ summary: 'Submit quote for approval' })
  async submitForApproval(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.submitForApproval(req.organizationId, id, user.id);
  }

  @Post('quotes/:id/approve')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'approver')
  @ApiOperation({ summary: 'Approve quote' })
  async approveQuote(
    @Param('id') id: string,
    @Body() dto: { comments?: string },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.approveQuote(req.organizationId, id, user.id, dto.comments);
  }

  @Post('quotes/:id/reject')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'approver')
  @ApiOperation({ summary: 'Reject quote' })
  async rejectQuote(
    @Param('id') id: string,
    @Body() dto: { reason: string },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.rejectQuote(req.organizationId, id, user.id, dto.reason);
  }

  @Post('quotes/:id/send')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep')
  @ApiOperation({ summary: 'Send quote to customer' })
  async sendQuote(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.sendQuote(req.organizationId, id, user.id);
  }

  @Post('quotes/:id/accept')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep')
  @ApiOperation({ summary: 'Accept quote' })
  async acceptQuote(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.acceptQuote(req.organizationId, id, user.id);
  }

  // ============================================================
  // Quote Templates
  // ============================================================

  @Post('templates')
  @Roles('owner', 'admin', 'cpq_admin')
  @ApiOperation({ summary: 'Create quote template' })
  async createQuoteTemplate(
    @Body() dto: {
      name: string;
      description?: string;
      template: any;
      isDefault?: boolean;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.createQuoteTemplate(dto, user.id, req.organizationId);
  }

  @Get('templates')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep', 'viewer')
  @ApiOperation({ summary: 'List quote templates' })
  async getQuoteTemplates(
    @Req() req: any,
  ) {
    return this.cpqService.getQuoteTemplates(req.organizationId);
  }

  // ============================================================
  // Price Books
  // ============================================================

  @Post('price-books')
  @Roles('owner', 'admin', 'cpq_admin')
  @ApiOperation({ summary: 'Create price book' })
  async createPriceBook(
    @Body() dto: {
      name: string;
      description?: string;
      currency?: string;
      isStandard?: boolean;
      validFrom?: string;
      validTo?: string;
      adjustmentRules?: any[];
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.createPriceBook(
      {
        ...dto,
        validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
        validTo: dto.validTo ? new Date(dto.validTo) : undefined,
      },
      user.id,
      req.organizationId,
    );
  }

  @Get('price-books')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep', 'viewer')
  @ApiOperation({ summary: 'List organization price books' })
  async listPriceBooks(@Req() req: any) {
    return this.cpqService.listPriceBooks(req.organizationId);
  }

  @Post('price-books/:id/entries')
  @Roles('owner', 'admin', 'cpq_admin')
  @ApiOperation({ summary: 'Add price book entry' })
  async addPriceBookEntry(
    @Param('id') id: string,
    @Body() dto: {
      productCode: string;
      price: number;
      tieredPricing?: any[];
    },
    @Req() req: any,
  ) {
    return this.cpqService.addPriceBookEntry(id, dto, req.organizationId);
  }

  // ============================================================
  // Promotions
  // ============================================================

  @Post('promotions')
  @Roles('owner', 'admin', 'cpq_admin', 'marketing_manager')
  @ApiOperation({ summary: 'Create promotion' })
  async createPromotion(
    @Body() dto: {
      code: string;
      name: string;
      description?: string;
      discountType: DiscountType;
      discountValue: number;
      validFrom: string;
      validTo: string;
      conditions?: any;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    const validFrom = new Date(dto.validFrom);
    const validTo = new Date(dto.validTo);
    if (!dto.code?.trim() || !dto.name?.trim() || !Number.isFinite(Number(dto.discountValue)) || Number(dto.discountValue) <= 0 || !Number.isFinite(validFrom.getTime()) || !Number.isFinite(validTo.getTime()) || validTo < validFrom) {
      throw new BadRequestException('Valid promotion code, name, value, and date range are required');
    }
    if (![DiscountType.PERCENTAGE, DiscountType.FIXED_AMOUNT].includes(dto.discountType)) {
      throw new BadRequestException('The pricing engine supports percentage and fixed-amount promotions');
    }
    if (dto.discountType === DiscountType.PERCENTAGE && Number(dto.discountValue) > 100) {
      throw new BadRequestException('Percentage discounts cannot exceed 100');
    }
    return this.cpqService.createPromotion(
      {
        ...dto,
        validFrom,
        validTo,
      },
      user.id,
      req.organizationId,
    );
  }

  @Get('promotions')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep', 'viewer', 'marketing_manager')
  @ApiOperation({ summary: 'List organization promotions' })
  async listPromotions(@Req() req: any) {
    return this.cpqService.listPromotions(req.organizationId);
  }

  // ============================================================
  // Guided Selling
  // ============================================================

  @Post('guided-selling')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager')
  @ApiOperation({ summary: 'Create guided selling flow' })
  async createGuidedSellingFlow(
    @Body() dto: {
      name: string;
      description?: string;
      flowDefinition: any;
      targeting?: any;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.cpqService.createGuidedSellingFlow(dto, user.id, req.organizationId);
  }

  @Post('guided-selling/:id/execute')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'sales_rep')
  @ApiOperation({ summary: 'Execute guided selling flow' })
  async executeGuidedSellingFlow(
    @Param('id') id: string,
    @Body() dto: { answers: Record<string, any> },
    @Req() req: any,
  ) {
    return this.cpqService.executeGuidedSellingFlow(req.organizationId, id, dto.answers);
  }

  // ============================================================
  // Analytics
  // ============================================================

  @Get('analytics')
  @Roles('owner', 'admin', 'cpq_admin', 'sales_manager', 'analyst')
  @ApiOperation({ summary: 'Get quote analytics' })
  @ApiQuery({ name: 'dateFrom', required: true })
  @ApiQuery({ name: 'dateTo', required: true })
  @ApiQuery({ name: 'ownerId', required: false })
  async getQuoteAnalytics(
    @Query('dateFrom') dateFrom: string,
    @Query('dateTo') dateTo: string,
    @Query('ownerId') ownerId: string | undefined = undefined,
    @Req() req: any,
  ) {
    return this.cpqService.getQuoteAnalytics(req.organizationId, new Date(dateFrom), new Date(dateTo), ownerId);
  }

  @Post('analytics/compute/:date')
  @Roles('owner', 'admin', 'cpq_admin', 'analyst')
  @ApiOperation({ summary: 'Compute daily analytics' })
  async computeDailyAnalytics(
    @Param('date') date: string,
    @Req() req: any,
  ) {
    return this.cpqService.computeDailyAnalytics(req.organizationId, new Date(date));
  }
}
