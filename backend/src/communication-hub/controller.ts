import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { CommunicationHubService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const readRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const writeRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

const adminRoles = [Role.SUPER_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN];

@ApiTags('Communication Hub')
@Controller('api/v1/private/communication-hub')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CommunicationHubController {
  constructor(private readonly hub: CommunicationHubService) {}

  // ---------------- Channels ----------------

  @Get('channels')
  @Roles(...readRoles)
  @ApiOperation({ summary: 'List communication channels with SLA windows' })
  async channels(@Req() req: any) {
    return this.hub.listChannels(req.user.organization_id);
  }

  @Post('channels')
  @Roles(...adminRoles)
  @ApiOperation({ summary: 'Create a communication channel' })
  async createChannel(@Req() req: any, @Body() body: any) {
    return this.hub.createChannel(req.user.organization_id, req.user, body);
  }

  @Patch('channels/:id')
  @Roles(...adminRoles)
  @ApiOperation({ summary: 'Update or pause a communication channel' })
  async updateChannel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.updateChannel(req.user.organization_id, req.user, id, body);
  }

  // ---------------- Contacts ----------------

  @Get('contacts')
  @Roles(...readRoles)
  @ApiOperation({ summary: 'List and search resolved contacts' })
  async contacts(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('blocked') blocked?: string,
  ) {
    return this.hub.listContacts(req.user.organization_id, {
      status,
      search,
      blocked: blocked === undefined ? undefined : blocked === 'true',
    });
  }

  @Post('contacts')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Create a contact' })
  async createContact(@Req() req: any, @Body() body: any) {
    return this.hub.createContact(req.user.organization_id, req.user, body);
  }

  @Patch('contacts/:id')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Update a contact, including do-not-disturb state' })
  async updateContact(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.updateContact(req.user.organization_id, req.user, id, body);
  }

  @Post('contacts/:id/identities')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Attach a channel handle to a contact' })
  async addIdentity(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.addIdentity(req.user.organization_id, req.user, {
      contactId: id,
      channelType: body.channel_type,
      handle: body.handle,
      verified: body.verified,
    });
  }

  @Get('contacts/:id/identities')
  @Roles(...readRoles)
  @ApiOperation({ summary: 'List the channel handles resolved onto a contact' })
  async listIdentities(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.hub.listIdentities(req.user.organization_id, id);
  }

  @Post('contacts/:id/merge')
  @Roles(...adminRoles)
  @ApiOperation({ summary: 'Merge another contact into this one' })
  async mergeContact(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.mergeContacts(
      req.user.organization_id,
      req.user,
      body.source_contact_id,
      id,
    );
  }

  @Post('contacts/:id/recompute')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Recompute engagement score and counters' })
  async recomputeContact(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.hub.recomputeContactStats(req.user.organization_id, id);
  }

  // ---------------- Conversations ----------------

  @Get('conversations')
  @Roles(...readRoles)
  @ApiOperation({ summary: 'List conversations with backlog filters' })
  async conversations(
    @Req() req: any,
    @Query('state') state?: string,
    @Query('channel_id') channelId?: string,
    @Query('contact_id') contactId?: string,
    @Query('assigned_to') assignedTo?: string,
    @Query('priority') priority?: string,
    @Query('breached_only') breachedOnly?: string,
    @Query('unassigned_only') unassignedOnly?: string,
    @Query('limit') limit?: string,
  ) {
    return this.hub.listConversations(req.user.organization_id, {
      state,
      channelId,
      contactId,
      assignedTo,
      priority,
      breachedOnly: breachedOnly === 'true',
      unassignedOnly: unassignedOnly === 'true',
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('conversations/backlog')
  @Roles(...readRoles)
  @ApiOperation({ summary: 'Backlog by priority with breach ageing' })
  async backlog(@Req() req: any) {
    return this.hub.getBacklog(req.user.organization_id);
  }

  @Get('conversations/:id')
  @Roles(...readRoles)
  @ApiOperation({ summary: 'Fetch a conversation with its full message thread' })
  async getConversation(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.hub.getConversation(req.user.organization_id, id);
  }

  @Post('conversations')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Open a conversation from an inbound or outbound event' })
  async openConversation(@Req() req: any, @Body() body: any) {
    return this.hub.openConversation(req.user.organization_id, req.user, body);
  }

  @Post('conversations/:id/replies')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Append a reply or an internal note' })
  async reply(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.appendReply(req.user.organization_id, req.user, id, body);
  }

  @Post('conversations/:id/assign')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Assign a conversation to a member' })
  async assign(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.assignConversation(
      req.user.organization_id,
      req.user,
      id,
      body.assigned_to || null,
      body.assigned_to_name,
    );
  }

  @Post('conversations/:id/auto-assign')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Apply the winning routing rule' })
  async autoAssign(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.hub.autoAssign(req.user.organization_id, id);
  }

  @Post('conversations/:id/state')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Move a conversation through its lifecycle' })
  async transition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.transitionConversation(
      req.user.organization_id,
      req.user,
      id,
      body.state,
      body.note,
    );
  }

  @Put('conversations/:id/priority')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Escalate or de-escalate priority' })
  async setPriority(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.setConversationPriority(
      req.user.organization_id,
      req.user,
      id,
      body.priority,
    );
  }

  @Put('conversations/:id/tags')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Replace the tag set on a conversation' })
  async setTags(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.tagConversation(
      req.user.organization_id,
      req.user,
      id,
      Array.isArray(body.tags) ? body.tags : [],
    );
  }

  @Post('messages/:id/delivery')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Record an outbound delivery event' })
  async delivery(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.recordDelivery(
      req.user.organization_id,
      id,
      body.status,
      body.provider_message_id,
      body.failure_reason,
    );
  }

  // ---------------- Routing rules ----------------

  @Get('routing-rules')
  @Roles(...readRoles)
  @ApiOperation({ summary: 'List routing rules in evaluation order' })
  async routingRules(@Req() req: any) {
    return this.hub.listRoutingRules(req.user.organization_id);
  }

  @Post('routing-rules')
  @Roles(...adminRoles)
  @ApiOperation({ summary: 'Create a routing rule' })
  async createRoutingRule(@Req() req: any, @Body() body: any) {
    return this.hub.createRoutingRule(req.user.organization_id, req.user, body);
  }

  @Patch('routing-rules/:id')
  @Roles(...adminRoles)
  @ApiOperation({ summary: 'Update a routing rule' })
  async updateRoutingRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.updateRoutingRule(req.user.organization_id, req.user, id, body);
  }

  @Delete('routing-rules/:id')
  @Roles(...adminRoles)
  @ApiOperation({ summary: 'Delete a routing rule' })
  async deleteRoutingRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.hub.deleteRoutingRule(req.user.organization_id, req.user, id);
    return { deleted: true };
  }

  // ---------------- Snippets ----------------

  @Get('snippets')
  @Roles(...readRoles)
  @ApiOperation({ summary: 'List approved reply snippets' })
  async snippets(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('channel_scope') channelScope?: string,
    @Query('search') search?: string,
  ) {
    return this.hub.listSnippets(req.user.organization_id, {
      status,
      channelScope,
      search,
    });
  }

  @Post('snippets')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Create a reply snippet' })
  async createSnippet(@Req() req: any, @Body() body: any) {
    return this.hub.createSnippet(req.user.organization_id, req.user, body);
  }

  @Patch('snippets/:id')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Update or activate a reply snippet' })
  async updateSnippet(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hub.updateSnippet(req.user.organization_id, req.user, id, body);
  }

  @Delete('snippets/:id')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Delete a reply snippet' })
  async deleteSnippet(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.hub.deleteSnippet(req.user.organization_id, req.user, id);
    return { deleted: true };
  }

  // ---------------- Analytics ----------------

  @Get('analytics/channels')
  @Roles(...readRoles)
  @ApiOperation({ summary: 'Channel health: volume, SLA compliance, backlog' })
  async channelAnalytics(@Req() req: any) {
    return this.hub.getChannelAnalytics(req.user.organization_id);
  }

  @Post('analytics/sla-refresh')
  @Roles(...writeRoles)
  @ApiOperation({ summary: 'Re-evaluate SLA breach flags on open conversations' })
  async slaRefresh(@Req() req: any) {
    return this.hub.refreshSlaBreaches(req.user.organization_id);
  }
}