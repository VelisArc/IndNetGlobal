import {
  BadRequestException,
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
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery, ApiConsumes, ApiBody } from '@nestjs/swagger';

import { EventLogStatus } from '../entities/process-mining.entity';
import { ProcessMiningService } from '../services/process-mining.service';
import {
  CreateEventLogDto,
  UpdateEventLogDto,
  EventLogQueryDto,
  CreateProcessModelDto,
  UpdateProcessModelDto,
  CreateConformanceCheckDto,
  CreateSimulationDto,
  CreateProcessAnalyticsDto,
  ProcessQueryDto,
} from '../dto/process-mining.dto';

@ApiTags('Process Mining Advanced')
@ApiBearerAuth()
@Controller('process-mining')
export class ProcessMiningController {
  constructor(private readonly processMiningService: ProcessMiningService) {}

  // ==================== EVENT LOG ENDPOINTS ====================

  @Post('event-logs')
  @ApiOperation({ summary: 'Create a new event log' })
  @ApiResponse({ status: 201, description: 'Event log created successfully' })
  @ApiResponse({ status: 409, description: 'Event log with this name already exists' })
  async createEventLog(@Body() dto: CreateEventLogDto) {
    return this.processMiningService.createEventLog(dto);
  }

  @Get('event-logs')
  @ApiOperation({ summary: 'List event logs with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of event logs' })
  async listEventLogs(@Query() query: EventLogQueryDto) {
    return this.processMiningService.listEventLogs(query);
  }

  @Get('event-logs/:id')
  @ApiOperation({ summary: 'Get an event log by ID' })
  @ApiParam({ name: 'id', description: 'Event log ID' })
  @ApiResponse({ status: 200, description: 'Event log details with models, variants, and conformance checks' })
  @ApiResponse({ status: 404, description: 'Event log not found' })
  async getEventLog(@Param('id', ParseUUIDPipe) id: string) {
    return this.processMiningService.getEventLog(id);
  }

  @Post('event-logs/:id/upload')
  @ApiOperation({ summary: 'Upload and process an event log file' })
  @ApiParam({ name: 'id', description: 'Event log ID' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Event log processed successfully' })
  @ApiResponse({ status: 400, description: 'Invalid file format or processing failed' })
  @UseInterceptors(FileInterceptor('file'))
  async uploadEventLog(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.processMiningService.processEventLog(id, file.buffer, file.originalname);
  }

  @Put('event-logs/:id')
  @ApiOperation({ summary: 'Update an event log' })
  @ApiParam({ name: 'id', description: 'Event log ID' })
  @ApiResponse({ status: 200, description: 'Event log updated successfully' })
  @ApiResponse({ status: 404, description: 'Event log not found' })
  async updateEventLog(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEventLogDto
  ) {
    return this.processMiningService.updateEventLog(id, dto);
  }

  @Delete('event-logs/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an event log (soft delete by default)' })
  @ApiParam({ name: 'id', description: 'Event log ID' })
  @ApiQuery({ name: 'hardDelete', required: false, type: Boolean })
  @ApiResponse({ status: 204, description: 'Event log deleted successfully' })
  @ApiResponse({ status: 404, description: 'Event log not found' })
  async deleteEventLog(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('hardDelete', new DefaultValuePipe(false), ParseIntPipe) hardDelete: boolean
  ) {
    return this.processMiningService.updateEventLog(id, { status: EventLogStatus.ARCHIVED });
  }

  // ==================== PROCESS MODEL ENDPOINTS ====================

  @Post('event-logs/:eventLogId/models')
  @ApiOperation({ summary: 'Discover a new process model from event log' })
  @ApiParam({ name: 'eventLogId', description: 'Event log ID' })
  @ApiResponse({ status: 201, description: 'Process model discovery started' })
  @ApiResponse({ status: 409, description: 'Model with this name already exists' })
  async discoverProcessModel(
    @Param('eventLogId', ParseUUIDPipe) eventLogId: string,
    @Body() dto: CreateProcessModelDto
  ) {
    return this.processMiningService.discoverProcessModel({ ...dto, eventLogId });
  }

  @Get('event-logs/:eventLogId/models')
  @ApiOperation({ summary: 'List process models for an event log' })
  @ApiParam({ name: 'eventLogId', description: 'Event log ID' })
  @ApiQuery({ name: 'type', required: false, enum: ['petri_net', 'bpmn', 'heuristics_net', 'fuzzy', 'inductive', 'alpha'] })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'discovered', 'validated', 'deployed', 'archived'] })
  @ApiResponse({ status: 200, description: 'List of process models' })
  async listProcessModels(
    @Param('eventLogId', ParseUUIDPipe) eventLogId: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    return this.processMiningService.listProcessModels(eventLogId, { type: type as any, status: status as any });
  }

  @Get('models/:id')
  @ApiOperation({ summary: 'Get a process model by ID' })
  @ApiParam({ name: 'id', description: 'Process model ID' })
  @ApiResponse({ status: 200, description: 'Process model details with quality metrics' })
  @ApiResponse({ status: 404, description: 'Process model not found' })
  async getProcessModel(@Param('id', ParseUUIDPipe) id: string) {
    return this.processMiningService.getProcessModel(id);
  }

  @Put('models/:id')
  @ApiOperation({ summary: 'Update a process model' })
  @ApiParam({ name: 'id', description: 'Process model ID' })
  @ApiResponse({ status: 200, description: 'Process model updated successfully' })
  @ApiResponse({ status: 404, description: 'Process model not found' })
  async updateProcessModel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProcessModelDto
  ) {
    return this.processMiningService.updateProcessModel(id, dto);
  }

  // ==================== CONFORMANCE CHECKING ENDPOINTS ====================

  @Post('conformance-checks')
  @ApiOperation({ summary: 'Run a conformance check between event log and process model' })
  @ApiResponse({ status: 201, description: 'Conformance check started' })
  async runConformanceCheck(@Body() dto: CreateConformanceCheckDto) {
    return this.processMiningService.runConformanceCheck(dto);
  }

  @Get('event-logs/:eventLogId/conformance-checks')
  @ApiOperation({ summary: 'List conformance checks for an event log' })
  @ApiParam({ name: 'eventLogId', description: 'Event log ID' })
  @ApiResponse({ status: 200, description: 'List of conformance checks' })
  async listConformanceChecks(@Param('eventLogId', ParseUUIDPipe) eventLogId: string) {
    const eventLog = await this.processMiningService.getEventLog(eventLogId);
    return eventLog.conformanceChecks;
  }

  // ==================== SIMULATION ENDPOINTS ====================

  @Post('models/:modelId/simulations')
  @ApiOperation({ summary: 'Run a process simulation' })
  @ApiParam({ name: 'modelId', description: 'Process model ID' })
  @ApiResponse({ status: 201, description: 'Simulation started' })
  async runSimulation(
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() dto: CreateSimulationDto
  ) {
    return this.processMiningService.runSimulation({ ...dto, processModelId: modelId });
  }

  @Get('models/:modelId/simulations')
  @ApiOperation({ summary: 'List simulations for a process model' })
  @ApiParam({ name: 'modelId', description: 'Process model ID' })
  @ApiResponse({ status: 200, description: 'List of simulations' })
  async listSimulations(@Param('modelId', ParseUUIDPipe) modelId: string) {
    const model = await this.processMiningService.getProcessModel(modelId);
    return model.simulations;
  }

  @Get('simulations/:id')
  @ApiOperation({ summary: 'Get simulation results' })
  @ApiParam({ name: 'id', description: 'Simulation ID' })
  @ApiResponse({ status: 200, description: 'Simulation results with KPIs and bottlenecks' })
  async getSimulation(@Param('id', ParseUUIDPipe) id: string) {
    // Would need a repository method - for now return from model
    const model = await this.processMiningService.getProcessModel('');
    return model.simulations.find(s => s.id === id);
  }

  // ==================== PROCESS ANALYTICS ENDPOINTS ====================

  @Post('event-logs/:eventLogId/analytics')
  @ApiOperation({ summary: 'Run process analytics' })
  @ApiParam({ name: 'eventLogId', description: 'Event log ID' })
  @ApiResponse({ status: 201, description: 'Analytics started' })
  async runProcessAnalytics(
    @Param('eventLogId', ParseUUIDPipe) eventLogId: string,
    @Body() dto: CreateProcessAnalyticsDto
  ) {
    return this.processMiningService.runProcessAnalytics({ ...dto, eventLogId });
  }

  @Get('event-logs/:eventLogId/analytics')
  @ApiOperation({ summary: 'List analytics for an event log' })
  @ApiParam({ name: 'eventLogId', description: 'Event log ID' })
  @ApiResponse({ status: 200, description: 'List of analytics' })
  async listAnalytics(@Param('eventLogId', ParseUUIDPipe) eventLogId: string) {
    // Would need a repository method
    return [];
  }

  // ==================== QUERY ENDPOINTS ====================

  @Post('event-logs/:eventLogId/query')
  @ApiOperation({ summary: 'Query event log data' })
  @ApiParam({ name: 'eventLogId', description: 'Event log ID' })
  @ApiResponse({ status: 200, description: 'Query results' })
  async queryEventLog(
    @Param('eventLogId', ParseUUIDPipe) eventLogId: string,
    @Body() dto: ProcessQueryDto
  ) {
    return this.processMiningService.queryEventLog(eventLogId, dto);
  }

  @Get('event-logs/:eventLogId/variants')
  @ApiOperation({ summary: 'Get process variants' })
  @ApiParam({ name: 'eventLogId', description: 'Event log ID' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Process variants with frequencies' })
  async getVariants(
    @Param('eventLogId', ParseUUIDPipe) eventLogId: string,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
  ) {
    return this.processMiningService.queryEventLog(eventLogId, { limit, offset });
  }
}