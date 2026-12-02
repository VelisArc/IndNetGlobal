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
import { GdprService } from './services/gdpr.service';
import type { DataSubjectRequestStatus } from './entities/gdpr-entities';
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
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

@Controller('api/v1/private/gdpr')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class GdprController {
  constructor(private readonly gdprService: GdprService) {}

  @Get('requests')
  @Roles(...READ_ROLES)
  listRequests(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.gdprService.listRequests(req.user.organization_id, {
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Post('requests')
  @Roles(...WRITE_ROLES)
  createRequest(@Req() req: any, @Body() body: any) {
    return this.gdprService.createRequest(req.user.organization_id, req.user.id, req.user.id, body);
  }

  @Get('requests/:id')
  @Roles(...READ_ROLES)
  getRequest(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.gdprService.getRequest(req.user.organization_id, id);
  }

  @Patch('requests/:id/status')
  @Roles(...WRITE_ROLES)
  updateRequestStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: DataSubjectRequestStatus; rejection_reason?: string },
  ) {
    return this.gdprService.updateRequestStatus(req.user.organization_id, id, req.user.id, body.status, body.rejection_reason);
  }

  @Get('consents')
  @Roles(...READ_ROLES)
  listConsents(@Req() req: any, @Query('user_id') userId?: string) {
    return this.gdprService.listConsents(req.user.organization_id, userId);
  }

  @Post('consents')
  @Roles(...WRITE_ROLES)
  recordConsent(@Req() req: any, @Body() body: any) {
    return this.gdprService.recordConsent(req.user.organization_id, req.user.id, req.user.id, body);
  }

  @Post('consents/:id/withdraw')
  @Roles(...WRITE_ROLES)
  withdrawConsent(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.gdprService.withdrawConsent(req.user.organization_id, req.user.id, id, req.user.id);
  }

  @Post('exports')
  @Roles(...WRITE_ROLES)
  createDataExport(@Req() req: any) {
    return this.gdprService.createDataExport(req.user.organization_id, req.user.id, req.user.id);
  }

  @Get('exports')
  @Roles(...READ_ROLES)
  listDataExports(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.gdprService.listDataExports(req.user.organization_id, {
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Get('privacy-summary')
  @Roles(...READ_ROLES)
  privacySummary(@Req() req: any) {
    return this.gdprService.getPrivacySummary(req.user.organization_id);
  }
}
