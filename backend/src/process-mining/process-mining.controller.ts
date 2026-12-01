import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
  UseGuards,
  BadRequestException,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { ProcessMiningService } from './process-mining.service';
import { parsePagination, requireFields, requireString, requireUuid } from '../utils/validation.util';

@Controller('api/v1/private/pm')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ProcessMiningController {
  constructor(private readonly pm: ProcessMiningService) {}

  private orgId(req: any): string {
    return req.user.organization_id;
  }

  private actorId(req: any): string {
    return req.user.id;
  }

  /* ------------------------------------------------- Events */
  @Post('events')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async ingestEvent(@Body() body: any, @Req() req: any) {
    requireFields(body, ['case_id', 'activity_name']);
    return this.pm.ingestEvent({
      organization_id: this.orgId(req),
      case_id: requireString(body.case_id, 'case_id', { required: true }),
      activity_name: requireString(body.activity_name, 'activity_name', { required: true }),
      activity_type: body.activity_type,
      resource_user: body.resource_user,
      timestamp: body.timestamp,
      lifecycle_state: body.lifecycle_state,
      attributes: body.attributes,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('events')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listEvents(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query);
    return this.pm.listEvents({
      organization_id: this.orgId(req),
      case_id: query.case_id,
      activity_name: query.activity_name,
      page,
      limit,
    });
  }

  /* ------------------------------------------------- Models */
  @Post('models')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async discoverModel(@Body() body: any, @Req() req: any) {
    requireFields(body, ['process_scope', 'name']);
    return this.pm.discoverModel({
      organization_id: this.orgId(req),
      process_scope: requireString(body.process_scope, 'process_scope', { required: true }),
      name: requireString(body.name, 'name', { required: true }),
      actor_user_id: this.actorId(req),
    });
  }

  @Get('models')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listModels(@Req() req: any) {
    return this.pm.listModels(this.orgId(req));
  }

  @Get('models/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async getModel(@Param('id') id: string, @Req() req: any) {
    requireUuid(id, 'id');
    return this.pm.getModel(id, this.orgId(req));
  }

  /* ------------------------------------------------- Variants */
  @Post('variants')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async computeVariants(@Body() body: any, @Req() req: any) {
    requireFields(body, ['model_id']);
    return this.pm.computeVariants({
      organization_id: this.orgId(req),
      model_id: body.model_id,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('variants')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listVariants(@Query() query: any, @Req() req: any) {
    return this.pm.listVariants(this.orgId(req), query.model_id);
  }

  /* ------------------------------------------------- Bottlenecks */
  @Post('bottlenecks')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async detectBottlenecks(@Body() body: any, @Req() req: any) {
    requireFields(body, ['model_id']);
    return this.pm.detectBottlenecks({
      organization_id: this.orgId(req),
      model_id: body.model_id,
      actor_user_id: this.actorId(req),
      threshold_wait_hours: body.threshold_wait_hours,
    });
  }

  @Get('bottlenecks')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async listBottlenecks(@Query() query: any, @Req() req: any) {
    return this.pm.listBottlenecks(this.orgId(req), query.model_id);
  }

  /* ------------------------------------------------- Conformance */
  @Post('conformance')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async checkConformance(@Body() body: any, @Req() req: any) {
    requireFields(body, ['model_id', 'case_id']);
    return this.pm.checkConformance({
      organization_id: this.orgId(req),
      model_id: body.model_id,
      case_id: body.case_id,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('conformance')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listConformance(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query);
    return this.pm.listConformance({
      organization_id: this.orgId(req),
      model_id: query.model_id,
      verdict: query.verdict,
      page,
      limit,
    });
  }

  /* ------------------------------------------------- Metrics */
  @Get('metrics')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async metrics(@Req() req: any) {
    return this.pm.getMetrics(this.orgId(req));
  }
}
