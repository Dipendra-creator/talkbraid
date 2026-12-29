// A finished meeting as Markdown and as a Notion page.
import { clock } from './meeting.js';

export const day = ms => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const todo = t => [t.who && t.who + ': ', t.text, t.due && ` (${t.due})`].filter(Boolean).join('');
const PARTS = [['decisions', 'Decisions'], ['points', 'What was discussed'], ['questions', 'Still open']];

export function markdown({ title, startedAt, secs, people, minutes: m, lines, name }) {
  const at = i => lines[i.line - 1] ? ` [${clock(lines[i.line - 1].start)}]` : '';
  const out = [`# ${title}`, '', `${day(startedAt)}, ${Math.max(1, Math.round(secs / 60))} min. ${people.join(', ')}`, ''];
  if (m) { out.push('## Summary', '', m.summary, ''); if (m.todos.length) out.push('## To do', '', ...m.todos.map(t => `- [ ] ${todo(t)}${at(t)}`), ''); for (const [k, h] of PARTS) if (m[k].length) out.push('## ' + h, '', ...m[k].map(p => `- ${p.text}${at(p)}`), ''); }
  out.push('## Transcript', '', ...lines.flatMap(l => [`**${name(l.who)}** [${clock(l.start)}] ${l.text}`, ''])); return out.join('\n');
}

// Notion takes at most 2000 characters in one piece of text and 100 blocks in one request.
const cut = s => { const out = []; for (let i = 0; i < s.length;) { let n = Math.min(1900, s.length - i); if (i + n < s.length) { const b = s.lastIndexOf(' ', i + n); if (b > i) n = b - i + 1; } out.push(s.slice(i, i + n)); i += n; } return out; };
const rich = (s, marks) => cut(s).map(content => ({ type: 'text', text: { content }, ...(marks ? { annotations: marks } : {}) }));
const block = (type, rich_text, more = {}) => ({ object: 'block', type, [type]: { rich_text, ...more } });
const GREY = { color: 'gray' };

export function notionBlocks({ startedAt, secs, people, minutes: m, lines, name }) {
  const at = i => lines[i.line - 1] ? rich('  ' + clock(lines[i.line - 1].start), GREY) : [];
  const out = [block('paragraph', rich(`${day(startedAt)}, ${Math.max(1, Math.round(secs / 60))} min. ${people.join(', ')}`, GREY))];
  if (m) { out.push(block('heading_2', rich('Summary')), block('paragraph', rich(m.summary)));
    if (m.todos.length) out.push(block('heading_2', rich('To do')), ...m.todos.map(t => block('to_do', [...rich(todo(t)), ...at(t)], { checked: false })));
    for (const [k, h] of PARTS) if (m[k].length) out.push(block('heading_2', rich(h)), ...m[k].map(p => block('bulleted_list_item', [...rich(p.text), ...at(p)]))); }
  out.push(block('heading_2', rich('Transcript')), ...lines.map(l => block('paragraph', [...rich(name(l.who) + ' ', { bold: true }), ...rich(clock(l.start) + '  ', GREY), ...rich(l.text)]))); return out;
}

const API = 'https://api.notion.com/v1/';
const WHY = { 401: 'Notion refused the token. Copy it again from your Notion connection.', 403: 'The Notion connection may not add content. Turn on "Insert content" for it.', 404: 'Notion cannot find that page. Open it in Notion and add your connection to it under Connections.' };
async function call(get, token, method, path, body) {
  for (let i = 0; ; i++) {
    const r = await get(API + path, { method, headers: { authorization: 'Bearer ' + token, 'notion-version': '2022-06-28', 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (r.ok) return r.json(); if (r.status === 429 && i < 4) { await new Promise(ok => setTimeout(ok, 1000 * (Number(r.headers.get('retry-after')) || 1))); continue; }
    let more = ''; try { more = (await r.json()).message || ''; } catch { /* no reason given */ } throw new Error(WHY[r.status] || `Notion answered with error ${r.status}. ${more}`);
  }
}
// A page id from a Notion link or a bare id.
export function pageId(s) { const m = String(s).split(/[?#]/)[0].replace(/-/g, '').match(/[0-9a-f]{32}(?![0-9a-z])/gi); return m ? m.at(-1).toLowerCase() : ''; }
export async function notionPage(token, page, get = fetch) { const p = await call(get, token, 'GET', 'pages/' + page); const t = Object.values(p.properties || {}).find(x => x.type === 'title'); return t?.title?.map(x => x.plain_text).join('') || 'Untitled'; }
// Makes the page and returns its address. If something fails half way, the error carries the address of what is there.
export async function toNotion({ token, page, meeting }, get = fetch) {
  const blocks = notionBlocks(meeting), p = await call(get, token, 'POST', 'pages', { parent: { page_id: page }, properties: { title: { title: rich(meeting.title).slice(0, 1) } }, children: blocks.slice(0, 100) });
  try { for (let i = 100; i < blocks.length; i += 100) await call(get, token, 'PATCH', `blocks/${p.id}/children`, { children: blocks.slice(i, i + 100) }); }
  catch (e) { throw Object.assign(new Error('The page was made, but part of the transcript is missing. ' + e.message), { url: p.url }); }
  return p.url;
}
