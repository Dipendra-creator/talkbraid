// Small helpers for the pages. Text from a meeting only ever goes in as text, never as HTML.
export const $ = s => document.querySelector(s);
export function el(tag, props = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); } e.append(...kids.flat().filter(k => k != null && k !== false)); return e; }
const COLOURS = ['#e3156d', '#2a3be0', '#0a7b57', '#b84a00', '#7a2bd0', '#00708a', '#8a5a00', '#a3123f'];
// "me:0" keeps the first colour; the others follow in the order of their numbers.
export const colour = who => { const [t, v] = who.split(':'); return t === 'me' ? COLOURS[0] : +v < 0 ? '#6a628c' : COLOURS[1 + (+v % (COLOURS.length - 1))]; };
export const ask = (to, what, more = {}) => chrome.runtime.sendMessage({ to, do: what, ...more }).then(r => { if (r?.error) throw new Error(r.error); return r; });
export async function copy(text, button, done = 'Copied') { await navigator.clipboard.writeText(text); const old = button.textContent; button.textContent = done; setTimeout(() => { button.textContent = old; }, 1600); }
