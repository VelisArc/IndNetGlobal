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
import { CollaborativePlanningEngineService } from '../services/collaborative-planning-engine.service';
import {
  CreateScenarioDto,
  UpdateScenarioDto,
  ListScenariosDto,
  ScenarioResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Collaborative Planning Engine')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/collaborative-planning-engine')
export class CollaborativePlanningEngineController {
  constructor(private readonly service: CollaborativePlanningEngineService) {}

  @Post('scenarios')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a planning scenario' })
  @ApiResponse({ status: 201, type: ScenarioResponseDto })
  async createScenario(
    @Req() req: any,
    @Body() dto: CreateScenarioDto,
  ): Promise<ScenarioResponseDto> {
    return this.service.createScenario(dto, req.orgId, req.user?.id);
  }

  @Get('scenarios')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List planning scenarios' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'scenario_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listScenarios(
    @Req() req: any,
    @Query() dto: ListScenariosDto,
  ): Promise<any> {
    return this.service.listScenarios(dto, req.orgId);
  }

  @Get('scenarios/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a planning scenario by id' })
  @ApiResponse({ status: 200, type: ScenarioResponseDto })
  async getScenario(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ScenarioResponseDto> {
    return this.service.getScenario(id, req.orgId);
  }

  @Put('scenarios/:id')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Update a planning scenario' })
  @ApiResponse({ status: 200, type: ScenarioResponseDto })
  async updateScenario(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateScenarioDto,
  ): Promise<ScenarioResponseDto> {
    return this.service.updateScenario(id, dto, req.orgId);
  }

  @Delete('scenarios/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a planning scenario' })
  async deleteScenario(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteScenario(id, req.orgId);
  }

  @Post('scenarios/:id/collaborations')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add collaboration to a scenario' })
  @ApiResponse({ status: 201 })
  async addCollaboration(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.addCollaboration(
      id,
      req.orgId,
      req.user?.id,
      body.comment,
      body.annotations,
      body.tags,
    );
  }

  @Post('collaborations/:id/resolve')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Resolve a collaboration' })
  @ApiResponse({ status: 200 })
  async resolveCollaboration(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.resolveCollaboration(id, req.orgId, req.user?.id);
  }

  @Post('collaborations/:id/vote')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Vote on a collaboration' })
  @ApiResponse({ status: 200 })
  async voteCollaboration(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.voteCollaboration(id, req.orgId, req.user?.id, body.is_upvote);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get planning statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
