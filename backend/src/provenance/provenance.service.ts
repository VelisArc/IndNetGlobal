import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomInt } from 'crypto';

import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalDate,
  optionalUuid,
  parsePagination,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

import {
  ProvenanceAsset,
  ProvenanceCertificate,
  ProvenanceEvent,
  ProvenanceVerification,
  PROVENANCE_ASSET_STATUSES,
  PROVENANCE_CERTIFICATE_STATUSES,
  PROVENANCE_EVENT_TYPES,
} from './entities/provenance.entity';
import {
  GENESIS_HASH,
  certificateToken,
  computeMerkleRoot,
  hashEvent,
  normalisePayload,
  verifyDetailedChain,
} from './provenance-math.util';

export { PROVENANCE_ASSET_STATUSES, PROVENANCE_EVENT_TYPES } from './entities/provenance.entity';

interface Actor {
  id?: string;
  organization_id: string;
  [key: string]: unknown;
}

/** A short, readable label for an actor without leaking credentials. */
function actorLabel(user: Actor | undefined, fallback = 'system'): string {
  if (!user) return fallback;
  const candidate = user.full_name ?? user.name ?? user.email ?? user.sub ?? user.id;
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : fallback;
}

/**
 * Tamper-evident provenance ledger.
 *
 * Every asset owns an append-only hash chain. Each event stores the SHA-256 of
 * the previous event plus its own canonical content, so a modification of any
 * historical record breaks all subsequent links. Merkle roots provide a single
 * attestation for a whole chain, and certificates expose a public verification
 * token that does not grant write access.
 */
@Injectable()
export class ProvenanceService {
  private readonly logger = new Logger(ProvenanceService.name);

  constructor(
    @InjectRepository(ProvenanceAsset)
    private readonly assetRepo: Repository<ProvenanceAsset>,
    @InjectRepository(ProvenanceEvent)
    private readonly eventRepo: Repository<ProvenanceEvent>,
    @InjectRepository(ProvenanceCertificate)
    private readonly certificateRepo: Repository<ProvenanceCertificate>,
    @InjectRepository(ProvenanceVerification)
    private readonly verificationRepo: Repository<ProvenanceVerification>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ---------------------------------------------------------------- summary

  async summary(orgId: string) {
    const [assets, events, certificates, verifications] = await Promise.all([
      this.assetRepo.count({ where: { organization_id: orgId } }),
      this.eventRepo.count({ where: { organization_id: orgId } }),
      this.certificateRepo.count({ where: { organization_id: orgId } }),
      this.verificationRepo.count({ where: { organization_id: orgId } }),
    ]);
    const byStatus = await this.assetRepo
      .createQueryBuilder('asset')
      .select('asset.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('asset.organization_id = :orgId', { orgId })
      .groupBy('asset.status')
      .getRawMany<{ status: string; count: string }>();
    return {
      assets,
      events,
      certificates,
      verifications,
      assets_by_status: Object.fromEntries(
        byStatus.map((row) => [row.status, Number(row.count)]),
      ),
      supported_event_types: [...PROVENANCE_EVENT_TYPES],
      genesis_hash: GENESIS_HASH,
    };
  }

  // ----------------------------------------------------------------- assets

  async listAssets(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const qb = this.assetRepo
      .createQueryBuilder('asset')
      .where('asset.organization_id = :orgId', { orgId });

    if (query.status) {
      qb.andWhere('asset.status = :status', {
        status: requireEnum(query.status, 'status', PROVENANCE_ASSET_STATUSES),
      });
    }
    if (query.category) {
      qb.andWhere('asset.category = :category', {
        category: requireString(query.category, 'category', { max: 100 }),
      });
    }
    if (query.q) {
      const term = `%${requireString(query.q, 'q', { min: 1, max: 100 })}%`;
      qb.andWhere(
        '(asset.asset_code ILIKE :term OR asset.name ILIKE :term OR asset.serial_number ILIKE :term)',
        { term },
      );
    }
    const [items, total] = await qb
      .orderBy('asset.created_at', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async getAsset(orgId: string, asset_id: string) {
    const asset = await this.assetRepo.findOne({
      where: { id: asset_id, organization_id: orgId },
    });
    if (!asset) throw new NotFoundException('Provenance asset not found');
    return asset;
  }

  async registerAsset(user: Actor, body: any) {
    requireFields(body, ['asset_code', 'name']);
    const orgId = user.organization_id;
    const assetCode = requireString(body.asset_code, 'asset_code', {
      required: true,
      min: 2,
      max: 100,
    })!;
    const name = requireString(body.name, 'name', { required: true, max: 200 })!;

    const asset = this.assetRepo.create({
      organization_id: orgId,
      asset_code: assetCode,
      name,
      category: requireString(body.category, 'category', { max: 100 }) ?? '',
      serial_number: requireString(body.serial_number, 'serial_number', { max: 120 }) ?? null,
      sku: requireString(body.sku, 'sku', { max: 120 }) ?? null,
      linked_entity_type:
        requireString(body.linked_entity_type, 'linked_entity_type', { max: 60 }) ?? null,
      linked_entity_id: optionalUuidValue(body.linked_entity_id, 'linked_entity_id'),
      status: 'registered',
      current_hash: GENESIS_HASH,
      event_count: 0,
      merkle_root: GENESIS_HASH,
      metadata: normalisePayload(body.metadata),
      created_by: user.id ?? null,
    });

    let saved: ProvenanceAsset;
    try {
      saved = await this.assetRepo.save(asset);
    } catch (error) {
      throw new ConflictException(
        `Asset code "${assetCode}" already exists in this organization`,
      );
    }

    // The registration itself is the first immutable ledger event.
    await this.appendEventInternal(user, saved.id, {
      event_type: 'registered',
      description: `Asset ${saved.asset_code} registered on the provenance ledger`,
      location: requireString(body.location, 'location', { max: 200 }) ?? '',
      occurred_at: body.occurred_at,
      payload: { name: saved.name, category: saved.category, serial: saved.serial_number },
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'provenance.asset_registered',
      resource_type: 'provenance_asset',
      resource_id: saved.id,
      metadata: { asset_code: saved.asset_code, name: saved.name },
    });
    await this.webhooks?.dispatchEvent(orgId, 'provenance.asset.registered', {
      asset_id: saved.id,
      asset_code: saved.asset_code,
    });
    return this.getAsset(orgId, saved.id);
  }

  // ----------------------------------------------------------------- events

  private async appendEventInternal(
    user: Actor,
    assetId: string,
    input: {
      event_type: string;
      description?: string;
      location?: string;
      occurred_at?: unknown;
      payload?: unknown;
    },
  ): Promise<ProvenanceEvent> {
    const asset = await this.assetRepo.findOne({
      where: { id: assetId, organization_id: user.organization_id },
    });
    if (!asset) throw new NotFoundException('Provenance asset not found');

    const eventType = requireEnum(input.event_type, 'event_type', PROVENANCE_EVENT_TYPES);
    const occurredAt = input.occurred_at
      ? (optionalDate(input.occurred_at, 'occurred_at') ?? new Date())
      : new Date();
    const occurredAtIso = occurredAt.toISOString();
    const sequence = asset.event_count + 1;
    const payload = normalisePayload(input.payload);
    const eventHash = hashEvent({
      sequence,
      previous_hash: asset.current_hash,
      event_type: eventType,
      asset_id: asset.id,
      organization_id: asset.organization_id,
      occurred_at: occurredAtIso,
      payload,
    });

    const event = this.eventRepo.create({
      organization_id: asset.organization_id,
      asset_id: asset.id,
      sequence,
      event_type: eventType,
      previous_hash: asset.current_hash,
      event_hash: eventHash,
      occurred_at: occurredAt,
      location: input.location ?? '',
      description: input.description ?? '',
      payload,
      actor_name: actorLabel(user),
      actor_user_id: user.id ?? null,
    });

    let saved: ProvenanceEvent;
    try {
      saved = await this.eventRepo.save(event);
    } catch {
      throw new ConflictException(
        'Ledger sequence conflict — retry this event against the current chain head',
      );
    }

    const eventHashes = await this.eventRepo
      .find({
        where: { asset_id: asset.id, organization_id: asset.organization_id },
        select: { event_hash: true },
        order: { sequence: 'ASC' },
      })
      .then((rows) => rows.map((row) => row.event_hash));
    asset.current_hash = saved.event_hash;
    asset.event_count = sequence;
    asset.merkle_root = computeMerkleRoot(eventHashes);
    if (eventType === 'recalled' || eventType === 'retired') {
      asset.status = eventType === 'recalled' ? 'recalled' : 'retired';
    } else if (eventType === 'shipped') {
      asset.status = 'in_transit';
    } else if (eventType === 'received' || eventType === 'stored') {
      asset.status = 'received';
    } else if (eventType === 'inspected' || eventType === 'certified') {
      asset.status = 'in_service';
    }
    await this.assetRepo.save(asset);
    return saved;
  }

  async appendEvent(user: Actor, asset_id: string, body: any) {
    requireFields(body, ['event_type']);
    const saved = await this.appendEventInternal(user, asset_id, {
      event_type: body.event_type,
      description: requireString(body.description, 'description', { max: 2000 }),
      location: requireString(body.location, 'location', { max: 200 }),
      occurred_at: body.occurred_at,
      payload: body.payload,
    });
    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action: 'provenance.event_appended',
      resource_type: 'provenance_event',
      resource_id: saved.id,
      metadata: { asset_id: asset_id, sequence: saved.sequence, event_type: saved.event_type },
    });
    await this.webhooks?.dispatchEvent(
      user.organization_id,
      'provenance.event.appended',
      { asset_id: asset_id, event_id: saved.id, event_type: saved.event_type },
    );
    return saved;
  }

  async listEvents(orgId: string, asset_id: string, query: any = {}) {
    await this.getAsset(orgId, asset_id);
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const qb = this.eventRepo
      .createQueryBuilder('event')
      .where('event.organization_id = :orgId', { orgId })
      .andWhere('event.asset_id = :asset_id', { asset_id });
    if (query.event_type) {
      qb.andWhere('event.event_type = :eventType', {
        event_type: requireEnum(query.event_type, 'event_type', PROVENANCE_EVENT_TYPES),
      });
    }
    const [items, total] = await qb
      .orderBy('event.sequence', 'ASC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  // -------------------------------------------------------------- integrity

  private async loadChain(orgId: string, asset_id: string): Promise<ProvenanceEvent[]> {
    return this.eventRepo.find({
      where: { organization_id: orgId, asset_id: asset_id },
      order: { sequence: 'ASC' },
    });
  }

  async verifyChain(orgId: string, asset_id: string, actor?: Actor) {
    const asset = await this.getAsset(orgId, asset_id);
    const events = await this.loadChain(orgId, asset_id);
    const result = verifyDetailedChain(
      events.map((event) => ({
        sequence: event.sequence,
        previous_hash: event.previous_hash,
        event_hash: event.event_hash,
        event_type: event.event_type,
        asset_id: event.asset_id,
        organization_id: event.organization_id,
        occurred_at: event.occurred_at.toISOString(),
        payload: event.payload,
      })),
    );
    const merkleRoot = computeMerkleRoot(events.map((event) => event.event_hash));
    const merkleMatches = merkleRoot === asset.merkle_root;
    const record = this.verificationRepo.create({
      organization_id: orgId,
      asset_id: asset_id,
      certificate_id: null,
      public_token: '',
      method: 'chain',
      result: result.valid && merkleMatches ? 'valid' : 'invalid',
      events_checked: events.length,
      details: {
        issues: result.issues,
        first_invalid_sequence: result.firstInvalidSequence,
        merkle_root: merkleRoot,
        merkle_matches: merkleMatches,
      },
      verified_by: actorLabel(actor),
    });
    await this.verificationRepo.save(record);
    return {
      asset_id: asset_id,
      asset_code: asset.asset_code,
      valid: result.valid && merkleMatches,
      events_checked: result.checked,
      issues: result.issues,
      first_invalid_sequence: result.firstInvalidSequence,
      chain_head: asset.current_hash,
      merkle_root: merkleRoot,
      merkle_matches: merkleMatches,
      verification_id: record.id,
    };
  }

  /** Follow custody links across assets to build a forward/backward trace. */
  async trace(orgId: string, asset_id: string, depth = 3, direction: 'both' | 'forward' | 'backward' = 'both') {
    const root = await this.getAsset(orgId, asset_id);
    const boundedDepth = Math.min(Math.max(requireNumber(depth, 'depth', { min: 0, max: 6 }) ?? 3, 0), 6);
    const visited = new Set<string>([root.id]);
    const nodes: Array<{ id: string; asset_code: string; name: string; status: string; hop: number }> = [
      { id: root.id, asset_code: root.asset_code, name: root.name, status: root.status, hop: 0 },
    ];
    const edges: Array<{ from: string; to: string; event_type: string; sequence: number }> = [];
    let frontier = [root.id];

    for (let hop = 1; hop <= boundedDepth && frontier.length > 0; hop += 1) {
      const next: string[] = [];
      const events = await this.eventRepo
        .createQueryBuilder('event')
        .where('event.organization_id = :orgId', { orgId })
        .andWhere('event.asset_id IN (:...ids)', { ids: frontier })
        .orderBy('event.sequence', 'ASC')
        .getMany();
      for (const event of events) {
        const payload = event.payload ?? {};
        const links = [
          { key: 'linked_asset_id', dir: 'forward' as const },
          { key: 'to_asset_id', dir: 'forward' as const },
          { key: 'parent_asset_id', dir: 'backward' as const },
          { key: 'from_asset_id', dir: 'backward' as const },
        ];
        for (const link of links) {
          if (direction !== 'both' && link.dir !== direction) continue;
          const linkedId = payload[link.key];
          if (typeof linkedId !== 'string' || visited.has(linkedId)) continue;
          const linked = await this.assetRepo.findOne({
            where: { id: linkedId, organization_id: orgId },
          });
          if (!linked) continue;
          visited.add(linkedId);
          next.push(linkedId);
          nodes.push({
            id: linked.id,
            asset_code: linked.asset_code,
            name: linked.name,
            status: linked.status,
            hop,
          });
          edges.push({
            from: link.dir === 'forward' ? event.asset_id : linked.id,
            to: link.dir === 'forward' ? linked.id : event.asset_id,
            event_type: event.event_type,
            sequence: event.sequence,
          });
        }
      }
      frontier = next;
    }
    return { root_asset_id: root.id, nodes, edges, depth: boundedDepth, direction };
  }

  /** Issue a recall on an asset and every descendant found in its custody graph. */
  async recall(user: Actor, asset_id: string, body: any) {
    const reason = requireString(body?.reason, 'reason', {
      required: true,
      min: 5,
      max: 1000,
    })!;
    const graph = await this.trace(user.organization_id, asset_id, 4, 'forward');
    const affected = [asset_id, ...graph.nodes.filter((n) => n.hop > 0).map((n) => n.id)];
    const events: ProvenanceEvent[] = [];
    for (const id of affected) {
      events.push(
        await this.appendEventInternal(user, id, {
          event_type: 'recalled',
          description: `Recall: ${reason}`,
          payload: {
            reason,
            root_asset_id: asset_id,
            recalled_asset_count: affected.length,
          },
        }),
      );
    }
    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action: 'provenance.recall_issued',
      resource_type: 'provenance_asset',
      resource_id: asset_id,
      metadata: { affected_assets: affected.length, reason },
    });
    await this.webhooks?.dispatchEvent(user.organization_id, 'provenance.recall.issued', {
      root_asset_id: asset_id,
      affected_assets: affected,
    });
    return { root_asset_id: asset_id, affected_assets: affected, events };
  }

  // ----------------------------------------------------------- certificates

  async issueCertificate(user: Actor, asset_id: string, body: any) {
    const orgId = user.organization_id;
    const asset = await this.getAsset(orgId, asset_id);
    const verification = await this.verifyChain(orgId, asset_id, user);
    if (!verification.valid) {
      throw new BadRequestException(
        'Cannot certify a broken chain: ' + verification.issues.slice(0, 3).join('; '),
      );
    }
    const validUntil = optionalDate(body?.valid_until, 'valid_until') ?? null;
    if (validUntil && validUntil.getTime() <= Date.now()) {
      throw new BadRequestException('valid_until must be in the future');
    }
    const number = `PRV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomInt(10000, 99999)}`;
    const token = certificateToken(orgId, number);
    const certificate = this.certificateRepo.create({
      organization_id: orgId,
      asset_id: asset.id,
      certificate_number: number,
      public_token: token,
      issued_to: requireString(body?.issued_to, 'issued_to', { max: 200 }) ?? '',
      status: 'active',
      chain_head: asset.current_hash,
      merkle_root: asset.merkle_root,
      event_count: asset.event_count,
      valid_until: validUntil,
      summary: {
        asset_code: asset.asset_code,
        name: asset.name,
        category: asset.category,
        serial_number: asset.serial_number,
        event_count: asset.event_count,
      },
      issued_by: user.id ?? null,
    });
    const saved = await this.certificateRepo.save(certificate);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'provenance.certificate_issued',
      resource_type: 'provenance_certificate',
      resource_id: saved.id,
      metadata: { certificate_number: number, asset_id: asset_id },
    });
    await this.webhooks?.dispatchEvent(orgId, 'provenance.certificate.issued', {
      certificate_id: saved.id,
      asset_id: asset_id,
    });
    return saved;
  }

  async listCertificates(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.status) {
      where.status = requireEnum(query.status, 'status', PROVENANCE_CERTIFICATE_STATUSES);
    }
    if (query.asset_id) where.asset_id = query.asset_id;
    const [items, total] = await this.certificateRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async getCertificate(orgId: string, certificate_id: string) {
    const certificate = await this.certificateRepo.findOne({
      where: { id: certificate_id, organization_id: orgId },
    });
    if (!certificate) throw new NotFoundException('Provenance certificate not found');
    return certificate;
  }

  async revokeCertificate(user: Actor, certificate_id: string, reason?: string) {
    const certificate = await this.getCertificate(user.organization_id, certificate_id);
    if (certificate.status === 'revoked') {
      throw new BadRequestException('Certificate is already revoked');
    }
    certificate.status = 'revoked';
    certificate.summary = {
      ...(certificate.summary ?? {}),
      revocation_reason: requireString(reason, 'reason', { max: 500 }) ?? '',
      revoked_at: new Date().toISOString(),
    };
    await this.certificateRepo.save(certificate);
    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action: 'provenance.certificate_revoked',
      resource_type: 'provenance_certificate',
      resource_id: certificate_id,
      metadata: { certificate_number: certificate.certificate_number },
    });
    return certificate;
  }

  /**
   * Public-facing verification by token. The token is a hash, not a credential:
   * it never authorises writes and reveals only the attested summary.
   */
  async verifyByToken(token: string, actorLabelValue = 'public') {
    const normalised = requireString(token, 'token', { required: true, min: 8, max: 64 })!;
    const certificate = await this.certificateRepo.findOne({
      where: { public_token: normalised },
    });
    if (!certificate) throw new NotFoundException('Certificate token not found');
    const chain = await this.verifyChain(certificate.organization_id, certificate.asset_id, {
      organization_id: certificate.organization_id,
      full_name: actorLabelValue,
    });
    const expired =
      certificate.valid_until !== null &&
      certificate.valid_until.getTime() < Date.now();
    const valid =
      chain.valid &&
      certificate.status === 'active' &&
      !expired &&
      certificate.chain_head === chain.chain_head;
    const record = this.verificationRepo.create({
      organization_id: certificate.organization_id,
      asset_id: certificate.asset_id,
      certificate_id: certificate.id,
      public_token: certificate.public_token,
      method: 'public_token',
      result: valid ? 'valid' : 'invalid',
      events_checked: chain.events_checked,
      details: {
        certificate_status: certificate.status,
        expired,
        issues: chain.issues,
        chain_head_matches: certificate.chain_head === chain.chain_head,
      },
      verified_by: actorLabelValue,
    });
    await this.verificationRepo.save(record);
    return {
      valid,
      certificate_number: certificate.certificate_number,
      status: certificate.status,
      expired,
      issued_to: certificate.issued_to,
      summary: certificate.summary,
      chain_head: certificate.chain_head,
      merkle_root: certificate.merkle_root,
      events_checked: chain.events_checked,
      issues: chain.issues,
      verified_at: record.created_at,
    };
  }

  async listVerifications(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const [items, total] = await this.verificationRepo.findAndCount({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }
}

/** Optional UUID that rejects malformed values but accepts null/empty. */
function optionalUuidValue(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  optionalUuid(value, field);
  return String(value);
}
