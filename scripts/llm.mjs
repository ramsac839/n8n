// LiteLLM proxy helper (SAP AI Core -> OpenAI-compatible API for n8n).
//   node scripts/llm.mjs install   creates .venv and installs requirements.txt
//   node scripts/llm.mjs start     starts the proxy on LITELLM_PORT (default 4000)
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv, root } from './env.mjs';

const isWin = process.platform === 'win32';
const venv = path.join(root, '.venv');
const venvBin = (name) => path.join(venv, isWin ? 'Scripts' : 'bin', isWin ? `${name}.exe` : name);

function findPython() {
  for (const cmd of isWin ? [['py', '-3'], ['python']] : [['python3'], ['python']]) {
    const r = spawnSync(cmd[0], [...cmd.slice(1), '-c', 'import sys; print(sys.version_info >= (3, 11))'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim() === 'True') return cmd;
  }
  return null;
}

const hasUv = () => spawnSync('uv', ['--version'], { encoding: 'utf8' }).status === 0;

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: root });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const action = process.argv[2];
if (action === 'install') {
  const requirements = path.join(root, 'requirements.txt');
  if (hasUv()) {
    // uv downloads a suitable Python by itself if none is installed.
    if (!fs.existsSync(venvBin('python'))) {
      console.log('Creating Python virtual environment in .venv with uv ...');
      run('uv', ['venv', venv, '--python', '3.12']);
    }
    run('uv', ['pip', 'install', '--python', venvBin('python'), '-r', requirements]);
  } else {
    if (!fs.existsSync(venvBin('python'))) {
      const py = findPython();
      if (!py) {
        console.error('Python 3.11 or newer was not found, and uv is not installed.');
        console.error('Easiest fix: install uv (https://docs.astral.sh/uv/, Windows: winget install astral-sh.uv), open a new terminal, and run this again.');
        process.exit(1);
      }
      console.log('Creating Python virtual environment in .venv ...');
      run(py[0], [...py.slice(1), '-m', 'venv', venv]);
    }
    run(venvBin('python'), ['-m', 'pip', 'install', '--upgrade', 'pip']);
    run(venvBin('python'), ['-m', 'pip', 'install', '-r', requirements]);
  }
  console.log('\nLiteLLM installed. Save the AI Core service key as key.json (see README), then run: npm run llm');
} else if (action === 'start') {
  const env = loadEnv();
  if (!fs.existsSync(venvBin('litellm'))) {
    console.error('LiteLLM is not installed yet. Run: npm run llm:install');
    process.exit(1);
  }
  // Credentials: B (inline JSON) > C (individual fields) > A (key file). See .env.example.
  const fields = ['AICORE_AUTH_URL', 'AICORE_CLIENT_ID', 'AICORE_CLIENT_SECRET', 'AICORE_BASE_URL'];
  const aiCore = {};
  if (env.AICORE_SERVICE_KEY) {
    aiCore.AICORE_SERVICE_KEY = env.AICORE_SERVICE_KEY;
    console.log('Using AI Core service key from AICORE_SERVICE_KEY in .env');
  } else if (fields.every((f) => env[f])) {
    for (const f of fields) aiCore[f] = env[f];
    console.log('Using AI Core credentials from AICORE_AUTH_URL / CLIENT_ID / CLIENT_SECRET / BASE_URL in .env');
  } else {
    const keyFile = path.resolve(root, env.AICORE_SERVICE_KEY_FILE || 'key.json');
    if (!fs.existsSync(keyFile)) {
      console.error(`No AI Core credentials found. Save the service key as ${path.relative(root, keyFile)}, or fill in .env (see .env.example).`);
      process.exit(1);
    }
    aiCore.AICORE_SERVICE_KEY = JSON.stringify(JSON.parse(fs.readFileSync(keyFile, 'utf8')));
    console.log(`Using AI Core service key from ${path.relative(root, keyFile)}`);
  }
  const child = spawn(venvBin('litellm'), ['--config', path.join(root, 'litellm.config.yaml'), '--host', '127.0.0.1', '--port', env.LITELLM_PORT || '4000'], {
    stdio: 'inherit',
    cwd: root,
    env: {
      ...process.env,
      ...aiCore,
      AICORE_RESOURCE_GROUP: env.AICORE_RESOURCE_GROUP || 'default',
      LITELLM_MASTER_KEY: env.LITELLM_MASTER_KEY,
      PYTHONUTF8: '1',
    },
  });
  child.on('exit', (code) => process.exit(code ?? 0));
} else {
  console.log('Usage: node scripts/llm.mjs install|start');
}
