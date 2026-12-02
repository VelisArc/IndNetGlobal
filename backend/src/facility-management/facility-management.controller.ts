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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { FacilityManagementService } from './facility-management.service';
import {
  AssignAssetDto,
  AssignDeskDto,
  AssignWorkOrderDto,
  BookRoomDto,
  CheckInVisitorDto,
  CheckOutVisitorDto,
  CreateDeskDto,
  CreateFacilityAssetDto,
  CreateFacilityDto,
  CreateRoomDto,
  CreateVisitorDto,
  CreateWorkOrderDto,
  DeskQueryDto,
  FacilityAssetQueryDto,
  FacilityQueryDto,
  ReleaseDeskDto,
  ReleaseRoomDto,
  RoomBookingQueryDto,
  RoomQueryDto,
  TransitionWorkOrderDto,
  UpdateDeskDto,
  UpdateFacilityAssetDto,
  UpdateFacilityDto,
  UpdateRoomDto,
  UpdateVisitorDto,
  UpdateWorkOrderDto,
  VisitorQueryDto,
  WorkOrderQueryDto,
} from './dto';

const READ_ROLES = ['admin', 'manager', 'facility_manager', 'user'];
const WRITE_ROLES = ['admin', 'manager', 'facility_manager'];

@ApiBearerAuth()
@ApiTags('Facility Management')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/facility-management')
export class FacilityManagementController {
  constructor(private readonly svc: FacilityManagementService) {}

  private orgId(user: any): string {
    return user?.organization_id ?? user?.organizationId;
  }

  // -------------------- Facilities --------------------
  @Get('facilities')
  @Roles(...READ_ROLES)
  async listFacilities(@CurrentUser() user: any, @Query() q: FacilityQueryDto) {
    return this.svc.listFacilities(this.orgId(user), q);
  }

  @Get('facilities/:id')
  @Roles(...READ_ROLES)
  async getFacility(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getFacility(this.orgId(user), id);
  }

  @Post('facilities')
  @Roles(...WRITE_ROLES)
  async createFacility(@CurrentUser() user: any, @Body() dto: CreateFacilityDto) {
    return this.svc.createFacility(this.orgId(user), user, dto);
  }

  @Patch('facilities/:id')
  @Roles(...WRITE_ROLES)
  async updateFacility(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFacilityDto,
  ) {
    return this.svc.updateFacility(this.orgId(user), user, id, dto);
  }

  @Delete('facilities/:id')
  @Roles(...WRITE_ROLES)
  async deleteFacility(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.deleteFacility(this.orgId(user), user, id);
  }

  // -------------------- Rooms --------------------
  @Get('rooms')
  @Roles(...READ_ROLES)
  async listRooms(@CurrentUser() user: any, @Query() q: RoomQueryDto) {
    return this.svc.listRooms(this.orgId(user), q);
  }

  @Get('rooms/:id')
  @Roles(...READ_ROLES)
  async getRoom(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getRoom(this.orgId(user), id);
  }

  @Post('rooms')
  @Roles(...WRITE_ROLES)
  async createRoom(@CurrentUser() user: any, @Body() dto: CreateRoomDto) {
    return this.svc.createRoom(this.orgId(user), user, dto);
  }

  @Patch('rooms/:id')
  @Roles(...WRITE_ROLES)
  async updateRoom(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoomDto,
  ) {
    return this.svc.updateRoom(this.orgId(user), user, id, dto);
  }

  @Delete('rooms/:id')
  @Roles(...WRITE_ROLES)
  async deleteRoom(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.deleteRoom(this.orgId(user), user, id);
  }

  // -------------------- Room bookings --------------------
  @Get('bookings')
  @Roles(...READ_ROLES)
  async listBookings(@CurrentUser() user: any, @Query() q: RoomBookingQueryDto) {
    return this.svc.listBookings(this.orgId(user), q);
  }

  @Post('rooms/:id/book')
  @Roles(...READ_ROLES)
  async bookRoom(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BookRoomDto,
  ) {
    return this.svc.bookRoom(this.orgId(user), user, { ...dto, roomId: id });
  }

  @Post('bookings/:id/release')
  @Roles(...READ_ROLES)
  async releaseRoom(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReleaseRoomDto,
  ) {
    return this.svc.releaseRoom(this.orgId(user), user, { ...dto, bookingId: id });
  }

  @Get('rooms/:id/availability')
  @Roles(...READ_ROLES)
  async roomAvailability(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.svc.roomAvailability(this.orgId(user), id, from, to);
  }

  // -------------------- Desks --------------------
  @Get('desks')
  @Roles(...READ_ROLES)
  async listDesks(@CurrentUser() user: any, @Query() q: DeskQueryDto) {
    return this.svc.listDesks(this.orgId(user), q);
  }

  @Get('desks/:id')
  @Roles(...READ_ROLES)
  async getDesk(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getDesk(this.orgId(user), id);
  }

  @Post('desks')
  @Roles(...WRITE_ROLES)
  async createDesk(@CurrentUser() user: any, @Body() dto: CreateDeskDto) {
    return this.svc.createDesk(this.orgId(user), user, dto);
  }

  @Patch('desks/:id')
  @Roles(...WRITE_ROLES)
  async updateDesk(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeskDto,
  ) {
    return this.svc.updateDesk(this.orgId(user), user, id, dto);
  }

  @Delete('desks/:id')
  @Roles(...WRITE_ROLES)
  async deleteDesk(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.deleteDesk(this.orgId(user), user, id);
  }

  @Post('desks/:id/assign')
  @Roles(...WRITE_ROLES)
  async assignDesk(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignDeskDto,
  ) {
    return this.svc.assignDesk(this.orgId(user), user, { ...dto, deskId: id });
  }

  @Post('desks/:id/release')
  @Roles(...WRITE_ROLES)
  async releaseDesk(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReleaseDeskDto,
  ) {
    return this.svc.releaseDesk(this.orgId(user), user, { ...dto, deskId: id });
  }

  // -------------------- Visitors --------------------
  @Get('visitors')
  @Roles(...READ_ROLES)
  async listVisitors(@CurrentUser() user: any, @Query() q: VisitorQueryDto) {
    return this.svc.listVisitors(this.orgId(user), q);
  }

  @Get('visitors/:id')
  @Roles(...READ_ROLES)
  async getVisitor(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getVisitor(this.orgId(user), id);
  }

  @Post('visitors')
  @Roles(...READ_ROLES)
  async createVisitor(@CurrentUser() user: any, @Body() dto: CreateVisitorDto) {
    return this.svc.createVisitor(this.orgId(user), user, dto);
  }

  @Patch('visitors/:id')
  @Roles(...WRITE_ROLES)
  async updateVisitor(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVisitorDto,
  ) {
    return this.svc.updateVisitor(this.orgId(user), user, id, dto);
  }

  @Post('visitors/:id/check-in')
  @Roles(...READ_ROLES)
  async checkInVisitor(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CheckInVisitorDto,
  ) {
    return this.svc.checkInVisitor(this.orgId(user), user, { ...dto, visitorId: id });
  }

  @Post('visitors/:id/check-out')
  @Roles(...READ_ROLES)
  async checkOutVisitor(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CheckOutVisitorDto,
  ) {
    return this.svc.checkOutVisitor(this.orgId(user), user, { ...dto, visitorId: id });
  }

  // -------------------- Work orders --------------------
  @Get('work-orders')
  @Roles(...READ_ROLES)
  async listWorkOrders(@CurrentUser() user: any, @Query() q: WorkOrderQueryDto) {
    return this.svc.listWorkOrders(this.orgId(user), q);
  }

  @Get('work-orders/:id')
  @Roles(...READ_ROLES)
  async getWorkOrder(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.svc.getWorkOrder(this.orgId(user), id);
  }

  @Post('work-orders')
  @Roles(...READ_ROLES)
  async createWorkOrder(@CurrentUser() user: any, @Body() dto: CreateWorkOrderDto) {
    return this.svc.createWorkOrder(this.orgId(user), user, dto);
  }

  @Patch('work-orders/:id')
  @Roles(...WRITE_ROLES)
  async updateWorkOrder(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkOrderDto,
  ) {
    return this.svc.updateWorkOrder(this.orgId(user), user, id, dto);
  }

  @Post('work-orders/:id/assign')
  @Roles(...WRITE_ROLES)
  async assignWorkOrder(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignWorkOrderDto,
  ) {
    return this.svc.assignWorkOrder(this.orgId(user), user, { ...dto, workOrderId: id });
  }

  @Post('work-orders/:id/status')
  @Roles(...WRITE_ROLES)
  async transitionWorkOrder(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionWorkOrderDto,
  ) {
    return this.svc.updateWorkOrder(this.orgId(user), user, id, {
      status: dto.status,
      resolutionNotes: dto.resolutionNotes,
    });
  }

  // -------------------- Assets --------------------
  @Get('assets')
  @Roles(...READ_ROLES)
  async listAssets(@CurrentUser() user: any, @Query() q: FacilityAssetQueryDto) {
    return this.svc.listAssets(this.orgId(user), q);
  }

  @Get('assets/:id')
  @Roles(...READ_ROLES)
  async getAsset(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getAsset(this.orgId(user), id);
  }

  @Post('assets')
  @Roles(...WRITE_ROLES)
  async createAsset(@CurrentUser() user: any, @Body() dto: CreateFacilityAssetDto) {
    return this.svc.createAsset(this.orgId(user), user, dto);
  }

  @Patch('assets/:id')
  @Roles(...WRITE_ROLES)
  async updateAsset(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFacilityAssetDto,
  ) {
    return this.svc.updateAsset(this.orgId(user), user, id, dto);
  }

  @Post('assets/:id/assign')
  @Roles(...WRITE_ROLES)
  async assignAsset(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignAssetDto,
  ) {
    return this.svc.assignAsset(this.orgId(user), user, { ...dto, assetId: id });
  }

  // -------------------- Analytics --------------------
  @Get('summary')
  @Roles(...READ_ROLES)
  async getSummary(@CurrentUser() user: any) {
    return this.svc.getSummary(this.orgId(user));
  }

  @Get('utilisation')
  @Roles(...READ_ROLES)
  async getUtilisation(@CurrentUser() user: any) {
    return this.svc.facilityUtilisation(this.orgId(user));
  }

  @Get('maintenance-spend')
  @Roles(...READ_ROLES)
  async getMaintenanceSpend(@CurrentUser() user: any) {
    return this.svc.maintenanceSpend(this.orgId(user));
  }
}
