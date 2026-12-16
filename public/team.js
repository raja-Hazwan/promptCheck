import { el, $, show, api, device, tab, clock, compare, facts, hero } from './common.js';

// Each tab plays as its own team. The device only remembers the last team, to offer it when a closed page is opened again.
let key = tab.get('team'), phase = null, draft = null, timer = 0, sending = Promise.resolve();
const warn = () => el('p', { class: 'warn' }, 'Everything here is made up. Never type real client, staff or company data into this site.');

function play(token) {
  key = token;
  tab.set('team', key);
  device.set('team', key);
}

async function start() {
  if (key) return poll();
  const old = device.get('team');
  if (!old) return join();
  try {
    const { name } = await api('state', old);
    $('net').hidden = true;
    phase = 'join';
    show(hero('lobby', 'Welcome back', `${name} is already playing on this device.`),
      el('section', { class: 'card choose' },
        el('button', { class: 'main', onclick: () => { play(old); phase = null; poll(); } }, `Continue as ${name}`),
        el('button', { onclick: () => join() }, 'Join as a different team')));
  } catch (x) {
    if (x.status === 401) { device.set('team', null); return join(); }
    $('net').hidden = false;
    setTimeout(start, 2500);
  }
}

function join(msg = '') {
  phase = 'join';
  clock(null);
  $('team').textContent = '';
  const name = el('input', { id: 'name', maxLength: 24, autocomplete: 'off', required: true });
  const err = el('p', { class: 'err', role: 'alert' }, msg), go = el('button', { class: 'main' }, 'Join the game');
  const submit = async (e) => {
    e.preventDefault();
    go.disabled = true;
    err.textContent = '';
    try {
      play((await api('join', '', { name: name.value })).token);
      phase = null;
      await poll();
    } catch (x) { err.textContent = x.status ? x.message : 'No connection. Please try again.'; }
    go.disabled = false;
  };
  show(hero('lobby', 'Can you keep a client’s secrets?', 'Clean a report, write a safe AI prompt, then hunt for leaks in another team’s work.'),
    el('form', { class: 'card', onsubmit: submit }, el('label', { htmlFor: 'name' }, 'Team or player name'), name, go, err),
    warn());
}

// Every change is saved; "done" only tells the presenter that the team is ready.
const note = (t) => { const n = $('saved'); if (n) n.textContent = t; };
function save(wait = 0) {
  clearTimeout(timer);
  note('Saving…');
  timer = setTimeout(() => {
    const body = { ...draft, phase }, owner = key; // a late save must never reach another team
    sending = sending.then(() => api('save', owner, body)).then(
      () => note('Saved'),
      (x) => {
        note(x.status ? x.message : 'Not saved yet. Trying again…');
        if (!x.status && body.phase === phase && owner === key) save(2000);
      });
  }, wait);
}
function change(p, wait) {
  Object.assign(draft, p);
  draft.ready = false;
  $('done').textContent = 'We’re done';
  save(wait);
}
// Stays at the bottom of the phone screen, in reach of a thumb.
const bar = (...extra) => el('div', { class: 'foot bar' }, extra,
  el('button', { id: 'done', class: 'main', onclick: (e) => { draft.ready = true; e.currentTarget.textContent = '✓ Done'; save(); } }, draft.ready ? '✓ Done' : 'We’re done'),
  el('span', { id: 'saved', role: 'status' }));
const report = (s) => el('details', { class: 'card' }, el('summary', {}, 'See the report'), s.report.map((l) => el('p', {}, l)));
const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

const roomText = (s) => `${s.caught} leak${s.caught === 1 ? '' : 's'} caught by the room so far`;
const room = (s) => { const n = $('room'); if (n) n.textContent = roomText(s); };
function verdict(r) {
  if (!r.leaks.length) return r.points ? 'Right: this one is clean' : 'This one was clean';
  if (r.found === r.leaks.length) return r.wrong.length ? 'All leaks caught, with some extra taps' : 'All leaks caught';
  return r.found ? `${r.found} of ${r.leaks.length} leaks caught` : `${r.leaks.length} leak${r.leaks.length > 1 ? 's' : ''} got past you`;
}
// The prompt with every leak shown, then the reason for each one.
const marked = (r) => {
  const state = r.words.map((_, i) => { const l = r.leaks.find((x) => x.at.includes(i)); return l ? (l.found ? 'hit' : 'miss') : r.wrong.includes(i) ? 'extra' : ''; });
  return [el('p', { class: 'marked' }, r.words.flatMap((w, i) => [state[i] ? el('span', { class: state[i] }, w) : w, ' '])),
    r.leaks.length ? el('ul', { class: 'why' }, r.leaks.map((l) => el('li', { class: l.found ? 'hit' : 'miss' }, el('b', {}, l.found ? '✓ Caught: ' : '✗ Missed: '), `${l.at.map((i) => r.words[i]).join(' ')} (${l.why})`))) : null,
    r.wrong.length ? el('p', {}, `Fine to keep: ${r.wrong.map((i) => r.words[i]).join(', ')}`) : null];
};

const views = {
  lobby: (s) => [hero('lobby', `Welcome, ${s.name}`, 'You’re in. The first round starts when the presenter is ready.', el('p', { class: 'dots' }, el('i'), el('i'), el('i'))), warn()],

  clean: (s) => {
    draft = { clean: s.clean, ready: s.done };
    const bit = (x) => el('button', {
      class: 'bit', 'aria-pressed': String(draft.clean.includes(x.id)),
      onclick: (e) => { change({ clean: toggle(draft.clean, x.id) }, 200); e.currentTarget.setAttribute('aria-pressed', String(draft.clean.includes(x.id))); },
    }, x.t);
    return [hero('clean', 'Clean the report', 'Tap what must not go into AI. +10 for each leak hidden, −5 for each harmless part.'),
      el('div', { class: 'card paper' }, s.report.map((l) => el('p', {}, l.map((x) => (typeof x === 'string' ? x : bit(x)))))), bar()];
  },

  // One question at a time, so nobody has to scroll a long form.
  prompt: (s) => {
    draft = { cls: s.cls, tool: s.tool, log: s.log, fills: [...s.fills], ready: s.done };
    const pick = (title, opts, k, many) => el('fieldset', { class: 'card' }, el('legend', {}, title), opts.map((o, i) => el('label', { class: 'opt' },
      el('input', { type: many ? 'checkbox' : 'radio', name: k, checked: many ? draft[k].includes(i) : draft[k] === i, onchange: () => change({ [k]: many ? toggle(draft[k], i) : i }, 200) }), o)));
    const preview = el('p', { class: 'preview' });
    const paint = () => preview.replaceChildren(...s.parts.flatMap((p, i) => (i < draft.fills.length ? [p, el('mark', {}, draft.fills[i].trim() || '…')] : [p])));
    const field = (q, i) => [el('label', { htmlFor: 'f' + i }, q), el('input', {
      id: 'f' + i, maxLength: 160, value: draft.fills[i], autocomplete: 'off', enterKeyHint: i < 3 ? 'next' : 'done',
      oninput: (e) => { draft.fills[i] = e.target.value; paint(); change({}, 600); },
      onkeydown: (e) => { if (e.key === 'Enter') { const n = $('f' + (i + 1)); if (n) n.focus(); else e.target.blur(); } },
    })];
    paint();
    const steps = [
      pick('What class is the report as you received it?', s.classes, 'cls'),
      pick('Which tool will you use for the cleaned version?', s.tools, 'tool'),
      el('section', { class: 'card' }, el('h2', {}, 'Fill the gaps in your prompt'), s.questions.map(field), el('b', {}, 'Your prompt'), preview),
      pick('What will you save in the usage log? Choose all that apply.', s.logs, 'log', true),
    ];
    let at = 0;
    const count = el('p', { class: 'count', role: 'status' });
    const back = el('button', { onclick: () => go(at - 1) }, 'Back'), next = el('button', { class: 'main', onclick: () => go(at + 1) }, 'Next');
    const foot = bar(back, next), last = foot.querySelector('#done');
    const go = (n) => {
      at = n;
      steps.forEach((x, i) => { x.hidden = i !== n; });
      count.textContent = `Question ${n + 1} of ${steps.length}`;
      back.hidden = !n;
      next.hidden = n === steps.length - 1;
      last.hidden = !next.hidden;
      if (count.isConnected) count.scrollIntoView({ block: 'center' });
    };
    go(0);
    return [hero('prompt', 'Write a safe prompt', 'Another team will check your work for leaks.'), count, ...steps, report(s), foot];
  },

  // Four prompts, one at a time. Each is marked as soon as the team checks it.
  hunt: (s) => {
    const box = el('div');
    const put = (...kids) => { box.replaceChildren(...kids.flat(Infinity).filter(Boolean)); };
    const top = (n, title) => [el('p', { class: 'count' }, `Prompt ${n + 1} of ${s.rounds}`), el('div', { class: 'track', 'aria-hidden': 'true' }, Array.from({ length: s.rounds }, (_, i) => el('i', { class: i < n ? 'past' : i === n ? 'now' : '' }))), el('h2', { class: 'case', tabIndex: -1 }, title)];
    const look = () => { const h = box.querySelector('.case'); if (h?.isConnected) { scrollTo(0, 0); h.focus({ preventScroll: true }); } };

    const ask = () => {
      const c = s.next;
      if (!c) return finish();
      draft = { n: s.n, flags: s.flags, none: s.none };
      const err = el('p', { class: 'err', role: 'alert' });
      const tap = (p) => { Object.assign(draft, p); paint(); save(200); };
      const bits = c.words.map((w, i) => el('button', { class: 'word', onclick: () => tap({ flags: toggle(draft.flags, i), none: false }) }, w));
      const none = el('button', { onclick: () => tap({ none: !draft.none, flags: [] }) }, 'No leaks here');
      const check = el('button', { class: 'main', onclick: async () => {
        clearTimeout(timer);
        check.disabled = true;
        err.textContent = '';
        try {
          await sending;
          const r = await api('check', key, draft);
          if (phase !== 'hunt') return;
          s = r;
          room(s);
          result(s.results.at(-1));
        } catch (x) {
          err.textContent = x.status ? x.message : 'No connection. Please try again.';
          check.disabled = false;
        }
      } }, 'Check it');
      const paint = () => {
        bits.forEach((b, i) => b.setAttribute('aria-pressed', String(draft.flags.includes(i))));
        none.setAttribute('aria-pressed', String(draft.none));
        check.disabled = !draft.none && !draft.flags.length;
      };
      paint();
      put(el('section', { class: 'card' }, top(s.n, c.title), el('p', {}, c.intro), el('div', { class: 'words' }, bits), err),
        s.n === s.rounds - 1 && s.mine ? el('details', { class: 'card' }, el('summary', {}, 'See your own prompt'), el('p', {}, s.mine)) : null,
        el('div', { class: 'foot bar' }, none, check));
      look();
    };
    const result = (r) => {
      put(el('section', { class: 'card', role: 'status' }, top(s.n - 1, verdict(r)), el('p', { class: 'got' }, el('b', {}, `+${r.points}`), ` of ${r.max} points`), marked(r)),
        el('div', { class: 'foot bar' }, el('button', { class: 'main', onclick: ask }, s.next ? 'Next prompt' : 'See my hunt')));
      look();
    };
    const finish = () => {
      const got = s.results.reduce((n, r) => n + r.points, 0), found = s.results.reduce((n, r) => n + r.found, 0), all = s.results.reduce((n, r) => n + r.leaks.length, 0);
      put(el('section', { class: 'card' }, el('h2', { class: 'case', tabIndex: -1 }, 'Hunt finished'), el('p', { class: 'got' }, el('b', {}, `${found} of ${all}`), ' leaks caught'), el('p', {}, `${got} points from this round. Wait for the presenter to show the results.`)),
        s.results.map((r) => el('details', { class: 'card' }, el('summary', {}, `${r.title}: ${r.points} of ${r.max}`), marked(r))));
      look();
    };
    ask();
    return [hero('hunt', 'Leak hunt', 'Tap what should never have been sent to AI. Wrong taps cost 2 points.', el('p', { id: 'room', class: 'room' }, roomText(s))), box];
  },

  hold: () => [hero('reveal', 'Look at the big screen', 'The top three teams are being revealed. Your own score comes next.', el('p', { class: 'dots' }, el('i'), el('i'), el('i')))],

  reveal: (s) => {
    const mark = (x) => {
      if (typeof x === 'string') return x;
      const hid = s.clean.includes(x.id);
      if (x.leak) return el('span', { class: 'leak' }, x.t, el('small', {}, ` ${x.why}${hid ? '' : ' (you missed this)'}`));
      return hid ? el('span', { class: 'safe' }, x.t, el('small', {}, ' safe to keep')) : x.t;
    };
    const n = s.score.leaks;
    return [hero('reveal', `${s.score.total} points, place ${s.place} of ${s.teams}`, n ? `Your prompt still had ${n} leak${n > 1 ? 's' : ''} in it.` : s.score.finished ? 'Your prompt had no leaks from the report.' : 'Your prompt was not finished, so it scored no points for safety.'),
      el('div', { class: 'scores' }, [['Clean the report', s.score.clean, 90], ['Safe prompt', s.score.prompt, 60], ['Leak hunt', s.score.hunt, 50]].map(([t, got, of]) => el('div', {}, el('b', {}, String(got)), el('span', {}, `of ${of}`), t))),
      compare(s.answers), facts(s.answers),
      el('details', { class: 'card' }, el('summary', {}, 'Your leak hunt, marked'), s.results.map((r) => [el('h3', {}, `${r.title}: ${r.points} of ${r.max}${r.checked ? '' : ' (not checked)'}`), marked(r)])),
      el('section', { class: 'card paper' }, el('h2', {}, 'The report, marked'), s.report.map((l) => el('p', {}, l.map(mark))))];
  },
};

let busy = false;
async function poll() {
  if (!key || busy) return;
  busy = true;
  try {
    const s = await api('state', key);
    $('net').hidden = true;
    clock(s.left);
    $('team').textContent = s.name;
    room(s);
    const now = s.hold ? 'hold' : s.phase;
    if (now !== phase) {
      clearTimeout(timer);
      phase = now;
      show(views[phase](s));
      scrollTo(0, 0);
    }
  } catch (x) {
    if (x.status === 401) {
      clearTimeout(timer);
      if (device.get('team') === key) device.set('team', null);
      key = null;
      tab.set('team', null);
      join('The game was reset, or your team was removed. Please join again.');
    } else $('net').hidden = false;
  }
  busy = false;
}
// Keeps the phone awake during the game, and catches up at once when someone comes back to the page.
async function awake() { try { await navigator.wakeLock?.request('screen'); } catch { /* not allowed, for example on low battery */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { poll(); awake(); } });
document.addEventListener('click', awake, { once: true });
start();
setInterval(poll, 2500);
