import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { CpqService } from './cpq.service';
import {
  CreateConfigurationOptionDto,
  CreateConfigurationRuleDto,
  CreatePricingRuleDto,
  CreateProductConfigurationDto,
  CreateQuoteDto,
  AddQuoteLineDto,
  ConfigureRequestDto,
  DecideApprovalDto,
  RequestApprovalDto,
  SubmitQuoteDto,
  UpdateConfigurationOptionDto,
  UpdateConfigurationRuleDto,
  UpdatePricingRuleDto,
  UpdateProductConfigurationDto,
} from './dto';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const WRITE_ROLES = [Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN];
const QUOTE_WRITE_ROLES = [...WRITE_ROLES, Role.PROCUREMENT_MANAGER];

@Controller('api/v1/private/cpq')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CpqController {
  constructor(private readonly cpq: CpqService) {}

  private org(req: any): string {
    return req.user.organization_id;
  }

  private actor(req: any): string {
    return req.user.id;
  }

  /* ------------------------------------------------------------- products */

  @Get('products')
  @Roles(...READ_ROLES)
  listProducts(
    @Req() req: any,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.cpq.listProducts(this.org(req), q, status, Number(page) || 1, Number(limit) || 50);
  }

  @Get('products/:id')
  @Roles(...READ_ROLES)
  getProduct(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cpq.getProduct(this.org(req), id);
  }

  @Post('products')
  @Roles(...WRITE_ROLES)
  createProduct(@Req() req: any, @Body() dto: CreateProductConfigurationDto) {
    return this.cpq.createProduct(this.org(req), dto, this.actor(req));
  }

  @Patch('products/:id')
  @Roles(...WRITE_ROLES)
  updateProduct(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductConfigurationDto,
  ) {
    return this.cpq.updateProduct(this.org(req), id, dto, this.actor(req));
  }

  @Post('products/:id/activate')
  @Roles(...WRITE_ROLES)
  activateProduct(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cpq.activateProduct(this.org(req), id, this.actor(req));
  }

  @Post('products/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveProduct(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cpq.archiveProduct(this.org(req), id, this.actor(req));
  }

  /* ------------------------------------------------------------- options */

  @Get('products/:productId/options')
  @Roles(...READ_ROLES)
  listOptions(
    @Req() req: any,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.cpq.listOptions(this.org(req), productId);
  }

  @Post('products/:productId/options')
  @Roles(...WRITE_ROLES)
  createOption(
    @Req() req: any,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateConfigurationOptionDto,
  ) {
    return this.cpq.createOption(this.org(req), { ...dto, product_id: productId }, this.actor(req));
  }

  @Patch('options/:id')
  @Roles(...WRITE_ROLES)
  updateOption(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateConfigurationOptionDto,
  ) {
    return this.cpq.updateOption(this.org(req), id, dto, this.actor(req));
  }

  @Delete('options/:id')
  @Roles(...WRITE_ROLES)
  deleteOption(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cpq.deleteOption(this.org(req), id, this.actor(req));
  }

  /* ------------------------------------------------------------- rules */

  @Get('products/:productId/rules')
  @Roles(...READ_ROLES)
  listRules(
    @Req() req: any,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.cpq.listRules(this.org(req), productId);
  }

  @Post('products/:productId/rules')
  @Roles(...WRITE_ROLES)
  createRule(
    @Req() req: any,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateConfigurationRuleDto,
  ) {
    return this.cpq.createRule(this.org(req), { ...dto, product_id: productId }, this.actor(req));
  }

  @Patch('rules/:id')
  @Roles(...WRITE_ROLES)
  updateRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateConfigurationRuleDto,
  ) {
    return this.cpq.updateRule(this.org(req), id, dto, this.actor(req));
  }

  @Delete('rules/:id')
  @Roles(...WRITE_ROLES)
  deleteRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cpq.deleteRule(this.org(req), id, this.actor(req));
  }

  /* ------------------------------------------------------------- pricing rules */

  @Get('pricing-rules')
  @Roles(...READ_ROLES)
  listPricingRules(
    @Req() req: any,
    @Query('productId') productId?: string,
  ) {
    return this.cpq.listPricingRules(this.org(req), productId);
  }

  @Post('pricing-rules')
  @Roles(...WRITE_ROLES)
  createPricingRule(@Req() req: any, @Body() dto: CreatePricingRuleDto) {
    return this.cpq.createPricingRule(this.org(req), dto, this.actor(req));
  }

  @Patch('pricing-rules/:id')
  @Roles(...WRITE_ROLES)
  updatePricingRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePricingRuleDto,
  ) {
    return this.cpq.updatePricingRule(this.org(req), id, dto, this.actor(req));
  }

  @Delete('pricing-rules/:id')
  @Roles(...WRITE_ROLES)
  deletePricingRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cpq.deletePricingRule(this.org(req), id, this.actor(req));
  }

  /* ------------------------------------------------------------- configure engine */

  @Post('configure')
  @Roles(...QUOTE_WRITE_ROLES)
  configure(@Req() req: any, @Body() dto: ConfigureRequestDto) {
    return this.cpq.configure(this.org(req), dto, this.actor(req));
  }

  /* ------------------------------------------------------------- quotes */

  @Get('quotes')
  @Roles(...READ_ROLES)
  listQuotes(@Req() req: any) {
    return this.cpq.listQuotes(this.org(req));
  }

  @Get('quotes/:id')
  @Roles(...READ_ROLES)
  getQuote(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cpq.getQuote(this.org(req), id);
  }

  @Post('quotes')
  @Roles(...QUOTE_WRITE_ROLES)
  createQuote(@Req() req: any, @Body() dto: CreateQuoteDto) {
    return this.cpq.createQuote(this.org(req), dto, this.actor(req));
  }

  @Post('quotes/:id/lines')
  @Roles(...QUOTE_WRITE_ROLES)
  addQuoteLine(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddQuoteLineDto,
  ) {
    return this.cpq.addQuoteLine(this.org(req), id, dto, this.actor(req));
  }

  @Delete('quotes/:quoteId/lines/:lineId')
  @Roles(...QUOTE_WRITE_ROLES)
  deleteQuoteLine(
    @Req() req: any,
    @Param('quoteId', ParseUUIDPipe) quoteId: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
  ) {
    return this.cpq.deleteQuoteLine(this.org(req), quoteId, lineId, this.actor(req));
  }

  @Post('quotes/:id/submit')
  @Roles(...QUOTE_WRITE_ROLES)
  submitQuote(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cpq.submitQuote(this.org(req), id, this.actor(req));
  }

  @Post('quotes/:id/approve')
  @Roles(...WRITE_ROLES)
  requestApproval(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestApprovalDto,
  ) {
    return this.cpq.requestApproval(this.org(req), id, dto.approver_role, this.actor(req));
  }

  @Post('approvals/:approvalId/decide')
  @Roles(...WRITE_ROLES)
  decideApproval(
    @Req() req: any,
    @Param('approvalId', ParseUUIDPipe) approvalId: string,
    @Body() dto: DecideApprovalDto,
  ) {
    return this.cpq.decideApproval(this.org(req), approvalId, dto, this.actor(req));
  }

  @Post('quotes/:id/expire')
  @Roles(...QUOTE_WRITE_ROLES)
  expireQuote(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cpq.expireQuote(this.org(req), id, this.actor(req));
  }
}
