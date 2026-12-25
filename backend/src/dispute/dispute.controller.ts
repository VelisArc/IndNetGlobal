import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import {
  PLATFORM_OPERATIONS_ROLES,
  PLATFORM_READ_ROLES,
} from '../admin/platform-team.constants';
import { DisputeService } from './dispute.service';
import {
  AdminDisputeUpdateDto,
  AcceptResolutionDto,
  CreateDisputeDto,
  DisputeMessageDto,
  ProposeResolutionDto,
  SettlementSubmissionDto, SettlementReviewDto, PlatformSettlementReviewDto,
} from './dto';

const WORKSPACE_DISPUTE_ROLES = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DisputeController {
  constructor(private readonly disputes: DisputeService) {}

  @Post('private/disputes')
  @Roles(...WORKSPACE_DISPUTE_ROLES)
  create(@Req() req: any, @Body() body: CreateDisputeDto) {
    return this.disputes.create(req.user, body);
  }

  @Get('private/disputes')
  @Roles(...WORKSPACE_DISPUTE_ROLES)
  list(@Req() req: any, @Query() query: any) {
    return this.disputes.list(req.user, query);
  }

  @Get('private/disputes/:id')
  @Roles(...WORKSPACE_DISPUTE_ROLES)
  getOne(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.disputes.getOne(req.user, id);
  }

  @Post('private/disputes/:id/messages')
  @Roles(...WORKSPACE_DISPUTE_ROLES)
  addMessage(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DisputeMessageDto,
  ) {
    return this.disputes.addMessage(req.user, id, body.message);
  }

  @Post('private/disputes/:id/propose')
  @Roles(...WORKSPACE_DISPUTE_ROLES)
  propose(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ProposeResolutionDto,
  ) {
    return this.disputes.proposeResolution(req.user, id, body);
  }

  @Post('private/disputes/:id/accept')
  @Roles(...WORKSPACE_DISPUTE_ROLES)
  accept(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: AcceptResolutionDto) {
    return this.disputes.acceptResolution(req.user, id, body?.proposal_id);
  }

  @Post('private/disputes/:id/escalate')
  @Roles(...WORKSPACE_DISPUTE_ROLES)
  escalate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.disputes.escalate(req.user, id);
  }

  @Post('private/disputes/:id/settlement/submit')
  @Roles(...WORKSPACE_DISPUTE_ROLES)
  submitSettlement(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: SettlementSubmissionDto) {
    return this.disputes.submitSettlement(req.user, id, body);
  }

  @Post('private/disputes/:id/settlement/review')
  @Roles(...WORKSPACE_DISPUTE_ROLES)
  reviewSettlement(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: SettlementReviewDto) {
    return this.disputes.reviewSettlement(req.user, id, body);
  }

  @Get('private/admin/disputes')
  @Roles(...PLATFORM_READ_ROLES)
  adminList(@Query() query: any) {
    return this.disputes.adminList(query);
  }

  @Get('private/admin/disputes/:id')
  @Roles(...PLATFORM_READ_ROLES)
  adminGet(@Param('id', ParseUUIDPipe) id: string) {
    return this.disputes.adminGet(id);
  }

  @Patch('private/admin/disputes/:id')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  adminUpdate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AdminDisputeUpdateDto,
  ) {
    return this.disputes.adminUpdate(req.user, id, body);
  }

  @Post('private/admin/disputes/:id/settlement/review')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  platformReviewSettlement(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: PlatformSettlementReviewDto) {
    return this.disputes.platformReviewSettlement(req.user, id, body);
  }
}
