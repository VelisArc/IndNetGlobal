import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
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
import { CbamService } from './cbam.service';
import { parsePagination } from '../utils/validation.util';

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

@Controller('api/v1/private/cbam')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CbamController {
  constructor(private readonly cbamService: CbamService) {}

  @Get('reports')
  @Roles(...READ_ROLES)
  listReports(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.cbamService.listReports(req.user.organization_id, {
      status,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('reports')
  @Roles(...WRITE_ROLES)
  createReport(@Req() req: any, @Body() body: any) {
    return this.cbamService.createReport(req.user, body);
  }

  @Get('reports/:id')
  @Roles(...READ_ROLES)
  getReport(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cbamService.getReport(req.user.organization_id, id);
  }

  @Post('reports/:id')
  @Roles(...WRITE_ROLES)
  updateReport(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.cbamService.updateReport(
      req.user,
      req.user.organization_id,
      id,
      body,
    );
  }

  @Post('reports/:id/submit')
  @Roles(...WRITE_ROLES)
  submitReport(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cbamService.submitReport(
      req.user,
      req.user.organization_id,
      id,
    );
  }

  @Post('reports/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveReport(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cbamService.archiveReport(
      req.user,
      req.user.organization_id,
      id,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.cbamService.getSummary(req.user.organization_id);
  }
}
