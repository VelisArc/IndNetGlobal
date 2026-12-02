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
import { PUNCHOUT_WRITE_ROLES, PunchoutActor, PunchoutService } from './punchout.service';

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

@Controller('api/v1/private/punchout')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PunchoutController {
  constructor(private readonly service: PunchoutService) {}

  private actor(req: any): PunchoutActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  async summary(@Req() req: any) {
    return this.service.summary(this.actor(req));
  }

  @Post('sweep-expired')
  @Roles(...PUNCHOUT_WRITE_ROLES)
  async sweepExpired(@Req() req: any) {
    return { expired: await this.service.sweepExpired(this.actor(req)) };
  }

  @Get('endpoints')
  @Roles(...READ_ROLES)
  async listEndpoints(@Req() req: any, @Query() query: any) {
    return this.service.listEndpoints(this.actor(req), query || {});
  }

  @Post('endpoints')
  @Roles(...PUNCHOUT_WRITE_ROLES)
  async createEndpoint(@Req() req: any, @Body() body: any) {
    return this.service.createEndpoint(this.actor(req), body || {});
  }

  @Patch('endpoints/:id/status')
  @Roles(...PUNCHOUT_WRITE_ROLES)
  async setEndpointStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.setEndpointStatus(this.actor(req), id, body || {});
  }

  @Get('sessions')
  @Roles(...READ_ROLES)
  async listSessions(@Req() req: any, @Query() query: any) {
    return this.service.listSessions(this.actor(req), query || {});
  }

  @Post('sessions')
  @Roles(...PUNCHOUT_WRITE_ROLES)
  async openSession(@Req() req: any, @Body() body: any) {
    return this.service.openSession(this.actor(req), body || {});
  }

  @Get('sessions/:id')
  @Roles(...READ_ROLES)
  async listItems(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listItems(this.actor(req), id);
  }

  @Post('sessions/:id/browse')
  @Roles(...PUNCHOUT_WRITE_ROLES)
  async browseSession(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.browseSession(this.actor(req), id);
  }

  @Post('sessions/:id/items')
  @Roles(...PUNCHOUT_WRITE_ROLES)
  async addItem(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.addItem(this.actor(req), id, body || {});
  }

  @Delete('sessions/:id/items/:itemId')
  @Roles(...PUNCHOUT_WRITE_ROLES)
  async removeItem(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ) {
    return this.service.removeItem(this.actor(req), id, itemId);
  }

  @Post('sessions/:id/cancel')
  @Roles(...PUNCHOUT_WRITE_ROLES)
  async cancelSession(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.cancelSession(this.actor(req), id, body || {});
  }

  @Post('sessions/:id/return')
  @Roles(...PUNCHOUT_WRITE_ROLES)
  async generateReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.generateReturn(this.actor(req), id, body || {});
  }

  @Get('returns')
  @Roles(...READ_ROLES)
  async listReturns(@Req() req: any, @Query() query: any) {
    return this.service.listReturns(this.actor(req), query || {});
  }

  @Get('returns/:id')
  @Roles(...READ_ROLES)
  async getReturn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getReturn(this.actor(req), id);
  }

  @Post('returns/:id/send')
  @Roles(...PUNCHOUT_WRITE_ROLES)
  async markReturnSent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.markReturnSent(this.actor(req), id, body || {});
  }

  @Patch('returns/:id/status')
  @Roles(...PUNCHOUT_WRITE_ROLES)
  async transitionReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.transitionReturn(this.actor(req), id, body || {});
  }

  @Get('events')
  @Roles(...READ_ROLES)
  async listEvents(@Req() req: any, @Query() query: any) {
    return this.service.listEvents(this.actor(req), query || {});
  }
}