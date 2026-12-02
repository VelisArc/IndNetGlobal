import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { DataExportService } from './data-export.service';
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
];

@Controller('api/v1/private/data-export')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DataExportController {
  constructor(private readonly service: DataExportService) {}

  @Get()
  @Roles(...READ_ROLES)
  list(@Req() req: any) {
    return this.service.listJobs(req.user.organization_id);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getJob(req.user.organization_id, id);
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.createJob(req.user, {
      module: body.module,
      entity: body.entity,
      format: body.format,
      filters: body.filters,
      columns: body.columns,
    });
  }

  @Post(':id/cancel')
  @Roles(...WRITE_ROLES)
  cancel(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancelJob(req.user.organization_id, id);
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteJob(req.user.organization_id, id);
  }
}
