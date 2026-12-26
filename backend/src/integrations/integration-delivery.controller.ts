import { Controller, ForbiddenException, Get, Patch, Post, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { parseBoundedInt, parsePagination } from '../utils/validation.util';
import { IntegrationDeliveryService } from './integration-delivery.service';

@Controller('api/v1/private/integrations')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles(Role.ORG_ADMIN)
export class IntegrationDeliveryController {
  constructor(private readonly service: IntegrationDeliveryService) {}

  private session(req: any) {
    if (req.apiKeyContext) throw new ForbiddenException('A workspace administrator session is required');
  }
  private key(req: any): string {
    if (req.apiKeyContext?.key_scope !== 'workspace') throw new ForbiddenException('A workspace integration key is required');
    return req.apiKeyContext.id;
  }

  @Get('subscriptions')
  configuration(@Req() req: any, @Query() query: any) {
    this.session(req);
    const { page, limit } = parsePagination(query, { defaultLimit: 50, maxLimit: 100 });
    const keyPage = parseBoundedInt(query.key_page, 1, 1, 1000000);
    return this.service.configuration(req.user.organization_id, page, keyPage, limit);
  }

  @Post('subscriptions')
  subscribe(@Req() req: any, @Body() body: any) {
    this.session(req);
    return this.service.subscribe(req.user.organization_id, req.user.id, body?.api_key_id, body?.topic);
  }

  @Patch('subscriptions/:id')
  update(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    this.session(req);
    return this.service.setEnabled(req.user.organization_id, req.user.id, id, body?.enabled);
  }

  @Post('subscriptions/:id/requeue')
  requeue(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    this.session(req);
    return this.service.requeue(req.user.organization_id, req.user.id, id, body?.delivery_ids);
  }

  @Get('subscriptions/:id/deliveries')
  history(@Req() req: any, @Param('id') id: string, @Query() query: any) {
    this.session(req);
    const { page, limit } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });
    return this.service.history(req.user.organization_id, id, page, limit, query.state);
  }

  @Post('events/claim')
  claim(@Req() req: any, @Body() body: any) {
    return this.service.claim(req.user.organization_id, this.key(req), parseBoundedInt(body?.limit, 50, 1, 100));
  }

  @Post('events/settle')
  settle(@Req() req: any, @Body() body: any) {
    return this.service.settle(req.user.organization_id, this.key(req), body?.lease_token, body?.ids, body?.outcome);
  }
}
