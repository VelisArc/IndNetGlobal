import './load-env';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { DefaultNamingStrategy, getMetadataArgsStorage } from 'typeorm';
import { join } from 'path';

const useSqlite = process.env.USE_SQLITE === 'true';

export function normalizeEntityColumnTypesForSqlite(enabled = useSqlite): void {
  if (!enabled) return;

  const portableTypes: Record<string, string> = {
    enum: 'simple-enum',
    jsonb: 'simple-json',
    timestamp: 'datetime',
    timestamptz: 'datetime',
    'timestamp with time zone': 'datetime',
    'time with time zone': 'time',
    longtext: 'text',
    mediumtext: 'text',
    tinytext: 'text',
  };

  for (const column of getMetadataArgsStorage().columns) {
    if (column.options.array) {
      // PostgreSQL array columns have no direct SQLite equivalent. Store them
      // as JSON so arrays of strings, UUIDs, or numbers retain their shape.
      column.options.array = false;
      column.options.type = 'simple-json';
    }

    if (typeof column.options.type !== 'string') continue;
    const originalType = column.options.type.toLowerCase();
    const portableType = portableTypes[originalType];
    if (portableType) {
      column.options.type = portableType as typeof column.options.type;
    }

    // SQLite only accepts constant SQL literals for column defaults. Entity
    // metadata commonly uses object/array defaults for PostgreSQL JSONB; turn
    // those into JSON text defaults after the column is normalized to
    // simple-json so the developer database can create the same schema.
    if (
      ['json', 'jsonb', 'simple-json'].includes(originalType) &&
      column.options.default !== null &&
      typeof column.options.default === 'object'
    ) {
      column.options.default = JSON.stringify(column.options.default);
    }

    if (
      ['json', 'jsonb', 'simple-json'].includes(originalType) &&
      typeof column.options.default === 'function'
    ) {
      const expression = column.options.default();
      if (typeof expression === 'string') {
        const sqliteExpression = expression.replace(/::\s*(?:jsonb|json)\b/gi, '');
        if (sqliteExpression !== expression) {
          column.options.default = () => sqliteExpression;
        }
      }
    }
  }
}

/**
 * Multiple ecosystem modules have overlapping index decorators (often both
 * on the class and on the indexed property). TypeORM derives the same index
 * name for those declarations, which makes a clean SQLite schema fail while
 * synchronizing. Collapse identical physical indexes and give deterministic
 * names to definitions that otherwise collide but have different columns or
 * options.
 */
export function normalizeEntityIndexMetadata(): void {
  const storage = getMetadataArgsStorage();
  const naming = new DefaultNamingStrategy();
  const columnName = (target: Function | string, propertyName: string): string => {
    const column = storage.columns.find(
      (entry) =>
        entry.target === target && entry.propertyName === propertyName,
    );
    return naming.columnName(propertyName, column?.options?.name, []);
  };
  const seenDefinitions = new Set<string>();
  const seenNames = new Map<string, string>();
  const retained = [] as typeof storage.indices;

  for (const index of storage.indices) {
    const targetName =
      typeof index.target === 'function' ? index.target.name : index.target;
    const table = storage.tables.find((entry) => entry.target === index.target);
    const tableName = table
      ? table.name || naming.tableName(targetName, undefined)
      : targetName;
    const properties = Array.isArray(index.columns)
      ? index.columns
      : [];
    const databaseColumns = properties.map((property) =>
      columnName(index.target, property),
    );
    const optionsKey = JSON.stringify({
      callback: typeof index.columns === 'function' ? index.columns.toString() : null,
      unique: index.unique ?? false,
      where: index.where ?? null,
      spatial: index.spatial ?? false,
      fulltext: index.fulltext ?? false,
    });
    const definitionKey = JSON.stringify({
      tableName,
      databaseColumns,
      optionsKey,
    });

    // The same index can be declared on a property and again on its entity.
    // Keeping one copy still preserves the physical database index.
    if (seenDefinitions.has(definitionKey)) continue;
    seenDefinitions.add(definitionKey);

    const baseName =
      index.name || naming.indexName(tableName, databaseColumns, index.where);
    let resolvedName = baseName;
    const existingDefinition = seenNames.get(resolvedName);
    if (existingDefinition && existingDefinition !== definitionKey) {
      const suffix = createHash('sha1')
        .update(`${definitionKey}:${targetName}`)
        .digest('hex')
        .slice(0, 8);
      resolvedName = `${baseName.slice(0, 54)}_${suffix}`;
      let collision = 2;
      while (seenNames.has(resolvedName)) {
        resolvedName = `${baseName.slice(0, 50)}_${suffix}_${collision++}`;
      }
      index.name = resolvedName;
    }
    seenNames.set(resolvedName, definitionKey);
    retained.push(index);
  }

  storage.indices.splice(0, storage.indices.length, ...retained);
}

const getDatabaseConfig = (): TypeOrmModuleOptions => {
  const isProduction = process.env.NODE_ENV === 'production';
  const databaseUrl = process.env.DATABASE_URL;

  if (isProduction && !useSqlite) {
    return {
      type: 'postgres',
      url: databaseUrl,
      host: databaseUrl ? undefined : process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      username: databaseUrl ? undefined : process.env.DB_USERNAME || 'postgres',
      password: databaseUrl ? undefined : process.env.DB_PASSWORD || 'postgres',
      database: databaseUrl ? undefined : process.env.DB_NAME || 'indnetglobal',

      migrations: [
        join(__dirname, '../migrations/*.ts'),
        join(__dirname, '../migrations/*.js'),
      ],
      migrationsRun: process.env.DB_MIGRATIONS_RUN === 'true',
      migrationsTransactionMode: 'each',
      // Production never auto-syncs on every boot. A brand-new database is
      // built by the BaselineEntitySchema migration (migrationsRun), and
      // SchemaBootstrapService remains an additive safety net for deployments
      // that boot without running migrations. Only allow synchronize when
      // DB_SYNCHRONIZE is explicitly set to 'true' (emergency/dev override).
      synchronize: process.env.DB_SYNCHRONIZE === 'true',
      logging: process.env.DB_LOGGING === 'true',
      ssl:
        process.env.DB_SSL === 'true'
          ? { rejectUnauthorized: true }
          : undefined,
      connectTimeoutMS: parseInt(process.env.DB_CONNECT_TIMEOUT || '30000', 10),
      extra: {
        max: parseInt(process.env.DB_POOL_SIZE || '30', 10),
        min: parseInt(process.env.DB_POOL_MIN || '2', 10),
        connectionTimeoutMillis: parseInt(
          process.env.DB_CONNECT_TIMEOUT || '30000',
          10,
        ),
        idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT || '30000', 10),
        maxUses: parseInt(process.env.DB_POOL_MAX_USES || '7500', 10),
        statement_timeout: parseInt(
          process.env.DB_STATEMENT_TIMEOUT || '30000',
          10,
        ),
        query_timeout: parseInt(process.env.DB_QUERY_TIMEOUT || '30000', 10),
        idle_in_transaction_session_timeout: parseInt(
          process.env.DB_IDLE_TX_TIMEOUT || '30000',
          10,
        ),
        application_name: process.env.DB_APPLICATION_NAME || 'indnetglobal-api',
      },
      autoLoadEntities: true,
    };
  }

  // `SQLITE_PATH` keeps development/testing databases isolated without
  // touching the checked-in default file.
  normalizeEntityColumnTypesForSqlite();
  const dbPath =
    process.env.SQLITE_PATH ||
    join(__dirname, '../../data/indnetglobal_dev.sqlite');
  return {
    type: 'better-sqlite3',
    database: dbPath,

    synchronize: true,
    logging: process.env.DB_LOGGING === 'true',
    autoLoadEntities: true,
  };
};

export const databaseConfig = getDatabaseConfig();
