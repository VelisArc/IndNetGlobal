import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { SpcService } from './spc.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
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

@Controller('api/v1/private/spc')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SpcController {
  constructor(private readonly spcService: SpcService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.spcService.getSummary(req.user.organization_id);
  }

  @Get('charts')
  @Roles(...READ_ROLES)
  listCharts(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('chart_type') chartType?: string,
    @Query('q') q?: string,
  ) {
    return this.spcService.listCharts(req.user.organization_id, {
      status,
      chart_type: chartType,
      q,
    });
  }

  @Post('charts')
  @Roles(...WRITE_ROLES)
  createChart(@Req() req: any, @Body() body: any) {
    return this.spcService.createChart(req.user, body);
  }

  @Get('charts/:id')
  @Roles(...READ_ROLES)
  getChart(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.spcService.getChart(req.user.organization_id, id);
  }

  @Patch('charts/:id')
  @Roles(...WRITE_ROLES)
  updateChart(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.spcService.updateChart(req.user, id, body);
  }

  @Get('charts/:id/observations')
  @Roles(...READ_ROLES)
  listObservations(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('limit') limit?: string,
  ) {
    const parsed = limit === undefined ? 500 : Number(limit);
    return this.spcService.listObservations(
      req.user.organization_id,
      id,
      Number.isFinite(parsed) ? parsed : 500,
    );
  }

  @Post('charts/:id/observations')
  @Roles(...WRITE_ROLES)
  recordObservations(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.spcService.recordObservations(req.user, id, body);
  }

  @Post('charts/:id/analyze')
  @Roles(...WRITE_ROLES)
  analyzeChart(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.spcService.analyzeChart(req.user, id, {
      persist: body?.persist !== false,
    });
  }

  @Get('charts/:id/export')
  @Roles(...READ_ROLES)
  exportChart(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.spcService.exportChart(req.user.organization_id, id);
  }

  @Get('violations')
  @Roles(...READ_ROLES)
  listViolations(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('chart_id') chartId?: string,
    @Query('q') q?: string,
  ) {
    return this.spcService.listViolations(req.user.organization_id, {
      status,
      severity,
      chart_id: chartId,
      q,
    });
  }

  @Patch('violations/:id')
  @Roles(...WRITE_ROLES)
  updateViolation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.spcService.updateViolation(req.user, id, body);
  }

  @Get('capability-studies')
  @Roles(...READ_ROLES)
  listCapabilityStudies(
    @Req() req: any,
    @Query('chart_id') chartId?: string,
    @Query('verdict') verdict?: string,
  ) {
    return this.spcService.listCapabilityStudies(req.user.organization_id, {
      chart_id: chartId,
      verdict,
    });
  }

  @Post('charts/:id/capability-study')
  @Roles(...WRITE_ROLES)
  runCapabilityStudy(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.spcService.runCapabilityStudy(req.user, id, body || {});
  }

  @Get('gauge-studies')
  @Roles(...READ_ROLES)
  listGaugeStudies(
    @Req() req: any,
    @Query('chart_id') chartId?: string,
  ) {
    return this.spcService.listGaugeStudies(req.user.organization_id, {
      chart_id: chartId,
    });
  }

  @Post('charts/:id/gauge-study')
  @Roles(...WRITE_ROLES)
  runGaugeStudy(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.spcService.runGaugeStudy(req.user, id, body);
  }
}
