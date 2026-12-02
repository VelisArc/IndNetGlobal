import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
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
  decryptWebhookSecret,
  encryptWebhookSecret,
} from '../webhooks/webhook-security.util';
import {
  assertPublicHttpTarget,
  decryptCredentials,
  encryptCredentials,
  postIntegrationPayload,
} from './integration-dispatch.util';
import { CONNECTION_STATUSES, CONNECTOR_KEYS, INTEGRATION_CONNECTORS, ConnectorDefinition, IntegrationDirection, IntegrationRunType, IntegrationConnection, IntegrationSyncRun } from './entities/integration.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}

const CONNECTION_WRITE_FIELDS = ['name', 'settings', 'auto_sync', 'status'] as const;
const SCHEDULED_SYNC_INTERVAL_MS = 15_000;
const SCHEDULED_SYNC_CONCURRENCY = 5;

function hasExecutionAdapter(connectorKey: string): boolean {
  // Custom REST is the only connector that currently has a complete
  // authentication, transport and payload implementation.
  return connectorKey === 'custom_rest';
}

function createSigningSecret(): { secret: string; preview: string } {
  const secret = `intsec_${randomBytes(32).toString('hex')}`;
  return {
    secret,
    preview: `${secret.slice(0, 11)}...${secret.slice(-4)}`,
  };
}

function sanitizeSettings(
  definition: ConnectorDefinition,
  value: unknown,
): Record<string, string> {
  const input =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const settings: Record<string, string> = {};
  for (const field of definition.settings_fields) {
    const raw = input[field.key];
    if (field.key === 'digest_interval_minutes') {
      const text =
        raw === undefined || raw === null || String(raw).trim() === ''
          ? '15'
          : String(raw).trim();
      const minutes = Number(text);
      if (
        !/^\d+$/.test(text) ||
        !Number.isInteger(minutes) ||
        minutes < 1 ||
        minutes > 1440
      ) {
        throw new BadRequestException(
          'digest_interval_minutes must be a whole number from 1 to 1440',
        );
      }
      settings[field.key] = String(minutes);
    } else if (raw !== undefined && raw !== null && String(raw).trim()) {
      settings[field.key] = String(raw).trim().slice(0, 300);
    }
  }
  return settings;
}

function actorName(actor: any): string {
  if (actor?.role === 'system') return 'Integration scheduler';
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
export class IntegrationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IntegrationsService.name);
  private scheduledSyncTimer?: NodeJS.Timeout;
  private processingScheduledSyncs = false;

  constructor(
    @InjectRepository(IntegrationConnection)
    private readonly connectionRepo: Repository<IntegrationConnection>,
    @InjectRepository(IntegrationSyncRun)
    private readonly runRepo: Repository<IntegrationSyncRun>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  onModuleInit(): void {
    if (process.env.INTEGRATION_SCHEDULER_ENABLED === 'false') return;
    this.scheduledSyncTimer = setInterval(() => {
      void this.processScheduledSyncs();
    }, SCHEDULED_SYNC_INTERVAL_MS);
    this.scheduledSyncTimer.unref?.();
    void this.processScheduledSyncs();
  }

  onModuleDestroy(): void {
    if (this.scheduledSyncTimer) clearInterval(this.scheduledSyncTimer);
  }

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
      adapter_available: hasExecutionAdapter(c.key),
      scheduled_sync_supported: hasExecutionAdapter(c.key),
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
    const connections = await this.connectionRepo.find({
      where: { organization_id: actor.organization_id },
      order: { created_at: 'DESC' },
    });
    return connections.map((connection) => this.publicConnection(connection));
  }

  private publicConnection(connection: IntegrationConnection) {
    const {
      credentials_encrypted: _credentials,
      signing_secret_encrypted: _signingSecret,
      ...safe
    } = connection;
    return safe;
  }

  private findConnectionWithSecrets(id: string, organizationId: string) {
    return this.connectionRepo.findOne({
      where: { id, organization_id: organizationId },
      select: {
        id: true,
        organization_id: true,
        connector_key: true,
        name: true,
        category: true,
        direction: true,
        status: true,
        settings: true,
        credentials_encrypted: true,
        signing_secret_encrypted: true,
        signing_secret_preview: true,
        credential_preview: true,
        auto_sync: true,
        last_run_id: true,
        last_run_at: true,
        last_error: true,
        failure_count: true,
        created_by: true,
        created_by_name: true,
        created_at: true,
        updated_at: true,
      },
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
    const settings = sanitizeSettings(definition, body.settings);
    if (body.auto_sync !== undefined && typeof body.auto_sync !== 'boolean') {
      throw new BadRequestException('auto_sync must be a boolean');
    }
    const autoSync = body.auto_sync === true;
    if (autoSync && !hasExecutionAdapter(definition.key)) {
      throw new BadRequestException(
        `${definition.name} does not have an enabled scheduled sync adapter`,
      );
    }
    const configuredEndpoint =
      credentials.endpoint_url || credentials.service_layer_url;
    if (configuredEndpoint) {
      await assertPublicHttpTarget(configuredEndpoint).catch((err) => {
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
    const signing = hasExecutionAdapter(definition.key)
      ? createSigningSecret()
      : null;
    const created = this.connectionRepo.create({
      organization_id: actor.organization_id,
      connector_key: definition.key,
      name,
      category: definition.category,
      direction: definition.direction,
      status: hasExecutionAdapter(definition.key) ? 'active' : 'paused',
      settings,
      credentials_encrypted: encrypted,
      signing_secret_encrypted: signing
        ? encryptWebhookSecret(signing.secret)
        : '',
      signing_secret_preview: signing?.preview || '',
      credential_preview: preview,
      auto_sync: autoSync,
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
    return {
      ...this.publicConnection(saved),
      ...(signing ? { signing_secret: signing.secret } : {}),
    };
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
      if (patch.status === 'active' && !hasExecutionAdapter(definition.key)) {
        throw new BadRequestException(
          `${definition.name} cannot be activated until its execution adapter is available`,
        );
      }
    }
    if (patch.settings !== undefined) {
      patch.settings = sanitizeSettings(definition, patch.settings);
    }
    if (patch.auto_sync !== undefined) {
      if (typeof patch.auto_sync !== 'boolean') {
        throw new BadRequestException('auto_sync must be a boolean');
      }
      if (patch.auto_sync && !hasExecutionAdapter(definition.key)) {
        throw new BadRequestException(
          `${definition.name} does not have an enabled scheduled sync adapter`,
        );
      }
    }
    if (body.credentials !== undefined) {
      const credentials = validateCredentials(definition, body.credentials);
      if (Object.keys(credentials).length) {
        const configuredEndpoint =
          credentials.endpoint_url || credentials.service_layer_url;
        if (configuredEndpoint) {
          await assertPublicHttpTarget(configuredEndpoint).catch((err) => {
            throw new BadRequestException(err.message);
          });
        }
        const { encrypted, preview } = encryptCredentials(credentials);
        connection.credentials_encrypted = encrypted;
        connection.credential_preview = preview;
      }
    }
    Object.assign(connection, patch);
    if (patch.status === 'active') {
      connection.failure_count = 0;
      connection.last_error = null;
    }
    const saved = await this.connectionRepo.save(connection);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'integration.connection_updated',
      resource_type: 'integration_connection',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    return this.publicConnection(saved);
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
    if (status === 'active' && !hasExecutionAdapter(connection.connector_key)) {
      throw new BadRequestException(
        'This connector cannot be activated until its execution adapter is available',
      );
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
    return this.publicConnection(saved);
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
      connection: this.publicConnection(connection),
      connector: {
        key: definition.key,
        name: definition.name,
        category: definition.category,
        direction: definition.direction,
      },
      runs,
    };
  }

  async rotateSigningSecret(actor: Actor, id: string) {
    const connection = await this.connectionRepo.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!connection) throw new NotFoundException('Integration connection not found');
    if (!hasExecutionAdapter(connection.connector_key)) {
      throw new BadRequestException(
        'This connector does not use an outbound signing secret',
      );
    }

    const signing = createSigningSecret();
    connection.signing_secret_encrypted = encryptWebhookSecret(signing.secret);
    connection.signing_secret_preview = signing.preview;
    await this.connectionRepo.save(connection);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'integration.signing_secret_rotated',
      resource_type: 'integration_connection',
      resource_id: connection.id,
      metadata: { signing_secret_preview: signing.preview },
    });
    return {
      connection_id: connection.id,
      signing_secret: signing.secret,
      signing_secret_preview: signing.preview,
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
   * Claim due custom REST connections with a conditional database update.
   * The last_run_at write is the cross-process lease: only one API instance
   * can move a due row past its cutoff and start the scheduled delivery.
   */
  private async processScheduledSyncs(): Promise<void> {
    if (this.processingScheduledSyncs) return;
    this.processingScheduledSyncs = true;
    try {
      const now = new Date();
      const minimumCutoff = new Date(now.getTime() - 60_000);
      const candidates = await this.connectionRepo
        .createQueryBuilder('connection')
        .where('connection.auto_sync = :enabled', { enabled: true })
        .andWhere("connection.status = 'active'")
        .andWhere("connection.connector_key = 'custom_rest'")
        .andWhere(
          '(connection.last_run_at IS NULL OR connection.last_run_at <= :minimumCutoff)',
          { minimumCutoff },
        )
        .orderBy('connection.last_run_at', 'ASC', 'NULLS FIRST')
        .addOrderBy('connection.created_at', 'ASC')
        .getMany();
      const claimed: IntegrationConnection[] = [];

      for (const connection of candidates) {
        const configured = Number(connection.settings?.digest_interval_minutes || 15);
        const configuredInterval =
          Number.isInteger(configured) && configured >= 1 && configured <= 1440
            ? configured
            : 15;
        const retryInterval = Math.min(
          1440,
          2 ** Math.min(Math.max(connection.failure_count - 1, 0), 11),
        );
        const intervalMinutes = connection.last_error
          ? Math.min(configuredInterval, retryInterval)
          : configuredInterval;
        const cutoff = new Date(now.getTime() - intervalMinutes * 60_000);
        if (connection.last_run_at && connection.last_run_at > cutoff) continue;

        const result = await this.connectionRepo
          .createQueryBuilder()
          .update(IntegrationConnection)
          .set({ last_run_at: now })
          .where('id = :id', { id: connection.id })
          .andWhere('organization_id = :organizationId', {
            organizationId: connection.organization_id,
          })
          .andWhere("connector_key = 'custom_rest'")
          .andWhere('auto_sync = :enabled', { enabled: true })
          .andWhere("status = 'active'")
          .andWhere('(last_run_at IS NULL OR last_run_at <= :cutoff)', { cutoff })
          .execute();
        if (result.affected === 1) claimed.push(connection);
      }

      for (
        let index = 0;
        index < claimed.length;
        index += SCHEDULED_SYNC_CONCURRENCY
      ) {
        const batch = claimed.slice(index, index + SCHEDULED_SYNC_CONCURRENCY);
        await Promise.allSettled(
          batch.map(async (connection) => {
            try {
              await this.runSync(
                {
                  id: '',
                  organization_id: connection.organization_id,
                  role: 'system',
                },
                connection.id,
                'scheduled',
              );
            } catch (error) {
              this.logger.error(
                `Scheduled sync ${connection.id} could not start: ${
                  error instanceof Error ? error.message : String(error)
                }`,
              );
            }
          }),
        );
      }
    } catch (error) {
      this.logger.error(
        `Scheduled integration scan failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      this.processingScheduledSyncs = false;
    }
  }

  /**
   * Execute a sync run. The custom REST adapter delivers a signed workspace
   * digest. Catalog entries without an execution adapter never report a
   * successful sync.
   */
  async runSync(actor: Actor, id: string, run_type: IntegrationRunType = 'manual') {
    const connection = await this.findConnectionWithSecrets(
      id,
      actor.organization_id,
    );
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
      run_type: run_type,
      status: 'running',
      direction: connection.direction as IntegrationDirection,
      initiated_by: actor.role === 'system' ? null : actor.id,
      initiated_by_name: actorName(actor),
    });
    const savedRun = await this.runRepo.save(run);

    let recordsProcessed = 0;
    let httpStatus: number | null = null;
    let errorSummary: string | null = null;

    if (definition.key === 'custom_rest') {
      if (!credentials.endpoint_url) {
        errorSummary = 'Endpoint-based connection requires an endpoint URL';
      } else {
        try {
          const signingSecret = decryptWebhookSecret(
            connection.signing_secret_encrypted || '',
          );
          if (!signingSecret) {
            throw new Error(
              'Signing key is missing; rotate the integration signing secret before syncing',
            );
          }
          const digest = await this.buildDigest(actor.organization_id);
          recordsProcessed = digest.record_count;
          const target = await assertPublicHttpTarget(credentials.endpoint_url);
          const outcome = await postIntegrationPayload(
            { url: target.toString(), bearerToken: credentials.bearer_token },
            JSON.stringify(digest),
            signingSecret,
          );
          httpStatus = outcome.httpStatus;
          if (!outcome.ok) {
            errorSummary = outcome.error || `endpoint answered HTTP ${outcome.httpStatus}`;
          }
        } catch (err: any) {
          errorSummary = String(err?.message || err).slice(0, 500);
        }
      }
    } else {
      errorSummary = `${definition.name} does not have an enabled sync adapter`;
    }

    const durationMs = Date.now() - started.getTime();
    if (errorSummary) {
      savedRun.status = 'failed';
      savedRun.error_summary = errorSummary;
      if (hasExecutionAdapter(definition.key)) {
        connection.failure_count += 1;
        connection.last_error = errorSummary;
        // Scheduled deliveries stay enabled and retry with exponential
        // backoff. A manual failure is surfaced as an error state for the
        // workspace to review before the next scheduled attempt.
        if (run_type !== 'scheduled') connection.status = 'error';
      }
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
      actor_user_id: actor.role === 'system' ? undefined : actor.id,
      action: `integration.sync_${finishedRun.status}`,
      resource_type: 'integration_sync_run',
      resource_id: finishedRun.id,
      metadata: {
        connection_id: connection.id,
        connector_key: connection.connector_key,
        run_type: run_type,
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
    const isPostgres =
      this.connectionRepo.manager.connection.options.type === 'postgres';
    for (const [table, label] of tables) {
      try {
        const row = await this.connectionRepo.manager.query(
          `SELECT COUNT(*) AS count FROM ${table} WHERE organization_id = ${isPostgres ? '$1' : '?'}`,
          [orgId],
        );
        counts[label] = Number(row?.[0]?.count ?? 0);
      } catch (error) {
        throw new Error(
          `Could not read ${label} for the integration digest: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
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
    const connection = await this.findConnectionWithSecrets(
      id,
      actor.organization_id,
    );
    if (!connection || connection.organization_id !== actor.organization_id) {
      throw new NotFoundException('Integration connection not found');
    }
    const definition = this.definitionFor(connection.connector_key);
    const credentials = decryptCredentials(connection.credentials_encrypted);
    if (definition.key === 'custom_rest') {
      if (!credentials.endpoint_url) {
        throw new BadRequestException('This connection has no endpoint URL stored');
      }
      try {
        const signingSecret = decryptWebhookSecret(
          connection.signing_secret_encrypted || '',
        );
        if (!signingSecret) {
          throw new Error(
            'Signing key is missing; rotate the integration signing secret first',
          );
        }
        const target = await assertPublicHttpTarget(credentials.endpoint_url);
        const outcome = await postIntegrationPayload(
          { url: target.toString(), bearerToken: credentials.bearer_token },
          JSON.stringify({ probe: 'indnet.integration.test', at: new Date().toISOString() }),
          signingSecret,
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
      ok: false,
      http_status: null,
      duration_ms: 0,
      message: `${definition.name} credentials are stored securely, but its provider verification adapter is not available yet.`,
    };
  }
}
