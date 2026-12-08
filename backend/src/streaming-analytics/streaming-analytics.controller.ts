import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StreamingAnalyticsService } from './services/streaming-analytics.service';
import { CreateStreamProcessorDto } from './dto/create-processor.dto';
import { ProcessorStatus, EventStoreStatus } from './entities';

@ApiTags('streaming-analytics')
@Controller('api/v1/streaming')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class StreamingAnalyticsController {
  constructor(private readonly service: StreamingAnalyticsService) {}

  // Stream Processor Management
  @Post('processors')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a stream processor' })
  async createProcessor(
    @Request() req,
    @Body() data: CreateStreamProcessorDto,
  ) {
    return this.service.createProcessor(req.user.organizationId, data);
  }

  @Get('processors')
  @ApiOperation({ summary: 'List stream processors' })
  async getProcessors(
    @Request() req,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.getProcessors(req.user.organizationId, {
      status: status as ProcessorStatus,
      type,
      page: parseInt(page),
      limit: parseInt(limit),
    });
  }

  @Get('processors/:id')
  @ApiOperation({ summary: 'Get stream processor by ID' })
  async getProcessor(@Request() req, @Param('id') id: string) {
    return this.service.getProcessor(req.user.organizationId, id);
  }

  @Put('processors/:id')
  @ApiOperation({ summary: 'Update stream processor' })
  async updateProcessor(
    @Request() req,
    @Param('id') id: string,
    @Body() data: Partial<{ status: ProcessorStatus; name: string; description: string }>,
  ) {
    return this.service.updateProcessor(req.user.organizationId, id, data);
  }

  @Delete('processors/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete stream processor' })
  async deleteProcessor(@Request() req, @Param('id') id: string) {
    return this.service.deleteProcessor(req.user.organizationId, id);
  }

  @Post('processors/:id/start')
  @ApiOperation({ summary: 'Start stream processor' })
  async startProcessor(@Request() req, @Param('id') id: string) {
    return this.service.startProcessor(req.user.organizationId, id);
  }

  @Post('processors/:id/stop')
  @ApiOperation({ summary: 'Stop stream processor' })
  async stopProcessor(@Request() req, @Param('id') id: string) {
    return this.service.stopProcessor(req.user.organizationId, id);
  }

  @Get('processors/:id/metrics')
  @ApiOperation({ summary: 'Get processor metrics' })
  async getMetrics(
    @Request() req,
    @Param('id') id: string,
    @Query('hours') hours?: string,
  ) {
    return this.service.getProcessorMetrics(req.user.organizationId, id, {
      hours: hours ? parseInt(hours) : undefined,
    });
  }

  // Event Store Management
  @Post('event-stores')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an event store' })
  async createEventStore(
    @Request() req,
    @Body() data: {
      name: string;
      description?: string;
      stream_name: string;
      partitions?: number;
      retention_hours?: number;
      schema?: any;
    },
  ) {
    return this.service.createEventStore(req.user.organizationId, data);
  }

  @Get('event-stores')
  @ApiOperation({ summary: 'List event stores' })
  async getEventStores(
    @Request() req,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.getEventStores(req.user.organizationId, {
      status: status as EventStoreStatus,
      page: parseInt(page),
      limit: parseInt(limit),
    });
  }

  @Get('event-stores/:id')
  @ApiOperation({ summary: 'Get event store by ID' })
  async getEventStore(@Request() req, @Param('id') id: string) {
    return this.service.getEventStore(req.user.organizationId, id);
  }

  @Get('event-stores/:id/query')
  @ApiOperation({ summary: 'Query events from store' })
  async queryEvents(
    @Request() req,
    @Param('id') id: string,
    @Query('fromOffset') fromOffset = '0',
    @Query('toOffset') toOffset?: string,
    @Query('startTime') startTime?: string,
    @Query('endTime') endTime?: string,
    @Query('partition') partition?: string,
    @Query('limit') limit = '100',
  ) {
    return this.service.queryEvents(req.user.organizationId, id, {
      fromOffset: parseInt(fromOffset),
      toOffset: toOffset ? parseInt(toOffset) : undefined,
      startTime: startTime ? new Date(startTime) : undefined,
      endTime: endTime ? new Date(endTime) : undefined,
      partition: partition ? parseInt(partition) : undefined,
      limit: parseInt(limit),
    });
  }

  @Get('event-stores/:id/metrics')
  @ApiOperation({ summary: 'Get event store metrics' })
  async getStoreMetrics(
    @Request() req,
    @Param('id') id: string,
    @Query('hours') hours?: string,
  ) {
    return this.service.getStoreMetrics(req.user.organizationId, id, {
      hours: hours ? parseInt(hours) : undefined,
    });
  }

  @Get('ingestion-stats')
  @ApiOperation({ summary: 'Get global ingestion statistics' })
  async getIngestionStats(
    @Request() req,
    @Query('hours') hours = '24',
  ) {
    return this.service.getIngestionStats(req.user.organizationId, parseInt(hours));
  }

  @Post('replay/:storeId')
  @ApiOperation({ summary: 'Replay events from an event store' })
  async replayEvents(
    @Request() req,
    @Param('storeId') storeId: string,
    @Body() data: { fromOffset: number; toOffset?: number; targetProcessorId?: string },
  ) {
    return this.service.replayEvents(
      req.user.organizationId,
      storeId,
      data.fromOffset,
      data.toOffset,
      data.targetProcessorId,
    );
  }

  @Post('event-stores/:id/export')
  @ApiOperation({ summary: 'Export events from store' })
  async exportStream(
    @Request() req,
    @Param('id') id: string,
    @Body() data: { format?: 'json' | 'avro' | 'parquet'; fromOffset: number; toOffset: number },
  ) {
    return this.service.exportStream(id, data);
  }
}