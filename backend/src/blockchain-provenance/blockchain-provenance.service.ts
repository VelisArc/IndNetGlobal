import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, ILike, MoreThanOrEqual, LessThanOrEqual, IsNull, Not } from 'typeorm';
import { ProvenanceRecord } from './entities/provenance-record.entity';
import { ProvenanceEvent, ProvenanceEventStatus, ProvenanceEventType } from './entities/provenance-event.entity';
import { SmartContract, SmartContractStandard, SmartContractStatus, SmartContractType } from './entities/smart-contract.entity';
import { BlockchainTransaction, BlockchainTxStatus, BlockchainTxType } from './entities/blockchain-transaction.entity';
import { BlockchainNetwork } from './entities/blockchain-network.entity';
import { ProductTraceability } from './entities/product-traceability.entity';
import { ProvenanceCertificate } from './entities/provenance-certificate.entity';
import { CreateProvenanceRecordDto } from './dto/create-provenance-record.dto';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class BlockchainProvenanceService {
  private readonly logger = new Logger(BlockchainProvenanceService.name);

  constructor(
    @InjectRepository(ProvenanceRecord)
    private readonly recordRepo: Repository<ProvenanceRecord>,
    @InjectRepository(ProvenanceEvent)
    private readonly eventRepo: Repository<ProvenanceEvent>,
    @InjectRepository(SmartContract)
    private readonly contractRepo: Repository<SmartContract>,
    @InjectRepository(BlockchainTransaction)
    private readonly txRepo: Repository<BlockchainTransaction>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @Optional()
    @InjectRepository(BlockchainNetwork)
    private readonly networkRepo?: Repository<BlockchainNetwork>,
    @Optional()
    @InjectRepository(ProductTraceability)
    private readonly traceabilityRepo?: Repository<ProductTraceability>,
    @Optional()
    @InjectRepository(ProvenanceCertificate)
    private readonly certificateRepo?: Repository<ProvenanceCertificate>,
    @Optional()
    private readonly auditService?: AuditService,
    @Optional()
    private readonly webhooks?: WebhooksService,
  ) {}

  // ==================== PROVENANCE RECORDS ====================

  async createRecord(dto: CreateProvenanceRecordDto, userId: string): Promise<ProvenanceRecord> {
    const organization = await this.orgRepo.findOne({ where: { id: dto.organization_id } });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    if (dto.product_id) {
      const product = await this.productRepo.findOne({ where: { id: dto.product_id } });
      if (!product) {
        throw new NotFoundException('Product not found');
      }
    }

    const record = this.recordRepo.create({
      ...dto,
      organization_id: dto.organization_id,
      created_by: userId,
      updated_by: userId,
      transfer_count: 0,
      ownership_history: [],
    });

    const saved = await this.recordRepo.save(record);

    // Create initial event
    await this.createEvent({
      organizationId: dto.organization_id,
      record_id: saved.id,
      event_type: ProvenanceEventType.CREATED,
      title: 'Record Created',
      description: `Provenance record created for ${saved.name}`,
      actor_user_id: userId,
      actor_organization_id: dto.organization_id,
      status: ProvenanceEventStatus.CONFIRMED,
      created_by: userId,
    });

    this.logger.log(`Created provenance record ${saved.name} (${saved.id})`);
    return saved;
  }

  async getRecord(id: string, organizationId?: string): Promise<ProvenanceRecord> {
    const qb = this.recordRepo.createQueryBuilder('record')
      .leftJoinAndSelect('record.organization', 'organization')
      .leftJoinAndSelect('record.product', 'product')
      .leftJoinAndSelect('record.creator', 'creator')
      .leftJoinAndSelect('record.updater', 'updater')
      .where('record.id = :id', { id });

    if (organizationId) {
      qb.andWhere('record.organization_id = :organizationId', { organizationId });
    }

    const record = await qb.getOne();
    if (!record) {
      throw new NotFoundException('Provenance record not found');
    }
    return record;
  }

  async getRecordWithEvents(id: string, organizationId?: string): Promise<ProvenanceRecord> {
    const record = await this.getRecord(id, organizationId);
    record.events = await this.eventRepo.find({
      where: { record_id: id },
      order: { created_at: 'ASC' },
      relations: ['actorUser', 'actorOrganization', 'creator'],
    });
    return record;
  }

  async updateRecord(id: string, dto: Partial<CreateProvenanceRecordDto>, userId: string, organization_id: string): Promise<ProvenanceRecord> {
    const record = await this.getRecord(id, organization_id);
    Object.assign(record, dto, { updated_by: userId });
    return this.recordRepo.save(record);
  }

  async deleteRecord(id: string, organization_id: string): Promise<void> {
    const record = await this.getRecord(id, organization_id);
    await this.recordRepo.softDelete(id);
    this.logger.log(`Deleted provenance record ${record.name} (${id})`);
  }

  async listRecords(query: any, organization_id: string): Promise<{ data: ProvenanceRecord[]; total: number }> {
    const qb = this.recordRepo.createQueryBuilder('record')
      .leftJoinAndSelect('record.organization', 'organization')
      .leftJoinAndSelect('record.product', 'product')
      .where('record.organization_id = :organization_id', { organization_id });

    if (query.record_type) qb.andWhere('record.record_type = :record_type', { record_type: query.record_type });
    if (query.status) qb.andWhere('record.status = :status', { status: query.status });
    if (query.product_id) qb.andWhere('record.product_id = :product_id', { product_id: query.product_id });
    if (query.batch_number) qb.andWhere('record.batch_number = :batch_number', { batch_number: query.batch_number });
    if (query.lot_number) qb.andWhere('record.lot_number = :lot_number', { lot_number: query.lot_number });
    if (query.serial_number) qb.andWhere('record.serial_number = :serial_number', { serial_number: query.serial_number });
    if (query.search) qb.andWhere('(record.name ILIKE :search OR record.description ILIKE :search)', { search: `%${query.search}%` });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('record.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  // ==================== EVENTS ====================

  async createEvent(data: {
    organizationId: string;
    record_id: string;
    event_type: ProvenanceEventType;
    title: string;
    description?: string;
    actor_user_id?: string;
    actor_organization_id?: string;
    location?: any;
    quantity_change?: any;
    quality_data?: any;
    environmental_data?: any;
    documents?: any[];
    participants?: any[];
    blockchain?: any;
    ipfs?: any;
    signatures?: any[];
    verification?: any;
    metadata?: any;
    notes?: string;
    status?: ProvenanceEventStatus;
    created_by: string;
  }): Promise<ProvenanceEvent> {
    const { organizationId, ...eventData } = data;
    const event = this.eventRepo.create({
      ...eventData,
      organization_id: organizationId,
      status: data.status || ProvenanceEventStatus.CONFIRMED,
    });

    const saved = await this.eventRepo.save(event);

    // Update record's last transfer time and count for transfer events
    if ([ProvenanceEventType.TRANSFERRED, ProvenanceEventType.SOLD, ProvenanceEventType.SHIPPED, ProvenanceEventType.RECEIVED].includes(data.event_type)) {
      await this.recordRepo.increment({ id: data.record_id }, 'transfer_count', 1);
      await this.recordRepo.update(data.record_id, { last_transfer_at: new Date() });
    }

    // Add to ownership history for transfer events
    if ([ProvenanceEventType.TRANSFERRED, ProvenanceEventType.SOLD].includes(data.event_type) && data.actor_organization_id) {
      const record = await this.recordRepo.findOne({ where: { id: data.record_id } });
      if (record) {
        const [fromOrganization, toOrganization] = await Promise.all([
          this.orgRepo.findOne({ where: { id: record.organization_id } }),
          this.orgRepo.findOne({ where: { id: data.actor_organization_id } }),
        ]);
        const history = record.ownership_history || [];
        history.push({
          from_organization_id: record.organization_id,
          from_organization_name: fromOrganization?.name || '',
          to_organization_id: data.actor_organization_id,
          to_organization_name: toOrganization?.name || '',
          transfer_type: data.event_type === ProvenanceEventType.SOLD ? 'sale' : 'transfer',
          transfer_date: new Date().toISOString(),
          blockchain_tx_hash: data.blockchain?.tx_hash,
          value: data.metadata?.value,
          currency: data.metadata?.currency,
          documents: data.documents,
        });
        record.ownership_history = history;
        await this.recordRepo.save(record);
      }
    }

    return saved;
  }

  async getEvent(id: string, organizationId?: string): Promise<ProvenanceEvent> {
    const qb = this.eventRepo.createQueryBuilder('event')
      .leftJoinAndSelect('event.record', 'record')
      .leftJoinAndSelect('event.actorUser', 'actorUser')
      .leftJoinAndSelect('event.actorOrganization', 'actorOrganization')
      .leftJoinAndSelect('event.creator', 'creator')
      .where('event.id = :id', { id });

    if (organizationId) {
      qb.andWhere('event.organization_id = :organizationId', { organizationId });
    }

    const event = await qb.getOne();
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }

  async listEvents(query: any, organization_id: string): Promise<{ data: ProvenanceEvent[]; total: number }> {
    const qb = this.eventRepo.createQueryBuilder('event')
      .leftJoinAndSelect('event.record', 'record')
      .leftJoinAndSelect('event.actorUser', 'actorUser')
      .leftJoinAndSelect('event.actorOrganization', 'actorOrganization')
      .where('event.organization_id = :organization_id', { organization_id });

    if (query.record_id) qb.andWhere('event.record_id = :record_id', { record_id: query.record_id });
    if (query.event_type) qb.andWhere('event.event_type = :event_type', { event_type: query.event_type });
    if (query.status) qb.andWhere('event.status = :status', { status: query.status });
    if (query.actor_organization_id) qb.andWhere('event.actor_organization_id = :actor_organization_id', { actor_organization_id: query.actor_organization_id });
    if (query.created_after) qb.andWhere('event.created_at >= :created_after', { created_after: query.created_after });
    if (query.created_before) qb.andWhere('event.created_at <= :created_before', { created_before: query.created_before });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('event.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async getRecordTimeline(recordId: string, organization_id: string): Promise<ProvenanceEvent[]> {
    return this.eventRepo.find({
      where: { record_id: recordId, organization_id: organization_id },
      order: { created_at: 'ASC' },
      relations: ['actorUser', 'actorOrganization'],
    });
  }

  // ==================== SMART CONTRACTS ====================

  async deployContract(data: {
    organizationId: string;
    contract_type: SmartContractType;
    name: string;
    description?: string;
    standard?: SmartContractStandard;
    network: string;
    bytecode: string;
    abi: string;
    source_code?: string;
    compiler_version?: string;
    compiler_settings?: any;
    constructor_args?: any[];
    created_by: string;
  }): Promise<SmartContract> {
    const { organizationId, ...contractData } = data;
    const contract = this.contractRepo.create({
      ...contractData,
      organization_id: organizationId,
      status: SmartContractStatus.DEPLOYING,
      created_by: data.created_by,
      updated_by: data.created_by,
    });

    const saved = await this.contractRepo.save(contract);
    this.logger.log(`Initiated contract deployment ${saved.name} (${saved.id})`);
    return saved;
  }

  async updateContractDeployment(contractId: string, data: {
    address: string;
    tx_hash: string;
    block_number: number;
    block_timestamp: string;
    gas_used: number;
    gas_price: string;
    deployer: string;
    verified?: boolean;
  }): Promise<SmartContract> {
    const contract = await this.contractRepo.findOne({ where: { id: contractId } });
    if (!contract) throw new NotFoundException('Contract not found');

    contract.address = data.address;
    contract.deployer_address = data.deployer;
    contract.deployment = {
      tx_hash: data.tx_hash,
      block_number: data.block_number,
      block_timestamp: data.block_timestamp,
      gas_used: data.gas_used,
      gas_price: data.gas_price,
      deployer: data.deployer,
      verified: data.verified || false,
      verified_at: data.verified ? new Date().toISOString() : undefined,
    };
    contract.status = data.verified ? SmartContractStatus.VERIFIED : SmartContractStatus.DEPLOYED;

    return this.contractRepo.save(contract);
  }

  async getContract(id: string, organizationId?: string): Promise<SmartContract> {
    const qb = this.contractRepo.createQueryBuilder('contract')
      .leftJoinAndSelect('contract.organization', 'organization')
      .leftJoinAndSelect('contract.creator', 'creator')
      .leftJoinAndSelect('contract.updater', 'updater')
      .where('contract.id = :id', { id });

    if (organizationId) {
      qb.andWhere('contract.organization_id = :organizationId', { organizationId });
    }

    const contract = await qb.getOne();
    if (!contract) throw new NotFoundException('Contract not found');
    return contract;
  }

  async listContracts(query: any, organization_id: string): Promise<{ data: SmartContract[]; total: number }> {
    const qb = this.contractRepo.createQueryBuilder('contract')
      .leftJoinAndSelect('contract.organization', 'organization')
      .where('contract.organization_id = :organization_id', { organization_id });

    if (query.contract_type) qb.andWhere('contract.contract_type = :contract_type', { contract_type: query.contract_type });
    if (query.status) qb.andWhere('contract.status = :status', { status: query.status });
    if (query.network) qb.andWhere('contract.network = :network', { network: query.network });
    if (query.search) qb.andWhere('(contract.name ILIKE :search OR contract.description ILIKE :search)', { search: `%${query.search}%` });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('contract.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  // ==================== BLOCKCHAIN TRANSACTIONS ====================

  async submitTransaction(data: {
    organizationId: string;
    contract_id?: string;
    provenance_record_id?: string;
    tx_type: BlockchainTxType;
    network: string;
    from_address?: string;
    to_address?: string;
    contract_address?: string;
    function_name?: string;
    function_signature?: string;
    input_params?: any;
    value?: string;
    gas_limit?: string;
    gas_price?: string;
    max_fee_per_gas?: string;
    max_priority_fee_per_gas?: string;
    nonce?: number;
    submitted_by: string;
  }): Promise<BlockchainTransaction> {
    const { organizationId, ...transactionData } = data;
    const tx = this.txRepo.create({
      ...transactionData,
      organization_id: organizationId,
      status: BlockchainTxStatus.SUBMITTED,
      submitted_at: new Date(),
    });

    const saved = await this.txRepo.save(tx);
    this.logger.log(`Submitted blockchain transaction ${saved.tx_type} (${saved.id})`);
    return saved;
  }

  async updateTransactionStatus(txId: string, data: {
    status: BlockchainTxStatus;
    tx_hash?: string;
    block_number?: number;
    block_timestamp?: Date;
    gas_used?: string;
    block_confirmations?: number;
    revert_reason?: string;
    logs?: any[];
    events?: any[];
    token_transfers?: any[];
    nft_transfers?: any[];
    output_data?: any;
    decoded_output?: any;
  }): Promise<BlockchainTransaction> {
    const tx = await this.txRepo.findOne({ where: { id: txId } });
    if (!tx) throw new NotFoundException('Transaction not found');

    tx.status = data.status;
    if (data.tx_hash) tx.tx_hash = data.tx_hash;
    if (data.block_number) tx.block_number = data.block_number;
    if (data.block_timestamp) tx.block_timestamp = data.block_timestamp;
    if (data.gas_used) tx.gas_used = data.gas_used;
    if (data.block_confirmations) tx.block_confirmations = data.block_confirmations;
    if (data.revert_reason) tx.revert_reason = data.revert_reason;
    if (data.logs) tx.logs = data.logs;
    if (data.events) tx.events = data.events;
    if (data.token_transfers) tx.token_transfers = data.token_transfers;
    if (data.nft_transfers) tx.nft_transfers = data.nft_transfers;
    if (data.output_data) tx.output_data = data.output_data;
    if (data.decoded_output) tx.decoded_output = data.decoded_output;

    if (data.status === 'confirmed') {
      tx.confirmed_at = new Date();
      
      // Update contract stats
      if (tx.contract_id) {
        await this.contractRepo.increment({ id: tx.contract_id }, 'transaction_count', 1);
        await this.contractRepo.update(tx.contract_id, { last_activity_at: new Date() });
      }
    }

    return this.txRepo.save(tx);
  }

  async getTransaction(id: string, organizationId?: string): Promise<BlockchainTransaction> {
    const qb = this.txRepo.createQueryBuilder('tx')
      .leftJoinAndSelect('tx.contract', 'contract')
      .leftJoinAndSelect('tx.provenanceRecord', 'provenanceRecord')
      .leftJoinAndSelect('tx.submitter', 'submitter')
      .where('tx.id = :id', { id });

    if (organizationId) {
      qb.andWhere('tx.organization_id = :organizationId', { organizationId });
    }

    const tx = await qb.getOne();
    if (!tx) throw new NotFoundException('Transaction not found');
    return tx;
  }

  async listTransactions(query: any, organization_id: string): Promise<{ data: BlockchainTransaction[]; total: number }> {
    const qb = this.txRepo.createQueryBuilder('tx')
      .leftJoinAndSelect('tx.contract', 'contract')
      .leftJoinAndSelect('tx.provenanceRecord', 'provenanceRecord')
      .where('tx.organization_id = :organization_id', { organization_id });

    if (query.contract_id) qb.andWhere('tx.contract_id = :contract_id', { contract_id: query.contract_id });
    if (query.provenance_record_id) qb.andWhere('tx.provenance_record_id = :provenance_record_id', { provenance_record_id: query.provenance_record_id });
    if (query.tx_type) qb.andWhere('tx.tx_type = :tx_type', { tx_type: query.tx_type });
    if (query.status) qb.andWhere('tx.status = :status', { status: query.status });
    if (query.network) qb.andWhere('tx.network = :network', { network: query.network });
    if (query.from_address) qb.andWhere('tx.from_address = :from_address', { from_address: query.from_address });
    if (query.to_address) qb.andWhere('tx.to_address = :to_address', { to_address: query.to_address });
    if (query.tx_hash) qb.andWhere('tx.tx_hash = :tx_hash', { tx_hash: query.tx_hash });
    if (query.created_after) qb.andWhere('tx.created_at >= :created_after', { created_after: query.created_after });
    if (query.created_before) qb.andWhere('tx.created_at <= :created_before', { created_before: query.created_before });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('tx.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  // ==================== ANALYTICS ====================

  async getProvenanceStats(organizationId: string): Promise<any> {
    const records = await this.recordRepo
      .createQueryBuilder('record')
      .where('record.organization_id = :organizationId', { organizationId })
      .select([
        'COUNT(*) as total',
        'SUM(CASE WHEN record.status = :active THEN 1 ELSE 0 END) as active',
        'SUM(CASE WHEN record.status = :transferred THEN 1 ELSE 0 END) as transferred',
        'SUM(CASE WHEN record.status = :recalled THEN 1 ELSE 0 END) as recalled',
        'SUM(record.transfer_count) as total_transfers',
      ])
      .setParameters({ active: 'active', transferred: 'transferred', recalled: 'recalled' })
      .getRawOne();

    const events = await this.eventRepo
      .createQueryBuilder('event')
      .where('event.organization_id = :organizationId', { organizationId })
      .select([
        'COUNT(*) as total',
        'COUNT(DISTINCT event.event_type) as event_types',
      ])
      .getRawOne();

    const byType = await this.recordRepo
      .createQueryBuilder('record')
      .where('record.organization_id = :organizationId', { organizationId })
      .select('record.record_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('record.record_type')
      .getRawMany();

    const byStatus = await this.recordRepo
      .createQueryBuilder('record')
      .where('record.organization_id = :organizationId', { organizationId })
      .select('record.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('record.status')
      .getRawMany();

    const recentEvents = await this.eventRepo
      .createQueryBuilder('event')
      .where('event.organization_id = :organizationId', { organizationId })
      .orderBy('event.created_at', 'DESC')
      .limit(10)
      .getMany();

    return {
      records: records,
      events: events,
      by_type: byType,
      by_status: byStatus,
      recent_events: recentEvents,
    };
  }

  async verifyProvenanceChain(recordId: string, organization_id: string): Promise<{
    valid: boolean;
    chain: any[];
    gaps: any[];
    blockchain_verified: boolean;
  }> {
    const record = await this.getRecordWithEvents(recordId, organization_id);
    
    const chain = record.events.map(event => ({
      id: event.id,
      event_type: event.event_type,
      title: event.title,
      description: event.description,
      actorOrganization: event.actorOrganization?.name,
      actorUser: event.actorUser ? `${event.actorUser.first_name} ${event.actorUser.last_name}`.trim() : undefined,
      location: event.location,
      created_at: event.created_at,
      blockchain: event.blockchain,
      verification: event.verification,
    }));

    // Check for gaps in the chain
    const gaps = [];
    for (let i = 1; i < chain.length; i++) {
      const prev = chain[i - 1];
      const curr = chain[i];
      const timeDiff = new Date(curr.created_at).getTime() - new Date(prev.created_at).getTime();
      if (timeDiff > 24 * 60 * 60 * 1000) { // More than 24 hours gap
        gaps.push({
          between: [prev.id, curr.id],
          gap_hours: Math.round(timeDiff / (1000 * 60 * 60)),
          description: 'Time gap detected in provenance chain',
        });
      }
    }

    // Check blockchain verification
    const blockchainVerified = chain.every(event => 
      event.blockchain?.confirmed === true || event.verification?.verification_result === 'valid'
    );

    return {
      valid: gaps.length === 0 && blockchainVerified,
      chain,
      gaps,
      blockchain_verified: blockchainVerified,
    };
  }

  // ==================== NETWORKS, TRACEABILITY & CERTIFICATES ====================

  async getSummary(organizationId: string) {
    const [networks, traceabilities, contracts, certificates] = await Promise.all([
      this.networkRepo?.find({ where: { organization_id: organizationId } }) ?? [],
      this.traceabilityRepo?.find({ where: { organization_id: organizationId } }) ?? [],
      this.contractRepo.find({ where: { organization_id: organizationId } }),
      this.certificateRepo?.find({ where: { organization_id: organizationId } }) ?? [],
    ]);
    return {
      total_networks: networks.length,
      connected_networks: networks.filter((n) => n.status === 'connected').length,
      total_traceabilities: traceabilities.length,
      total_events: traceabilities
        .map((traceability) => Number(traceability.event_count ?? traceability.events?.length ?? 0))
        .reduce((total, count) => total + count, 0),
      total_contracts: contracts.length,
      active_contracts: contracts.filter((c: any) => c.status === 'active').length,
      total_certificates: certificates.length,
      valid_certificates: certificates.filter((c) => c.status === 'valid').length,
      revoked_certificates: certificates.filter((c) => c.status === 'revoked').length,
    };
  }

  async createNetwork(
    actor: { id: string; organization_id: string },
    dto: Partial<BlockchainNetwork>,
  ): Promise<BlockchainNetwork> {
    if (!this.networkRepo) {
      throw new BadRequestException('BlockchainNetwork repository not available');
    }
    const orgId = actor.organization_id;
    const existing = await this.networkRepo.findOne({
      where: { organization_id: orgId, chain_id: String(dto.chain_id || '') },
    });
    if (existing) {
      throw new ConflictException(`Network with chain_id ${dto.chain_id} already exists`);
    }
    const saved = await this.networkRepo.save({
      organization_id: orgId,
      name: dto.name || 'Custom Network',
      type: dto.type || 'custom',
      chain_id: String(dto.chain_id || ''),
      rpc_url: dto.rpc_url || '',
      ws_url: dto.ws_url ?? null,
      status: 'configured',
      config: dto.config ?? {},
      contract_address: dto.contract_address ?? '',
      abi: dto.abi ?? '',
      explorer_url: dto.explorer_url ?? '',
    } as BlockchainNetwork);
    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'blockchain.network_created',
      resource_type: 'blockchain_networks',
      resource_id: saved.id,
      metadata: { name: saved.name, chain_id: saved.chain_id },
    });
    await this.webhooks?.dispatchEvent?.(orgId, 'blockchain.network_created', {
      network_id: saved.id,
      chain_id: saved.chain_id,
    });
    return saved;
  }

  async createTraceability(
    actor: { id: string; organization_id: string },
    dto: Partial<ProductTraceability>,
  ): Promise<ProductTraceability> {
    if (!this.traceabilityRepo) {
      throw new BadRequestException('ProductTraceability repository not available');
    }
    const orgId = actor.organization_id;
    const existing = await this.traceabilityRepo.findOne({
      where: { organization_id: orgId, product_id: String(dto.product_id || '') },
    });
    if (existing) {
      throw new ConflictException(`Traceability record already exists for product ${dto.product_id}`);
    }
    const events = Array.isArray(dto.events) ? dto.events : [];
    const lastEvent = events[events.length - 1];
    const saved = await this.traceabilityRepo.save({
      organization_id: orgId,
      product_id: String(dto.product_id || ''),
      serial_number: dto.serial_number ?? null,
      batch_number: dto.batch_number ?? null,
      sku: dto.sku ?? null,
      events,
      event_count: events.length,
      current_location: lastEvent?.location ?? {},
      current_status: lastEvent?.event_type ?? null,
      last_event_at: events.length ? new Date() : null,
    } as ProductTraceability);
    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'blockchain.traceability_created',
      resource_type: 'product_traceability',
      resource_id: saved.id,
      metadata: { product_id: saved.product_id, event_count: saved.event_count },
    });
    return saved;
  }

  async verifyCertificate(organizationId: string, certificateId: string) {
    if (!this.certificateRepo) {
      throw new BadRequestException('ProvenanceCertificate repository not available');
    }
    const cert = await this.certificateRepo.findOne({
      where: { organization_id: organizationId, certificate_id: certificateId },
    });
    if (!cert) {
      throw new NotFoundException(`Certificate ${certificateId} not found`);
    }
    const now = new Date();
    const expired = cert.expiry_date ? new Date(cert.expiry_date) < now : false;
    cert.verification_count = Number(cert.verification_count ?? 0) + 1;
    cert.last_verified_at = now;
    await this.certificateRepo.save(cert);
    return {
      ...cert,
      is_valid: (cert.status === 'valid' || cert.status === 'issued') && !expired,
    };
  }

  async revokeCertificate(
    organizationId: string,
    certificateId: string,
    reason: string,
    actor: { id: string },
  ) {
    if (!this.certificateRepo) {
      throw new BadRequestException('ProvenanceCertificate repository not available');
    }
    const cert = await this.certificateRepo.findOne({
      where: { organization_id: organizationId, certificate_id: certificateId },
    });
    if (!cert) {
      throw new NotFoundException(`Certificate ${certificateId} not found`);
    }
    if (cert.status === 'revoked') {
      throw new ConflictException(`Certificate ${certificateId} is already revoked`);
    }
    cert.status = 'revoked';
    cert.revoked_at = new Date();
    cert.revocation_reason = reason;
    await this.certificateRepo.save(cert);
    await this.auditService?.log?.({
      organization_id: organizationId,
      actor_user_id: actor.id,
      action: 'blockchain.certificate_revoked',
      resource_type: 'provenance_certificates',
      resource_id: cert.id || certificateId,
      metadata: { certificate_id: certificateId, reason },
    });
    return cert;
  }
}
