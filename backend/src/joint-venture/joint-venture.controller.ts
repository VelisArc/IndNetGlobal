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
import { JointVentureService } from './joint-venture.service';
import {
  ContributionDto,
  CreateJointVentureDto,
  DistributionDto,
  PartnersDto,
} from './dto';

@ApiTags('joint-venture')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/joint-ventures')
export class JointVentureController {
  constructor(private readonly service: JointVentureService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Joint venture portfolio dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.service.getDashboard(user.organization_id);
  }

  @Get('ventures')
  @Roles('admin', 'owner', 'member', 'viewer')
  listVentures(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.listVentures(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('ventures')
  @Roles('admin', 'owner', 'member')
  createVenture(@CurrentUser() user: any, @Body() dto: CreateJointVentureDto) {
    return this.service.createVenture(user.sub, user.organization_id, dto);
  }

  @Get('ventures/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getVenture(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getVenture(user.organization_id, id);
  }

  @Post('ventures/:id/partners')
  @Roles('admin', 'owner', 'member')
  setPartners(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PartnersDto,
  ) {
    return this.service.setPartners(user.sub, user.organization_id, id, dto.partners);
  }

  @Post('ventures/:id/contributions')
  @Roles('admin', 'owner', 'member')
  recordContribution(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ContributionDto,
  ) {
    return this.service.recordContribution(user.sub, user.organization_id, id, dto);
  }

  @Post('ventures/:id/earnings')
  @Roles('admin', 'owner', 'member')
  recordEarnings(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.recordEarnings(user.sub, user.organization_id, id, body);
  }

  @Post('ventures/:id/distributions')
  @Roles('admin', 'owner', 'member')
  declareDistribution(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DistributionDto,
  ) {
    return this.service.declareDistribution(user.sub, user.organization_id, id, dto);
  }

  @Post('distributions/:id/pay')
  @Roles('admin', 'owner', 'member')
  payDistribution(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.payDistribution(user.sub, user.organization_id, id);
  }

  @Post('ventures/:id/equity-method')
  @Roles('admin', 'owner', 'member', 'viewer')
  equityMethod(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.equityMethod(user.sub, user.organization_id, id, body);
  }

  @Post('ventures/:id/allocation')
  @Roles('admin', 'owner', 'member', 'viewer')
  previewAllocation(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.previewAllocation(user.organization_id, id, body);
  }

  @Post('ventures/:id/status')
  @Roles('admin', 'owner')
  setStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status: string,
  ) {
    return this.service.setStatus(user.sub, user.organization_id, id, status);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('ventureId') ventureId?: string) {
    return this.service.listEvents(user.organization_id, ventureId);
  }
}