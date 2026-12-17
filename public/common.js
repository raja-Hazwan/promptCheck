// Builds elements with text only, so nothing a team types is ever treated as HTML.
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k in n) n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.flat(Infinity).filter((x) => x != null));
  return n;
}
export const $ = (id) => document.getElementById(id);
export const show = (...kids) => $('app').replaceChildren(...kids.flat(Infinity).filter(Boolean));

export async function api(path, key, body) {
  const r = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: 'Bearer ' + (key ?? ''), ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const d = await r.json();
  if (!r.ok) throw Object.assign(new Error(d.error), { status: r.status });
  return d;
}

const keep = (area) => ({
  get: (k) => { try { return window[area].getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? window[area].removeItem(k) : window[area].setItem(k, v); } catch { /* private mode */ } },
});
export const device = keep('localStorage'), tab = keep('sessionStorage');

// Coloured banner at the top of every screen. The colours come from body[data-phase] in style.css.
const rounds = ['clean', 'prompt', 'hunt'];
export function hero(phase, title, text, ...more) {
  document.body.dataset.phase = phase;
  const now = rounds.indexOf(phase);
  return el('section', { class: 'hero' }, el('div', {},
    now < 0 ? null : el('p', { class: 'steps' }, rounds.map((r, i) => el('span', { class: i < now ? 'past' : i === now ? 'now' : '' }, i < now ? '✓' : String(i + 1)))),
    el('h1', {}, title), text ? el('p', { class: 'lead' }, text) : null, more), el('img', { src: `/${phase}.svg`, alt: '', class: now < 0 ? '' : 'wide' }));
}

let end = null;
export function clock(left) { end = left == null ? null : Date.now() + left * 1000; tick(); }
function tick() {
  const s = end == null ? null : Math.max(0, Math.round((end - Date.now()) / 1000));
  $('clock').textContent = s == null ? '' : s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'Time’s up';
  $('clock').classList.toggle('low', s != null && s <= 20);
}
setInterval(tick, 500);

export const compare = (a) => el('div', { class: 'two' },
  el('section', { class: 'card bad' }, el('h2', {}, '✗ Wrong'), el('p', {}, a.wrong)),
  el('section', { class: 'card good' }, el('h2', {}, '✓ Right'), el('p', {}, a.right)));

export const facts = (a) => el('section', { class: 'card' }, el('h2', {}, 'The four checks'), el('ol', {},
  el('li', {}, el('b', {}, 'Classify: '), `the report as received is ${a.cls}. It holds an IC number and a password.`),
  el('li', {}, el('b', {}, 'Approved tool: '), a.tool + '. Remove Restricted data first.'),
  el('li', {}, el('b', {}, 'Share the minimum: '), 'describe the task and leave blanks for names and figures. Never attach files with personal data, passwords or keys.'),
  el('li', {}, el('b', {}, 'Record the evidence: '), a.log.join(', ') + '.')));
