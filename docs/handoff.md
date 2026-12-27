# Handoff

## Current goal
A full review of Quick Tool Box and Bus times (not Crossing Guide), fixing what it finds.

## Done
- Redactor, forms, profile, signatures and AI double checks (1.17), committed.
- Review fixes (1.18): see README.md, Changes. New tests in tests/shared.test.mjs and bus-times/lib/live.test.js. `npm run check` now covers Bus times.
- Tried in the browser with isolated copies: shopping list, bus search, stop page, saved stops. Also a two-step Redactor job and its download.
- Stop directions in Bus times come from the path buses drive and the city's list (1.19).

## In progress
- Nothing.

## Next steps
- Try the Redactor on the T1 return that showed the problem.
- Look at saved bus stops once: a number shared with another town now opens the Edmonton stop.

## Open questions
- Not tested: setup.sh on the home server, model downloads, Open WebUI document sync, menus from websites, Docling with a partly readable document, drawing a signature with VoiceOver on an iPhone, and the double checks from the home server to the Mac.

## Files touched
- server.js, setup.sh, docker-compose.yml, .dockerignore, lib/, tools/, public/, helpers/docling_convert.py, scripts/, tests/, bus-times/, README.md, AGENTS.md, docs/, package.json
