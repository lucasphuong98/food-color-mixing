/**
 * Procedural Web Audio API Sound Effects for Bếp Pha Màu
 * Zero external audio files — 100% lightweight synthesized bakery/studio sounds:
 * - Soft ceramic tab click
 * - Liquid gel drop "plop" (pitch scales subtly with drop count)
 * - Creamy ASMR stirring whoosh (modulated smoothly by stirring speed)
 * - Warm harmonic chime when mixing finishes or recipe is saved
 */
(function (global) {
  'use strict';

  const STORAGE_SOUND_KEY = 'bepphamau_sound_v1';
  let ctx = null;
  let enabled = loadEnabled();

  // Continuous stirring sound nodes
  let stirSource = null;
  let stirFilter = null;
  let stirGain = null;
  let stirActive = false;

  function loadEnabled() {
    try {
      const v = localStorage.getItem(STORAGE_SOUND_KEY);
      return v === null ? true : v === '1';
    } catch (_) {
      return true;
    }
  }

  function setEnabled(val) {
    enabled = Boolean(val);
    try {
      localStorage.setItem(STORAGE_SOUND_KEY, enabled ? '1' : '0');
    } catch (_) { /* ignore */ }
    if (!enabled) stopStir();
  }

  function isEnabled() {
    return enabled;
  }

  function getContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  /** Soft ceramic/wood tap when switching tabs or segmented options */
  function playTabClick() {
    const c = getContext();
    if (!c) return;
    const now = c.currentTime;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Subtle light click for filter chips / toggles */
  function playSoftTick() {
    const c = getContext();
    if (!c) return;
    const now = c.currentTime;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.038);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /** Cute liquid gel droplet plop when adding a food coloring drop */
  function playDropPlop(dropIndex) {
    const c = getContext();
    if (!c) return;
    const now = c.currentTime;
    const baseFreq = 310 + Math.min(9, dropIndex || 0) * 26;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.72, now + 0.068);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.165, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  /** Gentle downward pop when removing a drop or resetting */
  function playRemovePop() {
    const c = getContext();
    if (!c) return;
    const now = c.currentTime;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(430, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.055);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.105, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /** Build looped pink-ish creamy noise buffer for buttercream stirring ASMR */
  let cachedNoiseBuffer = null;
  function getCreamNoiseBuffer(c) {
    if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === c.sampleRate) {
      return cachedNoiseBuffer;
    }
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    // Soft pink-filtered noise for silky whipped cream texture
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.03) * 1.8;
    }
    cachedNoiseBuffer = buf;
    return buf;
  }

  function startStir() {
    const c = getContext();
    if (!c || stirActive) return;
    const now = c.currentTime;

    const src = c.createBufferSource();
    src.buffer = getCreamNoiseBuffer(c);
    src.loop = true;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.setValueAtTime(1.1, now);

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, now);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);

    stirSource = src;
    stirFilter = filter;
    stirGain = gain;
    stirActive = true;
  }

  /** Modulate creamy stirring volume & filter pitch by spatula speed (0..1) */
  function updateStir(intensity) {
    if (!enabled) return;
    if (!stirActive) startStir();
    if (!ctx || !stirGain || !stirFilter) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, intensity || 0));
    const targetGain = clamped * 0.21;
    const targetFreq = 360 + clamped * 680;
    stirGain.gain.setTargetAtTime(Math.max(0.0001, targetGain), now, 0.045);
    stirFilter.frequency.setTargetAtTime(targetFreq, now, 0.05);
  }

  function stopStir() {
    if (!stirActive) return;
    stirActive = false;
    const src = stirSource;
    const gain = stirGain;
    stirSource = null;
    stirFilter = null;
    stirGain = null;
    if (ctx && gain && src) {
      const now = ctx.currentTime;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.04);
        src.stop(now + 0.16);
      } catch (_) { /* ignore */ }
    }
  }

  /** Gentle warm bell chord when buttercream mixing completes */
  function playMixDone() {
    const c = getContext();
    if (!c) return;
    const now = c.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 soft warm major triad

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.10, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** Crisp 2-note chime on saving a recipe */
  function playSaveChime() {
    const c = getContext();
    if (!c) return;
    const now = c.currentTime;
    [587.33, 880.0].forEach((freq, idx) => {
      const t = now + idx * 0.07;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.115, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.25);

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  global.ColorLab = global.ColorLab || {};
  global.ColorLab.Sound = {
    isEnabled,
    setEnabled,
    playTabClick,
    playSoftTick,
    playDropPlop,
    playRemovePop,
    startStir,
    updateStir,
    stopStir,
    playMixDone,
    playSaveChime
  };
})(window);
