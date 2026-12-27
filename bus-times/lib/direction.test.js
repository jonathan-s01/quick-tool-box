import test from 'node:test';
import assert from 'node:assert/strict';
import { makePath, headings, direction } from './direction.js';
import { cityDirections } from './city-directions.js';

const p = (lat, lon) => ({ lat, lon });
const go = (path, stops) => headings(makePath(path), stops).map((w) => w && w.map(Math.round).join(','));

test('a stop on an avenue is EB or WB, though its name starts with the street', () => {
  assert.equal(direction('139 Street & 107 Avenue', [1, 0]), 'EB');
  assert.equal(direction('139 Street & 107 Avenue', [0, -1]), 'SB');
});

test('named and diagonal roads use the city direction when buses still go that way', () => {
  assert.equal(direction('90 Street & Jasper Avenue', [0.34, 0.94], 'E'), 'EB');
  assert.equal(direction('109 Street & Kingsway', [-0.82, 0.58], 'W'), 'WB');
  assert.equal(direction('57 Street & 101 Avenue', [-1, 0], 'N'), 'WB'); // the bus has turned since 2020
  assert.equal(direction('Silver Berry Road & 28 Avenue', [0.98, 0.22], 'N'), 'EB');
});

test('a star marks a best guess, and stops with buses both ways have no direction', () => {
  assert.equal(direction('Burton Road', [0.75, 0.66]), 'EB*');
  assert.equal(direction('Burton Road', [1, 0], undefined, false), 'EB*'); // no path, only the stops
  assert.equal(direction('Tamarack Green', [0.01, -0.01], 'N'), '');
  assert.equal(direction('Tamarack Green', null, 'N'), '');
});

test('the heading comes from the road at the stop, not from where the next stop is', () => {
  // East along an avenue, then north up a street. The first stop is just before the corner.
  const corner = [p(53.5, -113.52), p(53.5, -113.5), p(53.52, -113.5)];
  assert.deepEqual(go(corner, [p(53.4999, -113.501), p(53.51, -113.4999)]), ['1,0', '0,1']);
});

test('a path that goes out and back the same way gives each stop its own side', () => {
  const back = [p(53.5, -113.52), p(53.5, -113.5), p(53.5, -113.52)];
  const stop = p(53.5, -113.51);
  assert.deepEqual(go(back, [stop, p(53.5, -113.5005), stop]), ['1,0', '1,0', '-1,0']);
});

test('a stop far from the path gets no heading', () => {
  assert.deepEqual(go([p(53.5, -113.52), p(53.5, -113.5)], [p(53.5, -113.515), p(53.6, -113.51), p(53.5, -113.505)]), ['1,0', null, '1,0']);
});

test('the city list is read', () => {
  assert.equal(cityDirections.get('1184'), 'E');
  assert.ok(cityDirections.size > 4000);
});
