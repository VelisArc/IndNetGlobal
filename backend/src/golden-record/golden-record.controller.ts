import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

import { GoldenRecordService } from './golden-record.service';
import type {
  CreateGoldenRecordDto,
  GoldenRecordQuery,
  CreateSourceRecordDto,
  SourceRecordQuery,
  MatchCandidateDto,
  ReviewMatchDto,
  DataQualityIssueDto,
  ResolveQualityIssueDto,
  QualityRuleDto,
  MergeProposalDto,
  ApproveMergeDto,
} from './dto/golden-record.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Master Data / Golden Record')
@Controller('api/v1/private/golden-record')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GoldenRecordController {
  constructor(private readonly service: GoldenRecordService) {}

  // Golden records
  @Post()
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createGoldenRecord(@CurrentUser() user: User, @Body() dto: CreateGoldenRecordDto) {
    return this.service.createGoldenRecord(user.organization_id, dto, user.id);
  }

  @Get()
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'domain', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'record_key', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listGoldenRecords(@CurrentUser() user: User, @Query() query: GoldenRecordQuery) {
    return this.service.listGoldenRecords(user.organization_id, query);
  }

  @Get(':id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async getGoldenRecord(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getGoldenRecord(user.organization_id, id);
  }

  // Source records
  @Post('source-records')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createSourceRecord(@CurrentUser() user: User, @Body() dto: CreateSourceRecordDto) {
    return this.service.createSourceRecord(user.organization_id, dto, user.id);
  }

  @Get('source-records')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listSourceRecords(@CurrentUser() user: User, @Query() query: SourceRecordQuery) {
    return this.service.listSourceRecords(user.organization_id, query);
  }

  // Matching
  @Post(':goldenRecordId/matches/propose')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async proposeMatches(@CurrentUser() user: User, @Param('goldenRecordId', ParseUUIDPipe) goldenRecordId: string) {
    return this.service.proposeMatches(user.organization_id, goldenRecordId, user.id);
  }

  @Get('matches/pending')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async listPendingMatches(@CurrentUser() user: User) {
    return this.service.listPendingMatches(user.organization_id);
  }

  @Post('matches/review')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async reviewMatch(@CurrentUser() user: User, @Body() dto: ReviewMatchDto) {
    return this.service.reviewMatch(user.organization_id, dto);
  }

  // Quality rules
  @Post('quality-rules')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createQualityRule(@CurrentUser() user: User, @Body() dto: QualityRuleDto) {
    return this.service.createQualityRule(user.organization_id, dto, user.id);
  }

  @Get('quality-rules')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listQualityRules(@CurrentUser() user: User, @Query('domain') domain?: string) {
    return this.service.listQualityRules(user.organization_id, domain);
  }

  @Post('quality/assess')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async assessQuality(@CurrentUser() user: User, @Query('domain') domain?: string) {
    return this.service.assessQuality(user.organization_id, domain);
  }

  @Get('quality/issues')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listQualityIssues(@CurrentUser() user: User) {
    return this.service.listQualityIssues(user.organization_id);
  }

  @Post('quality/issues/resolve')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async resolveQualityIssue(@CurrentUser() user: User, @Body() dto: ResolveQualityIssueDto) {
    return this.service.resolveQualityIssue(user.organization_id, dto);
  }

  @Get('quality/summary')
  @Roles('owner', 'admin', 'member', 'viewer', 'executive')
  @ApiResponse({ status: 200 })
  async qualitySummary(@CurrentUser() user: User) {
    return this.service.getQualitySummary(user.organization_id);
  }

  // Merge proposals
  @Post('merge-proposals')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createMergeProposal(@CurrentUser() user: User, @Body() dto: MergeProposalDto) {
    return this.service.createMergeProposal(user.organization_id, { ...dto, created_by: user.id });
  }

  @Get('merge-proposals')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async listMergeProposals(@CurrentUser() user: User) {
    return this.service.listMergeProposals(user.organization_id);
  }

  @Post('merge-proposals/:id/approve')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async approveMerge(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ApproveMergeDto) {
    return this.service.approveMerge(user.organization_id, { ...dto, proposal_id: id });
  }

  @Get('summary')
  @Roles('owner', 'admin', 'member', 'viewer', 'executive')
  @ApiResponse({ status: 200 })
  async masterDataSummary(@CurrentUser() user: User) {
    return this.service.getMasterDataSummary(user.organization_id);
  }
}
