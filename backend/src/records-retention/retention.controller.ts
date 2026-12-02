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
import { RetentionActor, RetentionService } from './retention.service';
import type {
  RecordCategory,
  RecordStatus,
  RetentionPolicyStatus,
} from './entities';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

@Controller('api/v1/private/retention')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class RetentionController {
  constructor(private readonly service: RetentionService) {}

  private actor(req: any): RetentionActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Get('policies')
  @Roles(...READ_ROLES)
  policies(@Req() req: any, @Query('status') status?: RetentionPolicyStatus) {
    return this.service.listPolicies(req.user.organization_id, status);
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  createPolicy(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createPolicy(this.actor(req), body || {});
  }

  @Post('policies/:id/activate')
  @Roles(...WRITE_ROLES)
  activatePolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.activatePolicy(this.actor(req), id);
  }

  @Get('records')
  @Roles(...READ_ROLES)
  records(
    @Req() req: any,
    @Query('category') category?: RecordCategory,
    @Query('status') status?: RecordStatus,
    @Query('policy_id') policyId?: string,
  ) {
    return this.service.listRecords(req.user.organization_id, {
      category,
      status,
      policyId,
    });
  }

  @Get('records/:id')
  @Roles(...READ_ROLES)
  record(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getRecord(req.user.organization_id, id);
  }

  @Post('records')
  @Roles(...WRITE_ROLES)
  registerRecord(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.registerRecord(this.actor(req), body || {});
  }

  @Get('records/:id/events')
  @Roles(...READ_ROLES)
  recordEvents(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listRecordEvents(req.user.organization_id, id);
  }

  @Get('holds')
  @Roles(...READ_ROLES)
  holds(@Req() req: any, @Query('status') status?: 'active' | 'released') {
    return this.service.listHolds(req.user.organization_id, status);
  }

  @Get('holds/:id')
  @Roles(...READ_ROLES)
  hold(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getHold(req.user.organization_id, id);
  }

  @Post('holds')
  @Roles(...WRITE_ROLES)
  placeHold(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.placeHold(this.actor(req), body || {});
  }

  @Post('holds/:id/records/:recordId')
  @Roles(...WRITE_ROLES)
  addToHold(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ) {
    return this.service.addRecordToHold(this.actor(req), id, recordId);
  }

  @Post('holds/:id/release')
  @Roles(...WRITE_ROLES)
  releaseHold(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.releaseHold(this.actor(req), id, body || {});
  }

  @Post('disposal/preview')
  @Roles(...READ_ROLES)
  preview(@Req() req: any, @Body() body: Record<string, any> = {}) {
    return this.service.previewDisposal(
      req.user.organization_id,
      body?.as_of as string | undefined,
    );
  }

  @Post('disposal/execute')
  @Roles(...WRITE_ROLES)
  execute(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.executeDisposal(this.actor(req), body || {});
  }

  @Get('disposal/runs')
  @Roles(...READ_ROLES)
  runs(@Req() req: any) {
    return this.service.listRuns(req.user.organization_id);
  }

  @Get('events')
  @Roles(...READ_ROLES)
  events(@Req() req: any) {
    return this.service.listEvents(req.user.organization_id);
  }
}
