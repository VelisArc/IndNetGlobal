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
import { LoyaltyService } from './loyalty.service';
import {
  requireNumber,
  requireString,
  requireUuid,
  requireFields,
  parsePagination,
} from '../utils/validation.util';

@Controller('api/v1/private/loyalty')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class LoyaltyController {
  constructor(private readonly loyaltyService: LoyaltyService) {}

  private getOrgId(req: any): string {
    return req.user.organization_id;
  }
  private getActorId(req: any): string | undefined {
    return req.user.id;
  }

  @Get('accounts')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER, Role.FINANCE_VIEWER)
  async getCurrentAccount(@Req() req: any) {
    const account = await this.loyaltyService.getOrCreateAccount(
      this.getOrgId(req),
      req.user.id,
      req.user.email,
    );
    return { data: account };
  }

  @Post('accounts')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async getOrCreateAccount(
    @Req() req: any,
    @Body() body: { customer_id: string; customer_email?: string },
  ) {
    requireFields(body, ['customer_id']);
    const customerId = requireString(body.customer_id, 'customer_id', { min: 1, max: 200 });
    const email = body.customer_email ? requireString(body.customer_email, 'customer_email', { max: 200 }) : undefined;
    return this.loyaltyService.getOrCreateAccount(this.getOrgId(req), customerId, email);
  }

  @Get('accounts/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER, Role.FINANCE_VIEWER)
  async getAccount(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.loyaltyService.getAccount(this.getOrgId(req), id);
  }

  @Post('points/earn')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async earnPoints(@Req() req: any, @Body() body: any) {
    requireFields(body, ['loyalty_account_id', 'points']);
    requireUuid(body.loyalty_account_id, 'loyalty_account_id');
    const points = requireNumber(body.points, 'points', { required: true, min: 1 });
    return this.loyaltyService.earnPoints({
      organization_id: this.getOrgId(req),
      loyaltyAccountId: body.loyalty_account_id,
      points,
      referenceType: body.reference_type ? requireString(body.reference_type, 'reference_type', { max: 100 }) : undefined,
      referenceId: body.reference_id ? requireString(body.reference_id, 'reference_id', { max: 100 }) : undefined,
      description: body.description ? requireString(body.description, 'description', { max: 500 }) : undefined,
      metadata: body.metadata || {},
      createdBy: this.getActorId(req),
    });
  }

  @Post('points/spend')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async spendPoints(@Req() req: any, @Body() body: any) {
    requireFields(body, ['loyalty_account_id', 'points']);
    requireUuid(body.loyalty_account_id, 'loyalty_account_id');
    const points = requireNumber(body.points, 'points', { required: true, min: 1 });
    return this.loyaltyService.spendPoints({
      organization_id: this.getOrgId(req),
      loyaltyAccountId: body.loyalty_account_id,
      points,
      referenceType: body.reference_type ? requireString(body.reference_type, 'reference_type', { max: 100 }) : undefined,
      referenceId: body.reference_id ? requireString(body.reference_id, 'reference_id', { max: 100 }) : undefined,
      description: body.description ? requireString(body.description, 'description', { max: 500 }) : undefined,
      metadata: body.metadata || {},
      createdBy: this.getActorId(req),
    });
  }

  @Post('rewards/redeem')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async redeemReward(@Req() req: any, @Body() body: any) {
    requireFields(body, ['loyalty_account_id', 'reward_id']);
    requireUuid(body.loyalty_account_id, 'loyalty_account_id');
    requireUuid(body.reward_id, 'reward_id');
    return this.loyaltyService.redeemReward({
      organization_id: this.getOrgId(req),
      loyaltyAccountId: body.loyalty_account_id,
      rewardId: body.reward_id,
      createdBy: this.getActorId(req),
    });
  }

  @Get('transactions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER, Role.FINANCE_VIEWER)
  async listTransactions(
    @Req() req: any,
    @Query('loyalty_account_id') loyaltyAccountId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    let accountId = loyaltyAccountId;
    if (accountId) {
      requireUuid(accountId, 'loyalty_account_id');
    } else {
      const account = await this.loyaltyService.getOrCreateAccount(
        this.getOrgId(req),
        req.user.id,
        req.user.email,
      );
      accountId = account.id;
    }
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    const res = await this.loyaltyService.listTransactions(this.getOrgId(req), accountId, pagination.page, pagination.limit);
    return { ...res, data: res.transactions };
  }

  @Get('rewards')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER, Role.FINANCE_VIEWER)
  async listRewards(@Req() req: any) {
    return this.loyaltyService.listRewards(this.getOrgId(req));
  }

  @Get('tiers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER, Role.FINANCE_VIEWER)
  async listTiers(@Req() req: any) {
    return this.loyaltyService.listTiers(this.getOrgId(req));
  }
}
