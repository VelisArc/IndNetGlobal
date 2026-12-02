import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { ReturnsService } from './returns.service';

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
  Role.APPROVER,
];

@Controller('api/v1/private/rma-lifecycle')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ReturnsController {
  constructor(private readonly svc: ReturnsService) {}

  // ---------- Reason catalogue ----------

  @Get('reasons')
  @Roles(...READ_ROLES)
  listReasons(@Req() req: any, @Query('active_only') active_only?: string) {
    return this.svc.listReasons(req.user.organization_id, active_only === 'true');
  }

  @Post('reasons')
  @Roles(...WRITE_ROLES)
  createReason(@Req() req: any, @Body() body: any) {
    return this.svc.createReason(req.user.organization_id, body);
  }

  @Patch('reasons/:id')
  @Roles(...WRITE_ROLES)
  updateReason(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.updateReason(req.user.organization_id, id, body);
  }

  // ---------- RMA lifecycle ----------

  @Post('rmas')
  @Roles(...WRITE_ROLES)
  createRma(@Req() req: any, @Body() body: any) {
    return this.svc.createRma(req.user.organization_id, req.user.id, body);
  }

  @Get('rmas')
  @Roles(...READ_ROLES)
  listRmas(
    @Req() req: any,
    @Query('status') status?: any,
    @Query('type') type?: string,
    @Query('supplier_id') supplier_id?: string,
    @Query('reason_code') reason_code?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listRmas(req.user.organization_id, {
      status,
      type,
      supplier_id,
      reason_code,
      from,
      to,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('rmas/:id')
  @Roles(...READ_ROLES)
  getRma(@Req() req: any, @Param('id') id: string) {
    return this.svc.getRmaById(req.user.organization_id, id);
  }

  @Post('rmas/:id/approve')
  @Roles(...WRITE_ROLES)
  approveRma(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.approveRma(req.user.organization_id, req.user.id, id, body?.expected_at);
  }

  @Post('rmas/:id/reject')
  @Roles(...WRITE_ROLES)
  rejectRma(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.rejectRma(req.user.organization_id, req.user.id, id, body?.reason);
  }

  @Post('rmas/:id/receive')
  @Roles(...WRITE_ROLES)
  receiveRma(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.receiveRma(req.user.organization_id, req.user.id, id, body || {});
  }

  @Post('rmas/:id/inspect')
  @Roles(...WRITE_ROLES)
  inspectRma(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.inspectRma(req.user.organization_id, req.user.id, id, body);
  }

  @Post('rmas/:id/disposition')
  @Roles(...WRITE_ROLES)
  applyDisposition(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.applyDisposition(req.user.organization_id, req.user.id, id, body);
  }

  @Post('rmas/:id/complete')
  @Roles(...WRITE_ROLES)
  completeRma(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.completeRma(req.user.organization_id, req.user.id, id, body || {});
  }

  @Post('rmas/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancelRma(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.cancelRma(req.user.organization_id, req.user.id, id, body?.reason);
  }

  // ---------- Shipments ----------

  @Post('rmas/:id/shipments')
  @Roles(...WRITE_ROLES)
  addShipment(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.svc.addShipment(req.user.organization_id, req.user.id, id, body || {});
  }

  @Get('shipments')
  @Roles(...READ_ROLES)
  listShipments(@Req() req: any, @Query('rma_id') rma_id?: string) {
    return this.svc.listShipments(req.user.organization_id, rma_id);
  }

  // ---------- Analytics ----------

  @Get('analytics/overview')
  @Roles(...READ_ROLES)
  overview(@Req() req: any) {
    return this.svc.overview(req.user.organization_id);
  }

  @Get('analytics/by-reason')
  @Roles(...READ_ROLES)
  byReason(@Req() req: any) {
    return this.svc.byReason(req.user.organization_id);
  }

  @Get('analytics/by-supplier')
  @Roles(...READ_ROLES)
  bySupplier(@Req() req: any) {
    return this.svc.bySupplier(req.user.organization_id);
  }
}
