import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ethers } from 'ethers';
import { randomUUID } from 'crypto';
import { BlockchainService } from './blockchain.service';
import {
  TraceabilityRecord,
  TraceabilityEventType,
  TraceabilityStatus,
} from './entities/traceability-record.entity';
import {
  SupplyChainEvent,
  SupplyChainEventType,
} from './entities/supply-chain-event.entity';
import { SmartContract } from './entities/smart-contract.entity';

export interface ProductTrace {
  productId: string;
  batchId?: string;
  serialNumber?: string;
  currentStatus: string;
  currentLocation?: string;
  currentActor?: string;
  events: TraceEvent[];
  chainValid: boolean;
  gaps: string[];
  merkleRoot?: string;
  lastUpdated: Date;
}

export interface TraceEvent {
  id: string;
  eventType: TraceabilityEventType;
  eventName: string;
  description?: string;
  timestamp: Date;
  location?: { id: string; name: string; lat?: number; lng?: number };
  facility?: { id: string; name: string };
  actor?: { id: string; name: string; role: string };
  measurements?: any[];
  certifications?: any[];
  documents?: any[];
  iotData?: any;
  environmentalConditions?: any;
  qualityMetrics?: any;
  complianceData?: any;
  blockchainTxHash?: string;
  blockchainBlockNumber?: number;
  blockchainConfirmed: boolean;
}

export interface BatchTrace {
  batchId: string;
  productIds: string[];
  events: TraceEvent[];
  currentHolders: string[];
  chainValid: boolean;
  gaps: string[];
}

export interface TraceabilityQuery {
  organizationId: string;
  productId?: string;
  batchId?: string;
  serialNumber?: string;
  gtin?: string;
  eventTypes?: TraceabilityEventType[];
  fromDate?: Date;
  toDate?: Date;
  locationId?: string;
  facilityId?: string;
  actorId?: string;
  status?: TraceabilityStatus;
  blockchainConfirmed?: boolean;
  limit?: number;
  offset?: number;
}

export interface ComplianceReport {
  productId: string;
  batchId?: string;
  regulations: RegulationCompliance[];
  certifications: CertificationStatus[];
  audits: AuditSummary[];
  overallCompliance: number;
  generatedAt: Date;
}

export interface RegulationCompliance {
  regulationId: string;
  regulationName: string;
  jurisdiction: string;
  status: 'compliant' | 'non_compliant' | 'pending' | 'exempt';
  requirements: RequirementStatus[];
  lastAssessed: Date;
  nextDue: Date;
}

export interface RequirementStatus {
  requirementId: string;
  description: string;
  status: 'met' | 'not_met' | 'partial' | 'not_applicable';
  evidence: string[];
  notes?: string;
}

export interface CertificationStatus {
  id: string;
  type: string;
  issuer: string;
  status: 'valid' | 'expired' | 'revoked' | 'pending';
  issuedAt: Date;
  expiresAt?: Date;
  scope: string[];
  documentIds: string[];
}

export interface AuditSummary {
  auditId: string;
  type: string;
  auditor: string;
  result: 'pass' | 'fail' | 'conditional';
  findings: number;
  criticalFindings: number;
  auditedAt: Date;
}

export interface RecallEvent {
  id: string;
  productId: string;
  batchIds: string[];
  reason: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'initiated' | 'in_progress' | 'completed' | 'closed';
  initiatedAt: Date;
  completedAt?: Date;
  affectedQuantity: number;
  recoveredQuantity: number;
  actions: RecallAction[];
}

export interface RecallAction {
  id: string;
  type: 'notification' | 'return' | 'destruction' | 'replacement' | 'repair';
  target: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  quantity: number;
  completedQuantity: number;
  dueDate: Date;
  completedAt?: Date;
}

@Injectable()
export class TraceabilityService {
  private readonly logger = new Logger(TraceabilityService.name);

  constructor(
    @InjectRepository(TraceabilityRecord)
    private readonly traceabilityRepository: Repository<TraceabilityRecord>,
    @InjectRepository(SupplyChainEvent)
    private readonly supplyChainEventRepository: Repository<SupplyChainEvent>,
    @InjectRepository(SmartContract)
    private readonly contractRepository: Repository<SmartContract>,
    private readonly blockchainService: BlockchainService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async recordEvent(params: {
    organizationId: string;
    productId: string;
    batchId?: string;
    serialNumber?: string;
    gtin?: string;
    eventType: TraceabilityEventType;
    eventName: string;
    description?: string;
    timestamp: Date;
    locationId?: string;
    locationName?: string;
    latitude?: number;
    longitude?: number;
    facilityId?: string;
    facilityName?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
    productData?: any;
    measurements?: any[];
    certifications?: any[];
    documents?: any[];
    iotData?: any;
    environmentalConditions?: any;
    qualityMetrics?: any;
    complianceData?: any;
    customData?: any;
    previousRecordIds?: string[];
  }): Promise<TraceabilityRecord> {
    // Find previous record for chaining
    let previousRecordIds = params.previousRecordIds || [];
    if (!previousRecordIds.length && params.productId) {
      const lastRecord = await this.traceabilityRepository.findOne({
        where: { productId: params.productId, organizationId: params.organizationId },
        order: { timestamp: 'DESC' },
      });
      if (lastRecord) previousRecordIds = [lastRecord.id];
    }

    const record = this.traceabilityRepository.create({
      id: randomUUID(),
      organizationId: params.organizationId,
      ...params,
      previousRecordIds,
      status: TraceabilityStatus.PENDING,
      latitude: params.latitude === undefined ? undefined : String(params.latitude),
      longitude: params.longitude === undefined ? undefined : String(params.longitude),
    });

    const saved = await this.traceabilityRepository.save(record);

    // Update nextRecordIds on previous records
    if (previousRecordIds.length > 0) {
      await this.traceabilityRepository
        .createQueryBuilder()
        .update(TraceabilityRecord)
        .set({ nextRecordIds: () => `array_append("nextRecordIds", '${saved.id}')` })
        .whereInIds(previousRecordIds)
        .execute();
    }

    // Emit event for blockchain recording
    this.eventEmitter.emit('traceability.recorded', { recordId: saved.id });

    return saved;
  }

  async getProductTrace(productId: string, organizationId: string): Promise<ProductTrace> {
    const records = await this.traceabilityRepository.find({
      where: { productId, organizationId },
      order: { timestamp: 'ASC' },
    });

    const events: TraceEvent[] = records.map(r => this.mapToTraceEvent(r));

    const verification = await this.blockchainService.verifyTraceabilityChain(productId, organizationId);

    const lastRecord = records[records.length - 1];

    return {
      productId,
      batchId: lastRecord?.batchId,
      serialNumber: lastRecord?.serialNumber,
      currentStatus: lastRecord?.eventName || 'Unknown',
      currentLocation: lastRecord?.locationName,
      currentActor: lastRecord?.actorName,
      events,
      chainValid: verification.valid,
      gaps: verification.gaps,
      merkleRoot: verification.merkleRoot,
      lastUpdated: lastRecord?.timestamp || new Date(),
    };
  }

  async getBatchTrace(batchId: string, organizationId: string): Promise<BatchTrace> {
    const records = await this.traceabilityRepository.find({
      where: { batchId, organizationId },
      order: { timestamp: 'ASC' },
    });

    const events: TraceEvent[] = records.map(r => this.mapToTraceEvent(r));
    const productIds = [...new Set(records.map(r => r.productId).filter(Boolean))];

    // Get current holders (last custody change events)
    const custodyEvents = records.filter(r =>
      r.eventType === TraceabilityEventType.OWNERSHIP_TRANSFERRED ||
      r.eventType === TraceabilityEventType.CUSTODY_CHANGED
    );
    const currentHolders = custodyEvents.length > 0
      ? [custodyEvents[custodyEvents.length - 1].actorId].filter(Boolean)
      : [];

    const verification = await this.blockchainService.verifyTraceabilityChain(productIds[0] || '', organizationId);

    return {
      batchId,
      productIds,
      events,
      currentHolders,
      chainValid: verification.valid,
      gaps: verification.gaps,
    };
  }

  async queryTraceability(query: TraceabilityQuery): Promise<{
    records: TraceabilityRecord[];
    total: number;
  }> {
    const qb = this.traceabilityRepository.createQueryBuilder('tr')
      .where('tr.organizationId = :organizationId', { organizationId: query.organizationId });

    if (query.productId) qb.andWhere('tr.productId = :productId', { productId: query.productId });
    if (query.batchId) qb.andWhere('tr.batchId = :batchId', { batchId: query.batchId });
    if (query.serialNumber) qb.andWhere('tr.serialNumber = :serialNumber', { serialNumber: query.serialNumber });
    if (query.gtin) qb.andWhere('tr.gtin = :gtin', { gtin: query.gtin });
    if (query.eventTypes?.length) qb.andWhere('tr.eventType IN (:...eventTypes)', { eventTypes: query.eventTypes });
    if (query.fromDate) qb.andWhere('tr.timestamp >= :fromDate', { fromDate: query.fromDate });
    if (query.toDate) qb.andWhere('tr.timestamp <= :toDate', { toDate: query.toDate });
    if (query.locationId) qb.andWhere('tr.locationId = :locationId', { locationId: query.locationId });
    if (query.facilityId) qb.andWhere('tr.facilityId = :facilityId', { facilityId: query.facilityId });
    if (query.actorId) qb.andWhere('tr.actorId = :actorId', { actorId: query.actorId });
    if (query.status) qb.andWhere('tr.status = :status', { status: query.status });
    if (query.blockchainConfirmed !== undefined) {
      qb.andWhere(query.blockchainConfirmed ? 'tr.blockchainTxHash IS NOT NULL' : 'tr.blockchainTxHash IS NULL');
    }

    const total = await qb.getCount();

    qb.orderBy('tr.timestamp', 'DESC');
    if (query.limit) qb.limit(query.limit);
    if (query.offset) qb.offset(query.offset);

    const records = await qb.getMany();

    return { records, total };
  }

  async generateComplianceReport(productId: string, batchId?: string, organizationId?: string): Promise<ComplianceReport> {
    const records = await this.traceabilityRepository.find({
      where: {
        productId,
        ...(batchId ? { batchId } : {}),
        ...(organizationId ? { organizationId } : {}),
      },
      order: { timestamp: 'ASC' },
    });

    // Aggregate compliance data from all records
    const allComplianceData = records.flatMap(r => r.complianceData?.regulations || []);
    const allCertifications = records.flatMap(r => r.certifications || []);
    const allAudits = records.flatMap(r => r.complianceData?.audits || []);

    // Group by regulation
    const regulationMap = new Map<string, RegulationCompliance>();
    for (const comp of allComplianceData) {
      if (!regulationMap.has(comp.regulationId)) {
        regulationMap.set(comp.regulationId, {
          regulationId: comp.regulationId,
          regulationName: comp.regulationName,
          jurisdiction: comp.jurisdiction,
          status: comp.status,
          requirements: [],
          lastAssessed: comp.lastAssessedAt,
          nextDue: comp.nextAssessmentDue,
        });
      }
      const reg = regulationMap.get(comp.regulationId)!;
      if (comp.lastAssessedAt > reg.lastAssessed) reg.lastAssessed = comp.lastAssessedAt;
      if (comp.nextAssessmentDue < reg.nextDue) reg.nextDue = comp.nextAssessmentDue;
    }

    // Group certifications
    const certMap = new Map<string, CertificationStatus>();
    for (const cert of allCertifications) {
      if (!certMap.has(cert.id)) {
        certMap.set(cert.id, {
          id: cert.id,
          type: cert.type,
          issuer: cert.issuer,
          status: cert.status,
          issuedAt: cert.issuedAt,
          expiresAt: cert.expiresAt,
          scope: cert.scope,
          documentIds: [cert.documentId].filter(Boolean),
        });
      } else {
        const existing = certMap.get(cert.id)!;
        if (!existing.documentIds.includes(cert.documentId)) {
          existing.documentIds.push(cert.documentId!);
        }
      }
    }

    // Group audits
    const auditMap = new Map<string, AuditSummary>();
    for (const audit of allAudits) {
      if (!auditMap.has(audit.auditId)) {
        auditMap.set(audit.auditId, {
          auditId: audit.auditId,
          type: audit.type,
          auditor: audit.auditor,
          result: audit.result,
          findings: audit.findings?.length || 0,
          criticalFindings: audit.findings?.filter(f => f.severity === 'critical').length || 0,
          auditedAt: audit.auditedAt,
        });
      }
    }

    // Calculate overall compliance
    const regulations = Array.from(regulationMap.values());
    const compliantCount = regulations.filter(r => r.status === 'compliant').length;
    const overallCompliance = regulations.length > 0 ? (compliantCount / regulations.length) * 100 : 100;

    return {
      productId,
      batchId,
      regulations,
      certifications: Array.from(certMap.values()),
      audits: Array.from(auditMap.values()),
      overallCompliance,
      generatedAt: new Date(),
    };
  }

  async initiateRecall(params: {
    productId: string;
    batchIds: string[];
    reason: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    organizationId: string;
    initiatedBy: string;
  }): Promise<RecallEvent> {
    // Record recall initiation event
    await this.recordEvent({
      organizationId: params.organizationId,
      productId: params.productId,
      eventType: TraceabilityEventType.RECALL_INITIATED,
      eventName: 'Product Recall Initiated',
      description: params.reason,
      timestamp: new Date(),
      actorId: params.initiatedBy,
      actorRole: 'recall_coordinator',
      qualityMetrics: {
        overallScore: 0,
        defectRate: 100,
        passRate: 0,
        criticalDefects: params.severity === 'critical' ? 1 : 0,
        majorDefects: params.severity === 'high' ? 1 : 0,
        minorDefects: 0,
        inspectionResults: [],
      },
      customData: {
        recallReason: params.reason,
        recallSeverity: params.severity,
        affectedBatches: params.batchIds,
      },
    });

    const recallEvent: RecallEvent = {
      id: randomUUID(),
      productId: params.productId,
      batchIds: params.batchIds,
      reason: params.reason,
      severity: params.severity,
      status: 'initiated',
      initiatedAt: new Date(),
      affectedQuantity: 0, // Would calculate from inventory
      recoveredQuantity: 0,
      actions: [],
    };

    this.eventEmitter.emit('recall.initiated', { recall: recallEvent });
    return recallEvent;
  }

  async updateRecallAction(recallId: string, action: {
    id: string;
    type: 'notification' | 'return' | 'destruction' | 'replacement' | 'repair';
    target: string;
    quantity: number;
    dueDate: Date;
    status?: 'pending' | 'in_progress' | 'completed' | 'failed';
  }): Promise<RecallEvent> {
    // This would update a recall event in a dedicated table
    // For now, emit event
    this.eventEmitter.emit('recall.action_updated', { recallId, action });

    return {} as RecallEvent;
  }

  async getRecallEvents(productId?: string, organizationId?: string): Promise<RecallEvent[]> {
    // Query recall initiation events
    const records = await this.traceabilityRepository.find({
      where: {
        productId,
        organizationId,
        eventType: TraceabilityEventType.RECALL_INITIATED,
      },
      order: { timestamp: 'DESC' },
    });

    return records.map(r => ({
      id: r.id,
      productId: r.productId,
      batchIds: r.customData?.affectedBatches || [],
      reason: r.customData?.recallReason || r.description || '',
      severity: r.customData?.recallSeverity || 'medium',
      status: 'initiated',
      initiatedAt: r.timestamp,
      affectedQuantity: 0,
      recoveredQuantity: 0,
      actions: [],
    }));
  }

  async verifyProductAuthenticity(productId: string, serialNumber?: string, organizationId?: string): Promise<{
    authentic: boolean;
    confidence: number;
    checks: AuthenticityCheck[];
    productTrace: ProductTrace;
  }> {
    const trace = await this.getProductTrace(productId, organizationId || '');

    const checks: AuthenticityCheck[] = [
      {
        name: 'Chain Integrity',
        passed: trace.chainValid,
        details: trace.gaps.length === 0 ? 'Complete traceability chain' : `Gaps found: ${trace.gaps.join(', ')}`,
        weight: 0.4,
      },
      {
        name: 'Blockchain Anchoring',
        passed: trace.events.every(e => e.blockchainConfirmed),
        details: 'All events anchored on blockchain',
        weight: 0.3,
      },
      {
        name: 'Certification Validity',
        passed: trace.events.some(e => e.certifications?.some((c: any) => c.status === 'valid')),
        details: 'Valid certifications present',
        weight: 0.2,
      },
      {
        name: 'Serial Number Match',
        passed: !serialNumber || trace.serialNumber === serialNumber,
        details: serialNumber ? `Serial ${serialNumber} ${trace.serialNumber === serialNumber ? 'matches' : 'does not match'}` : 'No serial number provided',
        weight: 0.1,
      },
    ];

    const totalWeight = checks.reduce((sum, c) => sum + c.weight, 0);
    const passedWeight = checks.filter(c => c.passed).reduce((sum, c) => sum + c.weight, 0);
    const confidence = (passedWeight / totalWeight) * 100;

    return {
      authentic: confidence > 70,
      confidence,
      checks,
      productTrace: trace,
    };
  }

  async getSupplyChainVisibility(params: {
    organizationId: string;
    productIds?: string[];
    batchIds?: string[];
    facilityIds?: string[];
    fromDate?: Date;
    toDate?: Date;
  }): Promise<{
    products: ProductVisibility[];
    alerts: VisibilityAlert[];
    summary: VisibilitySummary;
  }> {
    // Get latest events for each product/batch
    const where: any = { organizationId: params.organizationId };
    if (params.fromDate) where.timestamp = Between(params.fromDate, params.toDate || new Date());

    const events = await this.traceabilityRepository.find({
      where,
      order: { timestamp: 'DESC' },
    });

    // Group by product
    const productMap = new Map<string, TraceabilityRecord[]>();
    for (const event of events) {
      if (!productMap.has(event.productId)) productMap.set(event.productId, []);
      productMap.get(event.productId)!.push(event);
    }

    const products: ProductVisibility[] = [];
    for (const [productId, productEvents] of productMap) {
      const latest = productEvents[0];
      products.push({
        productId,
        batchId: latest.batchId,
        serialNumber: latest.serialNumber,
        currentStatus: latest.eventName,
        currentLocation: latest.locationName,
        currentFacility: latest.facilityName,
        currentActor: latest.actorName,
        lastEventAt: latest.timestamp,
        blockchainConfirmed: !!latest.blockchainTxHash,
        eventCount: productEvents.length,
      });
    }

    // Generate alerts
    const alerts: VisibilityAlert[] = [];
    const now = new Date();
    for (const product of products) {
      const hoursSinceUpdate = (now.getTime() - product.lastEventAt.getTime()) / (1000 * 60 * 60);
      if (hoursSinceUpdate > 72) {
        alerts.push({
          type: 'STALE_DATA',
          severity: 'warning',
          productId: product.productId,
          message: `No updates for ${Math.round(hoursSinceUpdate)} hours`,
        });
      }
      if (!product.blockchainConfirmed) {
        alerts.push({
          type: 'NOT_ON_CHAIN',
          severity: 'info',
          productId: product.productId,
          message: 'Latest event not yet anchored on blockchain',
        });
      }
    }

    return {
      products,
      alerts,
      summary: {
        totalProducts: products.length,
        confirmedOnChain: products.filter(p => p.blockchainConfirmed).length,
        staleProducts: alerts.filter(a => a.type === 'STALE_DATA').length,
        alertCount: alerts.length,
      },
    };
  }

  private mapToTraceEvent(record: TraceabilityRecord): TraceEvent {
    return {
      id: record.id,
      eventType: record.eventType,
      eventName: record.eventName,
      description: record.description,
      timestamp: record.timestamp,
      location: record.locationId ? {
        id: record.locationId,
        name: record.locationName,
        lat: record.latitude ? Number(record.latitude) : undefined,
        lng: record.longitude ? Number(record.longitude) : undefined,
      } : undefined,
      facility: record.facilityId ? {
        id: record.facilityId,
        name: record.facilityName,
      } : undefined,
      actor: record.actorId ? {
        id: record.actorId,
        name: record.actorName,
        role: record.actorRole,
      } : undefined,
      measurements: record.measurements,
      certifications: record.certifications,
      documents: record.documents,
      iotData: record.iotData,
      environmentalConditions: record.environmentalConditions,
      qualityMetrics: record.qualityMetrics,
      complianceData: record.complianceData,
      blockchainTxHash: record.blockchainTxHash,
      blockchainBlockNumber: record.blockchainBlockNumber,
      blockchainConfirmed: !!record.blockchainTxHash,
    };
  }
}

export interface AuthenticityCheck {
  name: string;
  passed: boolean;
  details: string;
  weight: number;
}

export interface ProductVisibility {
  productId: string;
  batchId?: string;
  serialNumber?: string;
  currentStatus: string;
  currentLocation?: string;
  currentFacility?: string;
  currentActor?: string;
  lastEventAt: Date;
  blockchainConfirmed: boolean;
  eventCount: number;
}

export interface VisibilityAlert {
  type: string;
  severity: 'info' | 'warning' | 'critical';
  productId: string;
  message: string;
}

export interface VisibilitySummary {
  totalProducts: number;
  confirmedOnChain: number;
  staleProducts: number;
  alertCount: number;
}
