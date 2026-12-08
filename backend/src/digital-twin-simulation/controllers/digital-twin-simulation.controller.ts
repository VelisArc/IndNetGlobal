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
import { DigitalTwinSimulationService } from '../services/digital-twin-simulation.service';
import {
  CreateScenarioDto,
  UpdateScenarioDto,
  ListScenariosDto,
  ScenarioResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Digital Twin Simulation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/digital-twin-simulation')
export class DigitalTwinSimulationController {
  constructor(private readonly service: DigitalTwinSimulationService) {}

  @Post('scenarios')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a simulation scenario' })
  @ApiResponse({ status: 201, type: ScenarioResponseDto })
  async createScenario(
    @Req() req: any,
    @Body() dto: CreateScenarioDto,
  ): Promise<ScenarioResponseDto> {
    return this.service.createScenario(dto, req.orgId, req.user?.id);
  }

  @Get('scenarios')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List simulation scenarios' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'simulation_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listScenarios(
    @Req() req: any,
    @Query() dto: ListScenariosDto,
  ): Promise<any> {
    return this.service.listScenarios(dto, req.orgId);
  }

  @Get('scenarios/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a simulation scenario by id' })
  @ApiResponse({ status: 200, type: ScenarioResponseDto })
  async getScenario(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ScenarioResponseDto> {
    return this.service.getScenario(id, req.orgId);
  }

  @Put('scenarios/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a simulation scenario' })
  @ApiResponse({ status: 200, type: ScenarioResponseDto })
  async updateScenario(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateScenarioDto,
  ): Promise<ScenarioResponseDto> {
    return this.service.updateScenario(id, dto, req.orgId);
  }

  @Delete('scenarios/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a simulation scenario' })
  async deleteScenario(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteScenario(id, req.orgId);
  }

  @Post('scenarios/:id/run')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Run a simulation scenario' })
  @ApiResponse({ status: 201 })
  async runScenario(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.runScenario(id, req.orgId, req.user?.id, body?.input_values);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get simulation statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
