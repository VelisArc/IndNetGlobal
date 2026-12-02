import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ConsolidationService } from './consolidation.service';
import {
  CreateEntityDto,
  CreateIntercompanyDto,
  CreateTrialBalanceDto,
  EntityStatusDto,
  IntercompanyStatusDto,
  MatchIntercompanyDto,
  ReplaceTrialBalanceLinesDto,
  RunConsolidationDto,
  TrialBalanceReviewDto,
  UpdateEntityDto,
  UpsertFxRateDto,
} from './dto';

@ApiTags('financial-consolidation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/consolidation')
export class ConsolidationController {
  constructor(private readonly consolidation: ConsolidationService) {}

  @Get('summary')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Consolidation dashboard' })
  summary(@CurrentUser() user: any) {
    return this.consolidation.getSummary(user.organization_id);
  }

  @Get('entities')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List legal entities' })
  listEntities(@CurrentUser() user: any, @Query('status') status?: string) {
    return this.consolidation.listEntities(user.organization_id, { status });
  }

  @Get('entities/tree')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Entity hierarchy with effective ownership' })
  entityTree(@CurrentUser() user: any) {
    return this.consolidation.getEntityTree(user.organization_id);
  }

  @Post('entities')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Register a legal entity' })
  createEntity(@CurrentUser() user: any, @Body() dto: CreateEntityDto) {
    return this.consolidation.createEntity(user.sub, user.organization_id, dto);
  }

  @Patch('entities/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an entity (whitelisted fields)' })
  updateEntity(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEntityDto,
  ) {
    return this.consolidation.updateEntity(user.sub, user.organization_id, id, dto);
  }

  @Patch('entities/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Activate or deactivate an entity' })
  setEntityStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EntityStatusDto,
  ) {
    return this.consolidation.setEntityStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
    );
  }

  @Get('fx-rates')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List period FX rates' })
  listRates(
    @CurrentUser() user: any,
    @Query('period') period?: string,
    @Query('currency') currency?: string,
  ) {
    return this.consolidation.listRates(user.organization_id, { period, currency });
  }

  @Post('fx-rates')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Upsert a closing/average/historical rate' })
  upsertRate(@CurrentUser() user: any, @Body() dto: UpsertFxRateDto) {
    return this.consolidation.upsertRate(user.sub, user.organization_id, dto);
  }

  @Get('trial-balances')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List trial balances' })
  listTrialBalances(
    @CurrentUser() user: any,
    @Query('period') period?: string,
    @Query('entityId') entityId?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.consolidation.listTrialBalances(user.organization_id, {
      period,
      entityId,
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('trial-balances')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Open a draft trial balance for an entity/period' })
  createTrialBalance(@CurrentUser() user: any, @Body() dto: CreateTrialBalanceDto) {
    return this.consolidation.createTrialBalance(
      user.sub,
      user.organization_id,
      dto,
    );
  }

  @Get('trial-balances/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a trial balance with its lines' })
  getTrialBalance(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.consolidation.getTrialBalance(user.organization_id, id);
  }

  @Put('trial-balances/:id/lines')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Replace all lines (balanced draft only)' })
  replaceLines(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceTrialBalanceLinesDto,
  ) {
    return this.consolidation.replaceTrialBalanceLines(
      user.sub,
      user.organization_id,
      id,
      dto.lines,
    );
  }

  @Post('trial-balances/:id/submit')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Submit a balanced trial balance for review' })
  submitTrialBalance(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.consolidation.submitTrialBalance(
      user.sub,
      user.organization_id,
      id,
    );
  }

  @Post('trial-balances/:id/approve')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Independently approve a submitted trial balance' })
  approveTrialBalance(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TrialBalanceReviewDto,
  ) {
    return this.consolidation.approveTrialBalance(
      user.sub,
      user.organization_id,
      id,
      dto.notes,
    );
  }

  @Post('trial-balances/:id/lock')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Lock an approved trial balance' })
  lockTrialBalance(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.consolidation.lockTrialBalance(
      user.sub,
      user.organization_id,
      id,
    );
  }

  @Get('intercompany')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List intercompany legs' })
  listIntercompany(
    @CurrentUser() user: any,
    @Query('period') period?: string,
    @Query('status') status?: string,
    @Query('entityId') entityId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.consolidation.listIntercompany(user.organization_id, {
      period,
      status,
      entityId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('intercompany')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Record one side of an intercompany balance' })
  createIntercompany(
    @CurrentUser() user: any,
    @Body() dto: CreateIntercompanyDto,
  ) {
    return this.consolidation.createIntercompany(
      user.sub,
      user.organization_id,
      dto,
    );
  }

  @Post('intercompany/match')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Match opposite intercompany legs' })
  matchIntercompany(
    @CurrentUser() user: any,
    @Body() dto: MatchIntercompanyDto,
  ) {
    return this.consolidation.matchIntercompanyTransactions(
      user.sub,
      user.organization_id,
      dto,
    );
  }

  @Patch('intercompany/:id/status')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Dispute or reopen an intercompany leg' })
  setIntercompanyStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: IntercompanyStatusDto,
  ) {
    return this.consolidation.setIntercompanyStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
    );
  }

  @Get('runs')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List consolidation runs' })
  listRuns(
    @CurrentUser() user: any,
    @Query('period') period?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.consolidation.listRuns(user.organization_id, {
      period,
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('runs')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Calculate a consolidated statement snapshot' })
  runConsolidation(
    @CurrentUser() user: any,
    @Body() dto: RunConsolidationDto,
  ) {
    return this.consolidation.runConsolidation(
      user.sub,
      user.organization_id,
      dto,
    );
  }

  @Get('runs/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a run with elimination entries' })
  getRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.consolidation.getRun(user.organization_id, id);
  }

  @Post('runs/:id/post')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Post a balanced run (independent reviewer)' })
  postRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.consolidation.postRun(user.sub, user.organization_id, id);
  }

  @Post('runs/:id/lock')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Lock a posted run' })
  lockRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.consolidation.lockRun(user.sub, user.organization_id, id);
  }

  @Get('runs/:id/csv')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Export consolidated statement as CSV' })
  async exportCsv(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const result = await this.consolidation.getRunCsv(user.organization_id, id);
    res.setHeader('Content-Type', result.mime_type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.send(result.content);
  }
}
