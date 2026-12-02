import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ReferralService } from './referral.service';
import {
  CreateProgramDto,
  CreateReferralDto,
  ProgramStatusDto,
  QualifyDto,
  RejectDto,
  UpdateProgramDto,
} from './dto';

@ApiTags('referral-affiliate')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/referrals')
export class ReferralController {
  constructor(private readonly service: ReferralService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Referral programme dashboard and leaderboard' })
  dashboard(@CurrentUser() user: any, @Query('programId') programId?: string) {
    return this.service.dashboard(user.organization_id, programId);
  }

  @Get('programs')
  @Roles('admin', 'owner', 'member', 'viewer')
  listPrograms(@CurrentUser() user: any, @Query('status') status?: string) {
    return this.service.listPrograms(user.organization_id, status);
  }

  @Post('programs')
  @Roles('admin', 'owner', 'member')
  createProgram(@CurrentUser() user: any, @Body() dto: CreateProgramDto) {
    return this.service.createProgram(user.sub, user.organization_id, dto);
  }

  @Get('programs/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getProgram(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getProgram(user.organization_id, id);
  }

  @Patch('programs/:id')
  @Roles('admin', 'owner', 'member')
  updateProgram(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProgramDto,
  ) {
    return this.service.updateProgram(user.sub, user.organization_id, id, dto);
  }

  @Post('programs/:id/status')
  @Roles('admin', 'owner')
  setProgramStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProgramStatusDto,
  ) {
    return this.service.setProgramStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Get('referrals')
  @Roles('admin', 'owner', 'member', 'viewer')
  listReferrals(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('programId') programId?: string,
    @Query('referrerRef') referrerRef?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.listReferrals(user.organization_id, {
      status,
      programId,
      referrerRef,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('referrals')
  @Roles('admin', 'owner', 'member')
  createReferral(@CurrentUser() user: any, @Body() dto: CreateReferralDto) {
    return this.service.createReferral(user.sub, user.organization_id, dto);
  }

  @Get('referrals/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getReferral(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getReferral(user.organization_id, id);
  }

  @Post('referrals/:id/qualify')
  @Roles('admin', 'owner', 'member')
  qualifyReferral(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QualifyDto,
  ) {
    return this.service.qualifyReferral(user.sub, user.organization_id, id, dto);
  }

  @Post('referrals/:id/reward')
  @Roles('admin', 'owner')
  rewardReferral(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.rewardReferral(user.sub, user.organization_id, id);
  }

  @Post('referrals/:id/reject')
  @Roles('admin', 'owner', 'member')
  rejectReferral(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectDto,
  ) {
    return this.service.rejectReferral(user.sub, user.organization_id, id, dto.reason);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(
    @CurrentUser() user: any,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.service.listEvents(user.organization_id, {
      entityType,
      entityId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Get('export')
  @Roles('admin', 'owner', 'member', 'viewer')
  exportCsv(@CurrentUser() user: any, @Query('programId') programId?: string) {
    return this.service.exportReferralsCsv(user.organization_id, programId);
  }
}