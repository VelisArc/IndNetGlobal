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
import { AutomatedReconciliationService } from './automated-reconciliation.service';
import {
  parseBoundedInt,
  parsePagination,
} from '../utils/validation.util';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.FINANCE_VIEWER,
  Role.APPROVER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.FINANCE_VIEWER,
  Role.APPROVER,
];

@Controller('api/v1/private/automated-reconciliation')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AutomatedReconciliationController {
  constructor(
    private readonly reconciliationService: AutomatedReconciliationService,
  ) {}

  @Get('matches')
  @Roles(...READ_ROLES)
  listMatches(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('match_type') matchType?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.reconciliationService.listMatches(req.user.organization_id, {
      status,
      matchType,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('matches')
  @Roles(...WRITE_ROLES)
  createMatch(@Req() req: any, @Body() body: any) {
    return this.reconciliationService.createMatch(req.user, body);
  }

  @Get('matches/:id')
  @Roles(...READ_ROLES)
  getMatch(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reconciliationService.getMatch(req.user.organization_id, id);
  }

  @Post('matches/:id/reconcile')
  @Roles(...WRITE_ROLES)
  reconcile(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { auto_match?: boolean; confidence_threshold?: number },
  ) {
    return this.reconciliationService.reconcile(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Post('matches/:id/match-pair')
  @Roles(...WRITE_ROLES)
  matchPair(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      bank_line_id: string;
      erp_line_id: string;
      match_type?: string;
      confidence?: number;
    },
  ) {
    return this.reconciliationService.matchPair(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.reconciliationService.getSummary(req.user.organization_id);
  }

  @Get('unmatched')
  @Roles(...READ_ROLES)
  getUnmatched(@Req() req: any) {
    return this.reconciliationService.getUnmatched(req.user.organization_id);
  }

  @Post('matches/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveMatch(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reconciliationService.archiveMatch(
      req.user.organization_id,
      id,
      req.user,
    );
  }
}
