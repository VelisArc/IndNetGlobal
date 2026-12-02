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
import { PromotionsService } from './promotions.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

/** Coupon lifecycle mutations — restricted to org-level administrators. */
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

/** Operator actions that day-to-day procurement staff also need. */
const OPERATOR_ROLES = [...WRITE_ROLES, Role.PROCUREMENT_MANAGER];

@Controller('api/v1/private/promotions')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.promotionsService.getSummary(req.user.organization_id);
  }

  @Get('coupons')
  @Roles(...READ_ROLES)
  listCoupons(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.promotionsService.listCoupons(req.user.organization_id, {
      status,
      q,
      page,
      limit,
    });
  }

  @Post('coupons')
  @Roles(...WRITE_ROLES)
  createCoupon(@Req() req: any, @Body() body: any) {
    return this.promotionsService.createCoupon(req.user, body);
  }

  @Get('coupons/:id')
  @Roles(...READ_ROLES)
  getCoupon(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.promotionsService.getCoupon(req.user.organization_id, id);
  }

  @Patch('coupons/:id')
  @Roles(...WRITE_ROLES)
  updateCoupon(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.promotionsService.updateCoupon(req.user, id, body);
  }

  @Post('coupons/:id/status')
  @Roles(...WRITE_ROLES)
  setStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.promotionsService.setStatus(
      req.user,
      id,
      body?.status,
    );
  }

  @Post('coupons/validate')
  @Roles(...OPERATOR_ROLES)
  validateCoupon(@Req() req: any, @Body() body: any): Promise<any> {
    return this.promotionsService.validateCoupon(req.user.organization_id, body);
  }

  @Post('coupons/:id/redeem')
  @Roles(...OPERATOR_ROLES)
  redeemCoupon(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.promotionsService.redeemCoupon(req.user, id, body);
  }

  @Get('redemptions')
  @Roles(...READ_ROLES)
  listRedemptions(
    @Req() req: any,
    @Query('coupon_id') couponId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.promotionsService.listRedemptions(req.user.organization_id, {
      coupon_id: couponId,
      page,
      limit,
    });
  }
}