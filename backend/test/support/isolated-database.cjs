const { DataSource } = require('typeorm');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');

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
      await bootstrap.transaction(async (manager) => {
        await manager.query(`SET LOCAL search_path TO "${schema}", public`);
        for (const Migration of migrations)
          await new Migration().up(manager.queryRunner);
      });
    }
    db = await new DataSource({
      ...connection,
      schema,
      ...(schema
        ? {
            extra: {
              ...connection.extra,
              options: `-c search_path=${schema},public`,
            },
          }
        : {}),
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
