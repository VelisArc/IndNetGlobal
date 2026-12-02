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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { FeatureTargetingService } from './feature-targeting.service';
import {
  CreateFeatureFlagDto,
  UpdateFeatureFlagDto,
  CreateTargetingRuleDto,
  CreateAudienceSegmentDto,
  EvaluateFlagDto,
} from './dto';

@ApiTags('feature-targeting')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/feature-targeting')
export class FeatureTargetingController {
  constructor(private readonly flags: FeatureTargetingService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Feature flag dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.flags.getDashboard(user.organization_id);
  }

  @Get('flags')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List feature flags' })
  listFlags(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.flags.listFlags(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('flags')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a feature flag' })
  createFlag(@CurrentUser() user: any, @Body() dto: CreateFeatureFlagDto) {
    return this.flags.createFlag(user.sub, user.organization_id, dto);
  }

  @Get('flags/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a feature flag with its rules' })
  getFlag(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.flags.getFlag(user.organization_id, id);
  }

  @Put('flags/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a feature flag' })
  updateFlag(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFeatureFlagDto,
  ) {
    return this.flags.updateFlag(user.sub, user.organization_id, id, dto);
  }

  @Delete('flags/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a feature flag' })
  deleteFlag(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.flags.deleteFlag(user.sub, user.organization_id, id);
  }

  @Post('flags/:id/rules')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Add a targeting rule to a flag' })
  createRule(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTargetingRuleDto,
  ) {
    return this.flags.createRule(user.sub, user.organization_id, id, dto);
  }

  @Get('flags/:id/rules')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List targeting rules for a flag' })
  listRules(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.flags.listRules(user.organization_id, id);
  }

  @Post('segments')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create an audience segment' })
  createSegment(@CurrentUser() user: any, @Body() dto: CreateAudienceSegmentDto) {
    return this.flags.createSegment(user.sub, user.organization_id, dto);
  }

  @Get('segments')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List audience segments' })
  listSegments(@CurrentUser() user: any) {
    return this.flags.listSegments(user.organization_id);
  }

  @Post('evaluate')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Evaluate a feature flag for a user/context' })
  evaluate(@CurrentUser() user: any, @Body() dto: EvaluateFlagDto) {
    return this.flags.evaluateFlag(user.organization_id, dto);
  }

  @Get('flags/:id/distribution')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Rollout distribution for a flag' })
  distribution(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.flags.rolloutDistribution(user.organization_id, id);
  }

  @Get('evaluations')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List flag evaluations' })
  listEvaluations(
    @CurrentUser() user: any,
    @Query('flagId') flagId?: string,
  ) {
    return this.flags.listEvaluations(user.organization_id, flagId);
  }
}
