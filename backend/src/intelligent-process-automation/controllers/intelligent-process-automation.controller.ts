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
import { IntelligentProcessAutomationService } from '../services/intelligent-process-automation.service';
import {
  CreateProcessDto,
  UpdateProcessDto,
  ListProcessesDto,
  ProcessResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Intelligent Process Automation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/intelligent-process-automation')
export class IntelligentProcessAutomationController {
  constructor(private readonly service: IntelligentProcessAutomationService) {}

  @Post('processes')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an automation process' })
  @ApiResponse({ status: 201, type: ProcessResponseDto })
  async createProcess(
    @Req() req: any,
    @Body() dto: CreateProcessDto,
  ): Promise<ProcessResponseDto> {
    return this.service.createProcess(dto, req.orgId, req.user?.id);
  }

  @Get('processes')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List automation processes' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'process_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listProcesses(
    @Req() req: any,
    @Query() dto: ListProcessesDto,
  ): Promise<any> {
    return this.service.listProcesses(dto, req.orgId);
  }

  @Get('processes/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an automation process by id' })
  @ApiResponse({ status: 200, type: ProcessResponseDto })
  async getProcess(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ProcessResponseDto> {
    return this.service.getProcess(id, req.orgId);
  }

  @Put('processes/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update an automation process' })
  @ApiResponse({ status: 200, type: ProcessResponseDto })
  async updateProcess(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateProcessDto,
  ): Promise<ProcessResponseDto> {
    return this.service.updateProcess(id, dto, req.orgId);
  }

  @Delete('processes/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an automation process' })
  async deleteProcess(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteProcess(id, req.orgId);
  }

  @Post('processes/:id/execute')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Execute an automation process' })
  @ApiResponse({ status: 201 })
  async executeProcess(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.executeProcess(id, req.orgId, req.user?.id, body?.input_data);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get process automation statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
