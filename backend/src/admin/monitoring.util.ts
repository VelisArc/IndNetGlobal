import fs from 'node:fs';
import path from 'node:path';

export type IntegrationStatus =
  | 'healthy'
  | 'unavailable'
  | 'configured'
  | 'not_configured'
  | 'enabled'
  | 'disabled';

/** Configuration, feature toggles, and live reachability are separate states. */
export function resolveIntegrationStatus(
  id: string,
  isConfigured: boolean,
  databaseStatus: string,
  manualPaymentsEnabled: boolean,
): IntegrationStatus {
  if (id === 'backend') return 'healthy';
  if (id === 'database') {
    return databaseStatus === 'healthy' ? 'healthy' : 'unavailable';
  }
  if (id === 'manual_payments') {
    return manualPaymentsEnabled ? 'enabled' : 'disabled';
  }
  if (id === 'backups') {
    return isConfigured ? 'healthy' : 'unavailable';
  }
  return isConfigured ? 'configured' : 'not_configured';
}

export interface BackupProbe {
  status: IntegrationStatus;
  note: string;
  last_backup_at: string | null;
  age_hours: number | null;
  size_bytes: number | null;
}

const DUMP_NAME = /^indnetglobal-\d{8}T\d{6}Z\.dump$/;

/**
 * Reports the freshness of the nightly `pg_dump` produced by
 * `scripts/backup-db.sh`. The API user only needs to list directory entries
 * (the dump files themselves stay 0600 postgres).
 */
export function probeBackups(
  dir: string = process.env.BACKUP_DIR || '/var/backups/indnet',
  now: number = Date.now(),
  maxAgeHours = 48,
): BackupProbe {
  const empty = {
    last_backup_at: null,
    age_hours: null,
    size_bytes: null,
  };
  try {
    const names = fs.readdirSync(dir).filter((name) => DUMP_NAME.test(name));
    if (names.length === 0) {
      return {
        ...empty,
        status: 'unavailable',
        note: `No database dump found in ${dir}.`,
      };
    }
    let latest: { name: string; mtime: number; size: number } | null = null;
    for (const name of names) {
      const stat = fs.statSync(path.join(dir, name));
      if (!latest || stat.mtimeMs > latest.mtime) {
        latest = { name, mtime: stat.mtimeMs, size: stat.size };
      }
    }
    const ageHours = Math.max(0, (now - latest!.mtime) / 3_600_000);
    const age =
      ageHours < 1
        ? `${Math.round(ageHours * 60)} min`
        : `${ageHours.toFixed(1)} h`;
    return {
      status: ageHours <= maxAgeHours ? 'healthy' : 'unavailable',
      note: `Latest dump ${latest!.name} (${(latest!.size / 1_048_576).toFixed(1)} MB) is ${age} old.`,
      last_backup_at: new Date(latest!.mtime).toISOString(),
      age_hours: Number(ageHours.toFixed(1)),
      size_bytes: latest!.size,
    };
  } catch (err) {
    return {
      ...empty,
      status: 'unavailable',
      note: `Backup directory ${dir} is not readable: ${
        err instanceof Error ? err.message : 'unknown error'
      }`,
    };
  }
}
