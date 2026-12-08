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
import { CollaborativeIntelligenceEngineService } from '../services/collaborative-intelligence-engine.service';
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

@ApiTags('Collaborative Intelligence Engine')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/collaborative-intelligence-engine')
export class CollaborativeIntelligenceEngineController {
  constructor(private readonly service: CollaborativeIntelligenceEngineService) {}

  @Post('sessions')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a collaboration session' })
  @ApiResponse({ status: 201, type: SessionResponseDto })
  async createSession(
    @Req() req: any,
    @Body() dto: CreateSessionDto,
  ): Promise<SessionResponseDto> {
    return this.service.createSession(dto, req.orgId, req.user?.id);
  }

  @Get('sessions')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List collaboration sessions' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'session_type', required: false })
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
  @ApiOperation({ summary: 'Get a collaboration session by id' })
  @ApiResponse({ status: 200, type: SessionResponseDto })
  async getSession(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<SessionResponseDto> {
    return this.service.getSession(id, req.orgId);
  }

  @Put('sessions/:id')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Update a collaboration session' })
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
  @ApiOperation({ summary: 'Delete a collaboration session' })
  async deleteSession(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteSession(id, req.orgId);
  }

  @Post('sessions/:id/contributions')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add a contribution to a session' })
  @ApiResponse({ status: 201 })
  async addContribution(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.addContribution(
      id,
      req.orgId,
      req.user?.id,
      body.contribution_type,
      body.content,
      body.metadata,
      body.tags,
    );
  }

  @Post('contributions/:id/vote')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Vote on a contribution' })
  @ApiResponse({ status: 200 })
  async voteContribution(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.voteContribution(id, req.orgId, req.user?.id, body.is_upvote);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get collaboration statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
