import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { DynamicDiscountingService } from './dynamic-discounting.service';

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
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];
const FINANCE_ROLES = [Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN];

@Controller('api/v1/private/dynamic-discounting')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DynamicDiscountingController {
  constructor(private readonly svc: DynamicDiscountingService) {}

  // ---------- Programs ----------

  @Post('programs')
  @Roles(...WRITE_ROLES)
  createProgram(@Req() req: any, @Body() body: any) {
    return this.svc.createProgram(req.user.organization_id, req.user.id, body);
  }

  @Get('programs')
  @Roles(...READ_ROLES)
  listPrograms(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listPrograms(req.user.organization_id, {
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('programs/:id')
  @Roles(...READ_ROLES)
  getProgram(@Req() req: any, @Param('id') id: string) {
    return this.svc.getProgramById(req.user.organization_id, id);
  }

  @Patch('programs/:id')
  @Roles(...WRITE_ROLES)
  updateProgram(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.updateProgram(req.user.organization_id, req.user.id, id, body);
  }

  // ---------- Offers ----------

  @Post('offers/generate')
  @Roles(...WRITE_ROLES)
  generateOffers(@Req() req: any, @Body() body: any) {
    return this.svc.generateOffers(req.user.organization_id, req.user.id, body);
  }

  @Get('offers')
  @Roles(...READ_ROLES)
  listOffers(
    @Req() req: any,
    @Query('program_id') program_id?: string,
    @Query('supplier_id') supplier_id?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listOffers(req.user.organization_id, {
      program_id,
      supplier_id,
      status,
      from,
      to,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('offers/:id')
  @Roles(...READ_ROLES)
  getOffer(@Req() req: any, @Param('id') id: string) {
    return this.svc.getOfferById(req.user.organization_id, id);
  }

  @Post('offers/:id/accept')
  @Roles(...WRITE_ROLES)
  acceptOffer(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.acceptOffer(
      req.user.organization_id,
      req.user.id,
      id,
      body?.pay_by_date,
    );
  }

  @Post('offers/:id/decline')
  @Roles(...WRITE_ROLES)
  declineOffer(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.declineOffer(req.user.organization_id, req.user.id, id, body?.reason);
  }

  @Post('offers/:id/void')
  @Roles(...WRITE_ROLES)
  voidOffer(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.voidOffer(req.user.organization_id, req.user.id, id, body?.reason);
  }

  @Post('offers/:id/pay')
  @Roles(...FINANCE_ROLES)
  markPaid(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.markPaid(req.user.organization_id, req.user.id, id, body || {});
  }

  // ---------- Payments & suppliers ----------

  @Get('payments')
  @Roles(...READ_ROLES)
  listPayments(
    @Req() req: any,
    @Query('offer_id') offer_id?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listPayments(req.user.organization_id, {
      offer_id,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('suppliers')
  @Roles(...READ_ROLES)
  suppliers(@Req() req: any) {
    return this.svc.listSupplierProfiles(req.user.organization_id);
  }

  // ---------- Analytics ----------

  @Get('analytics/summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any, @Query('program_id') program_id?: string) {
    return this.svc.summary(req.user.organization_id, program_id);
  }

  @Get('analytics/by-supplier')
  @Roles(...READ_ROLES)
  bySupplier(@Req() req: any) {
    return this.svc.bySupplier(req.user.organization_id);
  }

  @Get('analytics/cash-forecast')
  @Roles(...READ_ROLES)
  forecast(@Req() req: any, @Query('days') days?: string) {
    return this.svc.forecast(req.user.organization_id, days ? Number(days) : 30);
  }
}
