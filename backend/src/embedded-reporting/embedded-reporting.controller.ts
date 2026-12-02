import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

import { EmbeddedReportingService } from './embedded-reporting.service';
import type {
  CreateReportDefinitionDto,
  ReportDefinitionQuery,
  PublishReportDto,
  GenerateReportDto,
  CreateReportScheduleDto,
  DeliverReportDto,
  ReportTemplateDto,
} from './dto/embedded-reporting.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Embedded Reporting')
@Controller('api/v1/private/embedded-reporting')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class EmbeddedReportingController {
  constructor(private readonly service: EmbeddedReportingService) {}

  @Post('definitions')
  @Roles('owner', 'admin', 'analyst')
  @ApiResponse({ status: 201 })
  async createDefinition(@CurrentUser() user: User, @Body() dto: CreateReportDefinitionDto) {
    return this.service.createReportDefinition(user.organization_id, dto, user.id);
  }

  @Get('definitions')
  @Roles('owner', 'admin', 'member', 'viewer', 'analyst')
  @ApiResponse({ status: 200 })
  async listDefinitions(@CurrentUser() user: User, @Query() query: ReportDefinitionQuery) {
    return this.service.listReportDefinitions(user.organization_id, query);
  }

  @Get('definitions/:id')
  @Roles('owner', 'admin', 'member', 'viewer', 'analyst')
  @ApiResponse({ status: 200 })
  async getDefinition(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getReportDefinition(user.organization_id, id);
  }

  @Post('definitions/:id/publish')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async publish(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PublishReportDto) {
    return this.service.publishReport(user.organization_id, { ...dto, report_id: id }, user.id);
  }

  @Post('generate')
  @Roles('owner', 'admin', 'analyst')
  @ApiResponse({ status: 201 })
  async generate(@CurrentUser() user: User, @Body() dto: GenerateReportDto) {
    return this.service.generateReport(user.organization_id, dto, user.id);
  }

  @Get('jobs')
  @Roles('owner', 'admin', 'member', 'viewer', 'analyst')
  @ApiResponse({ status: 200 })
  async listJobs(@CurrentUser() user: User) {
    return this.service.listJobs(user.organization_id);
  }

  @Get('jobs/:id')
  @Roles('owner', 'admin', 'member', 'viewer', 'analyst')
  @ApiResponse({ status: 200 })
  async getJob(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getJob(user.organization_id, id);
  }

  @Post('schedules')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createSchedule(@CurrentUser() user: User, @Body() dto: CreateReportScheduleDto) {
    return this.service.createSchedule(user.organization_id, dto, user.id);
  }

  @Get('schedules')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listSchedules(@CurrentUser() user: User) {
    return this.service.listSchedules(user.organization_id);
  }

  @Post('deliveries')
  @Roles('owner', 'admin', 'analyst')
  @ApiResponse({ status: 201 })
  async deliver(@CurrentUser() user: User, @Body() dto: DeliverReportDto) {
    return this.service.deliverReport(user.organization_id, dto, user.id);
  }

  @Get('deliveries')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listDeliveries(@CurrentUser() user: User) {
    return this.service.listDeliveries(user.organization_id);
  }

  @Post('templates')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createTemplate(@CurrentUser() user: User, @Body() dto: ReportTemplateDto) {
    return this.service.createTemplate(user.organization_id, dto, user.id);
  }

  @Get('templates')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listTemplates(@CurrentUser() user: User) {
    return this.service.listTemplates(user.organization_id);
  }

  @Get('analytics')
  @Roles('owner', 'admin', 'member', 'viewer', 'analyst', 'executive')
  @ApiResponse({ status: 200 })
  async analytics(@CurrentUser() user: User) {
    return this.service.getAnalytics(user.organization_id);
  }
}
