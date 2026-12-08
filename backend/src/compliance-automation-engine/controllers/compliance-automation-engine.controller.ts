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
import { ComplianceAutomationEngineService } from '../services/compliance-automation-engine.service';
import {
  CreatePolicyDto,
  UpdatePolicyDto,
  ListPoliciesDto,
  PolicyResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Compliance Automation Engine')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/compliance-automation-engine')
export class ComplianceAutomationEngineController {
  constructor(private readonly service: ComplianceAutomationEngineService) {}

  @Post('policies')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a compliance policy' })
  @ApiResponse({ status: 201, type: PolicyResponseDto })
  async createPolicy(
    @Req() req: any,
    @Body() dto: CreatePolicyDto,
  ): Promise<PolicyResponseDto> {
    return this.service.createPolicy(dto, req.orgId, req.user?.id);
  }

  @Get('policies')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List compliance policies' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'framework', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listPolicies(
    @Req() req: any,
    @Query() dto: ListPoliciesDto,
  ): Promise<any> {
    return this.service.listPolicies(dto, req.orgId);
  }

  @Get('policies/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a compliance policy by id' })
  @ApiResponse({ status: 200, type: PolicyResponseDto })
  async getPolicy(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<PolicyResponseDto> {
    return this.service.getPolicy(id, req.orgId);
  }

  @Put('policies/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a compliance policy' })
  @ApiResponse({ status: 200, type: PolicyResponseDto })
  async updatePolicy(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePolicyDto,
  ): Promise<PolicyResponseDto> {
    return this.service.updatePolicy(id, dto, req.orgId);
  }

  @Delete('policies/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a compliance policy' })
  async deletePolicy(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deletePolicy(id, req.orgId);
  }

  @Post('policies/:id/controls/:controlId/assess')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Assess a compliance control' })
  @ApiResponse({ status: 201 })
  async assessControl(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('controlId', new ParseUUIDPipe()) controlId: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.assessControl(
      id,
      req.orgId,
      controlId,
      body.control_name,
      body.status,
      body.evidence,
      body.evidence_files,
      body.finding,
      body.remediation,
      body.automated_checks,
      req.user?.id,
      body.next_assessment_due ? new Date(body.next_assessment_due) : undefined,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get compliance statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
