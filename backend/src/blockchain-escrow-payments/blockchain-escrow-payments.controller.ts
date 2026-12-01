import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
  UseGuards,
  BadRequestException,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { BlockchainEscrowPaymentsService } from './blockchain-escrow-payments.service';
import { parsePagination, requireFields, requireString, requireUuid, requireNumber } from '../utils/validation.util';

@Controller('api/v1/private/escrow')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BlockchainEscrowPaymentsController {
  constructor(private readonly escrow: BlockchainEscrowPaymentsService) {}

  private orgId(req: any): string {
    return req.user.organization_id;
  }

  private actorId(req: any): string {
    return req.user.id;
  }

  /* ------------------------------------------------- Agreements */
  @Post('agreements')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.SYSTEM_ADMIN)
  async createAgreement(@Body() body: any, @Req() req: any) {
    requireFields(body, ['agreement_number', 'total_amount']);
    return this.escrow.createAgreement({
      organization_id: this.orgId(req),
      agreement_number: requireString(body.agreement_number, 'agreement_number', { required: true }),
      po_id: body.po_id,
      supplier_id: body.supplier_id,
      buyer_id: body.buyer_id,
      total_amount: requireNumber(body.total_amount, 'total_amount', { required: true, min: 0 }),
      currency: body.currency,
      release_conditions: body.release_conditions,
      expires_at: body.expires_at,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('agreements')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.SYSTEM_ADMIN)
  async listAgreements(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query);
    return this.escrow.listAgreements({
      organization_id: this.orgId(req),
      status: query.status,
      po_id: query.po_id,
      supplier_id: query.supplier_id,
      page,
      limit,
    });
  }

  @Get('agreements/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.SYSTEM_ADMIN)
  async getAgreement(@Param('id') id: string, @Req() req: any) {
    requireUuid(id, 'id');
    return this.escrow.getAgreement(id, this.orgId(req));
  }

  @Post('agreements/:id/fund')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER, Role.SYSTEM_ADMIN)
  async fundAgreement(@Param('id') id: string, @Req() req: any) {
    requireUuid(id, 'id');
    return this.escrow.fundAgreement(id, this.orgId(req), this.actorId(req));
  }

  @Post('agreements/:id/dispute')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER, Role.SYSTEM_ADMIN)
  async openDispute(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    requireUuid(id, 'id');
    requireFields(body, ['disputed_amount', 'reason']);
    return this.escrow.openDispute({
      organization_id: this.orgId(req),
      agreement_id: id,
      disputed_amount: requireNumber(body.disputed_amount, 'disputed_amount', { required: true, min: 0 }),
      reason: requireString(body.reason, 'reason', { required: true }),
      actor_user_id: this.actorId(req),
    });
  }

  /* ------------------------------------------------- Milestones */
  @Post('agreements/:agreementId/milestones')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.SYSTEM_ADMIN)
  async addMilestone(@Param('agreementId') agreementId: string, @Body() body: any, @Req() req: any) {
    requireUuid(agreementId, 'agreementId');
    requireFields(body, ['milestone_name', 'amount']);
    return this.escrow.addMilestone({
      organization_id: this.orgId(req),
      agreement_id: agreementId,
      milestone_name: requireString(body.milestone_name, 'milestone_name', { required: true }),
      amount: requireNumber(body.amount, 'amount', { required: true, min: 0 }),
      currency: body.currency,
      trigger: body.trigger,
      due_date: body.due_date,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('agreements/:agreementId/milestones')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.SYSTEM_ADMIN)
  async listMilestones(@Param('agreementId') agreementId: string, @Query() query: any, @Req() req: any) {
    requireUuid(agreementId, 'agreementId');
    return this.escrow.listMilestones({
      organization_id: this.orgId(req),
      agreement_id: agreementId,
      status: query.status,
    });
  }

  @Post('milestones/:milestoneId/release')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER, Role.SYSTEM_ADMIN)
  async releaseMilestone(@Param('milestoneId') milestoneId: string, @Body() body: any, @Req() req: any) {
    requireUuid(milestoneId, 'milestoneId');
    return this.escrow.releaseMilestone({
      organization_id: this.orgId(req),
      milestone_id: milestoneId,
      actor_user_id: this.actorId(req),
      note: body.note,
    });
  }

  /* ------------------------------------------------- Delivery verification */
  @Post('delivery-verifications')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async recordDeliveryVerification(@Body() body: any, @Req() req: any) {
    requireFields(body, ['source']);
    return this.escrow.recordDeliveryVerification({
      organization_id: this.orgId(req),
      agreement_id: body.agreement_id,
      shipment_id: body.shipment_id,
      source: body.source,
      gps_location: body.gps_location,
      sensor_readings: body.sensor_readings,
      proof_url: body.proof_url,
      verified_by: body.verified_by,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('delivery-verifications')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.SYSTEM_ADMIN)
  async listVerifications(@Query() query: any, @Req() req: any) {
    return this.escrow.listVerifications({
      organization_id: this.orgId(req),
      agreement_id: query.agreement_id,
      shipment_id: query.shipment_id,
      status: query.status,
    });
  }

  /* ------------------------------------------------- Payments */
  @Post('payments')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER, Role.SYSTEM_ADMIN)
  async recordPayment(@Body() body: any, @Req() req: any) {
    requireFields(body, ['agreement_id', 'amount']);
    return this.escrow.recordPayment({
      organization_id: this.orgId(req),
      agreement_id: body.agreement_id,
      milestone_id: body.milestone_id,
      amount: requireNumber(body.amount, 'amount', { required: true, min: 0 }),
      currency: body.currency,
      method: body.method,
      transaction_hash: body.transaction_hash,
      reference: body.reference,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('payments')
  @Roles(Role.ORG_ADMIN, Role.FINANCE_VIEWER, Role.SYSTEM_ADMIN)
  async listPayments(@Query() query: any, @Req() req: any) {
    return this.escrow.listPayments({
      organization_id: this.orgId(req),
      agreement_id: query.agreement_id,
      milestone_id: query.milestone_id,
      status: query.status,
    });
  }

  /* ------------------------------------------------- Smart contracts */
  @Post('smart-contracts')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async deploySmartContract(@Body() body: any, @Req() req: any) {
    requireFields(body, ['network', 'contract_address']);
    return this.escrow.deploySmartContract({
      organization_id: this.orgId(req),
      agreement_id: body.agreement_id,
      network: requireString(body.network, 'network', { required: true }),
      contract_address: requireString(body.contract_address, 'contract_address', { required: true }),
      deployment_tx: body.deployment_tx,
      abi: body.abi,
      constructor_args: body.constructor_args,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('smart-contracts')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async listDeployments(@Req() req: any) {
    return this.escrow.listDeployments(this.orgId(req));
  }

  /* ------------------------------------------------- Metrics */
  @Get('metrics')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.SYSTEM_ADMIN)
  async metrics(@Req() req: any) {
    return this.escrow.getMetrics(this.orgId(req));
  }
}
