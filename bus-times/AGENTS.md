# Bus times

- Test: `npm run check` from the repository root, or only this app: `node --test bus-times/lib/*.test.js`.
- `lib/json-file.js` is a copy of the one in Quick Tool Box, because this app is built on its own. Change both.
- Stops are known by `code`. It is unique, but the number on the sign may not be: see `numberIndex` in `lib/gtfs.js`.
- Edmonton (ETS) only. Schedule times are in `America/Edmonton`.
- Manual: README.md in this folder.
