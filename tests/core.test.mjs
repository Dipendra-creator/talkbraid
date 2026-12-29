import test from 'node:test'; import assert from 'node:assert/strict';
import { fbank } from '../extension/core/fbank.js';
import { group } from '../extension/core/group.js';
import { Voices, RATE } from '../extension/core/voices.js';
import { Meeting, clock } from '../extension/core/meeting.js';
import { minutes, read, script } from '../extension/core/minutes.js';
import { chat, names } from '../extension/core/models.js';
import { markdown, notionBlocks, toNotion, pageId } from '../extension/core/export.js';

const words = (text, start, each = 0.4) => text.split(' ').map((t, i) => ({ text: t, start: start + i * each, end: start + (i + 1) * each - 0.05 }));
const commit = (...a) => [{ type: 'commit', words: words(...a) }];
const reply = (status, body, headers = {}) => ({ ok: status < 300, status, headers: { get: k => headers[k] ?? null }, json: async () => body });

test('fbank: a tone lands in its own band and every band has mean zero', () => {
  const n = RATE, x = Float32Array.from({ length: n }, (_, i) => (i > n / 2 ? 0.5 : 0) * Math.sin(2 * Math.PI * 1000 * i / RATE)), f = fbank(x);
  assert.equal(f.frames, 98); const last = f.data.subarray(90 * 80, 91 * 80); const top = last.indexOf(Math.max(...last));
  const mel = v => 1127 * Math.log(1 + v / 700), at = (mel(1000) - mel(20)) / ((mel(8000) - mel(20)) / 81) - 1; assert.ok(Math.abs(top - at) <= 1.5, `${top} is not near ${at}`);
  for (let b = 0; b < 80; b += 13) { let s = 0; for (let k = 0; k < f.frames; k++) s += f.data[k * 80 + b]; assert.ok(Math.abs(s / f.frames) < 1e-3); }
  assert.equal(fbank(new Float32Array(100)).frames, 0);
});
test('group: joins what is alike and never what must stay apart', () => {
  const v = [[1, 0], [0.99, 0.14], [0, 1], [0.1, 0.99]].map(x => Float32Array.from(x)), w = [1, 1, 1, 1];
  const g = group(v, w, { near: 0.6 }); assert.equal(g[0], g[1]); assert.equal(g[2], g[3]); assert.notEqual(g[0], g[2]);
  const h = group(v, w, { near: 0.6, apart: (a, b) => a === 0 && b === 1 }); assert.notEqual(h[0], h[1]);
});
test('voices: keeps numbers over windows and answers who spoke when', async () => {
  // Pretend models: the level of the sound says who speaks (0.1 or 0.3).
  const level = x => { let s = 0; for (const q of x) s += Math.abs(q); return s / x.length; };
  const v = new Voices({ near: 0.6, async turns(pcm) { const frames = 500, per = pcm.length / frames, data = new Float32Array(frames * 7).fill(-9); for (let f = 0; f < frames; f++) { const l = level(pcm.subarray(f * per, (f + 1) * per)); data[f * 7 + (l < 0.05 ? 0 : l < 0.2 ? 1 : 2)] = 0; } return { data, frames, classes: 7 }; }, async voice(x) { return level(x) < 0.2 ? [1, 0, 0.1] : [0, 1, 0.1]; } });
  const turns = [[0, 4, 0.1], [4, 9, 0.3], [9, 9.5, 0], [9.5, 16, 0.1], [16, 23, 0.3]], x = new Float32Array(23 * RATE); for (const [a, b, l] of turns) x.fill(l, a * RATE, b * RATE);
  for (let o = 0; o < x.length; o += 640) await v.push(x.subarray(o, o + 640)); await v.finish();
  assert.equal(v.count, 2); const [a, b] = [v.who(1, 2), v.who(5, 6)]; assert.notEqual(a, b); assert.equal(v.who(11, 12), a); assert.equal(v.who(18, 19), b); assert.equal(v.who(21, 22.9), b); assert.equal(v.who(9.1, 9.3), -1);
});
const fake = (...spans) => ({ who: (a, b) => { const m = (a + b) / 2; return spans.find(s => m >= s[0] && m < s[1])?.[2] ?? -1; } });
test('meeting: cuts a sentence where the voice changes, ignores a stray word', () => {
  const m = new Meeting({ tracks: [{ id: 'them', many: true }] }); m.hear('them', commit('one two three four five six seven eight.', 0));
  assert.deepEqual(m.lines({ them: fake([0, 1.6, 0], [1.6, 9, 1]) }).map(l => [l.who, l.text]), [['them:0', 'one two three four'], ['them:1', 'five six seven eight.']]);
  assert.equal(m.lines({ them: fake([0, 1.2, 0], [1.2, 1.6, 1], [1.6, 9, 0]) }).length, 1); assert.equal(m.name('them:1'), 'Speaker 2'); assert.equal(m.lines()[0].who, 'them:-1');
});
test('meeting: two tracks come out in order of time, and an echo is dropped', () => {
  const m = new Meeting({ tracks: [{ id: 'me', name: 'Dev' }, { id: 'them', many: true }] }), v = { them: fake([0, 99, 0]) };
  m.hear('them', commit('We ship the new release on Friday then.', 0)); m.hear('me', commit('we ship the new release on friday then', 0.3)); m.hear('me', commit('Yes, I will write the notes.', 5));
  assert.deepEqual(m.lines(v).map(l => m.name(l.who) + ': ' + l.text), ['Speaker 1: We ship the new release on Friday then.', 'Dev: Yes, I will write the notes.']);
  m.hear('me', [{ type: 'partial', open: [{ text: 'and' }], tail: [{ text: 'then' }] }]); assert.equal(m.track('me').live, 'and then');
});
test('meeting: works without spaces between words and joins Hindi sentences', () => {
  const m = new Meeting({ tracks: [{ id: 'room', many: true }] }); m.hear('room', [{ type: 'commit', words: [{ text: '\u4eca\u5929', start: 0, end: 1, join: true }, { text: '\u5462\u3002', start: 1, end: 2, join: true }] }]); assert.equal(m.lines()[0].text, '\u4eca\u5929\u5462\u3002');
});
test('meeting: a voice takes the name the page showed over it, only when it is clear', () => {
  const m = new Meeting({ tracks: [{ id: 'them', many: true }] }), v = fake([0, 10, 0], [10, 20, 1], [20, 30, 2]);
  m.hints.push({ name: 'Asha', from: 0, to: 9 }, { name: 'Ravi', from: 9, to: 19 }, { name: 'Asha', from: 20, to: 25 }, { name: 'Ravi', from: 25, to: 30 }); assert.deepEqual(m.suggest(v), { 0: 'Asha', 1: 'Ravi' });
});
test('clock', () => { assert.equal(clock(5), '00:05'); assert.equal(clock(3725), '1:02:05'); });

const lines = Array.from({ length: 30 }, (_, i) => ({ who: 'them:' + i % 2, start: i * 10, end: i * 10 + 8, text: 'Sentence number ' + (i + 1) + ' about the plan.' })), name = w => (w === 'them:0' ? 'Asha' : 'Ravi');
const part = l => JSON.stringify({ title: 'T', summary: 'S', points: [{ text: 'p' + l, line: l }], decisions: [], todos: [{ text: 'do it', who: 'Asha', due: '', line: l }], questions: [] });
test('minutes: a long meeting goes through in parts that are joined at the end', async () => {
  const seen = [], out = await minutes(lines, name, async (sys, user, schema) => { seen.push({ sys, user }); assert.equal(schema.type, 'object'); return 'Here you go:\n```json\n' + part(seen.length) + '\n```'; }, { limit: 700, language: 'English' });
  assert.ok(seen.length > 3); assert.match(seen[0].user, /\[1\] 00:00 Asha: Sentence number 1/); assert.match(seen.at(-1).sys, /Join them into one/); assert.equal(out.points.length, 1);
  const sent = seen.map(s => s.user).join('\n'); for (let i = 1; i <= 30; i++) assert.ok(sent.includes(`[${i}] `)); assert.equal(script(lines, name).length, 30);
});
test('minutes: a point without a real line is dropped, a broken answer is an error', async () => {
  const m = read('{"title":"x","points":[{"text":"real","line":2},{"text":"made up","line":99},{"text":"none"},{"text":"","line":1}],"todos":[{"text":"a","line":"3"}]}', 5);
  assert.deepEqual(m.points, [{ text: 'real', line: 2 }]); assert.deepEqual(m.todos, [{ text: 'a', line: 3, who: '', due: '' }]); assert.deepEqual(m.decisions, []); assert.throws(() => read('Sorry, I cannot.', 5), /expected form/); await assert.rejects(minutes([], name, null), /nothing/);
});
test('models: asks with a schema, and without one when the service refuses it', async () => {
  const calls = []; const ask = chat({ base: 'http://x/v1/', key: 'k', model: 'm' }, async (u, o) => { calls.push([u, JSON.parse(o.body), o.headers]); return calls.length === 1 ? reply(400, {}) : reply(200, { choices: [{ message: { content: 'ok' } }] }); });
  assert.equal(await ask('s', 'u', { type: 'object' }), 'ok'); assert.equal(calls[0][0], 'http://x/v1/chat/completions'); assert.ok(calls[0][1].response_format); assert.ok(!calls[1][1].response_format); assert.equal(calls[1][2].authorization, 'Bearer k');
  await assert.rejects(chat({ base: 'http://x', model: 'm' }, async () => reply(401, { error: { message: 'bad key' } }))('s', 'u', {}), /refused the key \(401\)\. bad key/); assert.deepEqual(await names({ base: 'http://x' }, async () => reply(200, { data: [{ id: 'models/b' }, { id: 'a' }] })), ['a', 'b']);
});
const meeting = { title: 'Plan', startedAt: Date.UTC(2026, 11, 29, 10), secs: 300, people: ['Asha', 'Ravi'], minutes: read(part(2), 30), lines, name };
test('export: markdown and Notion blocks carry the same meeting, within Notion\u2019s limits', () => {
  const md = markdown(meeting); assert.match(md, /- \[ \] Asha: do it \[00:10\]/); assert.match(md, /\*\*Ravi\*\* \[00:10\] Sentence number 2/);
  const b = notionBlocks({ ...meeting, lines: [{ ...lines[0], text: 'word '.repeat(1500) + 'end' }] }), t = b.at(-1).paragraph.rich_text; assert.ok(t.every(x => x.text.content.length <= 2000)); assert.equal(t.slice(2).map(x => x.text.content).join(''), 'word '.repeat(1500) + 'end'); assert.ok(b.some(x => x.type === 'to_do' && x.to_do.checked === false));
});
test('Notion: sends 100 blocks at a time, waits when told to, and is honest about a half-made page', async () => {
  const long = { ...meeting, lines: Array.from({ length: 230 }, (_, i) => ({ ...lines[0], start: i })) }, calls = []; let slow = true;
  const url = await toNotion({ token: 't', page: 'p', meeting: long }, async (u, o) => { if (slow && calls.length === 1) { slow = false; return reply(429, {}, { 'retry-after': '0.01' }); } calls.push([o.method, u, JSON.parse(o.body).children.length]); return reply(200, { id: 'new', url: 'https://notion/new' }); });
  assert.equal(url, 'https://notion/new'); assert.deepEqual(calls.map(c => c[0]), ['POST', 'PATCH', 'PATCH']); assert.ok(calls.every(c => c[2] <= 100)); assert.equal(calls.reduce((s, c) => s + c[2], 0), notionBlocks(long).length); assert.match(calls[1][1], /blocks\/new\/children$/);
  let n = 0; await assert.rejects(toNotion({ token: 't', page: 'p', meeting: long }, async () => (n++ ? reply(500, { message: 'oops' }) : reply(200, { id: 'new', url: 'https://notion/new' }))), e => /part of the transcript is missing/.test(e.message) && e.url === 'https://notion/new');
  await assert.rejects(toNotion({ token: 't', page: 'p', meeting }, async () => reply(404, {})), /add your connection/);
});
test('Notion links', () => {
  const id = '0123456789abcdef0123456789abcdef'; assert.equal(pageId(`https://www.notion.so/me/Meeting-notes-${id}?pvs=4`), id); assert.equal(pageId('01234567-89ab-cdef-0123-456789abcdef'), id); assert.equal(pageId('https://www.notion.so/Notes'), '');
});
