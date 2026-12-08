import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { EnterpriseIntegrationBusService } from '../enterprise-integration-bus/enterprise-integration-bus.service';
import { EscrowAgreement, EscrowStatus, ReleaseTrigger } from './entities/escrow-agreement.entity';
import { EscrowMilestone, MilestoneStatus, MilestoneTrigger } from './entities/escrow-milestone.entity';
import { EscrowPayment, PaymentStatus, PaymentMethod } from './entities/escrow-payment.entity';
import { SmartContractDeployment, ContractStatus } from './entities/smart-contract-deployment.entity';
import { DeliveryVerification, VerificationSource, VerificationStatus } from './entities/delivery-verification.entity';
import { parsePagination } from '../utils/validation.util';

/**
 * Blockchain Escrow Payments.
 *
 * Programmable escrow that holds buyer funds until release conditions are met.
 * Release conditions may be manual approval, milestone sign-off, time elapsed,
 * or IoT/GPS delivery verification — the latter enabling automatic fund
 * release the moment a shipment is verified as delivered.
 *
 * Capabilities:
 *  - Escrow agreement lifecycle (open, funded, partially_released, released, disputed, refunded, expired)
 *  - Milestone-based partial release with configurable triggers
 *  - IoT/GPS delivery verification that auto-releases eligible milestones
 *  - Payment execution recording (bank transfer, UPI, smart contract, Stripe, Razorpay)
 *  - Smart contract deployment registry
 *  - Dispute handling
 */
@Injectable()
export class BlockchainEscrowPaymentsService {
  private readonly logger = new Logger(BlockchainEscrowPaymentsService.name);

  constructor(
    @InjectRepository(EscrowAgreement)
    private readonly agreementRepository: Repository<EscrowAgreement>,
    @InjectRepository(EscrowMilestone)
    private readonly milestoneRepository: Repository<EscrowMilestone>,
    @InjectRepository(EscrowPayment)
    private readonly paymentRepository: Repository<EscrowPayment>,
    @InjectRepository(SmartContractDeployment)
    private readonly deploymentRepository: Repository<SmartContractDeployment>,
    @InjectRepository(DeliveryVerification)
    private readonly verificationRepository: Repository<DeliveryVerification>,
    private readonly auditService: AuditService,
    private readonly bus: EnterpriseIntegrationBusService,
  ) {}

  /* ------------------------------------------------------------- Agreements */

  async createAgreement(params: {
    organization_id: string;
    agreement_number: string;
    po_id?: string;
    supplier_id?: string;
    buyer_id?: string;
    total_amount: number;
    currency?: string;
    release_conditions?: Record<string, any>[];
    expires_at?: Date;
    actor_user_id?: string;
  }): Promise<EscrowAgreement> {
    const {
      organization_id,
      agreement_number,
      po_id,
      supplier_id,
      buyer_id,
      total_amount,
      currency = 'INR',
      release_conditions = [],
      expires_at,
      actor_user_id,
    } = params;

    const existing = await this.agreementRepository.findOne({
      where: { organization_id, agreement_number },
    });
    if (existing) throw new ConflictException('Agreement number already exists');

    const created = this.agreementRepository.create({
      organization_id,
      agreement_number,
      po_id: po_id || null,
      supplier_id: supplier_id || null,
      buyer_id: buyer_id || null,
      total_amount,
      currency,
      status: 'open',
      release_conditions,
      released_amount: 0,
      disputed_amount: 0,
      expires_at: expires_at || null,
    });
    const saved = await this.agreementRepository.save(created);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'escrow.agreement.create',
      resource_type: 'escrow_agreement',
      resource_id: saved.id,
      metadata: { agreement_number, po_id, supplier_id, total_amount },
    });

    void this.bus.publish({
      organization_id,
      topic: 'escrow.agreement.created',
      payload: {
        agreement_id: saved.id,
        agreement_number,
        po_id,
        supplier_id,
        total_amount,
        currency,
      },
      message_type: 'integration_event',
      actor_user_id,
    });

    return saved;
  }

  async listAgreements(params: {
    organization_id: string;
    status?: EscrowStatus;
    po_id?: string;
    supplier_id?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: EscrowAgreement[]; total: number }> {
    const { organization_id, status, po_id, supplier_id, page = 1, limit = 20 } = params;
    const where: Record<string, any> = { organization_id };
    if (status) where.status = status;
    if (po_id) where.po_id = po_id;
    if (supplier_id) where.supplier_id = supplier_id;

    const [items, total] = await this.agreementRepository.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async getAgreement(id: string, organization_id: string): Promise<EscrowAgreement> {
    const agreement = await this.agreementRepository.findOne({ where: { id, organization_id } });
    if (!agreement) throw new NotFoundException('Escrow agreement not found');
    return agreement;
  }

  async fundAgreement(id: string, organization_id: string, actor_user_id?: string): Promise<EscrowAgreement> {
    const agreement = await this.getAgreement(id, organization_id);
    if (agreement.status !== 'open') {
      throw new BadRequestException(`Only open agreements can be funded (current: ${agreement.status})`);
    }
    agreement.status = 'funded';
    agreement.funded_at = new Date();
    const saved = await this.agreementRepository.save(agreement);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'escrow.agreement.fund',
      resource_type: 'escrow_agreement',
      resource_id: id,
    });

    void this.bus.publish({
      organization_id,
      topic: 'escrow.agreement.funded',
      payload: { agreement_id: id, agreement_number: agreement.agreement_number },
      message_type: 'integration_event',
      actor_user_id,
    });

    return saved;
  }

  /* ------------------------------------------------------------- Milestones */

  async addMilestone(params: {
    organization_id: string;
    agreement_id: string;
    milestone_name: string;
    amount: number;
    currency?: string;
    trigger?: MilestoneTrigger;
    due_date?: Date;
    actor_user_id?: string;
  }): Promise<EscrowMilestone> {
    const {
      organization_id,
      agreement_id,
      milestone_name,
      amount,
      currency = 'INR',
      trigger = 'manual',
      due_date,
      actor_user_id,
    } = params;

    const agreement = await this.getAgreement(agreement_id, organization_id);

    const created = this.milestoneRepository.create({
      organization_id,
      agreement_id,
      milestone_name,
      amount,
      currency,
      status: 'pending',
      trigger,
      due_date: due_date || null,
    });
    const saved = await this.milestoneRepository.save(created);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'escrow.milestone.create',
      resource_type: 'escrow_milestone',
      resource_id: saved.id,
      metadata: { agreement_id, milestone_name, amount, trigger },
    });

    return saved;
  }

  async listMilestones(params: {
    organization_id: string;
    agreement_id: string;
    status?: MilestoneStatus;
  }): Promise<EscrowMilestone[]> {
    const { organization_id, agreement_id, status } = params;
    const where: Record<string, any> = { organization_id, agreement_id };
    if (status) where.status = status;
    return this.milestoneRepository.find({
      where,
      order: { created_at: 'ASC' },
    });
  }

  /* ------------------------------------------------------------- Delivery verification & auto-release */

  async recordDeliveryVerification(params: {
    organization_id: string;
    agreement_id?: string;
    shipment_id?: string;
    source: VerificationSource;
    gps_location?: Record<string, any>;
    sensor_readings?: Record<string, any>;
    proof_url?: string;
    verified_by?: string;
    actor_user_id?: string;
  }): Promise<DeliveryVerification> {
    const {
      organization_id,
      agreement_id,
      shipment_id,
      source,
      gps_location,
      sensor_readings,
      proof_url,
      verified_by,
      actor_user_id,
    } = params;

    const created = this.verificationRepository.create({
      organization_id,
      agreement_id: agreement_id || null,
      shipment_id: shipment_id || null,
      source,
      status: 'verified',
      gps_location: gps_location || null,
      verified_at: new Date(),
      verified_by: verified_by || actor_user_id || null,
      sensor_readings: sensor_readings || null,
      proof_url: proof_url || null,
    });
    const saved = await this.verificationRepository.save(created);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'escrow.delivery.verify',
      resource_type: 'escrow_delivery_verification',
      resource_id: saved.id,
      metadata: { agreement_id, shipment_id, source },
    });

    void this.bus.publish({
      organization_id,
      topic: 'escrow.delivery.verified',
      payload: {
        verification_id: saved.id,
        agreement_id,
        shipment_id,
        source,
        gps_location,
      },
      message_type: 'integration_event',
      actor_user_id,
    });

    // Auto-release milestones whose trigger is delivery_verified.
    if (agreement_id) {
      void this.autoReleaseOnDelivery(agreement_id, organization_id, actor_user_id);
    }

    return saved;
  }

  private async autoReleaseOnDelivery(
    agreementId: string,
    organization_id: string,
    actor_user_id?: string,
  ): Promise<void> {
    const agreement = await this.getAgreement(agreementId, organization_id);
    if (agreement.status !== 'funded' && agreement.status !== 'partially_released') return;

    const milestones = await this.milestoneRepository.find({
      where: { organization_id, agreement_id: agreementId, status: 'pending' },
    });

    let released = 0;
    for (const milestone of milestones) {
      if (milestone.trigger !== 'delivery_verified') continue;

      milestone.status = 'released';
      milestone.verified_at = new Date();
      milestone.verified_by = actor_user_id || 'system';
      milestone.verification_evidence = { auto_released: true, trigger: 'delivery_verified' };
      await this.milestoneRepository.save(milestone);

      agreement.released_amount = Number((agreement.released_amount || 0) + milestone.amount).toFixed(2) as any;
      released += Number(milestone.amount);
    }

    if (released > 0) {
      agreement.status =
        agreement.released_amount >= agreement.total_amount
          ? 'released'
          : 'partially_released';
      if (agreement.status === 'released') agreement.released_at = new Date();
      await this.agreementRepository.save(agreement);

      await this.auditService.log({
        organization_id,
        actor_user_id: actor_user_id || 'system',
        action: 'escrow.milestone.auto_release',
        resource_type: 'escrow_agreement',
        resource_id: agreementId,
        metadata: { released_amount: released, new_status: agreement.status },
      });

      void this.bus.publish({
        organization_id,
        topic: 'escrow.milestone.auto_released',
        payload: { agreement_id: agreementId, released_amount: released, status: agreement.status },
        message_type: 'integration_event',
        actor_user_id,
      });
    }
  }

  /* ------------------------------------------------------------- Manual release & dispute */

  async releaseMilestone(params: {
    organization_id: string;
    milestone_id: string;
    actor_user_id: string;
    note?: string;
  }): Promise<EscrowMilestone> {
    const { organization_id, milestone_id, actor_user_id, note } = params;

    const milestone = await this.milestoneRepository.findOne({ where: { id: milestone_id, organization_id } });
    if (!milestone) throw new NotFoundException('Milestone not found');
    if (milestone.status !== 'pending') {
      throw new BadRequestException(`Milestone already ${milestone.status}`);
    }

    const agreement = await this.getAgreement(milestone.agreement_id, organization_id);

    milestone.status = 'released';
    milestone.verified_at = new Date();
    milestone.verified_by = actor_user_id;
    milestone.verification_evidence = { manual_release: true, note: note || null };
    const saved = await this.milestoneRepository.save(milestone);

    agreement.released_amount = Number(
      (agreement.released_amount || 0) + milestone.amount,
    ).toFixed(2) as any;
    agreement.status =
      agreement.released_amount >= agreement.total_amount
        ? 'released'
        : 'partially_released';
    if (agreement.status === 'released') agreement.released_at = new Date();
    await this.agreementRepository.save(agreement);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'escrow.milestone.release',
      resource_type: 'escrow_milestone',
      resource_id: milestone_id,
      metadata: { agreement_id: agreement.id, amount: milestone.amount, note },
    });

    void this.bus.publish({
      organization_id,
      topic: 'escrow.milestone.released',
      payload: {
        agreement_id: agreement.id,
        milestone_id,
        amount: milestone.amount,
        status: agreement.status,
      },
      message_type: 'integration_event',
      actor_user_id,
    });

    return saved;
  }

  async openDispute(params: {
    organization_id: string;
    agreement_id: string;
    disputed_amount: number;
    reason: string;
    actor_user_id: string;
  }): Promise<EscrowAgreement> {
    const { organization_id, agreement_id, disputed_amount, reason, actor_user_id } = params;

    const agreement = await this.getAgreement(agreement_id, organization_id);
    if (agreement.status === 'released' || agreement.status === 'refunded') {
      throw new BadRequestException(`Cannot dispute a ${agreement.status} agreement`);
    }

    agreement.disputed_amount = Number(
      (agreement.disputed_amount || 0) + disputed_amount,
    ).toFixed(2) as any;
    agreement.status = 'disputed';
    const saved = await this.agreementRepository.save(agreement);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'escrow.agreement.dispute',
      resource_type: 'escrow_agreement',
      resource_id: agreement_id,
      metadata: { disputed_amount, reason },
    });

    void this.bus.publish({
      organization_id,
      topic: 'escrow.agreement.disputed',
      payload: { agreement_id, disputed_amount, reason },
      message_type: 'integration_event',
      actor_user_id,
    });

    return saved;
  }

  /* ------------------------------------------------------------- Payments */

  async recordPayment(params: {
    organization_id: string;
    agreement_id: string;
    milestone_id?: string;
    amount: number;
    currency?: string;
    method?: PaymentMethod;
    transaction_hash?: string;
    reference?: string;
    actor_user_id?: string;
  }): Promise<EscrowPayment> {
    const {
      organization_id,
      agreement_id,
      milestone_id,
      amount,
      currency = 'INR',
      method = 'bank_transfer',
      transaction_hash,
      reference,
      actor_user_id,
    } = params;

    const agreement = await this.getAgreement(agreement_id, organization_id);

    const created = this.paymentRepository.create({
      organization_id,
      agreement_id,
      milestone_id: milestone_id || null,
      amount,
      currency,
      status: 'completed',
      method,
      transaction_hash: transaction_hash || null,
      reference: reference || null,
      paid_at: new Date(),
    });
    const saved = await this.paymentRepository.save(created);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'escrow.payment.record',
      resource_type: 'escrow_payment',
      resource_id: saved.id,
      metadata: { agreement_id, milestone_id, amount, method },
    });

    return saved;
  }

  async listPayments(params: {
    organization_id: string;
    agreement_id?: string;
    milestone_id?: string;
    status?: PaymentStatus;
  }): Promise<EscrowPayment[]> {
    const { organization_id, agreement_id, milestone_id, status } = params;
    const where: Record<string, any> = { organization_id };
    if (agreement_id) where.agreement_id = agreement_id;
    if (milestone_id) where.milestone_id = milestone_id;
    if (status) where.status = status;
    return this.paymentRepository.find({ where, order: { created_at: 'DESC' } });
  }

  /* ------------------------------------------------------------- Smart contracts */

  async deploySmartContract(params: {
    organization_id: string;
    agreement_id?: string;
    network: string;
    contract_address: string;
    deployment_tx?: string;
    abi?: Record<string, any>;
    constructor_args?: Record<string, any>;
    actor_user_id?: string;
  }): Promise<SmartContractDeployment> {
    const {
      organization_id,
      agreement_id,
      network,
      contract_address,
      deployment_tx,
      abi,
      constructor_args,
      actor_user_id,
    } = params;

    const existing = await this.deploymentRepository.findOne({
      where: { organization_id, contract_address },
    });
    if (existing) throw new ConflictException('Contract address already registered');

    const created = this.deploymentRepository.create({
      organization_id,
      agreement_id: agreement_id || null,
      network,
      contract_address,
      deployment_tx: deployment_tx || null,
      abi: abi || null,
      constructor_args: constructor_args || null,
      status: 'deployed',
      deployed_at: new Date(),
    });
    const saved = await this.deploymentRepository.save(created);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'escrow.contract.deploy',
      resource_type: 'escrow_smart_contract_deployment',
      resource_id: saved.id,
      metadata: { network, contract_address, agreement_id },
    });

    return saved;
  }

  async listDeployments(organization_id: string): Promise<SmartContractDeployment[]> {
    return this.deploymentRepository.find({
      where: { organization_id },
      order: { created_at: 'DESC' },
    });
  }

  /* ------------------------------------------------------------- Verifications */

  async listVerifications(params: {
    organization_id: string;
    agreement_id?: string;
    shipment_id?: string;
    status?: VerificationStatus;
  }): Promise<DeliveryVerification[]> {
    const { organization_id, agreement_id, shipment_id, status } = params;
    const where: Record<string, any> = { organization_id };
    if (agreement_id) where.agreement_id = agreement_id;
    if (shipment_id) where.shipment_id = shipment_id;
    if (status) where.status = status;
    return this.verificationRepository.find({ where, order: { created_at: 'DESC' } });
  }

  /* ------------------------------------------------------------- Metrics */

  async getMetrics(organization_id: string): Promise<{
    total_agreements: number;
    by_status: Record<string, number>;
    total_escrowed: number;
    total_released: number;
    total_disputed: number;
    pending_milestones: number;
  }> {
    const [total, byStatusRows, pendingMilestones] = await Promise.all([
      this.agreementRepository.count({ where: { organization_id } }),
      this.agreementRepository.query(
        `SELECT status, count(*) as cnt, sum(total_amount) as amt FROM escrow_agreements WHERE organization_id = $1 GROUP BY status`,
        [organization_id],
      ),
      this.milestoneRepository.count({
        where: { organization_id, status: 'pending' },
      }),
    ]);

    const by_status: Record<string, number> = {};
    let total_escrowed = 0;
    let total_released = 0;
    let total_disputed = 0;

    for (const row of byStatusRows) {
      by_status[row.status] = Number(row.cnt);
      const amt = Number(row.amt || 0);
      if (row.status === 'open' || row.status === 'funded') total_escrowed += amt;
      if (row.status === 'partially_released' || row.status === 'released') total_released += amt;
      if (row.status === 'disputed') total_disputed += amt;
    }

    return {
      total_agreements: total,
      by_status,
      total_escrowed: Math.round(total_escrowed * 100) / 100,
      total_released: Math.round(total_released * 100) / 100,
      total_disputed: Math.round(total_disputed * 100) / 100,
      pending_milestones: pendingMilestones,
    };
  }
}
