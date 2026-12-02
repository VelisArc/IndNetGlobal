import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import { FxManagementService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const fxRoles = [Role.SUPER_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN, Role.FINANCE_VIEWER];

@Controller('api/v1/private/fx-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FxManagementController {
  constructor(private readonly fx: FxManagementService) {}

  @Get('rates')
  @Roles(...fxRoles)
  async listRates(@Query('base') base?: string, @Query('quote') quote?: string) {
    return this.fx.listRates(base, quote);
  }

  @Post('rates')
  @Roles(...fxRoles)
  async upsertRate(@Body() body: any) {
    return this.fx.upsertRate(body);
  }

  @Post('convert')
  @Roles(...fxRoles)
  async convert(@Req() req: any, @Body() body: any) {
    return this.fx.convert(req.user.organization_id, req.user.id, body);
  }

  @Get('conversions')
  @Roles(...fxRoles)
  async conversions(@Req() req: any) {
    return this.fx.listConversions(req.user.organization_id);
  }

  @Get('gain-loss')
  @Roles(...fxRoles)
  async gainLoss(@Req() req: any) {
    return this.fx.listGainLoss(req.user.organization_id);
  }

  @Post('gain-loss')
  @Roles(...fxRoles)
  async upsertGainLoss(@Req() req: any, @Body() body: any) {
    return this.fx.upsertGainLoss(req.user.organization_id, body);
  }
}
