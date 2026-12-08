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
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { MROSparePartsService } from '../services/mro-spare-parts.service';
import {
  CreateMROWorkOrderDto,
  UpdateMROWorkOrderDto,
  ListMROWorkOrdersDto,
  AddWorkOrderPartDto,
  CreateSparePartDto,
  UpdateSparePartDto,
  ListSparePartsDto,
  CreateSparePartTransactionDto,
  ListSparePartTransactionsDto,
  ReorderSparePartDto,
  UpdateTransactionStatusDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import { MROWorkOrder } from '../entities/mro-work-order.entity';
import { SparePart } from '../entities/spare-part.entity';
import { MROWorkOrderPart } from '../entities/mro-work-order-part.entity';
import { SparePartTransaction } from '../entities/spare-part-transaction.entity';

@ApiTags('MRO & Spare Parts Management')
@ApiBearerAuth()
@Controller('api/v1/private/mro-spare-parts')
@UseGuards(AuthGuard, PermissionsGuard)
export class MROSparePartsController {
  constructor(private readonly service: MROSparePartsService) {}

  // ---------- MRO Work Orders ----------

  @Post('work-orders')
  @RequirePermissions('mro:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an MRO work order' })
  @ApiResponse({ status: 201, description: 'Work order created', type: MROWorkOrder })
  async createWorkOrder(
    @CurrentUser() user: User,
    @Body() dto: CreateMROWorkOrderDto,
  ): Promise<MROWorkOrder> {
    return this.service.createWorkOrder(user.organizationId, dto, user.id);
  }

  @Get('work-orders')
  @RequirePermissions('mro:read')
  @ApiOperation({ summary: 'List MRO work orders' })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'open', 'in_progress', 'pending_parts', 'completed', 'closed', 'cancelled'] })
  @ApiQuery({ name: 'workOrderType', required: false, enum: ['preventive', 'corrective', 'predictive', 'inspection', 'calibration', 'overhaul'] })
  @ApiQuery({ name: 'priority', required: false, enum: ['low', 'medium', 'high', 'critical', 'emergency'] })
  @ApiQuery({ name: 'assetId', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listWorkOrders(@CurrentUser() user: User, @Query() filters: ListMROWorkOrdersDto): Promise<{ data: MROWorkOrder[]; total: number }> {
    return this.service.listWorkOrders(user.organizationId, filters);
  }

  @Get('work-orders/:id')
  @RequirePermissions('mro:read')
  @ApiOperation({ summary: 'Get an MRO work order by ID' })
  @ApiResponse({ status: 200, description: 'Work order found', type: MROWorkOrder })
  @ApiParam({ name: 'id', description: 'Work order UUID' })
  async getWorkOrder(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<MROWorkOrder> {
    return this.service.findWorkOrderById(user.organizationId, id);
  }

  @Patch('work-orders/:id')
  @RequirePermissions('mro:write')
  @ApiOperation({ summary: 'Update an MRO work order' })
  @ApiResponse({ status: 200, description: 'Work order updated', type: MROWorkOrder })
  @ApiParam({ name: 'id', description: 'Work order UUID' })
  async updateWorkOrder(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMROWorkOrderDto,
  ): Promise<MROWorkOrder> {
    return this.service.updateWorkOrder(user.organizationId, id, dto);
  }

  @Delete('work-orders/:id')
  @RequirePermissions('mro:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an MRO work order' })
  @ApiParam({ name: 'id', description: 'Work order UUID' })
  async deleteWorkOrder(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.service.deleteWorkOrder(user.organizationId, id);
  }

  @Post('work-orders/:id/start')
  @RequirePermissions('mro:write')
  @ApiOperation({ summary: 'Start an MRO work order' })
  @ApiParam({ name: 'id', description: 'Work order UUID' })
  async startWorkOrder(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<MROWorkOrder> {
    return this.service.startWorkOrder(user.organizationId, id);
  }

  @Post('work-orders/:id/complete')
  @RequirePermissions('mro:write')
  @ApiOperation({ summary: 'Complete an MRO work order' })
  @ApiParam({ name: 'id', description: 'Work order UUID' })
  async completeWorkOrder(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<MROWorkOrder> {
    return this.service.completeWorkOrder(user.organizationId, id);
  }

  @Post('work-orders/:id/parts')
  @RequirePermissions('mro:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add a spare part to a work order' })
  @ApiResponse({ status: 201, description: 'Part added', type: MROWorkOrderPart })
  @ApiParam({ name: 'id', description: 'Work order UUID' })
  async addPartToWorkOrder(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddWorkOrderPartDto,
  ): Promise<MROWorkOrderPart> {
    return this.service.addPartToWorkOrder(user.organizationId, id, dto);
  }

  // ---------- Spare Parts ----------

  @Post('spare-parts')
  @RequirePermissions('sparepart:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a spare part' })
  @ApiResponse({ status: 201, description: 'Spare part created', type: SparePart })
  async createSparePart(@CurrentUser() user: User, @Body() dto: CreateSparePartDto): Promise<SparePart> {
    return this.service.createSparePart(user.organizationId, dto, user.id);
  }

  @Get('spare-parts')
  @RequirePermissions('sparepart:read')
  @ApiOperation({ summary: 'List spare parts' })
  @ApiQuery({ name: 'category', required: false, enum: ['mechanical', 'electrical', 'hydraulic', 'pneumatic', 'filter', 'belt', 'bearing', 'seal', 'sensor', 'electronics', 'consumable', 'other'] })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'inactive', 'obsolete', 'discontinued'] })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'isCritical', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listSpareParts(@CurrentUser() user: User, @Query() filters: ListSparePartsDto): Promise<{ data: SparePart[]; total: number }> {
    return this.service.listSpareParts(user.organizationId, filters);
  }

  @Get('spare-parts/:id')
  @RequirePermissions('sparepart:read')
  @ApiOperation({ summary: 'Get a spare part by ID' })
  @ApiResponse({ status: 200, description: 'Spare part found', type: SparePart })
  @ApiParam({ name: 'id', description: 'Spare part UUID' })
  async getSparePart(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<SparePart> {
    return this.service.findSparePartById(user.organizationId, id);
  }

  @Patch('spare-parts/:id')
  @RequirePermissions('sparepart:write')
  @ApiOperation({ summary: 'Update a spare part' })
  @ApiResponse({ status: 200, description: 'Spare part updated', type: SparePart })
  @ApiParam({ name: 'id', description: 'Spare part UUID' })
  async updateSparePart(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSparePartDto,
  ): Promise<SparePart> {
    return this.service.updateSparePart(user.organizationId, id, dto);
  }

  @Delete('spare-parts/:id')
  @RequirePermissions('sparepart:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a spare part' })
  @ApiParam({ name: 'id', description: 'Spare part UUID' })
  async deleteSparePart(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.service.deleteSparePart(user.organizationId, id);
  }

  @Post('spare-parts/:id/reorder')
  @RequirePermissions('sparepart:write')
  @ApiOperation({ summary: 'Reorder a spare part (receipt)' })
  @ApiParam({ name: 'id', description: 'Spare part UUID' })
  async reorderSparePart(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReorderSparePartDto,
  ): Promise<SparePart> {
    return this.service.reorderSparePart(user.organizationId, id, dto, user.id);
  }

  // ---------- Spare Part Transactions ----------

  @Post('transactions')
  @RequirePermissions('sparepart:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a spare part transaction' })
  @ApiResponse({ status: 201, description: 'Transaction created', type: SparePartTransaction })
  async createTransaction(@CurrentUser() user: User, @Body() dto: CreateSparePartTransactionDto): Promise<SparePartTransaction> {
    return this.service.createTransaction(user.organizationId, dto, user.id);
  }

  @Get('transactions')
  @RequirePermissions('sparepart:read')
  @ApiOperation({ summary: 'List spare part transactions' })
  @ApiQuery({ name: 'transactionType', required: false, enum: ['receipt', 'issue', 'return', 'adjustment', 'scrap', 'transfer', 'count'] })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'completed', 'cancelled'] })
  @ApiQuery({ name: 'sparePartId', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTransactions(@CurrentUser() user: User, @Query() filters: ListSparePartTransactionsDto): Promise<{ data: SparePartTransaction[]; total: number }> {
    return this.service.listTransactions(user.organizationId, filters);
  }

  @Patch('transactions/:id/status')
  @RequirePermissions('sparepart:write')
  @ApiOperation({ summary: 'Update transaction status' })
  @ApiParam({ name: 'id', description: 'Transaction UUID' })
  async updateTransactionStatus(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTransactionStatusDto,
  ): Promise<SparePartTransaction> {
    return this.service.updateTransactionStatus(user.organizationId, id, dto);
  }

  @Get('low-stock-alerts')
  @RequirePermissions('sparepart:read')
  @ApiOperation({ summary: 'Get low stock spare parts' })
  async getLowStockAlerts(@CurrentUser() user: User): Promise<SparePart[]> {
    return this.service.getLowStockAlerts(user.organizationId);
  }

  @Get('stats')
  @RequirePermissions('sparepart:read')
  @ApiOperation({ summary: 'Get MRO & spare parts statistics' })
  async getStats(@CurrentUser() user: User): Promise<any> {
    return this.service.getStats(user.organizationId);
  }
}
