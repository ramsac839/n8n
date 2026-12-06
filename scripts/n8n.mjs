// Runs the project-local n8n (from node_modules) with course settings.
// Usage: node scripts/n8n.mjs <n8n args...>   e.g. "start", "import:workflow --input=..."
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { loadEnv, root } from './env.mjs';

export function n8nEnv() {
  const env = loadEnv();
  return {
    ...process.env,
    // All n8n data (database, encryption key, settings) lives in <repo>/.n8n
    N8N_USER_FOLDER: root,
    N8N_PORT: env.N8N_PORT || '5678',
    // Workflows may only read/write files inside the outbox folder
    N8N_RESTRICT_FILE_ACCESS_TO: path.join(root, 'outbox'),
    // Use the laptop's time zone for schedules and $now (n8n defaults to America/New_York)
    GENERIC_TIMEZONE: process.env.GENERIC_TIMEZONE || Intl.DateTimeFormat().resolvedOptions().timeZone,
    N8N_DIAGNOSTICS_ENABLED: 'false',
    N8N_VERSION_NOTIFICATIONS_ENABLED: 'false',
    N8N_TEMPLATES_ENABLED: 'true',
    N8N_SECURE_COOKIE: 'false',
  };
}

export function n8nBin() {
  const require = createRequire(import.meta.url);
  return path.join(path.dirname(require.resolve('n8n/package.json')), 'bin', 'n8n');
}

export function runN8n(args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [n8nBin(), ...args], { env: n8nEnv(), stdio: 'inherit', cwd: root, ...opts });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`n8n ${args[0]} exited with code ${code}`))));
  });
}

if (path.basename(process.argv[1] || '') === 'n8n.mjs') {
  const args = process.argv.slice(2);
  runN8n(args.length ? args : ['start']).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
