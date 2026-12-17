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
const safe = ['an operations manager', 'a monitoring system that went blank after an update', 'a renamed database column, and a storm is holding up the fix', '[CLIENT] and [OUTPUT]'];
s = await call('state', a.token);
assert.ok(s.files.length === 8 && !/leak|why/.test(JSON.stringify(s.files)), 'the files do not say which are safe');
await call('save', a.token, { phase: 'prompt', cls: 3, tool: 2, log: [0, 2, 3, 5], fills: safe, files: ['q8', 's7', 'u6', 'w9'], step: 9 });
await call('save', b.token, { phase: 'prompt', cls: 2, tool: 99, log: [1], fills: ['Contoh Petroleum Sdn Bhd', 'gas output of 52 MMscf/d', 'a renamed database column', 'the rest, ask Farid'], files: ['q8', 's7', 'r2', 'junk', 5], step: 99 });

await host('next', { from: 'prompt' });
s = await call('state', a.token); // Alpha reviews Beta
assert.ok(s.mine.includes('monitoring system') && s.results.length === 0 && !/leaks|why/.test(JSON.stringify(s.next)), 'answers stay hidden until a prompt is checked');
const hunt = async (team, marks) => { // "none", or the first letters of the words to tap
  const now = await call('state', team.token);
  const flags = marks === 'none' ? [] : marks.map((m) => now.next.words.findIndex((w) => w.startsWith(m)));
  return call('check', team.token, { n: now.n, flags, none: marks === 'none' });
};
assert.equal((await call('check', a.token, { n: 0, flags: [] })).status, 400, 'an empty check is refused');
s = await hunt(a, ['Siti', '010', 'Contoh']);
assert.deepEqual([s.results[0].points, s.results[0].found, s.caught], [7, 2, 2], 'two words of one leak count once; the client is missed');
assert.equal((await call('check', a.token, { n: 0, flags: [1] })).status, 409, 'a prompt is checked only once');
assert.equal((await hunt(a, ['srv', 'Demo', 'Fix'])).results[1].points, 8, 'a wrong tap costs 2');
assert.equal((await hunt(a, 'none')).results[2].points, 0);
s = await hunt(a, ['Contoh', '52', 'Farid']); // the last prompt is Beta's
assert.deepEqual([s.results[3].points, s.next, s.done], [20, null, true]);
await hunt(b, ['Energy']);
await call('save', b.token, { phase: 'hunt', n: 1, flags: [6] }); // not handed in before time runs out

const r = await host('next', { from: 'hunt' });
const by = Object.fromEntries(r.board.map((t) => [t.name, t]));
assert.deepEqual([by.Alpha.clean, by.Alpha.prompt, by.Alpha.hunt, by.Alpha.total], [90, 80, 35, 205]);
assert.deepEqual([by.Beta.clean, by.Beta.prompt, by.Beta.hunt, by.Beta.leaks], [5, 10, 8, 3]);
assert.equal(by['<b>Gamma</b>'].total, 0);
s = await call('state', a.token);
assert.ok(s.hold && !s.score && !s.answers, 'phones wait while the winners are shown');
await new Promise((ok) => setTimeout(ok, 20100));
assert.equal((await call('state', a.token)).place, 1);
assert.equal((await host('reset')).teams, 0);
console.log('All game checks passed');
