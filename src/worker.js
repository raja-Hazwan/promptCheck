import { DurableObject } from 'cloudflare:workers';
import * as C from './content.js';

const PHASES = ['lobby', 'clean', 'prompt', 'hunt', 'reveal'];
const SECONDS = { clean: 180, prompt: 240, hunt: 120 };
// Length of the presenter's winners show in milliseconds; phones keep quiet until it ends. Matches play() in public/host.js.
const showTime = (teams) => 5000 + 5000 * Math.min(3, teams);
const MAX_TEAMS = 120; // storage.put takes at most 128 keys at once
const CHAT_STEPS = 10; // steps of the round 2 chat in public/chat.js
const ITEMS = C.REPORT.flatMap((d) => (d.lines ?? d.rows).flat()).filter((x) => x.id);
// The items of round 1, without their answers.
const OPEN = C.REPORT.map((d) => JSON.parse(JSON.stringify(d, (k, v) => (k === 'leak' || k === 'why' ? undefined : v))));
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

// The positions of the words that a stretch of text touches.
const cover = (w, s, e) => w.flatMap((x, i) => (x.s < e && x.e > s ? [i] : []));

function findLeaks(text) {
  const w = words(text), out = [];
  C.LEAKS.forEach((re, n) => {
    for (const m of text.matchAll(re)) out.push({ at: cover(w, m.index, m.index + m[0].length), why: C.LEAK_WHY[n] });
  });
  return out;
}

// Reads the {words|reason} marks in a ready-made case.
function readCase({ title, intro, text }) {
  let plain = '', last = 0;
  const spans = [];
  for (const m of text.matchAll(/\{([^|]+)\|([^}]+)\}/g)) {
    plain += text.slice(last, m.index);
    spans.push([plain.length, plain.length + m[1].length, m[2]]);
    plain += m[1];
    last = m.index + m[0].length;
  }
  plain += text.slice(last);
  const w = words(plain);
  return { title, intro, words: w.map((x) => x.t), leaks: spans.map(([s, e, why]) => ({ at: cover(w, s, e), why })), max: 10 };
}
const READY = C.CASES.map(readCase), ROUNDS = READY.length + 1;

function cases(target) {
  const own = target != null;
  const text = own ? target : C.SAMPLE;
  return [...READY, {
    title: own ? 'Another team’s prompt' : 'The final prompt', max: 20, words: words(text).map((w) => w.t), leaks: findLeaks(text),
    intro: own ? 'A team in this room wrote this in round 2. Did they leave anything in?' : 'Did this one get everything out?',
  }];
}

function judge(c, pick) {
  const hit = new Set(pick?.flags), good = new Set(c.leaks.flatMap((l) => l.at));
  const leaks = c.leaks.map((l) => ({ ...l, found: l.at.some((i) => hit.has(i)) }));
  const found = leaks.filter((l) => l.found).length, wrong = [...hit].filter((i) => !good.has(i));
  let points = 0;
  if (pick && !leaks.length) points = pick.none ? c.max : 0;
  else if (pick) points = Math.max(0, Math.round((c.max * found) / leaks.length) - wrong.length * 2);
  return { title: c.title, words: c.words, leaks, found, wrong, points, max: c.max, checked: !!pick };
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

  prompt += Math.max(0, C.FILES.reduce((n, f) => n + (team.files.includes(f.id) ? (f.leak ? -5 : 5) : 0), 0));

  const hunt = cases(target).reduce((n, c, i) => n + judge(c, team.picks[i]).points, 0);
  return { clean, prompt, hunt, total: clean + prompt + hunt, leaks, finished };
}

const ints = (v, max) => (Array.isArray(v) ? [...new Set(v)].filter((i) => Number.isInteger(i) && i >= 0 && i < max) : []);

export class Game extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.meta = (await ctx.storage.get('meta')) ?? { phase: 'lobby', endsAt: 0 };
      this.teams = new Map([...(await ctx.storage.list({ prefix: 'team:' })).values()].map((t) => [t.id, { fills: ['', '', '', ''], files: [], step: 0, picks: [], caught: 0, ...t }]));
    });
  }

  saveTeam(t) { return this.ctx.storage.put('team:' + t.id, t); }
  target(t) { const other = this.teams.get(t.target); return other ? C.compose(other.fills) : null; }

  base() {
    return {
      phase: this.meta.phase,
      hold: this.meta.phase === 'reveal' && Date.now() < (this.meta.showUntil ?? 0),
      left: this.meta.endsAt ? Math.max(0, Math.round((this.meta.endsAt - Date.now()) / 1000)) : null,
      teams: this.teams.size,
      ready: [...this.teams.values()].filter((t) => t.ready).length,
      caught: [...this.teams.values()].reduce((n, t) => n + t.caught, 0),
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
    if (post && path === 'check') return this.check(team, body);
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
      clean: [], cls: null, tool: null, log: [], fills: ['', '', '', ''], files: [], step: 0, flags: [], none: false, picks: [], caught: 0, target: null,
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
      t.files = Array.isArray(b.files) ? C.FILES.map((f) => f.id).filter((id) => b.files.includes(id)) : [];
      t.step = ints([b.step], CHAT_STEPS)[0] ?? 0;
    } else if (p === 'hunt') {
      this.pick(t, b);
      await this.saveTeam(t);
      return { ok: true };
    } else throw new Fail(409, 'This round has closed.');
    t.ready = b.ready === true;
    await this.saveTeam(t);
    return { ok: true };
  }

  // Round 3: marks for the prompt the team is on now.
  pick(t, b) {
    const c = cases(this.target(t))[t.picks.length];
    if (!c || b.n !== t.picks.length) throw new Fail(409, 'You have already checked this one.');
    t.flags = ints(b.flags, c.words.length);
    t.none = b.none === true && !t.flags.length;
  }

  lock(t) {
    const pick = { flags: t.flags, none: t.none };
    t.caught += judge(cases(this.target(t))[t.picks.length], pick).found;
    t.picks.push(pick);
    t.flags = [];
    t.none = false;
    t.ready = t.picks.length === ROUNDS;
  }

  async check(t, b) {
    if (this.meta.phase !== 'hunt') throw new Fail(409, 'This round has closed.');
    this.pick(t, b);
    if (!t.none && !t.flags.length) throw new Fail(400, 'Tap a word first, or choose “No leaks here”.');
    this.lock(t);
    await this.saveTeam(t);
    return this.teamView(t);
  }

  // Answers are only sent in the reveal phase.
  teamView(t) {
    const v = { ...this.base(), name: t.name, done: t.ready };
    const p = this.meta.phase;
    if (v.hold) return v;
    if (p === 'clean') Object.assign(v, { task: C.TASK, report: OPEN, clean: t.clean });
    if (p === 'prompt') Object.assign(v, { classes: C.CLASSES, tools: C.TOOLS, logs: C.LOGS, cls: t.cls, tool: t.tool, log: t.log, fills: t.fills, questions: C.QUESTIONS, parts: C.PARTS, brief: C.BRIEF, reply: C.REPLY, step: t.step, attached: t.files, files: C.FILES.map(({ leak, why, ...f }) => f) });
    if (p === 'hunt' || p === 'reveal') {
      const all = cases(this.target(t)), n = t.picks.length;
      // Only prompts this team has already checked carry their answers.
      v.results = (p === 'hunt' ? all.slice(0, n) : all).map((c, i) => judge(c, t.picks[i]));
      if (p === 'hunt') Object.assign(v, { n, rounds: ROUNDS, flags: t.flags, none: t.none, mine: t.fills.some(Boolean) ? C.compose(t.fills) : '', next: all[n] ? { title: all[n].title, intro: all[n].intro, words: all[n].words, max: all[n].max } : null });
    }
    if (p === 'reveal') {
      const s = score(t, this.target(t));
      Object.assign(v, { score: s, place: 1 + this.board().filter((x) => x.total > s.total).length, report: C.REPORT, clean: t.clean, attached: t.files, files: C.FILES.map(({ id, name, leak, why }) => ({ id, name, leak, why })), answers: this.answers() });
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
    const v = { ...this.base(), rounds: ROUNDS, list: [...this.teams.values()].map((t) => ({ id: t.id, name: t.name, ready: t.ready, at: t.picks.length })) };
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
      // Time ran out: marks that were not handed in still count.
      if (this.meta.phase === 'hunt') all.filter((t) => t.none || t.flags.length).forEach((t) => this.lock(t));
      const wrote = all.filter((t) => t.fills.some(Boolean));
      all.forEach((t, n) => {
        t.ready = false;
        if (phase === 'hunt') {
          const at = wrote.indexOf(t);
          const pick = wrote.length ? wrote[(at >= 0 ? at + 1 : n) % wrote.length] : null;
          t.target = pick && pick !== t ? pick.id : null;
        }
      });
      this.meta = { phase, endsAt: SECONDS[phase] ? Date.now() + SECONDS[phase] * 1000 : 0, showUntil: phase === 'reveal' ? Date.now() + showTime(all.length) : 0 };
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
