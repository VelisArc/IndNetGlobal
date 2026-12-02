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
import { GiftCardService } from './gift-card.service';
import {
  BulkIssueDto,
  CardNoteDto,
  CreateProgramDto,
  IssueCardDto,
  ProgramStatusDto,
  RedeemDto,
  SimulateRedeemDto,
  TopUpDto,
  UpdateProgramDto,
  VoidCardDto,
} from './dto';

@ApiTags('gift-card-voucher')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/gift-cards')
export class GiftCardController {
  constructor(private readonly service: GiftCardService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Stored-value portfolio dashboard' })
  dashboard(
    @CurrentUser() user: any,
    @Query('programId') programId?: string,
  ) {
    return this.service.programDashboard(user.organization_id, programId);
  }

  @Get('programs')
  @Roles('admin', 'owner', 'member', 'viewer')
  listPrograms(@CurrentUser() user: any, @Query('status') status?: string) {
    return this.service.listPrograms(user.organization_id, status);
  }

  @Post('programs')
  @Roles('admin', 'owner', 'member')
  createProgram(@CurrentUser() user: any, @Body() dto: CreateProgramDto) {
    return this.service.createProgram(user.sub, user.organization_id, dto);
  }

  @Get('programs/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getProgram(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getProgram(user.organization_id, id);
  }

  @Patch('programs/:id')
  @Roles('admin', 'owner', 'member')
  updateProgram(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProgramDto,
  ) {
    return this.service.updateProgram(user.sub, user.organization_id, id, dto);
  }

  @Post('programs/:id/status')
  @Roles('admin', 'owner')
  setProgramStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProgramStatusDto,
  ) {
    return this.service.setProgramStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Get('cards')
  @Roles('admin', 'owner', 'member', 'viewer')
  listCards(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('programId') programId?: string,
    @Query('issuedTo') issuedTo?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.listCards(user.organization_id, {
      status,
      programId,
      issuedTo,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('cards')
  @Roles('admin', 'owner', 'member')
  issueCard(@CurrentUser() user: any, @Body() dto: IssueCardDto) {
    return this.service.issueCard(user.sub, user.organization_id, dto);
  }

  @Post('cards/bulk-issue')
  @Roles('admin', 'owner', 'member')
  bulkIssue(@CurrentUser() user: any, @Body() dto: BulkIssueDto) {
    return this.service.bulkIssue(user.sub, user.organization_id, dto);
  }

  @Get('cards/expiring')
  @Roles('admin', 'owner', 'member', 'viewer')
  expiringCards(@CurrentUser() user: any, @Query('noticeDays') noticeDays = '30') {
    return this.service.expiringCards(user.organization_id, parseInt(noticeDays, 10));
  }

  @Get('cards/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getCard(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getCard(user.organization_id, id);
  }

  @Post('cards/:id/activate')
  @Roles('admin', 'owner', 'member')
  activateCard(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CardNoteDto,
  ) {
    return this.service.activateCard(user.sub, user.organization_id, id, dto.note);
  }

  @Post('cards/:id/redeem')
  @Roles('admin', 'owner', 'member')
  redeemCard(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RedeemDto,
  ) {
    return this.service.redeemCard(user.sub, user.organization_id, id, dto);
  }

  @Post('cards/:id/topup')
  @Roles('admin', 'owner', 'member')
  topUpCard(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TopUpDto,
  ) {
    return this.service.topUpCard(user.sub, user.organization_id, id, dto);
  }

  @Post('cards/:id/freeze')
  @Roles('admin', 'owner', 'member')
  freezeCard(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CardNoteDto,
  ) {
    return this.service.setCardFrozen(user.sub, user.organization_id, id, true, dto.note);
  }

  @Post('cards/:id/unfreeze')
  @Roles('admin', 'owner', 'member')
  unfreezeCard(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CardNoteDto,
  ) {
    return this.service.setCardFrozen(user.sub, user.organization_id, id, false, dto.note);
  }

  @Post('cards/:id/void')
  @Roles('admin', 'owner')
  voidCard(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidCardDto,
  ) {
    return this.service.voidCard(user.sub, user.organization_id, id, dto.reason);
  }

  @Get('transactions')
  @Roles('admin', 'owner', 'member', 'viewer')
  listTransactions(
    @CurrentUser() user: any,
    @Query('giftCardId') giftCardId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.service.listTransactions(user.organization_id, {
      giftCardId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('simulate-redeem')
  @Roles('admin', 'owner', 'member', 'viewer')
  simulateRedeem(@Body() dto: SimulateRedeemDto) {
    return this.service.simulateRedemption(dto);
  }

  @Get('check-issuance')
  @Roles('admin', 'owner', 'member', 'viewer')
  checkIssuance(
    @Query('budget') budget: string,
    @Query('denomination') denomination: string,
    @Query('requested') requested: string,
  ) {
    return this.service.checkIssuance({
      budget: parseFloat(budget),
      denomination: parseFloat(denomination),
      requested: parseInt(requested, 10),
    });
  }

  @Get('export')
  @Roles('admin', 'owner', 'member', 'viewer')
  exportCsv(@CurrentUser() user: any, @Query('programId') programId?: string) {
    return this.service.exportCardsCsv(user.organization_id, programId);
  }
}