import { $ } from './ui.js';
$('#go').onclick = async () => {
  try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach(t => t.stop()); $('#go').hidden = true; $('#out').textContent = 'Done. Go back to your meeting tab and press Start in the side panel.'; }
  catch (e) { $('#out').className = 'bad'; $('#out').textContent = e.name === 'NotFoundError' ? 'No microphone was found.' : 'Chrome did not allow it. Click the icon at the left of the address bar, turn the microphone on, then press the button again. On a Mac, also check System Settings, Privacy & Security, Microphone.'; }
};
