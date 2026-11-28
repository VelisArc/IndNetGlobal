import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { MultiRegionService } from './multi-region.service';
import { RegionHealthService } from './region-health.service';

interface RequestUser {
  id: string;
  organization_id?: string;
  organizationId?: string;
}

@ApiTags('multi-region')
@ApiBearerAuth()
@Controller('api/v1/private/multi-region')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class MultiRegionController {
  constructor(
    private readonly multiRegion: MultiRegionService,
    private readonly regionHealth: RegionHealthService,
  ) {}

  private organizationId(user: RequestUser): string {
    const organizationId = user.organization_id || user.organizationId;
    if (!organizationId) throw new BadRequestException('An organization scope is required');
    return organizationId;
  }

  private async requireRegion(regionId: string, organizationId: string) {
    const region = await this.multiRegion.getRegion(regionId);
    if (!region || region.organizationId !== organizationId) throw new NotFoundException('Region not found');
    return region;
  }

  @Post('regions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Register a region in the organization' })
  createRegion(
    @CurrentUser() user: RequestUser,
    @Body() body: any,
  ) {
    return this.multiRegion.createRegion({
      ...body,
      organizationId: this.organizationId(user),
    });
  }

  @Get('regions')
  @ApiOperation({ summary: 'List organization regions' })
  listRegions(
    @CurrentUser() user: RequestUser,
    @Query() filters: { status?: string; role?: any; cloudProvider?: any; limit?: number; offset?: number },
  ) {
    return this.multiRegion.listRegions(this.organizationId(user), filters);
  }

  @Get('regions/:id')
  getRegion(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.requireRegion(id, this.organizationId(user));
  }

  @Patch('regions/:id/status')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  async updateRegionStatus(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    const organizationId = this.organizationId(user);
    await this.requireRegion(id, organizationId);
    const validStatuses = ['active', 'standby', 'maintenance', 'degraded', 'offline', 'decommissioned'];
    if (!validStatuses.includes(body.status)) throw new BadRequestException('Invalid region status');
    return this.multiRegion.updateRegionStatus(id, body.status as any);
  }

  @Post('regions/:regionId/configurations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  async setConfiguration(
    @CurrentUser() user: RequestUser,
    @Param('regionId') regionId: string,
    @Body() body: any,
  ) {
    await this.requireRegion(regionId, this.organizationId(user));
    return this.multiRegion.setConfiguration({
      ...body,
      regionId,
      createdBy: user.id,
    });
  }

  @Get('regions/:regionId/configurations')
  async getConfigurations(
    @CurrentUser() user: RequestUser,
    @Param('regionId') regionId: string,
    @Query('scope') scope?: string,
  ) {
    await this.requireRegion(regionId, this.organizationId(user));
    return this.multiRegion.getConfigurations(regionId, scope);
  }

  @Post('partitions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  async createPartition(@CurrentUser() user: RequestUser, @Body() body: any) {
    const organizationId = this.organizationId(user);
    await this.requireRegion(body.regionId, organizationId);
    for (const replicaId of body.replicaRegions || []) await this.requireRegion(replicaId, organizationId);
    return this.multiRegion.createDataPartition({
      ...body,
      organizationId,
      createdBy: user.id,
    });
  }

  @Get('partitions')
  listPartitions(
    @CurrentUser() user: RequestUser,
    @Query() filters: { regionId?: string; entityType?: string; status?: string; limit?: number; offset?: number },
  ) {
    return this.multiRegion.listDataPartitions(this.organizationId(user), filters);
  }

  @Post('replication-rules')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  async createReplicationRule(@CurrentUser() user: RequestUser, @Body() body: any) {
    const organizationId = this.organizationId(user);
    await this.requireRegion(body.sourceRegionId, organizationId);
    await this.requireRegion(body.targetRegionId, organizationId);
    return this.multiRegion.createReplicationRule({
      ...body,
      organizationId,
      createdBy: user.id,
    });
  }

  @Get('replication-rules')
  listReplicationRules(
    @CurrentUser() user: RequestUser,
    @Query() filters: { sourceRegionId?: string; targetRegionId?: string; entityType?: string; status?: string; limit?: number; offset?: number },
  ) {
    return this.multiRegion.listReplicationRules(this.organizationId(user), filters);
  }

  @Post('failover-policies')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  async createFailoverPolicy(@CurrentUser() user: RequestUser, @Body() body: any) {
    const organizationId = this.organizationId(user);
    await this.requireRegion(body.sourceRegionId, organizationId);
    await this.requireRegion(body.targetRegionId, organizationId);
    return this.multiRegion.createFailoverPolicy({
      ...body,
      organizationId,
      createdBy: user.id,
    });
  }

  @Post('failovers')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  async executeFailover(
    @CurrentUser() user: RequestUser,
    @Body() body: any,
  ) {
    const organizationId = this.organizationId(user);
    const policy = await this.multiRegion.getFailoverPolicy(body.policyId);
    if (!policy) throw new NotFoundException('Failover policy not found');
    await this.requireRegion(policy.sourceRegionId, organizationId);
    return this.multiRegion.executeFailover({ ...body, triggeredBy: user.id });
  }

  @Post('latency')
  async recordLatency(@CurrentUser() user: RequestUser, @Body() body: any) {
    const organizationId = this.organizationId(user);
    await this.requireRegion(body.sourceRegionId, organizationId);
    await this.requireRegion(body.targetRegionId, organizationId);
    await this.multiRegion.recordLatency(body);
    return { recorded: true };
  }

  @Get('regions/:sourceRegionId/optimal')
  async getOptimalRegion(
    @CurrentUser() user: RequestUser,
    @Param('sourceRegionId') sourceRegionId: string,
    @Query('targets') targets: string,
    @Query('metricType') metricType?: string,
  ) {
    const organizationId = this.organizationId(user);
    await this.requireRegion(sourceRegionId, organizationId);
    const targetIds = (targets || '').split(',').map((id) => id.trim()).filter(Boolean);
    if (!targetIds.length) throw new BadRequestException('At least one target region is required');
    for (const targetId of targetIds) await this.requireRegion(targetId, organizationId);
    return { regionId: await this.multiRegion.getOptimalRegion(sourceRegionId, targetIds, metricType) };
  }

  @Post('queries')
  executeCrossRegionQuery(@CurrentUser() user: RequestUser, @Body() body: any) {
    return this.multiRegion.executeCrossRegionQuery({
      ...body,
      organizationId: this.organizationId(user),
      submittedBy: user.id,
    });
  }

  @Get('sync-status')
  getSyncStatuses(@CurrentUser() user: RequestUser) {
    return this.multiRegion.getAllSyncStatuses(this.organizationId(user));
  }

  @Get('health')
  @ApiOperation({ summary: 'Get multi-region availability and replication health' })
  getHealth(@CurrentUser() user: RequestUser) {
    return this.multiRegion.getSystemHealth(this.organizationId(user));
  }

  @Post('regions/:id/health-check')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  async recordHealthCheck(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() body: { healthy: boolean },
  ) {
    await this.requireRegion(id, this.organizationId(user));
    return this.regionHealth.recordHealthCheck(id, body.healthy === true);
  }
}
