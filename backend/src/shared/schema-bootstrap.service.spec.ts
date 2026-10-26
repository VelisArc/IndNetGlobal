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
    await expect(
      dataSource.query(`SELECT count(*) FROM audit_logs`),
    ).rejects.toThrow();
  });
});
