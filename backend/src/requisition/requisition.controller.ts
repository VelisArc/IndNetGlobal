import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RequisitionService } from './requisition.service';
import type { CreateRequisitionInput, RequisitionActor } from './requisition.service';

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

@Controller('api/v1/private/requisitions')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class RequisitionController {
  constructor(private readonly service: RequisitionService) {}

  private actor(req: any): RequisitionActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
      role: req.user.role,
      name: req.user.name || req.user.full_name,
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
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('department') department?: string,
    @Query('requester_id') requesterId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.list(req.user.organization_id, {
      status,
      priority,
      department,
      requester_id: requesterId,
      q,
      page,
      limit,
    });
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: CreateRequisitionInput) {
    return this.service.create(this.actor(req), body);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(req.user.organization_id, id);
  }

  @Put(':id')
  @Roles(...WRITE_ROLES)
  update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<CreateRequisitionInput>,
  ) {
    return this.service.update(this.actor(req), id, body);
  }

  @Post(':id/submit')
  @Roles(...WRITE_ROLES)
  submit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.submit(this.actor(req), id);
  }

  @Post(':id/review')
  @Roles(...APPROVE_ROLES)
  startReview(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.startReview(this.actor(req), id);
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

  @Post(':id/cancel')
  @Roles(...WRITE_ROLES)
  cancel(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(this.actor(req), id);
  }

  @Post(':id/convert-to-po')
  @Roles(...WRITE_ROLES)
  convertToPo(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      supplier_id?: string;
      supplier_name?: string;
      delivery_date?: string;
      payment_terms?: string;
      notes?: string;
    } = {},
  ) {
    return this.service.convertToPo(this.actor(req), id, body);
  }
}
