import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { WalletService } from './wallet.service';
import {
  requireNumber,
  requireString,
  requireUuid,
  requireFields,
  parsePagination,
} from '../utils/validation.util';

@Controller('api/v1/private/wallet')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  private getOrgId(req: any): string {
    return req.user.organization_id;
  }
  private getActorId(req: any): string | undefined {
    return req.user.id;
  }

  @Get('wallets')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER, Role.FINANCE_VIEWER)
  async getCurrentWallet(@Req() req: any) {
    const wallet = await this.walletService.getOrCreateWallet(
      this.getOrgId(req),
      req.user.id,
      req.user.email,
    );
    return { data: wallet };
  }

  @Get('wallets/transactions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER, Role.FINANCE_VIEWER)
  async listCurrentTransactions(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const wallet = await this.walletService.getOrCreateWallet(
      this.getOrgId(req),
      req.user.id,
      req.user.email,
    );
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    const res = await this.walletService.listTransactions(this.getOrgId(req), wallet.id, pagination.page, pagination.limit);
    return { ...res, data: res.transactions };
  }

  @Post('wallets')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async getOrCreateWallet(
    @Req() req: any,
    @Body() body: { customer_id: string; customer_email?: string; currency?: string },
  ) {
    requireFields(body, ['customer_id']);
    const customerId = requireString(body.customer_id, 'customer_id', { min: 1, max: 200 });
    const email = body.customer_email ? requireString(body.customer_email, 'customer_email', { max: 200 }) : undefined;
    const currency = body.currency ? requireString(body.currency, 'currency', { min: 3, max: 3 }) : 'INR';
    return this.walletService.getOrCreateWallet(this.getOrgId(req), customerId, email, currency);
  }

  @Get('wallets/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER, Role.FINANCE_VIEWER)
  async getWallet(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.walletService.getWallet(this.getOrgId(req), id);
  }

  @Post('wallets/:id/credit')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async creditWallet(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @Body() body: { amount: number; reference_type?: string; reference_id?: string; description?: string; metadata?: Record<string, any> },
  ) {
    requireFields(body, ['amount']);
    const amount = requireNumber(body.amount, 'amount', { required: true, min: 1 });
    return this.walletService.creditWallet({
      organization_id: this.getOrgId(req),
      customerWalletId: id,
      amountMinorUnits: amount,
      referenceType: body.reference_type ? requireString(body.reference_type, 'reference_type', { max: 100 }) : undefined,
      referenceId: body.reference_id ? requireString(body.reference_id, 'reference_id', { max: 100 }) : undefined,
      description: body.description ? requireString(body.description, 'description', { max: 500 }) : undefined,
      metadata: body.metadata || {},
      createdBy: this.getActorId(req),
    });
  }

  @Post('wallets/:id/debit')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async debitWallet(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @Body() body: { amount: number; reference_type?: string; reference_id?: string; description?: string; metadata?: Record<string, any> },
  ) {
    requireFields(body, ['amount']);
    const amount = requireNumber(body.amount, 'amount', { required: true, min: 1 });
    return this.walletService.debitWallet({
      organization_id: this.getOrgId(req),
      customerWalletId: id,
      amountMinorUnits: amount,
      referenceType: body.reference_type ? requireString(body.reference_type, 'reference_type', { max: 100 }) : undefined,
      referenceId: body.reference_id ? requireString(body.reference_id, 'reference_id', { max: 100 }) : undefined,
      description: body.description ? requireString(body.description, 'description', { max: 500 }) : undefined,
      metadata: body.metadata || {},
      createdBy: this.getActorId(req),
    });
  }

  @Get('wallets/:id/transactions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER, Role.FINANCE_VIEWER)
  async listTransactions(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.walletService.listTransactions(this.getOrgId(req), id, pagination.page, pagination.limit);
  }
}
