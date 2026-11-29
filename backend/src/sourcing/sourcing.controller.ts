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
import { SourcingService } from './sourcing.service';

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

@Controller('api/v1/private/sourcing')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SourcingController {
  constructor(private readonly sourcingService: SourcingService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.sourcingService.getSummary(req.user.organization_id);
  }

  @Get('rfx')
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('q') q?: string,
  ) {
    return this.sourcingService.listRfx(req.user.organization_id, {
      status,
      type,
      q,
    });
  }

  @Post('rfx')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.sourcingService.createRfx(req.user, body);
  }

  @Get('rfx/:id')
  @Roles(...READ_ROLES)
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.sourcingService.getRfxDetail(req.user.organization_id, id);
  }

  @Post('rfx/:id/publish')
  @Roles(...WRITE_ROLES)
  publish(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.sourcingService.publishRfx(req.user, id);
  }

  @Post('rfx/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.sourcingService.cancelRfx(req.user, id, body?.reason);
  }

  @Post('rfx/:id/bids')
  @Roles(...WRITE_ROLES)
  submitBid(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.sourcingService.submitBid(req.user, id, body);
  }

  @Post('rfx/:id/bids/:bidId/shortlist')
  @Roles(...WRITE_ROLES)
  shortlistBid(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('bidId', ParseUUIDPipe) bidId: string,
  ) {
    return this.sourcingService.shortlistBid(req.user, id, bidId);
  }

  @Post('rfx/:id/bids/:bidId/award')
  @Roles(...WRITE_ROLES)
  awardBid(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('bidId', ParseUUIDPipe) bidId: string,
    @Body() body: { notes?: string; delivery_date?: string },
  ) {
    return this.sourcingService.awardBid(req.user, id, bidId, body || {});
  }
}
