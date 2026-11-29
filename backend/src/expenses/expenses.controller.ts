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
import { ExpensesService } from './expenses.service';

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
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/expenses')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.expensesService.getSummary(req.user.organization_id);
  }

  @Get('policies')
  @Roles(...READ_ROLES)
  listPolicies(
    @Req() req: any,
    @Query('category') category?: string,
    @Query('is_active') isActive?: string,
    @Query('q') q?: string,
  ) {
    return this.expensesService.listPolicies(req.user.organization_id, {
      category,
      is_active: isActive,
      q,
    });
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  createPolicy(@Req() req: any, @Body() body: any) {
    return this.expensesService.createPolicy(req.user, body);
  }

  @Get('policies/:id')
  @Roles(...READ_ROLES)
  getPolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.expensesService.getPolicy(req.user.organization_id, id);
  }

  @Patch('policies/:id')
  @Roles(...WRITE_ROLES)
  updatePolicy(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.expensesService.updatePolicy(req.user, id, body);
  }

  @Delete('policies/:id')
  @Roles(...WRITE_ROLES)
  async removePolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.expensesService.removePolicy(req.user, id);
    return { deleted: true };
  }

  @Get('claims')
  @Roles(...READ_ROLES)
  listClaims(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('claimant_id') claimantId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.expensesService.listClaims(req.user.organization_id, {
      status,
      claimant_id: claimantId,
      from,
      to,
      q,
      page,
      limit,
    });
  }

  @Post('claims')
  @Roles(...WRITE_ROLES)
  createClaim(@Req() req: any, @Body() body: any) {
    return this.expensesService.createClaim(req.user, body);
  }

  @Get('claims/:id')
  @Roles(...READ_ROLES)
  getClaim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.expensesService.getClaimDetail(req.user.organization_id, id);
  }

  @Post('claims/:id/items')
  @Roles(...WRITE_ROLES)
  addItem(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) claimId: string,
    @Body() body: any,
  ) {
    return this.expensesService.addItem(req.user, claimId, body);
  }

  @Delete('items/:itemId')
  @Roles(...WRITE_ROLES)
  async removeItem(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    await this.expensesService.removeItem(req.user, itemId);
    return { deleted: true };
  }

  @Post('claims/:id/submit')
  @Roles(...WRITE_ROLES)
  submitClaim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.expensesService.submitClaim(req.user, id);
  }

  @Post('claims/:id/review')
  @Roles(...WRITE_ROLES)
  reviewClaim(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { action: 'approve' | 'reject'; notes?: string; rejection_reason?: string },
  ) {
    return this.expensesService.reviewClaim(req.user, id, body);
  }

  @Post('claims/:id/reimburse')
  @Roles(...WRITE_ROLES)
  reimburseClaim(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reimbursement_reference: string; payment_method: string },
  ) {
    return this.expensesService.reimburseClaim(req.user, id, body);
  }

  @Post('claims/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancelClaim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.expensesService.cancelClaim(req.user, id);
  }
}