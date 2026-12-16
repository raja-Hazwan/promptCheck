import { el, $, show, api, store, clock, compare, facts, hero } from './common.js';

let key = store.get('team'), phase = null, draft = null, timer = 0, sending = Promise.resolve();
const warn = () => el('p', { class: 'warn' }, 'Everything here is made up. Never type real client, staff or company data into this site.');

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
      key = (await api('join', '', { name: name.value })).token;
      store.set('team', key);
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
    const body = { ...draft, phase };
    sending = sending.then(() => api('save', key, body)).then(
      () => note('Saved'),
      (x) => {
        note(x.status ? x.message : 'Not saved yet. Trying again…');
        if (!x.status && body.phase === phase) save(2000);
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

  hunt: (s) => {
    draft = { flags: s.flags, none: s.none, ready: s.done };
    const none = el('button', { onclick: () => { change({ none: !draft.none, flags: [] }, 200); paint(); } }, 'We found no leaks');
    const bits = s.words.map((w, i) => el('button', { class: 'word', onclick: () => { change({ flags: toggle(draft.flags, i), none: false }, 200); paint(); } }, w));
    const paint = () => {
      bits.forEach((b, i) => b.setAttribute('aria-pressed', String(draft.flags.includes(i))));
      none.setAttribute('aria-pressed', String(draft.none));
    };
    paint();
    return [hero('hunt', 'Hunt the leaks', 'Tap words that give away a person, client, system or secret figure. Wrong taps cost 5 points.'),
      el('div', { class: 'card words' }, bits), none, report(s), bar()];
  },

  reveal: (s) => {
    const mark = (x) => {
      if (typeof x === 'string') return x;
      const hid = s.clean.includes(x.id);
      if (x.leak) return el('span', { class: 'leak' }, x.t, el('small', {}, ` ${x.why}${hid ? '' : ' (you missed this)'}`));
      return hid ? el('span', { class: 'safe' }, x.t, el('small', {}, ' safe to keep')) : x.t;
    };
    const n = s.score.leaks;
    return [hero('reveal', `${s.score.total} points, place ${s.place} of ${s.teams}`, n ? `Your prompt still had ${n} leak${n > 1 ? 's' : ''} in it.` : s.score.finished ? 'Your prompt had no leaks from the report.' : 'Your prompt was not finished, so it scored no points for safety.'),
      el('div', { class: 'scores' }, [['Clean the report', s.score.clean, 90], ['Safe prompt', s.score.prompt, 60], ['Leak hunt', s.score.hunt, 20]].map(([t, got, of]) => el('div', {}, el('b', {}, String(got)), el('span', {}, `of ${of}`), t))),
      compare(s.answers), facts(s.answers),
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
    if (s.phase !== phase) {
      clearTimeout(timer);
      phase = s.phase;
      show(views[phase](s));
      scrollTo(0, 0);
    }
  } catch (x) {
    if (x.status === 401) {
      key = null;
      store.set('team', null);
      join('The game was reset, or your team was removed. Please join again.');
    } else $('net').hidden = false;
  }
  busy = false;
}
// Keeps the phone awake during the game, and catches up at once when someone comes back to the page.
async function awake() { try { await navigator.wakeLock?.request('screen'); } catch { /* not allowed, for example on low battery */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { poll(); awake(); } });
document.addEventListener('click', awake, { once: true });
if (key) poll(); else join();
setInterval(poll, 2500);
