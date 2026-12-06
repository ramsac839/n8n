// One-time course setup:
//   1. checks Node.js version
//   2. creates .env from .env.example (if missing) and the outbox folder
//   3. imports the course credentials (mock S/4 login, LiteLLM) into the local n8n
//   4. imports all workflows from ./workflows
// Run again at any time; imports overwrite the course workflows/credentials by ID.
//   npm run setup            normal setup
//   npm run reset            deletes the local n8n data (.n8n folder) first, then sets up again
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv, root } from './env.mjs';
import { runN8n } from './n8n.mjs';

const major = Number(process.versions.node.split('.')[0]);
if (major < 24) {
  console.error(`Node.js ${process.versions.node} found, but n8n 2.x needs Node.js 24 or newer. See README.`);
  process.exit(1);
}

if (process.argv.includes('--reset')) {
  const dataDir = path.join(root, '.n8n');
  if (fs.existsSync(dataDir)) {
    console.log('Removing local n8n data (.n8n) ...');
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

const envFile = path.join(root, '.env');
if (!fs.existsSync(envFile)) {
  fs.copyFileSync(path.join(root, '.env.example'), envFile);
  console.log('Created .env from .env.example');
}
fs.mkdirSync(path.join(root, 'outbox'), { recursive: true });

const env = loadEnv();
const tmpDir = path.join(root, '.n8n', 'import-tmp');
fs.mkdirSync(tmpDir, { recursive: true });
const credFile = path.join(tmpDir, 'credentials.json');

const credentials = [
  {
    id: 'mockS4BasicAuth01',
    name: 'Mock S/4HANA (Basic Auth)',
    type: 'httpBasicAuth',
    data: { user: env.MOCK_S4_USER, password: env.MOCK_S4_PASSWORD },
  },
  {
    id: 'litellmAiCore0001',
    name: 'SAP AI Core via LiteLLM',
    type: 'openAiApi',
    data: { apiKey: env.LITELLM_MASTER_KEY, url: `http://127.0.0.1:${env.LITELLM_PORT || 4000}/v1` },
  },
];

try {
  fs.writeFileSync(credFile, JSON.stringify(credentials, null, 2));
  console.log('\nImporting credentials ...');
  await runN8n(['import:credentials', `--input=${credFile}`]);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log('\nImporting workflows ...');
await runN8n(['import:workflow', '--separate', `--input=${path.join(root, 'workflows')}`]);

// An error workflow only runs when it is published (active).
console.log('\nPublishing the error handler workflow ...');
await runN8n(['publish:workflow', '--id=sapN8nWf00Error1']);

console.log(`
Setup complete.
  npm start        starts n8n (http://localhost:${env.N8N_PORT || 5678}) and the mock S/4HANA API (http://localhost:${env.MOCK_S4_PORT || 4004})
  npm run llm      starts the LiteLLM proxy for SAP AI Core (workflow 4 only; run in a second terminal)
`);
