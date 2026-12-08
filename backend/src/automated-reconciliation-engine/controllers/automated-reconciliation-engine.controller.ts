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
import { AutomatedReconciliationEngineService } from '../services/automated-reconciliation-engine.service';
import {
  CreateRunDto,
  UpdateRunDto,
  ListRunsDto,
  RunResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Automated Reconciliation Engine')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/automated-reconciliation-engine')
export class AutomatedReconciliationEngineController {
  constructor(private readonly service: AutomatedReconciliationEngineService) {}

  @Post('runs')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a reconciliation run' })
  @ApiResponse({ status: 201, type: RunResponseDto })
  async createRun(
    @Req() req: any,
    @Body() dto: CreateRunDto,
  ): Promise<RunResponseDto> {
    return this.service.createRun(dto, req.orgId, req.user?.id);
  }

  @Get('runs')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List reconciliation runs' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'reconciliation_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listRuns(
    @Req() req: any,
    @Query() dto: ListRunsDto,
  ): Promise<any> {
    return this.service.listRuns(dto, req.orgId);
  }

  @Get('runs/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a reconciliation run by id' })
  @ApiResponse({ status: 200, type: RunResponseDto })
  async getRun(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<RunResponseDto> {
    return this.service.getRun(id, req.orgId);
  }

  @Put('runs/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a reconciliation run' })
  @ApiResponse({ status: 200, type: RunResponseDto })
  async updateRun(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateRunDto,
  ): Promise<RunResponseDto> {
    return this.service.updateRun(id, dto, req.orgId);
  }

  @Delete('runs/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a reconciliation run' })
  async deleteRun(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteRun(id, req.orgId);
  }

  @Post('runs/:id/execute')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Execute a reconciliation run' })
  @ApiResponse({ status: 201 })
  async executeRun(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.runReconciliation(id, req.orgId, req.user?.id);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get reconciliation statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
