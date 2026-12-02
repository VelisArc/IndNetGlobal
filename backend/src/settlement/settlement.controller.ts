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
import { SettlementService } from './settlement.service';
import {
  AddAdjustmentDto,
  CreatePayoutDto,
  CreateSettlementDto,
  FailPayoutDto,
  RecordPayoutDto,
} from './dto';

@ApiTags('settlement')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/settlements')
export class SettlementController {
  constructor(private readonly settlements: SettlementService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Settlement and payout dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.settlements.getDashboard(user.organization_id);
  }

  @Get('settlements')
  @Roles('admin', 'owner', 'member', 'viewer')
  listSettlements(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('sellerRef') sellerRef?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.settlements.listSettlements(user.organization_id, {
      status,
      sellerRef,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('settlements')
  @Roles('admin', 'owner', 'member')
  createSettlement(@CurrentUser() user: any, @Body() dto: CreateSettlementDto) {
    return this.settlements.createSettlement(user.sub, user.organization_id, dto);
  }

  @Get('settlements/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getSettlement(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.settlements.getSettlement(user.organization_id, id);
  }

  @Post('settlements/:id/adjustments')
  @Roles('admin', 'owner')
  addAdjustment(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddAdjustmentDto,
  ) {
    return this.settlements.addAdjustment(user.sub, user.organization_id, id, dto);
  }

  @Post('settlements/:id/approve')
  @Roles('admin', 'owner')
  approveSettlement(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.settlements.approveSettlement(user.sub, user.organization_id, id);
  }

  @Post('settlements/:id/void')
  @Roles('admin', 'owner')
  voidSettlement(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.settlements.voidSettlement(user.sub, user.organization_id, id, body?.reason);
  }

  @Post('settlements/:id/payout')
  @Roles('admin', 'owner')
  createPayout(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePayoutDto,
  ) {
    return this.settlements.createPayout(user.sub, user.organization_id, id, dto);
  }

  @Post('payouts/:id/pay')
  @Roles('admin', 'owner')
  recordPayout(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordPayoutDto,
  ) {
    return this.settlements.recordPayout(user.sub, user.organization_id, id, dto.reference);
  }

  @Post('payouts/:id/fail')
  @Roles('admin', 'owner')
  failPayout(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FailPayoutDto,
  ) {
    return this.settlements.failPayout(user.sub, user.organization_id, id, dto.reason);
  }

  @Get('settlements/:id/export')
  @Roles('admin', 'owner', 'member', 'viewer')
  exportSettlement(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.settlements.exportSettlementCsv(user.organization_id, id);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('settlementId') settlementId?: string) {
    return this.settlements.listEvents(user.organization_id, settlementId);
  }
}