import * as THREE from 'three';

export class Controls {
  constructor(domElement) {
    this.domElement = domElement;
    this.keys = {};
    this.pointerSteer = 0;
    this.pointerTarget = 0;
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
    domElement.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    window.addEventListener('pointermove', (event) => this.onPointerMove(event));
    window.addEventListener('pointerup', (event) => this.onPointerUp(event));
    domElement.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });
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

    return {
      steer: THREE.MathUtils.clamp((keySteer + touchSteer) * 0.82 - this.pointerSteer * 0.35, -1, 1),
      throttle: THREE.MathUtils.clamp(throttle, 0, 1),
      brake: THREE.MathUtils.clamp(brake, 0, 1),
      nitro,
      drift
    };
  }
}
