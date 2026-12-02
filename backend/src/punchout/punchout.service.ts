import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Role } from '../auth/dto/login.dto';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  parseBoundedInt,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import {
  PUNCHOUT_ENDPOINT_STATUSES,
  PUNCHOUT_EVENT_TYPES,
  PUNCHOUT_PROTOCOLS,
  PUNCHOUT_RETURN_STATUSES,
  PUNCHOUT_SESSION_STATUSES,
  PunchoutBasketItem,
  PunchoutEndpoint,
  PunchoutEndpointStatus,
  PunchoutEvent,
  PunchoutEventType,
  PunchoutProtocol,
  PunchoutReturn,
  PunchoutReturnStatus,
  PunchoutSession,
  PunchoutSessionStatus,
} from './entities';
import {
  basketTotals,
  buildCxmlMessage,
  buildOciFields,
  encodeOciFields,
  isReturnable,
  round2,
  sessionLifetime,
  validateCxmlMessage,
  validateOciFields,
} from './punchout-math.util';

const URL_RE = /^https:\/\//i;
const MAX_BASKET_ROWS = 200;

const SESSION_TRANSITIONS: Record<PunchoutSessionStatus, PunchoutSessionStatus[]> = {
  open: ['browsing', 'cancelled', 'expired'],
  browsing: ['returned', 'cancelled', 'expired'],
  returned: [],
  expired: [],
  cancelled: [],
};

const RETURN_TRANSITIONS: Record<PunchoutReturnStatus, PunchoutReturnStatus[]> = {
  draft: ['sent', 'rejected'],
  sent: ['acknowledged', 'rejected'],
  acknowledged: [],
  rejected: [],
};

export interface PunchoutActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Punchout catalogue session engine: buyer endpoints, session lifetime,
 * basket capture, and protocol-accurate return payloads (OCI field set or
 * cXML PunchOutOrderMessage). Payloads are generated and stored locally;
 * nothing is transmitted to an external system from here.
 */
@Injectable()
export class PunchoutService {
  private readonly logger = new Logger(PunchoutService.name);

  constructor(
    @InjectRepository(PunchoutEndpoint)
    private readonly endpoints: Repository<PunchoutEndpoint>,
    @InjectRepository(PunchoutSession)
    private readonly sessions: Repository<PunchoutSession>,
    @InjectRepository(PunchoutBasketItem)
    private readonly items: Repository<PunchoutBasketItem>,
    @InjectRepository(PunchoutReturn)
    private readonly returns: Repository<PunchoutReturn>,
    @InjectRepository(PunchoutEvent)
    private readonly events: Repository<PunchoutEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------- internals

  private async emit(
    org: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(
        `Punchout event ${topic} could not be dispatched: ${String(error)}`,
      );
    }
  }

  private async log(
    actor: PunchoutActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Punchout audit ${action} failed: ${String(error)}`);
    }
  }

  private async event(
    org: string,
    type: PunchoutEventType,
    summary: string,
    detail = '',
    refs: {
      endpoint_id?: string | null;
      session_id?: string | null;
      return_id?: string | null;
    } = {},
    actorId: string | null = null,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organization_id: org,
        endpoint_id: refs.endpoint_id ?? null,
        session_id: refs.session_id ?? null,
        return_id: refs.return_id ?? null,
        event_type: type,
        summary,
        detail,
        actor_id: actorId,
      }),
    );
  }

  private async endpointOrFail(
    org: string,
    id: string,
  ): Promise<PunchoutEndpoint> {
    requireUuid(id, 'endpoint_id');
    const row = await this.endpoints.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Punchout endpoint not found');
    return row;
  }

  private async sessionOrFail(
    org: string,
    id: string,
  ): Promise<PunchoutSession> {
    requireUuid(id, 'session_id');
    const row = await this.sessions.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Punchout session not found');
    return row;
  }

  private async returnOrFail(
    org: string,
    id: string,
  ): Promise<PunchoutReturn> {
    requireUuid(id, 'return_id');
    const row = await this.returns.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Punchout return not found');
    return row;
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, {
        pattern: `${prefix}-${stamp}-%`,
      })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  /** 256-bit correlation token, hex encoded, never re-used. */
  private newToken(): string {
    return randomBytes(32).toString('hex');
  }

  private requireReturnUrl(value: unknown): string {
    const url = requireString(value, 'return_url', { required: true, max: 500 })!;
    if (!URL_RE.test(url)) {
      throw new BadRequestException('return_url must be an https:// URL');
    }
    return url;
  }

  private async refreshSessionTotals(session: PunchoutSession): Promise<void> {
    const rows = await this.items.find({
      where: { organization_id: session.organization_id, session_id: session.id },
    });
    const totals = basketTotals(rows);
    session.item_count = totals.item_count;
    session.total_amount = totals.total_amount;
  }

  /** Recompute lifetime; an expired open session is closed out by the sweep. */
  async sweepExpired(actor: PunchoutActor): Promise<number> {
    const org = actor.organization_id;
    const open = await this.sessions.find({
      where: { organization_id: org, status: 'open' },
    });
    const browsing = await this.sessions.find({
      where: { organization_id: org, status: 'browsing' },
    });
    let expired = 0;
    for (const session of [...open, ...browsing]) {
      const life = sessionLifetime({
        opened_at: session.opened_at,
        ttl_minutes: 60,
      });
      if (life.state !== 'expired') continue;
      session.status = 'expired';
      session.closed_at = new Date();
      await this.sessions.save(session);
      await this.event(
        org,
        'session_expired',
        `Session ${session.session_number} expired`,
        'Session lifetime elapsed before a basket was returned',
        { session_id: session.id, endpoint_id: session.endpoint_id },
        actor.id,
      );
      expired += 1;
    }
    return expired;
  }

  // ---------------------------------------------------------------- summary

  async summary(actor: PunchoutActor) {
    const org = actor.organization_id;
    const statuses: Record<string, number> = {};
    for (const status of PUNCHOUT_SESSION_STATUSES) statuses[status] = 0;
    const rows = await this.sessions
      .createQueryBuilder('s')
      .select('s.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('s.organization_id = :org', { org })
      .groupBy('s.status')
      .getRawMany<{ status: PunchoutSessionStatus; count: string }>();
    for (const row of rows) statuses[row.status] = Number(row.count) || 0;

    const live = statuses.open + statuses.browsing;
    const returned = statuses.returned;
    const total = PUNCHOUT_SESSION_STATUSES.reduce(
      (sum, status) => sum + statuses[status],
      0,
    );

    const returns = await this.returns
      .createQueryBuilder('r')
      .select('COALESCE(SUM(r.total_amount), 0)', 'total')
      .addSelect('COUNT(*)', 'count')
      .where('r.organization_id = :org', { org })
      .andWhere("r.status IN ('sent','acknowledged')")
      .getRawOne<{ total: string; count: string }>();

    return {
      endpoints: {
        active: await this.endpoints.count({
          where: { organization_id: org, status: 'active' },
        }),
        total: await this.endpoints.count({ where: { organization_id: org } }),
      },
      sessions: {
        live,
        returned,
        expired: statuses.expired,
        cancelled: statuses.cancelled,
        total,
        return_rate_pct:
          total > 0 ? Math.round((returned / total) * 10000) / 100 : 0,
        by_status: statuses,
      },
      returns: {
        accepted_count: Number(returns?.count) || 0,
        accepted_value: round2(Number(returns?.total) || 0),
      },
      basket_rows: await this.items.count({ where: { organization_id: org } }),
    };
  }

  // --------------------------------------------------------------- endpoints

  async listEndpoints(actor: PunchoutActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.endpoints
      .createQueryBuilder('e')
      .where('e.organization_id = :org', { org });
    if (query.status) {
      qb.andWhere('e.status = :status', {
        status: requireEnum(query.status, 'status', PUNCHOUT_ENDPOINT_STATUSES),
      });
    }
    if (query.protocol) {
      qb.andWhere('e.protocol = :protocol', {
        protocol: requireEnum(query.protocol, 'protocol', PUNCHOUT_PROTOCOLS),
      });
    }
    qb.orderBy('e.created_at', 'DESC').take(
      parseBoundedInt(query.limit, 100, 1, 500),
    );
    return qb.getMany();
  }

  async createEndpoint(actor: PunchoutActor, body: LooseBody) {
    requireFields(body, ['code', 'name', 'buyer_identity', 'return_url']);
    const org = actor.organization_id;
    const duplicate = await this.endpoints.findOne({
      where: { organization_id: org, code: body.code.trim() },
    });
    if (duplicate) {
      throw new ConflictException('That endpoint code is already registered');
    }
    const row = this.endpoints.create({
      organization_id: org,
      code: body.code.trim(),
      name: requireString(body.name, 'name', { required: true, max: 200 })!,
      protocol:
        requireEnum<PunchoutProtocol>(body.protocol, 'protocol', PUNCHOUT_PROTOCOLS) ??
        'cxml',
      buyer_identity: requireString(body.buyer_identity, 'buyer_identity', {
        required: true,
        max: 120,
      })!,
      secret_ref: requireString(body.secret_ref, 'secret_ref', { max: 200 }) ?? '',
      return_url: this.requireReturnUrl(body.return_url),
      network_id: requireString(body.network_id, 'network_id', { max: 120 }) ?? '',
      from_domain:
        requireString(body.from_domain, 'from_domain', { max: 80 }) ?? 'IndNetGlobal',
      to_domain: requireString(body.to_domain, 'to_domain', { max: 80 }) ?? 'DUNS',
      currency: requireString(body.currency, 'currency', { max: 8 }) ?? 'INR',
      session_ttl_minutes:
        requireNumber(body.session_ttl_minutes, 'session_ttl_minutes', {
          min: 5,
          max: 1440,
        }) ?? 60,
      status: 'draft',
      notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
      created_by: actor.id,
    });
    const saved = await this.endpoints.save(row);
    await this.event(
      org,
      'endpoint_created',
      `Punchout endpoint ${saved.code} created`,
      saved.protocol,
      { endpoint_id: saved.id },
      actor.id,
    );
    await this.log(actor, 'punchout_endpoint_created', 'punchout_endpoint', saved.id, {
      code: saved.code,
      protocol: saved.protocol,
    });
    await this.emit(org, 'punchout.endpoint.created', { endpoint_id: saved.id });
    return saved;
  }

  async setEndpointStatus(
    actor: PunchoutActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    const row = await this.endpointOrFail(org, id);
    const next = requireEnum<PunchoutEndpointStatus>(
      body.status,
      'status',
      PUNCHOUT_ENDPOINT_STATUSES,
    );
    const from = row.status;
    if (from === next) return row;
    if (next === 'suspended' || next === 'draft') {
      const live = await this.sessions.count({
        where: { organization_id: org, endpoint_id: id, status: 'open' },
      });
      if (live > 0) {
        throw new ConflictException(
          `${live} open session(s) are still attached to this endpoint`,
        );
      }
    }
    row.status = next;
    const saved = await this.endpoints.save(row);
    const type: PunchoutEventType =
      next === 'active'
        ? 'endpoint_activated'
        : next === 'suspended'
          ? 'endpoint_suspended'
          : 'endpoint_created';
    await this.event(
      org,
      type,
      `Endpoint ${saved.code} moved ${from} -> ${next}`,
      '',
      { endpoint_id: saved.id },
      actor.id,
    );
    await this.log(actor, 'punchout_endpoint_status', 'punchout_endpoint', saved.id, {
      from,
      to: next,
    });
    return saved;
  }

  // ---------------------------------------------------------------- sessions

  async listSessions(actor: PunchoutActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.sessions
      .createQueryBuilder('s')
      .where('s.organization_id = :org', { org });
    if (query.status) {
      qb.andWhere('s.status = :status', {
        status: requireEnum(query.status, 'status', PUNCHOUT_SESSION_STATUSES),
      });
    }
    if (query.endpoint_id) {
      qb.andWhere('s.endpoint_id = :endpointId', { endpointId: query.endpoint_id });
    }
    qb.orderBy('s.opened_at', 'DESC').take(
      parseBoundedInt(query.limit, 100, 1, 500),
    );
    const rows = await qb.getMany();
    return rows.map((row) => ({
      ...row,
      lifetime: sessionLifetime({
        opened_at: row.opened_at,
        ttl_minutes: 60,
      }),
    }));
  }

  async openSession(actor: PunchoutActor, body: LooseBody) {
    requireFields(body, ['endpoint_id']);
    const org = actor.organization_id;
    const endpoint = await this.endpointOrFail(org, body.endpoint_id);
    if (endpoint.status !== 'active') {
      throw new ConflictException(
        `Only an active endpoint can open sessions (this one is ${endpoint.status})`,
      );
    }
    if (STRING_IS_SECRET(body.session_token)) {
      throw new BadRequestException(
        'A caller-supplied session token is never accepted; the server issues it',
      );
    }

    const sessionNumber = await this.nextNumber(
      this.sessions,
      org,
      'session_number',
      'PO',
    );
    const token = this.newToken();
    const now = new Date();
    const expires = new Date(
      now.getTime() + endpoint.session_ttl_minutes * 60_000,
    );
    const uniqueInterfaceId =
      requireString(body.unique_interface_id, 'unique_interface_id', {
        max: 40,
      }) ?? sessionNumber;

    const saved = await this.sessions.save(
      this.sessions.create({
        organization_id: org,
        session_number: sessionNumber,
        session_token: token,
        endpoint_id: endpoint.id,
        protocol: endpoint.protocol,
        requester_id:
          requireString(body.requester_id, 'requester_id', { max: 120 }) ?? '',
        requester_name:
          requireString(body.requester_name, 'requester_name', { max: 200 }) ?? '',
        cost_centre:
          requireString(body.cost_centre, 'cost_centre', { max: 200 }) ?? '',
        unique_interface_id: uniqueInterfaceId,
        opened_at: now,
        expires_at: expires,
        browsed_at: null,
        returned_at: null,
        closed_at: null,
        item_count: 0,
        total_amount: 0,
        currency: endpoint.currency,
        status: 'open',
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.event(
      org,
      'session_opened',
      `Punchout session ${sessionNumber} opened on ${endpoint.code}`,
      `${endpoint.protocol} TTL ${endpoint.session_ttl_minutes}m`,
      { session_id: saved.id, endpoint_id: endpoint.id },
      actor.id,
    );
    await this.log(actor, 'punchout_session_opened', 'punchout_session', saved.id, {
      session_number: sessionNumber,
      protocol: endpoint.protocol,
    });
    await this.emit(org, 'punchout.session.opened', {
      session_id: saved.id,
      session_number: sessionNumber,
    });
    return saved;
  }

  async browseSession(actor: PunchoutActor, id: string) {
    const org = actor.organization_id;
    const row = await this.sessionOrFail(org, id);
    if (row.status === 'returned' || row.status === 'expired' || row.status === 'cancelled') {
      throw new ConflictException(
        `A ${row.status} session cannot be browsed`,
      );
    }
    const lifetime = sessionLifetime({
      opened_at: row.opened_at,
      ttl_minutes: 60,
    });
    if (lifetime.state === 'expired') {
      row.status = 'expired';
      row.closed_at = new Date();
      await this.sessions.save(row);
      throw new ConflictException('This session has expired');
    }
    if (row.status === 'open') row.status = 'browsing';
    row.browsed_at = new Date();
    const saved = await this.sessions.save(row);
    await this.event(
      org,
      'session_browsed',
      `Session ${saved.session_number} browsed`,
      `${lifetime.seconds_left}s of lifetime left`,
      { session_id: saved.id, endpoint_id: saved.endpoint_id },
      actor.id,
    );
    return saved;
  }

  async addItem(actor: PunchoutActor, id: string, body: LooseBody) {
    requireFields(body, ['supplier_part_id', 'quantity', 'unit_price']);
    const org = actor.organization_id;
    const session = await this.sessionOrFail(org, id);
    if (session.status !== 'open' && session.status !== 'browsing') {
      throw new ConflictException(
        `Items can only be added to an open or browsing session, this one is ${session.status}`,
      );
    }
    const existing = await this.items.count({
      where: { organization_id: org, session_id: session.id },
    });
    if (existing >= MAX_BASKET_ROWS) {
      throw new ConflictException(
        `A punchout basket is capped at ${MAX_BASKET_ROWS} lines`,
      );
    }
    const quantity = requireNumber(body.quantity, 'quantity', {
      required: true,
      min: 0,
    })!;
    if (quantity <= 0) {
      throw new BadRequestException('quantity must be greater than 0');
    }
    const unitPrice = requireNumber(body.unit_price, 'unit_price', {
      required: true,
      min: 0,
    })!;

    const saved = await this.items.save(
      this.items.create({
        organization_id: org,
        session_id: session.id,
        supplier_part_id: requireString(body.supplier_part_id, 'supplier_part_id', {
          required: true,
          max: 80,
        })!,
        supplier_part_aux_id:
          requireString(body.supplier_part_aux_id, 'supplier_part_aux_id', {
            max: 80,
          }) ?? '',
        description:
          requireString(body.description, 'description', { max: 240 }) ?? '',
        unit: requireString(body.unit, 'unit', { max: 40 }) ?? 'EA',
        quantity,
        unit_price: unitPrice,
        currency:
          requireString(body.currency, 'currency', { max: 8 }) ?? session.currency,
        buyer_part_id:
          requireString(body.buyer_part_id, 'buyer_part_id', { max: 80 }) ?? '',
        notes: requireString(body.notes, 'notes', { max: 1000 }) ?? '',
      }),
    );
    await this.refreshSessionTotals(session);
    await this.sessions.save(session);
    await this.event(
      org,
      'item_added',
      `Item ${saved.supplier_part_id} added to ${session.session_number}`,
      `qty ${quantity} @ ${unitPrice}`,
      { session_id: session.id, endpoint_id: session.endpoint_id },
      actor.id,
    );
    await this.log(actor, 'punchout_item_added', 'punchout_item', saved.id, {
      session_number: session.session_number,
      quantity,
      unit_price: unitPrice,
    });
    return saved;
  }

  async removeItem(actor: PunchoutActor, id: string, itemId: string) {
    const org = actor.organization_id;
    const session = await this.sessionOrFail(org, id);
    requireUuid(itemId, 'item_id');
    const item = await this.items.findOne({
      where: { id: itemId, organization_id: org, session_id: session.id },
    });
    if (!item) throw new NotFoundException('Basket line not found');
    await this.items.delete({ id: item.id });
    await this.refreshSessionTotals(session);
    await this.sessions.save(session);
    await this.event(
      org,
      'item_removed',
      `Item ${item.supplier_part_id} removed from ${session.session_number}`,
      '',
      { session_id: session.id, endpoint_id: session.endpoint_id },
      actor.id,
    );
    await this.log(actor, 'punchout_item_removed', 'punchout_item', item.id, {
      session_number: session.session_number,
    });
    return { removed: true, item_id: item.id };
  }

  async listItems(actor: PunchoutActor, id: string) {
    const org = actor.organization_id;
    const session = await this.sessionOrFail(org, id);
    return this.items.find({
      where: { organization_id: org, session_id: session.id },
      order: { created_at: 'ASC' },
    });
  }

  async cancelSession(actor: PunchoutActor, id: string, body: LooseBody) {
    const org = actor.organization_id;
    const row = await this.sessionOrFail(org, id);
    if (row.status === 'returned' || row.status === 'expired' || row.status === 'cancelled') {
      throw new ConflictException(`A ${row.status} session cannot be cancelled`);
    }
    row.status = 'cancelled';
    row.closed_at = new Date();
    const saved = await this.sessions.save(row);
    await this.event(
      org,
      'session_cancelled',
      `Session ${saved.session_number} cancelled`,
      requireString(body.reason, 'reason', { max: 500 }) ?? '',
      { session_id: saved.id, endpoint_id: saved.endpoint_id },
      actor.id,
    );
    await this.log(actor, 'punchout_session_cancelled', 'punchout_session', saved.id, {});
    return saved;
  }

  // ----------------------------------------------------------------- returns

  async generateReturn(actor: PunchoutActor, id: string, body: LooseBody) {
    const org = actor.organization_id;
    const session = await this.sessionOrFail(org, id);
    if (session.status !== 'open' && session.status !== 'browsing') {
      throw new ConflictException(
        `A ${session.status} session cannot be returned`,
      );
    }
    const items = await this.items.find({
      where: { organization_id: org, session_id: session.id },
      order: { created_at: 'ASC' },
    });
    const totals = basketTotals(items);
    if (!isReturnable(totals)) {
      throw new ConflictException(
        'A punchout basket needs at least one priced, quantified line',
      );
    }

    const endpoint = await this.endpointOrFail(org, session.endpoint_id);
    const returnNumber = await this.nextNumber(
      this.returns,
      org,
      'return_number',
      'POR',
    );

    const ociLines = items.map((item) => ({
      supplier_part_id: item.supplier_part_id,
      description: item.description,
      quantity: Number(item.quantity),
      unit: item.unit,
      unit_price: Number(item.unit_price),
      currency: item.currency,
      buyer_part_id: item.buyer_part_id || undefined,
    }));

    let payload = '';
    let validation: { valid: boolean; reason?: string };
    if (session.protocol === 'oci') {
      const fields = buildOciFields(
        {
          session_number: session.session_number,
          requester_id: session.requester_id,
          currency: session.currency,
        },
        ociLines,
      );
      payload = encodeOciFields(fields);
      validation = validateOciFields(fields);
    } else {
      payload = buildCxmlMessage({
        payload_id: returnNumber,
        session_token: session.session_token,
        buyer_identity: endpoint.buyer_identity,
        from_domain: endpoint.from_domain,
        to_domain: endpoint.to_domain,
        currency: session.currency,
        lines: items.map((item) => ({
          supplier_part_id: item.supplier_part_id,
          description: item.description,
          quantity: Number(item.quantity),
          unit: item.unit,
          unit_price: Number(item.unit_price),
          currency: item.currency,
        })),
      });
      validation = validateCxmlMessage(payload);
    }
    if (!validation.valid) {
      throw new ConflictException(
        `Generated return payload is invalid: ${validation.reason}`,
      );
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const ret = manager.create(PunchoutReturn, {
        organization_id: org,
        return_number: returnNumber,
        session_id: session.id,
        protocol: session.protocol,
        buyer_identity: endpoint.buyer_identity,
        return_url: endpoint.return_url,
        requester_id: session.requester_id,
        item_count: totals.item_count,
        total_amount: totals.total_amount,
        currency: session.currency,
        status: 'draft',
        payload,
        response_note: '',
        sent_at: null,
        created_by: actor.id,
      });
      const savedReturn = await manager.save(ret);
      session.status = 'returned';
      session.returned_at = new Date();
      session.closed_at = new Date();
      session.item_count = totals.item_count;
      session.total_amount = totals.total_amount;
      await manager.save(PunchoutSession, session);
      return savedReturn;
    });

    await this.event(
      org,
      'return_generated',
      `Return ${returnNumber} generated for ${session.session_number}`,
      `${totals.item_count} lines, ${totals.total_amount} ${session.currency}`,
      { session_id: session.id, endpoint_id: endpoint.id, return_id: result.id },
      actor.id,
    );
    await this.log(actor, 'punchout_return_generated', 'punchout_return', result.id, {
      return_number: returnNumber,
      total_amount: totals.total_amount,
    });
    await this.emit(org, 'punchout.return.generated', {
      return_id: result.id,
      session_id: session.id,
      total_amount: totals.total_amount,
    });
    return result;
  }

  async listReturns(actor: PunchoutActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.returns
      .createQueryBuilder('r')
      .where('r.organization_id = :org', { org });
    if (query.status) {
      qb.andWhere('r.status = :status', {
        status: requireEnum(query.status, 'status', PUNCHOUT_RETURN_STATUSES),
      });
    }
    if (query.session_id) {
      qb.andWhere('r.session_id = :sessionId', { sessionId: query.session_id });
    }
    qb.orderBy('r.created_at', 'DESC').take(
      parseBoundedInt(query.limit, 100, 1, 500),
    );
    return qb.getMany();
  }

  async getReturn(actor: PunchoutActor, id: string) {
    return this.returnOrFail(actor.organization_id, id);
  }

  /**
   * Mark a return as sent. The payload was already generated locally; this
   * records the delivery decision, it does not perform an HTTP call.
   */
  async markReturnSent(actor: PunchoutActor, id: string, body: LooseBody) {
    const org = actor.organization_id;
    const row = await this.returnOrFail(org, id);
    if (row.status !== 'draft') {
      throw new ConflictException(
        `Only a draft return can be marked sent, this one is ${row.status}`,
      );
    }
    if (!row.payload) {
      throw new ConflictException('This return has no payload to send');
    }
    row.status = 'sent';
    row.sent_at = new Date();
    const saved = await this.returns.save(row);
    await this.event(
      org,
      'return_sent',
      `Return ${saved.return_number} marked sent`,
      `Delivered to ${saved.return_url}`,
      { session_id: saved.session_id, return_id: saved.id },
      actor.id,
    );
    await this.log(actor, 'punchout_return_sent', 'punchout_return', saved.id, {
      return_number: saved.return_number,
    });
    await this.emit(org, 'punchout.return.sent', {
      return_id: saved.id,
      return_number: saved.return_number,
    });
    return saved;
  }

  async transitionReturn(
    actor: PunchoutActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    const next = requireEnum<PunchoutReturnStatus>(
      body.status,
      'status',
      PUNCHOUT_RETURN_STATUSES,
    );
    const row = await this.returnOrFail(org, id);
    const allowed = RETURN_TRANSITIONS[row.status] || [];
    if (!allowed.includes(next)) {
      throw new ConflictException(
        `Cannot move a ${row.status} return to ${next}; allowed: ${allowed.join(', ') || 'none'}`,
      );
    }
    const from = row.status;
    row.status = next;
    const note = requireString(body.response_note, 'response_note', {
      max: 1000,
    });
    if (note) row.response_note = note;
    const saved = await this.returns.save(row);
    const type: PunchoutEventType =
      next === 'acknowledged'
        ? 'return_acknowledged'
        : next === 'rejected'
          ? 'return_rejected'
          : 'return_sent';
    await this.event(
      org,
      type,
      `Return ${saved.return_number} moved ${from} -> ${next}`,
      note ?? '',
      { session_id: saved.session_id, return_id: saved.id },
      actor.id,
    );
    await this.log(actor, 'punchout_return_status', 'punchout_return', saved.id, {
      from,
      to: next,
    });
    await this.emit(org, `punchout.return.${next}`, {
      return_id: saved.id,
      return_number: saved.return_number,
    });
    return saved;
  }

  // ----------------------------------------------------------------- events

  async listEvents(actor: PunchoutActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :org', { org });
    if (query.session_id) {
      qb.andWhere('e.session_id = :sessionId', { sessionId: query.session_id });
    }
    if (query.endpoint_id) {
      qb.andWhere('e.endpoint_id = :endpointId', { endpointId: query.endpoint_id });
    }
    qb.orderBy('e.created_at', 'DESC').take(
      parseBoundedInt(query.limit, 100, 1, 500),
    );
    return qb.getMany();
  }
}

/** Guard against a caller trying to preselect its own correlation token. */
function STRING_IS_SECRET(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

export const PUNCHOUT_WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];
export const PUNCHOUT_EVENT_TYPE_LIST: readonly PunchoutEventType[] =
  PUNCHOUT_EVENT_TYPES;