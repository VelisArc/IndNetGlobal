import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { DelegationAuthorityService } from '../services/delegation-authority.service';
import {
  CreateDelegationRuleDto,
  UpdateDelegationRuleDto,
  ListDelegationRulesDto,
  CreateDelegationRequestDto,
  UpdateDelegationRequestStatusDto,
  ListDelegationRequestsDto,
  CreateAuthorityMatrixDto,
  UpdateAuthorityMatrixDto,
  ListAuthorityMatrixDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import { DelegationRule } from '../entities/delegation-rule.entity';
import { DelegationRequest } from '../entities/delegation-request.entity';
import { AuthorityMatrix } from '../entities/authority-matrix.entity';

@ApiTags('Delegation & Authority Matrix')
@ApiBearerAuth()
@Controller('api/v1/private/delegation-authority')
@UseGuards(AuthGuard, PermissionsGuard)
export class DelegationAuthorityController {
  constructor(private readonly service: DelegationAuthorityService) {}

  // ---------- Delegation Rules ----------

  @Post('rules')
  @RequirePermissions('delegation:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a delegation rule' })
  @ApiResponse({ status: 201, description: 'Rule created', type: DelegationRule })
  async createRule(
    @CurrentUser() user: User,
    @Body() dto: CreateDelegationRuleDto,
  ): Promise<DelegationRule> {
    return this.service.createRule(user.organizationId, dto, user.id);
  }

  @Get('rules')
  @RequirePermissions('delegation:read')
  @ApiOperation({ summary: 'List delegation rules' })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'inactive', 'draft', 'archived'] })
  @ApiQuery({ name: 'ruleType', required: false, enum: ['approval_limit', 'purchase_order', 'invoice_payment', 'contract_signing', 'budget_transfer', 'expense_reimbursement', 'vendor_onboarding', 'discount_approval', 'refund_adjustment'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listRules(@CurrentUser() user: User, @Query() filters: ListDelegationRulesDto): Promise<{ data: DelegationRule[]; total: number }> {
    return this.service.listRules(user.organizationId, filters);
  }

  @Get('rules/:id')
  @RequirePermissions('delegation:read')
  @ApiOperation({ summary: 'Get a delegation rule by ID' })
  @ApiResponse({ status: 200, description: 'Rule found', type: DelegationRule })
  @ApiParam({ name: 'id', description: 'Rule UUID' })
  async getRule(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<DelegationRule> {
    return this.service.findRuleById(user.organizationId, id);
  }

  @Patch('rules/:id')
  @RequirePermissions('delegation:write')
  @ApiOperation({ summary: 'Update a delegation rule' })
  @ApiResponse({ status: 200, description: 'Rule updated', type: DelegationRule })
  @ApiParam({ name: 'id', description: 'Rule UUID' })
  async updateRule(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDelegationRuleDto,
  ): Promise<DelegationRule> {
    return this.service.updateRule(user.organizationId, id, dto);
  }

  @Delete('rules/:id')
  @RequirePermissions('delegation:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a delegation rule' })
  @ApiParam({ name: 'id', description: 'Rule UUID' })
  async deleteRule(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.service.deleteRule(user.organizationId, id);
  }

  // ---------- Delegation Requests ----------

  @Post('requests')
  @RequirePermissions('delegation:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a delegation request' })
  @ApiResponse({ status: 201, description: 'Request created', type: DelegationRequest })
  async createRequest(
    @CurrentUser() user: User,
    @Body() dto: CreateDelegationRequestDto,
  ): Promise<DelegationRequest> {
    return this.service.createRequest(user.organizationId, dto, user.id);
  }

  @Get('requests')
  @RequirePermissions('delegation:read')
  @ApiOperation({ summary: 'List delegation requests' })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'approved', 'rejected', 'expired', 'revoked', 'executed'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listRequests(@CurrentUser() user: User, @Query() filters: ListDelegationRequestsDto): Promise<{ data: DelegationRequest[]; total: number }> {
    return this.service.listRequests(user.organizationId, filters);
  }

  @Get('requests/:id')
  @RequirePermissions('delegation:read')
  @ApiOperation({ summary: 'Get a delegation request by ID' })
  @ApiResponse({ status: 200, description: 'Request found', type: DelegationRequest })
  @ApiParam({ name: 'id', description: 'Request UUID' })
  async getRequest(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<DelegationRequest> {
    return this.service.findRequestById(user.organizationId, id);
  }

  @Patch('requests/:id/status')
  @RequirePermissions('delegation:write')
  @ApiOperation({ summary: 'Approve/reject a delegation request' })
  @ApiParam({ name: 'id', description: 'Request UUID' })
  async updateRequestStatus(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDelegationRequestStatusDto,
  ): Promise<DelegationRequest> {
    return this.service.updateRequestStatus(user.organizationId, id, dto, user.id);
  }

  @Delete('requests/:id')
  @RequirePermissions('delegation:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a delegation request' })
  @ApiParam({ name: 'id', description: 'Request UUID' })
  async deleteRequest(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.service.deleteRequest(user.organizationId, id);
  }

  // ---------- Authority Matrix ----------

  @Post('matrix')
  @RequirePermissions('delegation:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an authority matrix entry' })
  @ApiResponse({ status: 201, description: 'Matrix entry created', type: AuthorityMatrix })
  async createMatrix(
    @CurrentUser() user: User,
    @Body() dto: CreateAuthorityMatrixDto,
  ): Promise<AuthorityMatrix> {
    return this.service.createMatrix(user.organizationId, dto, user.id);
  }

  @Get('matrix')
  @RequirePermissions('delegation:read')
  @ApiOperation({ summary: 'List authority matrix entries' })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'inactive', 'draft'] })
  @ApiQuery({ name: 'matrixType', required: false, enum: ['po_approval', 'invoice_payment', 'contract_signing', 'budget_transfer', 'expense_reimbursement', 'vendor_onboarding', 'discount_approval', 'refund_approval'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listMatrix(@CurrentUser() user: User, @Query() filters: ListAuthorityMatrixDto): Promise<{ data: AuthorityMatrix[]; total: number }> {
    return this.service.listMatrix(user.organizationId, filters);
  }

  @Get('matrix/:id')
  @RequirePermissions('delegation:read')
  @ApiOperation({ summary: 'Get an authority matrix entry by ID' })
  @ApiResponse({ status: 200, description: 'Matrix entry found', type: AuthorityMatrix })
  @ApiParam({ name: 'id', description: 'Matrix entry UUID' })
  async getMatrix(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<AuthorityMatrix> {
    return this.service.findMatrixById(user.organizationId, id);
  }

  @Patch('matrix/:id')
  @RequirePermissions('delegation:write')
  @ApiOperation({ summary: 'Update an authority matrix entry' })
  @ApiResponse({ status: 200, description: 'Matrix entry updated', type: AuthorityMatrix })
  @ApiParam({ name: 'id', description: 'Matrix entry UUID' })
  async updateMatrix(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAuthorityMatrixDto,
  ): Promise<AuthorityMatrix> {
    return this.service.updateMatrix(user.organizationId, id, dto);
  }

  @Delete('matrix/:id')
  @RequirePermissions('delegation:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an authority matrix entry' })
  @ApiParam({ name: 'id', description: 'Matrix entry UUID' })
  async deleteMatrix(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.service.deleteMatrix(user.organizationId, id);
  }

  // ---------- Authority Resolution ----------

  @Get('resolve-authority')
  @RequirePermissions('delegation:read')
  @ApiOperation({ summary: 'Resolve approval authority for an amount and role' })
  @ApiQuery({ name: 'matrixType', required: false, enum: ['po_approval', 'invoice_payment', 'contract_signing', 'budget_transfer', 'expense_reimbursement', 'vendor_onboarding', 'discount_approval', 'refund_approval'] })
  @ApiQuery({ name: 'amount', required: false, type: Number })
  @ApiQuery({ name: 'roleId', required: false, type: String })
  async resolveAuthority(
    @CurrentUser() user: User,
    @Query('matrixType') matrixType: string,
    @Query('amount') amount: string,
    @Query('roleId') roleId: string,
  ): Promise<any> {
    return this.service.resolveApprovalAuthority(
      user.organizationId,
      matrixType as any,
      parseFloat(amount) || 0,
      roleId,
    );
  }

  @Get('stats')
  @RequirePermissions('delegation:read')
  @ApiOperation({ summary: 'Get delegation & authority statistics' })
  async getStats(@CurrentUser() user: User): Promise<any> {
    return this.service.getStats(user.organizationId);
  }
}
