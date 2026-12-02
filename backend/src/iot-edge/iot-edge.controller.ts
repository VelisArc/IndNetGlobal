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
import { IoTEdgeService } from './iot-edge.service';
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

@Controller('api/v1/private/iot-edge')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class IoTEdgeController {
  constructor(private readonly iotService: IoTEdgeService) {}

  @Get('devices')
  @Roles(...READ_ROLES)
  listDevices(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('device_type') deviceType?: string,
    @Query('facility_id') facilityId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.iotService.listDevices(req.user.organization_id, {
      status,
      deviceType,
      facilityId,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('devices')
  @Roles(...WRITE_ROLES)
  createDevice(@Req() req: any, @Body() body: any) {
    return this.iotService.createDevice(req.user, body);
  }

  @Get('devices/:id')
  @Roles(...READ_ROLES)
  getDevice(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.iotService.getDevice(req.user.organization_id, id);
  }

  @Post('devices/:id/telemetry')
  @Roles(...WRITE_ROLES)
  ingestTelemetry(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.iotService.ingestTelemetry(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('devices/:id/telemetry')
  @Roles(...READ_ROLES)
  getTelemetry(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('limit') limit?: string,
  ) {
    return this.iotService.getTelemetry(
      req.user.organization_id,
      id,
      parseBoundedInt(limit, 100, 1, 1000),
    );
  }

  @Post('devices/:id/command')
  @Roles(...WRITE_ROLES)
  sendCommand(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.iotService.sendCommand(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.iotService.getSummary(req.user.organization_id);
  }

  @Get('offline-devices')
  @Roles(...READ_ROLES)
  getOfflineDevices(@Req() req: any) {
    return this.iotService.getOfflineDevices(req.user.organization_id);
  }

  @Post('devices/:id/maintenance')
  @Roles(...WRITE_ROLES)
  setMaintenance(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { maintenance: boolean },
  ) {
    return this.iotService.setMaintenance(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Post('devices/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveDevice(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.iotService.archiveDevice(
      req.user.organization_id,
      id,
      req.user,
    );
  }
}
