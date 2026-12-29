// Which language model writes the minutes: the one inside Chrome, or a service or local program the user chose.
import { chat, PRESETS } from '../core/models.js';
const CHROME = ['en', 'es', 'ja', 'de', 'fr']; // the languages Chrome's model works in
const kinds = lang => ({ expectedInputs: [{ type: 'text', languages: [lang] }], expectedOutputs: [{ type: 'text', languages: [lang] }] });

export async function writer(set, lang, note = () => {}) {
  if (set.ai !== 'chrome') { if (!set.base || !set.model) throw new Error('Choose an AI service and a model in Settings first.');
    const local = /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(set.base), ask = chat(set);
    return { limit: PRESETS[set.ai]?.limit || 24000, ask: (...a) => ask(...a).catch(e => { if (local && /\(403\)|Failed to fetch/.test(e.message)) throw new Error('Ollama did not answer. Check that it is running and that it lets extensions in: start it with OLLAMA_ORIGINS="chrome-extension://*".'); throw e; }) }; }
  if (!('LanguageModel' in self)) throw new Error('This Chrome has no built-in AI. Update Chrome, or choose another AI in Settings.');
  if (!CHROME.includes(lang)) throw new Error('Chrome\u2019s built-in AI does not know this meeting\u2019s language yet. Choose another AI in Settings.');
  if (await LanguageModel.availability(kinds(lang)) === 'unavailable') throw new Error('Chrome\u2019s built-in AI does not run on this computer. It needs 22 GB of free disk space and a strong enough computer. You can choose another AI in Settings.');
  // Its window is small, so a long meeting goes through in parts. Create it once to download it and to learn its size.
  const make = system => LanguageModel.create({ ...kinds(lang), ...(system ? { initialPrompts: [{ role: 'system', content: system }] } : {}), monitor: m => m.addEventListener('downloadprogress', e => note(`Chrome is downloading its AI, once: ${Math.round(e.loaded * 100)}%`)) });
  const probe = await make(), room = probe.contextWindow || probe.inputQuota || 6000; probe.destroy();
  return { limit: Math.max(4000, Math.floor((room - 1800) * 2.5)), async ask(system, user, schema) { const s = await make(system); try { return await s.prompt(user, { responseConstraint: schema }); } finally { s.destroy(); } } };
}
