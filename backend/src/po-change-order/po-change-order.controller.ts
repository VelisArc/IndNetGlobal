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
import { PoChangeOrderService } from './po-change-order.service';
import type { ChangeOrderActor, RequestChangeInput } from './po-change-order.service';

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
const APPROVE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.APPROVER,
];

@Controller('api/v1/private/po-change-orders')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PoChangeOrderController {
  constructor(private readonly service: PoChangeOrderService) {}

  private actor(req: any): ChangeOrderActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
      role: req.user.role,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Get()
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('purchase_order_id') poId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.list(req.user.organization_id, { purchase_order_id: poId, status, page, limit });
  }

  @Post()
  @Roles(...WRITE_ROLES)
  request(@Req() req: any, @Body() body: RequestChangeInput) {
    return this.service.request(this.actor(req), body);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(req.user.organization_id, id);
  }

  @Post(':id/submit')
  @Roles(...WRITE_ROLES)
  submit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.submit(this.actor(req), id);
  }

  @Post(':id/approve')
  @Roles(...APPROVE_ROLES)
  approve(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { note?: string } = {},
  ) {
    return this.service.approve(this.actor(req), id, body.note);
  }

  @Post(':id/reject')
  @Roles(...APPROVE_ROLES)
  reject(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { note?: string } = {},
  ) {
    return this.service.reject(this.actor(req), id, body.note);
  }

  @Post(':id/apply')
  @Roles(...WRITE_ROLES)
  apply(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.apply(this.actor(req), id);
  }

  @Post(':id/cancel')
  @Roles(...WRITE_ROLES)
  cancel(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(this.actor(req), id);
  }
}
