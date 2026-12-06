// Mock S/4HANA Cloud OData V2 API for training. Zero dependencies.
// Serves fake data from data/s4-mock-data.json and keeps changes (invoice releases) in memory.
// Restarting the process, or POST /_reset, puts the data back to its original state.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from './env.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = loadEnv();
const PORT = Number(env.MOCK_S4_PORT || 4004);
const USER = env.MOCK_S4_USER || 'TRAINEE';
const PASS = env.MOCK_S4_PASSWORD || 'Welcome1';
const BASE = `http://localhost:${PORT}`;

let db;
function reset() {
  db = JSON.parse(fs.readFileSync(path.join(root, 'data', 's4-mock-data.json'), 'utf8'));
}
reset();

const services = {
  API_SUPPLIERINVOICE_PROCESS_SRV: { A_SupplierInvoice: () => db.supplierInvoices },
  API_PURCHASEORDER_PROCESS_SRV: { A_PurchaseOrderItem: () => db.purchaseOrderItems },
  API_MATERIAL_DOCUMENT_SRV: { A_MaterialDocumentItem: () => db.goodsReceipts },
  API_BUSINESS_PARTNER: { A_Supplier: () => db.suppliers },
};
const keys = {
  A_SupplierInvoice: ['SupplierInvoice', 'FiscalYear'],
  A_PurchaseOrderItem: ['PurchaseOrder', 'PurchaseOrderItem'],
  A_MaterialDocumentItem: ['MaterialDocument', 'MaterialDocumentYear', 'MaterialDocumentItem'],
  A_Supplier: ['Supplier'],
};

// Tiny $filter support: "Field eq 'value'" / "ne", joined with " and ". Enough for the course.
function applyFilter(rows, filter) {
  if (!filter) return rows;
  const conds = filter.split(/\s+and\s+/i).map((c) => {
    const m = c.trim().match(/^(\w+)\s+(eq|ne)\s+(?:'([^']*)'|([\d.]+))$/i);
    if (!m) throw new Error(`Unsupported $filter expression: ${c}`);
    return { field: m[1], op: m[2].toLowerCase(), value: m[3] ?? m[4] };
  });
  return rows.filter((r) => conds.every(({ field, op, value }) => {
    const eq = String(r[field] ?? '') === value;
    return op === 'eq' ? eq : !eq;
  }));
}

function withMeta(service, set, row) {
  const k = keys[set].map((f) => `${f}='${row[f]}'`).join(',');
  const uri = `${BASE}/sap/opu/odata/sap/${service}/${set}(${k})`;
  return { __metadata: { id: uri, uri, type: `${service.replace(/_SRV$/, '')}.${set}Type` }, ...row };
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'dataserviceversion': '2.0' });
  res.end(JSON.stringify(body, null, 2));
}
const odataError = (res, status, code, message) =>
  send(res, status, { error: { code, message: { lang: 'en', value: message } } });

function authorized(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return false;
  const [u, p] = Buffer.from(h.slice(6), 'base64').toString().split(':');
  return u === USER && p === PASS;
}

const indexHtml = () => `<!doctype html><meta charset="utf-8"><title>Mock S/4HANA</title>
<style>body{font-family:system-ui;max-width:820px;margin:2rem auto;padding:0 1rem;line-height:1.5}code{background:#f2f2f2;padding:2px 4px}</style>
<h1>Mock S/4HANA Cloud API</h1>
<p>Fake training data. Basic auth: <code>${USER}</code> / (see .env). Data resets when the server restarts.</p>
<ul>
<li><code>GET /sap/opu/odata/sap/API_SUPPLIERINVOICE_PROCESS_SRV/A_SupplierInvoice?$filter=PaymentBlockingReason eq 'R'</code></li>
<li><code>GET /sap/opu/odata/sap/API_SUPPLIERINVOICE_PROCESS_SRV/A_SupplierInvoice(SupplierInvoice='5105600302',FiscalYear='2026')</code></li>
<li><code>POST /sap/opu/odata/sap/API_SUPPLIERINVOICE_PROCESS_SRV/Release?SupplierInvoice='5105600302'&amp;FiscalYear='2026'</code></li>
<li><code>GET /sap/opu/odata/sap/API_PURCHASEORDER_PROCESS_SRV/A_PurchaseOrderItem?$filter=PurchaseOrder eq '4500000102'</code></li>
<li><code>GET /sap/opu/odata/sap/API_MATERIAL_DOCUMENT_SRV/A_MaterialDocumentItem?$filter=PurchaseOrder eq '4500000102'</code></li>
<li><code>GET /sap/opu/odata/sap/API_BUSINESS_PARTNER/A_Supplier</code></li>
<li><code>POST /_reset</code> puts all data back to its original state</li>
</ul>`;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, BASE);
  const p = decodeURIComponent(url.pathname);
  console.log(`${req.method} ${p}${url.search ? decodeURIComponent(url.search) : ''}`);

  if (p === '/' || p === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(indexHtml());
  }
  if (!authorized(req)) {
    res.setHeader('WWW-Authenticate', 'Basic realm="Mock S4"');
    return odataError(res, 401, 'UNAUTHORIZED', 'Logon failed: send Basic auth with the MOCK_S4_USER / MOCK_S4_PASSWORD from .env');
  }
  if (p === '/_reset' && req.method === 'POST') {
    reset();
    return send(res, 200, { status: 'reset' });
  }

  const m = p.match(/^\/sap\/opu\/odata\/sap\/(\w+)\/(\w+)(?:\((.*)\))?\/?$/);
  if (!m) return odataError(res, 404, 'NOT_FOUND', `No resource at ${p}`);
  const [, service, set, keyPart] = m;

  // Function import: release a blocked supplier invoice
  if (service === 'API_SUPPLIERINVOICE_PROCESS_SRV' && set === 'Release') {
    if (req.method !== 'POST') return odataError(res, 405, 'METHOD', 'Release must be called with POST');
    const inv = url.searchParams.get('SupplierInvoice')?.replace(/'/g, '');
    const fy = url.searchParams.get('FiscalYear')?.replace(/'/g, '');
    const row = db.supplierInvoices.find((r) => r.SupplierInvoice === inv && r.FiscalYear === fy);
    if (!row) return odataError(res, 404, 'NOT_FOUND', `Supplier invoice ${inv}/${fy} does not exist`);
    if (!row.PaymentBlockingReason) return odataError(res, 400, 'NOT_BLOCKED', `Supplier invoice ${inv} is not blocked for payment`);
    row.PaymentBlockingReason = '';
    row.ReleasedAt = new Date().toISOString();
    return send(res, 200, { d: { Release: { SupplierInvoice: inv, FiscalYear: fy, Success: true, Message: `Invoice ${inv} released for payment` } } });
  }

  const getRows = services[service]?.[set];
  if (!getRows) return odataError(res, 404, 'NOT_FOUND', `Entity set ${service}/${set} not found`);
  if (req.method !== 'GET') return odataError(res, 405, 'METHOD', 'Only GET is supported on entity sets');

  try {
    if (keyPart) {
      const kv = Object.fromEntries([...keyPart.matchAll(/(\w+)='([^']*)'/g)].map((x) => [x[1], x[2]]));
      const row = getRows().find((r) => keys[set].every((k) => kv[k] === undefined || r[k] === kv[k]));
      if (!row) return odataError(res, 404, 'NOT_FOUND', `No ${set} with key ${keyPart}`);
      return send(res, 200, { d: withMeta(service, set, row) });
    }
    let rows = applyFilter(getRows(), url.searchParams.get('$filter'));
    const top = Number(url.searchParams.get('$top'));
    if (top > 0) rows = rows.slice(0, top);
    return send(res, 200, { d: { results: rows.map((r) => withMeta(service, set, r)) } });
  } catch (e) {
    return odataError(res, 400, 'BAD_REQUEST', e.message);
  }
});

server.listen(PORT, () => console.log(`Mock S/4HANA API on ${BASE}  (user ${USER})`));
