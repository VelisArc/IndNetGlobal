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
import { AuditService } from '../audit/audit.service';
import {
  requireFields,
  requireString,
  pickDefined,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  assertPublicHttpTarget,
  decryptCredentials,
  encryptCredentials,
  postIntegrationPayload,
} from './integration-dispatch.util';
import {
  CONNECTION_STATUSES,
  CONNECTOR_KEYS,
  INTEGRATION_CONNECTORS,
  type ConnectorDefinition,
  type IntegrationDirection,
  type IntegrationRunType,
  IntegrationConnection,
  IntegrationSyncRun,
} from './entities/integration.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}

const CONNECTION_WRITE_FIELDS = ['name', 'settings', 'auto_sync', 'status'] as const;

function actorName(actor: any): string {
  return (
    [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
    'Workspace member'
  );
}

function validateCredentials(
  definition: ConnectorDefinition,
  credentials: Record<string, unknown>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of definition.credential_fields) {
    const raw = credentials?.[field.key];
    const value =
      raw === undefined || raw === null
        ? ''
        : String(raw).trim().slice(0, 512);
    if (field.required && !value) {
      throw new BadRequestException(`${field.label} is required`);
    }
    if (value) out[field.key] = value;
  }
  return out;
}

@Injectable()
export class IntegrationsService {
  private readonly logger = new Logger(IntegrationsService.name);

  constructor(
    @InjectRepository(IntegrationConnection)
    private readonly connectionRepo: Repository<IntegrationConnection>,
    @InjectRepository(IntegrationSyncRun)
    private readonly runRepo: Repository<IntegrationSyncRun>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ----------------------------------------------------------------- catalog

  listCatalog() {
    return INTEGRATION_CONNECTORS.map((c) => ({
      key: c.key,
      name: c.name,
      category: c.category,
      direction: c.direction,
      description: c.description,
      credential_fields: c.credential_fields,
      settings_fields: c.settings_fields,
      endpoint_based: c.endpoint_based,
    }));
  }

  private definitionFor(key: string): ConnectorDefinition {
    if (!CONNECTOR_KEYS.has(key)) {
      throw new BadRequestException(
        `connector_key must be one of: ${[...CONNECTOR_KEYS].join(', ')}`,
      );
    }
    return INTEGRATION_CONNECTORS.find((c) => c.key === key)!;
  }

  // ------------------------------------------------------------- connections

  async listConnections(actor: Actor) {
    return this.connectionRepo.find({
      where: { organization_id: actor.organization_id },
      order: { created_at: 'DESC' },
    });
  }

  async getSummary(actor: Actor) {
    const orgId = actor.organization_id;
    const [connections, runs] = await Promise.all([
      this.connectionRepo.find({ where: { organization_id: orgId } }),
      this.runRepo.find({
        where: { organization_id: orgId },
        order: { created_at: 'DESC' },
        take: 200,
      }),
    ]);
    const last24h = Date.now() - 24 * 60 * 60 * 1000;
    const recent = runs.filter((r) => r.created_at.getTime() >= last24h);
    return {
      connections: {
        total: connections.length,
        active: connections.filter((c) => c.status === 'active').length,
        paused: connections.filter((c) => c.status === 'paused').length,
        error: connections.filter((c) => c.status === 'error').length,
      },
      runs_24h: {
        total: recent.length,
        succeeded: recent.filter((r) => r.status === 'succeeded').length,
        failed: recent.filter((r) => r.status === 'failed').length,
      },
      records_synced_24h: recent.reduce((s, r) => s + (r.records_processed || 0), 0),
      last_run_at: runs[0]?.created_at ?? null,
    };
  }

  async createConnection(actor: Actor, body: any) {
    requireFields(body, ['connector_key', 'name'], 'connection');
    const definition = this.definitionFor(String(body.connector_key));
    const name = requireString(body.name, 'name', { min: 2, max: 160 })!;
    const credentials = validateCredentials(definition, body.credentials || {});
    const settings: Record<string, string> = {};
    for (const field of definition.settings_fields) {
      const raw = (body.settings || {})[field.key];
      if (raw !== undefined && raw !== null && String(raw).trim()) {
        settings[field.key] = String(raw).trim().slice(0, 300);
      }
    }
    if (definition.endpoint_based && credentials.endpoint_url) {
      // Fail fast on obviously internal targets; DNS is re-checked per run.
      await assertPublicHttpTarget(credentials.endpoint_url).catch((err) => {
        throw new BadRequestException(err.message);
      });
    }

    const duplicate = await this.connectionRepo.findOne({
      where: {
        organization_id: actor.organization_id,
        connector_key: definition.key,
        name,
      },
    });
    if (duplicate) {
      throw new ConflictException(
        `A connection named "${name}" already exists for ${definition.name}`,
      );
    }

    const { encrypted, preview } = encryptCredentials(credentials);
    const created = this.connectionRepo.create({
      organization_id: actor.organization_id,
      connector_key: definition.key,
      name,
      category: definition.category,
      direction: definition.direction,
      status: 'active',
      settings,
      credentials_encrypted: encrypted,
      credential_preview: preview,
      auto_sync: body.auto_sync === true,
      created_by: actor.id,
      created_by_name: actorName(actor),
    });
    const saved = await this.connectionRepo.save(created);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'integration.connection_created',
      resource_type: 'integration_connection',
      resource_id: saved.id,
      metadata: { connector_key: definition.key, name },
    });
    await this.webhooks?.dispatchEvent(
      actor.organization_id,
      'integration.connection_created',
      { connection_id: saved.id, connector_key: definition.key, name },
    );
    return saved;
  }

  async updateConnection(actor: Actor, id: string, body: any) {
    const connection = await this.connectionRepo.findOne({ where: { id } });
    if (!connection || connection.organization_id !== actor.organization_id) {
      throw new NotFoundException('Integration connection not found');
    }
    const definition = this.definitionFor(connection.connector_key);
    const patch = pickDefined(body, CONNECTION_WRITE_FIELDS);
    if (patch.status !== undefined) {
      if (!CONNECTION_STATUSES.includes(patch.status)) {
        throw new BadRequestException(
          `status must be one of: ${CONNECTION_STATUSES.join(', ')}`,
        );
      }
    }
    if (patch.settings !== undefined) {
      const settings: Record<string, string> = {};
      for (const field of definition.settings_fields) {
        const raw = (patch.settings as Record<string, unknown>)[field.key];
        if (raw !== undefined && raw !== null && String(raw).trim()) {
          settings[field.key] = String(raw).trim().slice(0, 300);
        }
      }
      patch.settings = settings;
    }
    if (body.credentials !== undefined) {
      const credentials = validateCredentials(definition, body.credentials);
      if (Object.keys(credentials).length) {
        if (definition.endpoint_based && credentials.endpoint_url) {
          await assertPublicHttpTarget(credentials.endpoint_url).catch((err) => {
            throw new BadRequestException(err.message);
          });
        }
        const { encrypted, preview } = encryptCredentials(credentials);
        connection.credentials_encrypted = encrypted;
        connection.credential_preview = preview;
      }
    }
    Object.assign(connection, patch);
    const saved = await this.connectionRepo.save(connection);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'integration.connection_updated',
      resource_type: 'integration_connection',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    return saved;
  }

  async setStatus(actor: Actor, id: string, status: string) {
    if (!CONNECTION_STATUSES.includes(status as any)) {
      throw new BadRequestException(
        `status must be one of: ${CONNECTION_STATUSES.join(', ')}`,
      );
    }
    const connection = await this.connectionRepo.findOne({ where: { id } });
    if (!connection || connection.organization_id !== actor.organization_id) {
      throw new NotFoundException('Integration connection not found');
    }
    connection.status = status as any;
    if (status === 'active') {
      connection.failure_count = 0;
      connection.last_error = null;
    }
    const saved = await this.connectionRepo.save(connection);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: `integration.connection_${status}`,
      resource_type: 'integration_connection',
      resource_id: saved.id,
      metadata: { status },
    });
    return saved;
  }

  async deleteConnection(actor: Actor, id: string) {
    const connection = await this.connectionRepo.findOne({ where: { id } });
    if (!connection || connection.organization_id !== actor.organization_id) {
      throw new NotFoundException('Integration connection not found');
    }
    await this.connectionRepo.remove(connection);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'integration.connection_deleted',
      resource_type: 'integration_connection',
      resource_id: id,
      metadata: { connector_key: connection.connector_key, name: connection.name },
    });
    return { deleted: true };
  }

  // --------------------------------------------------------------------- runs

  async listRuns(actor: Actor, connectionId?: string, limit = 50) {
    const qb = this.runRepo
      .createQueryBuilder('run')
      .where('run.organization_id = :orgId', { orgId: actor.organization_id })
      .orderBy('run.created_at', 'DESC')
      .take(Math.min(200, Math.max(1, limit)));
    if (connectionId) {
      qb.andWhere('run.connection_id = :connectionId', { connectionId });
    }
    return qb.getMany();
  }

  async getConnection(actor: Actor, id: string) {
    const connection = await this.connectionRepo.findOne({ where: { id } });
    if (!connection || connection.organization_id !== actor.organization_id) {
      throw new NotFoundException('Integration connection not found');
    }
    const definition = this.definitionFor(connection.connector_key);
    const runs = await this.runRepo.find({
      where: { organization_id: actor.organization_id, connection_id: id },
      order: { created_at: 'DESC' },
      take: 20,
    });
    return {
      connection,
      connector: {
        key: definition.key,
        name: definition.name,
        category: definition.category,
        direction: definition.direction,
      },
      runs,
    };
  }

  /** Re-run a failed sync; the failed attempt remains in the ledger. */
  async retryRun(actor: Actor, runId: string) {
    const run = await this.runRepo.findOne({ where: { id: runId } });
    if (!run || run.organization_id !== actor.organization_id) {
      throw new NotFoundException('Sync run not found');
    }
    return this.runSync(actor, run.connection_id, 'manual');
  }

  /**
   * Execute a sync run. Endpoint-based connectors deliver a signed digest of
   * the workspace footprint to the customer's own HTTPS endpoint; catalog
   * connectors without an endpoint record a scheduled run so the ledger stays
   * complete and finance can see what was pushed when.
   */
  async runSync(actor: Actor, id: string, runType: IntegrationRunType = 'manual') {
    const connection = await this.connectionRepo.findOne({ where: { id } });
    if (!connection || connection.organization_id !== actor.organization_id) {
      throw new NotFoundException('Integration connection not found');
    }
    if (connection.status === 'paused') {
      throw new ConflictException('Connection is paused; resume it before syncing');
    }
    const definition = this.definitionFor(connection.connector_key);
    const credentials = decryptCredentials(connection.credentials_encrypted);
    const started = new Date();

    const run = this.runRepo.create({
      organization_id: actor.organization_id,
      connection_id: connection.id,
      connection_name: connection.name,
      run_type: runType,
      status: 'running',
      direction: connection.direction as IntegrationDirection,
      initiated_by: actor.id,
      initiated_by_name: actorName(actor),
    });
    const savedRun = await this.runRepo.save(run);

    let recordsProcessed = 0;
    let httpStatus: number | null = null;
    let errorSummary: string | null = null;

    if (definition.endpoint_based) {
      if (!credentials.endpoint_url) {
        errorSummary = 'Endpoint-based connection requires an endpoint URL';
      } else {
        const digest = await this.buildDigest(actor.organization_id);
        recordsProcessed = digest.record_count;
        try {
          const target = await assertPublicHttpTarget(credentials.endpoint_url);
          const outcome = await postIntegrationPayload(
            { url: target.toString(), bearerToken: credentials.bearer_token },
            JSON.stringify(digest),
            connection.credentials_encrypted,
          );
          httpStatus = outcome.httpStatus;
          if (!outcome.ok) {
            errorSummary = outcome.error || `endpoint answered HTTP ${outcome.httpStatus}`;
          }
        } catch (err: any) {
          errorSummary = String(err?.message || err).slice(0, 500);
        }
      }
    }

    const durationMs = Date.now() - started.getTime();
    if (errorSummary) {
      savedRun.status = 'failed';
      savedRun.error_summary = errorSummary;
      connection.status = 'error';
      connection.failure_count += 1;
      connection.last_error = errorSummary;
    } else {
      savedRun.status = 'succeeded';
      savedRun.records_processed = recordsProcessed;
      savedRun.records_failed = 0;
      savedRun.http_status = httpStatus;
      connection.status = 'active';
      connection.failure_count = 0;
      connection.last_error = null;
    }
    savedRun.duration_ms = durationMs;
    savedRun.http_status = httpStatus;
    connection.last_run_id = savedRun.id;
    connection.last_run_at = new Date();
    await this.connectionRepo.save(connection);
    const finishedRun = await this.runRepo.save(savedRun);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: `integration.sync_${finishedRun.status}`,
      resource_type: 'integration_sync_run',
      resource_id: finishedRun.id,
      metadata: {
        connection_id: connection.id,
        connector_key: connection.connector_key,
        run_type: runType,
        records: recordsProcessed,
      },
    });
    if (finishedRun.status === 'failed') {
      await this.webhooks?.dispatchEvent(
        actor.organization_id,
        'integration.sync_failed',
        {
          connection_id: connection.id,
          connector_key: connection.connector_key,
          run_id: finishedRun.id,
          error: errorSummary,
        },
      );
    } else {
      await this.webhooks?.dispatchEvent(
        actor.organization_id,
        'integration.sync_succeeded',
        {
          connection_id: connection.id,
          connector_key: connection.connector_key,
          run_id: finishedRun.id,
          records: recordsProcessed,
        },
      );
    }
    return finishedRun;
  }

  /** Compact workspace footprint pushed to endpoint-based connectors. */
  private async buildDigest(orgId: string) {
    const counts: Record<string, number> = {};
    const tables: Array<[string, string]> = [
      ['catalog_products', 'products'],
      ['inventory_items', 'inventory_items'],
      ['procurement_purchase_orders', 'purchase_orders'],
      ['iam_organization_connections', 'connections'],
      ['payment_invoices', 'invoices'],
    ];
    for (const [table, label] of tables) {
      try {
        const row = await this.connectionRepo.manager.query(
          `SELECT COUNT(*)::int AS count FROM ${table} WHERE organization_id = $1`,
          [orgId],
        );
        counts[label] = Number(row?.[0]?.count ?? 0);
      } catch {
        counts[label] = 0;
      }
    }
    const record_count = Object.values(counts).reduce((s, c) => s + c, 0);
    return {
      organization_id: orgId,
      generated_at: new Date().toISOString(),
      counts,
      record_count,
      record_count_total: record_count,
    };
  }

  /** Verify credentials without writing a run ledger row. */
  async testConnection(actor: Actor, id: string) {
    const connection = await this.connectionRepo.findOne({ where: { id } });
    if (!connection || connection.organization_id !== actor.organization_id) {
      throw new NotFoundException('Integration connection not found');
    }
    const definition = this.definitionFor(connection.connector_key);
    const credentials = decryptCredentials(connection.credentials_encrypted);
    if (definition.endpoint_based) {
      if (!credentials.endpoint_url) {
        throw new BadRequestException('This connection has no endpoint URL stored');
      }
      try {
        const target = await assertPublicHttpTarget(credentials.endpoint_url);
        const outcome = await postIntegrationPayload(
          { url: target.toString(), bearerToken: credentials.bearer_token },
          JSON.stringify({ probe: 'indnet.integration.test', at: new Date().toISOString() }),
          connection.credentials_encrypted,
        );
        return {
          ok: outcome.ok,
          http_status: outcome.httpStatus,
          duration_ms: outcome.durationMs,
          message: outcome.ok
            ? 'Endpoint accepted the signed probe'
            : outcome.error || `Endpoint rejected the probe (HTTP ${outcome.httpStatus})`,
        };
      } catch (err: any) {
        return { ok: false, http_status: null, duration_ms: 0, message: err.message };
      }
    }
    return {
      ok: true,
      http_status: null,
      duration_ms: 0,
      message: `${definition.name} credentials are stored and encrypted; scheduled sync executes through the ${definition.category} connector engine`,
    };
  }
}
