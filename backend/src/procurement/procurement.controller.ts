import { Controller, Get, Post, Put, Param, Body, UseGuards, ForbiddenException } from '@nestjs/common';
import { ProcurementService } from './procurement.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.interface.js';
import { CreateApprovalDto, CreatePurchaseOrderDto, UpdateApprovalDto, UpdatePurchaseOrderDto } from './dto/procurement.dto.js';

@Controller('api/v1/procurement')
@UseGuards(JwtAuthGuard)
export class ProcurementController {
  constructor(private readonly procurementService: ProcurementService) {}

  @Get('orders')
  async getPOs(@CurrentUser() user: AuthUser) {
    const orders = await this.procurementService.findAllPOs();
    return orders.filter((po) => po.buyer_org_id === user.organizationId || po.supplier_org_id === user.organizationId);
  }

  @Get('orders/:id')
  async getPO(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const po = await this.procurementService.findPOById(id);
    if (!po || (po.buyer_org_id !== user.organizationId && po.supplier_org_id !== user.organizationId)) {
      throw new ForbiddenException('You cannot access this purchase order');
    }
    return po;
  }

  @Post('orders')
  async createPO(@CurrentUser() user: AuthUser, @Body() body: CreatePurchaseOrderDto) {
    return this.procurementService.createPO({ ...body, buyer_org_id: user.organizationId });
  }

  @Put('orders/:id')
  async updatePO(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: UpdatePurchaseOrderDto) {
    const po = await this.procurementService.findPOById(id);
    if (!po || po.buyer_org_id !== user.organizationId) {
      throw new ForbiddenException('You cannot update this purchase order');
    }
    return this.procurementService.updatePO(id, body);
  }

  @Get('approvals')
  async getApprovals(@CurrentUser() user: AuthUser) {
    return this.procurementService.findApprovalsByOrg(user.organizationId || '');
  }

  @Post('approvals')
  async createApproval(@CurrentUser() user: AuthUser, @Body() body: CreateApprovalDto) {
    return this.procurementService.createApproval({ ...body, org_id: user.organizationId });
  }

  @Put('approvals/:id')
  async updateApproval(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: UpdateApprovalDto) {
    const approvals = await this.procurementService.findApprovalsByOrg(user.organizationId || '');
    const approval = approvals.find((item) => item.id === id);
    if (!approval) {
      throw new ForbiddenException('You cannot update this approval');
    }
    return this.procurementService.updateApproval(id, body);
  }
}
