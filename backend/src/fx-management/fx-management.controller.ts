import {
  Body,
  Controller,
  Get,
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
import { FxManagementService } from './fx-management.service';
import type {
  ConvertInput,
  FxActor,
  UpsertGainLossInput,
  UpsertRateInput,
} from './fx-management.service';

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
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/fx-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FxManagementController {
  constructor(private readonly service: FxManagementService) {}

  private actor(req: any): FxActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('rates')
  @Roles(...READ_ROLES)
  rates(@Req() req: any, @Query('base') base?: string, @Query('quote') quote?: string) {
    return this.service.listRates(req.user.organization_id, base, quote);
  }

  @Post('rates')
  @Roles(...WRITE_ROLES)
  upsertRate(@Req() req: any, @Body() body: UpsertRateInput) {
    return this.service.upsertRate(this.actor(req), body || {});
  }

  @Post('convert')
  @Roles(...WRITE_ROLES)
  convert(@Req() req: any, @Body() body: ConvertInput) {
    return this.service.convert(this.actor(req), body || {});
  }

  @Get('conversions')
  @Roles(...READ_ROLES)
  conversions(@Req() req: any) {
    return this.service.listConversions(req.user.organization_id);
  }

  @Get('gain-loss')
  @Roles(...READ_ROLES)
  gainLoss(@Req() req: any) {
    return this.service.listGainLoss(req.user.organization_id);
  }

  @Post('gain-loss')
  @Roles(...WRITE_ROLES)
  upsertGainLoss(@Req() req: any, @Body() body: UpsertGainLossInput) {
    return this.service.upsertGainLoss(this.actor(req), body || {});
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }
}
