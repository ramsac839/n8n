# Session guide: n8n for SAP functional consultants (2 hours)

Trainer notes for a hands-on session. Participants follow along on their own laptop after doing the setup in the [README](../README.md) **before** the session (installing takes 10 minutes and is the most common blocker, so ask people to do it the day before).

**Story for the whole session:** accounts payable in S/4HANA has supplier invoices that are *blocked for payment* (`PaymentBlockingReason = 'R'`). We automate the work around them step by step: report, triage, approval, AI explanation. This is the same scenario SAP uses for its Joule Studio *invoice exception agent* tutorial.

## Agenda

| Time | Block | Workflow | Main idea |
|------|-------|----------|-----------|
| 0:00 | Intro: what n8n is, where it sits in SAP | | Joule Studio embeds n8n for agentic workflows |
| 0:15 | Your first workflow | 01 Blocked invoice report | Triggers, items, expressions |
| 0:40 | Business rules | 02 Invoice exception triage | Per-item logic, code, routing, errors |
| 1:05 | Break | | |
| 1:15 | People in the loop | 03 Approve before release | Forms, waiting, publishing |
| 1:35 | AI agent | 04 AI agent explains a blocked invoice | Agent, model, memory, tools |
| 1:55 | Wrap-up and Q&A | | When to use n8n vs SAP Build Process Automation |

Before you start: run `npm start` and `npm run llm`, open http://localhost:5678, and empty the `outbox` folder. Keep the mock API page http://localhost:4004 open in a tab: it shows all endpoints.

---

## 0:00 Intro (15 min)

Talking points:

- **n8n** is a visual workflow engine: nodes connected on a canvas, each node does one step (call an API, transform data, decide, wait, ask an AI). It is open source (fair-code) and you can run it on your laptop, as we do today.
- **SAP + n8n:** SAP embeds n8n inside **Joule Studio** as the orchestration layer for *agentic workflows*. SAP runs and governs it there, and adds SAP-built nodes for S/4HANA, SuccessFactors, Ariba and Concur. Everything we learn today (nodes, items, expressions, agents) works the same way there.
- **SAP's four patterns** for n8n in Joule Studio, and where we meet them today:

| SAP pattern | Today |
|-------------|-------|
| Workflow-to-system orchestration | Workflows 1 and 2 |
| Human-in-the-loop (approvals, Task Center) | Workflow 3 |
| Agent-to-workflow delegation | Workflow 4 |
| Extension hooks / multi-agent fan-out | Discussed at the wrap-up |

- **n8n vs SAP Build Process Automation:** SBPA stays the tool for structured, human-centric processes, forms, decision tables, RPA and the task inbox. n8n is positioned for cross-system integration and for mixing AI agents with deterministic logic.
- **Our lab:** a *mock* S/4HANA API on the laptop speaks OData V2 like the real `API_SUPPLIERINVOICE_PROCESS_SRV` and related APIs, with 20 fake invoices. AI calls go to the real SAP AI Core through a small local proxy.

Quick tour of the n8n editor: *Overview* (list of workflows), the canvas, the node panel (+), the **Execute** button, the **Logs/Executions** views, and **Credentials**.

---

## 0:15 Workflow 01: Blocked invoice report (25 min)

**Business goal:** every weekday at 07:00, AP gets a list of blocked invoices as a CSV file plus a summary email.

**Concepts:** triggers, HTTP Request, credentials, items, Split Out, expressions, Edit Fields, Sort, Summarize, files.

Demo, node by node (open each node and click *Execute step* to show input and output side by side):

1. **Two triggers.** *Run manually* for testing, *Every weekday 07:00* for production. Point out that a schedule only fires after you **Publish** the workflow.
2. **Get blocked invoices (S/4).** An OData `GET` with `$filter=PaymentBlockingReason eq 'R'`. Show the *Credential* drop-down: the login lives in **Credentials**, encrypted, never in the node. Show the raw output: **one item** containing `d.results`, an array of 13 invoices. SAP people recognise the OData `d.results` envelope.
3. **Split into items.** Now there are **13 items**. Key message: *n8n passes a list of items from node to node, and most nodes run once per item.* This is the single most important concept of the day.
4. **Keep useful fields** (Edit Fields). Drag a field from the input panel into a value to create an **expression** `{{ $json.SupplierInvoice }}`. Show the two computed fields:
   - `DaysBlocked`: `{{ Math.floor($now.diff(DateTime.fromISO($json.PostingDate), 'days').days) }}`
   - `Priority`: `{{ $json.InvoiceGrossAmount > 10000 ? 'HIGH' : 'normal' }}`
5. **Sort by amount**, then the flow splits into two branches from the same output.
6. Top branch: **Build CSV** and **Save CSV to outbox**. Open the file from the `outbox` folder in Excel.
7. Bottom branch: **Totals** (Summarize: count and sum) and **Write the email**. The email loops over all sorted invoices with `$('Sort by amount').all()`: you can read the output of *any* earlier node by name. Open the HTML file from `outbox` in a browser.

**Exercises (5 to 10 min):**
- Change the `Priority` threshold to 20,000 and re-run.
- Add a column `Supplier name` (hint: a second HTTP Request to `API_BUSINESS_PARTNER/A_Supplier` and a **Merge** by `Supplier`). Stretch goal.
- Change the schedule to 06:30 and look at what *Publish* does.

---

## 0:40 Workflow 02: Invoice exception triage (25 min)

**Business goal:** for each blocked invoice find *why* it is blocked (the 3-way match between PO, goods receipt and invoice) and route it to the team that must act.

**Concepts:** per-item execution, referencing earlier nodes, Code node, Switch, Merge, error workflow.

1. **Get PO item** runs **13 times**, once per invoice, each time with that invoice's PO in the `$filter`. Open the node's output: there is a run per item. No loop node needed.
2. **Get goods receipts** gets the *PO response* as input, so `$json.PurchaseOrder` is no longer the invoice. It reaches back with `$('Split into items').item.json.PurchaseOrder`. `.item` follows the *paired item* back to the matching invoice. Explain this slowly; it is the second most important concept.
3. **3-way match** (Code node, *Run once for each item*). Walk through the JavaScript: price variance against a 5 % tolerance (like tolerance key PP in OMR6), received vs invoiced quantity, missing GR. Message: *use code when built-in nodes get clumsy, not by default*.
4. **Route by cause** (Switch): Price, Quantity, Missing GR, Multiple, and the fallback *No variance*. Show the counts on each output.
5. Each branch adds `Owner` and `NextAction` (Edit Fields with *include other fields*).
6. **Combine** (Merge, append) joins the five branches back into one list, then the CSV goes to the `outbox`.
7. **Error handling:** open *Workflow settings > Error workflow*: it points to **00 - Error handler**. When a *production* run fails, n8n starts that workflow, which writes an `ERROR-....html` report to the `outbox`. In real life: Teams message or a ServiceNow ticket. Manual test runs do **not** trigger it.

Expected result: 4 price, 3 quantity, 3 missing GR, 2 multiple, 1 no variance (invoice 5105600319, within tolerance: a candidate to release in workflow 3).

**Exercises:**
- Change the price tolerance to 8 % and see invoices move between branches.
- Make the HTTP Request fail on purpose (wrong password in the credential) and look at the error in *Executions*.

---

## 1:15 Workflow 03: Approve before release (20 min)

**Business goal:** a requester asks AP to release a blocked invoice; an approver approves or rejects with one click; on approval n8n releases the invoice in S/4.

**Concepts:** Form Trigger, IF, Wait, resume URL, POST to an API, publishing (test vs production URLs).

1. **Release request form** (Form Trigger). Click *Execute workflow*: the test form opens. Enter `5105600319`, any email and a reason.
2. **Get invoice (S/4)** reads by key: `A_SupplierInvoice(SupplierInvoice='...',FiscalYear='2026')`. The node is set to *continue on error*, so an unknown number does not crash the run.
3. **Blocked for payment?** (IF). Not blocked or unknown: a "nothing to release" email.
4. The approval email in `outbox` has **Approve** and **Reject** links built from `{{ $execution.resumeUrl }}`. The run then **waits**. Show that the execution is in *Waiting* status: nothing is running, it can wait for days (we capped it at 3).
5. Open the email file and click **Approve**. The browser shows `Workflow was started`, which is the resume confirmation. The run continues: **Release invoice (S/4)** sends a `POST .../Release?SupplierInvoice='...'&FiscalYear='2026'`, and the requester gets a confirmation email.
6. Check the result on the mock API: `PaymentBlockingReason` is now empty. Run workflow 2 again: the invoice is gone from the list.
7. **Publish** the workflow. The form now has a stable **production URL** that you could share with requesters. Explain test URL vs production URL.

**Exercises:**
- Request release of `5105600307` and reject it.
- Request the same invoice twice and approve both. The second release fails (it is no longer blocked), and because the workflow is published, the error handler writes a report.

> Mock data lives in memory. Restart `npm start` to get all invoices blocked again.

---

## 1:35 Workflow 04: AI agent explains a blocked invoice (20 min)

**Business goal:** an AP clerk asks in plain language why an invoice is blocked and gets an answer backed by S/4 data, plus a draft email to the supplier.

**Concepts:** Chat Trigger, AI Agent, chat model, memory, tools, `$fromAI()`, system message.

1. Check that `npm run llm` is running (second terminal).
2. Open the **AP assistant** node and read the **system message** together: role, rules ("never invent data"), the 5 % tolerance, the answer format. This is the agent's job description.
3. **SAP AI Core model:** an *OpenAI Chat Model* node whose credential points to the local LiteLLM proxy instead of OpenAI. The model is `gpt-5.2` from SAP AI Core. Explain the architecture diagram from the README in one sentence: n8n speaks OpenAI, LiteLLM translates to SAP AI Core (OAuth, resource group, orchestration).
4. **Tools:** four HTTP Request tools against the mock S/4. Each has a *description* (when to use it) and uses `$fromAI('invoice', ...)` so the model fills in the parameter.
5. Click **Open chat** and ask: *Why is invoice 5105600302 blocked?* Open the **Logs** panel: the agent called *Get supplier invoice*, then *Get PO item* and *Get goods receipts*, then answered with the numbers.
6. Follow-up: *Draft a short email to the supplier.* Memory remembers the invoice, and the agent calls *Get supplier* to find the email address.
7. Compare with workflow 2: same check, but rules vs reasoning. Rules are predictable and cheap; the agent is flexible and talks. SAP's message: combine both, deterministic steps where you can and agents where judgement or language is needed.

**Exercises:**
- Ask about `5105600305` (missing GR) and `5105600308` (two issues).
- Change the model to `gpt-5-mini` (faster), `claude-sonnet` or `gemini-2.5-flash` in the model node and compare answers.
- Remove a tool and see how the answer changes. Tighten the system message.
- Publish the workflow: the Chat node shows a hosted chat URL you can open in a new tab.

---

## 1:55 Wrap-up (5 min)

- **Recap:** items, expressions, credentials, branching, code, waiting for people, agents with tools.
- **Patterns not built today:**
  - *Extension hooks:* a small workflow that runs before or after an agent, for example checking the sentiment of a supplier email and escalating.
  - *Multi-agent fan-out:* a scheduled workflow sends work to several agents in parallel (for example contract review) and merges the results.
- **In Joule Studio** the same ideas apply, with SAP-built nodes for S/4HANA instead of our HTTP Requests, SAP Task Center instead of our approval links, and SAP-managed hosting, identity and governance.
- **Keep learning:** SAP Developer Center tutorials on n8n in Joule Studio (including the invoice exception agent), the n8n docs at docs.n8n.io, and the `aicore-handson` notebook in this repo for calling AI Core from Python.

---

## Trainer checklist

- [ ] Participants ran `npm ci`, `npm run setup` and `npm run llm:install` before the session.
- [ ] `key.json` (AI Core service key) handed out securely, rotated after the session.
- [ ] `npm start` and `npm run llm` running; http://localhost:4004 and http://localhost:5678 open.
- [ ] `outbox` folder open in Explorer on the projector.
- [ ] Fallback if AI Core is down: show workflow 4's last successful execution under *Executions*.
