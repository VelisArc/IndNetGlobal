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
import { AiFinancialPlanningService } from '../services/ai-financial-planning.service';
import {
  CreatePlanDto,
  UpdatePlanDto,
  ListPlansDto,
  PlanResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('AI Financial Planning')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/ai-financial-planning')
export class AiFinancialPlanningController {
  constructor(private readonly service: AiFinancialPlanningService) {}

  @Post('plans')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a financial plan' })
  @ApiResponse({ status: 201, type: PlanResponseDto })
  async createPlan(
    @Req() req: any,
    @Body() dto: CreatePlanDto,
  ): Promise<PlanResponseDto> {
    return this.service.createPlan(dto, req.orgId, req.user?.id);
  }

  @Get('plans')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List financial plans' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'plan_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listPlans(
    @Req() req: any,
    @Query() dto: ListPlansDto,
  ): Promise<any> {
    return this.service.listPlans(dto, req.orgId);
  }

  @Get('plans/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a financial plan by id' })
  @ApiResponse({ status: 200, type: PlanResponseDto })
  async getPlan(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<PlanResponseDto> {
    return this.service.getPlan(id, req.orgId);
  }

  @Put('plans/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a financial plan' })
  @ApiResponse({ status: 200, type: PlanResponseDto })
  async updatePlan(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePlanDto,
  ): Promise<PlanResponseDto> {
    return this.service.updatePlan(id, dto, req.orgId);
  }

  @Delete('plans/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a financial plan' })
  async deletePlan(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deletePlan(id, req.orgId);
  }

  @Post('plans/:id/compute-variance')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Compute budget vs actual variance' })
  @ApiResponse({ status: 200 })
  async computeVariance(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.computeVariance(id, req.orgId);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get financial planning statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
