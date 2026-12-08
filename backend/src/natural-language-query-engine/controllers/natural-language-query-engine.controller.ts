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
import { NaturalLanguageQueryEngineService } from '../services/natural-language-query-engine.service';
import {
  CreateQueryDto,
  UpdateQueryDto,
  ListQueriesDto,
  QueryResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Natural Language Query Engine')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/natural-language-query-engine')
export class NaturalLanguageQueryEngineController {
  constructor(private readonly service: NaturalLanguageQueryEngineService) {}

  @Post('queries')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a natural language query' })
  @ApiResponse({ status: 201, type: QueryResponseDto })
  async createQuery(
    @Req() req: any,
    @Body() dto: CreateQueryDto,
  ): Promise<QueryResponseDto> {
    return this.service.createQuery(dto, req.orgId, req.user?.id);
  }

  @Get('queries')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List natural language queries' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'query_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listQueries(
    @Req() req: any,
    @Query() dto: ListQueriesDto,
  ): Promise<any> {
    return this.service.listQueries(dto, req.orgId);
  }

  @Get('queries/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a natural language query by id' })
  @ApiResponse({ status: 200, type: QueryResponseDto })
  async getQuery(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<QueryResponseDto> {
    return this.service.getQuery(id, req.orgId);
  }

  @Put('queries/:id')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Update a natural language query' })
  @ApiResponse({ status: 200, type: QueryResponseDto })
  async updateQuery(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateQueryDto,
  ): Promise<QueryResponseDto> {
    return this.service.updateQuery(id, dto, req.orgId);
  }

  @Delete('queries/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a natural language query' })
  async deleteQuery(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteQuery(id, req.orgId);
  }

  @Post('queries/:id/execute')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Execute a natural language query' })
  @ApiResponse({ status: 201 })
  async executeQuery(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.executeQuery(id, req.orgId, req.user?.id);
  }

  @Post('queries/:id/save-result')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Save query results' })
  @ApiResponse({ status: 201 })
  async saveResult(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.saveResult(
      id,
      req.orgId,
      body.name,
      body.result_data,
      body.columns,
      body.row_count,
      body.description,
      body.chart_type,
      body.chart_config,
      body.is_public,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get query engine statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
