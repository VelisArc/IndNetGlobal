import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { ForecastingService } from './forecasting.service';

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
];

@Controller('api/v1/private/forecasting')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ForecastingController {
  constructor(private readonly forecastingService: ForecastingService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.forecastingService.getSummary(req.user.organization_id);
  }

  @Get('policy')
  @Roles(...READ_ROLES)
  getPolicy(@Req() req: any) {
    return this.forecastingService.getPolicy(req.user.organization_id);
  }

  @Put('policy')
  @Roles(...WRITE_ROLES)
  updatePolicy(@Req() req: any, @Body() body: any) {
    return this.forecastingService.updatePolicy(
      req.user.organization_id,
      body || {},
    );
  }

  @Post('sweep')
  @Roles(...WRITE_ROLES)
  runSweep(@Req() req: any, @Body() body: any = {}) {
    return this.forecastingService.runForecastSweep(
      req.user.organization_id,
      {
        horizon: body?.horizon ? Number(body.horizon) : undefined,
        actorId: req.user.id,
      },
    );
  }

  @Post('items/:itemId/forecast')
  @Roles(...WRITE_ROLES)
  forecastItem(
    @Req() req: any,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: any = {},
  ) {
    return this.forecastingService.runForecastForItem(
      req.user.organization_id,
      itemId,
      { horizon: body?.horizon ? Number(body.horizon) : undefined, actorId: req.user.id },
    );
  }

  @Get('forecasts')
  @Roles(...READ_ROLES)
  listForecasts(
    @Req() req: any,
    @Query('itemId') itemId?: string,
    @Query('grade') grade?: string,
    @Query('limit') limit?: string,
  ) {
    return this.forecastingService.listForecasts(req.user.organization_id, {
      itemId,
      grade,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('recommendations')
  @Roles(...READ_ROLES)
  listRecommendations(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('limit') limit?: string,
  ) {
    return this.forecastingService.listRecommendations(
      req.user.organization_id,
      { status, priority, limit: limit ? Number(limit) : undefined },
    );
  }

  @Post('recommendations/:id/decision')
  @Roles(...WRITE_ROLES)
  decide(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    const decision = body?.decision === 'accept' ? 'accept' : 'reject';
    return this.forecastingService.decideRecommendation(
      req.user.organization_id,
      id,
      {
        decision,
        reason: body?.reason ? String(body.reason).slice(0, 300) : undefined,
      },
      { id: req.user.id, name: `${req.user.first_name || ''} ${req.user.last_name || ''}`.trim() },
    );
  }
}