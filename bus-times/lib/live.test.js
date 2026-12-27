// Times, live estimates, the schedule and the server, all with a small made-up schedule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadGtfs, searchStops, routeStops } from './gtfs.js';
import { arrivals } from './arrivals.js';
import { decodeTripUpdates } from './rt.js';
import { localToUtc, serviceBase, parts } from './time.js';

/** A zip with uncompressed files. */
function zip(files) {
  const local = [], central = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), d = Buffer.from(text);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(d.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    local.push(l, n, d); central.push(c, n);
    at += 30 + n.length + d.length;
  }
  const dir = Buffer.concat(central);
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 8); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...local, dir, e]);
}

// Two trips go First, Main, Last. One less common trip goes First, Side, Last.
const SCHEDULE = zip({
  'agency.txt': 'agency_id,agency_name\n1,Edmonton Transit Service\n4,Strathcona County Transit\n',
  'routes.txt': 'route_id,agency_id,route_short_name,route_long_name,route_type\nr7,1,7,Seven,3\nr440,4,440,County,3\n',
  'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nall,1,1,1,1,1,1,1,20200101,20991231\n',
  'trips.txt': 'route_id,service_id,trip_id,trip_headsign,direction_id,shape_id\nr7,all,t1,Downtown,0\nr7,all,t2,Downtown,0\nr7,all,t3,Downtown,0\nr7,all,t5,East,1,west\nr440,all,t4,Sherwood Park,0\n',
  'stops.txt': 'stop_id,stop_code,stop_name,stop_lat,stop_lon\n1,100,First Street,53.50,-113.50\n2,200,Main Street,53.51,-113.50\n3,300,Last Street,53.52,-113.50\n4,400,Side Street,53.51,-113.51\nS500,500,Park Road,53.52,-113.30\n500,500,Jasper Avenue,53.54,-113.50\n501,501,Jasper Avenue,53.54,-113.51\nS777,777,Oak Road,53.53,-113.30\n',
  // Trip t5 has a path: it goes past stop 500 heading west. The other trips have none.
  'shapes.txt': 'shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\nwest,53.54,-113.51,2\nwest,53.54,-113.49,1\n',
  'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n'
    + 't1,12:00:00,12:00:00,1,1\nt1,12:10:00,12:10:00,2,2\nt1,12:20:00,12:20:00,3,3\n'
    + 't2,13:00:00,13:00:00,1,1\nt2,13:10:00,13:10:00,2,2\nt2,13:20:00,13:20:00,3,3\n'
    + 't3,14:00:00,14:00:00,1,1\nt3,14:10:00,14:10:00,4,2\nt3,14:20:00,14:20:00,3,3\n'
    + 't4,15:00:00,15:00:00,S500,1\nt4,15:10:00,15:10:00,S777,2\n'
    + 't5,15:00:00,15:00:00,500,1\nt5,15:10:00,15:10:00,501,2\n',
});
const g = await loadGtfs(SCHEDULE);
const at = (code) => g.codeIndex.get(code);
const noon = localToUtc(2026, 6, 10, 12);
const live = (trip) => ({ trips: new Map([['t1', { id: 't1', date: '', canceled: false, stus: [], ...trip }]]) });
const upd = (u) => ({ seq: null, stopId: '', arr: null, dep: null, skipped: false, noData: false, ...u });

test('Edmonton times are right in winter, in summer and on the days the clocks change', () => {
  assert.equal(new Date(localToUtc(2026, 1, 15, 8)).toISOString(), '2026-01-15T15:00:00.000Z');
  assert.equal(new Date(localToUtc(2026, 6, 15, 8)).toISOString(), '2026-06-15T14:00:00.000Z');
  // 8:00 in the timetable is still 8:00 on the clock on the day the clocks go forward.
  const p = parts(serviceBase({ y: 2026, m: 3, d: 8 }) + 8 * 3600e3);
  assert.deepEqual([p.d, p.h, p.mi], [8, 8, 0]);
});

test('a stop that only a less common trip uses is found and has its route', () => {
  assert.deepEqual(searchStops(g, 'side').map((s) => [s.code, s.routes]), [['400', ['7']]]);
  const [seg] = routeStops(g, '7', '400');
  assert.deepEqual([...seg.before, seg.stop, ...seg.after].map((s) => s.code), ['100', '400', '300']);
  assert.deepEqual(routeStops(g, '7', '200')[0].after.map((s) => s.code), ['300']);
});

test('a stop number that another town also uses opens the Edmonton stop, and both can be found', () => {
  assert.equal(g.stops[at('500')].name, 'Jasper Avenue');
  assert.equal(g.stops[at('S500')].name, 'Park Road');
  assert.deepEqual(searchStops(g, '500').map((s) => s.code), ['500', 'S500']);
  assert.match(searchStops(g, '500')[1].label, /^Park Road.*, Strathcona County$/);
  assert.deepEqual(searchStops(g, 's500').map((s) => s.code), ['S500']);
  assert.deepEqual(searchStops(g, '777').map((s) => s.code), ['777']); // not shared, so the plain number is enough
});

test('directions come from the path, and are a guess without one', () => {
  assert.equal(g.stops[at('500')].dir, 'WB');
  assert.equal(g.stops[at('200')].dir, 'NB*');
});

test('lateness carries forward to later stops, and each bus keeps its key', () => {
  const rt = live({ stus: [upd({ seq: 1, dep: { delay: 300, time: null } })] });
  const [a] = arrivals(g, rt, at('200'), noon, true);
  const [b] = arrivals(g, null, at('200'), noon, true);
  assert.equal(a.scheduled, noon + 10 * 60e3);
  assert.equal(a.estimated, noon + 15 * 60e3);
  assert.equal(b.estimated, null);
  assert.equal(a.key, b.key);
});

test('lateness today is not used for the same bus tomorrow', () => {
  const rt = live({ stus: [upd({ seq: 1, dep: { delay: 300, time: null } })] });
  const list = arrivals(g, rt, at('200'), noon, true).filter((a) => a.key.startsWith('t1-'));
  assert.ok(list.length > 1);
  assert.deepEqual(list.slice(1).map((a) => a.estimated), list.slice(1).map(() => null));
});

test('cancelled buses and skipped stops are shown', () => {
  assert.equal(arrivals(g, live({ canceled: true }), at('200'), noon, true)[0].status, 'cancelled');
  assert.equal(arrivals(g, live({ stus: [upd({ stopId: '2', skipped: true })] }), at('200'), noon, true)[0].status, 'skipped');
});

test('buses that end at a stop are not listed there', () => {
  assert.deepEqual(arrivals(g, null, at('300'), noon, true), []);
});

test('the live feed is read, including early buses (negative numbers)', () => {
  const msg = (field, body) => Buffer.concat([Buffer.from([field * 8 + 2, body.length]), body]);
  const early = Buffer.from([8, 0xc4, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01]); // delay -60
  const stop = Buffer.concat([Buffer.from([8, 3]), msg(3, early), msg(4, Buffer.from('2'))]);
  const trip = Buffer.concat([msg(1, Buffer.from('t1')), msg(3, Buffer.from('20260610'))]);
  const feed = Buffer.concat([msg(1, Buffer.from([24, 100])), msg(2, msg(3, Buffer.concat([msg(1, trip), msg(2, stop)])))]);
  const { trips, feedTime } = decodeTripUpdates(feed);
  assert.equal(feedTime, 100);
  assert.equal(trips.get('t1').date, '20260610');
  assert.deepEqual(trips.get('t1').stus.map((u) => [u.seq, u.stopId, u.dep.delay]), [[3, '2', -60]]);
});

test('the server: saved stops are safe, and bad requests get a clear answer', { timeout: 30000 }, async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'bus-test-'));
  const port = 30000 + Math.floor(Math.random() * 20000);
  const base = `http://127.0.0.1:${port}`;
  await mkdir(path.join(dir, 'data'));
  await writeFile(path.join(dir, 'data', 'gtfs.zip'), SCHEDULE);
  await writeFile(path.join(dir, 'data', 'saved.json'), '[{"code":"100"'); // damaged
  const env = { ...process.env, PORT: port, HOST: '127.0.0.1', DATA_DIR: path.join(dir, 'data'), ALLOWED_NETWORKS: '127.0.0.0/8', GTFS_URL: 'http://127.0.0.1:9/', TRIP_UPDATES_URL: 'http://127.0.0.1:9/', GEOCODE_URL: 'http://127.0.0.1:9/' };
  const script = new URL('../server.js', import.meta.url).pathname;
  const server = spawn(process.execPath, [script], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    for (let i = 0; i < 100; i++) {
      try { await fetch(`${base}/healthz`); break; } catch { await new Promise((r) => { setTimeout(r, 100); }); }
    }
    const post = (body, type = 'application/json') => fetch(`${base}/api/saved`, { method: 'POST', headers: { 'content-type': type }, body });
    assert.deepEqual(await (await fetch(`${base}/api/saved`)).json(), []);
    assert.ok((await readdir(path.join(dir, 'data'))).some((n) => n.startsWith('saved.json.damaged-')));
    assert.equal((await post('{"action":"add","code":"100"}', 'text/plain')).status, 415);
    assert.equal((await post('{')).status, 400);
    assert.equal((await post('{"action":"add"}')).status, 400);
    await Promise.all(['100', '200', '300', '400'].map((code) => post(JSON.stringify({ action: 'add', code }))));
    assert.equal(JSON.parse(await readFile(path.join(dir, 'data', 'saved.json'), 'utf8')).length, 4);
    assert.equal((await fetch(`${base}/api/stop/%E0`)).status, 400);
    assert.equal((await fetch(`${base}/api/near?lat=&lon=`)).status, 400);
    assert.deepEqual(await (await fetch(`${base}/api/geocode?q=%20`)).json(), []);
    const stop = await (await fetch(`${base}/api/stop/200`)).json();
    assert.equal(stop.stop.saved, true);
    assert.ok(stop.arrivals.length && stop.liveError && !stop.liveOld);
    const second = spawn(process.execPath, [script], { env, stdio: ['ignore', 'ignore', 'pipe'] });
    let said = '';
    second.stderr.on('data', (d) => { said += d; });
    assert.equal((await once(second, 'close'))[0], 1);
    assert.match(said, /already in use/);
  } finally {
    server.kill('SIGTERM');
    const [code] = await once(server, 'exit');
    await rm(dir, { recursive: true, force: true });
    assert.equal(code, 0);
  }
});
