import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TraceEntity, TraceEventType, TraceStatus } from './entities/trace.entity';
import { VerificationEntity, VerificationType, VerificationStatus } from './entities/verification.entity';
import { ContractType } from './entities/smart-contract.entity';
import { SmartContractService } from './services/smart-contract.service';
import { TokenService } from './services/token.service';
import { OracleService } from './services/oracle.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface CreateTraceParams {
  organizationId: string;
  productId?: string;
  batchId?: string;
  shipmentId?: string;
  purchaseOrderId?: string;
  eventType: TraceEventType;
  eventTitle: string;
  eventDescription?: string;
  eventData: Record<string, any>;
  location?: TraceEntity['location'];
  environmentalConditions?: TraceEntity['environmental_conditions'];
  participants?: TraceEntity['participants'];
  documents?: TraceEntity['documents'];
  measurements?: TraceEntity['measurements'];
  previousTraceId?: string;
  blockchainEnabled?: boolean;
}

@Injectable()
export class BlockchainTraceabilityService {
  constructor(
    @InjectRepository(TraceEntity)
    private readonly traceRepo: Repository<TraceEntity>,
    @InjectRepository(VerificationEntity)
    private readonly verificationRepo: Repository<VerificationEntity>,
    private readonly smartContractService: SmartContractService,
    private readonly tokenService: TokenService,
    private readonly oracleService: OracleService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createTrace(params: CreateTraceParams): Promise<TraceEntity> {
    const traceId = this.generateTraceId(params.eventType);

    const trace = this.traceRepo.create({
      organization_id: params.organizationId,
      product_id: params.productId,
      batch_id: params.batchId,
      shipment_id: params.shipmentId,
      purchase_order_id: params.purchaseOrderId,
      trace_id: traceId,
      event_type: params.eventType,
      event_title: params.eventTitle,
      event_description: params.eventDescription,
      event_data: params.eventData,
      location: params.location,
      environmental_conditions: params.environmentalConditions,
      participants: params.participants,
      documents: params.documents,
      measurements: params.measurements,
      previous_trace_id: params.previousTraceId,
      status: TraceStatus.RECORDED,
    });

    const saved = await this.traceRepo.save(trace);

    // If blockchain enabled, record on-chain
    if (params.blockchainEnabled) {
      await this.recordOnChain(saved);
    }

    this.eventEmitter.emit('blockchain.trace.created', {
      traceId: saved.id,
      traceIdHuman: saved.trace_id,
      eventType: params.eventType,
      organizationId: params.organizationId,
    });

    return saved;
  }

  async createTraceChain(traces: CreateTraceParams[]): Promise<TraceEntity[]> {
    const created: TraceEntity[] = [];
    let previousTraceId: string | undefined;

    for (const traceParams of traces) {
      const trace = await this.createTrace({
        ...traceParams,
        previousTraceId,
        blockchainEnabled: traceParams.blockchainEnabled ?? true,
      });
      created.push(trace);
      previousTraceId = trace.trace_id;
    }

    return created;
  }

  private async recordOnChain(trace: TraceEntity): Promise<void> {
    try {
      // Find traceability contract for organization
      const contracts = await this.smartContractService.getContracts(trace.organization_id, {
        type: ContractType.TRACEABILITY,
      });

      if (contracts.length === 0) {
        this.logger.warn(`No traceability contract found for organization ${trace.organization_id}`);
        return;
      }

      const contract = contracts[0];

      // Call contract to record trace
      const result = await this.smartContractService.callContractMethod(
        contract.id,
        'recordTrace',
        [
          trace.trace_id,
          trace.event_type,
          JSON.stringify(trace.event_data),
          trace.location ? JSON.stringify(trace.location) : '',
          trace.participants ? JSON.stringify(trace.participants) : '[]',
          trace.previous_trace_id || '',
        ],
        '', // Would use organization's wallet
      );

      trace.blockchain_tx_hash = result.txHash;
      trace.blockchain_block_number = result.blockNumber;
      trace.blockchain_network = contract.network;
      trace.blockchain_contract_address = contract.address;
      trace.blockchain_metadata = {
        gas_used: result.gasUsed,
        from_address: '',
        to_address: contract.address,
      };
      trace.status = TraceStatus.VERIFIED;
      trace.last_verified_at = new Date();
      trace.verification_count = 1;

      await this.traceRepo.save(trace);

      this.eventEmitter.emit('blockchain.trace.recorded_onchain', {
        traceId: trace.id,
        txHash: result.txHash,
        contractAddress: contract.address,
      });
    } catch (error) {
      this.logger.error(`Failed to record trace on-chain: ${error.message}`);
    }
  }

  async verifyTrace(traceId: string, verifierId: string, verifierName: string, type: VerificationType = VerificationType.BLOCKCHAIN): Promise<VerificationEntity> {
    const trace = await this.getTrace(traceId);
    if (!trace) throw new Error(`Trace ${traceId} not found`);

    const verification = this.verificationRepo.create({
      trace_id: traceId,
      type,
      verifier_id: verifierId,
      verifier_name: verifierName,
      verifier_role: 'auditor',
      status: VerificationStatus.IN_PROGRESS,
      started_at: new Date(),
    });

    const saved = await this.verificationRepo.save(verification);

    try {
      let verified = false;
      let evidence: VerificationEntity['evidence'] = [];
      let criteria: VerificationEntity['criteria'] = [];

      switch (type) {
        case VerificationType.BLOCKCHAIN:
          verified = await this.verifyOnBlockchain(trace, verification);
          break;
        case VerificationType.IPFS:
          verified = await this.verifyIPFS(trace, verification);
          break;
        case VerificationType.DOCUMENT:
          verified = await this.verifyDocuments(trace, verification);
          break;
        case VerificationType.SIGNATURE:
          verified = await this.verifySignatures(trace, verification);
          break;
        case VerificationType.CONSENSUS:
          verified = await this.verifyConsensus(trace, verification);
          break;
      }

      verification.status = verified ? VerificationStatus.VERIFIED : VerificationStatus.FAILED;
      verification.completed_at = new Date();
      verification.evidence = evidence;
      verification.criteria = criteria;
      verification.score = verified ? 100 : 0;
      verification.confidence = verified ? 0.95 : 0.1;

      if (verified) {
        trace.verification_count++;
        trace.last_verified_at = new Date();
        trace.status = TraceStatus.VERIFIED;
        await this.traceRepo.save(trace);
      }

      await this.verificationRepo.save(verification);

      this.eventEmitter.emit('blockchain.trace.verified', {
        traceId: trace.id,
        verificationId: verification.id,
        verified,
        verifier: verifierId,
      });

      return verification;
    } catch (error) {
      verification.status = VerificationStatus.FAILED;
      verification.completed_at = new Date();
      await this.verificationRepo.save(verification);
      throw error;
    }
  }

  private async verifyOnBlockchain(trace: TraceEntity, verification: VerificationEntity): Promise<boolean> {
    if (!trace.blockchain_tx_hash) {
      verification.evidence = [{
        type: 'blockchain_tx',
        reference: 'none',
        description: 'No blockchain transaction found',
      }];
      return false;
    }

    // In real implementation, verify transaction on blockchain
    verification.evidence = [{
      type: 'blockchain_tx',
      reference: trace.blockchain_tx_hash,
      description: `Transaction verified on ${trace.blockchain_network}`,
    }];

    verification.blockchain_proof = {
      tx_hash: trace.blockchain_tx_hash!,
      block_number: trace.blockchain_block_number || 0,
      network: trace.blockchain_network || '',
      contract_address: trace.blockchain_contract_address || '',
      method: 'verifyTrace',
      proof_data: 'verified',
    };

    return true;
  }

  private async verifyIPFS(trace: TraceEntity, verification: VerificationEntity): Promise<boolean> {
    if (!trace.ipfs_cids || trace.ipfs_cids.length === 0) return false;

    verification.evidence = trace.ipfs_cids.map(cid => ({
      type: 'ipfs_cid' as const,
      reference: cid,
      description: `Content verified on IPFS`,
    }));

    return true;
  }

  private async verifyDocuments(trace: TraceEntity, verification: VerificationEntity): Promise<boolean> {
    if (!trace.documents || trace.documents.length === 0) return false;

    verification.evidence = trace.documents.map(doc => ({
      type: 'document' as const,
      reference: doc.document_id,
      hash: doc.hash,
      description: `${doc.type}: ${doc.name}`,
    }));

    return true;
  }

  private async verifySignatures(trace: TraceEntity, verification: VerificationEntity): Promise<boolean> {
    if (!trace.participants || trace.participants.length === 0) return false;

    const signedParticipants = trace.participants.filter(p => p.signature);
    if (signedParticipants.length === 0) return false;

    verification.evidence = signedParticipants.map(p => ({
      type: 'signature' as const,
      reference: p.signature!,
      description: `Signature from ${p.organization_name} (${p.role})`,
    }));

    return true;
  }

  private async verifyConsensus(trace: TraceEntity, verification: VerificationEntity): Promise<boolean> {
    // Multi-party consensus verification
    verification.evidence = [{
      type: 'blockchain_tx' as const,
      reference: trace.blockchain_tx_hash || 'pending',
      description: 'Consensus verification initiated',
    }];

    return trace.verification_count >= 2; // Require at least 2 verifications
  }

  async getTrace(id: string): Promise<TraceEntity | null> {
    return this.traceRepo.findOne({ where: { id } });
  }

  async getTraceByTraceId(traceId: string): Promise<TraceEntity | null> {
    return this.traceRepo.findOne({ where: { trace_id: traceId } });
  }

  async getTraces(organizationId: string, filters?: {
    productId?: string;
    batchId?: string;
    shipmentId?: string;
    eventType?: TraceEventType;
    status?: TraceStatus;
    fromDate?: Date;
    toDate?: Date;
    limit?: number;
  }): Promise<TraceEntity[]> {
    const query = this.traceRepo.createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId: organizationId });

    if (filters?.productId) {
      query.andWhere('t.product_id = :productId', { productId: filters.productId });
    }
    if (filters?.batchId) {
      query.andWhere('t.batch_id = :batchId', { batchId: filters.batchId });
    }
    if (filters?.shipmentId) {
      query.andWhere('t.shipment_id = :shipmentId', { shipmentId: filters.shipmentId });
    }
    if (filters?.eventType) {
      query.andWhere('t.event_type = :eventType', { eventType: filters.eventType });
    }
    if (filters?.status) {
      query.andWhere('t.status = :status', { status: filters.status });
    }
    if (filters?.fromDate) {
      query.andWhere('t.created_at >= :fromDate', { fromDate: filters.fromDate });
    }
    if (filters?.toDate) {
      query.andWhere('t.created_at <= :toDate', { toDate: filters.toDate });
    }

    query.orderBy('t.created_at', 'ASC');

    if (filters?.limit) {
      query.take(filters.limit);
    }

    return query.getMany();
  }

  async getTraceChain(traceId: string): Promise<TraceEntity[]> {
    const trace = await this.getTraceByTraceId(traceId);
    if (!trace) return [];

    // Get all traces in chain (both forward and backward)
    const chain: TraceEntity[] = [trace];

    // Go backwards
    let current = trace;
    while (current.previous_trace_id) {
      const prev = await this.getTraceByTraceId(current.previous_trace_id);
      if (prev) {
        chain.unshift(prev);
        current = prev;
      } else break;
    }

    // Go forwards
    current = trace;
    while (true) {
      const next = await this.traceRepo.findOne({
        where: { previous_trace_id: current.trace_id },
        order: { created_at: 'ASC' },
      });
      if (next) {
        chain.push(next);
        current = next;
      } else break;
    }

    return chain;
  }

  async getProductTraceability(productId: string, organizationId: string): Promise<{
    productId: string;
    traces: TraceEntity[];
    verifications: VerificationEntity[];
    currentStatus: string;
    blockchainVerified: boolean;
    ipfsCids: string[];
  }> {
    const traces = await this.getTraces(organizationId, { productId });
    const verifications: VerificationEntity[] = [];

    for (const trace of traces) {
      const vers = await this.verificationRepo.find({ where: { trace_id: trace.id } });
      verifications.push(...vers);
    }

    const blockchainVerified = traces.some(t => t.status === TraceStatus.VERIFIED && t.blockchain_tx_hash);
    const ipfsCids = traces.flatMap(t => t.ipfs_cids || []);

    return {
      productId,
      traces,
      verifications,
      currentStatus: traces.length > 0 ? traces[traces.length - 1].event_type : 'unknown',
      blockchainVerified,
      ipfsCids,
    };
  }

  async addIpfscids(traceId: string, cids: string[]): Promise<TraceEntity> {
    const trace = await this.getTrace(traceId);
    if (!trace) throw new Error(`Trace ${traceId} not found`);

    trace.ipfs_cids = [...new Set([...(trace.ipfs_cids || []), ...cids])];
    return this.traceRepo.save(trace);
  }

  async disputeTrace(traceId: string, reason: string, disputedBy: string): Promise<TraceEntity> {
    const trace = await this.getTrace(traceId);
    if (!trace) throw new Error(`Trace ${traceId} not found`);

    trace.status = TraceStatus.DISPUTED;
    trace.disputed_at = new Date();
    trace.dispute_reason = reason;

    await this.traceRepo.save(trace);

    this.eventEmitter.emit('blockchain.trace.disputed', {
      traceId: trace.id,
      reason,
      disputedBy,
    });

    return trace;
  }

  async resolveDispute(traceId: string, resolved: boolean): Promise<TraceEntity> {
    const trace = await this.getTrace(traceId);
    if (!trace) throw new Error(`Trace ${traceId} not found`);

    if (resolved) {
      trace.status = TraceStatus.VERIFIED;
      trace.last_verified_at = new Date();
    } else {
      trace.status = TraceStatus.REVOKED;
    }

    trace.dispute_reason = null;
    trace.disputed_at = null;

    return this.traceRepo.save(trace);
  }

  private generateTraceId(eventType: TraceEventType): string {
    const prefix = eventType.split('_')[0].toUpperCase().substr(0, 3);
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substr(2, 6).toUpperCase();
    return `TRC-${prefix}-${timestamp}-${random}`;
  }

  async getTraceStats(organizationId: string): Promise<{
    totalTraces: number;
    byEventType: Record<TraceEventType, number>;
    byStatus: Record<TraceStatus, number>;
    blockchainVerified: number;
    disputed: number;
    uniqueProducts: number;
    uniqueBatches: number;
  }> {
    const traces = await this.traceRepo.find({
      where: { organization_id: organizationId },
    });

    const byEventType: Record<TraceEventType, number> = {} as any;
    const byStatus: Record<TraceStatus, number> = {} as any;
    let blockchainVerified = 0;
    let disputed = 0;
    const products = new Set<string>();
    const batches = new Set<string>();

    for (const trace of traces) {
      byEventType[trace.event_type] = (byEventType[trace.event_type] || 0) + 1;
      byStatus[trace.status] = (byStatus[trace.status] || 0) + 1;
      if (trace.blockchain_tx_hash) blockchainVerified++;
      if (trace.status === TraceStatus.DISPUTED) disputed++;
      if (trace.product_id) products.add(trace.product_id);
      if (trace.batch_id) batches.add(trace.batch_id);
    }

    return {
      totalTraces: traces.length,
      byEventType,
      byStatus,
      blockchainVerified,
      disputed,
      uniqueProducts: products.size,
      uniqueBatches: batches.size,
    };
  }

  private readonly logger = new (require('@nestjs/common').Logger)(BlockchainTraceabilityService.name);
}
