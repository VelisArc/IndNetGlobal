import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { FleetService } from './fleet.service';
import {
  CompleteMaintenanceDto,
  CompleteTripDto,
  CreateDriverDto,
  CreateMaintenanceDto,
  CreateTripDto,
  CreateVehicleDto,
  UpdateVehicleDto,
} from './dto';

@ApiTags('fleet-management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/fleet')
export class FleetController {
  constructor(private readonly fleet: FleetService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Fleet utilisation and cost dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.fleet.getDashboard(user.organization_id);
  }

  @Get('vehicles')
  @Roles('admin', 'owner', 'member', 'viewer')
  listVehicles(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.fleet.listVehicles(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('vehicles')
  @Roles('admin', 'owner', 'member')
  createVehicle(@CurrentUser() user: any, @Body() dto: CreateVehicleDto) {
    return this.fleet.createVehicle(user.sub, user.organization_id, dto);
  }

  @Get('vehicles/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getVehicle(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.fleet.getVehicle(user.organization_id, id);
  }

  @Post('vehicles/:id')
  @Roles('admin', 'owner', 'member')
  updateVehicle(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVehicleDto,
  ) {
    return this.fleet.updateVehicle(user.sub, user.organization_id, id, dto);
  }

  @Post('vehicles/:id/retire')
  @Roles('admin', 'owner')
  retireVehicle(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.fleet.retireVehicle(user.sub, user.organization_id, id);
  }

  @Get('drivers')
  @Roles('admin', 'owner', 'member', 'viewer')
  listDrivers(@CurrentUser() user: any) {
    return this.fleet.listDrivers(user.organization_id);
  }

  @Post('drivers')
  @Roles('admin', 'owner', 'member')
  createDriver(@CurrentUser() user: any, @Body() dto: CreateDriverDto) {
    return this.fleet.createDriver(user.sub, user.organization_id, dto);
  }

  @Post('trips')
  @Roles('admin', 'owner', 'member')
  createTrip(@CurrentUser() user: any, @Body() dto: CreateTripDto) {
    return this.fleet.createTrip(user.sub, user.organization_id, dto);
  }

  @Post('trips/:id/complete')
  @Roles('admin', 'owner', 'member')
  completeTrip(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteTripDto,
  ) {
    return this.fleet.completeTrip(user.sub, user.organization_id, id, dto);
  }

  @Post('maintenance')
  @Roles('admin', 'owner', 'member')
  scheduleMaintenance(@CurrentUser() user: any, @Body() dto: CreateMaintenanceDto) {
    return this.fleet.scheduleMaintenance(user.sub, user.organization_id, dto);
  }

  @Post('maintenance/:id/complete')
  @Roles('admin', 'owner', 'member')
  completeMaintenance(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteMaintenanceDto,
  ) {
    return this.fleet.completeMaintenance(user.sub, user.organization_id, id, dto);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('vehicleId') vehicleId?: string) {
    return this.fleet.listEvents(user.organization_id, vehicleId);
  }
}