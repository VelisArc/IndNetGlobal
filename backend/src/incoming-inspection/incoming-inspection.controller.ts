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
import { IncomingInspectionService } from './incoming-inspection.service';
import { CreateInspectionDto, RecordInspectionDto } from './dto';

@ApiTags('incoming-inspection')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/inspections')
export class IncomingInspectionController {
  constructor(private readonly inspections: IncomingInspectionService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Incoming inspection dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.inspections.getDashboard(user.organization_id);
  }

  @Get('inspections')
  @Roles('admin', 'owner', 'member', 'viewer')
  listInspections(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.inspections.listInspections(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('inspections')
  @Roles('admin', 'owner', 'member')
  createInspection(@CurrentUser() user: any, @Body() dto: CreateInspectionDto) {
    return this.inspections.createInspection(user.sub, user.organization_id, dto);
  }

  @Get('inspections/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getInspection(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.inspections.getInspection(user.organization_id, id);
  }

  @Post('lots/:id/inspect')
  @Roles('admin', 'owner', 'member')
  recordInspection(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordInspectionDto,
  ) {
    return this.inspections.recordInspection(user.sub, user.organization_id, id, dto);
  }

  @Get('inspections/:id/export')
  @Roles('admin', 'owner', 'member', 'viewer')
  exportInspection(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.inspections.exportInspectionCsv(user.organization_id, id);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('inspectionId') inspectionId?: string) {
    return this.inspections.listEvents(user.organization_id, inspectionId);
  }
}