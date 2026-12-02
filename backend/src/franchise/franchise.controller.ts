import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { FranchiseService } from './franchise.service';
import {
  AssessRoyaltyDto,
  CreateFranchiseeDto,
  CreateRegionDto,
  RecordComplianceDto,
  UpdateFranchiseeDto,
} from './dto';

@ApiTags('franchise')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/franchise')
export class FranchiseController {
  constructor(private readonly franchise: FranchiseService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Franchise network and royalty dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.franchise.getDashboard(user.organization_id);
  }

  @Get('regions')
  @Roles('admin', 'owner', 'member', 'viewer')
  listRegions(@CurrentUser() user: any) {
    return this.franchise.listRegions(user.organization_id);
  }

  @Post('regions')
  @Roles('admin', 'owner')
  createRegion(@CurrentUser() user: any, @Body() dto: CreateRegionDto) {
    return this.franchise.createRegion(user.sub, user.organization_id, dto);
  }

  @Get('franchisees')
  @Roles('admin', 'owner', 'member', 'viewer')
  listFranchisees(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.franchise.listFranchisees(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('franchisees')
  @Roles('admin', 'owner', 'member')
  createFranchisee(@CurrentUser() user: any, @Body() dto: CreateFranchiseeDto) {
    return this.franchise.createFranchisee(user.sub, user.organization_id, dto);
  }

  @Get('franchisees/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getFranchisee(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.franchise.getFranchisee(user.organization_id, id);
  }

  @Post('franchisees/:id')
  @Roles('admin', 'owner', 'member')
  updateFranchisee(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFranchiseeDto,
  ) {
    return this.franchise.updateFranchisee(user.sub, user.organization_id, id, dto);
  }

  @Get('franchisees/:id/territory')
  @Roles('admin', 'owner', 'member', 'viewer')
  territoryScore(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.franchise.territoryScore(user.organization_id, id);
  }

  @Get('royalties')
  @Roles('admin', 'owner', 'member', 'viewer')
  listRoyalties(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.franchise.listRoyalties(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('royalties')
  @Roles('admin', 'owner', 'member')
  assessRoyalty(@CurrentUser() user: any, @Body() dto: AssessRoyaltyDto) {
    return this.franchise.assessRoyalty(user.sub, user.organization_id, dto);
  }

  @Post('royalties/:id/pay')
  @Roles('admin', 'owner', 'member')
  markRoyaltyPaid(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.franchise.markRoyaltyPaid(user.sub, user.organization_id, id);
  }

  @Post('compliance')
  @Roles('admin', 'owner', 'member')
  recordCompliance(@CurrentUser() user: any, @Body() dto: RecordComplianceDto) {
    return this.franchise.recordCompliance(user.sub, user.organization_id, dto);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('franchiseeId') franchiseeId?: string) {
    return this.franchise.listEvents(user.organization_id, franchiseeId);
  }
}