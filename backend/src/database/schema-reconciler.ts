import {
  DataSource,
  EntityMetadata,
  QueryRunner,
  Table,
  TableForeignKey,
  TableIndex,
} from 'typeorm';

/**
 * Additive schema reconciliation shared by the boot-time guard
 * (SchemaBootstrapService) and the baseline migration.
 *
 * It only ever creates missing objects. Existing tables, columns, indexes and
 * constraints are never dropped, renamed or re-typed, so running it against a
 * production database cannot destroy data. Failures are collected instead of
 * aborting, because one incompatible object (for example a unique index that
 * existing rows violate) must not block the rest of the reconciliation.
 */
export interface ReconcileLogger {
  log(message: string): void;
  warn(message: string): void;
}

export interface ReconcileOptions {
  dryRun?: boolean;
  logger?: ReconcileLogger;
}

export interface ReconcileResult {
  createdTables: string[];
  createdColumns: string[];
  createdIndexes: string[];
  createdUniques: string[];
  createdForeignKeys: string[];
  skipped: string[];
  drift: number;
}

export async function reconcileSchema(
  dataSource: DataSource,
  queryRunner: QueryRunner,
  options: ReconcileOptions = {},
): Promise<ReconcileResult> {
  const logger = options.logger;
  const dryRun = Boolean(options.dryRun);
  const driver = dataSource.driver;
  const metadatas = dataSource.entityMetadatas.filter(
    (metadata: EntityMetadata) =>
      metadata.synchronize &&
      metadata.tableType !== 'entity-child' &&
      metadata.tableType !== 'view',
  );

  const result: ReconcileResult = {
    createdTables: [],
    createdColumns: [],
    createdIndexes: [],
    createdUniques: [],
    createdForeignKeys: [],
    skipped: [],
    drift: 0,
  };

  if (!metadatas.length) {
    logger?.warn(
      'Schema reconciliation skipped: no entity metadata is registered on this connection.',
    );
    return result;
  }

  let liveTables: Table[] = [];
  if (driver.options.type === 'postgres') {
    const rows: Array<{ table_name: string }> = await queryRunner.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`,
    );
    const existing = rows.map((row) => row.table_name);
    for (let i = 0; i < existing.length; i += 40) {
      const partial = await queryRunner.getTables(existing.slice(i, i + 40));
      if (partial?.length) liveTables.push(...partial);
    }
  } else {
    liveTables = await queryRunner.getTables();
  }
  const liveByName = new Map<string, Table>(
    (liveTables || []).map((table: Table) => [
      String(table.name).toLowerCase(),
      table,
    ]),
  );

  // ---- pass 1: missing tables (foreign keys are added in pass 4) ----------
  for (const metadata of metadatas) {
    const name = metadata.tableName;
    if (liveByName.has(String(name).toLowerCase())) continue;
    if (dryRun) {
      result.createdTables.push(name);
      continue;
    }
    try {
      const table = Table.create(metadata, driver);
      await queryRunner.createTable(table, true, false);
      result.createdTables.push(name);
      liveByName.set(String(name).toLowerCase(), table);
    } catch (error: any) {
      result.skipped.push(`table ${name}: ${reason(error)}`);
    }
  }

  // ---- pass 2: missing columns on pre-existing tables ---------------------
  for (const metadata of metadatas) {
    const live = liveByName.get(String(metadata.tableName).toLowerCase());
    if (!live || result.createdTables.includes(metadata.tableName)) continue;
    const desired = Table.create(metadata, driver);
    const missing = (desired.columns || []).filter(
      (column) => column.name && !hasColumn(live, column.name),
    );
    if (!missing.length) continue;
    // A NOT NULL column without a default cannot be added to a populated
    // table; create it nullable and let the feature backfill.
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
        result.createdColumns.push(`${metadata.tableName}.${column.name}`);
        continue;
      }
      try {
        await queryRunner.addColumns(live, [column]);
        // Keep the snapshot in sync: SQLite rebuilds the table from this
        // object for every DDL statement, so a stale snapshot would silently
        // drop previously added columns.
        live.columns.push(column);
        result.createdColumns.push(`${metadata.tableName}.${column.name}`);
      } catch (error: any) {
        result.skipped.push(
          `column ${metadata.tableName}.${column.name}: ${reason(error)}`,
        );
      }
    }
  }

  // ---- pass 3: missing indexes and unique constraints --------------------
  for (const metadata of metadatas) {
    const live = liveByName.get(String(metadata.tableName).toLowerCase());
    if (!live) continue;
    const desired = Table.create(metadata, driver);

    for (const index of desired.indices || []) {
      if (hasIndex(live, index)) continue;
      if (dryRun) {
        result.createdIndexes.push(`${metadata.tableName}:${index.name}`);
        continue;
      }
      try {
        await queryRunner.createIndex(live, index);
        // SQLite rebuilds include the snapshot's index list, so record it.
        live.indices.push(index);
        result.createdIndexes.push(`${metadata.tableName}:${index.name}`);
      } catch (error: any) {
        result.skipped.push(
          `index ${metadata.tableName}:${index.name}: ${reason(error)}`,
        );
      }
    }

    for (const unique of desired.uniques || []) {
      if (hasUnique(live, unique)) continue;
      if (dryRun) {
        result.createdUniques.push(`${metadata.tableName}:${unique.name}`);
        continue;
      }
      try {
        await queryRunner.createUniqueConstraint(live, unique);
        live.uniques.push(unique);
        result.createdUniques.push(`${metadata.tableName}:${unique.name}`);
      } catch (error: any) {
        // Existing rows can legitimately violate a newly declared constraint.
        result.skipped.push(
          `unique ${metadata.tableName}:${unique.name}: ${reason(error)}`,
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
          !hasForeignKey(live, foreignKey.name, foreignKey.columnNames),
      )
      .map((foreignKey) => TableForeignKey.create(foreignKey, driver));
    if (!missing.length) continue;
    if (dryRun) {
      result.createdForeignKeys.push(
        ...missing.map((fk: any) => `${metadata.tableName}:${fk.name}`),
      );
      continue;
    }
    for (const foreignKey of missing) {
      try {
        await queryRunner.createForeignKey(live, foreignKey);
        // Critical on SQLite: createForeignKey rebuilds the table from the
        // snapshot passed in, so earlier foreign keys vanish unless the
        // snapshot is updated after each successful addition.
        live.foreignKeys.push(foreignKey);
        result.createdForeignKeys.push(
          `${metadata.tableName}:${foreignKey.name}`,
        );
      } catch (error: any) {
        // Orphan rows pre-date the constraint; report instead of blocking.
        result.skipped.push(
          `fk ${metadata.tableName}:${foreignKey.name}: ${reason(error)}`,
        );
      }
    }
  }

  result.drift =
    result.createdTables.length +
    result.createdColumns.length +
    result.createdIndexes.length +
    result.createdUniques.length +
    result.createdForeignKeys.length;

  if (result.drift || result.skipped.length) {
    const summary =
      `${dryRun ? '[dry-run] ' : ''}schema drift: ` +
      `tables=${result.createdTables.length} columns=${result.createdColumns.length} ` +
      `indexes=${result.createdIndexes.length} uniques=${result.createdUniques.length} ` +
      `foreignKeys=${result.createdForeignKeys.length} skipped=${result.skipped.length}`;
    const detail = list(
      result.createdTables,
      result.createdColumns,
      result.createdIndexes,
      result.createdUniques,
      result.createdForeignKeys,
    );
    if (dryRun || result.skipped.length) {
      logger?.warn(`${summary} :: ${detail}`);
      for (const item of result.skipped) {
        logger?.warn(`schema reconcile skipped -> ${item}`);
      }
    } else {
      logger?.log(`${summary} :: ${detail}`);
    }
  }

  return result;
}

function hasColumn(liveTable: any, columnName: string): boolean {
  return (liveTable.columns || []).some(
    (column: any) =>
      String(column.name).toLowerCase() === String(columnName).toLowerCase(),
  );
}

function hasIndex(liveTable: Table, index: TableIndex): boolean {
  const live = liveTable.indices || [];
  if (live.some((item: any) => item.name === index.name)) return true;
  // Postgres auto-names single-column indexes `<table>_<column>_key` for
  // @Column({ unique }); treat an equivalent index as already present.
  return live.some(
    (item: any) =>
      sameColumns(item.columnNames, index.columnNames) &&
      Boolean(item.isUnique) === Boolean(index.isUnique),
  );
}

function hasUnique(liveTable: any, unique: any): boolean {
  const live = liveTable.uniques || [];
  if (live.some((item: any) => item.name === unique.name)) return true;
  return live.some((item: any) =>
    sameColumns(item.columnNames, unique.columnNames),
  );
}

function hasForeignKey(
  liveTable: any,
  name: string,
  columnNames: string[],
): boolean {
  const live = liveTable.foreignKeys || [];
  if (live.some((item: any) => item.name === name)) return true;
  return live.some((item: any) => sameColumns(item.columnNames, columnNames));
}

function sameColumns(a?: string[], b?: string[]): boolean {
  const left = (a || []).map((value) => String(value).toLowerCase()).sort();
  const right = (b || []).map((value) => String(value).toLowerCase()).sort();
  return (
    left.length > 0 &&
    left.length === right.length &&
    left.every((value, i) => value === right[i])
  );
}

function list(...groups: string[][]): string {
  return groups.flat().slice(0, 25).join(', ');
}

function reason(error: any): string {
  return String(error?.message || error)
    .replace(/\s+/g, ' ')
    .slice(0, 180);
}
