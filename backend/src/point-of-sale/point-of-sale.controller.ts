import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CurrentUser, CurrentOrg } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PointOfSaleService } from './point-of-sale.service';
import {
  PosTerminal,
  PosTransaction,
} from './entities/pos-terminal.entity';
import { PosTransactionLine } from './entities/pos-transaction-line.entity';
import {
  CreatePosTerminalDto,
  UpdatePosTerminalDto,
  ListPosTerminalsQuery,
  CreatePosTransactionDto,
  CompletePosTransactionDto,
  VoidPosTransactionDto,
} from './dto';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';

@ApiTags('Point of Sale')
@ApiBearerAuth()
@Controller('api/v1/private/point-of-sale')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PointOfSaleController {
  constructor(private readonly service: PointOfSaleService) {}

  // ==================== TERMINALS ====================

  @Post('terminals')
  @Roles('admin', 'pos_manager', 'store_manager')
  @ApiOperation({ summary: 'Create a POS terminal' })
  @ApiResponse({ status: 201, type: PosTerminal })
  async createTerminal(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body() data: CreatePosTerminalDto,
  ): Promise<PosTerminal> {
    return this.service.createTerminal(org.id, user.id, data);
  }

  @Get('terminals')
  @Roles('admin', 'pos_manager', 'store_manager', 'viewer')
  @ApiOperation({ summary: 'List POS terminals' })
  @ApiResponse({ status: 200, type: [PosTerminal] })
  async listTerminals(
    @CurrentOrg() org: Organization,
    @Query() query: ListPosTerminalsQuery,
  ): Promise<PosTerminal[]> {
    return this.service.listTerminals(org.id, query);
  }

  @Get('terminals/:id')
  @Roles('admin', 'pos_manager', 'store_manager', 'viewer')
  @ApiOperation({ summary: 'Get POS terminal' })
  @ApiResponse({ status: 200, type: PosTerminal })
  async getTerminal(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
  ): Promise<PosTerminal> {
    return this.service.getTerminal(id, org.id);
  }

  @Put('terminals/:id')
  @Roles('admin', 'pos_manager')
  @ApiOperation({ summary: 'Update POS terminal' })
  @ApiResponse({ status: 200, type: PosTerminal })
  async updateTerminal(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: UpdatePosTerminalDto,
  ): Promise<PosTerminal> {
    return this.service.updateTerminal(id, org.id, user.id, data);
  }

  @Delete('terminals/:id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete POS terminal' })
  async deleteTerminal(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
  ): Promise<void> {
    await this.service.deleteTerminal(id, org.id);
  }

  @Post('terminals/:id/heartbeat')
  @Roles('admin', 'pos_manager', 'store_manager', 'cashier')
  @ApiOperation({ summary: 'Record terminal heartbeat' })
  @ApiResponse({ status: 200, type: PosTerminal })
  async heartbeat(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
  ): Promise<PosTerminal> {
    return this.service.heartbeat(id, org.id);
  }

  // ==================== TRANSACTIONS ====================

  @Post('transactions')
  @Roles('admin', 'pos_manager', 'store_manager', 'cashier')
  @ApiOperation({ summary: 'Create a POS transaction (draft)' })
  @ApiResponse({ status: 201, type: PosTransaction })
  async createTransaction(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body() data: CreatePosTransactionDto,
  ): Promise<PosTransaction> {
    return this.service.createTransaction(org.id, user.id, data);
  }

  @Post('transactions/:id/complete')
  @Roles('admin', 'pos_manager', 'store_manager', 'cashier')
  @ApiOperation({ summary: 'Complete a draft transaction' })
  @ApiResponse({ status: 200, type: PosTransaction })
  async completeTransaction(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: CompletePosTransactionDto,
  ): Promise<PosTransaction> {
    return this.service.completeTransaction(id, org.id, user.id, data);
  }

  @Post('transactions/:id/void')
  @Roles('admin', 'pos_manager', 'store_manager')
  @ApiOperation({ summary: 'Void a transaction' })
  @ApiResponse({ status: 200, type: PosTransaction })
  async voidTransaction(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: VoidPosTransactionDto,
  ): Promise<PosTransaction> {
    return this.service.voidTransaction(id, org.id, user.id, data);
  }

  @Get('transactions')
  @Roles('admin', 'pos_manager', 'store_manager', 'viewer')
  @ApiOperation({ summary: 'List POS transactions' })
  @ApiResponse({ status: 200, type: [PosTransaction] })
  async listTransactions(@CurrentOrg() org: Organization): Promise<PosTransaction[]> {
    return this.service.listTransactions(org.id);
  }

  @Get('transactions/:id')
  @Roles('admin', 'pos_manager', 'store_manager', 'viewer')
  @ApiOperation({ summary: 'Get POS transaction with lines' })
  @ApiResponse({ status: 200, type: PosTransaction })
  async getTransaction(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
  ): Promise<PosTransaction> {
    return this.service.getTransaction(id, org.id);
  }

  // ==================== STATS ====================

  @Get('stats')
  @Roles('admin', 'pos_manager', 'store_manager', 'viewer')
  @ApiOperation({ summary: 'Get POS statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@CurrentOrg() org: Organization) {
    return this.service.getStats(org.id);
  }

  @Get('terminals/stats')
  @Roles('admin', 'pos_manager', 'store_manager', 'viewer')
  @ApiOperation({ summary: 'Get per-terminal statistics' })
  @ApiResponse({ status: 200 })
  async getTerminalStats(@CurrentOrg() org: Organization) {
    return this.service.getTerminalStats(org.id);
  }
}
