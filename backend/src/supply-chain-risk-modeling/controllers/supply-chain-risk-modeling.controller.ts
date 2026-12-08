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
import { SupplyChainRiskModelingService } from '../services/supply-chain-risk-modeling.service';
import {
  CreateAssessmentDto,
  UpdateAssessmentDto,
  ListAssessmentsDto,
  AssessmentResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Supply Chain Risk Modeling')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/supply-chain-risk-modeling')
export class SupplyChainRiskModelingController {
  constructor(private readonly service: SupplyChainRiskModelingService) {}

  @Post('assessments')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a supply chain risk assessment' })
  @ApiResponse({ status: 201, type: AssessmentResponseDto })
  async createAssessment(
    @Req() req: any,
    @Body() dto: CreateAssessmentDto,
  ): Promise<AssessmentResponseDto> {
    return this.service.createAssessment(dto, req.orgId, req.user?.id);
  }

  @Get('assessments')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List supply chain risk assessments' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'risk_type', required: false })
  @ApiQuery({ name: 'risk_level', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listAssessments(
    @Req() req: any,
    @Query() dto: ListAssessmentsDto,
  ): Promise<any> {
    return this.service.listAssessments(dto, req.orgId);
  }

  @Get('assessments/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a risk assessment by id' })
  @ApiResponse({ status: 200, type: AssessmentResponseDto })
  async getAssessment(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<AssessmentResponseDto> {
    return this.service.getAssessment(id, req.orgId);
  }

  @Put('assessments/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a risk assessment' })
  @ApiResponse({ status: 200, type: AssessmentResponseDto })
  async updateAssessment(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAssessmentDto,
  ): Promise<AssessmentResponseDto> {
    return this.service.updateAssessment(id, dto, req.orgId);
  }

  @Delete('assessments/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a risk assessment' })
  async deleteAssessment(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteAssessment(id, req.orgId);
  }

  @Post('assessments/:id/mitigation-actions')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a mitigation action for an assessment' })
  @ApiResponse({ status: 201 })
  async createMitigationAction(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.createMitigationAction(
      id,
      req.orgId,
      body.action_title,
      body.description,
      body.priority,
      body.assigned_to,
      body.due_date ? new Date(body.due_date) : new Date(),
      body.estimated_cost,
    );
  }

  @Post('assessments/:id/update-risk-level')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update risk level and trend' })
  @ApiResponse({ status: 200, type: AssessmentResponseDto })
  async updateRiskLevel(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<AssessmentResponseDto> {
    return this.service.updateRiskLevel(id, req.orgId, body.risk_level, body.risk_trend);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get risk modeling statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
