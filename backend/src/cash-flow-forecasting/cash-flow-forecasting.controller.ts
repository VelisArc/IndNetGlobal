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
import { CashFlowForecastingService } from './cash-flow-forecasting.service';
import {
  parseBoundedInt,
  parsePagination,
} from '../utils/validation.util';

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

@Controller('api/v1/private/cash-flow-forecasting')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CashFlowForecastingController {
  constructor(private readonly forecastService: CashFlowForecastingService) {}

  @Get('forecasts')
  @Roles(...READ_ROLES)
  listForecasts(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.forecastService.listForecasts(req.user.organization_id, {
      status,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('forecasts')
  @Roles(...WRITE_ROLES)
  createForecast(@Req() req: any, @Body() body: any) {
    return this.forecastService.createForecast(req.user, body);
  }

  @Get('forecasts/:id')
  @Roles(...READ_ROLES)
  getForecast(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.forecastService.getForecast(req.user.organization_id, id);
  }

  @Post('forecasts/:id/compute')
  @Roles(...WRITE_ROLES)
  computeForecast(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { periods_ahead?: number },
  ) {
    return this.forecastService.computeForecast(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('forecasts/:id/scenarios')
  @Roles(...READ_ROLES)
  listScenarios(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.forecastService.listScenarios(req.user.organization_id, id);
  }

  @Post('forecasts/:id/scenarios')
  @Roles(...WRITE_ROLES)
  createScenario(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.forecastService.createScenario(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.forecastService.getSummary(req.user.organization_id);
  }

  @Get('liquidity-alerts')
  @Roles(...READ_ROLES)
  getLiquidityAlerts(@Req() req: any) {
    return this.forecastService.getLiquidityAlerts(req.user.organization_id);
  }

  @Post('forecasts/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveForecast(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.forecastService.archiveForecast(
      req.user.organization_id,
      id,
      req.user,
    );
  }
}
