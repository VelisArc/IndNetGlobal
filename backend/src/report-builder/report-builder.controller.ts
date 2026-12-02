import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  ParseUUIDPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { ReportBuilderService } from './report-builder.service';
import { ReportTemplate } from './entities/report-template.entity';
import { ReportSchedule } from './entities/report-schedule.entity';

@Controller('api/v1/reports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportBuilderController {
  constructor(private readonly reports: ReportBuilderService) {}

  // --------------------------------------------------------------
  // Templates
  // --------------------------------------------------------------
  @Get('templates')
  listTemplates(@Req() req: any) {
    return this.reports.listTemplates(req.user.organization_id);
  }

  @Post('templates')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER, Role.FINANCE_MANAGER)
  createTemplate(
    @Req() req: any,
    @Body() body: Partial<ReportTemplate>,
  ) {
    return this.reports.createTemplate(
      req.user.organization_id,
      req.user.id,
      {
        name: body.name,
        description: body.description,
        category: body.category,
        query_config: body.query_config,
        chart_type: body.chart_type,
        chart_config: body.chart_config,
        export_formats: body.export_formats,
        status: body.status,
        is_public: body.is_public,
      },
    );
  }

  @Get('templates/:id')
  getTemplate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.reports.getTemplate(req.user.organization_id, id);
  }

  @Put('templates/:id')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER, Role.FINANCE_MANAGER)
  updateTemplate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<ReportTemplate>,
  ) {
    return this.reports.updateTemplate(req.user.organization_id, id, body);
  }

  @Delete('templates/:id')
  @Roles(Role.ORG_ADMIN)
  deleteTemplate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.reports.deleteTemplate(req.user.organization_id, id);
  }

  // --------------------------------------------------------------
  // Execute
  // --------------------------------------------------------------
  @Post('templates/:id/execute')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER, Role.FINANCE_MANAGER)
  executeReport(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { parameters?: Record<string, any>; format?: 'pdf' | 'excel' | 'csv' },
  ) {
    return this.reports.executeReport(
      req.user.organization_id,
      req.user.id,
      id,
      body.parameters || {},
      { format: body.format },
    );
  }

  @Get('executions')
  listExecutions(
    @Req() req: any,
    @Query() query: { template_id?: string; limit?: string },
  ) {
    return this.reports.listExecutions(
      req.user.organization_id,
      query.template_id,
      query.limit ? parseInt(query.limit, 10) : 50,
    );
  }

  @Get('executions/:id')
  getExecution(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reports.getExecution(req.user.organization_id, id);
  }

  // --------------------------------------------------------------
  // Schedules
  // --------------------------------------------------------------
  @Post('schedules')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  createSchedule(@Req() req: any, @Body() body: Partial<ReportSchedule>) {
    return this.reports.createSchedule(req.user.organization_id, {
      template_id: body.template_id,
      cron_expression: body.cron_expression,
      timezone: body.timezone,
      delivery_config: body.delivery_config,
      is_active: body.is_active,
    });
  }

  @Get('schedules')
  listSchedules(@Req() req: any) {
    return this.reports.listSchedules(req.user.organization_id);
  }

  @Delete('schedules/:id')
  @Roles(Role.ORG_ADMIN)
  deleteSchedule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.reports.deleteSchedule(req.user.organization_id, id);
  }

  // --------------------------------------------------------------
  // Deliveries
  // --------------------------------------------------------------
  @Get('deliveries')
  listDeliveries(@Req() req: any, @Query() query: { limit?: string }) {
    return this.reports.listDeliveries(
      req.user.organization_id,
      query.limit ? parseInt(query.limit, 10) : 50,
    );
  }

  @Post('deliveries/:id/sent')
  markDeliverySent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reports.markDeliverySent(req.user.organization_id, id);
  }
}
