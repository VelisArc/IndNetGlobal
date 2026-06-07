import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { join } from 'path';

const getDatabaseConfig = (): TypeOrmModuleOptions => {
  const isProduction = process.env.NODE_ENV === 'production';
  const useSqlite = process.env.USE_SQLITE === 'true';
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
      entities: [
        join(__dirname, '../**/*.entity.ts'),
        join(__dirname, '../**/*.entity.js'),
        join(__dirname, '../**/entities/*.ts'),
        join(__dirname, '../**/entities/*.js'),
      ],
      migrations: [
        join(__dirname, '../migrations/*.ts'),
        join(__dirname, '../migrations/*.js'),
      ],
      migrationsRun: process.env.DB_MIGRATIONS_RUN === 'true',
      migrationsTransactionMode: 'each',
      synchronize: true,
      logging: process.env.DB_LOGGING === 'true',
      ssl:
        process.env.DB_SSL === 'true'
          ? { rejectUnauthorized: false }
          : undefined,
      poolSize: parseInt(process.env.DB_POOL_SIZE || '30', 10),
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
        application_name:
          process.env.DB_APPLICATION_NAME || 'indnetglobal-api',
      },
      autoLoadEntities: true,
    };
  }

  const dbPath = join(__dirname, '../../data/indnetglobal_dev.sqlite');
  return {
    type: 'better-sqlite3',
    database: dbPath,
    entities: [
      join(__dirname, '../**/*.entity.ts'),
      join(__dirname, '../**/*.entity.js'),
      join(__dirname, '../**/entities/*.ts'),
      join(__dirname, '../**/entities/*.js'),
    ],
    synchronize: true,
    logging: process.env.DB_LOGGING === 'true',
    autoLoadEntities: true,
  };
};

export const databaseConfig = getDatabaseConfig();
