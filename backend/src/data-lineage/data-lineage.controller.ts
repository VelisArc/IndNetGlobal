import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Query,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { DataLineageService } from './data-lineage.service';

@ApiTags('data-lineage')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/data-lineage')
export class DataLineageController {
  constructor(private readonly dl: DataLineageService) {}

  // ------------------------------------------------------------ Data Assets

  @Post('assets')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER)
  @ApiOperation({ summary: 'Create a data asset' })
  createAsset(@Req() req: any, @Body() dto: any) {
    return this.dl.createAsset(req.user.organization_id, dto, req.user.id);
  }

  @Get('assets')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'List data assets' })
  listAssets(@Req() req: any, @Query() query: any) {
    return this.dl.listAssets(req.user.organization_id, query);
  }

  @Get('assets/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'Get a data asset' })
  getAsset(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dl.getAsset(req.user.organization_id, id);
  }

  @Patch('assets/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER)
  @ApiOperation({ summary: 'Update a data asset' })
  updateAsset(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
  ) {
    return this.dl.updateAsset(req.user.organization_id, id, dto, req.user.id);
  }

  @Delete('assets/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER)
  @ApiOperation({ summary: 'Delete a data asset' })
  deleteAsset(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dl.deleteAsset(req.user.organization_id, id, req.user.id);
  }

  @Get('assets/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'Get data asset summary' })
  getAssetSummary(@Req() req: any) {
    return this.dl.getAssetSummary(req.user.organization_id);
  }

  @Get('assets/:id/lineage-graph')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'Get lineage graph for an asset' })
  getLineageGraph(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dl.getLineageGraph(req.user.organization_id, id);
  }

  // ------------------------------------------------------------ Data Lineage

  @Post('lineage')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER)
  @ApiOperation({ summary: 'Create data lineage' })
  createLineage(@Req() req: any, @Body() dto: any) {
    return this.dl.createLineage(req.user.organization_id, dto, req.user.id);
  }

  @Get('lineage')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'List data lineage' })
  listLineage(@Req() req: any, @Query() query: any) {
    return this.dl.listLineage(req.user.organization_id, query);
  }

  @Get('lineage/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'Get lineage summary' })
  getLineageSummary(@Req() req: any) {
    return this.dl.getLineageSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------ Data Impact

  @Post('impacts')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER)
  @ApiOperation({ summary: 'Create a data impact record' })
  createImpact(@Req() req: any, @Body() dto: any) {
    return this.dl.createImpact(req.user.organization_id, dto, req.user.id);
  }

  @Get('impacts')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'List data impacts' })
  listImpacts(@Req() req: any, @Query() query: any) {
    return this.dl.listImpacts(req.user.organization_id, query);
  }

  @Get('impacts/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'Get impact summary' })
  getImpactSummary(@Req() req: any) {
    return this.dl.getImpactSummary(req.user.organization_id);
  }

  @Patch('impacts/:id/resolve')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER)
  @ApiOperation({ summary: 'Resolve a data impact' })
  resolveImpact(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { resolution_notes: string },
  ) {
    return this.dl.resolveImpact(req.user.organization_id, id, body.resolution_notes, req.user.id);
  }

  // ------------------------------------------------------------ Data Catalog

  @Post('catalog')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER)
  @ApiOperation({ summary: 'Create a data catalog entry' })
  createCatalogEntry(@Req() req: any, @Body() dto: any) {
    return this.dl.createCatalogEntry(req.user.organization_id, dto, req.user.id);
  }

  @Get('catalog')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'List data catalog entries' })
  listCatalogEntries(@Req() req: any, @Query() query: any) {
    return this.dl.listCatalogEntries(req.user.organization_id, query);
  }

  @Get('catalog/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_STEWARD, Role.DATA_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'Get catalog summary' })
  getCatalogSummary(@Req() req: any) {
    return this.dl.getCatalogSummary(req.user.organization_id);
  }
}
