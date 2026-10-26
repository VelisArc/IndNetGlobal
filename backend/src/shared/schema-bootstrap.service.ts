import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import {
  DataSource,
  EntityMetadata,
  QueryRunner,
  Table,
  TableForeignKey,
  TableIndex,
  TableUnique,
} from 'typeorm';

/**
 * Production schema integrity guard.
 *
 * History: the migration set never contained a baseline for the core entity
 * schema, so a brand-new database was built by a single `synchronize()` call
 * that only ran while `iam_users` was missing. Consequence: every entity,
 * column, index or foreign key added *after* that first bootstrap was absent
 * on production databases, and the endpoints backed by it failed at runtime
 * ("relation does not exist"). That pattern produced the `geo_saved_searches`
 * and `subscription_plans` incidents and, because 54 of 56 entity tables have
 * no creating migration, it would keep recurring for every new feature.
 *
 * This service replaces the all-or-nothing bootstrap with an additive
 * reconciliation that runs on every boot:
 *
 *   1. brand-new database      -> full entity synchronisation (unchanged)
 *   2. existing database       -> create missing tables, then add missing
 *                                 columns, indexes, unique constraints and
 *                                 foreign keys.
 *
 * Reconciliation is strictly additive. It never drops, renames or re-types an
 * existing object, so it cannot destroy production data; the destructive half
 * of `synchronize()` is deliberately not used. Every statement is guarded, so
 * one incompatible object (e.g. a unique index that existing rows violate) is
 * reported instead of aborting the boot.
 *
 * Escape hatches:
 *   DB_BOOTSTRAP_SCHEMA=false      disable the whole service
 *   DB_SCHEMA_RECONCILE=false      keep the fresh-database bootstrap, skip the
 *                                  incremental reconciliation pass
 *   DB_SCHEMA_RECONCILE_DRY_RUN=true  only report the detected drift
 *   DB_BOOTSTRAP_STRICT=true       rethrow reconciliation failures instead of
 *                                  booting with a known-incomplete schema
 */
@Injectable()
export class SchemaBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SchemaBootstrapService.name);

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap(): Promise<void> {
    if (process.env.NODE_ENV !== 'production') return;
    if (process.env.USE_SQLITE === 'true') return;
    if (process.env.DB_BOOTSTRAP_SCHEMA === 'false') return;

    const queryRunner = this.dataSource.createQueryRunner();
    try {
      const hasCoreSchema = await queryRunner.hasTable('iam_users');
      if (!hasCoreSchema) {
        this.logger.warn(
          'Fresh database detected: no core schema found. Running one-time entity synchronisation before serving traffic.',
        );
        await this.dataSource.synchronize();
        this.logger.log('Database schema bootstrap completed successfully.');
        return;
      }

      if (process.env.DB_SCHEMA_RECONCILE === 'false') return;
      await this.reconcile(queryRunner);
    } catch (error: any) {
      const message = error?.message || String(error);
      this.logger.error(`Database schema bootstrap failed: ${message}`);
      // A partial reconciliation must not take the whole API down; operators
      // get the drift report in the boot log. Set DB_BOOTSTRAP_STRICT=true to
      // turn any drift into a hard deploy failure instead.
      if (process.env.DB_BOOTSTRAP_STRICT === 'true') {
        throw error;
      }
    } finally {
      await queryRunner.release();
    }
  }

  /** Additive reconciliation of every mapped entity against the live schema. */
  private async reconcile(queryRunner: QueryRunner): Promise<void> {
    const driver = this.dataSource.driver;
    const metadatas = this.syncableMetadatas();
    const liveTables = await queryRunner.getTables();
    const liveByName = new Map<string, Table>(
      (liveTables || []).map((table: Table) => [
        String(table.name).toLowerCase(),
        table,
      ]),
    );
    const dryRun = process.env.DB_SCHEMA_RECONCILE_DRY_RUN === 'true';

    const createdTables: string[] = [];
    const createdColumns: string[] = [];
    const createdIndexes: string[] = [];
    const createdUniques: string[] = [];
    const createdForeignKeys: string[] = [];
    const skipped: string[] = [];

    // ---- pass 1: missing tables (without foreign keys, resolved in pass 4) --
    for (const metadata of metadatas) {
      const name = metadata.tableName;
      if (liveByName.has(String(name).toLowerCase())) continue;
      createdTables.push(name);
      if (dryRun) continue;
      try {
        const table = Table.create(metadata, driver);
        await queryRunner.createTable(table, true, false);
        liveByName.set(String(name).toLowerCase(), table);
      } catch (error: any) {
        skipped.push(`table ${name}: ${this.reason(error)}`);
      }
    }

    // ---- pass 2: missing columns on tables that already exist --------------
    for (const metadata of metadatas) {
      const live = liveByName.get(String(metadata.tableName).toLowerCase());
      if (!live || createdTables.includes(metadata.tableName)) continue;
      const desired = Table.create(metadata, driver);
      const missing = (desired.columns || []).filter(
        (column) => column.name && !this.hasColumn(live, column.name),
      );
      if (!missing.length) continue;
      // Adding a NOT NULL column without a default to a populated table must
      // not fail the deploy: create it nullable and let the feature backfill.
      const safe = missing.map((column) => {
        if (
          !column.isNullable &&
          column.default === undefined &&
          !column.isPrimary
        ) {
          column.isNullable = true;
          column.isUnique = false;
        }
        return column;
      });
      for (const column of safe) {
        if (dryRun) {
          createdColumns.push(`${metadata.tableName}.${column.name}`);
          continue;
        }
        try {
          await queryRunner.addColumns(live, [column]);
          createdColumns.push(`${metadata.tableName}.${column.name}`);
        } catch (error: any) {
          skipped.push(
            `column ${metadata.tableName}.${column.name}: ${this.reason(error)}`,
          );
        }
      }
    }

    // ---- pass 3: missing indexes and unique constraints ---------------------
    for (const metadata of metadatas) {
      const live = liveByName.get(String(metadata.tableName).toLowerCase());
      if (!live) continue;
      const desired = Table.create(metadata, driver);

      for (const index of desired.indices || []) {
        if (this.hasIndex(live, index)) continue;
        if (dryRun) {
          createdIndexes.push(`${metadata.tableName}:${index.name}`);
          continue;
        }
        try {
          await queryRunner.createIndex(live, index);
          createdIndexes.push(`${metadata.tableName}:${index.name}`);
        } catch (error: any) {
          skipped.push(
            `index ${metadata.tableName}:${index.name}: ${this.reason(error)}`,
          );
        }
      }

      for (const unique of desired.uniques || []) {
        if (this.hasUnique(live, unique)) continue;
        if (dryRun) {
          createdUniques.push(`${metadata.tableName}:${unique.name}`);
          continue;
        }
        try {
          await queryRunner.createUniqueConstraint(live, unique);
          createdUniques.push(`${metadata.tableName}:${unique.name}`);
        } catch (error: any) {
          // Existing rows can legitimately violate a newly declared constraint.
          skipped.push(
            `unique ${metadata.tableName}:${unique.name}: ${this.reason(error)}`,
          );
        }
      }
    }

    // ---- pass 4: missing foreign keys --------------------------------------
    for (const metadata of metadatas) {
      const live = liveByName.get(String(metadata.tableName).toLowerCase());
      if (!live || !(metadata.foreignKeys || []).length) continue;
      const missing = metadata.foreignKeys
        .filter(
          (foreignKey) =>
            !this.hasForeignKey(live, foreignKey.name, foreignKey.columnNames),
        )
        .map((foreignKey) => TableForeignKey.create(foreignKey, driver));
      if (!missing.length) continue;
      if (dryRun) {
        createdForeignKeys.push(
          ...missing.map((fk: any) => `${metadata.tableName}:${fk.name}`),
        );
        continue;
      }
      for (const foreignKey of missing) {
        try {
          await queryRunner.createForeignKey(live, foreignKey);
          createdForeignKeys.push(`${metadata.tableName}:${foreignKey.name}`);
        } catch (error: any) {
          // Orphan rows pre-date the constraint; report instead of blocking boot.
          skipped.push(
            `fk ${metadata.tableName}:${foreignKey.name}: ${this.reason(error)}`,
          );
        }
      }
    }

    const drift =
      createdTables.length +
      createdColumns.length +
      createdIndexes.length +
      createdUniques.length +
      createdForeignKeys.length;

    if (!drift && !skipped.length) return;

    const summary =
      `${dryRun ? '[dry-run] ' : ''}schema drift: ` +
      `tables=${createdTables.length} columns=${createdColumns.length} ` +
      `indexes=${createdIndexes.length} uniques=${createdUniques.length} ` +
      `foreignKeys=${createdForeignKeys.length} skipped=${skipped.length}`;

    if (dryRun || skipped.length) {
      this.logger.warn(
        `${summary} :: ${this.list(createdTables, createdColumns, createdIndexes, createdUniques, createdForeignKeys)}`,
      );
      for (const item of skipped)
        this.logger.warn(`schema reconcile skipped -> ${item}`);
    } else {
      this.logger.log(
        `${summary} :: ${this.list(createdTables, createdColumns, createdIndexes, createdUniques, createdForeignKeys)}`,
      );
    }
  }

  private syncableMetadatas(): EntityMetadata[] {
    return this.dataSource.entityMetadatas.filter(
      (metadata) =>
        metadata.synchronize &&
        metadata.tableType !== 'entity-child' &&
        metadata.tableType !== 'view',
    );
  }

  private hasColumn(liveTable: any, columnName: string): boolean {
    return (liveTable.columns || []).some(
      (column: any) =>
        String(column.name).toLowerCase() === String(columnName).toLowerCase(),
    );
  }

  private hasIndex(liveTable: Table, index: TableIndex): boolean {
    const live = liveTable.indices || [];
    if (live.some((item: any) => item.name === index.name)) return true;
    // Postgres auto-names single-column indexes `<table>_<column>_key` for
    // @Column({ unique }); treat an equivalent index as already present.
    return live.some(
      (item: any) =>
        this.sameColumns(item.columnNames, index.columnNames) &&
        Boolean(item.isUnique) === Boolean(index.isUnique),
    );
  }

  private hasUnique(liveTable: any, unique: any): boolean {
    const live = liveTable.uniques || [];
    if (live.some((item: any) => item.name === unique.name)) return true;
    return live.some((item: any) =>
      this.sameColumns(item.columnNames, unique.columnNames),
    );
  }

  private hasForeignKey(
    liveTable: any,
    name: string,
    columnNames: string[],
  ): boolean {
    const live = liveTable.foreignKeys || [];
    if (live.some((item: any) => item.name === name)) return true;
    return live.some((item: any) =>
      this.sameColumns(item.columnNames, columnNames),
    );
  }

  private sameColumns(a?: string[], b?: string[]): boolean {
    const left = (a || []).map((value) => String(value).toLowerCase()).sort();
    const right = (b || []).map((value) => String(value).toLowerCase()).sort();
    return (
      left.length > 0 &&
      left.length === right.length &&
      left.every((value, i) => value === right[i])
    );
  }

  private list(...groups: string[][]): string {
    return groups.flat().slice(0, 25).join(', ');
  }

  private reason(error: any): string {
    return String(error?.message || error)
      .replace(/\s+/g, ' ')
      .slice(0, 180);
  }
}
