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
import { QuantumOptimizationService } from './quantum-optimization.service';
import { CreateOptimizationJobDto, OptimizationResultDto } from './dto/create-optimization.dto';
import { OptimizationStatus, QuantumOptimizationType } from './entities/quantum-optimization-job.entity';

@ApiTags('quantum-optimization')
@Controller('api/v1/quantum-optimization')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class QuantumOptimizationController {
  constructor(private readonly service: QuantumOptimizationService) {}

  @Post('jobs')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new quantum optimization job' })
  @ApiResponse({ status: 201, description: 'Optimization job created' })
  async createJob(
    @Request() req,
    @Body() data: CreateOptimizationJobDto,
  ) {
    return this.service.createJob(req.user.organizationId, req.user.id, data);
  }

  @Get('jobs')
  @ApiOperation({ summary: 'List optimization jobs' })
  @ApiResponse({ status: 200, description: 'Jobs retrieved' })
  async getJobs(
    @Request() req,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page') page: string | number = 1,
    @Query('limit') limit: string | number = 20,
  ) {
    return this.service.getJobs(req.user.organizationId, {
      status: status as any,
      type: type as any,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @Get('jobs/:id')
  @ApiOperation({ summary: 'Get optimization job by ID' })
  @ApiResponse({ status: 200, description: 'Job details' })
  async getJob(@Request() req, @Param('id') id: string) {
    return this.service.getJob(req.user.organizationId, id);
  }

  @Put('jobs/:id')
  @ApiOperation({ summary: 'Update optimization job' })
  @ApiResponse({ status: 200, description: 'Job updated' })
  async updateJob(
    @Request() req,
    @Param('id') id: string,
    @Body() data: Partial<{ status: OptimizationStatus }>,
  ) {
    return this.service.updateJob(req.user.organizationId, id, data);
  }

  @Delete('jobs/:id')
  @ApiOperation({ summary: 'Delete optimization job' })
  @ApiResponse({ status: 204, description: 'Job deleted' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteJob(@Request() req, @Param('id') id: string) {
    return this.service.deleteJob(req.user.organizationId, id);
  }

  @Get('jobs/:id/results')
  @ApiOperation({ summary: 'Get optimization results' })
  @ApiResponse({ status: 200, description: 'Results retrieved' })
  async getResults(
    @Request() req,
    @Param('id') id: string,
  ): Promise<OptimizationResultDto> {
    return this.service.getResults(req.user.organizationId, id);
  }

  @Post('compare')
  @ApiOperation({ summary: 'Compare multiple solutions' })
  @ApiResponse({ status: 200, description: 'Comparison results' })
  async compareSolutions(
    @Request() req,
    @Body() jobIds: { job_ids: string[] },
  ) {
    return this.service.compareSolutions(req.user.organizationId, jobIds.job_ids);
  }

  @Get('recommendations/:type')
  @ApiOperation({ summary: 'Get recommended parameters for problem type' })
  @ApiResponse({ status: 200, description: 'Recommendations retrieved' })
  async getRecommendations(
    @Request() req,
    @Param('type') type: string,
  ) {
    return this.service.predictOptimalParameters(
      req.user.organizationId,
      type as QuantumOptimizationType,
    );
  }
}