import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Delete,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

import { RiskRadarService } from './risk-radar.service';
import { RiskRadarRisk, RiskCategory, RiskSeverityBand, RiskStatus, RiskTier } from './entities/risk.entity';
import { AssessmentTrigger, AssessmentScope } from './entities/risk-assessment.entity';
import { IndicatorDirection, IndicatorKind, IndicatorSourceType } from './entities/risk-indicator.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Risk Radar')
@Controller('api/v1/private/risk-radar')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class RiskRadarController {
  constructor(private readonly service: RiskRadarService) {}

  @Post('risks')
  @Roles('owner', 'admin', 'risk_manager')
  @ApiResponse({ status: 201, type: RiskRadarRisk })
  async createRisk(@CurrentUser() user: User, @Body() body: any) {
    return this.service.createRisk(user.organization_id, user.id, body);
  }

  @Get('risks')
  @Roles('owner', 'admin', 'member', 'viewer', 'risk_manager', 'executive')
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', enum: [...Object.values(RiskStatus), 'all'], required: false })
  @ApiQuery({ name: 'category', enum: RiskCategory, required: false })
  @ApiQuery({ name: 'severity', enum: RiskSeverityBand, required: false })
  @ApiQuery({ name: 'tier', enum: RiskTier, required: false })
  async listRisks(@CurrentUser() user: User, @Query() query: any) {
    return this.service.listRisks(user.organization_id, query);
  }

  @Get('risks/:id')
  @Roles('owner', 'admin', 'member', 'viewer', 'risk_manager')
  @ApiResponse({ status: 200, type: RiskRadarRisk })
  async getRisk(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getRisk(user.organization_id, id);
  }

  @Post('risks/:id/readings')
  @Roles('owner', 'admin', 'risk_manager')
  @ApiResponse({ status: 200, type: RiskRadarRisk })
  async recordReading(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { code: string; value: number; source?: string; note?: string },
  ) {
    return this.service.recordReading(
      user.organization_id,
      id,
      body.code,
      body.value,
      user.id,
      body.source,
      body.note,
    );
  }

  @Put('risks/:id/indicators/:code')
  @Roles('owner', 'admin', 'risk_manager')
  async upsertIndicator(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('code') code: string,
    @Body() body: any,
  ) {
    return this.service.upsertIndicator(user.organization_id, id, user.id, { ...body, code });
  }

  @Post('risks/:id/reassess')
  @Roles('owner', 'admin', 'risk_manager')
  async reassess(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { trigger?: AssessmentTrigger; note?: string },
  ) {
    return this.service.reassessRisk(
      user.organization_id,
      id,
      user.id,
      body.trigger || AssessmentTrigger.MANUAL,
      body.note ? { note: body.note } : undefined,
    );
  }

  @Post('risks/assess-all')
  @Roles('owner', 'admin', 'risk_manager')
  async assessAll(@CurrentUser() user: User) {
    return this.service.assessAll(user.organization_id, user.id);
  }

  @Put('risks/:id/status')
  @Roles('owner', 'admin', 'risk_manager')
  @ApiResponse({ status: 200, type: RiskRadarRisk })
  async updateStatus(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: RiskStatus; note?: string },
  ) {
    return this.service.updateStatus(user.organization_id, id, body.status, user.id, body.note);
  }

  @Put('risks/:id/owner')
  @Roles('owner', 'admin', 'risk_manager')
  async assignOwner(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { owner_user_id: string | null },
  ) {
    return this.service.assignOwner(user.organization_id, id, body.owner_user_id, user.id);
  }

  @Put('risks/:id/mitigation')
  @Roles('owner', 'admin', 'risk_manager')
  async updateMitigation(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.updateMitigation(user.organization_id, id, user.id, body);
  }

  @Post('risks/:id/dismiss')
  @Roles('owner', 'admin', 'risk_manager')
  async dismissRisk(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { note: string },
  ) {
    return this.service.dismiss(user.organization_id, id, user.id, body.note);
  }

  @Get('summary')
  @Roles('owner', 'admin', 'member', 'viewer', 'risk_manager', 'executive')
  @ApiResponse({ status: 200 })
  async radarSummary(@CurrentUser() user: User) {
    return this.service.radarSummary(user.organization_id);
  }

  // ============================================================
  // Early Warning System
  // ============================================================

  @Get('early-warnings')
  @Roles('owner', 'admin', 'member', 'viewer', 'risk_manager', 'executive')
  async getEarlyWarnings(@CurrentUser() user: User, @Query('hours') hours?: string) {
    const hoursNum = hours ? parseInt(hours, 10) : 24;
    return this.service.getEarlyWarnings(user.organization_id, hoursNum);
  }

  @Post('watchlist')
  @Roles('owner', 'admin', 'risk_manager')
  async createWatchlist(@CurrentUser() user: User, @Body() body: any) {
    return this.service.createWatchlist(user.organization_id, user.id, body);
  }

  @Get('watchlists')
  @Roles('owner', 'admin', 'member', 'viewer', 'risk_manager', 'executive')
  async listWatchlists(@CurrentUser() user: User) {
    return this.service.listWatchlists(user.organization_id);
  }

  @Get('watchlists/:id')
  @Roles('owner', 'admin', 'member', 'viewer', 'risk_manager')
  async getWatchlist(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getWatchlist(user.organization_id, id);
  }

  @Put('watchlists/:id')
  @Roles('owner', 'admin', 'risk_manager')
  async updateWatchlist(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateWatchlist(user.organization_id, id, user.id, body);
  }

  @Post('watchlists/:id/items')
  @Roles('owner', 'admin', 'risk_manager')
  async addWatchlistItem(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.addWatchlistItem(user.organization_id, id, user.id, body);
  }

  @Delete('watchlists/:id/items/:itemId')
  @Roles('owner', 'admin', 'risk_manager')
  async removeWatchlistItem(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.service.removeWatchlistItem(user.organization_id, id, itemId, user.id);
  }

  @Delete('watchlists/:id')
  @Roles('owner', 'admin', 'risk_manager')
  async deleteWatchlist(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteWatchlist(user.organization_id, id, user.id);
  }

  @Post('watchlists/:id/run-assessment')
  @Roles('owner', 'admin', 'risk_manager')
  async runWatchlistAssessment(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.runWatchlistAssessment(user.organization_id, id, user.id);
  }

  // ============================================================
  // Risk Portfolio Analytics
  // ============================================================

  @Get('portfolio/exposures')
  @Roles('owner', 'admin', 'member', 'viewer', 'risk_manager', 'executive')
  async getPortfolioExposures(@CurrentUser() user: User) {
    return this.service.getPortfolioExposures(user.organization_id);
  }

  @Get('portfolio/risk-concentration')
  @Roles('owner', 'admin', 'member', 'viewer', 'risk_manager', 'executive')
  async getRiskConcentration(@CurrentUser() user: User, @Query('category') category?: string) {
    return this.service.getRiskConcentration(user.organization_id, category);
  }

  // ============================================================
  // Risk Mitigation Actions
  // ============================================================

  @Post('risks/:id/actions')
  @Roles('owner', 'admin', 'risk_manager')
  async addMitigationAction(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.addMitigationAction(user.organization_id, id, user.id, body);
  }

  @Get('risks/:id/actions')
  @Roles('owner', 'admin', 'member', 'viewer', 'risk_manager')
  async listMitigationActions(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listMitigationActions(user.organization_id, id);
  }

  @Put('actions/:actionId/complete')
  @Roles('owner', 'admin', 'risk_manager')
  async completeMitigationAction(@CurrentUser() user: User, @Param('actionId', ParseUUIDPipe) actionId: string, @Body() body: any) {
    return this.service.completeMitigationAction(user.organization_id, actionId, user.id, body);
  }

  // ============================================================
  // Risk Reports
  // ============================================================

  @Get('reports/registers')
  @Roles('owner', 'admin', 'member', 'viewer', 'risk_manager', 'executive')
  async getRiskRegister(@CurrentUser() user: User, @Query() query: any) {
    return this.service.getRiskRegister(user.organization_id, query);
  }

  @Get('reports/kri-dashboard')
  @Roles('owner', 'admin', 'member', 'viewer', 'risk_manager', 'executive')
  async getKriDashboard(@CurrentUser() user: User) {
    return this.service.getKriDashboard(user.organization_id);
  }

  @Post('reports/generate')
  @Roles('owner', 'admin', 'risk_manager')
  async generateRiskReport(@CurrentUser() user: User, @Body() body: any) {
    return this.service.generateRiskReport(user.organization_id, user.id, body);
  }
}