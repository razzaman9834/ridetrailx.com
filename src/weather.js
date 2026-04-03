import * as THREE from 'three';

const WEATHER_ORDER = ['sunny', 'rain', 'fog', 'snow'];

const WEATHER_PROFILES = {
  sunny: { rain: 0, fog: 0, snow: 0, wetness: 0, skyDarkness: 0 },
  rain: { rain: 1, fog: 0.18, snow: 0, wetness: 1, skyDarkness: 0.35 },
  fog: { rain: 0, fog: 1, snow: 0, wetness: 0.12, skyDarkness: 0.12 },
  snow: { rain: 0.15, fog: 0.35, snow: 1, wetness: 0.08, skyDarkness: 0.22 }
};

function blendProfile(current, target, t) {
  const result = {};
  Object.keys(current).forEach((key) => {
    result[key] = THREE.MathUtils.lerp(current[key], target[key], t);
  });
  return result;
}

export class WeatherSystem {
  constructor(sceneManager, initialMode = 'auto') {
    this.sceneManager = sceneManager;
    this.weatherMode = initialMode;
    this.quality = 'high';
    this.currentWeather = 'sunny';
    this.targetWeather = 'sunny';
    this.timer = 0;
    this.state = { ...WEATHER_PROFILES.sunny };
    this.lastSurfaceSignature = '';
    this.createParticles();
    this.setQuality('high');
  }

  createParticles() {
    const rainCount = 900;
    const snowCount = 700;

    this.rainGeometry = new THREE.BufferGeometry();
    this.rainPositions = new Float32Array(rainCount * 3);
    this.rainVelocity = new Float32Array(rainCount);
    for (let i = 0; i < rainCount; i += 1) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 140;
      this.rainPositions[i * 3 + 1] = Math.random() * 70;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 140;
      this.rainVelocity[i] = 36 + Math.random() * 18;
    }
    this.rainGeometry.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rain = new THREE.Points(
      this.rainGeometry,
      new THREE.PointsMaterial({
        color: 0xbfd8ea,
        size: 0.22,
        transparent: true,
        opacity: 0.7,
        depthWrite: false
      })
    );
    this.rain.visible = false;
    this.sceneManager.add(this.rain);

    this.snowGeometry = new THREE.BufferGeometry();
    this.snowPositions = new Float32Array(snowCount * 3);
    this.snowVelocity = new Float32Array(snowCount);
    for (let i = 0; i < snowCount; i += 1) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 120;
      this.snowPositions[i * 3 + 1] = Math.random() * 60;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 120;
      this.snowVelocity[i] = 4 + Math.random() * 6;
    }
    this.snowGeometry.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snow = new THREE.Points(
      this.snowGeometry,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.42,
        transparent: true,
        opacity: 0.9,
        depthWrite: false
      })
    );
    this.snow.visible = false;
    this.sceneManager.add(this.snow);
  }

  setMode(mode) {
    this.weatherMode = mode;
  }

  setQuality(quality) {
    this.quality = quality;
    this.activeRainCount = quality === 'high' ? this.rainVelocity.length : Math.min(320, this.rainVelocity.length);
    this.activeSnowCount = quality === 'high' ? this.snowVelocity.length : Math.min(260, this.snowVelocity.length);
    this.rainGeometry.setDrawRange(0, this.activeRainCount);
    this.snowGeometry.setDrawRange(0, this.activeSnowCount);
  }

  cycleWeather() {
    const currentIndex = WEATHER_ORDER.indexOf(this.targetWeather);
    const nextWeather = WEATHER_ORDER[(currentIndex + 1) % WEATHER_ORDER.length];
    this.targetWeather = nextWeather;
    this.weatherMode = nextWeather;
    this.timer = 0;
  }

  update(dt, playerPosition, terrain) {
    this.timer += dt;
    if (this.weatherMode === 'auto' && this.timer > 26) {
      this.timer = 0;
      const currentIndex = WEATHER_ORDER.indexOf(this.targetWeather);
      this.targetWeather = WEATHER_ORDER[(currentIndex + 1 + Math.floor(Math.random() * 2)) % WEATHER_ORDER.length];
    } else if (this.weatherMode !== 'auto') {
      this.targetWeather = this.weatherMode;
    }

    const targetProfile = WEATHER_PROFILES[this.targetWeather];
    Object.keys(this.state).forEach((key) => {
      this.state[key] = THREE.MathUtils.damp(this.state[key], targetProfile[key], 1.25, dt);
    });

    this.updateParticles(dt, playerPosition);

    const surfaceSignature = `${this.state.wetness.toFixed(2)}:${this.state.snow.toFixed(2)}`;
    if (surfaceSignature !== this.lastSurfaceSignature) {
      terrain.applySurfaceState({
        wetness: this.state.wetness,
        snow: this.state.snow
      });
      this.lastSurfaceSignature = surfaceSignature;
    }
  }

  updateParticles(dt, playerPosition) {
    this.rain.visible = this.state.rain > 0.03;
    this.snow.visible = this.state.snow > 0.03;
    this.rain.material.opacity = this.state.rain * 0.8;
    this.snow.material.opacity = this.state.snow * 0.95;
    const now = performance.now() * 0.001;

    for (let i = 0; i < this.activeRainCount; i += 1) {
      const index = i * 3;
      this.rainPositions[index] += 4 * dt;
      this.rainPositions[index + 1] -= this.rainVelocity[i] * dt;
      if (this.rainPositions[index + 1] < 0) {
        this.rainPositions[index] = (Math.random() - 0.5) * 120;
        this.rainPositions[index + 1] = 50 + Math.random() * 24;
        this.rainPositions[index + 2] = (Math.random() - 0.5) * 120;
      }
    }
    this.rain.position.set(playerPosition.x, 0, playerPosition.z);
    this.rainGeometry.attributes.position.needsUpdate = true;

    for (let i = 0; i < this.activeSnowCount; i += 1) {
      const index = i * 3;
      this.snowPositions[index] += Math.sin(now + i) * dt * 1.2;
      this.snowPositions[index + 1] -= this.snowVelocity[i] * dt;
      if (this.snowPositions[index + 1] < 0) {
        this.snowPositions[index] = (Math.random() - 0.5) * 100;
        this.snowPositions[index + 1] = 48 + Math.random() * 18;
        this.snowPositions[index + 2] = (Math.random() - 0.5) * 100;
      }
    }
    this.snow.position.set(playerPosition.x, 0, playerPosition.z);
    this.snowGeometry.attributes.position.needsUpdate = true;
  }

  getState() {
    return { ...this.state, name: this.targetWeather };
  }
}
