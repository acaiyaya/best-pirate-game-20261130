export function createAudio() {
  let context;
  let bus;
  let noise;
  let muted = false;
  let waveGain;
  let nextNote = 0;
  let nextCreak = 0;
  let noteIndex = 0;
  const tune = [50, 57, 62, 65, 64, 62, 57, 53, 48, 55, 60, 64, 62, 60, 55, 52];

  function unlock() {
    if (!window.AudioContext) return;
    if (!context) {
      context = new AudioContext();
      bus = context.createGain();
      bus.gain.value = muted ? 0 : 0.42;
      bus.connect(context.destination);
      noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = noise.getChannelData(0);
      let last = 0;
      for (let index = 0; index < samples.length; index++) {
        last = last * 0.88 + (Math.random() * 2 - 1) * 0.12;
        samples[index] = last;
      }
      const waves = context.createBufferSource();
      const filter = context.createBiquadFilter();
      waveGain = context.createGain();
      waveGain.gain.value = 0.035;
      filter.type = 'lowpass';
      filter.frequency.value = 650;
      waves.buffer = noise;
      waves.loop = true;
      waves.connect(filter).connect(waveGain).connect(bus);
      waves.start();
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(frequency, end, duration, volume, shape = 'sine') {
    if (!context || muted) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = shape;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
    envelope.gain.setValueAtTime(0.001, now);
    envelope.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(envelope).connect(bus);
    oscillator.start();
    oscillator.stop(now + duration + 0.02);
  }

  function spray(filterType, start, end, duration, volume) {
    if (!context || muted) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = noise;
    filter.type = filterType;
    filter.frequency.setValueAtTime(start, now);
    filter.frequency.exponentialRampToValueAtTime(end, now + duration);
    envelope.gain.setValueAtTime(volume, now);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter).connect(envelope).connect(bus);
    source.start(now, Math.random() * 0.6, duration);
  }

  return {
    unlock,
    toggle() {
      muted = !muted;
      if (bus) bus.gain.setTargetAtTime(muted ? 0 : 0.42, context.currentTime, 0.06);
      return muted;
    },
    cannon(strength) {
      tone(104, 28, 0.61, strength * 0.78);
      spray('lowpass', 3900, 110, 0.77, strength * 1.3);
    },
    splash(strength) { spray('bandpass', 1400, 260, 0.45, strength * 0.55); },
    thunder() { spray('lowpass', 730, 64, 1.25, 0.9); },
    coin() { tone(740, 1100, 0.27, 0.09, 'triangle'); },
    update(game) {
      if (!context || muted) return;
      const now = context.currentTime;
      waveGain.gain.setTargetAtTime(0.10 + Math.sin(now * 1.7) * 0.035 + game.wind.storm * 0.29, now, 0.20);
      if (game.state === 'title' && now >= nextNote) {
        const pitch = 440 * 2 ** ((tune[noteIndex % tune.length] - 69) / 12);
        tone(pitch, pitch * 0.995, 0.78, 0.065, 'triangle');
        if (noteIndex % 4 === 0) tone(pitch * 0.5, pitch * 0.5, 1.16, 0.084);
        noteIndex++;
        nextNote = now + 0.33;
      }
      if (game.state === 'sailing' && game.player.sails && now >= nextCreak) {
        tone(180, 72, 0.34, 0.016 + game.wind.storm * 0.028, 'triangle');
        nextCreak = now + 2.8 + Math.random() * 3;
      }
    },
  };
}
