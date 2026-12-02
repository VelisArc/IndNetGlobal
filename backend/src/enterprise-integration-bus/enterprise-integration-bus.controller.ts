import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { EnterpriseIntegrationBusService } from './enterprise-integration-bus.service';
import { parsePagination, requireString, requireFields, requireUuid } from '../utils/validation.util';

@Controller('api/v1/private/eib')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class EnterpriseIntegrationBusController {
  constructor(private readonly bus: EnterpriseIntegrationBusService) {}

  private orgId(req: any): string {
    return req.user.organization_id;
  }

  private actorId(req: any): string {
    return req.user.id;
  }

  /* ---------------------------------------------------------------- Publish */
  @Post('publish')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async publish(@Body() body: any, @Req() req: any) {
    requireFields(body, ['topic', 'payload']);
    const message = await this.bus.publish({
      organization_id: this.orgId(req),
      topic: requireString(body.topic, 'topic', { required: true }),
      payload: body.payload,
      subject: body.subject,
      message_type: body.message_type,
      correlation_id: body.correlation_id,
      causation_id: body.causation_id,
      headers: body.headers,
      max_retries: body.max_retries,
      validate_schema: body.validate_schema !== false,
      actor_user_id: this.actorId(req),
    });
    return { message_id: message.id, status: message.status, topic: message.topic };
  }

  /* ---------------------------------------------------------------- Messages */
  @Get('messages')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listMessages(@Query() query: any, @Req() req: any) {
    const { page, limit, skip, take } = parsePagination(query);
    const result = await this.bus.listMessages({
      organization_id: this.orgId(req),
      topic: query.topic,
      status: query.status,
      q: query.q,
      page,
      limit,
    });
    return { items: result.items, total: result.total, page, limit, skip, take };
  }

  @Post('messages/consume')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async consumeMessages(@Body() body: any, @Req() req: any) {
    requireFields(body, ['topic', 'consumer_id']);
    return this.bus.consumeMessages(
      this.orgId(req),
      requireString(body.topic, 'topic', { required: true }),
      requireString(body.consumer_id, 'consumer_id', { required: true }),
      body.batch_size,
    );
  }

  @Get('messages/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async getMessage(@Param('id') id: string, @Req() req: any) {
    requireUuid(id, 'id');
    return this.bus.getMessage(id, this.orgId(req));
  }

  @Post('messages/:id/replay')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async replayMessage(@Param('id') id: string, @Req() req: any) {
    requireUuid(id, 'id');
    return this.bus.replayMessage(id, this.orgId(req), this.actorId(req));
  }

  @Post('messages/:id/ack')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async acknowledgeMessage(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    requireUuid(id, 'id');
    requireFields(body, ['consumer_id']);
    return this.bus.acknowledgeMessage(
      id,
      this.orgId(req),
      requireString(body.consumer_id, 'consumer_id', { required: true }),
    );
  }

  @Post('messages/:id/fail')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async failMessage(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    requireUuid(id, 'id');
    requireFields(body, ['consumer_id', 'error']);
    return this.bus.failMessage(
      id,
      this.orgId(req),
      requireString(body.consumer_id, 'consumer_id', { required: true }),
      requireString(body.error, 'error', { required: true }),
    );
  }

  /* ---------------------------------------------------------------- Schemas */
  @Post('schemas')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async createSchema(@Body() body: any, @Req() req: any) {
    requireFields(body, ['name', 'version', 'schema']);
    return this.bus.createSchema({
      organization_id: this.orgId(req),
      name: requireString(body.name, 'name', { required: true }),
      version: requireString(body.version, 'version', { required: true }),
      topic: body.topic,
      schema: body.schema,
      description: body.description,
    });
  }

  @Get('schemas')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listSchemas(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query);
    return this.bus.listSchemas(this.orgId(req), query.q, page, limit);
  }

  /* ---------------------------------------------------------------- Routing */
  @Post('routing')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async createRoutingRule(@Body() body: any, @Req() req: any) {
    requireFields(body, ['name', 'source_topic', 'condition', 'target_topics']);
    const action = body.action || 'forward';
    if (!Array.isArray(body.target_topics) || (action !== 'drop' && body.target_topics.length === 0)) {
      throw new BadRequestException('target_topics must be a non-empty array');
    }
    return this.bus.createRoutingRule({
      organization_id: this.orgId(req),
      name: requireString(body.name, 'name', { required: true }),
      source_topic: requireString(body.source_topic, 'source_topic', { required: true }),
      condition: body.condition,
      target_topics: body.target_topics,
      action,
      transformation_id: body.transformation_id,
      priority: body.priority,
    });
  }

  @Get('routing')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async listRoutingRules(@Req() req: any) {
    return this.bus.listRoutingRules(this.orgId(req));
  }

  /* ------------------------------------------------------------- Transformations */
  @Post('transformations')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async createTransformation(@Body() body: any, @Req() req: any) {
    requireFields(body, ['name', 'source_topic', 'target_topic', 'mapping']);
    return this.bus.createTransformation({
      organization_id: this.orgId(req),
      name: requireString(body.name, 'name', { required: true }),
      source_topic: requireString(body.source_topic, 'source_topic', { required: true }),
      target_topic: requireString(body.target_topic, 'target_topic', { required: true }),
      mapping: body.mapping,
    });
  }

  @Get('transformations')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async listTransformations(@Req() req: any) {
    return this.bus.listTransformations(this.orgId(req));
  }

  /* ------------------------------------------------------------- Dead letters */
  @Get('dead-letters')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async listDeadLetters(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query);
    return this.bus.listDeadLetters(this.orgId(req), page, limit);
  }

  @Post('dead-letters/:id/replay')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async replayDeadLetter(@Param('id') id: string, @Req() req: any) {
    requireUuid(id, 'id');
    return this.bus.retryDeadLetter(id, this.orgId(req), this.actorId(req));
  }

  @Post('dead-letters/:id/discard')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async discardDeadLetter(@Param('id') id: string, @Req() req: any) {
    requireUuid(id, 'id');
    await this.bus.discardDeadLetter(id, this.orgId(req), this.actorId(req));
    return { success: true };
  }

  /* ------------------------------------------------------------- Replay jobs */
  @Get('replay')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async listReplayJobs(@Req() req: any, @Query() query: any) {
    const { page, limit } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });
    return this.bus.listReplayJobs(this.orgId(req), {
      status: query.status,
      page,
      limit,
    });
  }

  @Post('replay')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async createReplay(@Body() body: any, @Req() req: any) {
    requireFields(body, ['name', 'source_topic']);
    return this.bus.createReplayJob({
      organization_id: this.orgId(req),
      name: requireString(body.name, 'name', { required: true }),
      source_topic: requireString(body.source_topic, 'source_topic', { required: true }),
      filter: body.filter,
    });
  }

  @Get('replay/:id')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async getReplay(@Param('id') id: string, @Req() req: any) {
    requireUuid(id, 'id');
    return this.bus.getReplayJob(id, this.orgId(req));
  }

  /* ------------------------------------------------------------- Metrics */
  @Get('metrics')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async metrics(@Req() req: any) {
    return this.bus.getMetrics(this.orgId(req));
  }
}
