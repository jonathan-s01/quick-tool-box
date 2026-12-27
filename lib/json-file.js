// Saving small JSON files safely. bus-times/lib/json-file.js is a copy, because Bus times is built on its own.
// - A file that cannot be read is never treated as empty, because the next save would then wipe it.
// - A damaged file is set aside with a new name, so it can still be repaired.
// - Files are written under another name first, so a crash cannot leave half a file.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';

/** Reads a JSON file. Gives fallback only if it does not exist, or was damaged (the damaged file is kept). */
export async function readJsonFile(file, fallback, valid = () => true) {
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
  try {
    const value = JSON.parse(text);
    if (valid(value)) return value;
  } catch { /* damaged */ }
  const aside = `${file}.damaged-${Date.now()}`;
  await rename(file, aside);
  console.warn(`${file} was damaged. It was kept as ${aside}, and a new one was started.`);
  return fallback;
}

export async function writeJsonFile(file, value) {
  const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 2));
  await rename(tmp, file);
}

/** Makes a function that runs tasks one at a time, so two changes at once cannot undo each other. */
export function oneAtATime() {
  let last = Promise.resolve();
  return (task) => {
    const mine = last.then(task);
    last = mine.catch(() => {});
    return mine;
  };
}
