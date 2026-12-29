// The whole extension in a real Chrome: a page plays a meeting, a made-up microphone answers, and the notes have to be right.
// Needs: npm install --no-save puppeteer, and a screen (on a server: xvfb-run). Pictures go to the folder in SHOTS.
import puppeteer from 'puppeteer';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), shots = process.env.SHOTS || path.join(here, '..', 'dist', 'shots'); fs.mkdirSync(shots, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms)), log = (...a) => console.log(new Date().toISOString().slice(14, 19), ...a);
const until = async (what, f, ms = 60000) => { const t = Date.now(); for (;;) { const r = await f().catch(() => null); if (r) return r; if (Date.now() - t > ms) throw new Error('Waited too long for: ' + what); await wait(300); } };
const answer = { title: 'Website launch', summary: 'The website is ready and starts on Monday.', points: [], decisions: [{ text: 'Launch on Monday', line: 2 }], todos: [{ text: 'Write the message', who: 'Speaker 2', due: 'tonight', line: 4 }], questions: [] };
const server = http.createServer((q, r) => {
  r.setHeader('access-control-allow-origin', '*'); r.setHeader('access-control-allow-headers', '*'); r.setHeader('access-control-allow-methods', '*');
  if (q.method === 'OPTIONS') return r.end();
  if (q.url.startsWith('/v1/chat')) { r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] })); }
  if (q.url === '/meeting.wav') { r.setHeader('content-type', 'audio/wav'); return r.end(fs.readFileSync(path.join(here, 'sound/meeting.wav'))); }
  r.setHeader('content-type', 'text/html'); r.end('<!doctype html><title>Weekly plan</title><h1>A meeting</h1><audio id="a" src="/meeting.wav" controls></audio>');
}).listen(0); await new Promise(r => server.once('listening', r)); const home = `http://localhost:${server.address().port}/`;

const browser = await puppeteer.launch({ headless: false, enableExtensions: true, ignoreDefaultArgs: ['--mute-audio'], args: ['--no-sandbox', '--window-size=1400,900', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${path.join(here, 'sound/mic.wav')}%noloop`] });
let failed = null; const errors = [];
try {
  log(await browser.version());
  const ext = await browser.installExtension(path.join(here, '..', 'extension')), base = `chrome-extension://${ext.id ?? ext}/`; log('installed', base);
  browser.on('targetcreated', async t => { if (!t.url().startsWith(base)) return; try { const p = await t.asPage(); p?.on('console', m => { log('[' + t.url().slice(base.length) + ']', m.type(), m.text()); if (m.type() === 'error') errors.push(m.text()); }); p?.on('pageerror', e => { errors.push(String(e)); log('page error', String(e)); }); } catch { /* a worker */ } });
  await browser.defaultBrowserContext().overridePermissions(base.slice(0, -1), ['microphone', 'clipboard-write']).catch(e => log('permissions:', e.message));
  const meet = await browser.newPage(); await meet.goto(home); await meet.bringToFront();
  await ext.triggerAction(meet); log('icon clicked');
  const target = await until('the side panel', async () => browser.targets().find(t => t.url().startsWith(base + 'app/panel.html')), 15000), panel = await target.asPage(); log('side panel open');
  const text = sel => panel.$eval(sel, e => e.textContent).catch(() => '');
  await until('the panel to know the tab', async () => (await text('#tab')).includes('Weekly plan'), 8000);
  await panel.screenshot({ path: path.join(shots, '1-panel.png') }).catch(e => log('no picture:', e.message));
  await panel.select('#lang', 'en'); await panel.$eval('#told', e => e.click()); await until('Start', () => panel.$eval('#start', e => !e.disabled), 8000).catch(async e => { throw new Error(e.message + ' ' + await panel.evaluate(() => navigator.permissions.query({ name: 'microphone' }).then(p => 'microphone: ' + p.state))); });
  await panel.$eval('#start', e => e.click()); log('Start pressed');
  await until('listening', async () => { const why = await text('#why'); if (why) throw Object.assign(new Error(why), { stop: true }); return panel.$eval('#during', e => !e.hidden); }, 20000).catch(async e => { throw new Error(e.message + ' | ' + await text('#why')); });
  await until('the sound', async () => { const why = await text('#why'); if (why) return why; return /speech model|Downloading/.test(await text('#note')) || !(await text('#note')); }, 25000).then(why => { if (typeof why === 'string') throw new Error(why); }, async e => { throw new Error(e.message + ' | ' + await text('#note')); });
  await meet.evaluate(() => document.querySelector('#a').play()); log('meeting plays');
  await until('the speech model', async () => !/Getting|Downloading/.test(await text('#note')), 90000); log('speech model ready');
  assert.equal(await meet.evaluate(() => document.querySelector('#a').paused), false);
  await until('the first words', async () => /website/i.test(await text('#talk')), 60000); log('first words:', (await text('#talk')).slice(0, 120));
  await wait(9000); await panel.screenshot({ path: path.join(shots, '2-live.png') }).catch(e => log('no picture:', e.message));
  await until('the end of the talk', async () => /before Friday/i.test(await text('#talk')) && /before lunch/i.test(await text('#talk')), 90000); await panel.screenshot({ path: path.join(shots, '3-live-end.png') }).catch(() => {});
  await panel.$eval('#stop', e => e.click()); log('Stop pressed');
  const nt = await until('the notes', async () => browser.targets().find(t => t.url().startsWith(base + 'app/notes.html')), 60000), notes = await nt.page(); await notes.setViewport({ width: 1240, height: 860 });
  await until('the transcript', () => notes.$('#talk li'), 10000);
  const rows = await notes.$$eval('#talk li', l => l.map(e => ({ who: e.querySelector('.who button').textContent, at: e.querySelector('time').textContent, text: [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join('') }))); for (const r of rows) log(r.at, r.who + ':', r.text);
  const by = t => rows.find(r => r.text.toLowerCase().includes(t))?.who; assert.equal(by('before friday'), 'You'); assert.ok(by('website is ready')?.startsWith('Speaker')); assert.ok(by('launch on monday')?.startsWith('Speaker')); assert.notEqual(by('website is ready'), by('launch on monday')); assert.equal(by('website is ready'), by('who is going to')); assert.equal(by('launch on monday'), by('before lunch'));
  await notes.evaluate(b => chrome.storage.local.set({ settings: { ai: 'other', base: b + 'v1', model: 'm' } }), home);
  await notes.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Write the minutes').click()); await until('the minutes', async () => (await notes.$eval('.minutes', e => e.textContent)).includes('Launch on Monday'), 10000); log('minutes written');
  await notes.screenshot({ path: path.join(shots, '4-notes.png'), fullPage: true });
  await notes.setViewport({ width: 420, height: 860 }); await notes.screenshot({ path: path.join(shots, '5-notes-narrow.png') }); assert.ok(await notes.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the notes are wider than a narrow window');
  await notes.setViewport({ width: 1000, height: 900 }); await notes.goto(base + 'app/settings.html'); await wait(500); await notes.screenshot({ path: path.join(shots, '6-settings.png'), fullPage: true });
  assert.deepEqual(errors, []); log('all good');
} catch (e) {
  failed = e; log('FAILED', e.message); const soon = (p, ms = 6000) => Promise.race([p, wait(ms).then(() => 'no answer in time')]).catch(x => 'error: ' + x.message);
  log('targets:', JSON.stringify(browser.targets().map(t => [t.type(), t.url().slice(0, 90)])));
  const w = await soon((async () => browser.targets().find(t => t.type() === 'service_worker' && t.url().includes('background.js'))?.worker())());
  if (w?.evaluate) {
    log('hidden page:', JSON.stringify(await soon(w.evaluate(async () => (await chrome.runtime.getContexts({})).map(c => [c.contextType, c.documentUrl])))));
    log('its answer:', JSON.stringify(await soon(w.evaluate(async () => chrome.runtime.sendMessage({ to: 'listen', do: 'state' })))).slice(0, 600));
    log('hearing the tab:', await soon(w.evaluate(async () => { const { tab } = await chrome.storage.session.get('tab'); return (await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id })) ? 'allowed' : 'empty'; })));
  } else log('service worker:', w);
}
await Promise.race([browser.close(), wait(5000)]); browser.process()?.kill('SIGKILL'); server.close(); if (failed) { console.error(failed); process.exit(1); } process.exit(0);
