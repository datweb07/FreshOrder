import fs from 'node:fs';
import path from 'node:path';

/**
 * Loads backend/.env into process.env using Node built-in fs
 * so root /scripts files need zero root node_modules dependencies.
 */
export function loadBackendEnv(): void {
  const envPath = path.resolve(__dirname, '../backend/.env');
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export { buildApp } from '../backend/src/app';
export { resetEnvCache } from '../backend/src/config/env';
export { createPool } from '../backend/src/db/pool';
export { withUserTx } from '../backend/src/db/tx';
