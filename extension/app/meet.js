// Runs in a Google Meet tab, only while Talkbraid listens to it. Meet draws moving bars on the tile of whoever speaks;
// this looks for that movement and passes on the name on the tile. It reads nothing else and changes nothing.
// Meet's page is not a public interface: when Google changes it, names simply stay "Speaker 1", "Speaker 2".
(() => {
  if (window.__talkbraid) return; window.__talkbraid = true;
  const TILE = '[data-participant-id]', moves = new Map(); let open = null;
  const label = tile => { const n = tile.querySelector('.notranslate'); return (n?.textContent || '').trim().slice(0, 80); };
  const watch = new MutationObserver(list => { for (const m of list) { const t = m.target.closest?.(TILE); if (t && m.target !== t) moves.set(t, (moves.get(t) || 0) + 1); } });
  watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  const send = s => chrome.runtime.sendMessage({ to: 'listen', do: 'hint', ...s }).catch(() => {});
  const timer = setInterval(() => {
    if (!chrome.runtime?.id) { clearInterval(timer); watch.disconnect(); window.__talkbraid = false; return; }
    const t = Date.now(), busy = [...moves].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]); moves.clear();
    const name = busy.length === 1 || (busy.length > 1 && busy[0][1] >= 2 * busy[1][1]) ? label(busy[0][0]) : '';
    if (open && open.name !== name) { send(open); open = null; }
    if (name) { if (open) open.to = t; else open = { name, from: t - 500, to: t }; if (open.to - open.from > 5000) { send(open); open = null; } }
  }, 500);
})();
