export class AmbientAudioSystem {
  constructor() {
    this.context = null;
    this.masterGain = null;
    this.engineGain = null;
    this.windGain = null;
    this.filter = null;
    this.engineOsc = null;
    this.noiseSource = null;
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
    this.masterGain.gain.value = 0.22;
    this.masterGain.connect(this.context.destination);

    const engineOsc = this.context.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    this.engineGain = this.context.createGain();
    this.engineGain.gain.value = 0.01;
    engineOsc.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    engineOsc.start();

    const noiseBuffer = this.context.createBuffer(1, this.context.sampleRate * 2, this.context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const noiseSource = this.context.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;
    this.filter = this.context.createBiquadFilter();
    this.filter.type = 'highpass';
    this.filter.frequency.value = 350;
    this.windGain = this.context.createGain();
    this.windGain.gain.value = 0.005;
    noiseSource.connect(this.filter);
    this.filter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    noiseSource.start();

    this.engineOsc = engineOsc;
    this.noiseSource = noiseSource;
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
      this.masterGain.gain.value = muted ? 0 : 0.22;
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
    this.engineOsc.frequency.setTargetAtTime(60 + speedRatio * 110 + throttle * 30, this.context.currentTime, 0.08);
    this.engineGain.gain.setTargetAtTime(0.01 + speedRatio * 0.045, this.context.currentTime, 0.12);
    this.windGain.gain.setTargetAtTime(0.006 + speedRatio * 0.04 + rain * 0.015, this.context.currentTime, 0.16);
    this.filter.frequency.setTargetAtTime(300 + speedRatio * 1600, this.context.currentTime, 0.14);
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
      gain.gain.exponentialRampToValueAtTime(0.045, now + 0.01);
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
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.015);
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
      gain.gain.exponentialRampToValueAtTime(0.035, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    }
  }
}
