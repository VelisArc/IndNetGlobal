import { Controller, Get, Post, Put, Param, Body, UseGuards, ForbiddenException } from '@nestjs/common';
import { RfqService } from './rfq.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.interface.js';
import { CreateQuoteDto, CreateRfqDto, UpdateQuoteDto, UpdateRfqDto } from './dto/rfq.dto.js';

@Controller('api/v1/rfq')
@UseGuards(JwtAuthGuard)
export class RfqController {
  constructor(private readonly rfqService: RfqService) {}

  @Get()
  async getRfqs(@CurrentUser() user: AuthUser) {
    const rfqs = await this.rfqService.findAllRfqs();
    return rfqs.filter((rfq) => rfq.buyer_org_id === user.organizationId || rfq.supplier_org_id === user.organizationId);
  }

  @Get(':id')
  async getRfq(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const rfq = await this.rfqService.findRfqById(id);
    if (!rfq || (rfq.buyer_org_id !== user.organizationId && rfq.supplier_org_id !== user.organizationId)) {
      throw new ForbiddenException('You cannot access this RFQ');
    }
    return rfq;
  }

  @Post()
  async createRfq(@CurrentUser() user: AuthUser, @Body() body: CreateRfqDto) {
    return this.rfqService.createRfq({ ...body, buyer_org_id: user.organizationId });
  }

  @Put(':id')
  async updateRfq(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: UpdateRfqDto) {
    const rfq = await this.rfqService.findRfqById(id);
    if (!rfq || rfq.buyer_org_id !== user.organizationId) {
      throw new ForbiddenException('You cannot update this RFQ');
    }
    return this.rfqService.updateRfq(id, body);
  }

  @Get(':id/quotes')
  async getQuotesByRfq(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const rfq = await this.rfqService.findRfqById(id);
    if (!rfq || (rfq.buyer_org_id !== user.organizationId && rfq.supplier_org_id !== user.organizationId)) {
      throw new ForbiddenException('You cannot access quotes for this RFQ');
    }
    return this.rfqService.findQuotesByRfq(id);
  }

  @Get('quotes/all')
  async getAllQuotes(@CurrentUser() user: AuthUser) {
    const quotes = await this.rfqService.findAllQuotes();
    return quotes.filter((quote) => quote.supplier_org_id === user.organizationId || quote.rfq?.buyer_org_id === user.organizationId);
  }

  @Post('quotes')
  async createQuote(@CurrentUser() user: AuthUser, @Body() body: CreateQuoteDto) {
    return this.rfqService.createQuote({ ...body, supplier_org_id: body.supplier_org_id || user.organizationId });
  }

  @Put('quotes/:id')
  async updateQuote(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: UpdateQuoteDto) {
    const quote = await this.rfqService.findQuoteById(id);
    if (!quote || quote.supplier_org_id !== user.organizationId) {
      throw new ForbiddenException('You cannot update this quote');
    }
    return this.rfqService.updateQuote(id, body);
  }
}
