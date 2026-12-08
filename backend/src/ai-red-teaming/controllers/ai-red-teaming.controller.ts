import {
  Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AiRedTeamingService } from '../services/ai-red-teaming.service';
import {
  CaptureBaselineDto,
  CreateAttackDto,
  CreateCampaignDto,
  CreateFindingDto,
  ListCampaignsDto,
  UpdateCampaignDto,
  UpdateFindingDto,
} from '../dto';
import { AttackCategory } from '../entities/red-team-attack.entity';
import { FindingStatus } from '../entities/red-team-finding.entity';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('AI Red Teaming & Model Safety')
@ApiBearerAuth()
@Controller('api/v1/private/ai-red-teaming')
@UseGuards(AuthGuard, PermissionsGuard)
export class AiRedTeamingController {
  constructor(private readonly service: AiRedTeamingService) {}

  @Post('campaigns')
  @RequirePermissions('ai_red_team:write')
  @ApiOperation({ summary: 'Create a red team campaign' })
  createCampaign(@CurrentUser() user: User, @Body() dto: CreateCampaignDto) {
    return this.service.createCampaign(user.organization_id, dto, user.id);
  }

  @Get('campaigns')
  @RequirePermissions('ai_red_team:read')
  listCampaigns(@CurrentUser() user: User, @Query() query: ListCampaignsDto) {
    return this.service.listCampaigns(user.organization_id, query);
  }

  @Get('campaigns/:id')
  @RequirePermissions('ai_red_team:read')
  getCampaign(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getCampaign(user.organization_id, id);
  }

  @Patch('campaigns/:id')
  @RequirePermissions('ai_red_team:write')
  updateCampaign(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCampaignDto) {
    return this.service.updateCampaign(user.organization_id, id, dto);
  }

  @Delete('campaigns/:id')
  @RequirePermissions('ai_red_team:delete')
  archiveCampaign(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archiveCampaign(user.organization_id, id);
  }

  @Post('campaigns/:id/start')
  @RequirePermissions('ai_red_team:write')
  start(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.startCampaign(user.organization_id, id);
  }

  @Post('campaigns/:id/complete')
  @RequirePermissions('ai_red_team:write')
  complete(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.completeCampaign(user.organization_id, id);
  }

  @Post('campaigns/:id/fail')
  @RequirePermissions('ai_red_team:write')
  fail(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.failCampaign(user.organization_id, id);
  }

  @Post('campaigns/:id/attacks')
  @RequirePermissions('ai_red_team:write')
  createAttack(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateAttackDto) {
    return this.service.createAttack(user.organization_id, id, dto);
  }

  @Get('campaigns/:id/attacks')
  @RequirePermissions('ai_red_team:read')
  listAttacks(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Query('category') category?: AttackCategory) {
    return this.service.listAttacks(user.organization_id, id, category);
  }

  @Post('campaigns/:id/attacks/:attackId/execute')
  @RequirePermissions('ai_red_team:write')
  executeAttack(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Param('attackId', ParseUUIDPipe) attackId: string) {
    return this.service.executeAttack(user.organization_id, id, attackId);
  }

  @Post('campaigns/:id/execute-all')
  @RequirePermissions('ai_red_team:write')
  executeAll(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.executeAllAttacks(user.organization_id, id);
  }

  @Post('campaigns/:id/findings')
  @RequirePermissions('ai_red_team:write')
  createFinding(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateFindingDto) {
    return this.service.createFinding(user.organization_id, id, dto);
  }

  @Get('findings')
  @RequirePermissions('ai_red_team:read')
  listFindings(@CurrentUser() user: User, @Query('campaignId') campaignId?: string, @Query('status') status?: FindingStatus) {
    return this.service.listFindings(user.organization_id, campaignId, status);
  }

  @Patch('findings/:findingId')
  @RequirePermissions('ai_red_team:write')
  updateFinding(@CurrentUser() user: User, @Param('findingId', ParseUUIDPipe) findingId: string, @Body() dto: UpdateFindingDto) {
    return this.service.updateFinding(user.organization_id, findingId, dto);
  }

  @Get('critical-findings')
  @RequirePermissions('ai_red_team:read')
  criticalFindings(@CurrentUser() user: User) {
    return this.service.criticalFindings(user.organization_id);
  }

  @Post('campaigns/:id/baseline')
  @RequirePermissions('ai_red_team:write')
  captureBaseline(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CaptureBaselineDto) {
    return this.service.captureBaseline(user.organization_id, id, dto);
  }

  @Get('baselines')
  @RequirePermissions('ai_red_team:read')
  listBaselines(@CurrentUser() user: User, @Query('modelName') modelName?: string) {
    return this.service.listBaselines(user.organization_id, modelName);
  }

  @Get('campaigns/:id/baseline-comparison')
  @RequirePermissions('ai_red_team:read')
  compareBaseline(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.compareBaseline(user.organization_id, id);
  }

  @Get('category-breakdown')
  @RequirePermissions('ai_red_team:read')
  categoryBreakdown(@CurrentUser() user: User, @Query('campaignId') campaignId?: string) {
    return this.service.categoryBreakdown(user.organization_id, campaignId);
  }

  @Get('summary')
  @RequirePermissions('ai_red_team:read')
  summary(@CurrentUser() user: User) {
    return this.service.summary(user.organization_id);
  }
}
