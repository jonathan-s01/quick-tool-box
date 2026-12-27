// Works out which way buses go at a stop: EB, WB, NB or SB.
// Stop names cannot be used for this. ETS writes "90 Street & Jasper Avenue" whichever of the two roads the stop is on.
// Instead, this follows the path buses drive past the stop (shapes.txt), and the city's own direction where there is one.
const M = 111320; // metres in a degree of latitude

/** Points in degrees, as a path in metres: [x, y, distance from the start]. */
export function makePath(points) {
  const k = Math.cos(points[0].lat * Math.PI / 180) * M;
  const path = [];
  for (const p of points) {
    const x = p.lon * k, y = p.lat * M;
    const last = path[path.length - 1];
    const step = last ? Math.hypot(x - last[0], y - last[1]) : 0;
    if (last && step < 0.01) continue;
    path.push([x, y, last ? last[2] + step : 0]);
  }
  return { k, path };
}

function pointAt(path, d) {
  let lo = 0, hi = path.length - 1;
  d = Math.max(0, Math.min(path[hi][2], d));
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (path[m][2] <= d) lo = m; else hi = m; }
  const [x, y, a] = path[lo], [x2, y2, b] = path[hi];
  const f = (d - a) / (b - a);
  return [x + f * (x2 - x), y + f * (y2 - y)];
}

const NEAR = 60; // metres from the path a stop can be
const AROUND = 15; // metres of path before and after the stop to look at

/**
 * The way the bus is going at each stop of a trip, as [east, north] with length 1, or null.
 * A path can pass the same place twice (out and back, or a loop), so the stops are placed along it in order.
 */
export function headings({ k, path }, stops) {
  if (path.length < 2) return stops.map(() => null);
  let before = [{ d: 0, cost: 0, from: null }];
  for (const s of stops) {
    const X = s.lon * k, Y = s.lat * M;
    const places = []; // where the path comes near the stop, one for each time it passes
    for (let i = 0; i < path.length - 1; i++) {
      const [x, y, d] = path[i], [x2, y2, d2] = path[i + 1];
      const len = d2 - d;
      const f = Math.max(0, Math.min(1, ((X - x) * (x2 - x) + (Y - y) * (y2 - y)) / (len * len)));
      const off = Math.hypot(x + f * (x2 - x) - X, y + f * (y2 - y) - Y);
      if (off > NEAR) continue;
      const here = { d: d + f * len, off };
      const last = places[places.length - 1];
      if (!last || here.d - last.d >= 40) places.push(here);
      else if (off < last.off) places[places.length - 1] = here;
    }
    // A stop that is not on the path keeps the place of the one before it, and gets no heading.
    if (!places.length) { before = before.map((b) => ({ d: b.d, cost: b.cost, from: b, off: null })); continue; }
    before = places.map((p) => {
      let from = null;
      for (const b of before) if (b.d <= p.d + 5 && (!from || b.cost < from.cost)) from = b;
      const backwards = from ? 0 : 1e6;
      from ??= before.reduce((a, b) => (b.cost < a.cost ? b : a));
      return { ...p, from, cost: from.cost + backwards + p.off * p.off };
    });
  }
  const out = [];
  let at = before.reduce((a, b) => (b.cost < a.cost ? b : a));
  for (let i = stops.length - 1; i >= 0; i--, at = at.from) {
    if (at.off === null) { out[i] = null; continue; }
    const a = pointAt(path, at.d - AROUND), b = pointAt(path, at.d + AROUND);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    out[i] = len < 2 ? null : [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  }
  return out;
}

const WAY = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] };
const nearest = ([x, y]) => (Math.abs(x) > Math.abs(y) ? (x > 0 ? 'E' : 'W') : (y > 0 ? 'N' : 'S'));

/**
 * Direction label such as "WB". A star means it is a best guess.
 * way: the average way buses go at the stop, [east, north]. It is short when buses go different ways.
 * city: the city's own direction (N, S, E or W), if there is one. It is from 2020, so it only counts if buses still go that way.
 * sure: false when way comes only from where the stops are, not from the path buses drive.
 */
export function direction(name, way, city, sure = true) {
  const size = way ? Math.hypot(way[0], way[1]) : 0;
  if (size < 0.5) return ''; // buses go both ways here
  const [x, y] = [way[0] / size, way[1] / size];
  if (city) {
    const agrees = x * WAY[city][0] + y * WAY[city][1];
    // Diagonal roads: Jasper Avenue is eastbound even where it runs mostly north. Avenues are EB or WB, and Streets NB or SB.
    const fitsName = (city === 'E' || city === 'W' ? /\bAvenue\b/i : /\bStreet\b/i).test(name);
    if (agrees > (fitsName ? 0.15 : 0.35)) return `${city}B`;
  }
  const clear = sure && size > 0.9 && Math.max(Math.abs(x), Math.abs(y)) >= 0.9;
  return `${nearest([x, y])}B${clear ? '' : '*'}`;
}
