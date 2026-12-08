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
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';

import { SkillsIntelligenceService } from './skills-intelligence.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

import {
  UpsertSkillInventoryDto,
  SkillInventoryQueryDto,
  CreateGigDto,
  UpdateGigDto,
  ApplyToGigDto,
  ReviewApplicationDto,
  SelectGigUserDto,
  GigQueryDto,
  CreateCareerPathDto,
  TalentSearchDto,
} from './dto/skills-intelligence.dto';

@ApiTags('Skills Intelligence & Talent Marketplace')
@ApiBearerAuth()
@Controller('api/v1/private/skills')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SkillsIntelligenceController {
  constructor(private readonly service: SkillsIntelligenceService) {}

  // ---------- Skill Inventory ----------
  @Post('inventory')
  @Roles('owner', 'admin', 'employee', 'manager', 'hr_manager')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Upsert a user\'s skill inventory' })
  async upsertSkillInventory(
    @CurrentUser() user: User,
    @Body() data: UpsertSkillInventoryDto,
  ) {
    return this.service.upsertSkillInventory(user.organization_id, user.id, data);
  }

  @Get('inventory/:userId')
  @Roles('owner', 'admin', 'employee', 'manager', 'hr_manager')
  @ApiOperation({ summary: 'Get a user\'s skill inventory' })
  async getSkillInventory(
    @CurrentUser() user: User,
    @Param('userId') userId: string,
  ) {
    return this.service.getSkillInventory(user.organization_id, userId);
  }

  @Get('inventory')
  @Roles('owner', 'admin', 'manager', 'hr_manager')
  @ApiOperation({ summary: 'List skill inventories' })
  async listSkillInventories(@CurrentUser() user: User, @Query() query: SkillInventoryQueryDto) {
    return this.service.listSkillInventories(user.organization_id, query);
  }

  @Get('talent/search')
  @Roles('owner', 'admin', 'manager', 'hr_manager', 'employee')
  @ApiOperation({ summary: 'Search talent by skill' })
  async searchTalent(@CurrentUser() user: User, @Query() query: TalentSearchDto) {
    return this.service.searchTalent(user.organization_id, user.id, query);
  }

  // ---------- Gigs ----------
  @Post('gigs')
  @Roles('owner', 'admin', 'manager', 'employee', 'hr_manager')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an internal gig' })
  async createGig(@CurrentUser() user: User, @Body() data: CreateGigDto) {
    return this.service.createGig(user.organization_id, user.id, data);
  }

  @Get('gigs')
  @Roles('owner', 'admin', 'manager', 'employee', 'hr_manager')
  @ApiOperation({ summary: 'List internal gigs' })
  async listGigs(@CurrentUser() user: User, @Query() query: GigQueryDto) {
    return this.service.listGigs(user.organization_id, query);
  }

  @Get('gigs/:id')
  @Roles('owner', 'admin', 'manager', 'employee', 'hr_manager')
  @ApiOperation({ summary: 'Get a gig by ID' })
  async getGig(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.getGig(user.organization_id, id);
  }

  @Put('gigs/:id')
  @Roles('owner', 'admin', 'manager', 'employee', 'hr_manager')
  @ApiOperation({ summary: 'Update a gig' })
  async updateGig(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: UpdateGigDto,
  ) {
    return this.service.updateGig(user.organization_id, id, user.id, data);
  }

  @Post('gigs/:id/close')
  @Roles('owner', 'admin', 'manager', 'employee', 'hr_manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Close a gig' })
  async closeGig(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.closeGig(user.organization_id, id, user.id);
  }

  @Post('gigs/:id/apply')
  @Roles('owner', 'admin', 'employee')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Apply to an internal gig' })
  async applyToGig(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: ApplyToGigDto,
  ) {
    return this.service.applyToGig(user.organization_id, id, user.id, data);
  }

  @Get('gigs/:id/applications')
  @Roles('owner', 'admin', 'manager', 'hr_manager')
  @ApiOperation({ summary: 'List applications for a gig' })
  async listApplications(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.listApplications(user.organization_id, id);
  }

  @Post('gigs/:gigId/applications/:applicationId/review')
  @Roles('owner', 'admin', 'manager', 'hr_manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Review a gig application' })
  async reviewApplication(
    @CurrentUser() user: User,
    @Param('gigId') gigId: string,
    @Param('applicationId') applicationId: string,
    @Body() data: ReviewApplicationDto,
  ) {
    return this.service.reviewApplication(user.organization_id, gigId, applicationId, user.id, data);
  }

  @Post('gigs/:gigId/select')
  @Roles('owner', 'admin', 'manager', 'hr_manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Select a user for a gig' })
  async selectGigUser(
    @CurrentUser() user: User,
    @Param('gigId') gigId: string,
    @Body() data: SelectGigUserDto,
  ) {
    return this.service.selectGigUser(user.organization_id, gigId, user.id, data);
  }

  @Get('gigs/my-applications')
  @Roles('owner', 'admin', 'employee')
  @ApiOperation({ summary: 'List my gig applications' })
  async getMyApplications(@CurrentUser() user: User) {
    return this.service.getMyApplications(user.organization_id, user.id);
  }

  // ---------- Career Paths ----------
  @Post('career-paths')
  @Roles('owner', 'admin', 'employee', 'manager', 'hr_manager')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create/update a career path' })
  async createCareerPath(@CurrentUser() user: User, @Body() data: CreateCareerPathDto) {
    return this.service.createCareerPath(user.organization_id, user.id, data);
  }

  @Get('career-paths/me')
  @Roles('owner', 'admin', 'employee', 'manager', 'hr_manager')
  @ApiOperation({ summary: 'Get my career path' })
  async getCareerPath(@CurrentUser() user: User) {
    return this.service.getCareerPath(user.organization_id, user.id);
  }

  @Get('dashboard')
  @Roles('owner', 'admin', 'manager', 'hr_manager')
  @ApiOperation({ summary: 'Get skills intelligence dashboard' })
  async getDashboard(@CurrentUser() user: User) {
    return this.service.getDashboard(user.organization_id);
  }
}
