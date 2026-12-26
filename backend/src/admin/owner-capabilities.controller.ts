import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { PLATFORM_ADMIN_ROLES } from './platform-team.constants';
import { OwnerCapabilitiesService } from './owner-capabilities.service';

@Controller('api/v1/private/admin')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles(...PLATFORM_ADMIN_ROLES)
export class OwnerCapabilitiesController {
  constructor(private readonly capabilities: OwnerCapabilitiesService) {}

  @Get('capabilities')
  getCapabilities() {
    return this.capabilities.getRegister();
  }
}
