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
import { StripeConnectService } from './services/stripe-connect.service';
import { parsePagination } from '../utils/validation.util';

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

@Controller('api/v1/private/stripe-connect')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class StripeConnectController {
  constructor(private readonly stripeService: StripeConnectService) {}

  @Get('accounts')
  @Roles(...READ_ROLES)
  listAccounts(@Req() req: any) {
    return this.stripeService.listAccounts(req.user.organization_id);
  }

  @Get('accounts/status')
  @Roles(...READ_ROLES)
  getAccountStatus(@Req() req: any) {
    return this.stripeService.getAccountStatus(req.user.organization_id);
  }

  @Post('accounts/onboarding-link')
  @Roles(...WRITE_ROLES)
  createOnboardingLink(@Req() req: any, @Body() body: { return_url?: string; refresh_url?: string }) {
    return this.stripeService.createOnboardingLink(req.user.organization_id, req.user.id, body);
  }

  @Get('payouts')
  @Roles(...READ_ROLES)
  listPayouts(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.stripeService.listPayouts(req.user.organization_id, {
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Get('transactions')
  @Roles(...READ_ROLES)
  listTransactions(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.stripeService.listTransactions(req.user.organization_id, {
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.stripeService.getPayoutSummary(req.user.organization_id);
  }

  @Post('webhook')
  @Roles(...READ_ROLES)
  async webhook(@Req() req: any, @Body() body: any) {
    return this.stripeService.handleWebhookEvent(body, req.user.organization_id);
  }
}
