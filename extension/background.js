// Clicking the icon opens the side panel, and gives Talkbraid the right to listen to that one tab.
chrome.action.onClicked.addListener(tab => {
  chrome.sidePanel.open({ windowId: tab.windowId });
  chrome.storage.session.set({ tab: { id: tab.id, title: tab.title || '', url: tab.url || '' } });
});

let making;
async function offscreen() {
  if ((await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length) return;
  await (making ||= chrome.offscreen.createDocument({ url: 'app/listen.html', reasons: ['USER_MEDIA'], justification: 'Turns the sound of the meeting into text while you use other tabs.' }).finally(() => { making = null; }));
}

const badge = on => { chrome.action.setBadgeText({ text: on ? 'REC' : '' }); chrome.action.setBadgeBackgroundColor({ color: '#c8102e' }); chrome.action.setBadgeTextColor({ color: '#ffffff' }); chrome.action.setTitle({ title: on ? 'Talkbraid is listening' : 'Open Talkbraid for this meeting' }); };

const DO = {
  async start({ tab, ...rest }) {
    await offscreen(); let stream = '';
    if (rest.how === 'tab') {
      try { stream = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id }); }
      catch (e) { throw new Error(/invoked|activeTab|permission/i.test(e.message) ? 'Go to the meeting tab, click the Talkbraid icon there once, then press Start again.' : /active stream/i.test(e.message) ? 'Something else is already recording this tab. Stop it, then press Start again.' : 'Chrome did not let Talkbraid hear this tab. ' + e.message); }
      if (/^https:\/\/meet\.google\.com\//.test(tab.url)) chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['app/meet.js'] }).catch(() => { /* names stay "Speaker 1" */ });
    }
    const r = await chrome.runtime.sendMessage({ ...rest, tab, stream, to: 'listen', do: 'start' }); if (!r) throw new Error('Talkbraid could not start listening. Close this panel, open it again and press Start.'); if (r.error) throw new Error(r.error); return r;
  },
  async listening({ on }) { badge(on); if (on) return; const { open } = await chrome.storage.session.get('open'); if (!open) return; await chrome.storage.session.remove('open'); chrome.tabs.create({ url: chrome.runtime.getURL(`app/notes.html#${open}`) }); },
  async finished({ id }) { await chrome.storage.session.set({ open: id }); }
};
chrome.runtime.onMessage.addListener((m, from, answer) => {
  if (m.to !== 'background' || from.id !== chrome.runtime.id || !DO[m.do]) return;
  DO[m.do](m).then(r => answer(r || {}), e => answer({ error: e.message })); return true;
});
badge(false);
