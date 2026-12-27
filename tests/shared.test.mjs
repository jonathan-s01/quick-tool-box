// Shared code: saving files, the shopping list, word corrections, profiles and AI requests.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises';

const dir = await mkdtemp(path.join(os.tmpdir(), 'qtb-test-'));
process.env.DATA_DIR = path.join(dir, 'data');
let reply = null; // what the made-up AI server does with a request
const requests = [];
const ai = http.createServer(async (req, res) => {
  let body = '';
  for await (const c of req) body += c;
  if (req.url === '/api/version') return res.end('{"version":"test"}');
  if (req.url === '/api/tags') return res.end('{"models":[{"name":"m","size":1}]}');
  if (req.url === '/api/show') return res.end('{"capabilities":["completion"]}');
  requests.push(JSON.parse(body));
  reply(res);
});
await new Promise((r) => { ai.listen(0, '127.0.0.1', r); });
for (const k of ['LLM_MAC_URLS', 'LLM_SERVER_URL', 'OLLAMA_MAC_HOST']) delete process.env[k];
process.env.OLLAMA_HOST = `127.0.0.1:${ai.address().port}`;
test.after(async () => { ai.closeAllConnections(); ai.close(); await rm(dir, { recursive: true, force: true }); });

const { applyChanges } = await import('../lib/text-diff.js');
const { applyOp, emptyState, compute } = await import('../public/shopping-core.js');
const { run } = await import('../lib/system.js');
const { chatJson, contextFor, aiJob } = await import('../lib/ollama.js');
const vault = await import('../lib/vault.js');
const { originAllowed } = await import('../lib/access.js');

test('corrections to words side by side are all applied', () => {
  const change = (before, after, at) => ({ before, after, at });
  assert.equal(applyChanges('tbe c1ock rang', [change('tbe', 'the', 0), change('c1ock', 'clock', 1)]), 'the clock rang');
  assert.equal(applyChanges('a b c', [change('a', '', 0), change('c', 'd', 2)]), 'b d');
  assert.equal(applyChanges('a b', [change('', 'x', 1), change('', 'y', 2)]), 'a x b y');
  assert.equal(applyChanges('a b c', []), 'a b c');
});

test('a one-off shopping item can be removed', () => {
  // The page gives every change its own id, as public/shopping.js does.
  let st = applyOp(emptyState(), { type: 'addExtra', item: 'candles', store: '', id: 'one' });
  st = applyOp(st, { type: 'removeExtra', extra: st.extras[0].id, id: 'two' });
  assert.deepEqual(st.extras, []);
});

test('items kept after shopping have the same id on the phone and the server', () => {
  const st = applyOp(emptyState(), { type: 'addExtra', item: 'candles', store: '', id: 'one' });
  const done = { type: 'done', id: 'two' };
  assert.equal(applyOp(st, done).extras[0].id, 'kept-two-0');
  assert.equal(compute(applyOp(st, done)).total, 1);
});

test('the shopping page and the shopping rules use the same name for the item to remove', async () => {
  assert.match(await readFile(new URL('../public/shopping.js', import.meta.url), 'utf8'), /type: 'removeExtra', extra: e\.id/);
});

test('JSON files: missing is empty, damaged is kept, unreadable is an error', async () => {
  const { readJsonFile, writeJsonFile, oneAtATime } = await import('../lib/json-file.js');
  const f = path.join(dir, 'x.json');
  assert.deepEqual(await readJsonFile(f, []), []);
  await writeFile(f, '[1, 2');
  const warn = console.warn;
  console.warn = () => {};
  assert.deepEqual(await readJsonFile(f, []), []);
  console.warn = warn;
  const kept = (await readdir(dir)).find((n) => n.startsWith('x.json.damaged-'));
  assert.equal(await readFile(path.join(dir, kept), 'utf8'), '[1, 2');
  await mkdir(path.join(dir, 'folder.json'));
  await assert.rejects(readJsonFile(path.join(dir, 'folder.json'), []));
  // Many changes at once: none are lost.
  const inTurn = oneAtATime();
  await writeJsonFile(f, []);
  await Promise.all(Array.from({ length: 20 }, (_, i) => inTurn(async () => writeJsonFile(f, [...await readJsonFile(f, []), i]))));
  assert.equal((await readJsonFile(f, [])).length, 20);
});

test('accented letters split between two pieces of program output are kept whole', async () => {
  const script = 'const b = Buffer.from("é"); process.stdout.write(b.subarray(0, 1)); setTimeout(() => process.stdout.write(b.subarray(1)), 100);';
  assert.equal((await run(process.execPath, ['-e', script])).stdout, 'é');
});

test('many wrong passwords at once still lead to a wait', { timeout: 60000 }, async () => {
  const { id } = await vault.createProfile('Test Person', 'made-up test words');
  const tries = await Promise.allSettled(Array.from({ length: 8 }, () => vault.unlockProfile(id, 'wrong guess here')));
  const waits = tries.filter((t) => /Too many wrong tries/.test(t.reason?.message));
  assert.equal(waits.length, 3);
});

test('a saved profile item that cannot be read is not treated as empty', async () => {
  const { vault: v, id } = await vault.createProfile('Second Person', 'made-up test words');
  assert.equal(await v.get('nothing-here'), null);
  await mkdir(path.join(process.env.DATA_DIR, 'profiles', id, 'odd.enc'));
  await assert.rejects(v.get('odd'));
});

test('posts from other websites are refused', () => {
  const req = (host, site) => ({ headers: { host, 'sec-fetch-site': site } });
  assert.equal(originAllowed('http://localhost:3210', req('localhost:3210', 'same-origin')), true);
  assert.equal(originAllowed('http://localhost:3210', req('localhost:3210', 'cross-site')), false);
  assert.equal(originAllowed('https://tools.mine.ts.net', req('tools.mine.ts.net')), true);
  assert.equal(originAllowed('https://page.stranger.ts.net', req('tools.mine.ts.net')), false);
  assert.equal(originAllowed('https://example.com', req('localhost:3210')), false);
});

test('empty table heading cells are ordinary cells, so they are not read as headings', async () => {
  const { renderDocling } = await import('../lib/docling-render.js');
  const cell = (row, col, text, head) => ({ start_row_offset_idx: row, end_row_offset_idx: row + 1, start_col_offset_idx: col, end_col_offset_idx: col + 1, text, column_header: head });
  const doc = {
    name: 'x', body: { self_ref: '#/body', children: [{ $ref: '#/tables/0' }] }, texts: [], groups: [], pictures: [], pages: { 1: { page_no: 1, size: { width: 600, height: 800 } } },
    tables: [{ self_ref: '#/tables/0', label: 'table', children: [], captions: [], footnotes: [], references: [], prov: [{ page_no: 1, bbox: { l: 0, t: 0, r: 1, b: 1 } }],
      data: { num_rows: 2, num_cols: 2, table_cells: [cell(0, 0, '', true), cell(0, 1, 'Price', true), cell(1, 0, 'Soup', false), cell(1, 1, '$5', false)] } }],
  };
  const { html } = renderDocling(doc, {});
  assert.match(html, /<tr><td><\/td><th scope="col">Price<\/th><\/tr>/);
});

test('long AI requests ask for more room', () => {
  assert.equal(contextFor(3000, false), 8192);
  assert.equal(contextFor(24000, false), 16384);
  assert.equal(contextFor(90000, true), 32768);
});

const ask = (extra = {}) => chatJson({ model: 'm', system: 's', prompt: 'p', schema: {}, ...extra });
const answer = (res, text = '{"ok":true}') => res.end(`${JSON.stringify({ message: { content: text } })}\n`);

test('an error sent in the middle of an AI answer is reported', async () => {
  reply = (res) => res.end('{"message":{"content":"{"}}\n{"error":"out of memory"}\n');
  await assert.rejects(ask(), /out of memory/);
  reply = (res) => answer(res);
  assert.deepEqual(await ask(), { ok: true });
});

test('cancelling while waiting for the AI is immediate, and others still wait their turn', async () => {
  let finishFirst;
  reply = (res) => { finishFirst = () => answer(res); };
  requests.length = 0;
  const first = ask();
  while (!finishFirst) await new Promise((r) => { setTimeout(r, 10); });
  const stop = new AbortController();
  const second = ask({ signal: stop.signal });
  const third = ask();
  stop.abort();
  await assert.rejects(second, (err) => err.cancelled);
  await new Promise((r) => { setTimeout(r, 100); });
  assert.equal(requests.length, 1); // the third has not started
  const done = finishFirst;
  reply = (res) => answer(res);
  done();
  assert.deepEqual(await first, { ok: true });
  assert.deepEqual(await third, { ok: true });
});

test('AI progress does not pile up when two requests belong to one job', async () => {
  const job = { progress: { value: 1, max: 2, text: '1 of 2 checked' } };
  let release;
  reply = (res) => { release = () => answer(res); };
  await aiJob.run({ job }, async () => {
    const both = [ask(), ask()];
    while (!release) await new Promise((r) => { setTimeout(r, 10); });
    assert.equal(job.progress.text, '1 of 2 checked. Waiting for the AI model: another job is using it');
    const done = release;
    reply = (res) => answer(res);
    done();
    await Promise.all(both);
  });
  assert.deepEqual(job.progress, { value: 1, max: 2, text: '1 of 2 checked' });
});
