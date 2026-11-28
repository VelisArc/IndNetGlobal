import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { CurrentUser } from '../decorators/current-user.decorator';
import { OrganizationScope } from '../decorators/organization-scope.decorator';
import { Role } from '../iam/enums/role.enum';
import { SupplyChainFinanceService } from './services/supply-chain-finance.service';
import {
  CreateFactoringDto,
  CreateDynamicDiscountingDto,
  CreateProgramDto,
  OnboardSupplierDto,
  AddFunderDto,
  CreateCreditInsuranceDto,
  CreatePayablesFinanceDto,
} from './services/supply-chain-finance.service';
import * as __decoratedTypes0 from './services/supply-chain-finance.service';

@ApiTags('Supply Chain Finance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/scf')
export class SupplyChainFinanceController {
  constructor(private scfService: SupplyChainFinanceService) {}

  // ==================== DASHBOARD ====================

  @Get('dashboard')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Get SCF dashboard' })
  async getDashboard(@OrganizationScope() organizationId: string) {
    return this.scfService.getSCFDashboard(organizationId);
  }

  // ==================== INVOICE FACTORING ====================

  @Post('factoring')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Create invoice factoring' })
  async createFactoring(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.CreateFactoringDto,
  ) {
    return this.scfService.createFactoring(organizationId, user.id, dto);
  }

  @Post('factoring/:id/submit')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Submit factoring for approval' })
  async submitFactoring(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.scfService.submitFactoring(organizationId, id, user.id);
  }

  @Post('factoring/:id/approve')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Approve factoring' })
  async approveFactoring(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() body: { creditAssessment?: Record<string, any>; riskMetrics?: Record<string, any> },
  ) {
    return this.scfService.approveFactoring(organizationId, id, user.id, body.creditAssessment, body.riskMetrics);
  }

  @Post('factoring/:id/fund')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Fund factoring' })
  async fundFactoring(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.scfService.fundFactoring(organizationId, id);
  }

  @Get('factoring')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'List factoring arrangements' })
  async findFactoring(
    @OrganizationScope() organizationId: string,
    @Query('status') status?: string,
    @Query('factorId') factorId?: string,
    @Query('invoiceId') invoiceId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.scfService.findFactoring(organizationId, {
      status: status as any,
      factorId,
      invoiceId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('factoring/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'Get factoring details' })
  async getFactoring(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.scfService.getFactoring(organizationId, id);
  }

  @Post('factoring/:id/repayment')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Record factoring repayment' })
  async recordRepayment(
    @OrganizationScope() organizationId: string,
    @Param('id') factoringId: string,
    @Body() body: { amount: number; paymentDetails?: Record<string, any> },
  ) {
    return this.scfService.recordRepayment(factoringId, body.amount, body.paymentDetails);
  }

  // ==================== DYNAMIC DISCOUNTING ====================

  @Post('discounting')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Create dynamic discounting offer' })
  async createDynamicDiscounting(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.CreateDynamicDiscountingDto,
  ) {
    return this.scfService.createDynamicDiscounting(organizationId, user.id, dto);
  }

  @Post('discounting/:id/accept')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Accept discounting offer' })
  async acceptDiscounting(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.scfService.acceptDiscounting(organizationId, id, user.id);
  }

  @Post('discounting/:id/settle')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Settle discounting' })
  async settleDiscounting(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.scfService.settleDiscounting(organizationId, id);
  }

  @Get('discounting')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'List dynamic discounting offers' })
  async findDynamicDiscounting(
    @OrganizationScope() organizationId: string,
    @Query('status') status?: string,
    @Query('buyerId') buyerId?: string,
    @Query('supplierId') supplierId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.scfService.findDynamicDiscounting(organizationId, {
      status: status as any,
      buyerId,
      supplierId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: Number(page),
      limit: Number(limit),
    });
  }

  // ==================== SUPPLY CHAIN FINANCE PROGRAMS ====================

  @Post('programs')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Create SCF program' })
  async createProgram(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.CreateProgramDto,
  ) {
    return this.scfService.createProgram(organizationId, user.id, dto);
  }

  @Post('programs/:id/approve')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Approve SCF program' })
  async approveProgram(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.scfService.approveProgram(organizationId, id, user.id);
  }

  @Post('programs/:id/suppliers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Onboard supplier to program' })
  async onboardSupplier(
    @OrganizationScope() organizationId: string,
    @Param('id') programId: string,
    @Body() dto: Omit<OnboardSupplierDto, 'programId'>,
  ) {
    return this.scfService.onboardSupplier(organizationId, { ...dto, programId });
  }

  @Post('programs/:id/funders')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Add funder to program' })
  async addFunder(
    @OrganizationScope() organizationId: string,
    @Param('id') programId: string,
    @Body() dto: Omit<AddFunderDto, 'programId'>,
  ) {
    return this.scfService.addFunder(organizationId, { ...dto, programId });
  }

  @Get('programs')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.VIEWER)
  @ApiOperation({ summary: 'List SCF programs' })
  async findPrograms(
    @OrganizationScope() organizationId: string,
    @Query('status') status?: string,
    @Query('buyerId') buyerId?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.scfService.findPrograms(organizationId, {
      status: status as any,
      buyerId,
      page: Number(page),
      limit: Number(limit),
    });
  }

  // ==================== CREDIT INSURANCE ====================

  @Post('credit-insurance')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Create credit insurance' })
  async createCreditInsurance(
    @OrganizationScope() organizationId: string,
    @Body() dto: __decoratedTypes0.CreateCreditInsuranceDto,
  ) {
    return this.scfService.createCreditInsurance(organizationId, dto);
  }

  @Post('credit-insurance/:id/activate')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Activate credit insurance' })
  async activateCreditInsurance(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.scfService.activateCreditInsurance(organizationId, id);
  }

  // ==================== PAYABLES FINANCE ====================

  @Post('payables-finance')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Create payables finance' })
  async createPayablesFinance(
    @OrganizationScope() organizationId: string,
    @Body() dto: __decoratedTypes0.CreatePayablesFinanceDto,
  ) {
    return this.scfService.createPayablesFinance(organizationId, dto);
  }

  @Post('payables-finance/:id/approve')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Approve payables finance' })
  async approvePayablesFinance(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.scfService.approvePayablesFinance(organizationId, id);
  }

  @Post('payables-finance/:id/fund')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Fund payables finance' })
  async fundPayablesFinance(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.scfService.fundPayablesFinance(organizationId, id);
  }
}