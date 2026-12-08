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
import { parsePagination, requireFields } from '../utils/validation.util';
import { DataContractsService } from './data-contracts.service';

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
  Role.APPROVER,
];

@Controller('api/v1/private/data-contracts')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DataContractsController {
  constructor(private readonly service: DataContractsService) {}

  @Get('contracts')
  @Roles(...READ_ROLES)
  list(@Req() req: any, @Query() query: any) {
    const paging = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    return this.service.listContracts(req.user.organization_id, {
      status: query.status,
      domain: query.domain,
      owner_team: query.owner_team,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('contracts')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.createContract(req.user, body);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getRegistrySummary(req.user.organization_id);
  }

  @Get('contracts/:id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getContract(req.user.organization_id, id);
  }

  @Post('contracts/:id')
  @Roles(...WRITE_ROLES)
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateContract(req.user.organization_id, id, req.user, body);
  }

  @Get('contracts/:id/versions')
  @Roles(...READ_ROLES)
  versions(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listVersions(req.user.organization_id, id);
  }

  @Post('contracts/:id/versions')
  @Roles(...WRITE_ROLES)
  publish(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    requireFields(body, ['schema_definition']);
    return this.service.publishVersion(req.user.organization_id, id, req.user, body);
  }

  @Get('contracts/:id/versions/:version')
  @Roles(...READ_ROLES)
  version(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Param('version') version: string) {
    return this.service.getVersion(req.user.organization_id, id, version);
  }

  @Get('contracts/:id/versions/:fromVersion/compare/:toVersion')
  @Roles(...READ_ROLES)
  compare(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fromVersion') fromVersion: string,
    @Param('toVersion') toVersion: string,
  ) {
    return this.service.compareVersions(req.user.organization_id, id, fromVersion, toVersion);
  }

  @Get('contracts/:id/versions/:version/impact')
  @Roles(...READ_ROLES)
  impact(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('version') version: string,
  ) {
    return this.service.impactedSubscribers(req.user.organization_id, id, version);
  }

  @Post('contracts/:id/subscriptions')
  @Roles(...WRITE_ROLES)
  subscribe(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    requireFields(body, ['consumer']);
    return this.service.subscribe(req.user.organization_id, id, req.user, body);
  }

  @Post('contracts/:id/subscriptions/:subscriptionId/status')
  @Roles(...WRITE_ROLES)
  subscriptionStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('subscriptionId', ParseUUIDPipe) subscriptionId: string,
    @Body() body: { status?: string },
  ) {
    requireFields(body, ['status']);
    return this.service.changeSubscriptionStatus(
      req.user.organization_id,
      id,
      subscriptionId,
      req.user,
      body.status as string,
    );
  }

  @Post('contracts/:id/freshness-check')
  @Roles(...WRITE_ROLES)
  freshnessCheck(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.recordFreshnessBreach(req.user.organization_id, id, req.user, body);
  }

  @Post('contracts/:id/validate')
  @Roles(...WRITE_ROLES)
  validate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    requireFields(body, ['payload']);
    return this.service.validatePayload(req.user.organization_id, id, req.user, body);
  }

  @Get('contracts/:id/violations')
  @Roles(...READ_ROLES)
  violations(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Query('status') status?: string) {
    return this.service.listViolations(req.user.organization_id, id, status);
  }

  @Post('contracts/:id/violations/:violationId/resolve')
  @Roles(...WRITE_ROLES)
  resolveViolation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('violationId', ParseUUIDPipe) violationId: string,
    @Body() body: { status?: string },
  ) {
    return this.service.resolveViolation(
      req.user.organization_id,
      id,
      violationId,
      req.user,
      body,
    );
  }
}