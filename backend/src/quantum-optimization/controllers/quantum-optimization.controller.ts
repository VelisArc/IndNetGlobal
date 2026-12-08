import {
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
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';

import { QuantumOptimizationService } from '../services/quantum-optimization.service';
import {
  CreateOptimizationJobDto,
  UpdateOptimizationJobDto,
  OptimizationJobQueryDto,
  CreateBackendDto,
  UpdateBackendDto,
  CreateCircuitDto,
  CreateTemplateDto,
  RunOptimizationDto,
  BenchmarkRequestDto,
} from '../dto/quantum-optimization.dto';

@ApiTags('Quantum Optimization')
@Controller('quantum-optimization')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class QuantumOptimizationController {
  constructor(private readonly optimizationService: QuantumOptimizationService) {}

  // ==================== JOB MANAGEMENT ====================

  @Post('jobs')
  @Roles('admin', 'manager', 'developer', 'researcher')
  @ApiOperation({ summary: 'Create a new quantum optimization job' })
  @ApiResponse({ status: 201, description: 'Job created successfully' })
  async createJob(
    @Body() createJobDto: CreateOptimizationJobDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.optimizationService.createJob(createJobDto, organizationId, user.id);
  }

  @Get('jobs')
  @Roles('admin', 'manager', 'developer', 'researcher', 'viewer')
  @ApiOperation({ summary: 'List quantum optimization jobs with filters' })
  @ApiResponse({ status: 200, description: 'Jobs retrieved successfully' })
  async getJobs(
    @Query() query: OptimizationJobQueryDto,
    @OrganizationContext() organizationId: string,
  ) {
    return this.optimizationService.getJobs(query, organizationId);
  }

  @Get('jobs/:id')
  @Roles('admin', 'manager', 'developer', 'researcher', 'viewer')
  @ApiOperation({ summary: 'Get job by ID with all relations' })
  @ApiResponse({ status: 200, description: 'Job retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Job not found' })
  async getJob(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.optimizationService.getJobWithRelations(id, organizationId);
  }

  @Put('jobs/:id')
  @Roles('admin', 'manager', 'developer', 'researcher')
  @ApiOperation({ summary: 'Update job' })
  @ApiResponse({ status: 200, description: 'Job updated successfully' })
  async updateJob(
    @Param('id') id: string,
    @Body() updateJobDto: UpdateOptimizationJobDto,
    @OrganizationContext() organizationId: string,
  ) {
    return this.optimizationService.updateJob(id, updateJobDto, organizationId);
  }

  @Delete('jobs/:id')
  @Roles('admin', 'manager', 'developer', 'researcher')
  @ApiOperation({ summary: 'Delete job' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteJob(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.optimizationService.deleteJob(id, organizationId);
  }

  @Post('jobs/:id/run')
  @Roles('admin', 'manager', 'developer', 'researcher')
  @ApiOperation({ summary: 'Run quantum optimization job' })
  async runJob(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.optimizationService.runJob(id, organizationId, user.id);
  }

  // ==================== BACKEND MANAGEMENT ====================

  @Post('backends')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Create quantum backend' })
  async createBackend(
    @Body() createBackendDto: CreateBackendDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.optimizationService.createBackend(createBackendDto, organizationId, user.id);
  }

  @Get('backends')
  @Roles('admin', 'manager', 'developer', 'researcher', 'viewer')
  @ApiOperation({ summary: 'Get quantum backends' })
  @ApiQuery({ name: 'type', required: false, enum: ['simulator', 'ibm_quantum', 'google_cirq', 'rigetti', 'ionq', 'dwaves', 'aws_braket', 'azure_quantum', 'custom'] })
  async getBackends(
    @Query('type') type?: string,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.optimizationService.getBackends(organizationId, type as any);
  }

  @Put('backends/:id')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Update quantum backend' })
  async updateBackend(
    @Param('id') id: string,
    @Body() updateBackendDto: UpdateBackendDto,
    @OrganizationContext() organizationId: string,
  ) {
    return this.optimizationService.updateBackend(id, updateBackendDto, organizationId);
  }

  // ==================== TEMPLATES ====================

  @Post('templates')
  @Roles('admin', 'manager', 'developer', 'researcher')
  @ApiOperation({ summary: 'Create optimization template' })
  async createTemplate(
    @Body() createTemplateDto: CreateTemplateDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.optimizationService.createTemplate(createTemplateDto, organizationId, user.id);
  }

  @Get('templates')
  @Roles('admin', 'manager', 'developer', 'researcher', 'viewer')
  @ApiOperation({ summary: 'Get optimization templates' })
  @ApiQuery({ name: 'problemType', required: false, enum: ['vrp', 'tsp', 'knapsack', 'portfolio', 'scheduling', 'resource_allocation', 'supply_chain', 'network_flow', 'quadratic_assignment', 'max_cut', 'graph_coloring', 'custom'] })
  @ApiQuery({ name: 'isPublic', required: false, type: Boolean })
  async getTemplates(
    @Query('problemType') problemType?: string,
    @Query('isPublic') isPublic?: boolean,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.optimizationService.getTemplates(organizationId, problemType as any, isPublic);
  }

  @Post('templates/:templateId/run')
  @Roles('admin', 'manager', 'developer', 'researcher')
  @ApiOperation({ summary: 'Run optimization from template' })
  async runFromTemplate(
    @Param('templateId') templateId: string,
    @Body() runDto: RunOptimizationDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.optimizationService.runFromTemplate(templateId, runDto, organizationId, user.id);
  }

  // ==================== BENCHMARKING ====================

  @Post('benchmark')
  @Roles('admin', 'manager', 'developer', 'researcher')
  @ApiOperation({ summary: 'Run quantum vs classical benchmark' })
  async runBenchmark(
    @Body() benchmarkDto: BenchmarkRequestDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.optimizationService.runBenchmark(benchmarkDto, organizationId, user.id);
  }
}