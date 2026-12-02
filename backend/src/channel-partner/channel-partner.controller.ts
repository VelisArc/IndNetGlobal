import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CurrentUser, CurrentOrg } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { ChannelPartnerService } from './channel-partner.service';
import {
  ChannelPartner,
  PartnerProgram,
  DealRegistration,
  PartnerCommission,
} from './entities/channel-partner.entity';
import {
  CreateChannelPartnerDto,
  UpdateChannelPartnerDto,
  ListChannelPartnersQuery,
  CreatePartnerProgramDto,
  CreateDealRegistrationDto,
  UpdateDealRegistrationDto,
  CreatePartnerCommissionDto,
  ApproveCommissionDto,
  PayCommissionDto,
} from './dto';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';

@ApiTags('Channel Partner Management')
@ApiBearerAuth()
@Controller('api/v1/private/channel-partner')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ChannelPartnerController {
  constructor(private readonly service: ChannelPartnerService) {}

  // ==================== PARTNERS ====================

  @Post('partners')
  @Roles('admin', 'procurement_manager', 'channel_manager')
  @ApiOperation({ summary: 'Register a channel partner' })
  @ApiResponse({ status: 201, type: ChannelPartner })
  async createPartner(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body() data: CreateChannelPartnerDto,
  ): Promise<ChannelPartner> {
    return this.service.createPartner(org.id, user.id, data);
  }

  @Get('partners')
  @Roles('admin', 'procurement_manager', 'channel_manager', 'viewer')
  @ApiOperation({ summary: 'List channel partners' })
  @ApiResponse({ status: 200, type: [ChannelPartner] })
  async listPartners(
    @CurrentOrg() org: Organization,
    @Query() query: ListChannelPartnersQuery,
  ): Promise<ChannelPartner[]> {
    return this.service.listPartners(org.id, query);
  }

  @Get('partners/:id')
  @Roles('admin', 'procurement_manager', 'channel_manager', 'viewer')
  @ApiOperation({ summary: 'Get channel partner' })
  @ApiResponse({ status: 200, type: ChannelPartner })
  async getPartner(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
  ): Promise<ChannelPartner> {
    return this.service.getPartner(id, org.id);
  }

  @Put('partners/:id')
  @Roles('admin', 'channel_manager')
  @ApiOperation({ summary: 'Update channel partner' })
  @ApiResponse({ status: 200, type: ChannelPartner })
  async updatePartner(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: UpdateChannelPartnerDto,
  ): Promise<ChannelPartner> {
    return this.service.updatePartner(id, org.id, user.id, data);
  }

  @Delete('partners/:id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete channel partner' })
  async deletePartner(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
  ): Promise<void> {
    await this.service.deletePartner(id, org.id);
  }

  @Get('partners/stats')
  @Roles('admin', 'procurement_manager', 'channel_manager', 'viewer')
  @ApiOperation({ summary: 'Get partner statistics' })
  @ApiResponse({ status: 200 })
  async getPartnerStats(@CurrentOrg() org: Organization) {
    return this.service.getPartnerStats(org.id);
  }

  // ==================== PARTNER PROGRAMS ====================

  @Post('programs')
  @Roles('admin', 'channel_manager')
  @ApiOperation({ summary: 'Create partner program' })
  @ApiResponse({ status: 201, type: PartnerProgram })
  async createProgram(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body() data: CreatePartnerProgramDto,
  ): Promise<PartnerProgram> {
    return this.service.createProgram(org.id, user.id, data);
  }

  @Get('programs')
  @Roles('admin', 'channel_manager', 'viewer')
  @ApiOperation({ summary: 'List partner programs' })
  @ApiResponse({ status: 200, type: [PartnerProgram] })
  async listPrograms(@CurrentOrg() org: Organization): Promise<PartnerProgram[]> {
    return this.service.listPrograms(org.id);
  }

  // ==================== DEAL REGISTRATIONS ====================

  @Post('deals')
  @Roles('admin', 'procurement_manager', 'channel_manager', 'sales')
  @ApiOperation({ summary: 'Register a deal' })
  @ApiResponse({ status: 201, type: DealRegistration })
  async registerDeal(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body() data: CreateDealRegistrationDto,
  ): Promise<DealRegistration> {
    return this.service.registerDeal(org.id, user.id, data);
  }

  @Get('deals')
  @Roles('admin', 'procurement_manager', 'channel_manager', 'sales', 'viewer')
  @ApiOperation({ summary: 'List deal registrations' })
  @ApiResponse({ status: 200, type: [DealRegistration] })
  async listDeals(@CurrentOrg() org: Organization): Promise<DealRegistration[]> {
    return this.service.listDeals(org.id);
  }

  @Get('deals/:id')
  @Roles('admin', 'procurement_manager', 'channel_manager', 'sales', 'viewer')
  @ApiOperation({ summary: 'Get deal registration' })
  @ApiResponse({ status: 200, type: DealRegistration })
  async getDeal(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
  ): Promise<DealRegistration> {
    return this.service.getDeal(id, org.id);
  }

  @Put('deals/:id')
  @Roles('admin', 'channel_manager')
  @ApiOperation({ summary: 'Update deal registration' })
  @ApiResponse({ status: 200, type: DealRegistration })
  async updateDeal(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: UpdateDealRegistrationDto,
  ): Promise<DealRegistration> {
    return this.service.updateDeal(id, org.id, user.id, data);
  }

  @Get('deals/stats')
  @Roles('admin', 'procurement_manager', 'channel_manager', 'sales', 'viewer')
  @ApiOperation({ summary: 'Get deal statistics' })
  @ApiResponse({ status: 200 })
  async getDealStats(@CurrentOrg() org: Organization) {
    return this.service.getDealStats(org.id);
  }

  // ==================== PARTNER COMMISSIONS ====================

  @Post('commissions')
  @Roles('admin', 'channel_manager', 'accountant')
  @ApiOperation({ summary: 'Create partner commission' })
  @ApiResponse({ status: 201, type: PartnerCommission })
  async createCommission(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body() data: CreatePartnerCommissionDto,
  ): Promise<PartnerCommission> {
    return this.service.createCommission(org.id, user.id, data);
  }

  @Get('commissions')
  @Roles('admin', 'channel_manager', 'accountant', 'viewer')
  @ApiOperation({ summary: 'List partner commissions' })
  @ApiResponse({ status: 200, type: [PartnerCommission] })
  async listCommissions(
    @CurrentOrg() org: Organization,
  ): Promise<PartnerCommission[]> {
    return this.service.listCommissions(org.id);
  }

  @Patch('commissions/:id/approve')
  @Roles('admin', 'accountant')
  @ApiOperation({ summary: 'Approve partner commission' })
  @ApiResponse({ status: 200, type: PartnerCommission })
  async approveCommission(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: ApproveCommissionDto,
  ): Promise<PartnerCommission> {
    return this.service.approveCommission(id, org.id, user.id, data);
  }

  @Patch('commissions/:id/pay')
  @Roles('admin', 'accountant')
  @ApiOperation({ summary: 'Pay partner commission' })
  @ApiResponse({ status: 200, type: PartnerCommission })
  async payCommission(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: PayCommissionDto,
  ): Promise<PartnerCommission> {
    return this.service.payCommission(id, org.id, user.id, data);
  }
}
