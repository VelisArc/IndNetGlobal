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
import { DigitalTwinService } from './digital-twin.service';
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

@Controller('api/v1/private/digital-twin')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DigitalTwinController {
  constructor(private readonly twinService: DigitalTwinService) {}

  @Get('twins')
  @Roles(...READ_ROLES)
  listTwins(
    @Req() req: any,
    @Query('twin_type') twinType?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.twinService.listTwins(req.user.organization_id, {
      twinType,
      status,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('twins')
  @Roles(...WRITE_ROLES)
  createTwin(@Req() req: any, @Body() body: any) {
    return this.twinService.createTwin(req.user, body);
  }

  @Get('twins/:id')
  @Roles(...READ_ROLES)
  getTwin(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.twinService.getTwin(req.user.organization_id, id);
  }

  @Post('twins/:id/sync')
  @Roles(...WRITE_ROLES)
  syncTwin(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.twinService.syncTwin(
      req.user.organization_id,
      id,
      req.user,
    );
  }

  @Post('twins/:id/simulations')
  @Roles(...WRITE_ROLES)
  runSimulation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.twinService.runSimulation(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.twinService.getSummary(req.user.organization_id);
  }

  @Get('twins/:id/simulations')
  @Roles(...READ_ROLES)
  listSimulations(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.twinService.listSimulations(req.user.organization_id, id);
  }

  @Post('twins/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveTwin(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.twinService.archiveTwin(
      req.user.organization_id,
      id,
      req.user,
    );
  }
}
