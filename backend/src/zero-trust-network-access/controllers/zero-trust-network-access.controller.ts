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
import { ZeroTrustNetworkAccessService } from '../services/zero-trust-network-access.service';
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

@ApiTags('Zero Trust Network Access')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/zero-trust-network-access')
export class ZeroTrustNetworkAccessController {
  constructor(private readonly service: ZeroTrustNetworkAccessService) {}

  @Post('policies')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a zero trust policy' })
  @ApiResponse({ status: 201, type: PolicyResponseDto })
  async createPolicy(
    @Req() req: any,
    @Body() dto: CreatePolicyDto,
  ): Promise<PolicyResponseDto> {
    return this.service.createPolicy(dto, req.orgId, req.user?.id);
  }

  @Get('policies')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List zero trust policies' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'policy_type', required: false })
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
  @ApiOperation({ summary: 'Get a zero trust policy by id' })
  @ApiResponse({ status: 200, type: PolicyResponseDto })
  async getPolicy(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<PolicyResponseDto> {
    return this.service.getPolicy(id, req.orgId);
  }

  @Put('policies/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a zero trust policy' })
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
  @ApiOperation({ summary: 'Delete a zero trust policy' })
  async deletePolicy(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deletePolicy(id, req.orgId);
  }

  @Post('policies/:id/evaluate')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Evaluate trust for a request' })
  @ApiResponse({ status: 201 })
  async evaluateTrust(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.evaluateTrust(
      id,
      req.orgId,
      req.user?.id,
      body.request_context,
      body.trust_factors,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get zero trust statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
