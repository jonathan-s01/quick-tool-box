# Agent guide

Read this first. Keep it short and current; update it when something here stops being true.

Quick Tool Box: simple, accessible web pages for command-line programs, plus a shared
shopping list, running on a Mac or home server. It is for screen reader users and the owner, Jonathan.
Plain Node.js 20+, no npm dependencies, some Python helpers. AGPL-3.0-or-later.

## Layout
- `server.js` entry point; `lib/` one module per concern; `tools/` one file per tool.
- `public/` browser files (`shopping-core.js` is shared with the server); `helpers/` Python.
- `tests/` JavaScript and Python tests, run by the check script.
- `scripts/` check script; `models.sh` + `scripts/models.mjs` fetch models; `docs.sh` + `scripts/sync-docs.mjs` sync docs; `searxng/` search config; `mac/` Mac network setup.
- `bus-times/`: optional separate app, see its AGENTS.md.
- `crossing-guide/`: not tracked here. It is developed in its own project; the copy lets it run and show up here. Do not change it from this project.
- `docker-compose.yml`, `setup.sh`: home server install.

## Commands
- Run: `npm start` (http://localhost:3210)
- Check after any code change: `npm run check` (does not cover `bus-times/`)
- Home server: `./setup.sh`, or `docker compose up -d --build`

## Project rules
- Pages are screen-reader first: real headings, labels and fieldsets, and results you can move through by heading.
- A job announces "Started" once, then "Finished", "Failed" or "Cancelled" once. The progress bar is not announced.
- Everything runs locally. Never send user files or text to outside services.
- No new npm dependencies without a strong reason.
- `.env` holds network details: never commit or print it.
- When a tool is added or changed, update the README tool list and "Setup needed" text.
- The Redactor must delete text, not just cover it.

## Docs
- Full spec: README.md (the user manual and source of truth for behaviour)
- Decisions: docs/decisions.md
- Current work: docs/handoff.md
- Plans: docs/plans/

## Working rules
- Before any medium or large change, write a plan to docs/plans/<short-name>.md and wait for approval.
- When a design decision is settled, add a dated entry to docs/decisions.md with the reason.
- At the end of a session, or when asked for a handoff, overwrite docs/handoff.md with: current goal, what is done, what is in progress, next steps, open questions, and files touched.
- After a change, run the relevant tests or build, and report the result before saying it is done.
- Never invent facts about this project. If something is unknown, ask.
- Never put account, credential, token, or personal-workflow rules in this file or any project file.
