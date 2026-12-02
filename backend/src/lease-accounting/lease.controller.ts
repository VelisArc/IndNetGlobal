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
import { LeaseService } from './lease.service';
import {
  CreateLeaseDto,
  RecordPaymentDto,
  RemeasureLeaseDto,
  TerminateLeaseDto,
} from './dto';

@ApiTags('lease-accounting')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/leases')
export class LeaseController {
  constructor(private readonly leases: LeaseService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Lease portfolio dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.leases.getDashboard(user.organization_id);
  }

  @Get('leases')
  @Roles('admin', 'owner', 'member', 'viewer')
  listLeases(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.leases.listLeases(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('leases')
  @Roles('admin', 'owner', 'member')
  createLease(@CurrentUser() user: any, @Body() dto: CreateLeaseDto) {
    return this.leases.createLease(user.sub, user.organization_id, dto);
  }

  @Get('leases/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getLease(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.leases.getLease(user.organization_id, id);
  }

  @Post('leases/:id/activate')
  @Roles('admin', 'owner', 'member')
  activateLease(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.activateLease(user.sub, user.organization_id, id);
  }

  @Post('leases/:id/remeasure')
  @Roles('admin', 'owner', 'member')
  remeasureLease(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RemeasureLeaseDto,
  ) {
    return this.leases.remeasureLease(user.sub, user.organization_id, id, dto);
  }

  @Post('leases/:id/terminate')
  @Roles('admin', 'owner')
  terminateLease(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TerminateLeaseDto,
  ) {
    return this.leases.terminateLease(
      user.sub,
      user.organization_id,
      id,
      dto.notes,
    );
  }

  @Post('payments/:id/pay')
  @Roles('admin', 'owner', 'member')
  recordPayment(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordPaymentDto,
  ) {
    return this.leases.recordPayment(
      user.sub,
      user.organization_id,
      id,
      dto.payment_reference,
    );
  }

  @Post('payments/:id/waive')
  @Roles('admin', 'owner')
  skipPayment(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.skipPayment(user.sub, user.organization_id, id);
  }

  @Post('schedule/:id/post')
  @Roles('admin', 'owner')
  postSchedule(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.postSchedule(user.sub, user.organization_id, id);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('leaseId') leaseId?: string) {
    return this.leases.listEvents(user.organization_id, leaseId);
  }
}
