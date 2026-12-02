import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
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
import { FeatureExperimentsService } from './feature-experiments.service';
import type {
  CreateExperimentInput,
  CreateFlagInput,
  ExperimentActor,
  RecordEventInput,
  UpdateFlagInput,
} from './feature-experiments.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/feature-experiments')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FeatureExperimentsController {
  constructor(private readonly service: FeatureExperimentsService) {}

  private actor(req: any): ExperimentActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  /** Declared before /flags/:id-style routes so evaluation keys never collide. */
  @Get('flags/:key/enabled')
  @Roles(...READ_ROLES)
  enabled(
    @Req() req: any,
    @Param('key') key: string,
    @Query('org') org?: string,
    @Query('roles') roles?: string,
  ) {
    return this.service.isEnabled(req.user.organization_id, key, {
      user_id: req.user.id || req.user.sub,
      org,
      roles: roles ? roles.split(',').map((role) => role.trim()).filter(Boolean) : [],
    });
  }

  @Get('flags')
  @Roles(...READ_ROLES)
  flags(@Req() req: any) {
    return this.service.listFlags(req.user.organization_id);
  }

  @Post('flags')
  @Roles(...WRITE_ROLES)
  createFlag(@Req() req: any, @Body() body: CreateFlagInput) {
    return this.service.createFlag(this.actor(req), body || {});
  }

  @Patch('flags/:id')
  @Roles(...WRITE_ROLES)
  updateFlag(@Req() req: any, @Param('id') id: string, @Body() body: UpdateFlagInput) {
    return this.service.updateFlag(req.user.organization_id, req.user.id || req.user.sub, id, body || {});
  }

  @Delete('flags/:id')
  @Roles(...WRITE_ROLES)
  deleteFlag(@Req() req: any, @Param('id') id: string) {
    return this.service.deleteFlag(req.user.organization_id, req.user.id || req.user.sub, id);
  }

  @Get('experiments')
  @Roles(...READ_ROLES)
  experiments(@Req() req: any) {
    return this.service.listExperiments(req.user.organization_id);
  }

  @Post('experiments')
  @Roles(...WRITE_ROLES)
  createExperiment(@Req() req: any, @Body() body: CreateExperimentInput) {
    return this.service.createExperiment(this.actor(req), body || {});
  }

  @Patch('experiments/:id/status')
  @Roles(...WRITE_ROLES)
  experimentStatus(@Req() req: any, @Param('id') id: string, @Body() body: { status?: string }) {
    return this.service.updateExperimentStatus(
      req.user.organization_id,
      req.user.id || req.user.sub,
      id,
      String(body?.status || ''),
    );
  }

  @Post('events')
  @Roles(...WRITE_ROLES)
  recordEvent(@Req() req: any, @Body() body: RecordEventInput) {
    return this.service.recordEvent(this.actor(req), body || {});
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }
}
