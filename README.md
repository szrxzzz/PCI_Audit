# PCI Payment Page Discovery & Audit Agent

An intelligent autonomous agent that crawls web applications to detect payment pages and credit card data entry points, designed for security auditors.

## 🚀 Features
- **Intelligent Crawling**: Handles SPAs and JS rendering using Playwright.
- **Dual Detection**: Combines heuristic pattern matching with LLM (Gemini 1.5 Flash) reasoning.
- **Domain Hop Logic**: Strict Depth 2 traversal (Root -> External -> Sub-External).
- **Human-in-the-Loop (HITL)**: Automatically detects and pauses for CAPTCHAs and Authentication.
- **MCP State Engine**: Centralized state management with phase gates.
- **Safety First**: Uses auditor test data, throttled actions, and never completes transactions.
- **Premium Reporting**: Generates a professional HTML report with screenshots and navigation trails.

## 🛠️ Architecture
1. **Automation Engine**: Playwright wrapper for navigation and interaction.
2. **Intelligence Layer**: Heuristic rules + LLM integration for identifying payment vectors.
3. **Orchestrator**: Manages the 6-phase audit lifecycle.
4. **State Manager**: Tracks URL queues, findings, and errors with persistence.

## 📋 Prerequisites
- Node.js (v16+)
- Playwright Chromium (`npx playwright install chromium`)
- Gemini API Key (Optional but recommended for LLM analysis)

## 📦 Installation
```bash
npm install
npx playwright install chromium
```

## 🚦 Usage
1. Configure your API key in `.env`:
   ```text
   GEMINI_API_KEY=your_key
   ```
2. Start a scan:
   ```bash
   node index.js scan https://example.com
   ```

## 🏗️ Folder Structure
- `src/core/`: State management and Orchestration.
- `src/engine/`: Playwright automation.
- `src/intelligence/`: Detection logic.
- `src/reporters/`: HTML report generation.
- `screenshots/`: Audit trail images.
- `logs/`: (Internal) Audit logs.

## 🛡️ Safety & Compliance
- **Throttling**: 2-5 sec delay between actions.
- **Depth Limit**: Strictly enforced at 2 hops.
- **Interaction**: Auditor identity (Auditor Test / auditor@test.com) is used for all forms.
- **Transaction Skip**: Agent stops before any "Confirm Payment" action.

---
*Built for production-grade security auditing.*
