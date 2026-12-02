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
import { GroupBuyingService } from './group-buying.service';
import { CreatePoolDto, JoinPoolDto, UpdatePoolDto } from './dto/group-buying.dto';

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

@Controller('api/v1/private/group-buying')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class GroupBuyingController {
  constructor(private readonly groupBuyingService: GroupBuyingService) {}

  // ------------------------------------------------------------- lifecycle

  @Post('pools')
  @Roles(...WRITE_ROLES)
  createPool(@Req() req: any, @Body() dto: CreatePoolDto) {
    return this.groupBuyingService.createPool(
      req.user.organization_id,
      req.user.id ?? req.user.sub ?? null,
      dto,
    );
  }

  @Get('pools')
  @Roles(...READ_ROLES)
  listPools(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('scope') scope?: 'mine' | 'marketplace',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.groupBuyingService.listPools(req.user.organization_id, {
      status,
      scope,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('pools/marketplace')
  @Roles(...READ_ROLES)
  marketplace(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.groupBuyingService.listPools(req.user.organization_id, {
      scope: 'marketplace',
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('pools/mine/joined')
  @Roles(...READ_ROLES)
  myPools(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.groupBuyingService.myPools(req.user.organization_id, {
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('pools/:id')
  @Roles(...READ_ROLES)
  getPool(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.groupBuyingService.getPool(req.user.organization_id, id);
  }

  @Put('pools/:id')
  @Roles(...WRITE_ROLES)
  updatePool(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePoolDto,
  ) {
    return this.groupBuyingService.updatePool(req.user.organization_id, id, dto);
  }

  @Post('pools/:id/publish')
  @Roles(...WRITE_ROLES)
  publish(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.groupBuyingService.publishPool(req.user.organization_id, id);
  }

  @Post('pools/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.groupBuyingService.cancelPool(
      req.user.organization_id,
      id,
      body?.reason,
    );
  }

  @Post('pools/:id/lock')
  @Roles(...WRITE_ROLES)
  lock(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.groupBuyingService.lockPool(req.user.organization_id, id);
  }

  @Post('pools/:id/fulfill')
  @Roles(...WRITE_ROLES)
  fulfill(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.groupBuyingService.fulfillPool(req.user.organization_id, id);
  }

  // ---------------------------------------------------------- participation

  @Post('pools/:id/join')
  @Roles(...READ_ROLES)
  join(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: JoinPoolDto,
  ) {
    return this.groupBuyingService.joinPool(
      req.user.organization_id,
      id,
      req.user.id ?? req.user.sub ?? null,
      dto,
      req.user.organization_name,
    );
  }

  @Put('pools/:id/commitment')
  @Roles(...READ_ROLES)
  updateCommitment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: JoinPoolDto,
  ) {
    return this.groupBuyingService.updateCommitment(
      req.user.organization_id,
      id,
      dto,
    );
  }

  @Delete('pools/:id/commitment')
  @Roles(...READ_ROLES)
  leave(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.groupBuyingService.leavePool(req.user.organization_id, id);
  }

  @Get('pools/:id/participants')
  @Roles(...READ_ROLES)
  listParticipants(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.groupBuyingService.listParticipants(id);
  }

  @Get('pools/:id/me')
  @Roles(...READ_ROLES)
  myParticipation(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.groupBuyingService.myParticipation(req.user.organization_id, id);
  }
}
