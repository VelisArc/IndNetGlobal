import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { parseBoundedInt } from '../utils/validation.util';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Role } from '../auth/dto/login.dto';
import { CarrierIntegrationService } from './carrier-integration.service';

@Controller('api/v1')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CarrierIntegrationController {
  constructor(private readonly integrations: CarrierIntegrationService) {}

  @Get('private/shipment-carrier-integrations')
  @Roles(Role.ORG_ADMIN)
  list(@Req() req: any) { return this.integrations.list(req.user.organization_id); }

  @Get('private/shipment-carrier-integrations/:id/events')
  @Roles(Role.ORG_ADMIN)
  events(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Query('page') page?: string) {
    return this.integrations.listEvents(req.user.organization_id, id, parseBoundedInt(page, 1, 1, 10000));
  }

  @Post('private/shipment-carrier-integrations')
  @Roles(Role.ORG_ADMIN)
  create(@Req() req: any, @Body() body: { carrier: string }) {
    return this.integrations.create(req.user.organization_id, req.user.id, body?.carrier);
  }

  @Post('private/shipment-carrier-integrations/:id/revoke')
  @Roles(Role.ORG_ADMIN)
  revoke(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrations.revoke(req.user.organization_id, req.user.id, id);
  }

  @Post('private/shipment-carrier-integrations/:id/rotate')
  @Roles(Role.ORG_ADMIN)
  rotate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: { grace_hours?: number }) {
    return this.integrations.rotate(req.user.organization_id, req.user.id, id, body?.grace_hours);
  }

  @Public()
  @Post('webhooks/shipment-carrier')
  receive(@Headers('authorization') authorization: string, @Body() body: any) {
    return this.integrations.receive(authorization, body);
  }
}
