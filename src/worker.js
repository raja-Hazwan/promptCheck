import { DurableObject } from 'cloudflare:workers';
import * as C from './content.js';

const PHASES = ['lobby', 'clean', 'prompt', 'hunt', 'reveal'];
const SECONDS = { clean: 180, prompt: 180, hunt: 120 };
const MAX_TEAMS = 120; // storage.put takes at most 128 keys at once
const ITEMS = C.REPORT.flat().filter((x) => x.id);
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

class Fail extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

export default {
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return env.GAME.get(env.GAME.idFromName('main')).fetch(req);
  },
};

const words = (text) => [...text.matchAll(/\S+/g)].map((m) => ({ t: m[0], s: m.index, e: m.index + m[0].length }));

// Each leak becomes the list of word positions it covers.
function findLeaks(text) {
  const w = words(text), out = [];
  for (const re of C.LEAKS) for (const m of text.matchAll(re)) {
    const s = m.index, e = s + m[0].length;
    out.push(w.flatMap((x, i) => (x.s < e && x.e > s ? [i] : [])));
  }
  return out;
}

function score(team, target) {
  const hid = new Set(team.clean);
  const caught = ITEMS.filter((i) => i.leak && hid.has(i.id)).length;
  const over = ITEMS.filter((i) => !i.leak && hid.has(i.id)).length;
  const clean = Math.max(0, caught * 10 - over * 5);

  let prompt = (team.cls === C.CLASS_ANSWER ? 10 : 0) + (team.tool === C.TOOL_ANSWER ? 10 : 0);
  prompt += Math.max(0, team.log.reduce((n, i) => n + (C.LOG_ANSWER.includes(i) ? 5 : -5), 0));
  const leaks = findLeaks(C.compose(team.fills)).length;
  const finished = team.fills.every((f) => f.length >= 3);
  if (finished) prompt += Math.max(0, 20 - leaks * 5);

  let hunt = 0;
  if (team.none || team.flags.length) {
    const real = findLeaks(target), hit = new Set(team.flags), good = new Set(real.flat());
    const wrong = team.flags.filter((i) => !good.has(i)).length;
    if (!real.length) hunt = team.none ? 20 : 0;
    else hunt = Math.max(0, Math.round((20 * real.filter((l) => l.some((i) => hit.has(i))).length) / real.length) - wrong * 5);
  }
  return { clean, prompt, hunt, total: clean + prompt + hunt, leaks, finished };
}

const ints = (v, max) => (Array.isArray(v) ? [...new Set(v)].filter((i) => Number.isInteger(i) && i >= 0 && i < max) : []);

export class Game extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.meta = (await ctx.storage.get('meta')) ?? { phase: 'lobby', endsAt: 0 };
      this.teams = new Map([...(await ctx.storage.list({ prefix: 'team:' })).values()].map((t) => [t.id, { fills: ['', '', '', ''], ...t }]));
    });
  }

  saveTeam(t) { return this.ctx.storage.put('team:' + t.id, t); }
  target(t) { const other = this.teams.get(t.target); return other ? C.compose(other.fills) : C.SAMPLE; }

  base() {
    return {
      phase: this.meta.phase,
      left: this.meta.endsAt ? Math.max(0, Math.round((this.meta.endsAt - Date.now()) / 1000)) : null,
      teams: this.teams.size,
      ready: [...this.teams.values()].filter((t) => t.ready).length,
    };
  }

  async isHost(key) {
    if (!this.env.HOST_PIN || !key) return false;
    const h = (s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    const [a, b] = await Promise.all([h(key), h(this.env.HOST_PIN)]);
    return crypto.subtle.timingSafeEqual(a, b);
  }

  async fetch(req) {
    try { return json(await this.route(req)); }
    catch (e) {
      if (e instanceof Fail) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  }

  async route(req) {
    const path = new URL(req.url).pathname.slice(5), post = req.method === 'POST';
    const key = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
    let body = {};
    if (post) {
      const raw = await req.text();
      if (raw.length > 5000) throw new Fail(413, 'That is too long.');
      try { body = JSON.parse(raw || '{}') ?? {}; } catch { throw new Fail(400, 'Bad request.'); }
    }
    if (path === 'host' || path.startsWith('host/')) {
      if (!(await this.isHost(key))) throw new Fail(401, 'Wrong presenter PIN.');
      if (post) await this.hostAction(path.slice(5), body);
      return this.hostView();
    }
    if (post && path === 'join') return this.join(body);
    const team = [...this.teams.values()].find((t) => t.token === key);
    if (!team) throw new Fail(401, 'Please join again.');
    if (post && path === 'save') return this.save(team, body);
    if (!post && path === 'state') return this.teamView(team);
    throw new Fail(404, 'Not found.');
  }

  async join(b) {
    const name = String(b.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!name) throw new Fail(400, 'Enter a name.');
    if (this.meta.phase === 'reveal') throw new Fail(409, 'This game has finished.');
    if (this.teams.size >= MAX_TEAMS) throw new Fail(409, 'The game is full.');
    if ([...this.teams.values()].some((t) => t.name.toLowerCase() === name.toLowerCase())) throw new Fail(409, 'That name is taken. Try another.');
    const t = {
      id: crypto.randomUUID(), token: crypto.randomUUID(), name, ready: false,
      clean: [], cls: null, tool: null, log: [], fills: ['', '', '', ''], flags: [], none: false, target: null,
    };
    this.teams.set(t.id, t);
    await this.saveTeam(t);
    return { token: t.token };
  }

  async save(t, b) {
    const p = this.meta.phase;
    if (b.phase !== p) throw new Fail(409, 'This round has closed.');
    if (p === 'clean') {
      t.clean = Array.isArray(b.clean) ? ITEMS.map((i) => i.id).filter((id) => b.clean.includes(id)) : [];
    } else if (p === 'prompt') {
      t.cls = ints([b.cls], C.CLASSES.length)[0] ?? null;
      t.tool = ints([b.tool], C.TOOLS.length)[0] ?? null;
      t.log = ints(b.log, C.LOGS.length);
      t.fills = C.QUESTIONS.map((_, i) => String(b.fills?.[i] ?? '').replace(/\s+/g, ' ').trim().slice(0, 160));
    } else if (p === 'hunt') {
      t.flags = ints(b.flags, words(this.target(t)).length);
      t.none = b.none === true && !t.flags.length;
    } else throw new Fail(409, 'This round has closed.');
    t.ready = b.ready === true;
    await this.saveTeam(t);
    return { ok: true };
  }

  plain() { return C.REPORT.map((l) => l.map((x) => x.t ?? x).join('')); }

  // Answers are only sent in the reveal phase.
  teamView(t) {
    const v = { ...this.base(), name: t.name, done: t.ready };
    const p = this.meta.phase;
    if (p === 'clean') Object.assign(v, { report: C.REPORT.map((l) => l.map((x) => (x.id ? { id: x.id, t: x.t } : x))), clean: t.clean });
    if (p === 'prompt') Object.assign(v, { classes: C.CLASSES, tools: C.TOOLS, logs: C.LOGS, cls: t.cls, tool: t.tool, log: t.log, fills: t.fills, questions: C.QUESTIONS, parts: C.PARTS, report: this.plain() });
    if (p === 'hunt') Object.assign(v, { words: words(this.target(t)).map((w) => w.t), flags: t.flags, none: t.none, report: this.plain() });
    if (p === 'reveal') {
      const s = score(t, this.target(t));
      Object.assign(v, { score: s, place: 1 + this.board().filter((x) => x.total > s.total).length, report: C.REPORT, clean: t.clean, answers: this.answers() });
    }
    return v;
  }

  answers() {
    return { cls: C.CLASSES[C.CLASS_ANSWER], tool: C.TOOLS[C.TOOL_ANSWER], log: C.LOG_ANSWER.map((i) => C.LOGS[i]), wrong: C.WRONG, right: C.RIGHT };
  }

  board() {
    return [...this.teams.values()].map((t) => ({ id: t.id, name: t.name, ...score(t, this.target(t)) }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  }

  hostView() {
    const v = { ...this.base(), list: [...this.teams.values()].map((t) => ({ id: t.id, name: t.name, ready: t.ready })) };
    if (this.meta.phase === 'reveal') Object.assign(v, { board: this.board(), answers: this.answers() });
    return v;
  }

  async hostAction(action, b) {
    if (action === 'next') {
      // The caller says which phase it is leaving, so a double click cannot skip a round.
      const i = PHASES.indexOf(this.meta.phase);
      if (b.from !== this.meta.phase || i === PHASES.length - 1) return;
      if (!this.teams.size) throw new Fail(409, 'Wait for at least one team to join.');
      const phase = PHASES[i + 1], all = [...this.teams.values()];
      const wrote = all.filter((t) => t.fills.some(Boolean));
      all.forEach((t, n) => {
        t.ready = false;
        if (phase === 'hunt') {
          const at = wrote.indexOf(t);
          const pick = wrote.length ? wrote[(at >= 0 ? at + 1 : n) % wrote.length] : null;
          t.target = pick && pick !== t ? pick.id : null;
        }
      });
      this.meta = { phase, endsAt: SECONDS[phase] ? Date.now() + SECONDS[phase] * 1000 : 0 };
      await this.ctx.storage.put({ meta: this.meta, ...Object.fromEntries(all.map((t) => ['team:' + t.id, t])) });
    } else if (action === 'more') {
      if (this.meta.endsAt) {
        this.meta.endsAt = Math.max(Date.now(), this.meta.endsAt) + 30000;
        await this.ctx.storage.put('meta', this.meta);
      }
    } else if (action === 'remove') {
      if (this.teams.delete(b.id)) await this.ctx.storage.delete('team:' + b.id);
    } else if (action === 'reset') {
      this.teams.clear();
      this.meta = { phase: 'lobby', endsAt: 0 };
      await this.ctx.storage.deleteAll();
    } else throw new Fail(404, 'Not found.');
  }
}
