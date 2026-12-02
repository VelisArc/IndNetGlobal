import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { EdiTradingPartner } from './entities/edi-trading-partner.entity';
import { EdiInterchange, EdiDirection, EdiInterchangeStatus } from './entities/edi-interchange.entity';
import { EdiTransactionSet } from './entities/edi-transaction-set.entity';
import { EdiSegment } from './entities/edi-segment.entity';
import { EdiMessage } from './entities/edi-message.entity';
import { EdiAcknowledgment, EdiAckStatus } from './entities/edi-acknowledgment.entity';
import { EdiMapping, EdiMappingStatus } from './entities/edi-mapping.entity';
import { EdiTranslationJob } from './entities/edi-translation-job.entity';
import { EdiMailbox } from './entities/edi-mailbox.entity';
import { EdiX12ParserService } from './services/edi-x12-parser.service';
import { EdiEdifactParserService } from './services/edi-edifact-parser.service';
import { EdiTranslatorService } from './services/edi-translator.service';
import { EdiTransportService } from './services/edi-transport.service';
import { EdiAcknowledgmentService } from './services/edi-acknowledgment.service';
import { EdiValidationService } from './services/edi-validation.service';
import { EdiMappingService } from './services/edi-mapping.service';
import { AuditService } from '../audit/audit.service';

export type EdiCreatePartnerDto = {
  partner_id: string;
  partner_name: string;
  gln?: string;
  duns?: string;
  vat_number?: string;
  role?: 'BUYER' | 'SELLER' | 'BOTH' | 'LOGISTICS' | 'BANK';
  standard?: 'X12' | 'EDIFACT' | 'TRADACOMS';
  protocol?: 'AS2' | 'SFTP' | 'FTP' | 'HTTPS' | 'FILE' | 'EMAIL';
  host?: string;
  port?: number;
  username?: string;
  password?: string;
  as2_from?: string;
  as2_to?: string;
  as2_mdn_requested?: boolean;
  as2_mdn_signed?: boolean;
  notes?: string;
};

export type EdiUpdatePartnerDto = Partial<EdiCreatePartnerDto>;

export type EdiParseInboundDto = {
  partner_id?: string;
  standard: 'X12' | 'EDIFACT' | 'TRADACOMS';
  payload: string;
  direction?: 'INBOUND';
};

export type EdiGenerateOutboundDto = {
  partner_id: string;
  transaction_type: string;
  standard: 'X12' | 'EDIFACT' | 'TRADACOMS';
  data: Record<string, any>;
  mapping_id?: string;
};

export type EdiTransactionSummary = {
  id: string;
  transaction_id: string;
  transaction_type: string;
  reference_number: string | null;
  status: string;
  created_at: Date;
};

@Injectable()
export class EdiService {
  private readonly logger = new Logger(EdiService.name);

  constructor(
    @InjectRepository(EdiTradingPartner)
    private readonly partnerRepo: Repository<EdiTradingPartner>,
    @InjectRepository(EdiInterchange)
    private readonly interchangeRepo: Repository<EdiInterchange>,
    @InjectRepository(EdiTransactionSet)
    private readonly transactionSetRepo: Repository<EdiTransactionSet>,
    @InjectRepository(EdiSegment)
    private readonly segmentRepo: Repository<EdiSegment>,
    @InjectRepository(EdiMessage)
    private readonly messageRepo: Repository<EdiMessage>,
    @InjectRepository(EdiAcknowledgment)
    private readonly acknowledgmentRepo: Repository<EdiAcknowledgment>,
    @InjectRepository(EdiMapping)
    private readonly mappingRepo: Repository<EdiMapping>,
    @InjectRepository(EdiTranslationJob)
    private readonly translationJobRepo: Repository<EdiTranslationJob>,
    @InjectRepository(EdiMailbox)
    private readonly mailboxRepo: Repository<EdiMailbox>,
    private readonly dataSource: DataSource,
    private readonly x12Parser: EdiX12ParserService,
    private readonly edifactParser: EdiEdifactParserService,
    private readonly translator: EdiTranslatorService,
    private readonly transport: EdiTransportService,
    private readonly acknowledgmentService: EdiAcknowledgmentService,
    private readonly validation: EdiValidationService,
    private readonly mappingService: EdiMappingService,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  // ------------------------------------------------------------------
  // Trading Partner management
  // ------------------------------------------------------------------

  async listPartners(
    orgId: string,
    { page = 1, limit = 20, status, standard, role, protocol }: any = {},
  ) {
    const where: any = { organization_id: orgId };
    if (status) where.status = status;
    if (standard) where.standard = standard;
    if (role) where.role = role;
    if (protocol) where.protocol = protocol;
    const take = Math.min(Number(limit), 100);
    const skip = (Math.max(Number(page), 1) - 1) * take;
    const [items, total] = await this.partnerRepo.findAndCount({
      where,
      order: { updated_at: 'DESC' },
      take,
      skip,
    });
    return { data: items, total, page: Number(page), limit: take };
  }

  async getPartner(orgId: string, id: string) {
    const partner = await this.partnerRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!partner) throw new NotFoundException('Trading partner not found');
    return partner;
  }

  async getPartnerByPartnerId(orgId: string, partnerId: string) {
    const partner = await this.partnerRepo.findOne({
      where: { partner_id: partnerId, organization_id: orgId },
    });
    if (!partner) throw new NotFoundException('Trading partner not found');
    return partner;
  }

  async createPartner(actor: { id: string; organization_id: string }, dto: EdiCreatePartnerDto) {
    const existing = await this.partnerRepo.findOne({
      where: { partner_id: dto.partner_id, organization_id: actor.organization_id },
    });
    if (existing) throw new BadRequestException('Partner ID already exists');

    const partner = this.partnerRepo.create({
      ...dto,
      organization_id: actor.organization_id,
      role: dto.role ?? 'BOTH',
      standard: dto.standard ?? 'X12',
      protocol: dto.protocol ?? 'AS2',
      as2_mdn_requested: dto.as2_mdn_requested ?? false,
      as2_mdn_signed: dto.as2_mdn_signed ?? true,
      message_count: 0,
      error_count: 0,
      status: 'ACTIVE',
    });
    const saved = await this.partnerRepo.save(partner);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'edi.partner.create',
      resource_type: 'edi_trading_partner',
      resource_id: saved.id,
      metadata: { partner_id: saved.partner_id, standard: saved.standard },
    });

    return saved;
  }

  async updatePartner(
    orgId: string,
    actorId: string,
    id: string,
    dto: EdiUpdatePartnerDto,
  ) {
    const partner = await this.getPartner(orgId, id);
    // Never expose decrypted password on update; only allow setting a new one.
    const { password, ...rest } = dto as any;
    Object.assign(partner, rest);
    if (password) {
      (partner as any).encrypted_password = password; // service layer encrypts in transport
    }
    const saved = await this.partnerRepo.save(partner);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'edi.partner.update',
      resource_type: 'edi_trading_partner',
      resource_id: saved.id,
      metadata: { partner_id: saved.partner_id },
    });

    return saved;
  }

  async deletePartner(orgId: string, actorId: string, id: string) {
    const partner = await this.getPartner(orgId, id);
    await this.partnerRepo.remove(partner);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'edi.partner.delete',
      resource_type: 'edi_trading_partner',
      resource_id: id,
      metadata: { partner_id: partner.partner_id },
    });

    return { deleted: true };
  }

  async getPartnerStats(orgId: string, partnerId: string) {
    const partner = await this.getPartner(orgId, partnerId);
    const interchanges = await this.interchangeRepo.find({
      where: { organizationId: orgId, partnerId: partner.id },
    });
    const sent = interchanges.filter((i) => i.direction === EdiDirection.OUTBOUND).length;
    const received = interchanges.filter((i) => i.direction === EdiDirection.INBOUND).length;
    const errored = interchanges.filter((i) => i.status === EdiInterchangeStatus.FAILED).length;
    return {
      partner_id: partner.partner_id,
      partner_name: partner.partner_name,
      status: partner.status,
      standard: partner.standard,
      protocol: partner.protocol,
      message_count: partner.message_count,
      error_count: partner.error_count,
      interchanges: interchanges.length,
      sent,
      received,
      errored,
      last_activity: partner.updated_at,
    };
  }

  // ------------------------------------------------------------------
  // Inbound parsing
  // ------------------------------------------------------------------

  async parseInbound(
    actor: { id: string; organization_id: string },
    dto: EdiParseInboundDto,
  ) {
    const orgId = actor.organization_id;
    let partner: EdiTradingPartner | null = null;
    if (dto.partner_id) {
      partner = await this.getPartnerByPartnerId(orgId, dto.partner_id);
    }

    const standard = dto.standard;
    let parsed: any;
    try {
      if (standard === 'X12') {
        parsed = this.x12Parser.parse(dto.payload);
      } else if (standard === 'EDIFACT') {
        parsed = this.edifactParser.parse(dto.payload);
      } else {
        throw new BadRequestException(`Unsupported EDI standard: ${standard}`);
      }
    } catch (error) {
      // Persist the failed interchange for audit/repair
      const interchange = this.interchangeRepo.create({
        organizationId: orgId,
        partnerId: partner?.id ?? '',
        direction: EdiDirection.INBOUND,
        protocol: standard.toLowerCase(),
        controlNumber: `FAIL-${Date.now()}`,
        senderId: 'UNKNOWN',
        receiverId: 'UNKNOWN',
        senderQualifier: 'ZZ',
        receiverQualifier: 'ZZ',
        rawPayload: dto.payload,
        status: EdiInterchangeStatus.FAILED,
        errorMessage: (error as Error).message,
        createdBy: actor.id,
      });
      await this.interchangeRepo.save(interchange);

      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actor.id,
        action: 'edi.parse.error',
        resource_type: 'edi_interchange',
        resource_id: interchange.id,
        metadata: { standard, error: (error as Error).message },
      });

      throw new BadRequestException(
        `EDI parse failed: ${(error as Error).message}`,
      );
    }

    return this.persistInterchange(orgId, actor.id, partner, dto.payload, parsed);
  }

  private async persistInterchange(
    orgId: string,
    actorId: string,
    partner: EdiTradingPartner | null,
    rawPayload: string,
    parsed: any,
  ) {
    const interchange = this.interchangeRepo.create({
      organizationId: orgId,
      partnerId: partner?.id ?? '',
      direction: EdiDirection.INBOUND,
      protocol: String(parsed.standard || 'x12').toLowerCase(),
      controlNumber: parsed.interchange.control_id,
      senderId: parsed.interchange.sender_id || 'UNKNOWN',
      receiverId: parsed.interchange.receiver_id || 'UNKNOWN',
      senderQualifier: parsed.interchange.sender_qualifier || 'ZZ',
      receiverQualifier: parsed.interchange.receiver_qualifier || 'ZZ',
      rawPayload,
      functionalGroups: [
        {
          id: parsed.interchange.control_id,
          controlNumber: parsed.interchange.control_id,
          transactionCount: parsed.transactions.length,
          status: 'processed',
        },
      ],
      status: EdiInterchangeStatus.PROCESSED,
      receivedAt: new Date(),
      processedAt: new Date(),
      createdBy: actorId,
    });
    const savedInterchange = await this.interchangeRepo.save(interchange);

    const transactionSets: any[] = [];
    for (const tx of parsed.transactions) {
      const transactionSet = this.transactionSetRepo.create({
        organization_id: orgId,
        interchange_id: savedInterchange.id,
        transaction_id: tx.control_number,
        transaction_type: tx.transaction_type,
        reference_number: tx.reference_number,
        status: 'PARSED',
        segments: tx.segments,
        parsed_data: tx.parsed_data,
        acknowledgment_required: tx.acknowledgment_required ?? true,
      });
      const savedTx = await this.transactionSetRepo.save(transactionSet);

      // Persist segments
      const segments = (tx.segments || []).map((seg: any, idx: number) =>
        this.segmentRepo.create({
          organizationId: orgId,
          transactionId: savedTx.id,
          segmentId: seg.code,
          segmentOrder: idx,
          elements: Array.isArray(seg.elements)
            ? seg.elements.map((value: any, pos: number) => ({
                position: pos + 1,
                value: String(value ?? ''),
              }))
            : null,
        }),
      );
      if (segments.length) await this.segmentRepo.save(segments);

      transactionSets.push(savedTx);
    }

    // Update partner stats
    if (partner) {
      partner.message_count = (partner.message_count || 0) + 1;
      partner.updated_at = new Date();
      await this.partnerRepo.save(partner);
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'edi.parse.inbound',
      resource_type: 'edi_interchange',
      resource_id: savedInterchange.id,
      metadata: {
        interchange_id: savedInterchange.controlNumber,
        standard: parsed.standard,
        transaction_count: transactionSets.length,
        partner_id: partner?.partner_id,
      },
    });

    return {
      interchange: savedInterchange,
      transactions: transactionSets,
    };
  }

  // ------------------------------------------------------------------
  // Outbound generation
  // ------------------------------------------------------------------

  async generateOutbound(
    actor: { id: string; organization_id: string },
    dto: EdiGenerateOutboundDto,
  ) {
    const orgId = actor.organization_id;
    const partner = await this.getPartnerByPartnerId(orgId, dto.partner_id);

    const mapping = dto.mapping_id
      ? await this.mappingRepo.findOne({ where: { id: dto.mapping_id, organizationId: orgId } })
      : await this.mappingService.getDefaultMapping(orgId, dto.transaction_type, 'OUTBOUND');

    const generated = await this.translator.toEdi({
      standard: partner.standard as any,
      transaction_type: dto.transaction_type,
      data: dto.data,
      mapping,
      partner,
    });

    // Validate before emitting
    const validation = await this.validation.validateEdi(generated.edi, partner.standard as any);
    if (!validation.valid) {
      throw new BadRequestException(`Generated EDI failed validation: ${validation.errors.join(', ')}`);
    }

    // Persist outbound interchange
    const interchange = this.interchangeRepo.create({
      organizationId: orgId,
      partnerId: partner.id,
      direction: EdiDirection.OUTBOUND,
      protocol: String(partner.protocol || 'as2').toLowerCase(),
      controlNumber: generated.interchange.control_id,
      senderId: generated.interchange.sender_id || 'INETGLOBAL',
      receiverId: generated.interchange.receiver_id || partner.partner_id,
      senderQualifier: generated.interchange.sender_qualifier || 'ZZ',
      receiverQualifier: generated.interchange.receiver_qualifier || 'ZZ',
      rawPayload: generated.edi,
      functionalGroups: [
        {
          id: generated.interchange.control_id,
          controlNumber: generated.interchange.control_id,
          transactionCount: generated.transactions.length,
          status: 'processed',
        },
      ],
      status: EdiInterchangeStatus.PROCESSED,
      processedAt: new Date(),
      createdBy: actor.id,
    });
    const savedInterchange = await this.interchangeRepo.save(interchange);

    for (const tx of generated.transactions) {
      const transactionSet = this.transactionSetRepo.create({
        organization_id: orgId,
        interchange_id: savedInterchange.id,
        transaction_id: tx.control_number,
        transaction_type: tx.transaction_type as any,
        reference_number: tx.reference_number ?? undefined,
        status: 'PARSED',
        segments: tx.segments.map((seg: any, idx: number) => ({
          id: `${tx.control_number}-${idx}`,
          code: seg.code,
          elements: seg.elements,
        })),
        parsed_data: tx.parsed_data,
        acknowledgment_required: true,
      });
      await this.transactionSetRepo.save(transactionSet);
    }

    // Create outbound message for transport
    const message = this.messageRepo.create({
      organization_id: orgId,
      partner_id: partner.id,
      message_control_id: generated.interchange.control_id,
      direction: 'OUTBOUND',
      status: 'QUEUED',
      protocol: partner.protocol,
      payload: generated.edi,
      max_attempts: 3,
    });
    await this.messageRepo.save(message);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'edi.generate.outbound',
      resource_type: 'edi_interchange',
      resource_id: savedInterchange.id,
      metadata: {
        interchange_id: savedInterchange.controlNumber,
        standard: partner.standard,
        transaction_type: dto.transaction_type,
        partner_id: partner.partner_id,
      },
    });

    return {
      interchange: savedInterchange,
      message,
      edi: generated.edi,
    };
  }

  // ------------------------------------------------------------------
  // Translation EDI <-> Domain
  // ------------------------------------------------------------------

  async translateToDomain(
    orgId: string,
    transactionSetId: string,
  ) {
    const tx = await this.transactionSetRepo.findOne({
      where: { id: transactionSetId, organization_id: orgId },
      relations: ['interchange'],
    });
    if (!tx) throw new NotFoundException('Transaction set not found');

    const job = this.translationJobRepo.create({
      organization_id: orgId,
      transaction_set_id: tx.id,
      direction: 'EDI_TO_DOMAIN',
      source_entity_type: 'edi_transaction_set',
      source_entity_id: tx.id,
      status: 'PROCESSING',
      input_data: { transaction_set_id: tx.id },
    });
    const savedJob = await this.translationJobRepo.save(job);

    try {
      const result = await this.translator.toDomain({
        standard: (tx.interchange?.protocol?.toUpperCase() || 'X12') as any,
        transaction_type: tx.transaction_type,
        parsed_data: tx.parsed_data || {},
        segments: tx.segments || [],
      });

      tx.status = 'TRANSLATED';
      tx.mapped_entity_type = result.entity_type;
      tx.mapped_entity_id = result.entity_id;
      await this.transactionSetRepo.save(tx);

      savedJob.status = 'COMPLETED';
      savedJob.output_data = result.domain_data;
      await this.translationJobRepo.save(savedJob);

      return { transaction_set: tx, translation: result };
    } catch (error) {
      tx.status = 'ERRORED';
      await this.transactionSetRepo.save(tx);

      savedJob.status = 'FAILED';
      savedJob.error_message = (error as Error).message;
      await this.translationJobRepo.save(savedJob);
      throw error;
    }
  }

  async translateToDomainBatch(orgId: string, interchangeId: string) {
    const transactions = await this.transactionSetRepo.find({
      where: { interchange_id: interchangeId, organization_id: orgId },
    });
    const results = [];
    for (const tx of transactions) {
      try {
        const result = await this.translateToDomain(orgId, tx.id);
        results.push({ transaction_id: tx.transaction_id, status: 'completed', result });
      } catch (error) {
        results.push({
          transaction_id: tx.transaction_id,
          status: 'failed',
          error: (error as Error).message,
        });
      }
    }
    return { interchange_id: interchangeId, results };
  }

  // ------------------------------------------------------------------
  // Acknowledgment generation
  // ------------------------------------------------------------------

  async generateAcknowledgment(
    orgId: string,
    actorId: string,
    interchangeId: string,
    result: 'A' | 'E' | 'R' | 'P' = 'A',
    note?: string,
  ) {
    const interchange = await this.interchangeRepo.findOne({
      where: { id: interchangeId, organizationId: orgId },
    });
    if (!interchange) throw new NotFoundException('Interchange not found');

    const txSets = await this.transactionSetRepo.find({
      where: { interchange_id: interchangeId, organization_id: orgId },
    });
    const ack = await this.acknowledgmentService.generateFunctionalAck({
      organization_id: orgId,
      original_interchange_id: interchangeId,
      partner_id: interchange.partnerId,
      standard: (interchange.protocol || 'X12').toUpperCase() as any,
      result,
      note,
      transactions: txSets.map((t) => ({
        id: t.id,
        transaction_id: t.transaction_id,
        transaction_type: t.transaction_type,
        reference_number: t.reference_number ?? null,
        status: t.status,
        validation_errors: t.validation_errors,
      })),
    });

    interchange.ackSent = true;
    interchange.status = EdiInterchangeStatus.ACKNOWLEDGED;
    await this.interchangeRepo.save(interchange);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'edi.ack.generate',
      resource_type: 'edi_acknowledgment',
      resource_id: ack.id,
      metadata: { ack_type: ack.ack_type, result, original_interchange_id: interchangeId },
    });

    return ack;
  }

  async listAcknowledgments(
    orgId: string,
    { page = 1, limit = 20, ack_type, status }: any = {},
  ) {
    const where: any = { organizationId: orgId };
    if (ack_type) where.ackType = ack_type;
    if (status) where.status = status;
    const take = Math.min(Number(limit), 100);
    const skip = (Math.max(Number(page), 1) - 1) * take;
    const [items, total] = await this.acknowledgmentRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      take,
      skip,
    });
    return { items, total, page: Number(page), limit: take };
  }

  // ------------------------------------------------------------------
  // Messages / transport
  // ------------------------------------------------------------------

  async listMessages(
    orgId: string,
    { page = 1, limit = 20, direction, status, protocol }: any = {},
  ) {
    const where: any = { organization_id: orgId };
    if (direction) where.direction = direction;
    if (status) where.status = status;
    if (protocol) where.protocol = protocol;
    const take = Math.min(Number(limit), 100);
    const skip = (Math.max(Number(page), 1) - 1) * take;
    const [items, total] = await this.messageRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      take,
      skip,
    });
    return { items, total, page: Number(page), limit: take };
  }

  async retryMessage(orgId: string, actorId: string, messageId: string) {
    const message = await this.messageRepo.findOne({
      where: { id: messageId, organization_id: orgId },
    });
    if (!message) throw new NotFoundException('Message not found');

    message.attempt_count = (message.attempt_count || 0) + 1;
    message.status = 'QUEUED';
    message.error_message = undefined;
    await this.messageRepo.save(message);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'edi.message.retry',
      resource_type: 'edi_message',
      resource_id: message.id,
      metadata: { message_control_id: message.message_control_id },
    });

    return message;
  }

  // ------------------------------------------------------------------
  // Mappings
  // ------------------------------------------------------------------

  async listMappings(orgId: string, { page = 1, limit = 20, transaction_type, direction }: any = {}) {
    const where: any = { organizationId: orgId };
    if (transaction_type) where.transactionType = transaction_type;
    if (direction) where.direction = String(direction).toLowerCase();
    const take = Math.min(Number(limit), 100);
    const skip = (Math.max(Number(page), 1) - 1) * take;
    const [items, total] = await this.mappingRepo.findAndCount({
      where,
      order: { updatedAt: 'DESC' },
      take,
      skip,
    });
    return { items, total, page: Number(page), limit: take };
  }

  async getMapping(orgId: string, id: string) {
    const mapping = await this.mappingRepo.findOne({ where: { id, organizationId: orgId } });
    if (!mapping) throw new NotFoundException('Mapping not found');
    return mapping;
  }

  async createMapping(orgId: string, actorId: string, dto: any) {
    const mapping = this.mappingRepo.create({
      organizationId: orgId,
      mappingName: dto.mappingName ?? dto.mapping_name ?? 'Untitled Mapping',
      direction: (dto.direction ? String(dto.direction).toLowerCase() : 'inbound') as 'inbound' | 'outbound',
      transactionType: dto.transactionType ?? dto.transaction_type ?? '850',
      sourceProtocol: dto.sourceProtocol ?? dto.standard ?? 'X12',
      sourceSchema: dto.sourceSchema ?? dto.source_schema ?? null,
      targetSchema: dto.targetSchema ?? dto.target_schema ?? null,
      fieldMappings: dto.fieldMappings ?? dto.segment_mappings ?? [],
      description: dto.description ?? null,
      status: (dto.status ? String(dto.status).toLowerCase() : EdiMappingStatus.DRAFT) as EdiMappingStatus,
      createdBy: actorId,
    });
    const saved = await this.mappingRepo.save(mapping);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'edi.mapping.create',
      resource_type: 'edi_mapping',
      resource_id: saved.id,
      metadata: { mapping_name: saved.mappingName, transaction_type: saved.transactionType },
    });

    return saved;
  }

  async activateMapping(orgId: string, actorId: string, id: string) {
    const mapping = await this.getMapping(orgId, id);
    // Deactivate other active mappings for same transaction_type + direction
    await this.mappingRepo.update(
      {
        organizationId: orgId,
        transactionType: mapping.transactionType,
        direction: mapping.direction,
        status: EdiMappingStatus.ACTIVE,
      },
      { status: EdiMappingStatus.INACTIVE },
    );
    mapping.status = EdiMappingStatus.ACTIVE;
    const saved = await this.mappingRepo.save(mapping);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'edi.mapping.activate',
      resource_type: 'edi_mapping',
      resource_id: saved.id,
      metadata: { mapping_name: saved.mappingName },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Dashboard / summary
  // ------------------------------------------------------------------

  async getDashboard(orgId: string) {
    const [partners, interchanges, messages, acknowledgments] = await Promise.all([
      this.partnerRepo.count({ where: { organization_id: orgId } }),
      this.interchangeRepo.count({ where: { organizationId: orgId } }),
      this.messageRepo.count({ where: { organization_id: orgId } }),
      this.acknowledgmentRepo.count({ where: { organizationId: orgId } }),
    ]);

    const inbound = await this.interchangeRepo.count({
      where: { organizationId: orgId, direction: EdiDirection.INBOUND },
    });
    const outbound = await this.interchangeRepo.count({
      where: { organizationId: orgId, direction: EdiDirection.OUTBOUND },
    });
    const errored = await this.interchangeRepo.count({
      where: { organizationId: orgId, status: EdiInterchangeStatus.FAILED },
    });
    const pendingAck = await this.acknowledgmentRepo.count({
      where: { organizationId: orgId, status: EdiAckStatus.PENDING },
    });

    return {
      partners,
      interchanges,
      messages,
      acknowledgments,
      inbound,
      outbound,
      errored,
      pending_acknowledgments: pendingAck,
    };
  }

  // ------------------------------------------------------------------
  // Frontend contract helpers
  // ------------------------------------------------------------------

  async listInterchanges(orgId: string, query: any = {}) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
    const qb = this.interchangeRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId })
      .orderBy('i.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status) qb.andWhere('i.status = :status', { status: query.status });
    if (query.direction) qb.andWhere('i.direction = :direction', { direction: query.direction });
    const [items, total] = await qb.getManyAndCount();
    const partners = await this.partnerRepo.find({ where: { organization_id: orgId } });
    const partnerMap = new Map(partners.map((p) => [p.id, p]));
    const data = items.map((i) => ({
      id: i.id,
      organizationId: i.organizationId,
      partnerId: i.partnerId,
      partnerName: partnerMap.get(i.partnerId)?.partner_name ?? null,
      direction: i.direction,
      protocol: i.protocol,
      controlNumber: i.controlNumber,
      status: i.status,
      receivedAt: i.receivedAt,
      processedAt: i.processedAt,
      ackSent: i.ackSent,
      createdAt: i.createdAt,
    }));
    return { data, total, page, limit };
  }

  async listTransactions(orgId: string, query: any = {}) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
    const qb = this.transactionSetRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId })
      .orderBy('t.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status) qb.andWhere('t.status = :status', { status: query.status });
    if (query.transaction_type) qb.andWhere('t.transaction_type = :tt', { tt: query.transaction_type });
    const [items, total] = await qb.getManyAndCount();
    const data = items.map((t) => ({
      id: t.id,
      interchangeId: t.interchange_id,
      transactionType: t.transaction_type,
      transactionControlNumber: t.transaction_id,
      status: String(t.status).toLowerCase(),
      createdAt: t.created_at,
    }));
    return { data, total, page, limit };
  }

  async getEdiStats(orgId: string) {
    const [totalPartners, activePartners, totalInterchanges, pendingInterchanges, failedInterchanges, totalTransactions] =
      await Promise.all([
        this.partnerRepo.count({ where: { organization_id: orgId } }),
        this.partnerRepo.count({ where: { organization_id: orgId, status: 'ACTIVE' } }),
        this.interchangeRepo.count({ where: { organizationId: orgId } }),
        this.interchangeRepo.count({ where: { organizationId: orgId, status: EdiInterchangeStatus.RECEIVED } }),
        this.interchangeRepo.count({ where: { organizationId: orgId, status: EdiInterchangeStatus.FAILED } }),
        this.transactionSetRepo.count({ where: { organization_id: orgId } }),
      ]);
    return {
      totalPartners,
      activePartners,
      totalInterchanges,
      pendingInterchanges,
      failedInterchanges,
      totalTransactions,
    };
  }
}
