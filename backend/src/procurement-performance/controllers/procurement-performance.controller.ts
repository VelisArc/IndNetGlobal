import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ProcurementPerformanceService } from '../services/procurement-performance.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Procurement Performance')
@Controller('api/v1/private/procurement-performance')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ProcurementPerformanceController {
  constructor(private readonly service: ProcurementPerformanceService) {}

  @Get('dashboard')
  @Roles('admin', 'procurement_manager', 'finance_user', 'viewer')
  async getDashboard(@Query('organizationId') organizationId: string) {
    return this.service.getDashboard(organizationId);
  }

  @Post('kpis')
  @Roles('admin', 'procurement_manager')
  async createKpi(@Body() dto: any) { return this.service.createKpi(dto); }

  @Get('kpis')
  @Roles('admin', 'procurement_manager', 'finance_user', 'viewer')
  async listKpis(@Query('organizationId') organizationId: string, @Query('category') category: any) {
    return this.service.listKpis(organizationId, category);
  }

  @Patch('kpis/:id')
  @Roles('admin', 'procurement_manager')
  async updateKpi(@Param('id') id: string, @Body() body: { organizationId: string; value: number }) {
    return this.service.updateKpi(id, body.organizationId, body.value);
  }

  @Post('scorecards/generate')
  @Roles('admin', 'procurement_manager')
  @ApiOperation({ summary: 'Generate a procurement scorecard' })
  async generateScorecard(@Body() body: { organizationId: string; period: any; periodValue: string }, @CurrentUser() user: User) {
    return this.service.generateScorecard(body.organizationId, body.period, body.periodValue, user.id);
  }

  @Patch('scorecards/:id/publish')
  @Roles('admin', 'procurement_manager')
  async publishScorecard(@Param('id') id: string, @CurrentUser() user: User, @Query('organizationId') organizationId: string) {
    return this.service.publishScorecard(id, organizationId, user.id);
  }

  @Get('scorecards')
  @Roles('admin', 'procurement_manager', 'finance_user', 'viewer')
  async listScorecards(@Query('organizationId') organizationId: string) {
    return this.service.listScorecards(organizationId);
  }
}