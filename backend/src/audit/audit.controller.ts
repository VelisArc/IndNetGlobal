import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuditService } from './audit.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/auth/roles.decorator.js';

@Controller('api/v1/audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  async getAll(@Query('orgId') orgId?: string, @Query('userId') userId?: string) {
    if (orgId) return this.auditService.findByOrg(orgId);
    if (userId) return this.auditService.findByUser(userId);
    return this.auditService.findAll();
  }
}
