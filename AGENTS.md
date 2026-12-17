# Agent guide

Read this first if you are an AI coding session (or a new human) working in this repository. Keep it short and current; update it when something here stops being true.

## What this is

Quick Tool Box: simple, accessible web pages for command-line programs (pandoc, ExifTool, ImageMagick, OCR, whisper, yt-dlp, a redactor, a menu reader and more), running on the owner's Mac or home server. One page per program: choose a file, set options, start, download results. AGPL-3.0-or-later. Plain Node.js (20+) with no npm dependencies.

## Who it is for

Screen reader users, and the owner, Jonathan. Pages are screen-reader first: real headings, labels and fieldsets, one announcement when a job starts and one when it ends, results as pages you can move through by heading.

## Layout

- `server.js`: entry point. `lib/`: one module per concern (`jobs.js`, `forms.js`, `pages.js`, `html.js`, `access.js`, `ollama.js`, `vault.js`, ...). `tools/`: per-tool definitions. `helpers/`: Python helpers. `public/`: static assets.
- `bus-times/` and `crossing-guide/` are optional bundled apps run from `docker-compose.yml` by profile. `searxng/` is search config. `mac/` has Mac network setup.
- `setup.sh` writes `.env` from `.env.example` for this machine; `models.sh` and `scripts/models.mjs` fetch models; `docs.sh` and `scripts/sync-docs.mjs` sync docs.
- `README.md` is the user manual and the source of truth for behaviour.

## Commands

- `npm start`: run at http://localhost:3210.
- `npm run check`: parses every JS and Python file, starts the server on a spare port and requests every page. Run it after any code change.

## Rules

- Keep the job announcement pattern: "Started" once, "Finished", "Failed" or "Cancelled" once, nothing else. Progress bar is not announced.
- Everything runs locally. Never add calls to outside services for user files or text.
- Do not add npm dependencies without a strong reason; the no-install setup is a feature.
- `.env` holds the owner's network details and is never committed or printed.
- When a tool is added or changed, update the README tool list and its "Setup needed" text.
- Redactor must delete text, not just cover it. Do not weaken that.
