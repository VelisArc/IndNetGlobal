import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { FxHedgingService } from './fx-hedging.service';
import {
  CreateFxExposureDto,
  CreateFxHedgeDto,
  CreateHedgeRelationshipDto,
  CreateMarkToMarketDto,
  ListFxExposureDto,
  ListFxHedgeDto,
  RunEffectivenessTestDto,
  UpdateFxExposureDto,
  UpdateFxHedgeDto,
  UpdateHedgeRelationshipDto,
} from './dto';

@ApiTags('fx-hedging')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/fx-hedging')
export class FxHedgingController {
  constructor(private readonly fxHedging: FxHedgingService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'FX hedging dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.fxHedging.getDashboard(user.organization_id);
  }

  @Get('exposures')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List FX exposures' })
  listExposures(@CurrentUser() user: any, @Query() query: ListFxExposureDto) {
    return this.fxHedging.listExposures(user.organization_id, query);
  }

  @Post('exposures')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create an FX exposure' })
  createExposure(@CurrentUser() user: any, @Body() dto: CreateFxExposureDto) {
    return this.fxHedging.createExposure(user.sub, user.organization_id, dto);
  }

  @Get('exposures/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an FX exposure' })
  getExposure(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.fxHedging.getExposure(user.organization_id, id);
  }

  @Patch('exposures/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update an FX exposure' })
  updateExposure(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFxExposureDto,
  ) {
    return this.fxHedging.updateExposure(user.sub, user.organization_id, id, dto);
  }

  @Post('exposures/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Set exposure status' })
  setExposureStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { status }: { status: string },
  ) {
    return this.fxHedging.setExposureStatus(user.sub, user.organization_id, id, status);
  }

  @Get('hedges')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List FX hedges' })
  listHedges(@CurrentUser() user: any, @Query() query: ListFxHedgeDto) {
    return this.fxHedging.listHedges(user.organization_id, query);
  }

  @Post('hedges')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create an FX hedge instrument' })
  createHedge(@CurrentUser() user: any, @Body() dto: CreateFxHedgeDto) {
    return this.fxHedging.createHedge(user.sub, user.organization_id, dto);
  }

  @Get('hedges/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an FX hedge' })
  getHedge(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.fxHedging.getHedge(user.organization_id, id);
  }

  @Patch('hedges/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update an FX hedge' })
  updateHedge(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFxHedgeDto,
  ) {
    return this.fxHedging.updateHedge(user.sub, user.organization_id, id, dto);
  }

  @Post('hedges/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Set hedge status' })
  setHedgeStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { status }: { status: string },
  ) {
    return this.fxHedging.setHedgeStatus(user.sub, user.organization_id, id, status);
  }

  @Post('relationships')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Link an exposure to a hedge' })
  createRelationship(@CurrentUser() user: any, @Body() dto: CreateHedgeRelationshipDto) {
    return this.fxHedging.createRelationship(user.sub, user.organization_id, dto);
  }

  @Patch('relationships/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update a hedge relationship' })
  updateRelationship(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHedgeRelationshipDto,
  ) {
    return this.fxHedging.updateRelationship(user.sub, user.organization_id, id, dto);
  }

  @Post('relationships/:id/effectiveness')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Run a hedge-effectiveness test' })
  runEffectivenessTest(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RunEffectivenessTestDto,
  ) {
    return this.fxHedging.runEffectivenessTest(user.sub, user.organization_id, id, dto);
  }

  @Get('relationships/:id/effectiveness')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List effectiveness tests' })
  listEffectivenessTests(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.fxHedging.listEffectivenessTests(user.organization_id, id);
  }

  @Post('mark-to-market')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Record a mark-to-market valuation' })
  createMarkToMarket(@CurrentUser() user: any, @Body() dto: CreateMarkToMarketDto) {
    return this.fxHedging.createMarkToMarket(user.sub, user.organization_id, dto);
  }

  @Get('mark-to-market/:hedgeId')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List mark-to-market valuations' })
  listMarkToMarket(
    @CurrentUser() user: any,
    @Param('hedgeId', ParseUUIDPipe) hedgeId: string,
  ) {
    return this.fxHedging.listMarkToMarket(user.organization_id, hedgeId);
  }

  @Get('unhedged-exposures')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List exposures needing hedging' })
  unhedgedExposures(@CurrentUser() user: any) {
    return this.fxHedging.getUnhedgedExposures(user.organization_id);
  }
}
