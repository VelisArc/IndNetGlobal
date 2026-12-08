import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../auth/dto/login.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import {
  CreateSLODto,
  ListSLODto,
  RecordSloMeasurementDto,
  SLOResponseDto,
  UpdateSLODto,
} from '../dto';
import { SloReliabilityPlatformService } from '../services/slo-reliability-platform.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@ApiTags('SLO Reliability Platform')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/slo-reliability-platform')
export class SloReliabilityPlatformController {
  constructor(private readonly service: SloReliabilityPlatformService) {}

  @Post('slos')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an SLO' })
  @ApiResponse({ status: 201, type: SLOResponseDto })
  async createSLO(
    @Req() req: any,
    @Body() dto: CreateSLODto,
  ): Promise<SLOResponseDto> {
    return this.service.createSLO(dto, req.user.organization_id, req.user?.id);
  }

  @Get('slos')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List SLOs' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'slo_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listSLOS(@Req() req: any, @Query() dto: ListSLODto): Promise<any> {
    return this.service.listSLOS(dto, req.user.organization_id);
  }

  @Get('slos/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get an SLO by id' })
  @ApiResponse({ status: 200, type: SLOResponseDto })
  async getSLO(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<SLOResponseDto> {
    return this.service.getSLO(id, req.user.organization_id);
  }

  @Put('slos/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update an SLO' })
  @ApiResponse({ status: 200, type: SLOResponseDto })
  async updateSLO(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSLODto,
  ): Promise<SLOResponseDto> {
    return this.service.updateSLO(id, dto, req.user.organization_id);
  }

  @Delete('slos/:id')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an SLO' })
  async deleteSLO(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteSLO(id, req.user.organization_id);
  }

  @Get('slos/:id/measurements')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List measurements for an SLO' })
  async listMeasurements(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listMeasurements(
      id,
      req.user.organization_id,
      limit ? Number(limit) : 50,
    );
  }

  @Post('slos/:id/measurements')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Record an SLO measurement' })
  @ApiResponse({ status: 201 })
  async recordMeasurement(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RecordSloMeasurementDto,
  ): Promise<any> {
    return this.service.recordMeasurement(
      id,
      req.user.organization_id,
      dto.measured_value,
      dto.measured_at ? new Date(dto.measured_at) : new Date(),
      dto.metadata,
    );
  }

  @Post('evaluate-budgets')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Evaluate error budgets for all active SLOs' })
  async evaluateBudgets(@Req() req: any) {
    return this.service.evaluateErrorBudgets(req.user.organization_id);
  }

  @Get('stats')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get SLO reliability statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.user.organization_id);
  }
}
