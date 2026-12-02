import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  EdiPartner,
  EdiPartnerStatus,
  EdiProtocol,
  EdiInterchange,
  EdiInterchangeStatus,
  EdiDirection,
  EdiTransaction,
  EdiTransactionStatus,
  EdiTransactionType,
  EdiSegment,
  EdiMapping,
  EdiMappingStatus,
  EdiAcknowledgment,
  EdiAckStatus,
} from '../entities';
import {
  EdiPartnerDto,
  EdiPartnerResponseDto,
  ListEdiPartnersQuery,
  EdiInterchangeResponseDto,
  ListEdiInterchangesQuery,
  EdiTransactionResponseDto,
  ListEdiTransactionsQuery,
  EdiMappingDto,
  EdiMappingResponseDto,
  ListEdiMappingsQuery,
  EdiAcknowledgmentResponseDto,
  ParseEdiDto,
  ParseEdiResultDto,
  GenerateEdiDto,
  GenerateEdiResultDto,
  SendAckDto,
} from '../dto';

@Injectable()
export class EdiService {
  private readonly logger = new Logger(EdiService.name);

  constructor(
    @InjectRepository(EdiPartner)
    private readonly partnerRepository: Repository<EdiPartner>,
    @InjectRepository(EdiInterchange)
    private readonly interchangeRepository: Repository<EdiInterchange>,
    @InjectRepository(EdiTransaction)
    private readonly transactionRepository: Repository<EdiTransaction>,
    @InjectRepository(EdiSegment)
    private readonly segmentRepository: Repository<EdiSegment>,
    @InjectRepository(EdiMapping)
    private readonly mappingRepository: Repository<EdiMapping>,
    @InjectRepository(EdiAcknowledgment)
    private readonly acknowledgmentRepository: Repository<EdiAcknowledgment>,
  ) {}

  /* ================================================================ PARTNERS */

  async createPartner(
    organizationId: string,
    userId: string,
    dto: EdiPartnerDto,
  ): Promise<EdiPartnerResponseDto> {
    const existing = await this.partnerRepository.findOne({
      where: {
        organizationId,
        partnerCode: dto.partnerCode,
      },
    });
    if (existing) {
      throw new BadRequestException(
        `Partner code "${dto.partnerCode}" already exists for this organization`,
      );
    }

    const partner = this.partnerRepository.create({
      organizationId,
      partnerCode: dto.partnerCode,
      name: dto.name,
      contactName: dto.contactName ?? null,
      contactEmail: dto.contactEmail ?? null,
      protocol: dto.protocol,
      senderId: dto.senderId,
      receiverId: dto.receiverId,
      qualifierSender: dto.qualifierSender ?? 'ZZ',
      qualifierReceiver: dto.qualifierReceiver ?? 'ZZ',
      communicationMethod: dto.communicationMethod ?? 'as2',
      as2Endpoint: dto.as2Endpoint ?? null,
      as2From: dto.as2From ?? null,
      as2To: dto.as2To ?? null,
      certificateRef: dto.certificateRef ?? null,
      sftpConfig: dto.sftpConfig ?? null,
      isProduction: dto.isProduction ?? false,
      status: dto.status ?? EdiPartnerStatus.PENDING,
      createdBy: userId,
      notes: dto.notes ?? null,
    });
    const saved = await this.partnerRepository.save(partner);
    return EdiPartnerResponseDto.fromEntity(saved);
  }

  async getPartner(
    organizationId: string,
    id: string,
  ): Promise<EdiPartnerResponseDto> {
    const partner = await this.partnerRepository.findOne({
      where: { id, organizationId },
    });
    if (!partner) {
      throw new NotFoundException(`EDI partner ${id} not found`);
    }
    return EdiPartnerResponseDto.fromEntity(partner);
  }

  async listPartners(
    organizationId: string,
    query: ListEdiPartnersQuery,
  ): Promise<{ data: EdiPartnerResponseDto[]; total: number }> {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const skip = (page - 1) * limit;

    const qb = this.partnerRepository
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: organizationId });
    if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    if (query.protocol) qb.andWhere('p.protocol = :protocol', { protocol: query.protocol });
    if (query.search) {
      qb.andWhere(
        '(p.name ILIKE :search OR p.partner_code ILIKE :search OR p.contact_email ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }
    const [data, total] = await qb
      .orderBy('p.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: data.map((p) => EdiPartnerResponseDto.fromEntity(p)),
      total,
    };
  }

  async updatePartner(
    organizationId: string,
    id: string,
    dto: Partial<EdiPartnerDto>,
    userId: string,
  ): Promise<EdiPartnerResponseDto> {
    const partner = await this.partnerRepository.findOne({
      where: { id, organizationId },
    });
    if (!partner) {
      throw new NotFoundException(`EDI partner ${id} not found`);
    }
    if (dto.partnerCode && dto.partnerCode !== partner.partnerCode) {
      const existing = await this.partnerRepository.findOne({
        where: { organizationId, partnerCode: dto.partnerCode },
      });
      if (existing) {
        throw new BadRequestException(
          `Partner code "${dto.partnerCode}" already exists`,
        );
      }
    }
    Object.assign(partner, {
      ...dto,
      updatedAt: new Date(),
    });
    if (dto.partnerCode !== undefined) partner.partnerCode = dto.partnerCode;
    if (dto.name !== undefined) partner.name = dto.name;
    if (dto.contactName !== undefined) partner.contactName = dto.contactName;
    if (dto.contactEmail !== undefined) partner.contactEmail = dto.contactEmail;
    if (dto.protocol !== undefined) partner.protocol = dto.protocol;
    if (dto.senderId !== undefined) partner.senderId = dto.senderId;
    if (dto.receiverId !== undefined) partner.receiverId = dto.receiverId;
    if (dto.qualifierSender !== undefined)
      partner.qualifierSender = dto.qualifierSender;
    if (dto.qualifierReceiver !== undefined)
      partner.qualifierReceiver = dto.qualifierReceiver;
    if (dto.communicationMethod !== undefined)
      partner.communicationMethod = dto.communicationMethod;
    if (dto.as2Endpoint !== undefined) partner.as2Endpoint = dto.as2Endpoint;
    if (dto.as2From !== undefined) partner.as2From = dto.as2From;
    if (dto.as2To !== undefined) partner.as2To = dto.as2To;
    if (dto.certificateRef !== undefined) partner.certificateRef = dto.certificateRef;
    if (dto.sftpConfig !== undefined) partner.sftpConfig = dto.sftpConfig;
    if (dto.isProduction !== undefined) partner.isProduction = dto.isProduction;
    if (dto.status !== undefined) partner.status = dto.status;
    if (dto.notes !== undefined) partner.notes = dto.notes;
    const saved = await this.partnerRepository.save(partner);
    return EdiPartnerResponseDto.fromEntity(saved);
  }

  async deletePartner(organizationId: string, id: string): Promise<void> {
    const partner = await this.partnerRepository.findOne({
      where: { id, organizationId },
    });
    if (!partner) {
      throw new NotFoundException(`EDI partner ${id} not found`);
    }
    await this.partnerRepository.remove(partner);
  }

  /* ============================================================== INTERCHANGES */

  async listInterchanges(
    organizationId: string,
    query: ListEdiInterchangesQuery,
  ): Promise<{ data: EdiInterchangeResponseDto[]; total: number }> {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const skip = (page - 1) * limit;

    const qb = this.interchangeRepository
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.partner', 'partner')
      .where('i.organization_id = :orgId', { orgId: organizationId });
    if (query.partnerId) qb.andWhere('i.partner_id = :pid', { pid: query.partnerId });
    if (query.direction)
      qb.andWhere('i.direction = :direction', { direction: query.direction });
    if (query.status)
      qb.andWhere('i.status = :status', { status: query.status });
    if (query.search) {
      qb.andWhere(
        '(i.control_number ILIKE :search OR partner.name ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }
    const [data, total] = await qb
      .orderBy('i.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: data.map((i) => EdiInterchangeResponseDto.fromEntity(i)),
      total,
    };
  }

  async getInterchange(
    organizationId: string,
    id: string,
  ): Promise<EdiInterchangeResponseDto> {
    const interchange = await this.interchangeRepository.findOne({
      where: { id, organizationId },
      relations: ['partner', 'transactions'],
    });
    if (!interchange) {
      throw new NotFoundException(`EDI interchange ${id} not found`);
    }
    return EdiInterchangeResponseDto.fromEntity(interchange);
  }

  /* ============================================================== TRANSACTIONS */

  async listTransactions(
    organizationId: string,
    query: ListEdiTransactionsQuery,
  ): Promise<{ data: EdiTransactionResponseDto[]; total: number }> {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const skip = (page - 1) * limit;

    const qb = this.transactionRepository
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId: organizationId });
    if (query.interchangeId)
      qb.andWhere('t.interchange_id = :iid', { iid: query.interchangeId });
    if (query.transactionType)
      qb.andWhere('t.transaction_type = :tt', { tt: query.transactionType });
    if (query.status)
      qb.andWhere('t.status = :ts', { ts: query.status });
    if (query.search) {
      qb.andWhere(
        't.transaction_control_number ILIKE :search',
        { search: `%${query.search}%` },
      );
    }
    const [data, total] = await qb
      .orderBy('t.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: data.map((t) => EdiTransactionResponseDto.fromEntity(t)),
      total,
    };
  }

  /* ============================================================== PARSING */

  async parseEdi(
    organizationId: string,
    userId: string,
    dto: ParseEdiDto,
  ): Promise<ParseEdiResultDto> {
    const partner = await this.partnerRepository.findOne({
      where: { id: dto.partnerId, organizationId },
    });
    if (!partner) {
      throw new NotFoundException(`EDI partner ${dto.partnerId} not found`);
    }

    let parsed: { controlNumber: string; transactionCount: number };
    if (dto.protocol === EdiProtocol.X12) {
      parsed = this.parseX12(dto.payload);
    } else {
      parsed = this.parseEdifact(dto.payload);
    }

    const interchange = this.interchangeRepository.create({
      organizationId,
      partnerId: partner.id,
      partner,
      direction: EdiDirection.INBOUND,
      protocol: dto.protocol,
      controlNumber: parsed.controlNumber,
      senderId: partner.senderId,
      receiverId: partner.receiverId,
      senderQualifier: partner.qualifierSender,
      receiverQualifier: partner.qualifierReceiver,
      rawPayload: dto.payload,
      status: EdiInterchangeStatus.RECEIVED,
      receivedAt: new Date(),
      createdBy: userId,
    });
    const savedInterchange = await this.interchangeRepository.save(interchange);

    if (dto.autoAck) {
      await this.sendAcknowledgment(organizationId, savedInterchange.id, {
        interchangeId: savedInterchange.id,
        ackType: '997',
        status: EdiAckStatus.ACCEPTED,
      });
    }

    this.logger.log(
      `Parsed ${dto.protocol} interchange ${parsed.controlNumber} with ${parsed.transactionCount} transactions`,
    );

    return {
      interchangeId: savedInterchange.id,
      controlNumber: parsed.controlNumber,
      transactionCount: parsed.transactionCount,
      status: EdiInterchangeStatus.RECEIVED,
    };
  }

  private parseX12(payload: string): { controlNumber: string; transactionCount: number } {
    const normalized = payload.replace(/\r\n/g, '~').replace(/\r/g, '~').replace(/\n/g, '~');
    const segments = normalized.split('~').filter((s) => s.length > 0);

    let controlNumber = '';
    let transactionCount = 0;

    for (const segment of segments) {
      const elements = segment.split('*');
      const segId = elements[0];
      if (segId === 'IEA') {
        // IEA02 is the interchange control number
        controlNumber = elements[2] || elements[1] || controlNumber;
      }
      if (segId === 'ST') {
        transactionCount++;
      }
    }

    if (!controlNumber) {
      controlNumber = `X12-${Date.now()}`;
    }

    return { controlNumber, transactionCount };
  }

  private parseEdifact(payload: string): { controlNumber: string; transactionCount: number } {
    const normalized = payload.replace(/\r\n/g, "'").replace(/\r/g, "'").replace(/\n/g, "'");
    const segments = normalized.split("'").filter((s) => s.length > 0);

    let controlNumber = '';
    let transactionCount = 0;

    for (const segment of segments) {
      const elements = segment.split('+');
      const segId = elements[0];
      if (segId === 'UNB') {
        controlNumber = elements[3] || controlNumber;
      }
      if (segId === 'UNH') {
        transactionCount++;
      }
    }

    if (!controlNumber) {
      controlNumber = `EDIFACT-${Date.now()}`;
    }

    return { controlNumber, transactionCount };
  }

  /* ============================================================== GENERATION */

  async generateEdi(
    organizationId: string,
    userId: string,
    dto: GenerateEdiDto,
  ): Promise<GenerateEdiResultDto> {
    const partner = await this.partnerRepository.findOne({
      where: { id: dto.partnerId, organizationId },
    });
    if (!partner) {
      throw new NotFoundException(`EDI partner ${dto.partnerId} not found`);
    }

    let payload: string;
    if (dto.protocol === EdiProtocol.X12) {
      payload = this.generateX12(dto, partner);
    } else {
      payload = this.generateEdifact(dto, partner);
    }

    const interchange = this.interchangeRepository.create({
      organizationId,
      partnerId: partner.id,
      partner,
      direction: EdiDirection.OUTBOUND,
      protocol: dto.protocol,
      controlNumber: dto.controlNumber,
      senderId: dto.senderId,
      receiverId: dto.receiverId,
      senderQualifier: partner.qualifierSender,
      receiverQualifier: partner.qualifierReceiver,
      rawPayload: payload,
      status: EdiInterchangeStatus.PROCESSED,
      createdBy: userId,
    });
    const saved = await this.interchangeRepository.save(interchange);

    return {
      interchangeId: saved.id,
      controlNumber: dto.controlNumber,
      payload,
    };
  }

  private generateX12(dto: GenerateEdiDto, partner: EdiPartner): string {
    const segments: string[] = [];
    const now = new Date();
    const date = now.toISOString().slice(0, 10).replace(/-/g, '');
    const time = now.toTimeString().slice(0, 4);

    // ISA header
    segments.push(
      `ISA*00*          *00*          *ZZ*${partner.senderId.padEnd(15)}*ZZ*${partner.receiverId.padEnd(15)}*${date}*${time}*U*00401*${dto.controlNumber.padStart(9, '0')}*0*P*>~`,
    );
    // GS functional group
    segments.push(
      `GS*PO*${partner.senderId}*${partner.receiverId}*${date}*${time}*${dto.controlNumber}*X*004010~`,
    );
    // ST transaction set
    segments.push(`ST*${dto.transactionType}*0001~`);
    segments.push(dto.transactionSet);
    // SE transaction set trailer
    segments.push(`SE*1*0001~`);
    // GE functional group trailer
    segments.push(`GE*1*${dto.controlNumber.padStart(9, '0')}~`);
    // IEA interchange trailer
    segments.push(`IEA*1*${dto.controlNumber.padStart(9, '0')}~`);

    return segments.join('\n');
  }

  private generateEdifact(dto: GenerateEdiDto, partner: EdiPartner): string {
    const segments: string[] = [];
    const now = new Date();
    const date = now.toISOString().slice(0, 10).replace(/-/g, '');

    segments.push(
      `UNB+UNOC:3+${partner.senderId}+${partner.receiverId}+${date}:${now.getUTCHours()}${now.getUTCMinutes()}+${dto.controlNumber}++X12`,
    );
    segments.push(`UNH+1+${dto.transactionType}:D:96A:UN`);
    segments.push(dto.transactionSet);
    segments.push(`UNT*1*1`);
    segments.push(`UNZ+1+${dto.controlNumber}`);

    return segments.join("'\n");
  }

  /* ============================================================== MAPPING */

  async createMapping(
    organizationId: string,
    userId: string,
    dto: EdiMappingDto,
  ): Promise<EdiMappingResponseDto> {
    const mapping = this.mappingRepository.create({
      organizationId,
      mappingName: dto.mappingName,
      direction: dto.direction,
      transactionType: dto.transactionType,
      sourceProtocol: dto.sourceProtocol,
      sourceSchema: dto.sourceSchema ?? null,
      targetSchema: dto.targetSchema ?? null,
      fieldMappings: dto.fieldMappings,
      description: dto.description ?? null,
      status: dto.status ?? EdiMappingStatus.DRAFT,
      createdBy: userId,
    });
    const saved = await this.mappingRepository.save(mapping);
    return EdiMappingResponseDto.fromEntity(saved);
  }

  async listMappings(
    organizationId: string,
    query: ListEdiMappingsQuery,
  ): Promise<{ data: EdiMappingResponseDto[]; total: number }> {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const skip = (page - 1) * limit;

    const qb = this.mappingRepository
      .createQueryBuilder('m')
      .where('m.organization_id = :orgId', { orgId: organizationId });
    if (query.direction)
      qb.andWhere('m.direction = :direction', { direction: query.direction });
    if (query.transactionType)
      qb.andWhere('m.transaction_type = :tt', { tt: query.transactionType });
    if (query.status)
      qb.andWhere('m.status = :status', { status: query.status });
    if (query.search) {
      qb.andWhere('m.mapping_name ILIKE :search', { search: `%${query.search}%` });
    }
    const [data, total] = await qb
      .orderBy('m.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: data.map((m) => EdiMappingResponseDto.fromEntity(m)),
      total,
    };
  }

  async activateMapping(
    organizationId: string,
    id: string,
  ): Promise<EdiMappingResponseDto> {
    const mapping = await this.mappingRepository.findOne({
      where: { id, organizationId },
    });
    if (!mapping) {
      throw new NotFoundException(`EDI mapping ${id} not found`);
    }
    mapping.status = EdiMappingStatus.ACTIVE;
    const saved = await this.mappingRepository.save(mapping);
    return EdiMappingResponseDto.fromEntity(saved);
  }

  /* ============================================================== ACKNOWLEDGMENTS */

  async sendAcknowledgment(
    organizationId: string,
    interchangeId: string,
    dto: SendAckDto,
  ): Promise<EdiAcknowledgmentResponseDto> {
    const interchange = await this.interchangeRepository.findOne({
      where: { id: interchangeId, organizationId },
    });
    if (!interchange) {
      throw new NotFoundException(`EDI interchange ${interchangeId} not found`);
    }

    const ack = this.acknowledgmentRepository.create({
      organizationId,
      interchangeId,
      interchange,
      ackType: dto.ackType,
      ackControlNumber: `ACK-${Date.now()}`,
      status: dto.status,
      transactionAcceptedCount: dto.status === EdiAckStatus.ACCEPTED ? 1 : 0,
      transactionRejectedCount: dto.status === EdiAckStatus.REJECTED ? 1 : 0,
      errorNotes: dto.errorNotes ?? null,
      rawAckPayload: null,
      sentAt: new Date(),
    });
    const saved = await this.acknowledgmentRepository.save(ack);

    interchange.ackSent = true;
    interchange.status = EdiInterchangeStatus.ACKNOWLEDGED;
    await this.interchangeRepository.save(interchange);

    return EdiAcknowledgmentResponseDto.fromEntity(saved);
  }

  async listAcknowledgments(
    organizationId: string,
    interchangeId: string,
  ): Promise<EdiAcknowledgmentResponseDto[]> {
    const acks = await this.acknowledgmentRepository.find({
      where: { organizationId, interchangeId },
      order: { createdAt: 'DESC' },
    });
    return acks.map((a) => EdiAcknowledgmentResponseDto.fromEntity(a));
  }

  /* ============================================================== STATS */

  async getStats(organizationId: string): Promise<{
    totalPartners: number;
    activePartners: number;
    totalInterchanges: number;
    pendingInterchanges: number;
    failedInterchanges: number;
    totalTransactions: number;
  }> {
    const [totalPartners] = await this.partnerRepository
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: organizationId })
      .getCountAndEntities ? undefined : undefined as any;
    // Fallback simple counts
    const totalPartnersCount = await this.partnerRepository.count({
      where: { organizationId },
    });
    const activePartnersCount = await this.partnerRepository.count({
      where: { organizationId, status: EdiPartnerStatus.ACTIVE },
    });
    const totalInterchangesCount = await this.interchangeRepository.count({
      where: { organizationId },
    });
    const pendingInterchangesCount = await this.interchangeRepository.count({
      where: { organizationId, status: EdiInterchangeStatus.RECEIVED },
    });
    const failedInterchangesCount = await this.interchangeRepository.count({
      where: { organizationId, status: EdiInterchangeStatus.FAILED },
    });
    const totalTransactionsCount = await this.transactionRepository.count({
      where: { organizationId },
    });

    return {
      totalPartners: totalPartnersCount,
      activePartners: activePartnersCount,
      totalInterchanges: totalInterchangesCount,
      pendingInterchanges: pendingInterchangesCount,
      failedInterchanges: failedInterchangesCount,
      totalTransactions: totalTransactionsCount,
    };
  }
}
