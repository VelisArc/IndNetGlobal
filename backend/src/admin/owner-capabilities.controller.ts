import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { PLATFORM_ADMIN_ROLES, PLATFORM_READ_ROLES } from './platform-team.constants';
import { OwnerCapabilitiesService } from './owner-capabilities.service';
import { OwnerActionCenterService } from './owner-action-center.service';

@Controller('api/v1/private/admin')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class OwnerCapabilitiesController {
  constructor(private readonly capabilities: OwnerCapabilitiesService, private readonly actionCenter: OwnerActionCenterService) {}

  @Get('capabilities')
  @Roles(...PLATFORM_ADMIN_ROLES)
  getCapabilities() {
    return this.capabilities.getRegister();
  }

  @Get('action-center')
  @Roles(...PLATFORM_READ_ROLES)
  getActionCenter(@Req() req: any) {
    return this.actionCenter.getQueues(req.user.role);
  }
}
