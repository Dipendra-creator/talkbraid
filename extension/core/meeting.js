// Turns words from one or more audio tracks into a transcript: who said what, and when.
// Tracks: { id, many, name }. many: false is one known person (your own microphone); true is a mix of voices.

const END = /[.?!\u0964\u06d4\u061f\u3002\uff1f\uff01\u2026]["'\u201d\u2019)]*$/;
const letters = s => (s.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}\p{M}]+/gu) || []);
export const join = ws => ws.map((w, i) => (i && !w.join && !/^\s/.test(w.text) ? ' ' : '') + w.text).join('').replace(/\s+/g, ' ').trim();
export const clock = s => { s = Math.max(0, Math.floor(s)); const p = n => String(n).padStart(2, '0'); return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + p(Math.floor(s / 60) % 60) + ':' + p(s % 60); };

export class Meeting {
  constructor({ tracks, title = '', lang = 'en', app = '', startedAt = Date.now() }) {
    this.tracks = tracks.map(t => ({ ...t, words: [], live: '' })); this.names = {}; this.title = title; this.lang = lang; this.app = app; this.startedAt = startedAt; this.hints = [];
  }
  track(id) { return this.tracks.find(t => t.id === id); }

  // Events of the speech engine for one track. offset: seconds on the meeting's clock where that session began.
  hear(id, events, offset = 0) {
    const t = this.track(id);
    for (const e of events) {
      if (e.type === 'commit') { for (const w of e.words) if (w.text.trim()) t.words.push({ ...w, start: w.start + offset, end: w.end + offset }); t.live = ''; }
      else if (e.type === 'partial') t.live = join([...e.open, ...e.tail]);
    }
  }

  // The transcript. voices: { [track id]: object with who(from, to) } for the tracks with many people.
  lines(voices = {}) {
    const out = [];
    for (const t of this.tracks) for (const s of sentences(t.words)) out.push(...(t.many ? split(s, voices[t.id]) : [{ voice: 0, words: s }]).map(p => ({ track: t.id, voice: p.voice, words: p.words, start: p.words[0].start, end: p.words.at(-1).end })));
    out.sort((a, b) => a.start - b.start);
    const kept = out.filter(l => !this.#echo(l, out)), lines = [];
    for (const l of kept) { // sentences of one person in a row make one paragraph, as long as it stays readable
      const p = lines.at(-1), who = l.track + ':' + l.voice;
      if (p && p.who === who && l.start - p.end < 4 && p.text.length < 280) { p.text = join([{ text: p.text }, { text: join(l.words) }]); p.end = l.end; }
      else lines.push({ who, start: l.start, end: l.end, text: join(l.words) });
    }
    return lines;
  }

  // Without headphones the microphone also hears the others. Such a sentence is in the meeting's own track already.
  #echo(l, all) {
    if (this.track(l.track).many || this.tracks.length < 2) return false; const mine = letters(join(l.words)), short = mine.length < 3; if (!mine.length) return false;
    const theirs = new Map(); for (const o of all) if (o.track !== l.track && o.end > l.start - 2 && o.start < l.end + 1) for (const w of letters(join(short ? o.words.filter(w => w.end > l.start - 0.6 && w.start < l.end + 0.6) : o.words))) theirs.set(w, (theirs.get(w) || 0) + 1);
    let hit = 0; for (const w of mine) if (theirs.get(w) > 0) { hit++; theirs.set(w, theirs.get(w) - 1); } return hit / mine.length >= (short ? 1 : 0.7);
  }

  name(who) { if (this.names[who]) return this.names[who]; const [id, v] = who.split(':'), t = this.track(id); return t && !t.many ? t.name || 'You' : +v < 0 ? 'Someone' : `Speaker ${+v + 1}`; }
  people(lines) { const m = new Map(); for (const l of lines) m.set(l.who, (m.get(l.who) || 0) + l.end - l.start); return [...m].map(([who, secs]) => ({ who, name: this.name(who), secs })); }

  // A meeting page can show who is speaking. hint: { name, from, to } in seconds. A voice takes a name only when most
  // of the time that a name was shown over that voice agrees, and never over a name the user typed.
  suggest(voices, { least = 5, share = 0.7 } = {}) {
    const table = new Map(); // voice -> name -> seconds
    for (const h of this.hints) for (let s = h.from; s < h.to; s += 0.25) { const v = voices.who(s, s + 0.25); if (v < 0) continue; if (!table.has(v)) table.set(v, new Map()); const r = table.get(v); r.set(h.name, (r.get(h.name) || 0) + 0.25); }
    const out = {}; const rows = [];
    for (const [v, r] of table) { let sum = 0; for (const n of r.values()) sum += n; for (const [name, n] of r) if (n >= least && n / sum >= share) rows.push({ v, name, n }); }
    const taken = new Set(); for (const { v, name } of rows.sort((a, b) => b.n - a.n)) if (!taken.has(name)) { taken.add(name); out[v] = name; } return out;
  }
}

function sentences(words) {
  const out = []; let cur = [];
  for (const w of words) { if (cur.length && w.start - cur.at(-1).end > 1.2) { out.push(cur); cur = []; } cur.push(w); if (END.test(w.text)) { out.push(cur); cur = []; } }
  if (cur.length) out.push(cur); return out;
}

// A sentence usually has one speaker, but the engine can run two people together. Cut it where the voice changes for
// at least two words and 0.6 seconds; anything shorter is noise at the edge of a turn.
function split(words, voices) {
  const ids = words.map(w => voices ? voices.who(w.start, Math.max(w.end, w.start + 0.1)) : -1), known = ids.filter(x => x >= 0);
  if (!known.length) return [{ voice: -1, words }];
  for (let i = 0, last = known[0]; i < ids.length; i++) if (ids[i] < 0) ids[i] = last; else last = ids[i];
  let runs = []; ids.forEach((v, i) => { const r = runs.at(-1); if (r && r.voice === v) r.words.push(words[i]); else runs.push({ voice: v, words: [words[i]] }); });
  const weak = r => r.words.length < 2 || r.words.at(-1).end - r.words[0].start < 0.6;
  while (runs.length > 1) {
    let k = -1; runs.forEach((r, i) => { if (weak(r) && (k < 0 || r.words.length < runs[k].words.length)) k = i; }); if (k < 0) break;
    const a = runs[k - 1], b = runs[k + 1], to = !a ? b : !b ? a : a.words.length >= b.words.length ? a : b;
    if (to === a) a.words.push(...runs[k].words); else b.words.unshift(...runs[k].words); runs.splice(k, 1);
    runs = runs.reduce((o, r) => { const p = o.at(-1); if (p && p.voice === r.voice) p.words.push(...r.words); else o.push(r); return o; }, []);
  }
  return runs;
}
