import {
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
import { HealthMonitorService } from './health-monitor.service';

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

@Controller('api/v1/private/health')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class HealthMonitorController {
  constructor(private readonly service: HealthMonitorService) {}

  @Get()
  @Roles(...READ_ROLES)
  status() {
    return this.service.getStatus();
  }

  @Post('run')
  @Roles(...READ_ROLES)
  run() {
    return this.service.runChecks();
  }

  @Get('history')
  @Roles(...READ_ROLES)
  history(
    @Req() req: any,
    @Query('component') component?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.getHistory(component, limit ? Number(limit) : 100);
  }
}
