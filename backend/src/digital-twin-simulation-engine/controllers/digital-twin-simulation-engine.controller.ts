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
import { DigitalTwinSimulationEngineService } from '../services/digital-twin-simulation-engine.service';
import {
  CreateEngineDto,
  UpdateEngineDto,
  ListEnginesDto,
  EngineResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Digital Twin Simulation Engine')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/digital-twin-simulation-engine')
export class DigitalTwinSimulationEngineController {
  constructor(private readonly service: DigitalTwinSimulationEngineService) {}

  @Post('engines')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a simulation engine' })
  @ApiResponse({ status: 201, type: EngineResponseDto })
  async createEngine(
    @Req() req: any,
    @Body() dto: CreateEngineDto,
  ): Promise<EngineResponseDto> {
    return this.service.createEngine(dto, req.orgId, req.user?.id);
  }

  @Get('engines')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List simulation engines' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'engine_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listEngines(
    @Req() req: any,
    @Query() dto: ListEnginesDto,
  ): Promise<any> {
    return this.service.listEngines(dto, req.orgId);
  }

  @Get('engines/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a simulation engine by id' })
  @ApiResponse({ status: 200, type: EngineResponseDto })
  async getEngine(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<EngineResponseDto> {
    return this.service.getEngine(id, req.orgId);
  }

  @Put('engines/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a simulation engine' })
  @ApiResponse({ status: 200, type: EngineResponseDto })
  async updateEngine(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateEngineDto,
  ): Promise<EngineResponseDto> {
    return this.service.updateEngine(id, dto, req.orgId);
  }

  @Delete('engines/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a simulation engine' })
  async deleteEngine(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteEngine(id, req.orgId);
  }

  @Post('engines/:id/run')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Run a simulation on an engine' })
  @ApiResponse({ status: 201 })
  async runSimulation(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.runSimulation(id, req.orgId, req.user?.id, body?.input_data);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get simulation engine statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
