/* global qrcode */
import { el, $, show, api, clock, compare, facts, hero } from './common.js';

let key = null, last = '', armed = 0;
const pinStore = (v) => { try { v == null ? sessionStorage.removeItem('pin') : sessionStorage.setItem('pin', v); } catch { /* private mode */ } };
try { key = sessionStorage.getItem('pin'); } catch { /* private mode */ }

// Phase: title, instruction, label of the button that ends it.
const info = {
  lobby: ['Join the game', 'Scan the code with your phone, or type the address.', 'Start round 1'],
  clean: ['Clean the report', 'Hide what must not go into AI. Keep what AI needs.', 'Start round 2'],
  prompt: ['Write a safe prompt', 'Classify the report, choose the tool, finish the prompt and plan the log.', 'Start round 3'],
  hunt: ['Hunt the leaks', 'Check another team’s prompt for names, clients, systems and secret figures.', 'Show results'],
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

function bar(t) {
  const fill = el('i');
  fill.style.width = t.total / 1.7 + '%';
  return el('li', {}, fill, el('span', {}, t.name), el('b', {}, String(t.total)));
}

function draw(s) {
  clock(s.left);
  $('team').textContent = s.phase === 'lobby' || s.phase === 'reveal' ? `Teams: ${s.teams}` : `${s.ready} of ${s.teams} teams done`;
  const sig = JSON.stringify([s.phase, s.list, s.board]);
  if (sig === last || Date.now() < armed) return;
  last = sig;
  const [title, text, next] = info[s.phase];
  const teams = el('ul', { class: 'teams' }, s.list.map((t) => {
    const x = sure('×', 'Remove?', () => act('remove', { id: t.id }));
    x.setAttribute('aria-label', 'Remove ' + t.name);
    return el('li', { class: t.ready ? 'on' : '' }, (t.ready ? '✓ ' : '') + t.name, x);
  }));
  let body = teams;
  if (s.phase === 'lobby') body = el('div', { class: 'two' }, qr(), el('div', {}, s.list.length ? teams : el('p', { class: 'lead' }, 'Waiting for the first team…')));
  if (s.phase === 'reveal') body = [el('ol', { class: 'board' }, s.board.slice(0, 10).map(bar)), s.board.length > 10 ? el('p', {}, `Top 10 of ${s.board.length}. Everyone else can see their place on their phone.`) : null, compare(s.answers), facts(s.answers)];
  show(hero(s.phase, title, text), body,
    el('div', { class: 'foot' },
      next ? el('button', { class: 'main', onclick: () => act('next', { from: s.phase }) }, next) : null,
      s.left != null ? el('button', { onclick: () => act('more') }, 'Add 30 seconds') : null,
      sure('Reset game', 'Delete all teams and scores?', () => act('reset')),
      el('span', { id: 'msg', class: 'err', role: 'alert' })));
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
