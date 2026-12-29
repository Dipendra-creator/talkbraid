// The languages Talkbraid can hear, and how their models get onto the computer: downloaded once from the tinyasr
// repository at a fixed commit, checked against the SHA-256 below, then kept in the browser.
import { kept, keep } from './store.js';

const FROM = 'https://raw.githubusercontent.com/dkaraush/tinyasr/8bdecc4d2bdd3eb53f3c7961372f8b102ea86dd0/models/';
// Every speech model of tinyasr at the commit below: file, download in MB, SHA-256 of the download, languages.
const MODELS = [
  ["en-ru-uk.tzf", 33, "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53", ["en","ru","uk"]],
  ["en-es-it-pt.tzf", 32, "7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20", ["es","it","pt"]],
  ["uz.tzf", 34, "525696fb30a35ca5adb5615faec55553f451b9c2aa5401b33fa15bec2ae833b6", ["uz-Latn"]],
  ["fa.tzf", 36, "aaec798b1752cac92070a21f76ade1eb5773d118990345006f92891978a81514", ["fa"]],
  ["en-km.tzf", 30, "3c967ecf85208ef859f8610084df306b844f01a82f072aeda1413f960774d590", ["km"]],
  ["ar.tzf", 31, "5fe1ead077de58c3ad899b9ca8f25bf64797872ca8f8a380d41a8ed927e8cbb4", ["ar"]],
  ["id-ms.tzf", 31, "6182c427226c7ac59e92690fb86cde8414eba8ecb41af1d048bfb19d0e552756", ["id","ms"]],
  ["fr-de.tzf", 32, "bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226", ["fr","de"]],
  ["zh.tzf", 37, "5c381dab6ed388ac485c957835e3fe0d67edaebf00c98163b0666dabab478eea", ["zh-Hans","zh-Hant"]],
  ["tr-az.tzf", 31, "84120b4649fa4d0d44888ef149d03cac9e4cdfd895d3dd17739f07cc63c85f67", ["tr","az"]],
  ["hi-mr-ur.tzf", 32, "5f537351717b1770462a9d5b5c073e02a8f861b7610afcf517f7b7127cff3840", ["hi","mr","ur"]],
  ["pl-cs-sk.tzf", 32, "571550b959e5214de3d8426db75cf108eda63bb532795200c32f0838fbb91849", ["pl","cs","sk"]],
  ["bg-sr-hr-bs-sl-mk.tzf", 37, "633afa5ce0d5f8395bf340c40d74135e8c688e9039d7a29b2f3793ceb1fe55a9", ["bg","sr","sr_latn","hr","bs","sl","mk"]],
  ["ko.tzf", 38, "90628502ceb88b0d06f7d47a0d01f2a2c5be7ff5df940050c8a58837396a24f0", ["ko"]],
  ["vi.tzf", 37, "3181dd5e2382c447fb09e204b90dd43f5cf93d44dab32ee20bb2b162cee139bb", ["vi"]],
  ["nl-sv-no-da-is-af.tzf", 38, "f3953e13b986071c11fc333ae6d9ca973fc0a67e9364fb5203e4ac7082e8d234", ["nl","sv","no-Bokmål","da","is","af"]],
  ["ja.tzf", 39, "a45ae9ceefd835f445129186d305162ee40a2c7603b2c8bd762e4a51cbb303d7", ["ja"]],
  ["he.tzf", 38, "dcda824d137c690816796803af6dfccaab82beb3a1d9387e446803b12aa2d365", ["he"]],
  ["kk-ky.tzf", 38, "8cebf29c2f128fbbeed46a93681f47303dc80d0418a723671ba56fe2c2da1f06", ["kk","ky"]],
  ["th-lo.tzf", 37, "eb8454822468b5d6b84846cd51ad92b1714278d435cefb818f8b43de68916e5c", ["th","lo"]],
  ["my.tzf", 36, "d0deec7b8c745e5f66424c3b98e745d300b0c5f881372a040216dfcbdffda7ce", ["my"]],
  ["gu-bn-pa-si-or-as.tzf", 38, "5199fb8981ed019731d7baa1b078043607814b9c10ee76f0ef741a4583d9c83d", ["gu","pa","si","or","as"]],
  ["ta-te-kn-ml.tzf", 39, "650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853", ["ta","te","kn","ml"]],
  ["hu-fi-et.tzf", 38, "1a9748a89206e1dd0d34111d36e9c26e6ce81118da9258287601adcaaebca353", ["hu","fi","et"]],
  ["ro-sq.tzf", 37, "3ded1e7a2330cf38ebabbf1521d90f91ab6f3c32fbf01be009910fc190546d91", ["ro","sq"]],
  ["el.tzf", 36, "d3f8672c1908d2bcc34c92ee33b32ea89deea0c0e94559b923d5b4a7f3cc2361", ["el"]],
  ["ka-hy.tzf", 37, "28977ea8f4dae34968e1bc8f717dc8c34773fdbad97e5991c4fa369e22e5d73b", ["ka","hy"]],
  ["yue.tzf", 40, "8e7cce5aed5c546930259bb7f0eb5073b72194c2a403775b5b30e00c32fec29e", ["yue"]],
  ["lt-lv.tzf", 37, "908d833e27a77289c20ff114b9567e45836d33eb7b79af037df649906b7d6991", ["lt","lv"]],
  ["ku.tzf", 37, "9036cad19914bbdef6e57e75632c397bfea8a38fa2c247ac07098deb73e4b04a", ["ku-Kurmanji","ku-Sorani"]],
  ["tt-ba.tzf", 38, "ef115fb5378a2dfed47504c39383fb64a57561fdc417044e1732a2959b7feb7c", ["tt","ba"]],
  ["mn.tzf", 37, "4ad0c074a4996f2e7de27a96504b5967fb53dc218b1c701c7c7b34d87f50f295", ["mn"]],
  ["tg.tzf", 37, "33eaf337b15c98673606e8865be06aa5847c329aed16fd623ac80cdf46592785", ["tg"]],
  ["tk.tzf", 37, "17c8a03f92f6a80f3d20536fea81b685b8fe801f7b2226c767cf0f27fb27c967", ["tk"]],
  ["am.tzf", 37, "51a75b6df8bdc1b1d220015c5a9849499dfe63b8e1c59b7e9d4fa5777f6bb827", ["am"]],
  ["be.tzf", 37, "550c75a2e67f7d9a8f9a294a30d174ea3d4e6823035ce7905581f034c406f744", ["be"]],
  ["bn.tzf", 36, "acf676cdf33b97072f83224a5af7af105f1a4d86d7e448b6a4afc5d387cba791", ["bn"]]
];
const OWN = { 'uz-Latn': 'Uzbek', sr: 'Serbian (Cyrillic)', sr_latn: 'Serbian (Latin)', 'no-Bokmål': 'Norwegian (Bokmål)', 'ku-Kurmanji': 'Kurdish (Kurmanji)', 'ku-Sorani': 'Kurdish (Sorani)', 'zh-Hans': 'Chinese (Simplified)', 'zh-Hant': 'Chinese (Traditional)', yue: 'Cantonese' };
const words = new Intl.DisplayNames(['en'], { type: 'language' });
export const LANGUAGES = MODELS.flatMap(([file, mb, sha, codes]) => codes.map(code => ({ code, file, mb, sha, label: OWN[code] || words.of(code) }))).sort((a, b) => a.label.localeCompare(b.label));
export const language = code => LANGUAGES.find(l => l.code === code) || LANGUAGES.find(l => l.code === 'en');
// The browser's own language, if it is one of them.
export const guess = () => { for (const l of navigator.languages || []) { const hit = LANGUAGES.find(x => x.code === l) || LANGUAGES.find(x => x.code.split(/[-_]/)[0] === l.split('-')[0]); if (hit) return hit.code; } return 'en'; };

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const unzip = async buf => { const b = new Uint8Array(buf, 0, 2); return b[0] === 31 && b[1] === 139 ? new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf; };
export async function speechModel(l, progress = () => {}) {
  let buf = await kept(l.file);
  if (!buf) {
    let r; try { r = await fetch(FROM + l.file + '.gz'); } catch { throw new Error('The speech model could not be downloaded. Check your connection and try again.'); }
    if (!r.ok) throw new Error(`The speech model could not be downloaded (error ${r.status}).`);
    const parts = []; let n = 0; for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); progress(Math.min(99, Math.round((n += value.length) / l.mb / 1e4))); }
    buf = await new Blob(parts).arrayBuffer();
    if (hex(await crypto.subtle.digest('SHA-256', buf)) !== l.sha) throw new Error('The speech model did not arrive in one piece. Try again.');
    await keep(l.file, buf);
  }
  return unzip(buf);
}
