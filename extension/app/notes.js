import { clock } from '../core/meeting.js';
import { minutes } from '../core/minutes.js';
import { markdown, toNotion, day } from '../core/export.js';
import { language } from './languages.js';
import { meetings, save, remove, settings, change } from './store.js';
import { writer } from './writer.js';
import { $, el, colour, copy } from './ui.js';

let all = [], m = null, busy = '', word = null;
const name = who => m.names[who] || 'Someone', people = () => [...new Set(m.lines.map(l => name(l.who)))];
const whole = () => ({ title: m.title, startedAt: m.startedAt, secs: m.secs, people: people(), minutes: m.minutes, lines: m.lines, name });
const say = (text, bad = false, link = '') => { word = text ? { text, bad, link } : null; draw(); };

async function load() {
  all = await meetings(); const id = location.hash.slice(1); m = all.find(x => x.id === id) || all[0] || null; word = m?.broke ? { text: 'The recording stopped early: ' + m.broke, bad: true } : m && !m.done ? { text: 'This meeting is still running, or Chrome was closed before it ended.' } : null; side(); draw();
}
function side() { $('#list').replaceChildren(...all.map(x => el('li', {}, el('a', { href: '#' + x.id, 'aria-current': x === m ? 'page' : null }, el('b', {}, x.title), el('span', { class: 'small' }, `${day(x.startedAt)}, ${Math.max(1, Math.round(x.secs / 60))} min`))))); }
const jump = i => { const li = $('#talk').children[i - 1]; if (!li) return; li.scrollIntoView({ block: 'center' }); li.classList.add('flash'); setTimeout(() => li.classList.remove('flash'), 1800); };

function draw() {
  if (!m) { $('#one').replaceChildren(el('div', { class: 'empty' }, el('h1', {}, 'No meetings yet'), el('p', {}, 'Open a meeting in Google Meet, Zoom or Teams in Chrome, click the Talkbraid icon on that tab, and press Start in the side panel.'))); return; }
  document.title = m.title + ' \u2013 Talkbraid'; const at = i => m.lines[i - 1] && el('button', { class: 'at', title: 'Show this place in the transcript', onclick: () => jump(i) }, clock(m.lines[i - 1].start)), x = m.minutes;
  const list = (title, items, row) => items.length ? el('section', {}, el('h2', {}, title), el('ul', {}, items.map(row))) : null, plain = p => el('li', { class: 'dot' }, el('span', {}, p.text), at(p.line));
  $('#one').replaceChildren(el('div', { class: 'top' },
    el('input', { type: 'text', id: 'title', value: m.title, 'aria-label': 'Title of the meeting', onchange: async e => { m.title = e.target.value.trim() || 'Meeting'; await save(m); side(); } }),
    el('p', { class: 'small' }, `${day(m.startedAt)}, ${Math.max(1, Math.round(m.secs / 60))} min, ${language(m.lang).label}. ${people().join(', ')}`),
    el('div', { class: 'row' },
      el('button', { class: x ? '' : 'main', disabled: !!busy || !m.lines.length, onclick: write }, busy === 'write' ? 'Writing\u2026' : x ? 'Write the minutes again' : 'Write the minutes'),
      el('button', { class: x ? 'main' : '', disabled: !!busy || !m.lines.length, onclick: notion }, busy === 'notion' ? 'Saving\u2026' : m.notion ? 'Save to Notion again' : 'Save to Notion'),
      el('button', { onclick: e => copy(markdown(whole()), e.target) }, 'Copy as text'), el('button', { onclick: download }, 'Download'), el('button', { class: 'plain', onclick: drop }, 'Delete')),
    word ? el('p', { class: 'say' + (word.bad ? ' bad' : ''), role: 'status' }, word.text, word.link ? [' ', el('a', { href: word.link, target: '_blank', rel: 'noreferrer' }, 'Open the page in Notion')] : /in Settings/.test(word.text) ? [' ', el('a', { href: 'settings.html' }, 'Open Settings')] : null) : null),
  x ? el('div', { class: 'minutes' }, el('section', {}, el('h2', {}, 'Summary'), el('p', {}, x.summary)),
    list('To do', x.todos, t => el('li', {}, el('input', { type: 'checkbox', checked: !!t.done, 'aria-label': t.text, onchange: async e => { t.done = e.target.checked; await save(m); } }), el('span', {}, t.who ? el('b', {}, t.who + ': ') : null, t.text, t.due ? ` (${t.due})` : ''), at(t.line))),
    list('Decisions', x.decisions, plain), list('What was discussed', x.points, plain), list('Still open', x.questions, plain), el('p', { class: 'small' }, 'Written by AI from the transcript. Press a time to check it against what was said.')) : null,
  el('ol', { id: 'talk', class: 'talk', 'aria-label': 'Transcript' }, m.lines.map((l, i) => el('li', { class: m.lines[i - 1]?.who === l.who ? '' : 'new', style: `--c:${colour(l.who)}` }, el('div', { class: 'who' }, el('button', { title: 'Change this name', onclick: () => rename(l.who) }, name(l.who)), el('time', {}, clock(l.start))), l.text))));
}
function rename(who) { const d = $('#who'), i = $('#whoname'); i.value = /^(Speaker \d+|Someone)$/.test(name(who)) ? '' : name(who); d.onclose = async () => { const v = i.value.trim(); if (d.returnValue !== 'ok' || !v) return; m.names[who] = v; await save(m); draw(); }; d.returnValue = ''; d.showModal(); i.focus(); }
$('#whono').onclick = () => $('#who').close('');

async function write() {
  busy = 'write'; say('Reading the transcript\u2026'); const mine = m;
  try { const set = await settings(), w = await writer(set, m.lang.split(/[-_]/)[0], t => { if (m === mine) say(t); });
    const out = await minutes(m.lines, name, w.ask, { limit: w.limit, language: language(m.lang).label, step: (i, n) => { if (n > 1 && m === mine) say(i < n ? `Reading part ${i + 1} of ${n}\u2026` : 'Putting the parts together\u2026'); } });
    mine.minutes = out; if (out.title && mine.title === mine.tabTitle) mine.title = out.title; await save(mine); busy = ''; if (m === mine) { side(); say(''); } return true;
  } catch (e) { busy = ''; if (m === mine) say(e.message, true); return false; }
}
async function notion() {
  const set = await settings(); if (!set.notion || !set.page) return say('Connect your Notion in Settings first.', true); busy = 'notion'; say('Making the page\u2026');
  try { m.notion = await toNotion({ token: set.notion, page: set.page, meeting: whole() }); await save(m); busy = ''; say(m.minutes ? 'Saved to Notion.' : 'The transcript is in Notion. The minutes were not written yet.', false, m.notion); } catch (e) { busy = ''; if (e.url) m.notion = e.url; say(e.message, true, e.url); }
}
function download() { const a = el('a', { href: URL.createObjectURL(new Blob([markdown(whole())], { type: 'text/markdown' })), download: m.title.replace(/[^\p{L}\p{N}\p{M} _-]+/gu, '').trim().slice(0, 80) + '.md' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
async function drop() { if (!confirm('Delete this meeting from this computer? A page in Notion stays.')) return; await remove(m.id); history.replaceState(null, '', '#'); load(); }

addEventListener('hashchange', load); new BroadcastChannel('talkbraid').onmessage = ({ data }) => { if (data.type === 'state' && !data.on && !busy) load(); };
await load();
// The user can ask for this once in Settings: right after a meeting, write the minutes and save them.
if (m?.done && !m.minutes && !m.broke && Date.now() - m.startedAt - m.secs * 1000 < 180000 && (await settings()).auto && await write()) await notion();
