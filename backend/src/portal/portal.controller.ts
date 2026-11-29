import {
  Body,
  Controller,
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
import { PortalService } from './portal.service';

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
];

/** Workspace-side management of supplier portal invites and submissions. */
@Controller('api/v1/private/portal')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PortalController {
  constructor(private readonly portalService: PortalService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.portalService.getSummary(req.user);
  }

  @Get('invites')
  @Roles(...READ_ROLES)
  listInvites(@Req() req: any) {
    return this.portalService.listInvites(req.user);
  }

  @Post('invites')
  @Roles(...WRITE_ROLES)
  createInvite(@Req() req: any, @Body() body: any) {
    return this.portalService.createInvite(req.user, body);
  }

  @Post('invites/:id/revoke')
  @Roles(...WRITE_ROLES)
  revokeInvite(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.portalService.revokeInvite(req.user, id);
  }

  @Post('invites/:id/regenerate')
  @Roles(...WRITE_ROLES)
  regenerateInvite(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.portalService.regenerateInvite(req.user, id);
  }

  @Get('invites/:id/logs')
  @Roles(...READ_ROLES)
  inviteLogs(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('limit') limit?: string,
  ) {
    const parsed = Number(limit);
    return this.portalService.listInviteLogs(
      req.user,
      id,
      Number.isInteger(parsed) ? parsed : 100,
    );
  }

  @Get('asns')
  @Roles(...READ_ROLES)
  listAsns(@Req() req: any) {
    return this.portalService.listAsns(req.user);
  }

  @Post('asns/:id/confirm')
  @Roles(...WRITE_ROLES)
  confirmAsn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.portalService.confirmAsn(req.user, id);
  }

  @Get('invoice-references')
  @Roles(...READ_ROLES)
  listInvoiceSubmissions(@Req() req: any) {
    return this.portalService.listInvoiceSubmissions(req.user);
  }

  @Post('invoice-references/:id/accept')
  @Roles(...WRITE_ROLES)
  acceptInvoice(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.portalService.reviewInvoiceSubmission(req.user, id, true, body?.notes);
  }

  @Post('invoice-references/:id/reject')
  @Roles(...WRITE_ROLES)
  rejectInvoice(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.portalService.reviewInvoiceSubmission(req.user, id, false, body?.notes);
  }

  @Get('messages')
  @Roles(...READ_ROLES)
  listMessages(@Req() req: any, @Query('invite_id') inviteId?: string) {
    return this.portalService.listMessages(req.user, inviteId);
  }

  @Post('messages')
  @Roles(...WRITE_ROLES)
  replyToSupplier(@Req() req: any, @Body() body: any) {
    return this.portalService.replyToSupplier(req.user, body);
  }

  @Patch('messages/:inviteId/read')
  @Roles(...WRITE_ROLES)
  markRead(@Req() req: any, @Param('inviteId', ParseUUIDPipe) inviteId: string) {
    return this.portalService.markMessagesRead(req.user, inviteId);
  }
}