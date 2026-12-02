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
import { EnergyService } from './energy.service';
import { CreateMeterDto, CreateTargetDto, RecordReadingDto } from './dto';

@ApiTags('energy-management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/energy')
export class EnergyController {
  constructor(private readonly energy: EnergyService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Energy & carbon dashboard' })
  dashboard(
    @CurrentUser() user: any,
    @Query('activity_denominator') activityDenominator?: string,
  ) {
    return this.energy.getDashboard(
      user.organization_id,
      activityDenominator !== undefined ? Number(activityDenominator) : undefined,
    );
  }

  @Get('meters')
  @Roles('admin', 'owner', 'member', 'viewer')
  listMeters(@CurrentUser() user: any) {
    return this.energy.listMeters(user.organization_id);
  }

  @Post('meters')
  @Roles('admin', 'owner', 'member')
  createMeter(@CurrentUser() user: any, @Body() dto: CreateMeterDto) {
    return this.energy.createMeter(user.sub, user.organization_id, dto);
  }

  @Get('readings')
  @Roles('admin', 'owner', 'member', 'viewer')
  listReadings(
    @CurrentUser() user: any,
    @Query('meterId') meterId?: string,
    @Query('period') period?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.energy.listReadings(user.organization_id, {
      meterId,
      period,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('meters/:id/readings')
  @Roles('admin', 'owner', 'member')
  recordReading(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordReadingDto,
  ) {
    return this.energy.recordReading(user.sub, user.organization_id, id, dto);
  }

  @Get('targets')
  @Roles('admin', 'owner', 'member', 'viewer')
  listTargets(@CurrentUser() user: any) {
    return this.energy.listTargets(user.organization_id);
  }

  @Post('targets')
  @Roles('admin', 'owner')
  createTarget(@CurrentUser() user: any, @Body() dto: CreateTargetDto) {
    return this.energy.createTarget(user.sub, user.organization_id, dto);
  }

  @Post('targets/:id/activate')
  @Roles('admin', 'owner')
  activateTarget(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.energy.activateTarget(user.sub, user.organization_id, id);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('meterId') meterId?: string) {
    return this.energy.listEvents(user.organization_id, meterId);
  }

  @Get('readings/export')
  @Roles('admin', 'owner', 'member', 'viewer')
  exportReadings(@CurrentUser() user: any, @Query('meterId') meterId?: string) {
    return this.energy.exportReadingsCsv(user.organization_id, meterId);
  }
}