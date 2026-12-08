import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';

import { NatureBiodiversityRiskService } from './nature-biodiversity-risk.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

import {
  CreateNbrAssessmentDto,
  UpdateNbrAssessmentDto,
  AddBiodiversityMetricDto,
  RiskRegisterDto,
  NbrAssessmentQueryDto,
} from './dto/nbr.dto';

@ApiTags('Nature & Biodiversity Risk (TNFD LEAP)')
@ApiBearerAuth()
@Controller('api/v1/private/nature-biodiversity')
@UseGuards(JwtAuthGuard, RolesGuard)
export class NatureBiodiversityRiskController {
  constructor(private readonly service: NatureBiodiversityRiskService) {}

  @Post('assessments')
  @Roles('owner', 'admin', 'esg_manager', 'sustainability_manager', 'risk_manager')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a nature & biodiversity assessment' })
  async createAssessment(
    @CurrentUser() user: User,
    @Body() data: CreateNbrAssessmentDto,
  ) {
    return this.service.createAssessment(user.organization_id, user.id, data);
  }

  @Get('assessments')
  @Roles('owner', 'admin', 'esg_manager', 'sustainability_manager', 'risk_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'List nature & biodiversity assessments' })
  async listAssessments(@CurrentUser() user: User, @Query() query: NbrAssessmentQueryDto) {
    return this.service.listAssessments(user.organization_id, query);
  }

  @Get('assessments/:id')
  @Roles('owner', 'admin', 'esg_manager', 'sustainability_manager', 'risk_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get an assessment by ID' })
  async getAssessment(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.getAssessment(user.organization_id, id);
  }

  @Put('assessments/:id')
  @Roles('owner', 'admin', 'esg_manager', 'sustainability_manager', 'risk_manager')
  @ApiOperation({ summary: 'Update an assessment' })
  async updateAssessment(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: UpdateNbrAssessmentDto,
  ) {
    return this.service.updateAssessment(user.organization_id, id, user.id, data);
  }

  @Post('assessments/:id/complete')
  @Roles('owner', 'admin', 'esg_manager', 'sustainability_manager', 'risk_manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete an assessment' })
  async completeAssessment(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.service.completeAssessment(user.organization_id, id, user.id);
  }

  @Post('assessments/:id/metrics')
  @Roles('owner', 'admin', 'esg_manager', 'sustainability_manager', 'risk_manager')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add a biodiversity metric to an assessment' })
  async addMetric(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: AddBiodiversityMetricDto,
  ) {
    return this.service.addBiodiversityMetric(user.organization_id, id, user.id, data);
  }

  @Get('assessments/:id/metrics')
  @Roles('owner', 'admin', 'esg_manager', 'sustainability_manager', 'risk_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'List biodiversity metrics for an assessment' })
  async listMetrics(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.listMetrics(user.organization_id, id);
  }

  @Post('risk-register')
  @Roles('owner', 'admin', 'esg_manager', 'sustainability_manager', 'risk_manager')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a nature risk register entry' })
  async createRiskRegisterEntry(
    @CurrentUser() user: User,
    @Body() data: RiskRegisterDto,
  ) {
    return this.service.createRiskRegisterEntry(user.organization_id, user.id, data);
  }

  @Get('risk-register')
  @Roles('owner', 'admin', 'esg_manager', 'sustainability_manager', 'risk_manager', 'analyst')
  @ApiOperation({ summary: 'List nature risk register entries' })
  async listRiskRegister(
    @CurrentUser() user: User,
    @Query('risk_level') riskLevel?: string,
    @Query('status') status?: string,
  ) {
    return this.service.listRiskRegister(user.organization_id, riskLevel, status);
  }

  @Get('summary')
  @Roles('owner', 'admin', 'esg_manager', 'sustainability_manager', 'risk_manager', 'analyst')
  @ApiOperation({ summary: 'Get nature & biodiversity risk summary' })
  async getSummary(@CurrentUser() user: User) {
    return this.service.getSummary(user.organization_id);
  }
}
