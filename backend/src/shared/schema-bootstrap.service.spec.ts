import 'reflect-metadata';
import {
  Column,
  DataSource,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { SchemaBootstrapService } from './schema-bootstrap.service';

// Minimal stand-ins for the real entities. The table name `iam_users` is what
// the service uses to decide between a fresh-database bootstrap and the
// incremental reconciliation pass.
@Index(['email'], { unique: true })
@Entity('iam_users')
class UserRow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'email' })
  email: string;

  // Declared in the entity but absent from the legacy database: the reconciler
  // must add it.
  @Column({ name: 'display_name', nullable: true })
  displayName: string;
}

@Entity('audit_logs')
class AuditRow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'action' })
  action: string;

  @ManyToOne(() => UserRow, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserRow;
}

describe('SchemaBootstrapService (additive reconciliation)', () => {
  let dataSource: DataSource;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(async () => {
    originalEnv = { ...process.env };
    process.env.NODE_ENV = 'production';
    delete process.env.USE_SQLITE;
    delete process.env.DB_BOOTSTRAP_SCHEMA;
    delete process.env.DB_SCHEMA_RECONCILE;
    delete process.env.DB_SCHEMA_RECONCILE_DRY_RUN;

    dataSource = new DataSource({
      type: 'better-sqlite3',
      database: ':memory:',
      entities: [UserRow, AuditRow],
      synchronize: false,
    });
    await dataSource.initialize();

    // Legacy production shape: `iam_users` exists (so the one-time full
    // bootstrap will NOT run), it is missing `display_name`, `audit_logs` does
    // not exist at all, and it carries a column the entity no longer declares.
    await dataSource.query(
      `CREATE TABLE iam_users (id varchar PRIMARY KEY NOT NULL, email varchar NOT NULL, legacy_note varchar)`,
    );
    await dataSource.query(
      `INSERT INTO iam_users (id, email, legacy_note) VALUES ('u-1', 'ops@indnet.in', 'keep me')`,
    );
  });

  afterEach(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
    process.env = originalEnv;
  });

  const columnsOf = async (table: string): Promise<string[]> => {
    const rows = await dataSource.query(`PRAGMA table_info(${table})`);
    return rows.map((row: any) => row.name);
  };

  it('creates the missing table and column without touching existing data', async () => {
    await new SchemaBootstrapService(dataSource).onApplicationBootstrap();

    expect(
      await dataSource.query(`SELECT count(*) AS c FROM audit_logs`),
    ).toHaveLength(1);
    expect(await columnsOf('iam_users')).toEqual(
      expect.arrayContaining(['id', 'email', 'display_name', 'legacy_note']),
    );

    const [user] = await dataSource.query(
      `SELECT id, email, legacy_note FROM iam_users WHERE id = 'u-1'`,
    );
    expect(user.email).toBe('ops@indnet.in');
    // Reconciliation is additive: a column the entity dropped is preserved.
    expect(user.legacy_note).toBe('keep me');
  });

  it('is idempotent: a second boot reports no drift and does not fail', async () => {
    const service = new SchemaBootstrapService(dataSource);
    await service.onApplicationBootstrap();
    const before = await columnsOf('iam_users');
    await service.onApplicationBootstrap();
    expect(await columnsOf('iam_users')).toEqual(before);
    expect(
      await dataSource.query(`SELECT count(*) AS c FROM iam_users`),
    ).toHaveLength(1);
  });

  it('creates declared indexes and foreign keys', async () => {
    await new SchemaBootstrapService(dataSource).onApplicationBootstrap();

    const indexes = await dataSource.query(
      `SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'iam_users'`,
    );
    expect(indexes.map((row: any) => row.name)).toEqual(
      expect.arrayContaining([expect.stringContaining('iam_users')]),
    );

    // `audit_logs` was created by this run; its relation column must carry the
    // declared foreign key (pass 4 adds keys after all tables exist).
    const foreignKeys = await dataSource.query(
      `PRAGMA foreign_key_list(audit_logs)`,
    );
    expect(foreignKeys.map((row: any) => row.table)).toContain('iam_users');
  });

  it('fails startup by default if the schema cannot be reconciled', async () => {
    delete process.env.DB_BOOTSTRAP_STRICT;
    await dataSource.query(
      "INSERT INTO iam_users (id, email) VALUES ('u-2', 'ops@indnet.in')",
    );
    // The legacy duplicate email violates the required unique index.
    await expect(new SchemaBootstrapService(dataSource).onApplicationBootstrap())
      .rejects.toThrow('Database additive reconciliation was incomplete');
  });

  it('blocks pending PostgreSQL migrations even when reconciliation is disabled', async () => {
    process.env.DB_BOOTSTRAP_SCHEMA = 'false';
    const fake = { options: { type: 'postgres' }, showMigrations: jest.fn().mockResolvedValue(true) };
    await expect(new SchemaBootstrapService(fake as unknown as DataSource).onApplicationBootstrap())
      .rejects.toThrow('Database has pending migrations');
    expect(fake.showMigrations).toHaveBeenCalledTimes(1);
  });

  it('honours DB_BOOTSTRAP_SCHEMA=false and reconciles nothing', async () => {
    process.env.DB_BOOTSTRAP_SCHEMA = 'false';
    await new SchemaBootstrapService(dataSource).onApplicationBootstrap();
    await expect(columnsOf('audit_logs')).resolves.toEqual([]);
  });

  it('reports drift only, without writing, in dry-run mode', async () => {
    process.env.DB_SCHEMA_RECONCILE_DRY_RUN = 'true';
    await new SchemaBootstrapService(dataSource).onApplicationBootstrap();
    expect(await columnsOf('iam_users')).toEqual([
      'id',
      'email',
      'legacy_note',
    ]);
    expect(await columnsOf('audit_logs')).toEqual([]);
  });
});

describe('Platform bootstrap ownership', () => {
  const platform = '00000000-0000-4000-8000-000000000001';
  let env: NodeJS.ProcessEnv;
  beforeEach(() => {
    env = { ...process.env };
    process.env.PLATFORM_BOOTSTRAP_ENABLED = 'true';
    process.env.PLATFORM_BOOTSTRAP_ORG_ID = platform;
    process.env.PLATFORM_BOOTSTRAP_KEYS = 'test-bootstrap-key-0123456789';
    process.env.PLATFORM_BOOTSTRAP_EMAIL = 'platform@example.test';
  });
  afterEach(() => { process.env = env; });

  it('never promotes a legacy ID belonging to a customer workspace', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('SELECT id FROM iam_organizations')) return [{ id: platform }];
      if (sql.includes("id = 'aa43267e")) return [{ id: 'legacy', organization_id: 'customer' }];
      if (sql.includes('SELECT id, organization_id FROM iam_users')) return [{ id: 'customer', organization_id: 'customer' }];
      return [];
    });
    const service = new SchemaBootstrapService({} as DataSource);
    jest.spyOn((service as any).logger, 'warn').mockImplementation(() => {});
    await (service as any).ensurePlatformStaffAndKey({ hasTable: async () => true, query });
    expect(query.mock.calls.some(([sql]) => sql.startsWith('UPDATE iam_users'))).toBe(false);
    expect(query.mock.calls.some(([sql]) => sql.startsWith('INSERT INTO api_keys'))).toBe(false);
  });

  it('does not transfer or rescope a key owned by another workspace', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('SELECT id FROM iam_organizations')) return [{ id: platform }];
      if (sql.includes("id = 'aa43267e")) return [{ id: 'platform-user', organization_id: platform }];
      if (sql.includes('FROM api_keys WHERE secret_hash')) return [{
        id: 'customer-key', owner_user_id: 'customer', organization_id: 'customer', key_scope: 'workspace',
      }];
      return [];
    });
    const service = new SchemaBootstrapService({} as DataSource);
    jest.spyOn((service as any).logger, 'warn').mockImplementation(() => {});
    await (service as any).ensurePlatformStaffAndKey({ hasTable: async () => true, query });
    expect(query.mock.calls.some(([sql]) => sql.startsWith('UPDATE api_keys'))).toBe(false);
  });
});
