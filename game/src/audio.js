// Synthesised sound only: every effect and the ambient music are made with
// WebAudio oscillators and filtered noise, so the game ships no audio files
// and loads nothing from the network. Audio starts on the first user
// gesture, as browsers require, and M toggles it.
export function createAudio() {
  let context = null;
  let master = null;
  let musicTimer = null;
  let muted = false;
  let step = 0;

  // A soft pentatonic walk over a low drone: calm by day, a little lower
  // and slower at night. The melody never repeats exactly the same bar.
  const MELODY = [392, 440, 523, 587, 659, 523, 440, 392];
  const NIGHT_MELODY = [330, 392, 440, 392, 330, 262, 294, 330];

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, duration, type, volume, when = 0) {
    if (!context || muted) return;
    const start = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function noise(duration, volume, lowpass) {
    if (!context || muted) return;
    const length = Math.floor(context.sampleRate * duration);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  function startMusic() {
    if (musicTimer !== null || !context) return;
    musicTimer = window.setInterval(() => {
      if (muted || document.hidden) return;
      const night = window.__wickhollowNight === true;
      const scale = night ? NIGHT_MELODY : MELODY;
      const note = scale[step % scale.length];
      step += 1;
      tone(note, 0.9, 'sine', 0.05);
      if (step % 4 === 0) tone(note / 2, 1.6, 'triangle', 0.04);
    }, 420);
  }

  return {
    unlock() {
      if (ensure()) {
        if (context.state === 'suspended') context.resume();
        startMusic();
      }
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    chop() { tone(180, 0.09, 'square', 0.08); noise(0.06, 0.12, 900); },
    stone() { tone(320, 0.07, 'square', 0.07); tone(210, 0.1, 'triangle', 0.06, 0.03); },
    pickup() { tone(660, 0.12, 'sine', 0.1); tone(880, 0.16, 'sine', 0.09, 0.07); },
    eat() { tone(520, 0.1, 'sine', 0.09); tone(640, 0.12, 'sine', 0.08, 0.09); },
    craft() { tone(440, 0.1, 'triangle', 0.1); tone(587, 0.12, 'triangle', 0.1, 0.08); tone(880, 0.18, 'sine', 0.09, 0.16); },
    denied() { tone(160, 0.16, 'sawtooth', 0.07); },
    hit() { tone(110, 0.18, 'sawtooth', 0.12); noise(0.12, 0.14, 500); },
    hurt() { tone(90, 0.3, 'sawtooth', 0.14); tone(70, 0.35, 'square', 0.1, 0.05); },
    wolf() { tone(520, 0.5, 'sine', 0.05); tone(700, 0.6, 'sine', 0.045, 0.25); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.1, i * 0.12)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, i * 0.14)); },
  };
}
