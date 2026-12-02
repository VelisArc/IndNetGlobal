import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
  Delete,
  UseGuards,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { DataImportService } from './data-import.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { ImportEntityType } from './data-import.service';

@Controller('api/v1/private/data-import')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DataImportController {
  constructor(private readonly service: DataImportService) {}

  @Post('jobs')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async createJob(
    @CurrentUser() user: User,
    @Body()
    body: {
      fileName: string;
      fileSize: number;
      entityType: ImportEntityType;
      templateId?: string;
    },
  ) {
    return this.service.createJob(user.organization_id, user.id, body);
  }

  @Get('jobs')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async listJobs(
    @CurrentUser() user: User,
    @Query()
    query: { page?: string; limit?: string; status?: string; entityType?: string },
  ) {
    return this.service.listJobs(user.organization_id, {
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
      status: query.status,
      entityType: query.entityType,
    });
  }

  @Get('jobs/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async getJob(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.getJob(user.organization_id, id);
  }

  @Post('jobs/:id/parse')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async parseAndPreview(
    @CurrentUser() user: User,
    @Param('id') jobId: string,
    @Body() body: { csvText: string },
  ) {
    if (!body.csvText) {
      throw new BadRequestException('csvText is required');
    }
    return this.service.parseAndPreview(user.organization_id, user.id, jobId, body.csvText);
  }

  @Delete('jobs/:id')
  @Roles(Role.ORG_ADMIN)
  async deleteJob(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.deleteJob(user.organization_id, id, user.id);
  }

  @Get('jobs/:id/rows')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async getRows(
    @CurrentUser() user: User,
    @Param('id') jobId: string,
    @Query()
    query: { status?: string; page?: string; limit?: string },
  ) {
    return this.service.getRows(user.organization_id, jobId, {
      status: query.status,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Post('jobs/:id/commit')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async commitJob(
    @CurrentUser() user: User,
    @Param('id') jobId: string,
    @Body() body: { rowIds?: string[]; dryRun?: boolean },
  ) {
    return this.service.commitJob(user.organization_id, user.id, jobId, {
      rowIds: body.rowIds,
      dryRun: body.dryRun,
    });
  }
}
