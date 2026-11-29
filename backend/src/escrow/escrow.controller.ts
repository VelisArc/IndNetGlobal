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
import { EscrowService } from './escrow.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
  Role.APPROVER,
];

/** Funding, holding and refunding stay with procurement ownership. */
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

/** Releasing escrow to a supplier settles money, so finance gets a seat. */
const RELEASE_ROLES = [...WRITE_ROLES, Role.FINANCE_VIEWER];

@Controller('api/v1/private/escrow')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class EscrowController {
  constructor(private readonly escrowService: EscrowService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.escrowService.getSummary(req.user.organization_id);
  }

  @Get('milestones')
  @Roles(...READ_ROLES)
  listMilestones(
    @Req() req: any,
    @Query('po_id') poId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.escrowService.listMilestones(req.user.organization_id, {
      po_id: poId,
      status,
      page,
      limit,
    });
  }

  @Post('milestones')
  @Roles(...WRITE_ROLES)
  createSchedule(@Req() req: any, @Body() body: any) {
    return this.escrowService.createSchedule(req.user, body);
  }

  @Get('purchase-orders/:poId/schedule')
  @Roles(...READ_ROLES)
  getSchedule(
    @Req() req: any,
    @Param('poId', ParseUUIDPipe) poId: string,
  ) {
    return this.escrowService.getSchedule(req.user.organization_id, poId);
  }

  @Get('movements')
  @Roles(...READ_ROLES)
  listMovements(
    @Req() req: any,
    @Query('milestone_id') milestoneId?: string,
    @Query('po_id') poId?: string,
    @Query('type') type?: string,
    @Query('limit') limit?: string,
  ) {
    return this.escrowService.listMovements(req.user.organization_id, {
      milestone_id: milestoneId,
      po_id: poId,
      type,
      limit,
    });
  }

  @Post('milestones/:id/fund')
  @Roles(...WRITE_ROLES)
  fund(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { payment_method?: string; reference?: string; note?: string },
  ) {
    return this.escrowService.fundMilestone(req.user, id, body || {});
  }

  @Post('milestones/:id/release')
  @Roles(...RELEASE_ROLES)
  release(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { evidence_reference?: string; note?: string },
  ) {
    return this.escrowService.releaseMilestone(req.user, id, body || {});
  }

  @Post('milestones/:id/hold')
  @Roles(...WRITE_ROLES)
  hold(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.escrowService.holdMilestone(req.user, id, body || {});
  }

  @Post('milestones/:id/unhold')
  @Roles(...WRITE_ROLES)
  unhold(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.escrowService.unholdMilestone(req.user, id);
  }

  @Post('milestones/:id/refund')
  @Roles(...WRITE_ROLES)
  refund(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string; reference?: string },
  ) {
    return this.escrowService.refundMilestone(req.user, id, body || {});
  }
}