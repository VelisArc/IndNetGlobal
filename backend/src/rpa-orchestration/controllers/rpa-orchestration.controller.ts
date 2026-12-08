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
import { RpaOrchestrationService } from '../services/rpa-orchestration.service';
import {
  CreateBotDto,
  UpdateBotDto,
  ListBotsDto,
  BotResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('RPA Orchestration')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/rpa-orchestration')
export class RpaOrchestrationController {
  constructor(private readonly service: RpaOrchestrationService) {}

  @Post('bots')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an RPA bot' })
  @ApiResponse({ status: 201, type: BotResponseDto })
  async createBot(
    @Req() req: any,
    @Body() dto: CreateBotDto,
  ): Promise<BotResponseDto> {
    return this.service.createBot(dto, req.orgId, req.user?.id);
  }

  @Get('bots')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List RPA bots' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'bot_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listBots(
    @Req() req: any,
    @Query() dto: ListBotsDto,
  ): Promise<any> {
    return this.service.listBots(dto, req.orgId);
  }

  @Get('bots/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an RPA bot by id' })
  @ApiResponse({ status: 200, type: BotResponseDto })
  async getBot(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<BotResponseDto> {
    return this.service.getBot(id, req.orgId);
  }

  @Put('bots/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update an RPA bot' })
  @ApiResponse({ status: 200, type: BotResponseDto })
  async updateBot(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateBotDto,
  ): Promise<BotResponseDto> {
    return this.service.updateBot(id, dto, req.orgId);
  }

  @Delete('bots/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an RPA bot' })
  async deleteBot(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteBot(id, req.orgId);
  }

  @Post('bots/:id/execute')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Execute an RPA bot' })
  @ApiResponse({ status: 201 })
  async executeBot(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.executeBot(id, req.orgId, req.user?.id, body?.input_data);
  }

  @Post('bots/:id/schedule')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Schedule an RPA bot' })
  @ApiResponse({ status: 200 })
  async scheduleBot(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.scheduleBot(id, req.orgId, body.next_run ? new Date(body.next_run) : new Date());
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get RPA orchestration statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
