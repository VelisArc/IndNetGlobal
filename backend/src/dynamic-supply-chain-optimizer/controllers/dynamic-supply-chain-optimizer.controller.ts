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
import { DynamicSupplyChainOptimizerService } from '../services/dynamic-supply-chain-optimizer.service';
import {
  CreateOptimizationDto,
  UpdateOptimizationDto,
  ListOptimizationsDto,
  OptimizationResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Dynamic Supply Chain Optimizer')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/dynamic-supply-chain-optimizer')
export class DynamicSupplyChainOptimizerController {
  constructor(private readonly service: DynamicSupplyChainOptimizerService) {}

  @Post('optimizations')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a supply chain optimization' })
  @ApiResponse({ status: 201, type: OptimizationResponseDto })
  async createOptimization(
    @Req() req: any,
    @Body() dto: CreateOptimizationDto,
  ): Promise<OptimizationResponseDto> {
    return this.service.createOptimization(dto, req.orgId, req.user?.id);
  }

  @Get('optimizations')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List supply chain optimizations' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'optimization_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listOptimizations(
    @Req() req: any,
    @Query() dto: ListOptimizationsDto,
  ): Promise<any> {
    return this.service.listOptimizations(dto, req.orgId);
  }

  @Get('optimizations/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a supply chain optimization by id' })
  @ApiResponse({ status: 200, type: OptimizationResponseDto })
  async getOptimization(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<OptimizationResponseDto> {
    return this.service.getOptimization(id, req.orgId);
  }

  @Put('optimizations/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a supply chain optimization' })
  @ApiResponse({ status: 200, type: OptimizationResponseDto })
  async updateOptimization(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateOptimizationDto,
  ): Promise<OptimizationResponseDto> {
    return this.service.updateOptimization(id, dto, req.orgId);
  }

  @Delete('optimizations/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a supply chain optimization' })
  async deleteOptimization(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteOptimization(id, req.orgId);
  }

  @Post('optimizations/:id/run')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Run a supply chain optimization' })
  @ApiResponse({ status: 201 })
  async runOptimization(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.runOptimization(id, req.orgId, req.user?.id);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get optimization statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
