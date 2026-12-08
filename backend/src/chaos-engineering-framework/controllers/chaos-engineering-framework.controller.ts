import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ChaosEngineeringFrameworkService } from '../services/chaos-engineering-framework.service';
import {
  CreateExperimentDto,
  UpdateExperimentDto,
  ListExperimentsDto,
  ExperimentResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Chaos Engineering Framework')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/chaos-engineering-framework')
export class ChaosEngineeringFrameworkController {
  constructor(private readonly service: ChaosEngineeringFrameworkService) {}

  @Post('experiments')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a chaos experiment' })
  @ApiResponse({ status: 201, type: ExperimentResponseDto })
  async createExperiment(
    @Req() req: any,
    @Body() dto: CreateExperimentDto,
  ): Promise<ExperimentResponseDto> {
    return this.service.createExperiment(dto, req.orgId, req.user?.id);
  }

  @Get('experiments')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List chaos experiments' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'experiment_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listExperiments(
    @Req() req: any,
    @Query() dto: ListExperimentsDto,
  ): Promise<any> {
    return this.service.listExperiments(dto, req.orgId);
  }

  @Get('experiments/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a chaos experiment by id' })
  @ApiResponse({ status: 200, type: ExperimentResponseDto })
  async getExperiment(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ExperimentResponseDto> {
    return this.service.getExperiment(id, req.orgId);
  }

  @Put('experiments/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a chaos experiment' })
  @ApiResponse({ status: 200, type: ExperimentResponseDto })
  async updateExperiment(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateExperimentDto,
  ): Promise<ExperimentResponseDto> {
    return this.service.updateExperiment(id, dto, req.orgId);
  }

  @Delete('experiments/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a chaos experiment' })
  async deleteExperiment(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteExperiment(id, req.orgId);
  }

  @Post('experiments/:id/run')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Run a chaos experiment' })
  @ApiResponse({ status: 201 })
  async runExperiment(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.runExperiment(id, req.orgId, req.user?.id);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get chaos engineering statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
