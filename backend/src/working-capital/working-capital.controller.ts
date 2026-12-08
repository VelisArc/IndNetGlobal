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
import { WorkingCapitalService } from './working-capital.service';
import { parsePagination } from '../utils/validation.util';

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
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/working-capital')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WorkingCapitalController {
  constructor(private readonly wcService: WorkingCapitalService) {}

  @Get('programs')
  @Roles(...READ_ROLES)
  listPrograms(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('product_type') productType?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.wcService.listPrograms(req.user.organization_id, {
      status,
      productType,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('programs')
  @Roles(...WRITE_ROLES)
  createProgram(@Req() req: any, @Body() body: any) {
    return this.wcService.createProgram(req.user, body);
  }

  @Get('programs/:id')
  @Roles(...READ_ROLES)
  getProgram(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.wcService.getProgram(req.user.organization_id, id);
  }

  @Post('programs/:id')
  @Roles(...WRITE_ROLES)
  updateProgram(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.wcService.updateProgram(
      req.user,
      req.user.organization_id,
      id,
      body,
    );
  }

  @Post('programs/:id/tranches')
  @Roles(...WRITE_ROLES)
  addTranche(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.wcService.addTranche(
      req.user,
      req.user.organization_id,
      id,
      body,
    );
  }

  @Post('programs/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveProgram(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.wcService.archiveProgram(
      req.user,
      req.user.organization_id,
      id,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.wcService.getSummary(req.user.organization_id);
  }
}
