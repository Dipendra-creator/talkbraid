import { clock } from '../core/meeting.js';
import { LANGUAGES, guess } from './languages.js';
import { settings, change } from './store.js';
import { $, el, colour, ask } from './ui.js';

const SAY = 'Hi everyone, I am using Talkbraid to write down this meeting. The sound is turned into text on my computer and is not kept. Tell me if you would rather not be written down.';
let set = await settings(), tab = null, shown = [], stick = true;

for (const l of LANGUAGES) $('#lang').append(el('option', { value: l.code }, l.label));
$('#lang').value = set.lang || guess(); $('#how').value = set.how;

async function look() {
  tab = (await chrome.storage.session.get('tab')).tab || null;
  $('#tab').textContent = $('#how').value === 'room' ? 'Put the computer where it can hear everyone.' : tab ? `Tab: ${tab.title}` : 'Go to the meeting tab and click the Talkbraid icon there.';
  const mic = await navigator.permissions.query({ name: 'microphone' }).catch(() => ({ state: 'prompt' }));
  $('#mic').hidden = mic.state === 'granted'; mic.onchange = look;
  $('#start').disabled = mic.state !== 'granted' || !$('#told').checked || ($('#how').value === 'tab' && !tab);
}
chrome.storage.onChanged.addListener((c, area) => { if (area === 'session' && c.tab) { $('#why').textContent = ''; $('#told').checked = false; look(); } });
for (const id of ['#lang', '#how', '#told']) $(id).addEventListener('change', async () => { set = await change({ lang: $('#lang').value, how: $('#how').value }); look(); });
$('#allow').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('app/mic.html') });
$('#say').onclick = async () => { await navigator.clipboard.writeText(SAY); $('#say').textContent = 'Copied. Paste it in the meeting chat.'; };
$('#start').onclick = async () => {
  $('#start').disabled = true; $('#why').textContent = '';
  try { await ask('background', 'start', { tab, lang: $('#lang').value, how: $('#how').value, me: set.me || 'You', light: navigator.hardwareConcurrency <= 4 }); } catch (e) { $('#why').textContent = e.message; }
  look();
};
$('#stop').onclick = () => ask('listen', 'stop'); $('#mute').onclick = () => ask('listen', 'mute', { on: $('#mute').getAttribute('aria-pressed') !== 'true' });
$('#down').onclick = () => { stick = true; bottom(); };
addEventListener('scroll', () => { stick = innerHeight + scrollY > document.body.scrollHeight - 60; if (stick) $('#down').hidden = true; });
const bottom = () => { if (stick) scrollTo(0, document.body.scrollHeight); else $('#down').hidden = false; };

// The list is redrawn from the first line that changed, so the reader's place and focus stay.
function draw(s) {
  $('#before').hidden = s.on; $('#during').hidden = !s.on; if (!s.on) { shown = []; $('#talk').replaceChildren(); if (s.note) $('#why').textContent = s.note; $('#told').checked = false; look(); return; }
  tick(s); $('#rec').querySelector('b').textContent = s.phase === 'saving' ? 'Saving' : 'Listening'; $('#stop').disabled = s.phase === 'saving';
  $('#mute').hidden = !s.mic; $('#mute').setAttribute('aria-pressed', s.muted); $('#mute').textContent = s.muted ? 'My mic is paused' : 'Pause my mic';
  note = s.phase !== 'on' ? s.note : s.voices ? '' : 'The voices cannot be told apart in this meeting. The transcript goes on without names.'; notes(s.lag);
  const rows = s.lines.map((l, i) => ({ key: [l.who, s.names[l.who], l.text, l.start].join('|'), l, name: s.names[l.who], same: s.lines[i - 1]?.who === l.who }));
  let k = 0; while (k < rows.length && k < shown.length && rows[k].key === shown[k]) k++;
  const list = $('#talk'); while (list.children.length > k) list.lastChild.remove();
  for (const { l, name, same } of rows.slice(k)) list.append(el('li', { style: `--c:${colour(l.who)}`, class: same ? '' : 'new' }, el('div', { class: 'who' }, el('span', {}, name), el('time', {}, clock(l.start))), l.text));
  for (const v of s.live) list.append(el('li', { class: 'live new', style: `--c:${v.track === 'me' ? colour('me:0') : '#a7a0c4'}` }, v.text));
  shown = rows.map(r => r.key); if (!s.lines.length && !s.live.length && s.phase === 'on') list.append(el('li', { class: 'live', style: '--c:transparent' }, 'Words appear here as soon as someone speaks.')); bottom();
}
let note = ''; const notes = lag => { const t = note || (lag > 12 ? `This computer is ${Math.round(lag)} seconds behind. Nothing is lost; it catches up in the pauses.` : ''); $('#note').textContent = t; $('#note').hidden = !t; };
const tick = s => { $('#secs').textContent = clock(s.secs); };
new BroadcastChannel('talkbraid').onmessage = ({ data: m }) => { if (m.type === 'state') draw(m); else if (m.type === 'tick') { tick(m); notes(m.lag); } };
draw((await ask('listen', 'state').catch(() => null)) || { on: false }); // no answer: nothing is running
