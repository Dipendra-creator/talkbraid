// The hidden page that listens while a meeting runs. It lives until the meeting is saved, whatever tab is in front.
import { language, speechModel, unzip } from './languages.js';
import { save } from './store.js';

const air = new BroadcastChannel('talkbraid'), tell = (type, more = {}) => air.postMessage({ type, ...more });
const file = p => fetch('../vendor/' + p).then(r => { if (!r.ok) throw new Error('A part of Talkbraid is missing: ' + p); return r.arrayBuffer(); });
let now = null; // the running meeting

const state = () => now ? { on: true, phase: now.phase, note: now.note, id: now.record.id, title: now.record.title, secs: now.secs, lag: Math.max(0, now.secs - now.at), mic: !!now.mic, muted: now.muted, lines: now.record.lines, names: now.record.names, live: now.live, voices: now.voices } : { on: false };
const phase = (p, note = '') => { now.phase = p; now.note = note; tell('state', state()); };

async function start({ stream, tab, lang, how, me, light }) {
  if (now) throw new Error('Talkbraid is already listening to a meeting.');
  const l = language(lang), wantTab = how === 'tab', run = now = { phase: 'loading', note: '', secs: 0, at: 0, muted: false, live: [], voices: true, wait: [], record: { id: crypto.randomUUID(), title: '', tabTitle: tab?.title?.replace(/^(Meet|Zoom|Microsoft Teams)\s*[-|–]\s*/i, '') || 'Meeting', app: tab?.url ? new URL(tab.url).hostname : '', startedAt: Date.now(), secs: 0, lang: l.code, lines: [], names: {}, minutes: null, notion: '', done: false } };
  try {
    run.record.title = run.record.tabTitle;
    // Sound first, so nothing is lost while the models load.
    phase('loading', 'Opening the sound'); run.ctx = new AudioContext(); await run.ctx.audioWorklet.addModule('worklet.js');
    if (wantTab) phase('loading', 'Opening the sound of the meeting');
    if (wantTab) run.tab = await navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: stream } }, video: false });
    phase('loading', 'Opening your microphone');
    try { run.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: wantTab, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { if (!wantTab) throw new Error('The microphone is not available. ' + e.message); run.mic = null; }
    const node = new AudioWorkletNode(run.ctx, 'two', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [1] }); node.connect(run.ctx.destination);
    if (run.tab) { const s = run.ctx.createMediaStreamSource(run.tab); s.connect(run.ctx.destination); s.connect(node, 0, 1); run.tab.getAudioTracks()[0].onended = () => stop(); } // capturing a tab mutes it, so play it on
    if (run.mic) run.ctx.createMediaStreamSource(run.mic).connect(node, 0, 0);
    if (run.ctx.state !== 'running') { phase('loading', 'Starting the sound'); await Promise.race([run.ctx.resume(), new Promise((_, no) => setTimeout(() => no(new Error('Chrome did not start the sound. Check that this computer has a sound output, then press Start again.')), 8000))]); }
    run.record.startedAt = Date.now();
    const ids = wantTab ? (run.mic ? ['me', 'them'] : ['them']) : ['room'], many = wantTab ? 'them' : 'room';
    node.port.onmessage = ({ data: [mic, meet] }) => { if (now !== run || run.closing) return; run.secs += mic.length / 16000; if (run.muted) mic.fill(0); const pcm = wantTab ? (run.mic ? { me: mic, them: meet } : { them: meet }) : { room: mic }; if (run.wait) run.wait.push(pcm); else feed(run, pcm, many); };
    chrome.runtime.sendMessage({ to: 'background', do: 'listening', on: true }); phase('loading', 'Getting the speech model ready');
    ready(run, { l, ids, many, me, light }).catch(e => { if (now === run) fail(e.message); });
    return { id: run.record.id };
  } catch (e) { if (now === run) quit(run, e.message); throw e; }
}
async function ready(run, { l, ids, many, me, light }) {
  run.hear = new Worker('hear-worker.js', { type: 'module' }); run.voice = new Worker('voice-worker.js', { type: 'module' });
  const up = w => new Promise((ok, no) => { w.onmessage = ({ data: m }) => { if (m.type === 'ready') ok(); else if (m.type === 'error') no(new Error(m.text)); else if (m.type === 'novoices') run.voices = false; }; w.onerror = e => { e.preventDefault(); no(new Error(e.message || 'A part of Talkbraid did not start.')); }; });
  const a = up(run.hear), b = up(run.voice);
  run.voice.postMessage({ type: 'begin', meeting: { tracks: ids.map(id => ({ id, many: id !== 'me', name: id === 'me' ? me : '' })), lang: l.code } });
  const [wasm, vad, model] = await Promise.all([file('tinyasr/tinyasr-relaxed.wasm').then(w => WebAssembly.validate(w) ? w : file('tinyasr/tinyasr.wasm')), file('models/silero_vad.onnx.gz').then(unzip), speechModel(l, p => phase('loading', `Downloading ${l.label}, once: ${p}% of ${l.mb} MB. The meeting is already being heard.`))]);
  run.hear.postMessage({ type: 'load', wasm, vad, model }, [wasm, vad, model]); await Promise.all([a, b]); if (now !== run) return;
  run.hear.onmessage = ({ data: m }) => { if (m.type === 'heard') run.voice.postMessage(m); else if (m.type === 'at') run.at = m.at; else if (m.type === 'finished') run.voice.postMessage({ type: 'finish' }); else if (m.type === 'error') fail(m.text); };
  run.voice.onmessage = ({ data: m }) => {
    if (m.type === 'lines' || m.type === 'done') { Object.assign(run.record, { lines: m.lines, names: m.names, secs: run.secs }); run.live = m.live; tell('state', state()); if (m.type === 'done') return end(run); if (Date.now() - (run.saved || 0) > 5000) { run.saved = Date.now(); save(run.record).catch(e => fail(e.message)); } }
    else if (m.type === 'novoices') { run.voices = false; console.warn(m.text); tell('state', state()); } else if (m.type === 'error') fail(m.text);
  };
  run.hear.onerror = run.voice.onerror = e => fail(e.message);
  run.hear.postMessage({ type: 'open', ids, lang: l.code, light }); for (const p of run.wait) feed(run, p, many); run.wait = null; phase('on'); if (run.closing) { phase('saving', 'Writing down the last words'); finish(run); }
}
function feed(run, pcm, many) { if (run.voices) run.voice.postMessage({ type: 'audio', pcm: pcm[many] }); run.hear.postMessage({ type: 'audio', pcm }); }
function hush(run) { for (const s of [run.tab, run.mic]) s?.getTracks().forEach(t => { t.onended = null; t.stop(); }); run.ctx?.close().catch(() => {}); }
const finish = run => run.hear.postMessage({ type: 'finish' });
function stop() { const run = now; if (!run || run.closing) return; run.closing = true; hush(run); phase('saving', run.wait ? run.note : 'Writing down the last words'); if (!run.wait) finish(run); }
async function end(run) {
  if (now !== run) return; run.record.done = true; let id = '';
  if (run.record.lines.length) { await save(run.record); id = run.record.id; await chrome.runtime.sendMessage({ to: 'background', do: 'finished', id }); }
  quit(run, id ? '' : 'Nothing was said, so there is nothing to keep.');
}
function quit(run, note = '') { hush(run); run.hear?.terminate(); run.voice?.terminate(); now = null; tell('state', { on: false, note }); chrome.runtime.sendMessage({ to: 'background', do: 'listening', on: false }); }
// Something broke in the middle: keep what there is and say so.
async function fail(text) { const run = now; if (!run) return; console.error(text); run.record.done = true; run.record.broke = text; if (run.record.lines.length) await save(run.record).catch(() => {}); quit(run, 'Talkbraid had to stop: ' + text + (run.record.lines.length ? ' What was written until then is in your meetings.' : '')); }

setInterval(() => { if (now) tell('tick', { secs: now.secs, lag: Math.max(0, now.secs - now.at) }); }, 1000);
const DO = {
  start, async state() { return state(); }, async stop() { stop(); return {}; }, async mute({ on }) { if (now) { now.muted = on; tell('state', state()); } return {}; },
  async name({ who, name }) { if (now) now.voice.postMessage({ type: 'name', who, name }); return {}; },
  async hint({ name, from, to }) { if (now?.voice) now.voice.postMessage({ type: 'hint', hint: { name, from: (from - now.record.startedAt) / 1000, to: (to - now.record.startedAt) / 1000 } }); return {}; }
};
chrome.runtime.onMessage.addListener((m, from, answer) => { if (m.to !== 'listen' || from.id !== chrome.runtime.id || !DO[m.do]) return; DO[m.do](m).then(r => answer(r || {}), e => answer({ error: e.message })); return true; });
