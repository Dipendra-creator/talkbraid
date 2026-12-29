import { PRESETS, names } from '../core/models.js';
import { notionPage, pageId } from '../core/export.js';
import { settings, change } from './store.js';
import { $, el } from './ui.js';

let set = await settings(); const out = (id, text, bad) => { $(id).textContent = text; $(id).className = bad ? 'bad' : 'good'; };
for (const [k, p] of Object.entries(PRESETS)) $('#ai').append(el('option', { value: k }, p.key ? `${p.label}, with your own key` : `${p.label}: free, stays here`));
for (const k of ['me', 'ai', 'base', 'key', 'model', 'notion']) $('#' + k).value = set[k]; $('#auto').checked = set.auto; $('#page').value = set.page && 'https://www.notion.so/' + set.page; if (set.pageName) out('#notionout', `Notes go under "${set.pageName}".`);

const HELP = { chrome: 'Works in English, Spanish, Japanese, German and French. Chrome downloads it once and needs 22 GB of free disk space.', ollama: 'Install Ollama, get a model, and start it with OLLAMA_ORIGINS="chrome-extension://*" so that it lets Talkbraid in.' };
function draw() { const p = PRESETS[set.ai]; $('#service').hidden = !p; $('#service').style.display = p ? 'grid' : 'none'; $('#baserow').hidden = set.ai !== 'other'; $('#keyrow').hidden = !p?.key; $('#aihelp').textContent = HELP[set.ai] || 'The transcript is sent to this service, and it may charge your account there.'; }
draw();
$('#ai').onchange = async e => { const p = PRESETS[e.target.value]; set = await change({ ai: e.target.value, base: p?.base || '', key: '', model: '' }); $('#base').value = set.base; $('#key').value = $('#model').value = ''; $('#names').replaceChildren(); out('#aiout', ''); draw(); };
for (const k of ['me', 'key', 'model']) $('#' + k).onchange = async e => { set = await change({ [k]: e.target.value.trim() }); };
$('#base').onchange = async e => { set = await change({ base: e.target.value.trim() }); }; $('#auto').onchange = async e => { set = await change({ auto: e.target.checked }); };
$('#models').onclick = async () => {
  const base = $('#base').value.trim(), key = $('#key').value.trim(); let u; try { u = new URL(base); } catch { return out('#aiout', 'Type the address of the service first.', true); }
  if (u.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(u.hostname)) return out('#aiout', 'The address has to start with https://.', true);
  if (!await chrome.permissions.request({ origins: [`${u.protocol}//${u.hostname}/*`] })) return out('#aiout', 'Chrome was not allowed to reach that service, so nothing was connected.', true);
  set = await change({ base, key }); out('#aiout', 'Connecting\u2026');
  try { const l = await names({ base, key }); $('#names').replaceChildren(...l.map(value => el('option', { value }))); out('#aiout', l.length ? `Connected. ${l.length} models: choose one below.` : 'Connected, but it has no models yet.', !l.length); $('#model').focus(); }
  catch (e) { out('#aiout', e.message === 'Failed to fetch' ? (PRESETS[set.ai]?.key ? 'The service could not be reached.' : 'Ollama could not be reached. Check that it is running.') : /\(403\)/.test(e.message) && !PRESETS[set.ai]?.key ? 'Ollama is running but does not let extensions in. ' + HELP.ollama : e.message, true); }
};
$('#try').onclick = async () => {
  const token = $('#notion').value.trim(), page = pageId($('#page').value); if (!token || !page) return out('#notionout', !token ? 'Paste the secret first.' : 'That does not look like the link of a Notion page.', true);
  out('#notionout', 'Checking\u2026'); try { const pageName = await notionPage(token, page); set = await change({ notion: token, page, pageName }); out('#notionout', `Connected. Notes go under "${pageName}".`); } catch (e) { out('#notionout', e.message, true); }
};
