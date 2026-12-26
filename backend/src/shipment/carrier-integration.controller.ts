import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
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

  @Public()
  @Post('webhooks/shipment-carrier')
  receive(@Headers('authorization') authorization: string, @Body() body: any) {
    return this.integrations.receive(authorization, body);
  }
}
