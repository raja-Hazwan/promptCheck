// Round 2 looks like an AI chat, but every reply is scripted: nothing typed here goes to an AI.
import { el } from './common.js';

const [START, CLS, TOOL, FILL, FILES, SEND, LOG] = [0, 1, 2, 3, 7, 8, 9];

// s: what the server sent. draft: this team's answers. change: saves them. foot: the bar at the bottom of the screen.
export function chat(s, draft, change, foot) {
  let edit = null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const done = foot.querySelector('#done'), composer = el('div', { class: 'composer' });
  const thread = el('div', { class: 'thread' }), tool = el('span');
  const story = el('details', { class: 'card story' }, el('summary', {}, s.brief.title), s.brief.lines.map((l) => el('p', {}, l)));
  const root = el('div', { class: 'chat' }, story, el('div', { class: 'chat-head' }, el('b', {}, 'Practice assistant'), tool), thread);
  foot.prepend(composer);

  const bot = (...kids) => el('div', { class: 'msg bot', tabIndex: -1 }, kids);
  const ask = (n) => ({ [CLS]: 'Hi, I can help with the incident summary. First, what class is this case, as you received it?', [TOOL]: 'Which AI tool will you use for this?', [FILES]: 'Which files should I look at? Look inside first, then attach only what is safe to share.', [SEND]: 'Here is your prompt. Check it well: you cannot take it back after you send it.', [LOG]: 'What will you save in the usage log? Choose all that apply.' })[n] ?? s.questions[n - FILL];
  const named = () => s.files.filter((f) => draft.files.includes(f.id)).map((f) => f.name);
  const answer = (n) => (n === CLS ? s.classes[draft.cls] : n === TOOL ? s.tools[draft.tool] : n === FILES ? named().join(', ') || 'No files attached' : draft.fills[n - FILL]) || '…';
  const prompt = () => s.parts.flatMap((p, i) => (i < draft.fills.length ? [p, el('mark', {}, draft.fills[i].trim().replace(/[.\s]+$/, '') || '…')] : [p]));
  const sentCard = () => [el('p', {}, prompt()), named().length ? el('ul', { class: 'clips' }, named().map((n) => el('li', {}, n))) : null];

  // Goes to the next question, or back to where the team was before it changed an earlier answer.
  function next(p = {}) {
    if (edit == null) p.step = draft.step + 1;
    edit = null;
    change(p, 200);
    if (calm || p.step == null) return paint();
    paint(true);
    setTimeout(() => { if (root.isConnected) paint(); }, p.step === LOG ? 1300 : 550);
  }

  const choose = (opts, k) => el('div', { class: 'replies' }, opts.map((o, i) => el('button', { 'aria-pressed': String(draft[k] === i), onclick: () => next({ [k]: i }) }, o)));

  function logs() {
    return el('div', { class: 'replies' }, s.logs.map((o, i) => el('button', {
      'aria-pressed': String(draft.log.includes(i)),
      onclick: (e) => {
        change({ log: draft.log.includes(i) ? draft.log.filter((x) => x !== i) : [...draft.log, i] }, 200);
        e.currentTarget.setAttribute('aria-pressed', String(draft.log.includes(i)));
      },
    }, o)));
  }

  function inside(f) {
    if (!f.rows) return el('pre', {}, f.text);
    const [top, ...rest] = f.rows;
    return el('div', { class: 'sheet' }, el('table', {}, el('thead', {}, el('tr', {}, top.map((c) => el('th', {}, c)))), el('tbody', {}, rest.map((r) => el('tr', {}, r.map((c) => el('td', {}, c)))))));
  }

  // Attach with the button on each file, or drag a file to the box at the bottom.
  function picker() {
    const list = el('span'), go = el('button', { class: 'main', onclick: () => next() });
    const box = el('div', { class: 'drop' }, list);
    const cards = s.files.map((f) => {
      const b = el('button', { onclick: () => set(f.id, !draft.files.includes(f.id)) });
      const card = el('div', { class: 'file', draggable: true, ondragstart: (e) => { e.dataTransfer.setData('text/plain', f.id); e.dataTransfer.effectAllowed = 'copy'; } },
        el('i', { 'aria-hidden': 'true' }, f.name.split('.').pop()), el('div', { class: 'file-name' }, el('b', {}, f.name), el('small', {}, f.about)), b, el('details', {}, el('summary', {}, 'Look inside'), inside(f)));
      return { f, b, card };
    });
    const show = () => {
      for (const { f, b, card } of cards) {
        const on = draft.files.includes(f.id);
        b.textContent = on ? 'Remove' : 'Attach';
        b.setAttribute('aria-label', `${b.textContent} ${f.name}`);
        card.classList.toggle('on', on);
      }
      const n = draft.files.length;
      list.textContent = n ? `${n} attached: ${named().join(', ')}` : 'Attach files, or drop them here';
      go.textContent = n ? 'Continue' : 'No files';
    };
    const set = (id, on) => { change({ files: on ? [...new Set([...draft.files, id])] : draft.files.filter((x) => x !== id) }, 200); show(); };
    box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('over'); });
    box.addEventListener('dragleave', () => box.classList.remove('over'));
    box.addEventListener('drop', (e) => {
      e.preventDefault();
      box.classList.remove('over');
      const id = e.dataTransfer.getData('text/plain');
      if (s.files.some((f) => f.id === id)) set(id, true); // real files from the computer are ignored
    });
    show();
    composer.replaceChildren(box, go);
    return el('div', { class: 'files' }, cards.map((c) => c.card));
  }

  function typeBox(i) {
    const send = el('button', { class: 'main', onclick: () => go() }, 'Reply');
    const box = el('input', {
      id: 'reply', maxLength: 160, value: draft.fills[i], autocomplete: 'off', enterKeyHint: 'send', placeholder: 'Type your reply',
      oninput: () => { draft.fills[i] = box.value; send.disabled = !box.value.trim(); change({}, 600); },
      onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) go(); },
    });
    box.setAttribute('aria-label', s.questions[i]);
    const go = () => { if (box.value.trim()) next(); };
    send.disabled = !box.value.trim();
    composer.replaceChildren(box, send);
    return box;
  }

  function paint(typing = false) {
    const step = draft.step, now = edit ?? step, sent = step > SEND, out = [];
    composer.replaceChildren();
    done.hidden = typing || step !== LOG;
    tool.textContent = draft.tool == null ? '' : s.tools[draft.tool];
    story.open = step === START;
    let focus = null, at = null;
    for (let n = CLS; n <= step; n++) {
      if (typing && n === step) break;
      if (n === LOG) out.push(bot(el('p', {}, s.reply)));
      const q = bot(el('p', {}, ask(n)));
      out.push(q);
      if (n === now) {
        at = focus = q;
        if (n === CLS) out.push(choose(s.classes, 'cls'));
        else if (n === TOOL) out.push(choose(s.tools, 'tool'));
        else if (n === FILES) out.push(picker());
        else if (n === LOG) out.push(logs());
        else if (n === SEND) {
          out.push(el('div', { class: 'msg me draft' }, sentCard()));
          composer.append(el('button', { class: 'main', onclick: () => next() }, 'Send prompt'));
        } else focus = typeBox(n - FILL);
      } else if (n === SEND && sent) out.push(el('div', { class: 'msg me' }, sentCard()));
      else if (n < step) {
        const text = answer(n);
        out.push(sent ? el('div', { class: 'msg me' }, text) : el('button', { class: 'msg me', onclick: () => { edit = n; paint(); } }, text, el('small', {}, 'Change')));
      }
    }
    if (typing) out.push(at = el('div', { class: 'msg bot typing', role: 'status', 'aria-label': 'The assistant is typing' }, el('i'), el('i'), el('i')));
    if (step === START) composer.append(el('button', { class: 'main', onclick: () => next() }, 'Open the chat'));
    thread.replaceChildren(...out);
    if (!root.isConnected || !at) return;
    focus?.focus({ preventScroll: true });
    at.scrollIntoView({ block: at === focus || typing ? 'start' : 'center', behavior: calm ? 'auto' : 'smooth' });
  }
  paint();
  return root;
}
