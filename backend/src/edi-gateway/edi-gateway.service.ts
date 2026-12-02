import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';

import {
  EdiTradingPartner,
  EdiTransaction,
  EdiAcknowledgment,
  EdiMessage,
  EdiStandard,
  EdiTransactionType,
  EdiTransactionDirection,
  EdiTransactionStatus,
  EdiMessageStatus,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

interface CreatePartnerDto {
  partner_code: string;
  partner_name: string;
  standard: EdiStandard;
  sender_id?: string;
  receiver_id?: string;
  x12?: Record<string, any>;
  edifact?: Record<string, any>;
  communication?: Record<string, any>;
  supported_transaction_types?: EdiTransactionType[];
  is_primary?: boolean;
  metadata?: Record<string, any>;
}

interface ParseResult {
  control_number: string | null;
  functional_group_id: string | null;
  transaction_set_id: string | null;
  business_data: Record<string, any>;
  validation_errors: Array<{ field: string; code: string; message: string; segment?: string }>;
}

interface CreateTransactionDto {
  partner_id?: string;
  standard: EdiStandard;
  transaction_type: EdiTransactionType;
  direction: EdiTransactionDirection;
  raw_payload?: string;
  related_po_id?: string;
  related_invoice_id?: string;
  related_asn_id?: string;
  business_data?: Record<string, any>;
  metadata?: Record<string, any>;
}

@Injectable()
export class EdiGatewayService {
  private readonly logger = new Logger(EdiGatewayService.name);

  constructor(
    @InjectRepository(EdiTradingPartner)
    private readonly partnerRepo: Repository<EdiTradingPartner>,
    @InjectRepository(EdiTransaction)
    private readonly transactionRepo: Repository<EdiTransaction>,
    @InjectRepository(EdiAcknowledgment)
    private readonly acknowledgmentRepo: Repository<EdiAcknowledgment>,
    @InjectRepository(EdiMessage)
    private readonly messageRepo: Repository<EdiMessage>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(TaxInvoice)
    private readonly invoiceRepo: Repository<TaxInvoice>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getPartners(organizationId: string): Promise<EdiTradingPartner[]> {
    return this.partnerRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createPartner(organizationId: string, userId: string, data: CreatePartnerDto): Promise<EdiTradingPartner> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    if (data.is_primary) {
      await this.partnerRepo.update(
        { organization_id: organizationId, is_primary: true },
        { is_primary: false },
      );
    }

    const partner = this.partnerRepo.create({
      organization_id: organizationId,
      ...data,
      supported_transaction_types: data.supported_transaction_types || [],
    });

    const saved = await this.partnerRepo.save(partner);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'edi_partner_created',
      resource_type: 'edi_trading_partner',
      resource_id: saved.id,
      metadata: { partner_code: data.partner_code, standard: data.standard, partner_name: data.partner_name },
    });

    return saved;
  }

  async getPartner(organizationId: string, partnerId: string): Promise<EdiTradingPartner> {
    const partner = await this.partnerRepo.findOne({
      where: { id: partnerId, organization_id: organizationId },
    });
    if (!partner) throw new NotFoundException('EDI trading partner not found');
    return partner;
  }

  async updatePartner(
    organizationId: string,
    partnerId: string,
    userId: string,
    data: Partial<CreatePartnerDto>,
  ): Promise<EdiTradingPartner> {
    const partner = await this.getPartner(organizationId, partnerId);

    if (data.is_primary) {
      await this.partnerRepo.update(
        { organization_id: organizationId, is_primary: true },
        { is_primary: false },
      );
    }

    Object.assign(partner, data);
    const saved = await this.partnerRepo.save(partner);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'edi_partner_updated',
      resource_type: 'edi_trading_partner',
      resource_id: partnerId,
      metadata: { fields_updated: Object.keys(data) },
    });

    return saved;
  }

  async deletePartner(organizationId: string, partnerId: string, userId: string): Promise<void> {
    const partner = await this.getPartner(organizationId, partnerId);
    await this.partnerRepo.remove(partner);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'edi_partner_deleted',
      resource_type: 'edi_trading_partner',
      resource_id: partnerId,
    });
  }

  async getTransactions(
    organizationId: string,
    filters?: {
      status?: EdiTransactionStatus;
      transaction_type?: EdiTransactionType;
      direction?: EdiTransactionDirection;
      partner_id?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: EdiTransaction[]; total: number }> {
    const qb = this.transactionRepo
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.partner', 'p')
      .where('t.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('t.status = :status', { status: filters.status });
    if (filters?.transaction_type) qb.andWhere('t.transaction_type = :type', { type: filters.transaction_type });
    if (filters?.direction) qb.andWhere('t.direction = :direction', { direction: filters.direction });
    if (filters?.partner_id) qb.andWhere('t.partner_id = :partnerId', { partnerId: filters.partner_id });

    const total = await qb.getCount();
    qb.orderBy('t.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async getTransaction(organizationId: string, transactionId: string): Promise<EdiTransaction> {
    const txn = await this.transactionRepo.findOne({
      where: { id: transactionId, organization_id: organizationId },
      relations: ['partner', 'acknowledgments'],
    });
    if (!txn) throw new NotFoundException('EDI transaction not found');
    return txn;
  }

  async createTransaction(
    organizationId: string,
    userId: string,
    data: CreateTransactionDto,
  ): Promise<EdiTransaction> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });

    let partner: EdiTradingPartner | null = null;
    if (data.partner_id) {
      partner = await this.partnerRepo.findOne({
        where: { id: data.partner_id, organization_id: organizationId },
      });
      if (!partner) throw new NotFoundException('Trading partner not found');
    }

    let control_number: string | null = null;
    let parsed: Record<string, any> | undefined;
    let validation_errors: Array<{ field: string; code: string; message: string; segment?: string }> = [];
    let business_data = data.business_data || {};

    if (data.raw_payload) {
      const result = this.parseEdiPayload(data.raw_payload, data.standard, data.transaction_type);
      control_number = result.control_number;
      parsed = result.business_data;
      validation_errors = result.validation_errors;
      business_data = { ...business_data, ...parsed };
    }

    const transaction = this.transactionRepo.create({
      organization_id: organizationId,
      partner_id: data.partner_id ?? null,
      standard: data.standard,
      transaction_type: data.transaction_type,
      direction: data.direction,
      control_number,
      raw_payload: data.raw_payload ?? null,
      parsed_payload: parsed,
      validation_errors: validation_errors.length > 0 ? validation_errors : null,
      business_data,
      related_po_id: data.related_po_id ?? null,
      related_invoice_id: data.related_invoice_id ?? null,
      related_asn_id: data.related_asn_id ?? null,
      status: validation_errors.length > 0 ? EdiTransactionStatus.ERROR : EdiTransactionStatus.RECEIVED,
      metadata: data.metadata,
    });

    const saved = await this.transactionRepo.save(transaction);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'edi_transaction_created',
      resource_type: 'edi_transaction',
      resource_id: saved.id,
      metadata: { transaction_type: data.transaction_type, direction: data.direction, control_number },
    });

    this.eventEmitter.emit('edi.transaction.created', { transaction: saved, organizationId });

    return saved;
  }

  async acknowledgeTransaction(
    organizationId: string,
    transactionId: string,
    userId: string,
    data: { ack_code: string; status: 'accepted' | 'accepted_with_errors' | 'rejected'; ack_description?: string; rejected_segments?: Array<{ segment: string; position: number; code: string; message: string }> },
  ): Promise<EdiAcknowledgment> {
    const transaction = await this.getTransaction(organizationId, transactionId);

    const ack = this.acknowledgmentRepo.create({
      organization_id: organizationId,
      transaction_id: transactionId,
      ack_code: data.ack_code,
      ack_description: data.ack_description,
      status: data.status,
      rejected_segments: data.rejected_segments,
      raw_ack: this.generateAckEdi(transaction, data.ack_code, data.status),
      metadata: { acknowledged_by: userId },
    });

    const saved = await this.acknowledgmentRepo.save(ack);

    transaction.acknowledgment_id = saved.id;
    transaction.status = data.status === 'rejected' ? EdiTransactionStatus.REJECTED : EdiTransactionStatus.ACCEPTED;
    transaction.processed_at = new Date();
    transaction.processed_by = userId;
    await this.transactionRepo.save(transaction);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'edi_transaction_acknowledged',
      resource_type: 'edi_acknowledgment',
      resource_id: saved.id,
      metadata: { transaction_id: transactionId, ack_code: data.ack_code, status: data.status },
    });

    this.eventEmitter.emit('edi.transaction.acknowledged', { acknowledgment: saved, transaction, organizationId });

    return saved;
  }

  async getMessages(
    organizationId: string,
    filters?: { status?: EdiMessageStatus; partner_id?: string; limit?: number; offset?: number },
  ): Promise<{ data: EdiMessage[]; total: number }> {
    const qb = this.messageRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.partner', 'p')
      .where('m.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('m.status = :status', { status: filters.status });
    if (filters?.partner_id) qb.andWhere('m.partner_id = :partnerId', { partnerId: filters.partner_id });

    const total = await qb.getCount();
    qb.orderBy('m.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async createMessage(
    organizationId: string,
    userId: string,
    data: {
      partner_id?: string;
      standard: EdiStandard;
      message_reference?: string;
      content: string;
      transport_details?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<EdiMessage> {
    const message = this.messageRepo.create({
      organization_id: organizationId,
      partner_id: data.partner_id ?? null,
      standard: data.standard,
      message_reference: data.message_reference,
      content: data.content,
      status: EdiMessageStatus.PENDING,
      transport_details: data.transport_details,
      metadata: data.metadata,
    });

    const saved = await this.messageRepo.save(message);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'edi_message_created',
      resource_type: 'edi_message',
      resource_id: saved.id,
      metadata: { message_reference: data.message_reference, standard: data.standard },
    });

    return saved;
  }

  async getDashboard(organizationId: string): Promise<any> {
    const [partners, transactions, messages] = await Promise.all([
      this.partnerRepo.find({ where: { organization_id: organizationId } }),
      this.transactionRepo.find({ where: { organization_id: organizationId } }),
      this.messageRepo.find({ where: { organization_id: organizationId } }),
    ]);

    const byStatus: Record<string, number> = {};
    for (const t of transactions) {
      byStatus[t.status] = (byStatus[t.status] || 0) + 1;
    }

    const byType: Record<string, number> = {};
    for (const t of transactions) {
      byType[t.transaction_type] = (byType[t.transaction_type] || 0) + 1;
    }

    const pendingMessages = messages.filter((m) => m.status === EdiMessageStatus.PENDING).length;
    const failedMessages = messages.filter((m) => m.status === EdiMessageStatus.FAILED).length;

    const recent = transactions
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 10);

    return {
      total_partners: partners.length,
      active_partners: partners.filter((p) => p.is_active).length,
      total_transactions: transactions.length,
      inbound: transactions.filter((t) => t.direction === EdiTransactionDirection.INBOUND).length,
      outbound: transactions.filter((t) => t.direction === EdiTransactionDirection.OUTBOUND).length,
      pending_messages: pendingMessages,
      failed_messages: failedMessages,
      by_status: byStatus,
      by_type: byType,
      recent,
    };
  }

  private parseEdiPayload(raw: string, standard: EdiStandard, type: EdiTransactionType): ParseResult {
    const errors: Array<{ field: string; code: string; message: string; segment?: string }> = [];
    const business_data: Record<string, any> = {};
    let control_number: string | null = null;
    let functional_group_id: string | null = null;
    let transaction_set_id: string | null = null;

    const lines = raw.split(/\r?\n/).filter(Boolean);

    if (standard === EdiStandard.X12) {
      for (const line of lines) {
        const segments = line.split('*');
        const segId = segments[0];

        if (segId === 'ISA') {
          control_number = segments[segments.length - 1]?.slice(-9) || null;
        } else if (segId === 'GS') {
          functional_group_id = segments[segments.length - 1] || null;
        } else if (segId === 'ST') {
          transaction_set_id = segments[1] || null;
        } else if (segId === 'PO1' && type === EdiTransactionType.PURCHASE_ORDER) {
          business_data['line_items'] = (business_data['line_items'] || 0) + 1;
        } else if (segId === 'BEG' && type === EdiTransactionType.PURCHASE_ORDER) {
          business_data['po_number'] = segments[3] || null;
          business_data['po_type'] = segments[1] || null;
        } else if (segId === 'BIG' && type === EdiTransactionType.INVOICE) {
          business_data['invoice_number'] = segments[3] || null;
          business_data['invoice_date'] = segments[4] || null;
        }
      }
    } else if (standard === EdiStandard.EDIFACT) {
      for (const line of lines) {
        const segments = line.split('+');
        const segId = segments[0];

        if (segId === 'UNB') {
          control_number = segments[segments.length - 1] || null;
        } else if (segId === 'UNG') {
          functional_group_id = segments[segments.length - 1] || null;
        } else if (segId === 'UNH') {
          transaction_set_id = segments[1] || null;
        } else if (segId === 'BGM' && type === EdiTransactionType.PURCHASE_ORDER) {
          business_data['po_number'] = segments[segments.length - 1] || null;
        } else if (segId === 'BGM' && type === EdiTransactionType.INVOICE) {
          business_data['invoice_number'] = segments[segments.length - 1] || null;
        }
      }
    }

    if (!control_number) {
      errors.push({ field: 'control_number', code: 'MISSING_CONTROL_NUMBER', message: 'Interchange control number not found', segment: 'ISA/UNB' });
    }

    return { control_number, functional_group_id, transaction_set_id, business_data, validation_errors: errors };
  }

  private generateAckEdi(transaction: EdiTransaction, ack_code: string, status: string): string {
    const senderId = (transaction.partner?.sender_id ?? 'INDNET').padEnd(15);
    const receiverId = (transaction.partner?.receiver_id ?? 'PARTNER').padEnd(15);
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 6);
    const timeStr = now.toISOString().slice(11, 13) + now.toISOString().slice(14, 16);
    const ctrlNum = transaction.control_number ?? '000000001';
    const txnSetId = transaction.transaction_set_id ?? '0001';

    if (transaction.standard === EdiStandard.X12) {
      return `ISA*00*          *00*          *ZZ*${senderId}*ZZ*${receiverId}*${dateStr}*${timeStr}*^*00501*${ctrlNum}*0*>~GS*FA*INDNET*PARTNER*${now.toISOString().slice(0, 10)}*${now.toISOString().slice(11, 19)}*${ctrlNum}*X*005010~ST*997*${txnSetId}~AK1*${transaction.transaction_type}*${ctrlNum}~AK9*${ack_code}*1*1~SE*6*${txnSetId}~GE*1*${ctrlNum}~IEA*1*${ctrlNum}~`;
    }
    return `UNB+UNOC:3+INDNET+PARTNER+${now.toISOString().slice(0, 10)}:1111+${ctrlNum}~UNG+CONTR+INDNET+PARTNER+${now.toISOString().slice(0, 10)}:1111+${ctrlNum}+UN+D:03B~UNH+1+CONTRL:D:03B:UN~UNS+S~CI+INVOIC~CI+ORDERS~UCE+1~UNT*2*1~UNE*1*${ctrlNum}~UNZ*1*${ctrlNum}~`;
  }
}
