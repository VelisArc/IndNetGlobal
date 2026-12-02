import {
  Body,
  Controller,
  Delete,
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
import { FacilityService, FacilityActor } from './facility.service';
import type {
  FacilityStatus,
  FacilitySpaceStatus,
  FacilityWoStatus,
  FacilityVendorStatus,
} from './entities';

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

@Controller('api/v1/private/facilities')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FacilityController {
  constructor(private readonly service: FacilityService) {}

  private actor(req: any): FacilityActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  /* ===================== Static routes =====================
     Every literal path is declared before the `:id` route. Nest matches
     handlers in declaration order, so `GET /facilities/spaces` would
     otherwise be swallowed by `GET /facilities/:id` and fail the UUID pipe.
     ===================== */

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Get()
  @Roles(...READ_ROLES)
  listFacilities(@Req() req: any, @Query('status') status?: FacilityStatus) {
    return this.service.listFacilities(req.user.organization_id, status);
  }

  @Get('spaces')
  @Roles(...READ_ROLES)
  listSpaces(
    @Req() req: any,
    @Query('facility_id') facilityId?: string,
    @Query('status') status?: FacilitySpaceStatus,
  ) {
    return this.service.listSpaces(req.user.organization_id, facilityId, status);
  }

  @Post('spaces')
  @Roles(...WRITE_ROLES)
  createSpace(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createSpace(this.actor(req), body || {});
  }

  @Get('work-orders')
  @Roles(...READ_ROLES)
  listWorkOrders(@Req() req: any, @Query('status') status?: FacilityWoStatus) {
    return this.service.listWorkOrders(req.user.organization_id, status);
  }

  @Post('work-orders')
  @Roles(...WRITE_ROLES)
  createWorkOrder(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createWorkOrder(this.actor(req), body || {});
  }

  @Post('work-orders/:id/status')
  @Roles(...WRITE_ROLES)
  transitionWorkOrder(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: FacilityWoStatus },
  ) {
    return this.service.transitionWorkOrder(
      this.actor(req),
      id,
      body?.status as FacilityWoStatus,
    );
  }

  @Get('assets')
  @Roles(...READ_ROLES)
  listAssets(@Req() req: any, @Query('facility_id') facilityId?: string) {
    return this.service.listAssets(req.user.organization_id, facilityId);
  }

  @Post('assets')
  @Roles(...WRITE_ROLES)
  createAsset(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createAsset(this.actor(req), body || {});
  }

  @Patch('assets/:id')
  @Roles(...WRITE_ROLES)
  updateAsset(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateAsset(this.actor(req), id, body || {});
  }

  @Delete('assets/:id')
  @Roles(...WRITE_ROLES)
  retireAsset(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.retireAsset(this.actor(req), id);
  }

  @Get('pm-plans')
  @Roles(...READ_ROLES)
  listPmPlans(@Req() req: any, @Query('status') status?: string) {
    return this.service.listPmPlans(req.user.organization_id, status as any);
  }

  @Post('pm-plans')
  @Roles(...WRITE_ROLES)
  createPmPlan(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createPmPlan(this.actor(req), body || {});
  }

  @Get('vendors')
  @Roles(...READ_ROLES)
  listVendors(@Req() req: any, @Query('status') status?: FacilityVendorStatus) {
    return this.service.listVendors(req.user.organization_id, status);
  }

  @Post('vendors')
  @Roles(...WRITE_ROLES)
  createVendor(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createVendor(this.actor(req), body || {});
  }

  /* ===================== Parameterised routes ===================== */

  @Get(':id/summary')
  @Roles(...READ_ROLES)
  facilitySummary(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('facility_id') facilityId?: string,
  ) {
    return this.service.facilitySummary(req.user.organization_id, facilityId || id);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  getFacility(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getFacility(req.user.organization_id, id);
  }

  @Post()
  @Roles(...WRITE_ROLES)
  createFacility(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createFacility(this.actor(req), body || {});
  }

  @Patch(':id')
  @Roles(...WRITE_ROLES)
  updateFacility(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateFacility(this.actor(req), id, body || {});
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  removeFacility(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.removeFacility(this.actor(req), id);
  }
}
