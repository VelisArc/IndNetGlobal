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
import { AutomatedInsightGenerationService } from '../services/automated-insight-generation.service';
import {
  CreateInsightDto,
  UpdateInsightDto,
  ListInsightsDto,
  InsightResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Automated Insight Generation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/automated-insight-generation')
export class AutomatedInsightGenerationController {
  constructor(private readonly service: AutomatedInsightGenerationService) {}

  @Post('insights')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an insight' })
  @ApiResponse({ status: 201, type: InsightResponseDto })
  async createInsight(
    @Req() req: any,
    @Body() dto: CreateInsightDto,
  ): Promise<InsightResponseDto> {
    return this.service.createInsight(dto, req.orgId, req.user?.id);
  }

  @Get('insights')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List insights' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'insight_type', required: false })
  @ApiQuery({ name: 'severity', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listInsights(
    @Req() req: any,
    @Query() dto: ListInsightsDto,
  ): Promise<any> {
    return this.service.listInsights(dto, req.orgId);
  }

  @Get('insights/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an insight by id' })
  @ApiResponse({ status: 200, type: InsightResponseDto })
  async getInsight(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<InsightResponseDto> {
    return this.service.getInsight(id, req.orgId);
  }

  @Put('insights/:id')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Update an insight' })
  @ApiResponse({ status: 200, type: InsightResponseDto })
  async updateInsight(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateInsightDto,
  ): Promise<InsightResponseDto> {
    return this.service.updateInsight(id, dto, req.orgId);
  }

  @Delete('insights/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an insight' })
  async deleteInsight(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteInsight(id, req.orgId);
  }

  @Post('insights/:id/dismiss')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Dismiss an insight' })
  @ApiResponse({ status: 200, type: InsightResponseDto })
  async dismissInsight(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<InsightResponseDto> {
    return this.service.dismissInsight(
      id,
      req.orgId,
      req.user?.id,
      body.reason,
    );
  }

  @Post('insights/:id/action')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Mark an insight as actioned' })
  @ApiResponse({ status: 200, type: InsightResponseDto })
  async actionInsight(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<InsightResponseDto> {
    return this.service.actionInsight(id, req.orgId, req.user?.id);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get insight statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
