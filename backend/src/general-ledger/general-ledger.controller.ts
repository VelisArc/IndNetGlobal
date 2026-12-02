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
import { GeneralLedgerService } from './general-ledger.service';
import {
  CreateGlAccountDto,
  CreateGlJournalEntryDto,
  CreateGlPeriodDto,
  CloseGlPeriodDto,
  ListGlAccountsQuery,
  ListGlJournalEntriesQuery,
  PostGlJournalEntryDto,
  ReverseGlJournalEntryDto,
  TrialBalanceQuery,
  UpdateGlAccountDto,
} from './dto';

@ApiTags('general-ledger')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/general-ledger')
export class GeneralLedgerController {
  constructor(private readonly gl: GeneralLedgerService) {}

  /* ---------- Chart of accounts ---------- */

  @Get('accounts')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List chart of accounts' })
  listAccounts(@CurrentUser() user: any, @Query() query: ListGlAccountsQuery) {
    return this.gl.listAccounts(user.organization_id, query);
  }

  @Post('accounts')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a chart of accounts entry' })
  createAccount(@CurrentUser() user: any, @Body() dto: CreateGlAccountDto) {
    return this.gl.createAccount(user, dto);
  }

  @Patch('accounts/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update a chart of accounts entry' })
  updateAccount(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGlAccountDto,
  ) {
    return this.gl.updateAccount(user, id, dto);
  }

  /* ---------- Periods ---------- */

  @Get('periods')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List accounting periods' })
  listPeriods(@CurrentUser() user: any) {
    return this.gl.listPeriods(user.organization_id);
  }

  @Post('periods')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create an accounting period' })
  createPeriod(@CurrentUser() user: any, @Body() dto: CreateGlPeriodDto) {
    return this.gl.createPeriod(user, dto);
  }

  @Patch('periods/:id/close')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Close an accounting period' })
  closePeriod(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseGlPeriodDto,
  ) {
    return this.gl.closePeriod(user, id, dto);
  }

  /* ---------- Journal entries ---------- */

  @Get('entries')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List journal entries' })
  listEntries(@CurrentUser() user: any, @Query() query: ListGlJournalEntriesQuery) {
    return this.gl.listEntries(user.organization_id, query);
  }

  @Get('entries/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a journal entry with its lines' })
  getEntry(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.gl.getEntry(user.organization_id, id);
  }

  @Post('entries')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a balanced journal entry (draft)' })
  createEntry(@CurrentUser() user: any, @Body() dto: CreateGlJournalEntryDto) {
    return this.gl.createEntry(user, dto);
  }

  @Post('entries/:id/post')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Post a draft journal entry' })
  postEntry(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PostGlJournalEntryDto,
  ) {
    return this.gl.postEntry(user, id, dto);
  }

  @Post('entries/:id/reverse')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Reverse a posted journal entry' })
  reverseEntry(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReverseGlJournalEntryDto,
  ) {
    return this.gl.reverseEntry(user, id, dto);
  }

  /* ---------- Reporting ---------- */

  @Get('trial-balance')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Generate a trial balance as of a date' })
  trialBalance(@CurrentUser() user: any, @Query() query: TrialBalanceQuery) {
    return this.gl.trialBalance(user.organization_id, query.asOfDate);
  }

  @Get('accounts/:id/balance')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get account balance' })
  accountBalance(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.gl.accountBalance(user.organization_id, id);
  }
}
