/* global qrcode */
import { el, $, show, api, clock, compare, facts, hero } from './common.js';

let key = null, last = '', armed = 0;
const pinStore = (v) => { try { v == null ? sessionStorage.removeItem('pin') : sessionStorage.setItem('pin', v); } catch { /* private mode */ } };
try { key = sessionStorage.getItem('pin'); } catch { /* private mode */ }

// Phase: title, instruction, label of the button that ends it.
const info = {
  lobby: ['Join the game', 'Scan the code with your phone, or type the address.', 'Start round 1'],
  clean: ['Clean before you paste', 'An email, a script, an error log and a spreadsheet. Hide what must not go into AI, and keep what it needs.', 'Start round 2'],
  prompt: ['Write a safe prompt', 'A monitoring system has failed at 2 am. Chat with the assistant, attach only safe files, and give nothing away.', 'Start round 3'],
  hunt: ['Leak hunt', 'Four prompts, each harder than the last. The final one was written by another team.', 'Show results'],
  reveal: ['Results', '', ''],
};

function login(msg = '') {
  last = '';
  clock(null);
  const pin = el('input', { id: 'pin', type: 'password', autocomplete: 'off', required: true });
  show(hero('lobby', 'Presenter screen'),
    el('form', { class: 'card', onsubmit: (e) => { e.preventDefault(); key = pin.value; poll(); } },
      el('label', { htmlFor: 'pin' }, 'Presenter PIN'), pin, el('button', { class: 'main' }, 'Open'), el('p', { class: 'err', role: 'alert' }, msg)));
}

async function act(name, body = {}) {
  try { draw(await api('host/' + name, key, body)); }
  catch (x) { $('msg').textContent = x.status ? x.message : 'No connection. Please try again.'; }
}

// Two clicks for anything that deletes.
const sure = (label, ask, fn, cls = '') => el('button', {
  class: cls,
  onclick: (e) => {
    const b = e.currentTarget;
    if (b.dataset.sure) { armed = 0; fn(); return; }
    b.dataset.sure = '1';
    b.textContent = ask;
    armed = Date.now() + 4000;
    setTimeout(() => { delete b.dataset.sure; b.textContent = label; }, 4000);
  },
}, label);

function qr() {
  const q = qrcode(0, 'M');
  q.addData(location.origin + '/');
  q.make();
  return el('div', { class: 'qr' }, el('img', { src: q.createDataURL(10, 40), alt: 'QR code to join the game' }), el('b', {}, location.host));
}

// The winners show: third, second, then first place, each on its own before it joins the podium.
// It lasts 20 seconds for three teams. showTime in src/worker.js keeps phones quiet for as long.
let timers = [];
const ordinal = ['', '1st', '2nd', '3rd'];

function countUp(node, to) {
  const from = performance.now(), run = (now) => {
    const x = Math.min(1, (now - from) / 1100);
    node.textContent = String(Math.round(to * (1 - (1 - x) ** 3)));
    if (x < 1 && node.isConnected) requestAnimationFrame(run);
  };
  requestAnimationFrame(run);
}

// Returns the stage, and the part of the page that waits until the show is over.
function finale(board, live, ...rest) {
  const place = (t) => 1 + board.filter((x) => x.total > t.total).length;
  const top = board.slice(0, 3), line = el('p', { class: 'call', role: 'status' });
  const spots = top.map((t, i) => {
    const p = place(t), joint = board.filter((x) => x.total === t.total).length > 1, score = el('b', { class: 'num' }, '0');
    return { t, p, joint, score, node: el('div', { class: `spot p${p} s${i + 1}` }, el('div', { class: 'who' }, el('strong', {}, t.name), el('span', {}, score, ' points')), el('div', { class: 'block' }, (joint ? 'Joint ' : '') + ordinal[p])) };
  });
  const sparks = el('div', { class: 'sparks', 'aria-hidden': 'true' }, Array.from({ length: 36 }, () => {
    const i = el('i');
    i.style.left = Math.random() * 100 + '%';
    i.style.animationDelay = Math.random() * 3 + 's';
    i.style.animationDuration = 3 + Math.random() * 3 + 's';
    return i;
  }));
  const later = el('div', {}, rest);
  const skip = el('button', { class: 'skip', onclick: () => end() }, 'Skip'), again = el('button', { class: 'skip', onclick: () => play() }, 'Play again');
  const stage = el('section', { class: 'stage' }, el('div', { class: 'beams', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), sparks,
    el('h1', {}, 'The results'), line, el('div', { class: 'podium' }, [spots[1], spots[0], spots[2]].filter(Boolean).map((s) => s.node)), skip, again);
  const stop = () => { timers.forEach(clearTimeout); timers = []; stage.classList.remove('showing', 'flash'); stage.querySelectorAll('.card-up').forEach((c) => c.remove()); };
  const lift = (s) => { s.node.classList.add('up'); s.score.textContent = String(s.t.total); };
  // Full-screen card: the name is blacked out like a redacted document, until the bar wipes away.
  const card = (s) => el('div', { class: `card-up c${s.p}` }, el('p', {}, `${s.joint ? 'Joint ' : ''}${ordinal[s.p]} place`), el('strong', {}, s.t.name, el('i', { 'aria-hidden': 'true' })), el('span', {}, el('b', { class: 'num' }, '0'), ' points'));
  const land = (s) => {
    stage.classList.remove('showing', 'flash');
    const a = s.card.getBoundingClientRect(), b = s.node.querySelector('.who').getBoundingClientRect();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) s.card.remove();
    else {
      const x = b.x + b.width / 2 - a.x - a.width / 2, y = b.y + b.height / 2 - a.y - a.height / 2;
      s.card.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${x}px, ${y}px) scale(.3)`, opacity: 0 }], { duration: 750, easing: 'cubic-bezier(.6, 0, .3, 1)', fill: 'forwards' }).onfinish = () => s.card.remove();
    }
    lift(s);
  };
  const win = () => { const w = top.filter((t) => place(t) === 1); return w.length > 1 ? `Joint winners: ${w.map((t) => t.name).join(' and ')}` : `Winner: ${w[0].name}`; };
  const done = () => { stage.classList.remove('playing'); later.hidden = false; skip.hidden = true; again.hidden = false; };
  function end() {
    stop();
    spots.forEach((s) => lift(s));
    stage.classList.add('won');
    line.textContent = win();
    done();
  }
  function play() {
    stop();
    stage.classList.remove('won');
    stage.classList.add('playing');
    spots.forEach((s) => { s.node.classList.remove('up'); s.score.textContent = '0'; });
    later.hidden = true;
    skip.hidden = false;
    again.hidden = true;
    line.textContent = 'Who kept the client’s secrets best?';
    scrollTo(0, 0);
    let t = 1800;
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    for (const [i, s] of [...spots.entries()].reverse()) {
      const first = !i, open = first ? 3000 : 1700, fly = first ? 6200 : 3800;
      at(t, () => { line.textContent = first ? 'And the winner is...' : ''; s.card = card(s); stage.append(s.card); stage.classList.add('showing'); });
      at(t + open, () => { s.card.classList.add('open'); countUp(s.card.querySelector('.num'), s.t.total); if (first) { stage.classList.add('won', 'flash'); line.textContent = win(); } });
      at(t + fly, () => land(s));
      t += first ? 8200 : 5000;
    }
    at(t, done);
  }
  if (live) play(); else end();
  return [stage, later];
}

function bar(t) {
  const fill = el('i');
  fill.style.width = t.total / 2.2 + '%';
  return el('li', {}, fill, el('span', {}, t.name), el('b', {}, String(t.total)));
}

function draw(s) {
  clock(s.left);
  $('team').textContent = s.phase === 'lobby' || s.phase === 'reveal' ? `Teams: ${s.teams}` : `${s.ready} of ${s.teams} teams done`;
  const sig = JSON.stringify([s.phase, s.list, s.board, s.caught]);
  if (sig === last || Date.now() < armed) return;
  last = sig;
  timers.forEach(clearTimeout);
  timers = [];
  const [title, text, next] = info[s.phase];
  const teams = el('ul', { class: 'teams' }, s.list.map((t) => {
    const x = sure('×', 'Remove?', () => act('remove', { id: t.id }));
    x.setAttribute('aria-label', 'Remove ' + t.name);
    return el('li', { class: t.ready ? 'on' : '' }, (t.ready ? '✓ ' : '') + t.name, s.phase === 'hunt' && !t.ready ? el('small', {}, `${t.at} of ${s.rounds}`) : null, x);
  }));
  let body = teams;
  if (s.phase === 'lobby') body = el('div', { class: 'two' }, qr(), el('div', {}, s.list.length ? teams : el('p', { class: 'lead' }, 'Waiting for the first team…')));
  if (s.phase === 'hunt') body = [el('div', { class: 'card total', role: 'status' }, el('b', {}, String(s.caught)), 'leaks caught by the room'), teams];
  if (s.phase === 'reveal') body = [el('ol', { class: 'board' }, s.board.slice(0, 10).map(bar)), s.board.length > 10 ? el('p', {}, `Top 10 of ${s.board.length}. Everyone else can see their place on their phone.`) : null, compare(s.answers), facts(s.answers)];
  const foot = el('div', { class: 'foot' },
      next ? el('button', { class: 'main', onclick: () => act('next', { from: s.phase }) }, next) : null,
      s.left != null ? el('button', { onclick: () => act('more') }, 'Add 30 seconds') : null,
      sure('Reset game', 'Delete all teams and scores?', () => act('reset')),
      el('span', { id: 'msg', class: 'err', role: 'alert' }));
  if (s.phase !== 'reveal') return show(hero(s.phase, title, text), body, foot);
  document.body.dataset.phase = 'reveal';
  show(finale(s.board, s.hold, body, foot));
}

let busy = false;
async function poll() {
  if (!key || busy) return;
  busy = true;
  try {
    draw(await api('host', key));
    $('net').hidden = true;
    pinStore(key);
  } catch (x) {
    if (x.status === 401) { key = null; pinStore(null); login(x.message); } else $('net').hidden = false;
  }
  busy = false;
}
if (key) poll(); else login();
setInterval(poll, 2500);
