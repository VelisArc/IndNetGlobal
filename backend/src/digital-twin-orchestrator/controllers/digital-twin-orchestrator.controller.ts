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
import { DigitalTwinOrchestratorService } from '../services/digital-twin-orchestrator.service';
import {
  CreateTwinDto,
  UpdateTwinDto,
  ListTwinsDto,
  TwinResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Digital Twin Orchestrator')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/digital-twin-orchestrator')
export class DigitalTwinOrchestratorController {
  constructor(private readonly service: DigitalTwinOrchestratorService) {}

  @Post('twins')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a digital twin' })
  @ApiResponse({ status: 201, type: TwinResponseDto })
  async createTwin(
    @Req() req: any,
    @Body() dto: CreateTwinDto,
  ): Promise<TwinResponseDto> {
    return this.service.createTwin(dto, req.orgId, req.user?.id);
  }

  @Get('twins')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List digital twins' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'twin_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listTwins(
    @Req() req: any,
    @Query() dto: ListTwinsDto,
  ): Promise<any> {
    return this.service.listTwins(dto, req.orgId);
  }

  @Get('twins/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a digital twin by id' })
  @ApiResponse({ status: 200, type: TwinResponseDto })
  async getTwin(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<TwinResponseDto> {
    return this.service.getTwin(id, req.orgId);
  }

  @Put('twins/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a digital twin' })
  @ApiResponse({ status: 200, type: TwinResponseDto })
  async updateTwin(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTwinDto,
  ): Promise<TwinResponseDto> {
    return this.service.updateTwin(id, dto, req.orgId);
  }

  @Delete('twins/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a digital twin' })
  async deleteTwin(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteTwin(id, req.orgId);
  }

  @Post('twins/:id/state')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Update digital twin real-time state' })
  @ApiResponse({ status: 200, type: TwinResponseDto })
  async updateTwinState(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<TwinResponseDto> {
    return this.service.updateTwinState(
      id,
      req.orgId,
      body.real_time_state,
      body.health_score,
      body.connection_status,
    );
  }

  @Post('twins/:id/simulate')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Run a digital twin simulation' })
  @ApiResponse({ status: 201 })
  async runSimulation(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.runSimulation(
      id,
      req.orgId,
      body.parameters,
      body.initial_state,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get digital twin statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
