import {
  Controller, Get, Post, Put, Param, Body, Query, UseGuards, Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { DataGovernancePlatformService } from './data-governance-platform.service';
import {
  DataAsset, DataAssetType, DataClassification, DataAssetStatus,
} from './entities/data-asset.entity';
import { DataQualityRule } from './entities/data-quality-rule.entity';
import { DataQualityResult } from './entities/data-quality-result.entity';
import { DataLineage } from './entities/data-lineage.entity';
import { DataClassificationRecord } from './entities/data-classification.entity';

const WRITE_ROLES = [Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER];
const READ_ROLES = [...WRITE_ROLES, Role.VIEWER, Role.FINANCE_VIEWER, Role.APPROVER];

@ApiTags('Data Governance Platform')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/data-governance')
export class DataGovernancePlatformController {
  constructor(private readonly service: DataGovernancePlatformService) {}

  private org(req: any): string { return req.user.organizationId ?? req.user.organization_id; }

  @Post('assets')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Register a data asset in the catalog' })
  register(@Req() req: any, @Body() body: any): Promise<DataAsset> {
    return this.service.registerAsset(this.org(req), req.user.id, body);
  }

  @Get('assets')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Search the data catalog' })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'type', required: false, enum: DataAssetType })
  @ApiQuery({ name: 'classification', required: false, enum: DataClassification })
  @ApiQuery({ name: 'status', required: false, enum: DataAssetStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  list(@Req() req: any, @Query() query: any): Promise<{ assets: DataAsset[]; total: number }> {
    return this.service.listAssets(this.org(req), {
      search: query.search, type: query.type, classification: query.classification,
      domain: query.domain, status: query.status,
      tags: query.tags ? (Array.isArray(query.tags) ? query.tags : [query.tags]) : undefined,
      page: Number(query.page) || 1, limit: Number(query.limit) || 20,
    });
  }

  @Get('assets/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a data asset' })
  get(@Req() req: any, @Param('id') id: string): Promise<DataAsset> {
    return this.service.getAsset(id, this.org(req));
  }

  @Post('assets/:id/certify')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Certify a data asset' })
  certify(@Req() req: any, @Param('id') id: string, @Body() body: { notes?: string }): Promise<DataAsset> {
    return this.service.certifyAsset(id, this.org(req), req.user.id, body?.notes);
  }

  @Get('assets/:id/classifications')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get classification history' })
  classificationHistory(@Req() req: any, @Param('id') id: string): Promise<DataClassificationRecord[]> {
    return this.service.getClassificationHistory(id, this.org(req));
  }

  @Post('assets/:id/classify')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Manually classify a data asset' })
  classify(
    @Req() req: any, @Param('id') id: string,
    @Body() body: { level: DataClassification; reason: string },
  ): Promise<DataClassificationRecord> {
    return this.service.setClassification(id, this.org(req), req.user.id, body.level, body.reason);
  }

  @Post('assets/:id/classify/auto')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Run automatic PII classification' })
  autoClassify(@Req() req: any, @Param('id') id: string): Promise<DataClassificationRecord> {
    return this.service.autoClassify(id, this.org(req), req.user.id);
  }

  @Post('assets/:id/quality-rules')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a data quality rule' })
  createRule(@Req() req: any, @Param('id') id: string, @Body() body: any): Promise<DataQualityRule> {
    return this.service.createQualityRule(id, this.org(req), req.user.id, body);
  }

  @Get('assets/:id/quality-rules')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List quality rules' })
  listRules(@Req() req: any, @Param('id') id: string): Promise<DataQualityRule[]> {
    return this.service.listQualityRules(id, this.org(req));
  }

  @Post('quality-rules/:id/execute')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Execute a quality rule and record results' })
  executeRule(@Req() req: any, @Param('id') id: string, @Body() body: any): Promise<DataQualityResult> {
    return this.service.executeQualityRule(id, this.org(req), body);
  }

  @Get('quality-rules/:id/history')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get quality rule execution history' })
  ruleHistory(@Req() req: any, @Param('id') id: string, @Query('limit') limit?: number): Promise<DataQualityResult[]> {
    return this.service.getQualityHistory(id, this.org(req), Number(limit) || 50);
  }

  @Post('lineage')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a lineage relationship' })
  createLineage(@Req() req: any, @Body() body: any): Promise<DataLineage> {
    return this.service.createLineage(this.org(req), body);
  }

  @Get('assets/:id/lineage/upstream')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get upstream lineage' })
  upstream(@Req() req: any, @Param('id') id: string): Promise<DataLineage[]> {
    return this.service.getUpstreamLineage(id, this.org(req));
  }

  @Get('assets/:id/lineage/downstream')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get downstream lineage' })
  downstream(@Req() req: any, @Param('id') id: string): Promise<DataLineage[]> {
    return this.service.getDownstreamLineage(id, this.org(req));
  }

  @Get('assets/:id/lineage/graph')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get the lineage graph' })
  @ApiQuery({ name: 'depth', required: false, type: Number })
  lineageGraph(@Req() req: any, @Param('id') id: string, @Query('depth') depth?: number): Promise<any> {
    return this.service.getLineageGraph(id, this.org(req), Number(depth) || 3);
  }

  @Get('metrics')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get data governance metrics' })
  metrics(@Req() req: any): Promise<any> {
    return this.service.getGovernanceMetrics(this.org(req));
  }
}