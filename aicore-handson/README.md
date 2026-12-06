# SAP Generative AI Hub — Hands-On Notebook

Learn how to call Large Language Models (LLMs) from Python using SAP AI Core and the SAP Generative AI Hub SDK.

---

## What You'll Need

| Item                                    | Where to get it                                          |
| --------------------------------------- | -------------------------------------------------------- |
| A computer (Windows or Mac)             | You're good!                                             |
| An SAP AI Core service key (`key.json`) | From your SAP BTP subaccount (ask your basis/admin team) |
| ~15 minutes for setup                   | One-time only                                            |

---

## Step 1: Install VS Code

VS Code is a free code editor from Microsoft where you'll run the notebook.

1. Go to [https://code.visualstudio.com/download](https://code.visualstudio.com/download)
2. Download the installer for your operating system (Windows or Mac)
3. Run the installer and follow the prompts (accept all defaults)
4. Open VS Code after installation

### Install the Python & Jupyter Extensions

1. In VS Code, click the **Extensions** icon on the left sidebar (looks like 4 squares)
2. Search for **Python** and click **Install** (by Microsoft)
3. Search for **Jupyter** and click **Install** (by Microsoft)

---

## Step 2: Install uv (Python Package Manager)

`uv` is a fast tool that installs Python and all required libraries for you automatically.

### On Mac

1. Open the **Terminal** app (press `Cmd + Space`, type "Terminal", press Enter)
2. Paste this command and press Enter:

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

3. Close and reopen Terminal for the change to take effect

### On Windows

1. Open **PowerShell** (press `Win + X`, then click "Windows PowerShell" or "Terminal")
2. Paste this command and press Enter:

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

3. Close and reopen PowerShell for the change to take effect

### Verify it worked

In your terminal (Mac) or PowerShell (Windows), type:

```
uv --version
```

You should see a version number like `uv 0.x.x`. If you see "command not found", try closing and reopening your terminal.

---

## Step 3: Set Up the Project

1. Create a folder on your computer where you want to keep these files (e.g., `SAP-AI-Workshop` on your Desktop)
2. Place these files in that folder:
   - `native-client.ipynb` (the notebook)
   - `pyproject.toml` (defines the required libraries)
   - `key.json` (your SAP AI Core service key — see Step 4)

3. Open a terminal/PowerShell and navigate to your folder:

**Mac:**

```bash
cd ~/Desktop/SAP-AI-Workshop
```

**Windows:**

```powershell
cd ~\Desktop\SAP-AI-Workshop
```

4. Run this command to install Python and all dependencies:

```
uv sync
```

This will:

- Download Python 3.12 (if you don't have it)
- Create an isolated environment (`.venv` folder)
- Install the SAP AI SDK and all required packages

It may take 1–2 minutes the first time.

---

## Step 4: Add Your SAP AI Core Service Key

You need a `key.json` file in your project folder. This authenticates you with SAP AI Core.

**How to get it:**

1. Log in to your SAP BTP Cockpit
2. Go to your subaccount → **Instances and Subscriptions**
3. Find your **SAP AI Core** instance
4. Click on it → **Service Keys** → Create or copy an existing key
5. Save it as `key.json` in your project folder

The file should look like this (with your actual values):

```json
{
  "clientid": "sb-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx!b12345|aicore!b540",
  "clientsecret": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "url": "https://your-subdomain.authentication.eu10.hana.ondemand.com",
  "serviceurls": {
    "AI_API_URL": "https://api.ai.prod.eu-central-1.aws.ml.hana.ondemand.com"
  }
}
```

> ⚠️ **Keep this file private!** Never share it or commit it to Git. It contains credentials.

---

## Step 5: Open and Run the Notebook

1. Open VS Code
2. Go to **File → Open Folder** and select your project folder
3. Click on `native-client.ipynb` to open it
4. VS Code will ask you to select a **kernel** (Python environment):
   - Click **Select Kernel** in the top-right of the notebook
   - Choose **Python Environments**
   - Select the one that shows `.venv` (it should say something like `.venv (Python 3.12.x)`)
5. Run cells one by one by clicking the **▶ Play** button next to each cell, or press `Shift + Enter`

> **Tip:** Run the cells from top to bottom in order. The first cell sets up authentication — all subsequent cells depend on it.

---

## Troubleshooting

| Problem                           | Solution                                                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `uv: command not found`           | Close and reopen your terminal. If still not working, restart your computer.                                        |
| `No module named 'gen_ai_hub'`    | Make sure you selected the `.venv` kernel (Step 5.4). If unsure, run `uv sync` again.                               |
| `key.json not found`              | Make sure `key.json` is in the same folder as the notebook.                                                         |
| `401 Unauthorized` or auth errors | Your service key may be expired. Generate a new one from SAP BTP Cockpit.                                           |
| `Deployment not found`            | The deployment ID in the notebook is an example. Run the "List deployments" cell first and use one of your own IDs. |
| Cells run but show no output      | Some cells take a few seconds — wait for the spinner to stop. Check your internet connection.                       |

---

## File Overview

| File                  | What it does                                                          |
| --------------------- | --------------------------------------------------------------------- |
| `native-client.ipynb` | The hands-on notebook you'll run                                      |
| `pyproject.toml`      | Tells `uv` which Python version and libraries to install              |
| `key.json`            | Your SAP AI Core credentials (you provide this)                       |
| `.venv/`              | Created automatically by `uv sync` — your isolated Python environment |

---

## FAQ

**Q: Do I need to install Python separately?**
A: No! `uv sync` handles this automatically.

**Q: Do I need an internet connection?**
A: Yes — both for the initial setup and for running the notebook (it calls SAP AI Core APIs).

**Q: Can I use this on a corporate laptop with restricted permissions?**
A: `uv` installs everything in your user folder — no admin rights needed. However, your network must allow HTTPS connections to SAP BTP endpoints. If you're behind a corporate proxy, ask your IT team for proxy settings.

**Q: What models are available?**
A: Run the "List deployments" cell in the notebook to see all models deployed in your SAP AI Core instance.
