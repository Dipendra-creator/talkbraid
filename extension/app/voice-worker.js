// Holds the transcript and tells the voices apart. If the voice models fail, the transcript goes on without speakers.
import * as ort from '../vendor/ort/ort.wasm.min.mjs';
import { Meeting } from '../core/meeting.js';
import { Voices, RATE } from '../core/voices.js';
import { fbank } from '../core/fbank.js';
const at = p => new URL('../vendor/' + p, import.meta.url).href;
ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = at('ort/');

let meeting, voices, many = '', chain = Promise.resolve();
async function models() {
  const o = { executionProviders: ['wasm'] }, [turns, voice] = await Promise.all(['turns', 'voice'].map(n => ort.InferenceSession.create(at(`models/${n}.onnx`), o)));
  return {
    async turns(pcm) { const r = (await turns.run({ [turns.inputNames[0]]: new ort.Tensor('float32', pcm, [1, 1, pcm.length]) }))[turns.outputNames[0]]; return { data: r.data, frames: r.dims[1], classes: r.dims[2] }; },
    async voice(pcm) { const f = fbank(pcm); return Float32Array.from((await voice.run({ [voice.inputNames[0]]: new ort.Tensor('float32', f.data, [1, f.frames, f.bands]) }))[voice.outputNames[0]].data); }
  };
}
function show(last = false) {
  const map = many && voices ? { [many]: voices } : {}, lines = meeting.lines(map), auto = {};
  if (voices) for (const [v, name] of Object.entries(meeting.suggest(voices))) auto[`${many}:${v}`] = name;
  const names = { ...auto, ...meeting.names };
  postMessage({ type: last ? 'done' : 'lines', lines, names: Object.fromEntries(meeting.people(lines).map(p => [p.who, names[p.who] || p.name])), live: meeting.tracks.filter(t => t.live).map(t => ({ track: t.id, text: t.live, name: t.many ? '' : t.name })) });
}
let due; const soon = () => { due ||= setTimeout(() => { due = 0; show(); }, 150); };
const DO = {
  async begin(m) { meeting = new Meeting(m.meeting); many = m.meeting.tracks.find(t => t.many)?.id || ''; if (many) try { voices = new Voices(await models()); } catch (e) { voices = null; postMessage({ type: 'novoices', text: String(e?.message || e) }); } postMessage({ type: 'ready' }); },
  heard(m) { meeting.hear(m.id, m.events); soon(); },
  async audio(m) { if (!voices) return; try { if (await voices.push(m.pcm)) soon(); } catch (e) { voices = null; postMessage({ type: 'novoices', text: String(e?.message || e) }); } },
  hint(m) { meeting.hints.push(m.hint); },
  name(m) { if (m.name) meeting.names[m.who] = m.name; else delete meeting.names[m.who]; soon(); },
  async finish() { if (voices) await voices.finish().catch(() => {}); clearTimeout(due); show(true); }
};
onmessage = ({ data: m }) => { chain = chain.then(() => DO[m.type](m)).catch(e => postMessage({ type: 'error', text: String(e?.message || e) })); };
