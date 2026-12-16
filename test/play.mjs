// Plays a full game against a running local server: "npm run dev", then "npm test" in a second window.
// It resets the game, so it refuses to run against anything but localhost.
import assert from 'node:assert/strict';

const base = process.env.URL_LOCAL ?? 'http://localhost:8787', pin = process.env.HOST_PIN ?? 'local-test-pin';
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):/);
const call = async (p, key, body) => {
  const r = await fetch(`${base}/api/${p}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${key}` }, body: body && JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const host = (a, b = {}) => call('host/' + a, pin, b);

assert.equal((await call('host', 'wrong')).status, 401);
assert.equal((await call('host', '')).status, 401);
await host('reset');
assert.equal((await host('next', { from: 'lobby' })).status, 409, 'cannot start with no teams');
const [a, b] = [await call('join', '', { name: 'Alpha' }), await call('join', '', { name: 'Beta' })];
await call('join', '', { name: '<b>Gamma</b>' });
assert.equal((await call('join', '', { name: 'alpha' })).status, 409);
assert.equal((await call('state', 'nope')).status, 401);

await host('next', { from: 'lobby' });
assert.equal((await host('next', { from: 'lobby' })).phase, 'clean', 'double click does not skip');
let s = await call('state', a.token);
assert.ok(!/leak|why/.test(JSON.stringify(s.report)), 'answers are not sent early');
await call('save', a.token, { phase: 'clean', clean: ['a1', 'b7', 'e2', 'h4', 'i6', 'j1', 'k9', 'l2', 'm7'], ready: true });
await call('save', b.token, { phase: 'clean', clean: ['a1', 'c3', 'junk', 5] });

await host('next', { from: 'clean' });
assert.equal((await call('save', a.token, { phase: 'clean', clean: [] })).status, 409, 'closed round is locked');
const safe = ['an operations manager', 'one month of output from three wells', 'a valve arrived late', '[CLIENT] and [TOTAL]'];
await call('save', a.token, { phase: 'prompt', cls: 3, tool: 2, log: [0, 2, 3, 5], fills: safe });
await call('save', b.token, { phase: 'prompt', cls: 2, tool: 99, log: [1], fills: ['Contoh Energy Sdn Bhd', 'output of 2,790 bbl/d', 'a late valve', 'the rest, ask Ali'] });

await host('next', { from: 'prompt' });
s = await call('state', a.token); // Alpha reviews Beta
const at = (w) => s.words.findIndex((x) => x.startsWith(w));
await call('save', a.token, { phase: 'hunt', flags: [at('Contoh'), at('2,790'), at('Ali')] });
await call('save', b.token, { phase: 'hunt', none: true, flags: [] });

const r = await host('next', { from: 'hunt' });
const by = Object.fromEntries(r.board.map((t) => [t.name, t]));
assert.deepEqual([by.Alpha.clean, by.Alpha.prompt, by.Alpha.hunt, by.Alpha.total], [90, 60, 20, 170]);
assert.deepEqual([by.Beta.clean, by.Beta.prompt, by.Beta.hunt, by.Beta.leaks], [5, 5, 20, 3]);
assert.equal(by['<b>Gamma</b>'].total, 0);
assert.equal((await call('state', a.token)).place, 1);
assert.equal((await host('reset')).teams, 0);
console.log('All game checks passed');
