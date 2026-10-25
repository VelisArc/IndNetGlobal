import * as dotenv from 'dotenv';
import { existsSync } from 'fs';
import { join } from 'path';

/**
 * Load `.env.local` / `.env` before any module-level config object is
 * evaluated.
 *
 * Why this exists: `appConfig` and `databaseConfig` are plain objects built at
 * import time. `ConfigModule.forRoot()` only runs later, during Nest module
 * initialisation, so without this file every value coming from `.env` was
 * ignored in favour of hard-coded defaults (port, JWT secrets, database URL,
 * SMTP, ...). Importing this module first fixes the ordering for every entry
 * point (main.ts, tests, TypeORM CLI).
 */
const candidates = ['.env.local', '.env'];

for (const file of candidates) {
  const absolute = join(process.cwd(), file);
  if (existsSync(absolute)) {
    // `override: false` keeps already-defined shell/process env values intact.
    dotenv.config({ path: absolute, override: false, quiet: true });
  }
}

export const ENV_LOADED = true;
