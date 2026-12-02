import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { AuctionService } from './auction.service';
import {
  AddItemsDto,
  AwardBidDto,
  CreateAuctionDto,
  InviteParticipantsDto,
  PlaceBidDto,
  SetAutoBidDto,
  UpdateAuctionDto,
} from './dto/auction.dto';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
  Role.APPROVER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/auctions')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AuctionController {
  constructor(private readonly auctionService: AuctionService) {}

  // ------------------------------------------------------------- lifecycle

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() dto: CreateAuctionDto) {
    return this.auctionService.createAuction(
      req.user.organization_id,
      req.user.id ?? req.user.sub ?? null,
      dto,
    );
  }

  @Get()
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.auctionService.listAuctions(req.user.organization_id, {
      status,
      type,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  getOne(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.auctionService.getAuction(req.user.organization_id, id);
  }

  @Put(':id')
  @Roles(...WRITE_ROLES)
  update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAuctionDto,
  ) {
    return this.auctionService.updateAuction(
      req.user.organization_id,
      id,
      dto,
      req.user.id ?? req.user.sub ?? null,
    );
  }

  @Post(':id/publish')
  @Roles(...WRITE_ROLES)
  publish(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.auctionService.publishAuction(
      req.user.organization_id,
      id,
      req.user.id ?? req.user.sub ?? null,
    );
  }

  @Post(':id/cancel')
  @Roles(...WRITE_ROLES)
  cancel(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.auctionService.cancelAuction(
      req.user.organization_id,
      id,
      req.user.id ?? req.user.sub ?? null,
    );
  }

  @Post(':id/close')
  @Roles(...WRITE_ROLES)
  close(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.auctionService.closeAuction(
      req.user.organization_id,
      id,
      req.user.id ?? req.user.sub ?? null,
    );
  }

  @Post(':id/award')
  @Roles(...WRITE_ROLES)
  award(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AwardBidDto,
  ) {
    return this.auctionService.awardBid(
      req.user.organization_id,
      id,
      dto,
      req.user.id ?? req.user.sub ?? null,
    );
  }

  // ----------------------------------------------------------------- items

  @Get(':id/items')
  @Roles(...READ_ROLES)
  listItems(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.auctionService.listItems(req.user.organization_id, id);
  }

  @Post(':id/items')
  @Roles(...WRITE_ROLES)
  addItems(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddItemsDto,
  ) {
    return this.auctionService.addItems(req.user.organization_id, id, dto);
  }

  // ---------------------------------------------------------- participants

  @Get(':id/participants')
  @Roles(...READ_ROLES)
  listParticipants(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.auctionService.listParticipants(req.user.organization_id, id);
  }

  @Post(':id/participants/invite')
  @Roles(...WRITE_ROLES)
  invite(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InviteParticipantsDto,
  ) {
    return this.auctionService.inviteParticipants(
      req.user.organization_id,
      id,
      dto,
      req.user.id ?? req.user.sub ?? null,
    );
  }

  @Post(':id/participants/:participantId/approve')
  @Roles(...WRITE_ROLES)
  approveParticipant(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('participantId', ParseUUIDPipe) participantId: string,
  ) {
    return this.auctionService.setParticipantStatus(
      req.user.organization_id,
      id,
      participantId,
      'approved',
      req.user.id ?? req.user.sub ?? null,
    );
  }

  @Post(':id/participants/:participantId/reject')
  @Roles(...WRITE_ROLES)
  rejectParticipant(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('participantId', ParseUUIDPipe) participantId: string,
  ) {
    return this.auctionService.setParticipantStatus(
      req.user.organization_id,
      id,
      participantId,
      'rejected',
      req.user.id ?? req.user.sub ?? null,
    );
  }

  @Post(':id/participants/:participantId/register')
  @Roles(...READ_ROLES)
  registerParticipant(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('participantId', ParseUUIDPipe) participantId: string,
  ) {
    return this.auctionService.setParticipantStatus(
      req.user.organization_id,
      id,
      participantId,
      'registered',
      req.user.id ?? req.user.sub ?? null,
    );
  }

  @Post(':id/participants/:participantId/auto-bid')
  @Roles(...READ_ROLES)
  setAutoBid(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('participantId', ParseUUIDPipe) participantId: string,
    @Body() dto: SetAutoBidDto,
  ) {
    return this.auctionService.setAutoBid(
      req.user.organization_id,
      id,
      participantId,
      dto,
    );
  }

  @Get('me/:id')
  @Roles(...READ_ROLES)
  myParticipantRecord(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.auctionService.myParticipantRecord(
      req.user.organization_id,
      id,
      req.user.id ?? req.user.sub,
    );
  }

  // --------------------------------------------------------------- bidding

  @Post(':id/bids')
  @Roles(...READ_ROLES)
  placeBid(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PlaceBidDto,
  ) {
    const participant = req.user.auction_participant_id as string | undefined;
    const participantId =
      participant ??
      (req.body.participant_id as string | undefined) ??
      (req.headers['x-participant-id'] as string | undefined);
    if (!participantId) {
      // Fall back to the participant record linked to this user.
      return this.auctionService
        .myParticipantRecord(req.user.organization_id, id, req.user.id ?? req.user.sub)
        .then((rec) => {
          if (!rec) {
            throw new Error('No auction participant record for this user');
          }
          return this.auctionService.placeBid(
            req.user.organization_id,
            id,
            rec.id,
            dto,
            req.user.id ?? req.user.sub ?? null,
            this.auctionService.hashIp(req.ip),
          );
        });
    }
    return this.auctionService.placeBid(
      req.user.organization_id,
      id,
      participantId,
      dto,
      req.user.id ?? req.user.sub ?? null,
      this.auctionService.hashIp(req.ip),
    );
  }

  @Delete(':id/bids/:bidId')
  @Roles(...READ_ROLES)
  withdrawBid(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('bidId', ParseUUIDPipe) bidId: string,
  ) {
    return this.auctionService
      .myParticipantRecord(req.user.organization_id, id, req.user.id ?? req.user.sub)
      .then((rec) => {
        if (!rec) throw new Error('No auction participant record for this user');
        return this.auctionService.withdrawBid(
          req.user.organization_id,
          id,
          bidId,
          rec.id,
          req.user.id ?? req.user.sub ?? null,
        );
      });
  }

  @Get(':id/leaderboard')
  @Roles(...READ_ROLES)
  leaderboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('item_id') itemId?: string,
  ) {
    return this.auctionService.getLeaderboard(req.user.organization_id, id, itemId);
  }

  @Get(':id/events')
  @Roles(...READ_ROLES)
  events(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.auctionService.getEvents(req.user.organization_id, id);
  }
}
