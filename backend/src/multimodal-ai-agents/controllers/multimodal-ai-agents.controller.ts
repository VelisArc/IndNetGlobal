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
import { MultimodalAiAgentsService } from '../services/multimodal-ai-agents.service';
import {
  CreateSessionDto,
  UpdateSessionDto,
  ListSessionsDto,
  SessionResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Multimodal AI Agents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/multimodal-ai-agents')
export class MultimodalAiAgentsController {
  constructor(private readonly service: MultimodalAiAgentsService) {}

  @Post('sessions')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a multimodal AI agent session' })
  @ApiResponse({ status: 201, type: SessionResponseDto })
  async createSession(
    @Req() req: any,
    @Body() dto: CreateSessionDto,
  ): Promise<SessionResponseDto> {
    return this.service.createSession(dto, req.orgId, req.user?.id);
  }

  @Get('sessions')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List multimodal AI agent sessions' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'agent_modality', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listSessions(
    @Req() req: any,
    @Query() dto: ListSessionsDto,
  ): Promise<any> {
    return this.service.listSessions(dto, req.orgId);
  }

  @Get('sessions/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an AI agent session by id' })
  @ApiResponse({ status: 200, type: SessionResponseDto })
  async getSession(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<SessionResponseDto> {
    return this.service.getSession(id, req.orgId);
  }

  @Put('sessions/:id')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Update an AI agent session' })
  @ApiResponse({ status: 200, type: SessionResponseDto })
  async updateSession(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSessionDto,
  ): Promise<SessionResponseDto> {
    return this.service.updateSession(id, dto, req.orgId);
  }

  @Delete('sessions/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an AI agent session' })
  async deleteSession(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteSession(id, req.orgId);
  }

  @Post('sessions/:id/messages')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Send a message to an AI agent session' })
  @ApiResponse({ status: 201 })
  async sendMessage(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.sendMessage(
      id,
      req.orgId,
      req.user?.id,
      body.message_type,
      body.content,
      body.attachments,
      body.modality_data,
      body.tool_calls,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get AI agent statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
