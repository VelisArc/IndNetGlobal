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
import { FleetManagementService } from './fleet-management.service';
import {
  parseBoundedInt,
  parsePagination,
} from '../utils/validation.util';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

@Controller('api/v1/private/fleet-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FleetManagementController {
  constructor(private readonly fleetService: FleetManagementService) {}

  @Get('vehicles')
  @Roles(...READ_ROLES)
  listVehicles(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('vehicle_type') vehicleType?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.fleetService.listVehicles(req.user.organization_id, {
      status,
      vehicleType,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('vehicles')
  @Roles(...WRITE_ROLES)
  createVehicle(@Req() req: any, @Body() body: any) {
    return this.fleetService.createVehicle(req.user, body);
  }

  @Get('vehicles/:id')
  @Roles(...READ_ROLES)
  getVehicle(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleetService.getVehicle(req.user.organization_id, id);
  }

  @Post('vehicles/:id/location')
  @Roles(...WRITE_ROLES)
  updateLocation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.fleetService.updateLocation(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Post('vehicles/:id/maintenance')
  @Roles(...WRITE_ROLES)
  addMaintenanceRecord(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.fleetService.addMaintenanceRecord(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.fleetService.getSummary(req.user.organization_id);
  }

  @Get('vehicles/:id/maintenance-history')
  @Roles(...READ_ROLES)
  getMaintenanceHistory(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleetService.getMaintenanceHistory(
      req.user.organization_id,
      id,
    );
  }

  @Get('vehicles-due-service')
  @Roles(...READ_ROLES)
  getVehiclesDueService(@Req() req: any) {
    return this.fleetService.getVehiclesDueService(req.user.organization_id);
  }

  @Post('vehicles/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveVehicle(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleetService.archiveVehicle(
      req.user.organization_id,
      id,
      req.user,
    );
  }
}
