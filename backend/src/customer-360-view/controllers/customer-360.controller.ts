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
import { Customer360Service } from '../services/customer-360.service';
import {
  CreateCustomer360ProfileDto,
  UpdateCustomer360ProfileDto,
  Customer360ProfileResponseDto,
  ListCustomer360ProfilesDto,
  CreateCustomerInteractionDto,
  CustomerInteractionResponseDto,
  CustomerHealthScoreResponseDto,
  CalculateHealthScoreDto,
  CustomerSegmentDto,
  CreateCustomerSegmentDto,
  Customer360StatsDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import {
  Customer360Profile,
  CustomerInteraction,
  CustomerHealthScore,
  CustomerSegment,
  CustomerStatus,
  CustomerTier,
  HealthStatus,
} from '../entities';

@ApiTags('Customer 360 View')
@ApiBearerAuth()
@Controller('api/v1/private/customer-360')
@UseGuards(AuthGuard, PermissionsGuard)
export class Customer360Controller {
  constructor(
    private readonly customerService: Customer360Service,
  ) {}

  @Post('profiles')
  @RequirePermissions('customer_360:write')
  @ApiOperation({ summary: 'Create a customer 360 profile' })
  @ApiResponse({ status: 201, description: 'Profile created', type: Customer360Profile })
  async createProfile(
    @CurrentUser() user: User,
    @Body() createDto: CreateCustomer360ProfileDto,
  ): Promise<Customer360Profile> {
    return this.customerService.createProfile(
      user.organization_id,
      createDto,
      user.id,
    );
  }

  @Get('profiles')
  @RequirePermissions('customer_360:read')
  @ApiOperation({ summary: 'List customer 360 profiles' })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(CustomerStatus) })
  @ApiQuery({ name: 'tier', required: false, enum: Object.values(CustomerTier) })
  @ApiQuery({ name: 'healthStatus', required: false, enum: Object.values(HealthStatus) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listProfiles(
    @CurrentUser() user: User,
    @Query() filters: ListCustomer360ProfilesDto,
  ): Promise<{ data: Customer360Profile[]; total: number }> {
    return this.customerService.findProfiles(user.organization_id, filters);
  }

  @Get('profiles/:profileId')
  @RequirePermissions('customer_360:read')
  @ApiOperation({ summary: 'Get a customer profile by ID' })
  @ApiResponse({ status: 200, description: 'Profile found', type: Customer360Profile })
  @ApiParam({ name: 'profileId', description: 'Profile UUID' })
  async getProfile(
    @CurrentUser() user: User,
    @Param('profileId', ParseUUIDPipe) profileId: string,
  ): Promise<Customer360Profile> {
    return this.customerService.findProfileById(user.organization_id, profileId);
  }

  @Patch('profiles/:profileId')
  @RequirePermissions('customer_360:write')
  @ApiOperation({ summary: 'Update a customer profile' })
  @ApiResponse({ status: 200, description: 'Profile updated', type: Customer360Profile })
  @ApiParam({ name: 'profileId', description: 'Profile UUID' })
  async updateProfile(
    @CurrentUser() user: User,
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() updateDto: UpdateCustomer360ProfileDto,
  ): Promise<Customer360Profile> {
    return this.customerService.updateProfile(
      user.organization_id,
      profileId,
      updateDto,
      user.id,
    );
  }

  @Delete('profiles/:profileId')
  @RequirePermissions('customer_360:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a customer profile' })
  @ApiParam({ name: 'profileId', description: 'Profile UUID' })
  async deleteProfile(
    @CurrentUser() user: User,
    @Param('profileId', ParseUUIDPipe) profileId: string,
  ): Promise<void> {
    return this.customerService.deleteProfile(user.organization_id, profileId);
  }

  @Post('profiles/customerId/:customerId/interactions')
  @RequirePermissions('customer_360:write')
  @ApiOperation({ summary: 'Create a customer interaction' })
  @ApiResponse({ status: 201, description: 'Interaction created', type: CustomerInteraction })
  @ApiParam({ name: 'customerId', description: 'Customer ID' })
  async createInteraction(
    @CurrentUser() user: User,
    @Param('customerId') customerId: string,
    @Body() createDto: CreateCustomerInteractionDto,
  ): Promise<CustomerInteraction> {
    return this.customerService.createInteraction(
      user.organization_id,
      customerId,
      createDto,
    );
  }

  @Get('profiles/customerId/:customerId/interactions')
  @RequirePermissions('customer_360:read')
  @ApiOperation({ summary: 'List customer interactions' })
  @ApiParam({ name: 'customerId', description: 'Customer ID' })
  async listInteractions(
    @CurrentUser() user: User,
    @Param('customerId') customerId: string,
  ): Promise<CustomerInteraction[]> {
    return this.customerService.findInteractions(user.organization_id, customerId);
  }

  @Post('health-score/calculate')
  @RequirePermissions('customer_360:write')
  @ApiOperation({ summary: 'Calculate customer health score' })
  @ApiResponse({ status: 200, description: 'Health score calculated', type: CustomerHealthScore })
  async calculateHealthScore(
    @CurrentUser() user: User,
    @Body() calculateDto: CalculateHealthScoreDto,
  ): Promise<CustomerHealthScore> {
    return this.customerService.calculateHealthScore(
      user.organization_id,
      calculateDto,
    );
  }

  @Get('profiles/customerId/:customerId/health-scores')
  @RequirePermissions('customer_360:read')
  @ApiOperation({ summary: 'List customer health scores' })
  @ApiParam({ name: 'customerId', description: 'Customer ID' })
  async listHealthScores(
    @CurrentUser() user: User,
    @Param('customerId') customerId: string,
  ): Promise<CustomerHealthScore[]> {
    return this.customerService.findHealthScores(user.organization_id, customerId);
  }

  @Post('segments')
  @RequirePermissions('customer_360:write')
  @ApiOperation({ summary: 'Create a customer segment' })
  @ApiResponse({ status: 201, description: 'Segment created', type: CustomerSegment })
  async createSegment(
    @CurrentUser() user: User,
    @Body() createDto: CreateCustomerSegmentDto,
  ): Promise<CustomerSegment> {
    return this.customerService.createSegment(
      user.organization_id,
      createDto,
      user.id,
    );
  }

  @Get('segments')
  @RequirePermissions('customer_360:read')
  @ApiOperation({ summary: 'List customer segments' })
  async listSegments(
    @CurrentUser() user: User,
  ): Promise<CustomerSegment[]> {
    return this.customerService.findSegments(user.organization_id);
  }

  @Get('stats')
  @RequirePermissions('customer_360:read')
  @ApiOperation({ summary: 'Get customer 360 statistics' })
  @ApiResponse({ status: 200, description: 'Customer stats', type: Customer360StatsDto })
  async getStats(
    @CurrentUser() user: User,
  ): Promise<Customer360StatsDto> {
    return this.customerService.getStats(user.organization_id);
  }
}
