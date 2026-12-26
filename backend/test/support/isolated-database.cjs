const { DataSource } = require('typeorm');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');

/** Default: disposable SQLite. Optional PG: a generated, isolated schema only. */
exports.openIsolatedDatabase = async function ({ prefix, migrations = [], extraEntities = [] }) {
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
        if (schema)
          await bootstrap.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      } finally {
        await bootstrap.destroy();
      }
    }
  };
  try {
    if (process.env.INTEGRATION_POSTGRES === 'true') {
      if (!process.env.INTEGRATION_ENV_FILE)
        throw new Error('An explicit integration runtime env file is required');
      const env = require('dotenv').parse(readFileSync(process.env.INTEGRATION_ENV_FILE));
      const url = env.DATABASE_URL;
      const database = url ? decodeURIComponent(new URL(url).pathname.slice(1)) : env.DB_NAME;
      if (!database || database === 'indnetglobal')
        throw new Error('Use an explicitly configured disposable PostgreSQL database');
      connection = {
        type: 'postgres',
        // Each isolated schema supplies its own UUID default. Avoid attempting
        // database-wide extension installation from the test search path.
        installExtensions: false,
        url,
        host: url ? undefined : env.DB_HOST || 'localhost',
        port: Number(env.DB_PORT || 5432),
        username: url ? undefined : env.DB_USERNAME || 'postgres',
        password: url ? undefined : env.DB_PASSWORD,
        database: url ? undefined : database,
        ssl:
          env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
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
    db = await new DataSource({
      ...connection,
      ...isolatedOptions,
      schema,
      entities: [join(__dirname, '../../dist/**/entities/*.js'), ...extraEntities],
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
