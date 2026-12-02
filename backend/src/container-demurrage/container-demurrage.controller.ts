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
import { ContainerDemurrageService } from './container-demurrage.service';
import {
  AccrualStatusDto,
  AccrueDto,
  ContainerEventDto,
  ContainerStatusDto,
  CreateContainerDto,
  UpdateContainerDto,
} from './dto';

@ApiTags('container-demurrage')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/demurrage')
export class ContainerDemurrageController {
  constructor(private readonly service: ContainerDemurrageService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Demurrage & detention exposure dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.service.dashboard(user.organization_id);
  }

  @Get('containers')
  @Roles('admin', 'owner', 'member', 'viewer')
  listContainers(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.listContainers(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('containers')
  @Roles('admin', 'owner', 'member')
  createContainer(@CurrentUser() user: any, @Body() dto: CreateContainerDto) {
    return this.service.createContainer(user.sub, user.organization_id, dto);
  }

  @Get('containers/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getContainer(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getContainer(user.organization_id, id);
  }

  @Patch('containers/:id')
  @Roles('admin', 'owner', 'member')
  updateContainer(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContainerDto,
  ) {
    return this.service.updateContainer(user.sub, user.organization_id, id, dto);
  }

  @Post('containers/:id/status')
  @Roles('admin', 'owner', 'member')
  setContainerStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ContainerStatusDto,
  ) {
    return this.service.setContainerStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Post('containers/:id/events')
  @Roles('admin', 'owner', 'member')
  addEvent(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ContainerEventDto,
  ) {
    return this.service.addEvent(user.sub, user.organization_id, id, dto);
  }

  @Post('containers/:id/accrue')
  @Roles('admin', 'owner', 'member')
  accrueCharge(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AccrueDto,
  ) {
    return this.service.accrueCharge(user.sub, user.organization_id, id, dto);
  }

  @Get('accruals')
  @Roles('admin', 'owner', 'member', 'viewer')
  listAccruals(
    @CurrentUser() user: any,
    @Query('containerId') containerId?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.service.listAccruals(user.organization_id, {
      containerId,
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('accruals/:id/status')
  @Roles('admin', 'owner')
  setAccrualStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AccrualStatusDto,
  ) {
    return this.service.setAccrualStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
      dto.note,
    );
  }

  @Get('export')
  @Roles('admin', 'owner', 'member', 'viewer')
  exportCsv(@CurrentUser() user: any) {
    return this.service.exportAccrualsCsv(user.organization_id);
  }
}