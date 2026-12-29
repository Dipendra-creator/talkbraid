// Asks a language model through the chat interface that most services and local programs share.
// base: the address up to and including /v1 (or its like). key: the user's own, or empty for a local program.
export const PRESETS = {
  ollama: { label: 'Ollama, on this computer', base: 'http://localhost:11434/v1', key: false, limit: 8000 },
  openai: { label: 'OpenAI', base: 'https://api.openai.com/v1', key: true, limit: 120000 },
  gemini: { label: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', key: true, limit: 120000 },
  groq: { label: 'Groq', base: 'https://api.groq.com/openai/v1', key: true, limit: 24000 },
  other: { label: 'Another service', base: '', key: true, limit: 24000 }
};
const say = async r => { let why = ''; try { const j = await r.json(); why = j.error?.message || j[0]?.error?.message || j.message || ''; } catch { /* no reason given */ }
  return new Error(r.status === 401 || r.status === 403 ? `The AI service refused the key (${r.status}). ${why}` : r.status === 429 ? `The AI service says the limit is reached (429). ${why}` : `The AI service answered with error ${r.status}. ${why}`); };
const heads = key => ({ 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) });

export function chat({ base, key, model }, get = fetch) {
  return async (system, user, schema) => {
    const send = format => get(base.replace(/\/+$/, '') + '/chat/completions', { method: 'POST', headers: heads(key), body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], ...(format ? { response_format: format } : {}) }) });
    let r = await send({ type: 'json_schema', json_schema: { name: 'minutes', strict: true, schema } });
    if (r.status === 400 || r.status === 422) r = await send(null); // some services don't take a schema; the prompt asks for the same shape
    if (!r.ok) throw await say(r);
    const text = (await r.json()).choices?.[0]?.message?.content; if (!text) throw new Error('The AI sent an empty answer.'); return text;
  };
}
export async function names({ base, key }, get = fetch) { const r = await get(base.replace(/\/+$/, '') + '/models', { headers: heads(key) }); if (!r.ok) throw await say(r); return ((await r.json()).data || []).map(m => String(m.id).replace(/^models\//, '')).sort(); }
