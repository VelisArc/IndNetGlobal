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
import { parseBoundedInt } from '../utils/validation.util';
import type {
  AppointmentDirection,
  AppointmentStatus,
  CheckInDirection,
  CheckInStatus,
  DetentionStatus,
  DockDoorStatus,
  DockDoorType,
  YardMoveStatus,
  YardMoveType,
  YardSpotStatus,
  YardSpotType,
} from './entities';
import { YardActor, YardDockService } from './yard-dock.service';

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

@Controller('api/v1/private/yard-dock')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class YardDockController {
  constructor(private readonly service: YardDockService) {}

  private actor(req: any): YardActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  // ------------------------------------------------------------------ board

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  // ------------------------------------------------------------------ doors

  @Get('doors')
  @Roles(...READ_ROLES)
  doors(
    @Req() req: any,
    @Query('status') status?: DockDoorStatus,
    @Query('warehouse_id') warehouseId?: string,
    @Query('door_type') doorType?: DockDoorType,
  ) {
    return this.service.listDoors(req.user.organization_id, {
      status,
      warehouseId,
      doorType,
    });
  }

  @Post('doors')
  @Roles(...WRITE_ROLES)
  createDoor(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createDoor(this.actor(req), body || {});
  }

  @Get('doors/:id')
  @Roles(...READ_ROLES)
  door(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getDoor(req.user.organization_id, id);
  }

  @Patch('doors/:id')
  @Roles(...WRITE_ROLES)
  updateDoor(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateDoor(this.actor(req), id, body || {});
  }

  @Post('doors/:id/status')
  @Roles(...WRITE_ROLES)
  doorStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.transitionDoor(this.actor(req), id, body || {});
  }

  @Get('doors/:id/utilization')
  @Roles(...READ_ROLES)
  doorUtilization(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('days') days?: string,
  ) {
    return this.service.doorUtilization(
      req.user.organization_id,
      id,
      parseBoundedInt(days, 7, 1, 90),
    );
  }

  // ------------------------------------------------------------------ spots

  @Get('spots')
  @Roles(...READ_ROLES)
  spots(
    @Req() req: any,
    @Query('status') status?: YardSpotStatus,
    @Query('warehouse_id') warehouseId?: string,
    @Query('zone') zone?: string,
    @Query('spot_type') spotType?: YardSpotType,
  ) {
    return this.service.listSpots(req.user.organization_id, {
      status,
      warehouseId,
      zone,
      spotType,
    });
  }

  @Get('spots/occupancy')
  @Roles(...READ_ROLES)
  spotOccupancy(@Req() req: any) {
    return this.service.spotOccupancy(req.user.organization_id);
  }

  @Post('spots')
  @Roles(...WRITE_ROLES)
  createSpot(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createSpot(this.actor(req), body || {});
  }

  @Get('spots/:id')
  @Roles(...READ_ROLES)
  spot(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getSpot(req.user.organization_id, id);
  }

  @Patch('spots/:id')
  @Roles(...WRITE_ROLES)
  updateSpot(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateSpot(this.actor(req), id, body || {});
  }

  @Post('spots/:id/status')
  @Roles(...WRITE_ROLES)
  spotStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.transitionSpot(this.actor(req), id, body || {});
  }

  // ----------------------------------------------------------- appointments

  @Get('appointments')
  @Roles(...READ_ROLES)
  appointments(
    @Req() req: any,
    @Query('status') status?: AppointmentStatus,
    @Query('direction') direction?: AppointmentDirection,
    @Query('door_id') doorId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.listAppointments(req.user.organization_id, {
      status,
      direction,
      doorId,
      from,
      to,
    });
  }

  @Get('appointments/upcoming')
  @Roles(...READ_ROLES)
  upcomingAppointments(@Req() req: any, @Query('hours') hours?: string) {
    return this.service.upcomingAppointments(
      req.user.organization_id,
      parseBoundedInt(hours, 24, 1, 24 * 30),
    );
  }

  @Post('appointments')
  @Roles(...WRITE_ROLES)
  createAppointment(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createAppointment(this.actor(req), body || {});
  }

  @Get('appointments/:id')
  @Roles(...READ_ROLES)
  appointment(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getAppointment(req.user.organization_id, id);
  }

  @Patch('appointments/:id')
  @Roles(...WRITE_ROLES)
  updateAppointment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateAppointment(this.actor(req), id, body || {});
  }

  @Post('appointments/:id/status')
  @Roles(...WRITE_ROLES)
  appointmentStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.transitionAppointment(this.actor(req), id, body || {});
  }

  @Post('appointments/:id/reschedule')
  @Roles(...WRITE_ROLES)
  rescheduleAppointment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.rescheduleAppointment(this.actor(req), id, body || {});
  }

  @Post('appointments/:id/assign-door')
  @Roles(...WRITE_ROLES)
  assignAppointmentDoor(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.assignAppointmentDoor(this.actor(req), id, body || {});
  }

  // -------------------------------------------------------------- check-ins

  @Get('check-ins')
  @Roles(...READ_ROLES)
  checkIns(
    @Req() req: any,
    @Query('status') status?: CheckInStatus,
    @Query('direction') direction?: CheckInDirection,
    @Query('trailer_no') trailerNo?: string,
    @Query('spot_id') spotId?: string,
  ) {
    return this.service.listCheckIns(req.user.organization_id, {
      status,
      direction,
      trailerNo,
      spotId,
    });
  }

  @Post('check-ins')
  @Roles(...WRITE_ROLES)
  createCheckIn(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createCheckIn(this.actor(req), body || {});
  }

  @Post('check-ins/dwell/refresh')
  @Roles(...WRITE_ROLES)
  refreshDwell(@Req() req: any, @Query('hours') hours?: string) {
    return this.service.refreshOpenDwell(
      this.actor(req),
      parseBoundedInt(hours, 168, 1, 24 * 90),
    );
  }

  @Get('check-ins/:id')
  @Roles(...READ_ROLES)
  checkIn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getCheckIn(req.user.organization_id, id);
  }

  @Post('check-ins/:id/assign-spot')
  @Roles(...WRITE_ROLES)
  assignCheckInSpot(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.assignCheckInSpot(this.actor(req), id, body || {});
  }

  @Post('check-ins/:id/check-out')
  @Roles(...WRITE_ROLES)
  checkOut(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.checkOutCheckIn(this.actor(req), id, body || {});
  }

  @Post('check-ins/:id/status')
  @Roles(...WRITE_ROLES)
  checkInStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.transitionCheckIn(this.actor(req), id, body || {});
  }

  // ------------------------------------------------------------------ moves

  @Get('moves')
  @Roles(...READ_ROLES)
  moves(
    @Req() req: any,
    @Query('status') status?: YardMoveStatus,
    @Query('assigned_to') assignedTo?: string,
    @Query('check_in_id') checkInId?: string,
    @Query('move_type') moveType?: YardMoveType,
  ) {
    return this.service.listMoves(req.user.organization_id, {
      status,
      assignedTo,
      checkInId,
      moveType,
    });
  }

  @Post('moves')
  @Roles(...WRITE_ROLES)
  createMove(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createMove(this.actor(req), body || {});
  }

  @Get('moves/:id')
  @Roles(...READ_ROLES)
  move(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getMove(req.user.organization_id, id);
  }

  @Post('moves/:id/assign')
  @Roles(...WRITE_ROLES)
  assignMove(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.assignMove(this.actor(req), id, body || {});
  }

  @Post('moves/:id/status')
  @Roles(...WRITE_ROLES)
  moveStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.transitionMove(this.actor(req), id, body || {});
  }

  // ------------------------------------------------------------- detentions

  @Get('detentions')
  @Roles(...READ_ROLES)
  detentions(
    @Req() req: any,
    @Query('status') status?: DetentionStatus,
    @Query('carrier') carrier?: string,
    @Query('trailer_no') trailerNo?: string,
  ) {
    return this.service.listDetentions(req.user.organization_id, {
      status,
      carrier,
      trailerNo,
    });
  }

  @Get('detentions/exposure')
  @Roles(...READ_ROLES)
  detentionExposure(@Req() req: any, @Query('status') status?: DetentionStatus) {
    return this.service.detentionExposure(req.user.organization_id, status);
  }

  @Post('detentions')
  @Roles(...WRITE_ROLES)
  createDetention(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createDetention(this.actor(req), body || {});
  }

  @Get('detentions/:id')
  @Roles(...READ_ROLES)
  detention(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getDetention(req.user.organization_id, id);
  }

  @Patch('detentions/:id')
  @Roles(...WRITE_ROLES)
  updateDetention(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateDetention(this.actor(req), id, body || {});
  }

  @Post('detentions/:id/close')
  @Roles(...WRITE_ROLES)
  closeDetention(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.closeDetention(this.actor(req), id, body || {});
  }

  @Post('detentions/:id/status')
  @Roles(...WRITE_ROLES)
  detentionStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.transitionDetention(this.actor(req), id, body || {});
  }
}