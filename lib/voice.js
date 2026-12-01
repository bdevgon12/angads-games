// Shared voice for all games. Picks the most natural English voice on the device:
// a downloaded Premium voice first (e.g. Ava, Zoe), then Enhanced, then the best basic voice.
// On iPad: Settings → Accessibility → Spoken Content (Read & Speak) → Voices → English → download a "(Premium)" voice.
(function () {
  if (window.AGVoice) return;
  // Novelty and "Eloquence" voices sound robotic; never pick them.
  const ROBOTIC = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|wobble|eddy|flo|fred|good news|grandma|grandpa|jester|junior|kathy|organ|superstar|ralph|reed|rocko|sandy|shelley|trinoids|whisper|zarvox)\b/i;
  const WARM = /\b(ava|zoe|allison|susan|samantha|serena|kate|karen|moira|tessa|nicky|joelle|evan|nathan|isha|veena|stephanie|martha)\b/i;
  const V = window.AGVoice = { enabled: true, voice: null, quality: 'none', rate: 0.92, pitch: 1.0, listeners: [] };

  function score(v) {
    if (!/^en/i.test(v.lang) || ROBOTIC.test(v.name)) return -1;
    const id = (v.voiceURI + ' ' + v.name).toLowerCase();
    let s = 0;
    if (/premium/.test(id)) s += 100; else if (/enhanced/.test(id)) s += 60;
    if (WARM.test(v.name)) s += 20;
    if (/^en[-_]us/i.test(v.lang)) s += 6; else if (/^en[-_](gb|au|ie|in|za|nz)/i.test(v.lang)) s += 4;
    if (/google/.test(id)) s += 8;            // desktop Chrome's natural voices
    if (v.localService) s += 1;
    return s;
  }
  function pick() {
    let list = [];
    try { list = speechSynthesis.getVoices() || []; } catch (e) { return; }
    let best = null, bs = -1;
    for (const v of list) { const s = score(v); if (s > bs) { bs = s; best = v; } }
    V.voice = best;
    const id = best ? (best.voiceURI + ' ' + best.name).toLowerCase() : '';
    V.quality = !best ? 'none' : /premium/.test(id) ? 'premium' : /enhanced/.test(id) ? 'enhanced' : 'basic';
    V.listeners.forEach(f => { try { f(V); } catch (e) {} });
  }
  V.onChange = f => { V.listeners.push(f); if (V.voice) f(V); };

  // Speak a short phrase, interrupting anything already being said.
  V.say = function (text, opts) {
    if (!V.enabled || !text) return;
    opts = opts || {};
    try {
      if (!V.voice) pick();
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      if (V.voice) { u.voice = V.voice; u.lang = V.voice.lang; }
      u.rate = opts.rate || V.rate;
      u.pitch = opts.pitch || V.pitch;
      u.volume = opts.volume == null ? 1 : opts.volume;
      speechSynthesis.speak(u);
    } catch (e) {}
  };
  V.stop = () => { try { speechSynthesis.cancel(); } catch (e) {} };

  try {
    pick();
    speechSynthesis.addEventListener ? speechSynthesis.addEventListener('voiceschanged', pick) : (speechSynthesis.onvoiceschanged = pick);
  } catch (e) {}
  // iOS only allows speech after a user gesture: unlock it on the first touch.
  const unlock = () => {
    removeEventListener('pointerdown', unlock, true);
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
    if (!V.voice) pick();
  };
  addEventListener('pointerdown', unlock, true);
})();
