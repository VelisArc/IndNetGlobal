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
import { TransportService } from './transport.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/transport')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class TransportController {
  constructor(private readonly transportService: TransportService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.transportService.getSummary(req.user.organization_id);
  }

  @Get('carriers')
  @Roles(...READ_ROLES)
  carriers(
    @Req() req: any,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.transportService.listCarriers(
      req.user.organization_id,
      includeInactive === 'true',
    );
  }

  @Post('carriers')
  @Roles(...WRITE_ROLES)
  createCarrier(@Req() req: any, @Body() body: any) {
    return this.transportService.createCarrier(req.user, body ?? {});
  }

  @Post('carriers/:id')
  @Roles(...WRITE_ROLES)
  updateCarrier(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.transportService.updateCarrier(req.user, id, body ?? {});
  }

  @Get('rate-cards')
  @Roles(...READ_ROLES)
  rateCards(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.transportService.listRateCards(req.user.organization_id, { from, to });
  }

  @Post('rate-cards')
  @Roles(...WRITE_ROLES)
  createRateCard(@Req() req: any, @Body() body: any) {
    return this.transportService.createRateCard(req.user, body ?? {});
  }

  @Post('rate-cards/:id/deactivate')
  @Roles(...WRITE_ROLES)
  deactivateRateCard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.transportService.deactivateRateCard(req.user, id);
  }

  @Get('quote')
  @Roles(...READ_ROLES)
  quote(@Req() req: any, @Query() query: any) {
    return this.transportService.quoteFreight(req.user.organization_id, query ?? {});
  }

  @Post('quote')
  @Roles(...READ_ROLES)
  quotePost(@Req() req: any, @Body() body: any) {
    return this.transportService.quoteFreight(req.user.organization_id, body ?? {});
  }

  @Get('distance')
  @Roles(...READ_ROLES)
  distance(@Query('from') from: string, @Query('to') to: string) {
    return { distance_km: this.transportService.estimateDistance(from, to) };
  }

  @Get('bookings')
  @Roles(...READ_ROLES)
  bookings(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('carrierId') carrierId?: string,
    @Query('q') q?: string,
  ) {
    return this.transportService.listBookings(req.user.organization_id, {
      status,
      carrier_id: carrierId,
      q,
    });
  }

  @Post('bookings')
  @Roles(...WRITE_ROLES)
  createBooking(@Req() req: any, @Body() body: any) {
    return this.transportService.createBooking(req.user, body ?? {});
  }

  @Post('bookings/:id/transition')
  @Roles(...WRITE_ROLES)
  transition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.transportService.transitionBooking(
      req.user,
      id,
      String(body?.status ?? ''),
      body ?? {},
    );
  }
}