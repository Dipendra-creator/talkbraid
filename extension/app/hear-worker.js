// Speech to text for both tracks, away from the page so the sound never stutters.
import { Engine } from '../core/asr.js';
let engine, open = {}, begun = 0;
const send = (id, events) => { if (events.length) postMessage({ type: 'heard', id, events }); };
onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'load') { engine = await Engine.load(m); postMessage({ type: 'ready' }); }
    else if (m.type === 'open') for (const id of m.ids) open[id] = engine.open(m.lang, { light: m.light });
    else if (m.type === 'audio') { begun += m.pcm[Object.keys(m.pcm)[0]].length / 16000; for (const id in m.pcm) if (open[id]) send(id, open[id].push(m.pcm[id])); postMessage({ type: 'at', at: begun }); }
    else if (m.type === 'finish') { for (const id in open) send(id, open[id].finish()); open = {}; postMessage({ type: 'finished' }); }
  } catch (e) { postMessage({ type: 'error', text: String(e?.message || e) }); }
};
