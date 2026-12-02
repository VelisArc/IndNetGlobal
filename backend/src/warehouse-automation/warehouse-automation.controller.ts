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
import { WarehouseAutomationService } from './warehouse-automation.service';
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

@Controller('api/v1/private/warehouse-automation')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WarehouseAutomationController {
  constructor(
    private readonly warehouseService: WarehouseAutomationService,
  ) {}

  @Get('robots')
  @Roles(...READ_ROLES)
  listRobots(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('robot_type') robotType?: string,
    @Query('warehouse_id') warehouseId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.warehouseService.listRobots(req.user.organization_id, {
      status,
      robotType,
      warehouseId,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('robots')
  @Roles(...WRITE_ROLES)
  createRobot(@Req() req: any, @Body() body: any) {
    return this.warehouseService.createRobot(req.user, body);
  }

  @Get('robots/:id')
  @Roles(...READ_ROLES)
  getRobot(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.warehouseService.getRobot(req.user.organization_id, id);
  }

  @Post('robots/:id/task')
  @Roles(...WRITE_ROLES)
  assignTask(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.warehouseService.assignTask(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Post('robots/:id/position')
  @Roles(...WRITE_ROLES)
  updatePosition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.warehouseService.updatePosition(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.warehouseService.getSummary(req.user.organization_id);
  }

  @Get('robots/:id/tasks')
  @Roles(...READ_ROLES)
  getRobotTasks(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.warehouseService.getRobotTasks(
      req.user.organization_id,
      id,
    );
  }

  @Get('robots-idle')
  @Roles(...READ_ROLES)
  getIdleRobots(@Req() req: any) {
    return this.warehouseService.getIdleRobots(req.user.organization_id);
  }

  @Post('robots/:id/maintenance')
  @Roles(...WRITE_ROLES)
  setMaintenance(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { maintenance: boolean },
  ) {
    return this.warehouseService.setMaintenance(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Post('robots/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveRobot(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.warehouseService.archiveRobot(
      req.user.organization_id,
      id,
      req.user,
    );
  }
}
