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
import { TravelService } from './travel.service';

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

@Controller('api/v1/private/travel')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class TravelController {
  constructor(private readonly travelService: TravelService) {}

  // --- requests
  @Get('requests')
  @Roles(...READ_ROLES)
  listRequests(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('employee_id') employeeId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.travelService.listRequests(req.user.organization_id, { status, employee_id: employeeId, q, page, limit });
  }

  @Post('requests')
  @Roles(...WRITE_ROLES)
  createRequest(@Req() req: any, @Body() body: any) {
    return this.travelService.createRequest(req.user, body);
  }

  @Get('requests/:id')
  @Roles(...READ_ROLES)
  getRequestDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.travelService.getRequestDetail(req.user.organization_id, id);
  }

  @Post('requests/:id/submit')
  @Roles(...WRITE_ROLES)
  submitRequest(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.travelService.submitRequest(req.user, id);
  }

  @Post('requests/:id/review')
  @Roles(...WRITE_ROLES)
  reviewRequest(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { action: 'approve' | 'reject'; notes?: string; rejection_reason?: string },
  ) {
    return this.travelService.reviewRequest(req.user, id, body);
  }

  @Post('requests/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancelRequest(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.travelService.cancelRequest(req.user, id);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.travelService.getSummary(req.user.organization_id);
  }

  // --- bookings
  @Get('bookings')
  @Roles(...READ_ROLES)
  listBookings(
    @Req() req: any,
    @Query('travel_request_id') travelRequestId?: string,
    @Query('booking_type') bookingType?: string,
    @Query('booking_status') bookingStatus?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.travelService.listBookings(req.user.organization_id, { travel_request_id: travelRequestId, booking_type: bookingType, booking_status: bookingStatus, page, limit });
  }

  @Post('bookings')
  @Roles(...WRITE_ROLES)
  createBooking(@Req() req: any, @Body() body: any) {
    return this.travelService.createBooking(req.user, body);
  }

  @Delete('bookings/:id')
  @Roles(...WRITE_ROLES)
  removeBooking(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.travelService.removeBooking(req.user, id);
  }

  // --- policies
  @Get('policies')
  @Roles(...READ_ROLES)
  listPolicies(
    @Req() req: any,
    @Query('category') category?: string,
    @Query('is_active') isActive?: string,
    @Query('q') q?: string,
  ) {
    return this.travelService.listPolicies(req.user.organization_id, { category, is_active: isActive, q });
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  createPolicy(@Req() req: any, @Body() body: any) {
    return this.travelService.createPolicy(req.user, body);
  }

  @Patch('policies/:id')
  @Roles(...WRITE_ROLES)
  updatePolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.travelService.updatePolicy(req.user, id, body);
  }

  @Delete('policies/:id')
  @Roles(...WRITE_ROLES)
  removePolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.travelService.removePolicy(req.user, id);
  }

  // --- per diem rates
  @Get('per-diem-rates')
  @Roles(...READ_ROLES)
  listPerDiemRates(
    @Req() req: any,
    @Query('location') location?: string,
    @Query('is_active') isActive?: string,
  ) {
    return this.travelService.listPerDiemRates(req.user.organization_id, { location, is_active: isActive });
  }

  @Post('per-diem-rates')
  @Roles(...WRITE_ROLES)
  createPerDiemRate(@Req() req: any, @Body() body: any) {
    return this.travelService.createPerDiemRate(req.user, body);
  }

  @Delete('per-diem-rates/:id')
  @Roles(...WRITE_ROLES)
  removePerDiemRate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.travelService.removePerDiemRate(req.user, id);
  }

  // --- expense claims
  @Get('claims')
  @Roles(...READ_ROLES)
  listClaims(
    @Req() req: any,
    @Query('claim_status') claimStatus?: string,
    @Query('employee_id') employeeId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.travelService.listClaims(req.user.organization_id, { claim_status: claimStatus, employee_id: employeeId, page, limit });
  }

  @Post('claims')
  @Roles(...WRITE_ROLES)
  createClaim(@Req() req: any, @Body() body: any) {
    return this.travelService.createClaim(req.user, body);
  }

  @Get('claims/:id')
  @Roles(...READ_ROLES)
  getClaimDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.travelService.getClaimDetail(req.user.organization_id, id);
  }

  @Post('claims/:id/items')
  @Roles(...WRITE_ROLES)
  addClaimItem(@Req() req: any, @Param('id', ParseUUIDPipe) claimId: string, @Body() body: any) {
    return this.travelService.addClaimItem(req.user, claimId, body);
  }

  @Post('claims/:id/submit')
  @Roles(...WRITE_ROLES)
  submitClaim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.travelService.submitClaim(req.user, id);
  }

  @Post('claims/:id/review')
  @Roles(...WRITE_ROLES)
  reviewClaim(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { action: 'approve' | 'reject'; notes?: string; rejection_reason?: string },
  ) {
    return this.travelService.reviewClaim(req.user, id, body);
  }

  @Post('claims/:id/reimburse')
  @Roles(...WRITE_ROLES)
  reimburseClaim(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reimbursement_reference: string; payment_method: string },
  ) {
    return this.travelService.reimburseClaim(req.user, id, body);
  }

  @Post('claims/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancelClaim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.travelService.cancelClaim(req.user, id);
  }

  @Get('claims/summary')
  @Roles(...READ_ROLES)
  claimSummary(@Req() req: any) {
    return this.travelService.getClaimSummary(req.user.organization_id);
  }
}
