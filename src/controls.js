import * as THREE from 'three';

export class Controls {
  constructor(domElement) {
    this.domElement = domElement;
    this.keys = {};
    this.pointerSteer = 0;
    this.pointerTarget = 0;
    this.gyroEnabled = false;
    this.gyroZero = 0;
    this.gyroTarget = 0;
    this.gyroSteer = 0;
    this.lastGamma = 0;
    this.touchButtons = {
      accelerate: false,
      brake: false,
      nitro: false,
      left: false,
      right: false
    };
    this.dragging = false;
    this.dragOrigin = 0;
    this.actions = {
      camera: false,
      weather: false,
      quality: false,
      pause: false,
      returnRoad: false,
      restart: false,
      menu: false,
      autopilot: false,
      hud: false
    };

    window.addEventListener('keydown', (event) => this.onKey(event, true));
    window.addEventListener('keyup', (event) => this.onKey(event, false));
    window.addEventListener('mousemove', (event) => this.onMouseMove(event));
    window.addEventListener('deviceorientation', (event) => this.onDeviceOrientation(event));
    domElement.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    window.addEventListener('pointermove', (event) => this.onPointerMove(event));
    window.addEventListener('pointerup', (event) => this.onPointerUp(event));
    domElement.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });
  }

  async requestGyroPermission() {
    const DeviceOrientation = window.DeviceOrientationEvent;
    if (!DeviceOrientation) {
      return false;
    }
    if (typeof DeviceOrientation.requestPermission !== 'function') {
      return true;
    }
    try {
      const result = await DeviceOrientation.requestPermission();
      return result === 'granted';
    } catch (error) {
      return false;
    }
  }

  setGyroEnabled(enabled) {
    this.gyroEnabled = Boolean(enabled);
    if (this.gyroEnabled) {
      this.gyroZero = this.lastGamma || 0;
      this.gyroTarget = 0;
    } else {
      this.gyroTarget = 0;
    }
  }

  onDeviceOrientation(event) {
    if (typeof event.gamma !== 'number') {
      return;
    }
    this.lastGamma = event.gamma;
  }

  onKey(event, pressed) {
    this.keys[event.code] = pressed;
    if (pressed) {
      if (event.code === 'KeyC') this.actions.camera = true;
      if (event.code === 'KeyR') this.actions.weather = true;
      if (event.code === 'KeyQ') this.actions.quality = true;
      if (event.code === 'KeyP') this.actions.pause = true;
      if (event.code === 'KeyT') this.actions.returnRoad = true;
      if (event.code === 'KeyY') this.actions.restart = true;
      if (event.code === 'KeyU') this.actions.autopilot = true;
      if (event.code === 'KeyH') this.actions.hud = true;
      if (event.code === 'Escape' || event.code === 'KeyM') this.actions.menu = true;
    }
  }

  onMouseMove(event) {
    if ('ontouchstart' in window || this.dragging) {
      return;
    }
    const normalized = (event.clientX / window.innerWidth) * 2 - 1;
    this.pointerTarget = THREE.MathUtils.clamp(normalized, -1, 1);
  }

  onPointerDown(event) {
    if (event.pointerType !== 'touch') {
      return;
    }
    event.preventDefault();
    this.dragging = true;
    this.dragOrigin = event.clientX;
    this.pointerTarget = 0;
  }

  onPointerMove(event) {
    if (!this.dragging || event.pointerType !== 'touch') {
      return;
    }
    event.preventDefault();
    const delta = (event.clientX - this.dragOrigin) / Math.max(window.innerWidth * 0.25, 1);
    this.pointerTarget = THREE.MathUtils.clamp(delta, -1, 1);
  }

  onPointerUp(event) {
    if (event?.pointerType === 'touch') {
      event.preventDefault();
    }
    this.dragging = false;
    this.pointerTarget = 0;
  }

  setTouchButton(name, active) {
    this.touchButtons[name] = active;
  }

  consumeAction(name) {
    const active = this.actions[name];
    this.actions[name] = false;
    return active;
  }

  update(dt) {
    this.pointerSteer = THREE.MathUtils.damp(this.pointerSteer, this.pointerTarget, 7, dt);
    const maxTilt = 35;
    const rawTilt = (this.lastGamma - this.gyroZero) / maxTilt;
    this.gyroTarget = this.gyroEnabled ? THREE.MathUtils.clamp(rawTilt, -1, 1) : 0;
    this.gyroSteer = THREE.MathUtils.damp(this.gyroSteer, this.gyroTarget, 6.5, dt);
  }

  getState() {
    const keySteer =
      (this.keys.KeyA || this.keys.ArrowLeft ? 1 : 0) +
      (this.keys.KeyD || this.keys.ArrowRight ? -1 : 0);
    const touchSteer =
      (this.touchButtons.left ? 1 : 0) +
      (this.touchButtons.right ? -1 : 0);
    const throttle =
      (this.keys.KeyW || this.keys.ArrowUp ? 1 : 0) +
      (this.touchButtons.accelerate ? 1 : 0);
    const brake =
      (this.keys.KeyS || this.keys.ArrowDown ? 1 : 0) +
      (this.touchButtons.brake ? 1 : 0);
    const nitro = Boolean(this.keys.ShiftLeft || this.keys.ShiftRight || this.touchButtons.nitro);
    const drift = Boolean(this.keys.Space);

    let steer = (keySteer + touchSteer) * 0.86 - this.pointerSteer * 0.45;
    if (this.gyroEnabled) {
      const manualAmount = Math.min(1, Math.abs(keySteer + touchSteer) + Math.abs(this.pointerSteer));
      const gyroWeight = THREE.MathUtils.clamp(1 - manualAmount, 0.25, 1);
      steer = steer * (1 - 0.55 * gyroWeight) - this.gyroSteer * (0.95 * gyroWeight);
    }

    return {
      steer: THREE.MathUtils.clamp(steer, -1, 1),
      throttle: THREE.MathUtils.clamp(throttle, 0, 1),
      brake: THREE.MathUtils.clamp(brake, 0, 1),
      nitro,
      drift
    };
  }
}
