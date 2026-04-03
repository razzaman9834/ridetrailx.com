import './styles.css';
import { SceneManager } from './scene.js';
import { BikeSystem } from './bike.js';
import { TerrainManager } from './terrain.js';
import { WeatherSystem } from './weather.js';
import { Controls } from './controls.js';
import { UIManager } from './ui.js';
import { TrafficSystem } from './traffic.js';
import { AmbientAudioSystem } from './audio.js';
import {
  loadSettings,
  saveSettings,
  loadRecords,
  commitRunToRecords
} from './storage.js';

class GameApp {
  constructor(root) {
    this.root = root;
    this.root.className = 'game-root';
    this.settings = loadSettings();
    this.records = loadRecords();
    this.paused = true;
    this.menuVisible = true;
    this.hasActiveRun = false;
    this.runStats = { time: 0, distance: 0 };
    this.lastUiUpdateTime = 0;
    this.latestFrameState = null;

    this.sceneManager = new SceneManager({
      container: root,
      quality: this.settings.quality
    });

    this.controls = new Controls(this.sceneManager.renderer.domElement);
    this.terrain = new TerrainManager(this.sceneManager, this.settings.quality, this.settings.routeProfile);
    this.weather = new WeatherSystem(this.sceneManager, this.settings.weatherMode);
    this.bike = new BikeSystem(this.sceneManager, this.settings.cameraMode);
    this.traffic = new TrafficSystem(this.sceneManager, this.settings.trafficDensity);
    this.audio = new AmbientAudioSystem();
    this.ui = new UIManager({
      container: root,
      controls: this.controls,
      onCamera: () => this.toggleCamera(),
      onWeather: () => this.toggleWeather(),
      onQuality: () => this.toggleQuality(),
      onPause: () => this.togglePause(),
      onMute: () => this.toggleMute(),
      onHeadlight: () => this.toggleHeadlight(),
      onAutopilot: () => this.toggleAutopilot(),
      onHudToggle: () => this.toggleHud(),
      onReturnRoad: () => this.returnToRoad(),
      onRestart: () => this.startRide(this.ui.readPresetValues(), true),
      onMenu: () => this.toggleMenu(),
      onStartRide: (preset) => this.startRide(preset, true),
      onContinueRide: () => this.continueRide()
    });

    this.lastTime = performance.now();
    this.boundAnimate = (time) => this.animate(time);

    const startAudio = () => {
      this.audio.start();
      window.removeEventListener('pointerdown', startAudio);
      window.removeEventListener('touchstart', startAudio);
      window.removeEventListener('click', startAudio);
      window.removeEventListener('keydown', startAudio);
    };
    window.addEventListener('pointerdown', startAudio);
    window.addEventListener('touchstart', startAudio, { passive: true });
    window.addEventListener('click', startAudio);
    window.addEventListener('keydown', startAudio);
  }

  async init() {
    await this.bike.load();
    this.applySettings(this.settings);
    this.bike.reset(this.terrain, 0);
    this.terrain.update(this.bike.position);
    this.weather.update(0, this.bike.position, this.terrain);
    this.ui.syncMenu({
      settings: this.settings,
      records: this.records,
      hasActiveRun: this.hasActiveRun
    });
    this.ui.setWelcomeVisible(true);
    this.updateUI(true);
    requestAnimationFrame(this.boundAnimate);
  }

  applySettings(nextSettings) {
    this.settings = { ...this.settings, ...nextSettings };
    this.sceneManager.setQuality(this.settings.quality);
    this.terrain.setQuality(this.settings.quality);
    this.weather.setQuality(this.settings.quality);
    this.terrain.setRouteProfile(this.settings.routeProfile);
    this.weather.setMode(this.settings.weatherMode);
    this.traffic.setDensity(this.settings.trafficDensity);
    this.bike.setCameraMode(this.settings.cameraMode);
    this.bike.setHeadlightMode(this.settings.headlightMode);
    this.audio.setMuted(Boolean(this.settings.muted));
    this.ui.setHudVisible(Boolean(this.settings.showHud));
    saveSettings(this.settings);
  }

  persistSettings() {
    this.settings.cameraMode = this.bike.cameraMode;
    this.settings.quality = this.sceneManager.quality;
    this.settings.weatherMode = this.weather.weatherMode;
    this.settings.routeProfile = this.terrain.routeProfile;
    this.settings.trafficDensity = this.traffic.density;
    this.settings.headlightMode = this.bike.headlightMode;
    this.settings.autopilot = Boolean(this.settings.autopilot);
    this.settings.showHud = Boolean(this.settings.showHud);
    this.settings.paused = this.paused;
    this.settings.muted = this.audio.muted;
    saveSettings(this.settings);
  }

  startRide(preset, restartRun = true) {
    this.applySettings({
      routeProfile: preset.routeProfile,
      weatherMode: preset.weatherMode,
      quality: preset.quality,
      trafficDensity: preset.trafficDensity,
      autopilot: preset.autopilot
    });

    if (restartRun && this.hasActiveRun && (this.runStats.time > 0 || this.runStats.distance > 0)) {
      this.records = commitRunToRecords(this.records, this.runStats);
    }

    if (restartRun || !this.hasActiveRun) {
      this.runStats = { time: 0, distance: 0 };
      this.bike.reset(this.terrain, 0);
      this.traffic.reset();
      this.hasActiveRun = true;
    }

    this.menuVisible = false;
    this.paused = false;
    this.audio.start();
    this.ui.setWelcomeVisible(false);
    this.ui.syncMenu({
      settings: this.settings,
      records: this.records,
      hasActiveRun: this.hasActiveRun
    });
    this.persistSettings();
  }

  continueRide() {
    this.menuVisible = false;
    this.paused = false;
    this.audio.start();
    this.ui.setWelcomeVisible(false);
    this.persistSettings();
  }

  toggleMenu() {
    this.menuVisible = !this.menuVisible;
    this.paused = this.menuVisible ? true : !this.hasActiveRun ? true : false;
    this.ui.syncMenu({
      settings: this.settings,
      records: this.records,
      hasActiveRun: this.hasActiveRun
    });
    this.ui.setWelcomeVisible(this.menuVisible);
    this.persistSettings();
  }

  toggleCamera() {
    this.bike.cycleCamera();
    this.persistSettings();
  }

  toggleWeather() {
    const cycle = ['auto', 'sunny', 'rain', 'fog', 'snow'];
    const index = cycle.indexOf(this.weather.weatherMode);
    const next = cycle[(index + 1) % cycle.length];
    this.weather.setMode(next);
    this.persistSettings();
  }

  toggleQuality() {
    const next = this.sceneManager.quality === 'high' ? 'low' : 'high';
    this.applySettings({ quality: next });
    this.persistSettings();
  }

  togglePause() {
    if (this.menuVisible) {
      this.menuVisible = false;
      this.ui.setWelcomeVisible(false);
    }
    this.paused = !this.paused;
    this.persistSettings();
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    this.persistSettings();
  }

  toggleHeadlight() {
    this.bike.cycleHeadlightMode();
    this.persistSettings();
  }

  toggleAutopilot() {
    this.settings.autopilot = !this.settings.autopilot;
    this.persistSettings();
  }

  toggleHud() {
    this.settings.showHud = !this.settings.showHud;
    this.ui.setHudVisible(this.settings.showHud);
    this.persistSettings();
  }

  returnToRoad() {
    this.bike.returnToRoad(this.terrain);
  }

  updateRunStats(dt) {
    this.runStats.time += dt;
    this.runStats.distance += (this.bike.getSpeedKmh() * dt) / 3600;
    this.records.bestTime = Math.max(this.records.bestTime, this.runStats.time);
    this.records.bestDistance = Math.max(this.records.bestDistance, this.runStats.distance);
  }

  animate(now) {
    requestAnimationFrame(this.boundAnimate);
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    this.controls.update(dt);
    if (this.controls.consumeAction('camera')) this.toggleCamera();
    if (this.controls.consumeAction('weather')) this.toggleWeather();
    if (this.controls.consumeAction('quality')) this.toggleQuality();
    if (this.controls.consumeAction('pause')) this.togglePause();
    if (this.controls.consumeAction('returnRoad')) this.returnToRoad();
    if (this.controls.consumeAction('restart')) this.startRide(this.ui.readPresetValues(), true);
    if (this.controls.consumeAction('autopilot')) this.toggleAutopilot();
    if (this.controls.consumeAction('hud')) this.toggleHud();
    if (this.controls.consumeAction('menu')) this.toggleMenu();

    let weatherState = this.weather.getState();

    if (!this.paused && !this.menuVisible) {
      const rawInput = this.controls.getState();
      const input = this.settings.autopilot ? this.getAutopilotInput(rawInput) : rawInput;
      this.terrain.update(this.bike.position);
      this.weather.update(dt, this.bike.position, this.terrain);
      weatherState = this.weather.getState();
      this.bike.update(dt, input, this.terrain, weatherState, this.sceneManager.daylight ?? 1);
      this.traffic.update(dt, this.bike.position, this.terrain);

      // Traffic Collision Detection
      this.traffic.vehicles.forEach(vehicle => {
        if (vehicle.group.position.lengthSq() === 0) return;
        const localBikePos = this.bike.position.clone();
        vehicle.group.worldToLocal(localBikePos);
        
        const halfWidth = 1.4;
        const halfLength = 2.6;
        
        if (Math.abs(localBikePos.x) < halfWidth && Math.abs(localBikePos.z) < halfLength && localBikePos.y > -1 && localBikePos.y < 3) {
          const penX = halfWidth - Math.abs(localBikePos.x);
          const penZ = halfLength - Math.abs(localBikePos.z);
          
          if (penX < penZ) {
            // Side collision
            localBikePos.x += (Math.sign(localBikePos.x) || 1) * penX;
            this.bike.speed *= 0.95; 
          } else {
            // Rear/Front collision
            localBikePos.z += (Math.sign(localBikePos.z) || 1) * penZ;
            this.bike.speed = Math.max(3, this.bike.speed * 0.3 - 10);
            this.bike.nitro = 0;
          }
          
          vehicle.group.localToWorld(localBikePos);
          this.bike.position.copy(localBikePos);
          this.bike.shake = Math.max(this.bike.shake, 1.8);
          this.bike.root.position.copy(this.bike.position);
        }
      });
      this.sceneManager.update(dt, this.bike, weatherState);
      this.audio.update({
        speed: this.bike.speed,
        throttle: input.throttle,
        rain: weatherState.rain
      });
      this.updateRunStats(dt);
    } else {
      this.sceneManager.update(0, this.bike, weatherState);
    }

    this.sceneManager.render();
    this.latestFrameState = weatherState;
    this.updateUI();
  }

  updateUI(force = false) {
    const now = performance.now();
    if (!force && now - this.lastUiUpdateTime < 80) {
      return;
    }
    this.lastUiUpdateTime = now;
    const weatherState = this.latestFrameState || this.weather.getState();
    const routePreset = this.terrain.getRoutePreset(this.bike.position.z);
    this.ui.update({
      speedKmh: this.bike.getSpeedKmh(),
      biome: this.terrain.getDominantBiome(this.bike.position.x, this.bike.position.z),
      routePreset,
      weather: this.weather.weatherMode === 'auto' ? `${weatherState.name} (auto)` : weatherState.name,
      cameraMode: this.bike.cameraMode,
      quality: this.sceneManager.quality,
      paused: this.paused,
      headlightMode: this.bike.headlightMode,
      nitro: this.bike.nitro,
      rpm: this.bike.getRpm(),
      rpmNormalized: this.bike.getRpmNormalized(),
      muted: this.audio.muted,
      autopilot: this.settings.autopilot,
      showHud: this.settings.showHud,
      currentTime: this.runStats.time,
      currentDistance: this.runStats.distance,
      bestTime: this.records.bestTime,
      bestDistance: this.records.bestDistance,
      trafficDensity: this.traffic.density,
      onRoadAssist: this.bike.onRoadAssist
    });
  }

  getAutopilotInput(rawInput) {
    const road = this.terrain.getRoadInfo(this.bike.position.z + 10);
    const roadError = road.center - this.bike.position.x;
    const headingTarget = Math.atan2(road.tangent.x, road.tangent.z);
    const headingError = Math.atan2(
      Math.sin(headingTarget - this.bike.heading),
      Math.cos(headingTarget - this.bike.heading)
    );
    const steer = Math.max(-1, Math.min(1, -(roadError * 0.04 + headingError * 1.8)));

    return {
      ...rawInput,
      steer,
      throttle: Math.max(rawInput.throttle, this.bike.speed < 22 ? 0.7 : 0.42),
      brake: roadError > 22 ? 0.25 : 0,
      nitro: false,
      drift: false
    };
  }
}

const root = document.querySelector('#app');
const game = new GameApp(root);
game.init();
