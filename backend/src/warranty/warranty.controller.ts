import {
  Body,
  Controller,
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
import { WarrantyService } from './warranty.service';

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
];

@Controller('api/v1/private/warranty')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WarrantyController {
  constructor(private readonly warrantyService: WarrantyService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.warrantyService.getSummary(req.user);
  }

  @Get('plans')
  @Roles(...READ_ROLES)
  listPlans(@Req() req: any, @Query('include_inactive') includeInactive?: string) {
    return this.warrantyService.listPlans(req.user, includeInactive === 'true');
  }

  @Post('plans')
  @Roles(...WRITE_ROLES)
  createPlan(@Req() req: any, @Body() body: any) {
    return this.warrantyService.createPlan(req.user, body);
  }

  @Patch('plans/:id')
  @Roles(...WRITE_ROLES)
  updatePlan(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.warrantyService.updatePlan(req.user, id, body);
  }

  @Get('registrations')
  @Roles(...READ_ROLES)
  listRegistrations(@Req() req: any, @Query() query: any) {
    return this.warrantyService.listRegistrations(req.user, query);
  }

  @Post('registrations')
  @Roles(...WRITE_ROLES)
  register(@Req() req: any, @Body() body: any) {
    return this.warrantyService.registerWarranty(req.user, body);
  }

  @Post('registrations/:id/void')
  @Roles(...WRITE_ROLES)
  voidRegistration(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.warrantyService.voidRegistration(req.user, id, body?.reason);
  }

  @Get('tickets')
  @Roles(...READ_ROLES)
  listTickets(@Req() req: any, @Query() query: any) {
    return this.warrantyService.listTickets(req.user, query);
  }

  @Post('tickets')
  @Roles(...WRITE_ROLES)
  createTicket(@Req() req: any, @Body() body: any) {
    return this.warrantyService.createTicket(req.user, body);
  }

  @Patch('tickets/:id')
  @Roles(...WRITE_ROLES)
  updateTicket(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.warrantyService.updateTicket(req.user, id, body);
  }

  @Post('tickets/:id/assign')
  @Roles(...WRITE_ROLES)
  assignTicket(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.warrantyService.assignTicket(req.user, id, body?.assigned_to);
  }

  @Post('tickets/:id/transition')
  @Roles(...WRITE_ROLES)
  transitionTicket(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.warrantyService.transitionTicket(req.user, id, body || {});
  }
}