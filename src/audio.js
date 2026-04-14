export class AmbientAudioSystem {
  constructor() {
    this.context = null;
    this.masterGain = null;
    this.engineGain = null;
    this.engineOsc = null;
    this.engineFilter = null;
    this.started = false;
    this.muted = false;
  }

  async start() {
    if (this.muted) {
      return;
    }

    if (this.context) {
      if (this.context.state === 'suspended') {
        try {
          await this.context.resume();
        } catch (error) {
          return;
        }
      }
      this.started = true;
      return;
    }

    if (this.started) {
      return;
    }

    const AudioContextRef = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextRef) {
      return;
    }

    this.context = new AudioContextRef();
    this.masterGain = this.context.createGain();

    this.masterGain.gain.value = 0.75;
    this.masterGain.connect(this.context.destination);

    // --- ENFIELD THUMP OVERHAUL ---
    const engineOsc = this.context.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 12;

    this.engineFilter = this.context.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 90;
    this.engineFilter.Q.value = 10; // High resonance for the bass drum effect

    this.engineGain = this.context.createGain();
    this.engineGain.gain.value = 0.25;

    engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    engineOsc.start();

    this.engineOsc = engineOsc;
    this.started = true;

    if (this.context.state === 'suspended') {
      try {
        await this.context.resume();
      } catch (error) {
        return;
      }
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain) {
      this.masterGain.gain.value = muted ? 0 : 0.75;
    }
    if (!muted) {
      this.start();
    }
  }

  update({ speed, throttle, rain }) {
    if (!this.started || !this.context) {
      return;
    }

    const speedRatio = Math.min(speed / 42, 1);

    // 🔥 THE FIX: Lowered the frequency scaling massively. 
    // Even at max speed + max throttle, it will not exceed ~34Hz.
    // This forces the audio to stay as distinct, separated thumps instead of a hum.
    this.engineOsc.frequency.setTargetAtTime(12 + speedRatio * 16 + throttle * 6, this.context.currentTime, 0.08);

    // Kept the filter opening aggressive so it still sounds loud and mean at speed
    this.engineFilter.frequency.setTargetAtTime(90 + speedRatio * 400 + throttle * 250, this.context.currentTime, 0.08);

    this.engineGain.gain.setTargetAtTime(0.15 + speedRatio * 0.15 + throttle * 0.12, this.context.currentTime, 0.12);
  }

  playSfx(type) {
    if (!this.started || !this.context || !this.masterGain || this.muted) {
      return;
    }
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(this.masterGain);

    if (type === 'coin') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(1480, now + 0.07);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.15, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.13);
      return;
    }

    if (type === 'fuel') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.09);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
      return;
    }

    if (type === 'refuel') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.12);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    }
  }
}