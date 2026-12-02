import {
  Controller, Get, Post, Put, Patch, Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SupplyChainFinanceService } from '../services/supply-chain-finance.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Supply Chain Finance')
@Controller('api/v1/private/supply-chain-finance')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SupplyChainFinanceController {
  constructor(private readonly scfService: SupplyChainFinanceService) {}

  @Get('dashboard')
  @Roles('admin', 'procurement_manager', 'finance_user', 'viewer')
  @ApiOperation({ summary: 'Get SCF dashboard' })
  async getDashboard(@Query('organizationId') organizationId: string) {
    return this.scfService.getDashboard(organizationId);
  }

  @Post('programs')
  @Roles('admin', 'procurement_manager', 'finance_user')
  @ApiOperation({ summary: 'Create SCF program' })
  async createProgram(@Body() dto: any, @CurrentUser() user: User) {
    return this.scfService.createProgram(dto, user.id);
  }

  @Get('programs')
  @Roles('admin', 'procurement_manager', 'finance_user', 'viewer')
  async listPrograms(@Query() dto: any) {
    return this.scfService.listPrograms(dto);
  }

  @Get('programs/:id')
  @Roles('admin', 'procurement_manager', 'finance_user', 'viewer')
  async getProgram(@Param('id') id: string, @Query('organizationId') organizationId: string) {
    return this.scfService.getProgram(id, organizationId);
  }

  @Put('programs/:id')
  @Roles('admin', 'procurement_manager', 'finance_user')
  async updateProgram(@Param('id') id: string, @Body() dto: any, @CurrentUser() user: User, @Query('organizationId') organizationId: string) {
    return this.scfService.updateProgram(id, dto, user.id, organizationId);
  }

  @Patch('programs/:id/activate')
  @Roles('admin', 'procurement_manager', 'finance_user')
  async activateProgram(@Param('id') id: string, @CurrentUser() user: User, @Query('organizationId') organizationId: string) {
    return this.scfService.activateProgram(id, user.id, organizationId);
  }

  @Post('offers/generate')
  @Roles('admin', 'procurement_manager', 'finance_user')
  @ApiOperation({ summary: 'Generate discount offers' })
  async generateOffers(@Body() dto: any, @CurrentUser() user: User) {
    return this.scfService.generateOffers(dto, user.id);
  }

  @Get('offers')
  @Roles('admin', 'procurement_manager', 'finance_user', 'viewer')
  async listOffers(@Query() dto: any) {
    return this.scfService.listOffers(dto);
  }

  @Patch('offers/:id/accept')
  @Roles('admin', 'procurement_manager', 'finance_user')
  async acceptOffer(@Param('id') id: string, @Body() dto: any, @CurrentUser() user: User, @Query('organizationId') organizationId: string) {
    return this.scfService.acceptOffer(id, dto, user.id, organizationId);
  }

  @Patch('offers/:id/reject')
  @Roles('admin', 'procurement_manager', 'finance_user')
  async rejectOffer(@Param('id') id: string, @Body() dto: any, @CurrentUser() user: User, @Query('organizationId') organizationId: string) {
    return this.scfService.rejectOffer(id, dto, user.id, organizationId);
  }

  @Get('payments')
  @Roles('admin', 'procurement_manager', 'finance_user', 'viewer')
  async listPayments(@Query() dto: any) {
    return this.scfService.listPayments(dto);
  }

  @Patch('payments/:id/complete')
  @Roles('admin', 'finance_user')
  async completePayment(@Param('id') id: string, @Body() paymentDetails: any, @CurrentUser() user: User, @Query('organizationId') organizationId: string) {
    return this.scfService.completePayment(id, paymentDetails, user.id, organizationId);
  }

  @Post('factorings')
  @Roles('admin', 'procurement_manager', 'finance_user')
  async createFactoring(@Body() dto: any, @CurrentUser() user: User) {
    return this.scfService.createFactoring(dto, user.id);
  }

  @Get('factorings')
  @Roles('admin', 'procurement_manager', 'finance_user', 'viewer')
  async listFactorings(@Query() dto: any) {
    return this.scfService.listFactorings(dto);
  }

  @Post('insights/generate')
  @Roles('admin', 'procurement_manager', 'finance_user')
  async generateInsights(@Body() body: { organizationId: string; data: any }) {
    return this.scfService.generateWorkingCapitalInsights(body.organizationId, body.data);
  }

  @Get('insights')
  @Roles('admin', 'procurement_manager', 'finance_user', 'viewer')
  async listInsights(@Query() dto: any) {
    return this.scfService.listInsights(dto);
  }

  @Patch('insights/:id/acknowledge')
  @Roles('admin', 'procurement_manager', 'finance_user')
  async acknowledgeInsight(@Param('id') id: string, @CurrentUser() user: User, @Query('organizationId') organizationId: string) {
    return this.scfService.acknowledgeInsight(id, user.id, organizationId);
  }
}