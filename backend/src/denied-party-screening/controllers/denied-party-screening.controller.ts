import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { DeniedPartyScreeningService } from '../services/denied-party-screening.service';
import {
  CreateDeniedPartyListDto,
  UpdateDeniedPartyListDto,
  DeniedPartyListResponseDto,
  ListDeniedPartyListsDto,
  CreateDeniedPartyEntryDto,
  DeniedPartyEntryResponseDto,
  CreateScreeningRecordDto,
  ScreeningRecordResponseDto,
  ListScreeningRecordsDto,
  ScreeningMatchResponseDto,
  UpdateScreeningMatchDto,
  ScreenEntityDto,
  ScreeningResultDto,
  DeniedPartyStatsDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import {
  DeniedPartyList,
  DeniedPartyEntry,
  ScreeningRecord,
  ScreeningMatch,
  ListType,
  ListSource,
  ListStatus,
  PartyType,
  ScreeningType,
  ScreeningStatus,
  MatchStatus,
  MatchConfidence,
} from '../entities';

@ApiTags('Denied Party Screening')
@ApiBearerAuth()
@Controller('api/v1/private/denied-party-screening')
@UseGuards(AuthGuard, PermissionsGuard)
export class DeniedPartyScreeningController {
  constructor(
    private readonly screeningService: DeniedPartyScreeningService,
  ) {}

  @Post('lists')
  @RequirePermissions('denied_party:write')
  @ApiOperation({ summary: 'Create a denied party list' })
  @ApiResponse({ status: 201, description: 'List created', type: DeniedPartyList })
  async createList(
    @CurrentUser() user: User,
    @Body() createDto: CreateDeniedPartyListDto,
  ): Promise<DeniedPartyList> {
    return this.screeningService.createList(
      user.organization_id,
      createDto,
      user.id,
    );
  }

  @Get('lists')
  @RequirePermissions('denied_party:read')
  @ApiOperation({ summary: 'List denied party lists' })
  @ApiQuery({ name: 'listType', required: false, enum: Object.values(ListType) })
  @ApiQuery({ name: 'source', required: false, enum: Object.values(ListSource) })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(ListStatus) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listLists(
    @CurrentUser() user: User,
    @Query() filters: ListDeniedPartyListsDto,
  ): Promise<{ data: DeniedPartyList[]; total: number }> {
    return this.screeningService.findLists(user.organization_id, filters);
  }

  @Get('lists/:listId')
  @RequirePermissions('denied_party:read')
  @ApiOperation({ summary: 'Get a denied party list by ID' })
  @ApiResponse({ status: 200, description: 'List found', type: DeniedPartyList })
  @ApiParam({ name: 'listId', description: 'List UUID' })
  async getList(
    @CurrentUser() user: User,
    @Param('listId', ParseUUIDPipe) listId: string,
  ): Promise<DeniedPartyList> {
    return this.screeningService.findListById(user.organization_id, listId);
  }

  @Patch('lists/:listId')
  @RequirePermissions('denied_party:write')
  @ApiOperation({ summary: 'Update a denied party list' })
  @ApiResponse({ status: 200, description: 'List updated', type: DeniedPartyList })
  @ApiParam({ name: 'listId', description: 'List UUID' })
  async updateList(
    @CurrentUser() user: User,
    @Param('listId', ParseUUIDPipe) listId: string,
    @Body() updateDto: UpdateDeniedPartyListDto,
  ): Promise<DeniedPartyList> {
    return this.screeningService.updateList(
      user.organization_id,
      listId,
      updateDto,
      user.id,
    );
  }

  @Delete('lists/:listId')
  @RequirePermissions('denied_party:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a denied party list' })
  @ApiParam({ name: 'listId', description: 'List UUID' })
  async deleteList(
    @CurrentUser() user: User,
    @Param('listId', ParseUUIDPipe) listId: string,
  ): Promise<void> {
    return this.screeningService.deleteList(user.organization_id, listId);
  }

  @Post('lists/:listId/entries')
  @RequirePermissions('denied_party:write')
  @ApiOperation({ summary: 'Create a denied party entry' })
  @ApiResponse({ status: 201, description: 'Entry created', type: DeniedPartyEntry })
  @ApiParam({ name: 'listId', description: 'List UUID' })
  async createEntry(
    @CurrentUser() user: User,
    @Param('listId', ParseUUIDPipe) listId: string,
    @Body() createDto: CreateDeniedPartyEntryDto,
  ): Promise<DeniedPartyEntry> {
    return this.screeningService.createEntry(
      user.organization_id,
      listId,
      createDto,
    );
  }

  @Get('lists/:listId/entries')
  @RequirePermissions('denied_party:read')
  @ApiOperation({ summary: 'List denied party entries' })
  @ApiParam({ name: 'listId', description: 'List UUID' })
  async listEntries(
    @CurrentUser() user: User,
    @Param('listId', ParseUUIDPipe) listId: string,
  ): Promise<DeniedPartyEntry[]> {
    return this.screeningService.findEntries(user.organization_id, listId);
  }

  @Post('screen')
  @RequirePermissions('denied_party:write')
  @ApiOperation({ summary: 'Screen an entity against denied party lists' })
  @ApiResponse({ status: 200, description: 'Screening result', type: ScreeningResultDto })
  async screenEntity(
    @CurrentUser() user: User,
    @Body() screenDto: ScreenEntityDto,
  ): Promise<ScreeningResultDto> {
    return this.screeningService.screenEntity(user.organization_id, screenDto);
  }

  @Get('screenings')
  @RequirePermissions('denied_party:read')
  @ApiOperation({ summary: 'List screening records' })
  @ApiQuery({ name: 'screeningType', required: false, enum: Object.values(ScreeningType) })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(ScreeningStatus) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  async listScreenings(
    @CurrentUser() user: User,
    @Query() filters: ListScreeningRecordsDto,
  ): Promise<{ data: ScreeningRecord[]; total: number }> {
    return this.screeningService.findScreeningRecords(
      user.organization_id,
      filters,
    );
  }

  @Get('screenings/:screeningId')
  @RequirePermissions('denied_party:read')
  @ApiOperation({ summary: 'Get a screening record by ID' })
  @ApiResponse({ status: 200, description: 'Screening found', type: ScreeningRecord })
  @ApiParam({ name: 'screeningId', description: 'Screening UUID' })
  async getScreening(
    @CurrentUser() user: User,
    @Param('screeningId', ParseUUIDPipe) screeningId: string,
  ): Promise<ScreeningRecord> {
    return this.screeningService.findScreeningRecordById(
      user.organization_id,
      screeningId,
    );
  }

  @Get('screenings/:screeningId/matches')
  @RequirePermissions('denied_party:read')
  @ApiOperation({ summary: 'List screening matches' })
  @ApiParam({ name: 'screeningId', description: 'Screening UUID' })
  async listMatches(
    @CurrentUser() user: User,
    @Param('screeningId', ParseUUIDPipe) screeningId: string,
  ): Promise<ScreeningMatch[]> {
    return this.screeningService.findMatches(
      user.organization_id,
      screeningId,
    );
  }

  @Patch('matches/:matchId')
  @RequirePermissions('denied_party:write')
  @ApiOperation({ summary: 'Update a screening match' })
  @ApiResponse({ status: 200, description: 'Match updated', type: ScreeningMatch })
  @ApiParam({ name: 'matchId', description: 'Match UUID' })
  async updateMatch(
    @CurrentUser() user: User,
    @Param('matchId', ParseUUIDPipe) matchId: string,
    @Body() updateDto: UpdateScreeningMatchDto,
  ): Promise<ScreeningMatch> {
    return this.screeningService.updateMatch(
      user.organization_id,
      matchId,
      updateDto,
      user.id,
    );
  }

  @Delete('matches/:matchId')
  @RequirePermissions('denied_party:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a screening match' })
  @ApiParam({ name: 'matchId', description: 'Match UUID' })
  async deleteMatch(
    @CurrentUser() user: User,
    @Param('matchId', ParseUUIDPipe) matchId: string,
  ): Promise<void> {
    return this.screeningService.deleteMatch(user.organization_id, matchId);
  }

  @Get('stats')
  @RequirePermissions('denied_party:read')
  @ApiOperation({ summary: 'Get denied party screening statistics' })
  @ApiResponse({ status: 200, description: 'Screening stats', type: DeniedPartyStatsDto })
  async getStats(
    @CurrentUser() user: User,
  ): Promise<DeniedPartyStatsDto> {
    return this.screeningService.getStats(user.organization_id);
  }
}
