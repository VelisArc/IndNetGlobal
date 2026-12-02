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
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { CreditService, CreditActor } from './credit.service';
import type {
  CreditAccountStatus,
  CreditHoldStatus,
  CreditPolicyStatus,
  CreditReviewStatus,
} from './entities';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/credit')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CreditController {
  constructor(private readonly service: CreditService) {}

  private actor(req: any): CreditActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  // ------------------------------------------------------------- policies

  @Get('policies')
  @Roles(...READ_ROLES)
  policies(@Req() req: any, @Query('status') status?: CreditPolicyStatus) {
    return this.service.listPolicies(req.user.organization_id, status);
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  createPolicy(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createPolicy(this.actor(req), body || {});
  }

  @Patch('policies/:id')
  @Roles(...WRITE_ROLES)
  updatePolicy(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updatePolicy(this.actor(req), id, body || {});
  }

  @Post('policies/:id/activate')
  @Roles(...WRITE_ROLES)
  activatePolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.activatePolicy(this.actor(req), id);
  }

  // ------------------------------------------------------------- accounts

  @Get('accounts')
  @Roles(...READ_ROLES)
  accounts(
    @Req() req: any,
    @Query('status') status?: CreditAccountStatus,
    @Query('risk') risk?: string,
    @Query('hold') hold?: string,
  ) {
    return this.service.listAccounts(req.user.organization_id, { status, risk, hold });
  }

  @Get('accounts/:id')
  @Roles(...READ_ROLES)
  account(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getAccount(req.user.organization_id, id);
  }

  @Post('accounts')
  @Roles(...WRITE_ROLES)
  createAccount(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createAccount(this.actor(req), body || {});
  }

  @Patch('accounts/:id')
  @Roles(...WRITE_ROLES)
  updateAccount(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateAccount(this.actor(req), id, body || {});
  }

  @Post('accounts/:id/transition')
  @Roles(...WRITE_ROLES)
  transition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: CreditAccountStatus; reason?: string },
  ) {
    return this.service.transitionAccount(
      this.actor(req),
      id,
      body?.status,
      body || {},
    );
  }

  @Post('accounts/:id/check')
  @Roles(...READ_ROLES)
  check(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { amount: number },
  ) {
    const amount = Number(body?.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      return this.service.checkChargeAvailability(req.user.organization_id, id, 0);
    }
    return this.service.checkChargeAvailability(req.user.organization_id, id, amount);
  }

  @Post('accounts/:id/charge')
  @Roles(...WRITE_ROLES)
  charge(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.charge(this.actor(req), id, body || {});
  }

  @Post('accounts/:id/payment')
  @Roles(...WRITE_ROLES)
  payment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.payment(this.actor(req), id, body || {});
  }

  @Post('accounts/:id/adjust')
  @Roles(...WRITE_ROLES)
  adjust(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.adjust(this.actor(req), id, body || {});
  }

  @Get('accounts/:id/transactions')
  @Roles(...READ_ROLES)
  transactions(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listTransactions(req.user.organization_id, id);
  }

  @Get('accounts/:id/review-needed')
  @Roles(...READ_ROLES)
  reviewNeeded(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service
      .reviewNeeded(req.user.organization_id, id)
      .then((needed) => ({ review_needed: needed }));
  }

  @Post('risk/refresh')
  @Roles(...WRITE_ROLES)
  refreshRisk(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.refreshRisk(this.actor(req), body || {});
  }

  // ---------------------------------------------------------------- holds

  @Get('holds')
  @Roles(...READ_ROLES)
  holds(
    @Req() req: any,
    @Query('account_id') accountId?: string,
    @Query('status') status?: CreditHoldStatus,
  ) {
    return this.service.listHolds(req.user.organization_id, { accountId, status });
  }

  @Post('accounts/:id/holds')
  @Roles(...WRITE_ROLES)
  placeHold(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.placeHold(this.actor(req), id, body || {});
  }

  @Post('holds/:id/release')
  @Roles(...WRITE_ROLES)
  releaseHold(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.releaseHold(this.actor(req), id, body || {});
  }

  // -------------------------------------------------------------- reviews

  @Get('reviews')
  @Roles(...READ_ROLES)
  reviews(
    @Req() req: any,
    @Query('account_id') accountId?: string,
    @Query('status') status?: CreditReviewStatus,
  ) {
    return this.service.listReviews(req.user.organization_id, { accountId, status });
  }

  @Post('accounts/:id/reviews')
  @Roles(...WRITE_ROLES)
  createReview(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.createReview(this.actor(req), id, body || {});
  }

  @Post('reviews/:id/decide')
  @Roles(...WRITE_ROLES)
  decideReview(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: 'approved' | 'rejected'; decision_note?: string },
  ) {
    return this.service.decideReview(this.actor(req), id, body || {});
  }
}
