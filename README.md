# n8n for SAP Consultants: hands-on course

A 2-hour, hands-on introduction to **n8n**, the workflow automation engine SAP embeds in Joule Studio, taught standalone on your own laptop. All SAP data comes from a **mock S/4HANA API** that runs locally, so you need no SAP system access. The last workflow uses real LLMs from **SAP AI Core** (Generative AI Hub) through a local LiteLLM proxy.

| # | Workflow | SAP pattern (Joule Studio) | n8n concepts |
|---|----------|----------------------------|--------------|
| 1 | Blocked invoice report | Workflow-to-system orchestration | Triggers, items, HTTP Request, credentials, expressions, Edit Fields, Sort, Summarize, files |
| 2 | Invoice exception triage (3-way match) | Workflow-to-system, rules | Per-item execution, referencing earlier nodes, Code node (JavaScript), Switch, Merge, error workflow |
| 3 | Approve before release | Human-in-the-loop | Form Trigger, Wait for an approval link, IF, POST to an API, publishing |
| 4 | AI agent explains a blocked invoice | Agent-to-workflow delegation | Chat Trigger, AI Agent, chat model (SAP AI Core), memory, tools |
| 0 | Error handler | (supporting) | Error Trigger, error workflows |

The trainer handout with the session plan, talking points and exercises is in [docs/session-guide.md](docs/session-guide.md).

---

## 1. Install the prerequisites (once)

| Tool | Version | Why | Get it |
|------|---------|-----|--------|
| **Node.js** | **24 LTS or newer** (n8n 2.x refuses older versions) | Runs n8n and the mock S/4 API | https://nodejs.org (LTS installer) or `winget install OpenJS.NodeJS.LTS` |
| **Git** | any recent | Clone this repository | https://git-scm.com or `winget install Git.Git` |
| **uv** (recommended) **or Python 3.11+** | any recent uv | Runs the LiteLLM proxy for SAP AI Core (workflow 4 only). With uv you don't need to install Python: uv downloads it. | uv: `winget install astral-sh.uv` (Mac: `brew install uv`), see https://docs.astral.sh/uv/. Python: https://www.python.org/downloads (tick *Add python.exe to PATH*) |
| A modern browser | Chrome, Edge or Firefox | n8n editor | |

Check what you have:

```bash
node -v      # must print v24.x or higher
npm -v
git --version
uv --version       # or: python --version (Windows: py -3 --version)
```

> Using nvm? This repo has an `.nvmrc`, so `nvm install && nvm use` picks Node 24.

You need about 1.5 GB of free disk space (n8n plus its dependencies) and free ports **5678** (n8n), **4004** (mock S/4) and **4000** (LiteLLM).

## 2. Get the course and install its dependencies

All project dependencies are pinned: n8n and helpers in `package.json` / `package-lock.json`, LiteLLM in `requirements.txt`.

```bash
git clone <this-repo-url> sap-n8n
cd sap-n8n
npm ci
```

`npm ci` installs the exact n8n version from the lockfile into `node_modules` (no global install). It takes 3 to 6 minutes.

```bash
npm run setup
```

`setup` creates your `.env` file, then loads the course credentials and the workflows into your local n8n. You can run it again at any time to restore the course workflows.

For workflow 4 only, install LiteLLM into a local Python virtual environment (`.venv`):

```bash
npm run llm:install
```

## 3. Start everything

```bash
npm start
```

This starts **n8n** on http://localhost:5678 and the **mock S/4HANA API** on http://localhost:4004 in one terminal. Stop both with `Ctrl+C`.

The first time you open http://localhost:5678, n8n asks you to create an owner account. This account only exists on your laptop; any email and password will do.

For workflow 4, save the **SAP AI Core service key** your trainer gives you as `key.json` in the repo folder (next to `package.json`). Then open a **second terminal** and start the LLM gateway:

```bash
npm run llm
```

It should print `Using AI Core service key from key.json` and `Uvicorn running on http://127.0.0.1:4000`. Leave it running.

`key.json` and `.env` are git-ignored, so they are never committed. If you'd rather not use a key file, `.env.example` shows the two other ways: the whole JSON on one line, or the individual fields (`AICORE_AUTH_URL`, `AICORE_CLIENT_ID`, `AICORE_CLIENT_SECRET`, `AICORE_BASE_URL`, `AICORE_RESOURCE_GROUP`).

### How workflow 4 reaches SAP AI Core

```
n8n AI Agent ──OpenAI API──▶ LiteLLM proxy (127.0.0.1:4000) ──OAuth + orchestration──▶ SAP AI Core (Generative AI Hub)
```

n8n's chat model nodes speak the OpenAI API with a fixed API key. SAP AI Core needs an OAuth token that expires, a resource group header and its own URLs. The LiteLLM proxy (`litellm.config.yaml`) handles all of that and offers the AI Core models under simple names: `gpt-5.2`, `gpt-5`, `gpt-5-mini`, `gpt-4o`, `claude-sonnet`, `gemini-2.5-flash`. To add a model, add an entry with `model: sap/<model name as deployed in AI Core>`. `litellm_hooks.py` fixes one small message-format difference between n8n and SAP's orchestration service.

## 4. What's in the box

```
sap-n8n/
├── package.json, package-lock.json   pinned n8n + npm scripts
├── requirements.txt                  pinned LiteLLM (Python)
├── litellm.config.yaml               which AI Core models n8n can call
├── litellm_hooks.py                  small request fix for SAP AI Core
├── key.json                          YOUR AI Core service key (you add it; git-ignored)
├── aicore-handson/                   bonus: Python notebook calling AI Core with SAP's AI SDK
├── .env.example                      settings template (copied to .env by setup)
├── data/s4-mock-data.json            fake suppliers, POs, goods receipts, supplier invoices
├── scripts/                          setup, start and mock S/4 API (plain Node.js)
├── workflows/                        the course workflows (n8n JSON exports)
├── docs/session-guide.md             trainer guide, agenda and exercises
└── outbox/                           "sent" emails and reports land here as files
```

The local n8n keeps its database and encryption key in `.n8n/` (git-ignored). Workflows can only read and write files in `outbox/`.

### The mock S/4HANA API

Open http://localhost:4004 for the list of endpoints. It imitates OData V2 services from the SAP Business Accelerator Hub:

| Service | Entity / action | Example |
|---------|-----------------|---------|
| `API_SUPPLIERINVOICE_PROCESS_SRV` | `A_SupplierInvoice`, `Release` | blocked invoices: `$filter=PaymentBlockingReason eq 'R'` |
| `API_PURCHASEORDER_PROCESS_SRV` | `A_PurchaseOrderItem` | `$filter=PurchaseOrder eq '4500000102'` |
| `API_MATERIAL_DOCUMENT_SRV` | `A_MaterialDocumentItem` | goods receipts for a PO |
| `API_BUSINESS_PARTNER` | `A_Supplier` | supplier master data |

It needs Basic auth (`TRAINEE` / `Welcome1` by default, see `.env`). The data has 20 supplier invoices, and 13 are blocked for payment: most because of a price variance, a quantity variance or a missing goods receipt, and one that is within tolerance and can simply be released. Releasing an invoice changes the data in memory only. Restart `npm start`, or `POST /_reset`, to get the original data back.

## 5. npm scripts

| Command | What it does |
|---------|--------------|
| `npm ci` | Install the pinned dependencies |
| `npm run setup` | Create `.env`, import credentials and workflows into the local n8n |
| `npm start` | Start n8n and the mock S/4 API |
| `npm run llm:install` | Create `.venv` and install LiteLLM |
| `npm run llm` | Start the LiteLLM proxy for SAP AI Core on port 4000 |
| `npm run reset` | **Delete** your local n8n data (`.n8n/`) and set it up fresh |
| `npm run mock-s4` | Start only the mock S/4 API |
| `npm run n8n -- <command>` | Run any n8n CLI command, for example `npm run n8n -- export:workflow --all --output=backup.json` |

## 6. Troubleshooting

| Problem | Fix |
|---------|-----|
| `npm ci` fails with `EBADENGINE` or "Unsupported engine" | Your Node.js is older than 24. Install Node 24 LTS and open a new terminal. |
| `Port 5678 is already in use` | Another n8n is running. Close it, or set `N8N_PORT=5679` in `.env`. |
| `EADDRINUSE :4004` | Change `MOCK_S4_PORT` in `.env`, then update the URLs in the HTTP Request nodes. |
| HTTP Request node returns **401** | The *Mock S/4HANA (Basic Auth)* credential does not match `.env`. Run `npm run setup` again. |
| HTTP Request node: **connection refused** to localhost:4004 | The mock S/4 API is not running. Use `npm start`, not only `npm run n8n`. |
| Workflow 4: **connection refused** to localhost:4000 | Start the LLM gateway in a second terminal: `npm run llm`. |
| Workflow 4: model not found / 404 from LiteLLM | The model in `litellm.config.yaml` is not deployed in your AI Core resource group. Ask your trainer for the right name. |
| Workflow 4: 401 / "invalid client" in the LiteLLM terminal | `key.json` is wrong or the key was rotated. Get the current key from your trainer. |
| Workflow 4: "Error in workflow" in the chat | Open the workflow's **Executions** tab: the red node shows the real error. |
| Error report never appears in `outbox` | Error workflows only run for published (production) runs, not when you click *Execute* in the editor. `npm run setup` publishes *00 - Error handler*. |
| `Python 3.11 or newer was not found, and uv is not installed` | Install uv (`winget install astral-sh.uv`), open a **new** terminal, run `npm run llm:install` again. |
| Corporate proxy blocks `npm ci` | `npm config set proxy http://your-proxy:port` and `npm config set https-proxy http://your-proxy:port` |
| I broke a workflow | `npm run setup` re-imports the original course workflows (your other workflows stay). |
