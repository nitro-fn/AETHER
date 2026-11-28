type AudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
  __aetherIncognitoSoundCount?: number;
};

let sharedContext: AudioContext | null = null;

export function playIncognitoShh(): void {
  const scope = window as AudioWindow;
  scope.__aetherIncognitoSoundCount = (scope.__aetherIncognitoSoundCount || 0) + 1;

  try {
    const AudioCtor = window.AudioContext || scope.webkitAudioContext;
    if (!AudioCtor) return;
    if (!sharedContext) sharedContext = new AudioCtor();

    const ctx = sharedContext;
    const start = ctx.currentTime;
    if (ctx.state === 'suspended') void ctx.resume();

    const duration = 0.58;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    let smoothed = 0;

    for (let i = 0; i < frames; i += 1) {
      const white = Math.random() * 2 - 1;
      smoothed = smoothed * 0.86 + white * 0.14;
      const envelope = Math.sin((Math.PI * i) / frames);
      channel[i] = (white * 0.55 + smoothed * 0.45) * envelope;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(3600, start);
    band.frequency.exponentialRampToValueAtTime(1450, start + duration);
    band.Q.value = 0.72;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 7200;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.16, start + 0.06);
    gain.gain.setValueAtTime(0.16, start + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    source.connect(band);
    band.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(ctx.destination);
    source.start(start);
    source.stop(start + duration);
  } catch {
    // Audio is a cue; the visual incognito transition remains complete without it.
  }
}
