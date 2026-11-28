const { DataSource, DefaultNamingStrategy, getMetadataArgsStorage } = require('typeorm');
const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');

function loadEntityMetadata(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const child = join(directory, entry.name);
    if (entry.name === 'entities') {
      for (const file of readdirSync(child))
        if (file.endsWith('.js')) require(join(child, file));
      continue;
    }
    loadEntityMetadata(child);
  }
}

function namespaceDuplicateTablesForIsolation() {
  const storage = getMetadataArgsStorage();
  const naming = new DefaultNamingStrategy();
  const groups = new Map();

  for (const table of storage.tables) {
    const targetName =
      typeof table.target === 'function' ? table.target.name : String(table.target);
    const tableName = table.name || naming.tableName(targetName, undefined);
    const group = groups.get(tableName) || [];
    group.push(table);
    groups.set(tableName, group);
  }

  const originalEntityNames = new Set(groups.keys());
  for (const [tableName, group] of groups) {
    if (group.length < 2) continue;
    for (let index = 1; index < group.length; index += 1) {
      const suffix = `__isolated_${index + 1}`;
      group[index].name = `${tableName.slice(0, 63 - suffix.length)}${suffix}`;
    }
  }

  const joinGroups = new Map();
  for (const joinTable of storage.joinTables) {
    if (!joinTable.name) continue;
    const group = joinGroups.get(joinTable.name) || [];
    group.push(joinTable);
    joinGroups.set(joinTable.name, group);
  }

  for (const [tableName, group] of joinGroups) {
    if (group.length < 2 && !originalEntityNames.has(tableName)) continue;
    for (let index = 0; index < group.length; index += 1) {
      const suffix = `__isolated_join_${index + 1}`;
      group[index].name = `${tableName.slice(0, 63 - suffix.length)}${suffix}`;
    }
  }
}

async function dropIsolatedSchema(connection, schema) {
  const tables = await connection.query(
    'SELECT tablename FROM pg_tables WHERE schemaname = $1',
    [schema],
  );

  // Dropping a schema with hundreds of synchronized entity tables in one
  // CASCADE statement can exceed PostgreSQL's default lock table in CI. Drop
  // each disposable table in its own statement so each operation releases its
  // locks before the next one.
  for (const { tablename } of tables) {
    const quotedTable = tablename.replace(/"/g, '""');
    await connection.query(
      `DROP TABLE IF EXISTS "${schema}"."${quotedTable}" CASCADE`,
    );
  }

  await connection.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
}

/** Default: disposable SQLite. Optional PG: a generated, isolated schema only. */
exports.openIsolatedDatabase = async function ({ prefix, migrations = [] }) {
  if (!/^[a-z][a-z0-9_]{0,20}$/.test(prefix))
    throw new Error('Invalid test schema prefix');
  let connection = { type: 'better-sqlite3', database: ':memory:' };
  let bootstrap;
  let schema;
  let db;
  const close = async () => {
    if (db?.isInitialized) await db.destroy();
    if (bootstrap?.isInitialized) {
      try {
        if (schema) await dropIsolatedSchema(bootstrap, schema);
      } finally {
        await bootstrap.destroy();
      }
    }
  };
  try {
    if (process.env.INTEGRATION_POSTGRES === 'true') {
      if (!process.env.INTEGRATION_ENV_FILE)
        throw new Error('An explicit integration runtime env file is required');
      require('dotenv').config({ path: process.env.INTEGRATION_ENV_FILE });
      const url = process.env.DATABASE_URL;
      connection = {
        type: 'postgres',
        url,
        host: url ? undefined : process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 5432),
        username: url ? undefined : process.env.DB_USERNAME || 'postgres',
        password: url ? undefined : process.env.DB_PASSWORD,
        database: url ? undefined : process.env.DB_NAME || 'indnetglobal',
        ssl:
          process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
        extra: { max: 2 },
      };
      bootstrap = await new DataSource({
        ...connection,
        synchronize: false,
      }).initialize();
      schema = `${prefix}_${randomUUID().replaceAll('-', '')}`;
      await bootstrap.query(`CREATE SCHEMA "${schema}"`);
      // uuid-ossp is normally installed by the production baseline, but a
      // disposable CI database deliberately starts without global extensions.
      // Provide the compatible UUID default only inside this random schema;
      // dropping the schema removes the shim without changing database-wide
      // extension state.
      await bootstrap.query(
        `CREATE FUNCTION "${schema}".uuid_generate_v4() RETURNS uuid LANGUAGE SQL VOLATILE AS $$ SELECT gen_random_uuid() $$`,
      );
    }
    const isolatedOptions = schema
      ? {
          // QueryBuilder subqueries use legacy unqualified table names, so a
          // schema-qualified entity alone is not enough in PostgreSQL tests.
          // Bind every connection to this disposable namespace plus public.
          extra: {
            ...(connection.extra || {}),
            options: `-c search_path=${schema},public`,
          },
        }
      : {};
    loadEntityMetadata(join(__dirname, '../../dist'));
    const {
      normalizeEntityColumnTypesForSqlite,
      normalizeEntityIndexMetadata,
    } = require('../../dist/config/database.config');
    // This harness registers every backend module, including legacy entity
    // variants that map to the same physical table, plus join tables that
    // collide with explicit entities. Separate those unrelated variants in
    // this disposable schema so synchronization cannot drop another model's
    // primary key or index.
    if (schema) namespaceDuplicateTablesForIsolation();
    normalizeEntityColumnTypesForSqlite(connection.type === 'better-sqlite3');
    normalizeEntityIndexMetadata();
    db = await new DataSource({
      ...connection,
      ...isolatedOptions,
      schema,
      entities: [join(__dirname, '../../dist/**/entities/*.js')],
      synchronize: true,
    }).initialize();
    if (bootstrap) {
      await bootstrap.transaction(async (manager) => {
        await manager.query(`SET LOCAL search_path TO "${schema}", public`);
        for (const Migration of migrations)
          await new Migration().up(manager.queryRunner);
      });
    }
    return { db, close };
  } catch (error) {
    await close();
    throw error;
  }
};
