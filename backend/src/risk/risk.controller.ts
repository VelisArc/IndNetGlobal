import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RiskService } from './risk.service';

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
];

@Controller('api/v1/private/risk')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class RiskController {
  constructor(private readonly riskService: RiskService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.riskService.getSummary(req.user.organization_id);
  }

  @Get('config')
  @Roles(...READ_ROLES)
  getConfig(@Req() req: any) {
    return this.riskService.getConfig(req.user.organization_id);
  }

  @Put('config')
  @Roles(...WRITE_ROLES)
  updateConfig(@Req() req: any, @Body() body: any) {
    return this.riskService.updateConfig(req.user.organization_id, body || {});
  }

  @Post('sweep')
  @Roles(...WRITE_ROLES)
  sweep(@Req() req: any) {
    return this.riskService.sweep(req.user.organization_id);
  }

  @Get('suppliers')
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('band') band?: string,
    @Query('limit') limit?: string,
  ) {
    return this.riskService.listSnapshots(req.user.organization_id, {
      band,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('suppliers/:supplierId/score')
  @Roles(...WRITE_ROLES)
  score(
    @Req() req: any,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
  ) {
    return this.riskService.scoreSupplier(req.user.organization_id, supplierId);
  }

  @Get('suppliers/:supplierId/history')
  @Roles(...READ_ROLES)
  history(
    @Req() req: any,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
  ) {
    return this.riskService.getSupplierHistory(
      req.user.organization_id,
      supplierId,
    );
  }

  @Post('suppliers/:supplierId/override')
  @Roles(...WRITE_ROLES)
  override(
    @Req() req: any,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Body() body: any,
  ) {
    return this.riskService.overrideSnapshot(
      req.user.organization_id,
      supplierId,
      {
        adjustment: Number(body?.adjustment ?? 0),
        reason: String(body?.reason || ''),
      },
      { id: req.user.id, name: `${req.user.first_name || ''} ${req.user.last_name || ''}`.trim() },
    );
  }
}